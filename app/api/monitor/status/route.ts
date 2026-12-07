import { env } from 'cloudflare:workers';
import { getCloudDb } from '@/lib/cloud-db';
import { configuredWallets, monitorIntervalSeconds } from '@/lib/monitor-config';

const runtimeEnv = env as unknown as { TELEGRAM_BOT_TOKEN?: string; TELEGRAM_CHAT_ID?: string };

type StoredState = { initialized: number; seen_hashes: string; updated_at: string };

function seenCount(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export async function GET() {
  try {
    const wallets = configuredWallets();
    const db = getCloudDb();
    const states = await Promise.all(wallets.map(async (address) => {
      const state = await db
        .prepare('SELECT initialized, seen_hashes, updated_at FROM wallet_monitor_state WHERE wallet = ?')
        .bind(address)
        .first<StoredState>();
      return {
        address,
        initialized: Boolean(state?.initialized),
        lastCheckedAt: state?.updated_at ?? null,
        seenTransactions: state ? seenCount(state.seen_hashes) : 0,
      };
    }));
    return Response.json({
      ok: true,
      telegramConnected: Boolean(runtimeEnv.TELEGRAM_BOT_TOKEN && runtimeEnv.TELEGRAM_CHAT_ID),
      intervalSeconds: monitorIntervalSeconds,
      wallets: states,
    }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    console.error(error);
    return Response.json({ error: 'Monitor status is unavailable.' }, { status: 503 });
  }
}
