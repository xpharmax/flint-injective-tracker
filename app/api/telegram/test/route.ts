import { env } from 'cloudflare:workers';

const runtimeEnv = env as unknown as { TELEGRAM_BOT_TOKEN?: string; TELEGRAM_CHAT_ID?: string };

export async function POST(request: Request) {
  const requestOrigin = request.headers.get('origin');
  const expectedOrigin = new URL(request.url).origin;
  if (request.headers.get('x-flint-test') !== '1' || (requestOrigin && requestOrigin !== expectedOrigin)) {
    return Response.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  const token = runtimeEnv.TELEGRAM_BOT_TOKEN;
  const chatId = runtimeEnv.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    return Response.json({ error: 'Telegram is not connected yet.' }, { status: 503 });
  }

  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      parse_mode: 'HTML',
      text: '<b>Flint alerts are connected ✓</b>\nYour Injective wallet notifications will arrive here.',
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    return Response.json({ error: 'Telegram rejected the test message.' }, { status: 502 });
  }

  return Response.json({ ok: true });
}
