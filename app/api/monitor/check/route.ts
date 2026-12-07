import { env } from 'cloudflare:workers';
import { getCloudDb } from '@/lib/cloud-db';
import { configuredWallets } from '@/lib/monitor-config';

type InjectiveEventAttribute = { key: string; value: string };
type InjectiveEvent = { type: string; attributes?: InjectiveEventAttribute[] };
type InjectiveTransaction = { hash: string; height: string; tx_result?: { events?: InjectiveEvent[] } };
type StoredState = { initialized: number; seen_hashes: string };
type SearchPayload = { error?: { message?: string }; result?: { txs?: InjectiveTransaction[] } };

const runtimeEnv = env as unknown as { MONITOR_SECRET?: string; TELEGRAM_BOT_TOKEN?: string; TELEGRAM_CHAT_ID?: string };

const runLeaseMs = 5 * 60_000;
const notificationLeaseMs = 120_000;

function parseSeen(value: string): Set<string> | null {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((hash) => typeof hash === 'string') ? new Set(parsed) : null;
  } catch {
    return null;
  }
}

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function isAuthorized(request: Request) {
  const secret = runtimeEnv.MONITOR_SECRET;
  return Boolean(secret && request.headers.get('authorization') === `Bearer ${secret}`);
}

async function searchTransactions(event: string, knownHashes: Set<string>): Promise<InjectiveTransaction[]> {
  const found = new Map<string, InjectiveTransaction>();
  for (let page = 1; page <= 5; page += 1) {
    const query = encodeURIComponent(event);
    const response = await fetch(
      `https://sentry.tm.injective.network/tx_search?query=%22${query}%22&per_page=100&page=${page}&order_by=%22desc%22`,
      { signal: AbortSignal.timeout(10_000) },
    );
    if (!response.ok) throw new Error(`Injective returned ${response.status}`);
    const payload = (await response.json()) as SearchPayload;
    if (payload.error) throw new Error(payload.error.message ?? 'Injective RPC error');
    const transactions = payload.result?.txs;
    if (!Array.isArray(transactions)) throw new Error('Injective returned an invalid transaction response');

    let reachedCheckpoint = false;
    for (const transaction of transactions) {
      if (typeof transaction.hash !== 'string' || typeof transaction.height !== 'string') continue;
      found.set(transaction.hash, transaction);
      if (knownHashes.has(transaction.hash)) reachedCheckpoint = true;
    }
    if (reachedCheckpoint || transactions.length < 100) break;
  }
  return [...found.values()];
}

async function fetchWalletTransactions(wallet: string, knownHashes: Set<string>) {
  return (await searchTransactions(`transfer.recipient='${wallet}'`, knownHashes))
    .sort((a, b) => Number(a.height) - Number(b.height));
}

function eventAttributes(event: InjectiveEvent) {
  return new Map((event.attributes ?? []).map(({ key, value }) => [key, value]));
}

function formatInjAmount(baseUnits: bigint) {
  const whole = baseUnits / 1_000_000_000_000_000_000n;
  const fraction = (baseUnits % 1_000_000_000_000_000_000n).toString().padStart(18, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

function incomingInjAmount(transaction: InjectiveTransaction, wallet: string) {
  let total = 0n;
  for (const event of transaction.tx_result?.events ?? []) {
    if (event.type !== 'coin_received') continue;
    const attributes = eventAttributes(event);
    if (attributes.get('receiver') !== wallet) continue;
    const coins = attributes.get('amount') ?? '';
    for (const match of coins.matchAll(/(\d+)([a-zA-Z0-9/:._-]+)/g)) {
      if (match[2] === 'inj') total += BigInt(match[1]);
    }
  }
  return total > 0n ? formatInjAmount(total) : null;
}

async function sendTelegram(text: string) {
  const token = runtimeEnv.TELEGRAM_BOT_TOKEN;
  const chatId = runtimeEnv.TELEGRAM_CHAT_ID;
  if (!token || !chatId) throw new Error('Telegram is not configured.');
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, parse_mode: 'HTML', disable_web_page_preview: true, text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Telegram returned ${response.status}`);
}

async function persistSeen(db: D1Database, wallet: string, hashes: string[]) {
  await db
    .prepare('UPDATE wallet_monitor_state SET seen_hashes = ?, updated_at = CURRENT_TIMESTAMP WHERE wallet = ?')
    .bind(JSON.stringify(hashes.slice(-500)), wallet)
    .run();
}

async function claimNotification(db: D1Database, wallet: string, transaction: InjectiveTransaction) {
  const now = Date.now();
  await db
    .prepare("INSERT OR IGNORE INTO wallet_monitor_transactions (wallet, hash, height, status, lease_until, attempts) VALUES (?, ?, ?, 'pending', 0, 0)")
    .bind(wallet, transaction.hash, Number(transaction.height))
    .run();
  const claim = await db
    .prepare("UPDATE wallet_monitor_transactions SET lease_until = ?, attempts = attempts + 1 WHERE wallet = ? AND hash = ? AND status = 'pending' AND lease_until < ?")
    .bind(now + notificationLeaseMs, wallet, transaction.hash, now)
    .run();
  return Number(claim.meta.changes ?? 0) === 1;
}

async function notifyTransaction(db: D1Database, wallet: string, transaction: InjectiveTransaction, amount: string) {
  if (!(await claimNotification(db, wallet, transaction))) return false;
  try {
    await sendTelegram(
      `<b>INJ received</b>\nAmount: <b>${escapeHtml(amount)} INJ</b>\nWallet: <code>${escapeHtml(wallet)}</code>\nBlock: <b>${escapeHtml(transaction.height)}</b>\nHash: <code>${escapeHtml(transaction.hash)}</code>\n<a href="https://explorer.injective.network/transaction/${encodeURIComponent(transaction.hash)}">View transaction</a>`,
    );
    await db
      .prepare("UPDATE wallet_monitor_transactions SET status = 'sent', lease_until = 0, notified_at = CURRENT_TIMESTAMP WHERE wallet = ? AND hash = ?")
      .bind(wallet, transaction.hash)
      .run();
    return true;
  } catch (error) {
    // Keep the transaction pending and retry with exponential backoff.
    // claimNotification atomically leases pending rows, so overlapping cron
    // runs cannot send the same transaction concurrently.
    await db
      .prepare("UPDATE wallet_monitor_transactions SET lease_until = ? + MIN(900000, 10000 * (1 << MIN(attempts - 1, 6))) WHERE wallet = ? AND hash = ? AND status = 'pending'")
      .bind(Date.now(), wallet, transaction.hash)
      .run();
    throw error;
  }
}

async function checkWallet(wallet: string) {
  const db = getCloudDb();
  const state = await db
    .prepare('SELECT initialized, seen_hashes FROM wallet_monitor_state WHERE wallet = ?')
    .bind(wallet)
    .first<StoredState>();
  const seen = state ? parseSeen(state.seen_hashes) : new Set<string>();
  const transactions = await fetchWalletTransactions(wallet, seen ?? new Set());
  const incoming = transactions.map((transaction) => ({ transaction, amount: incomingInjAmount(transaction, wallet) })).filter((item): item is { transaction: InjectiveTransaction; amount: string } => item.amount !== null);
  const currentHashes = incoming.map(({ transaction }) => transaction.hash);

  if (!state?.initialized || seen === null) {
    await db
      .prepare('INSERT INTO wallet_monitor_state (wallet, initialized, seen_hashes, updated_at) VALUES (?, 1, ?, CURRENT_TIMESTAMP) ON CONFLICT(wallet) DO UPDATE SET initialized = 1, seen_hashes = excluded.seen_hashes, updated_at = CURRENT_TIMESTAMP')
      .bind(wallet, JSON.stringify(currentHashes.slice(-500)))
      .run();
    return { wallet, alerts: 0 };
  }

  let alerts = 0;
  const newTransactions = incoming.filter(({ transaction }) => !seen.has(transaction.hash));
  for (const { transaction, amount } of newTransactions) {
    if (await notifyTransaction(db, wallet, transaction, amount)) alerts += 1;
    seen.add(transaction.hash);
  }
  await persistSeen(db, wallet, [...new Set([...seen, ...currentHashes])]);
  return { wallet, alerts };
}

async function acquireRunLock(db: D1Database) {
  const now = Date.now();
  const lockedUntil = now + runLeaseMs;
  const result = await db
    .prepare('UPDATE wallet_monitor_lock SET locked_until = ? WHERE id = 1 AND locked_until < ?')
    .bind(lockedUntil, now)
    .run();
  return Number(result.meta.changes ?? 0) === 1 ? lockedUntil : null;
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  const db = getCloudDb();
  const lock = await acquireRunLock(db);
  if (lock === null) return Response.json({ ok: true, skipped: 'already-running', wallets: 0, alerts: 0 });

  try {
    const wallets = configuredWallets();
    const results = await Promise.allSettled(wallets.map(checkWallet));
    const completed = results.filter((result): result is PromiseFulfilledResult<{ wallet: string; alerts: number }> => result.status === 'fulfilled');
    const failures = results.length - completed.length;
    return Response.json({
      ok: failures === 0,
      wallets: completed.length,
      alerts: completed.reduce((sum, result) => sum + result.value.alerts, 0),
      failures,
    });
  } catch (error) {
    console.error(error);
    return Response.json({ error: 'The wallet check could not be completed.' }, { status: 502 });
  } finally {
    await db.prepare('UPDATE wallet_monitor_lock SET locked_until = 0 WHERE id = 1 AND locked_until = ?').bind(lock).run();
  }
}
