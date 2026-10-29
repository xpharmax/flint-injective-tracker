import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const envPath = resolve(root, '.env.local');
const statePath = resolve(root, '.wallet-monitor-state.json');
const pollIntervalMs = 5_000;

function parseEnv(contents) {
  return Object.fromEntries(
    contents
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const separator = line.indexOf('=');
        return [line.slice(0, separator), line.slice(separator + 1)];
      }),
  );
}

const env = parseEnv(await readFile(envPath, 'utf8'));
const wallets = (env.INJECTIVE_WALLET_ADDRESSES ?? env.INJECTIVE_WALLET_ADDRESS ?? '')
  .split(',')
  .map((address) => address.trim())
  .filter(Boolean);
const botToken = env.TELEGRAM_BOT_TOKEN;
const chatId = env.TELEGRAM_CHAT_ID;

if (wallets.length === 0 || wallets.some((wallet) => !/^inj1[a-z0-9]{38}$/.test(wallet)) || !botToken || !chatId) {
  throw new Error('Wallet addresses or Telegram settings are missing from .env.local.');
}

async function loadState() {
  try {
    return JSON.parse(await readFile(statePath, 'utf8'));
  } catch {
    return { initialized: false, seen: [] };
  }
}

async function saveState(state) {
  await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

async function searchTransactions(event) {
  const query = encodeURIComponent(event);
  const url = `https://sentry.tm.injective.network/tx_search?query=%22${query}%22&per_page=10&order_by=%22desc%22`;
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Injective returned ${response.status}`);
  const payload = await response.json();
  return payload.result?.txs ?? [];
}

async function fetchWalletTransactions(wallet) {
  const [sent, received] = await Promise.all([
    searchTransactions(`message.sender='${wallet}'`),
    searchTransactions(`transfer.recipient='${wallet}'`),
  ]);
  const transactions = new Map();
  for (const tx of [...sent, ...received]) transactions.set(tx.hash, tx);
  return [...transactions.values()].sort((a, b) => Number(a.height) - Number(b.height));
}

async function sendTelegram(text) {
  const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Telegram returned ${response.status}`);
}

async function checkWallet(wallet, walletState) {
  const transactions = await fetchWalletTransactions(wallet);
  const currentHashes = transactions.map((tx) => tx.hash);

  if (!walletState.initialized) {
    await sendTelegram(
      `<b>Flint wallet monitor added</b>\n<code>${wallet}</code>\nNew Injective transactions will be checked every 5 seconds.`,
    );
    return { initialized: true, seen: currentHashes.slice(-50) };
  }

  const seen = new Set(walletState.seen ?? []);
  const newTransactions = transactions.filter((tx) => !seen.has(tx.hash));

  for (const tx of newTransactions) {
    await sendTelegram(
      `<b>New Injective wallet transaction</b>\nWallet: <code>${wallet}</code>\nBlock: <b>${tx.height}</b>\nHash: <code>${tx.hash}</code>\n<a href="https://explorer.injective.network/transaction/${tx.hash}">View transaction</a>`,
    );
  }

  const nextSeen = [...new Set([...(walletState.seen ?? []), ...currentHashes])].slice(-100);
  return { initialized: true, seen: nextSeen };
}

async function check() {
  const storedState = await loadState();
  const walletStates = storedState.wallets ?? {
    [wallets[0]]: { initialized: storedState.initialized ?? false, seen: storedState.seen ?? [] },
  };

  for (const wallet of wallets) {
    walletStates[wallet] = await checkWallet(wallet, walletStates[wallet] ?? { initialized: false, seen: [] });
  }

  await saveState({ wallets: walletStates });
}

let checking = false;
async function tick() {
  if (checking) return;
  checking = true;
  try {
    await check();
  } catch (error) {
    console.error(`[${new Date().toISOString()}]`, error instanceof Error ? error.message : error);
  } finally {
    checking = false;
  }
}

console.log(`Watching ${wallets.length} Injective wallet${wallets.length === 1 ? '' : 's'} every ${pollIntervalMs / 1000} seconds.`);
await tick();
setInterval(tick, pollIntervalMs);
