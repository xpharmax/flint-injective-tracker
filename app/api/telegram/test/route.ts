export async function POST() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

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
  });

  if (!response.ok) {
    return Response.json({ error: 'Telegram rejected the test message.' }, { status: 502 });
  }

  return Response.json({ ok: true });
}
