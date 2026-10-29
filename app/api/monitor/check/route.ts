import { getCloudDb } from '@/lib/cloud-db';

type InjectiveTransaction = { hash: string; height: string };
type StoredState = { initialized: number; seen_hashes: string };

const walletPattern = /^inj1[a-z0-9]{38}$/;

function configuredWallets() {
  return (process.env.INJECTIVE_WALLET_ADDRESSES ?? process.env.INJECTIVE_WALLET_ADDRESS ?? '')
    .split(',')
    .map((wallet) => wallet.trim())
    .filter((wallet) => walletPattern.test(wallet));
}

async function searchTransactions(event: string): Promise<InjectiveTransaction[]> {
  const query = encodeURIComponent(event);
  const response = await fetch(
    `https://sentry.tm.injective.network/tx_search?query=%22${query}%22&per_page=10&order_by=%22desc%22`,
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!response.ok) throw new Error(`Injective returned ${response.status}`);
  const payload = (await response.json()) as { result?: { txs?: InjectiveTransaction[] } };
  return payload.result?.txs ?? [];
}

async function fetchWalletTransactions(wallet: string) {
  const [sent, received] = await Promise.all([
    searchTransactions(`message.sender='${wallet}'`),
    searchTransactions(`transfer.recipient='${wallet}'`),
  ]);
  const unique = new Map<string, InjectiveTransaction>();
  for (const transaction of [...sent, ...received]) unique.set(transaction.hash, transaction);
  return [...unique.values()].sort((a, b) => Number(a.height) - Number(b.height));
}

async function sendTelegram(text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) throw new Error('Telegram is not configured.');
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, parse_mode: 'HTML', disable_web_page_preview: true, text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Telegram returned ${response.status}`);
}

async function checkWallet(wallet: string) {
  const db = getCloudDb();
  const transactions = await fetchWalletTransactions(wallet);
  const currentHashes = transactions.map((transaction) => transaction.hash);
  const state = await db
    .prepare('SELECT initialized, seen_hashes FROM wallet_monitor_state WHERE wallet = ?')
    .bind(wallet)
    .first<StoredState>();

  if (!state?.initialized) {
    await db
      .prepare('INSERT INTO wallet_monitor_state (wallet, initialized, seen_hashes, updated_at) VALUES (?, 1, ?, CURRENT_TIMESTAMP) ON CONFLICT(wallet) DO UPDATE SET initialized = 1, seen_hashes = excluded.seen_hashes, updated_at = CURRENT_TIMESTAMP')
      .bind(wallet, JSON.stringify(currentHashes.slice(-50)))
      .run();
    return 0;
  }

  const seen = new Set<string>(JSON.parse(state.seen_hashes));
  const newTransactions = transactions.filter((transaction) => !seen.has(transaction.hash));
  for (const transaction of newTransactions) {
    await sendTelegram(
      `<b>New Injective wallet transaction</b>\nWallet: <code>${wallet}</code>\nBlock: <b>${transaction.height}</b>\nHash: <code>${transaction.hash}</code>\n<a href="https://explorer.injective.network/transaction/${transaction.hash}">View transaction</a>`,
    );
    seen.add(transaction.hash);
  }

  const nextSeen = [...new Set([...seen, ...currentHashes])].slice(-100);
  await db
    .prepare('UPDATE wallet_monitor_state SET seen_hashes = ?, updated_at = CURRENT_TIMESTAMP WHERE wallet = ?')
    .bind(JSON.stringify(nextSeen), wallet)
    .run();
  return newTransactions.length;
}

export async function GET() {
  const wallets = configuredWallets();
  if (wallets.length === 0) return Response.json({ error: 'No valid wallets are configured.' }, { status: 503 });
  try {
    const alerts = await Promise.all(wallets.map(checkWallet));
    return Response.json({ ok: true, wallets: wallets.length, alerts: alerts.reduce((sum, count) => sum + count, 0) });
  } catch (error) {
    console.error(error);
    return Response.json({ error: 'The wallet check could not be completed.' }, { status: 502 });
  }
}
