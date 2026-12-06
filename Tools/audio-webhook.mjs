const WEBAPP_URL = 'https://aicheif.github.io/Brodyaga/tg-audio.html';

export function pickReaction(text = '') {
  const t = text.toLowerCase();
  if (/^\/start(?:@\w+)?(?:\s|$)/.test(t)) return { emoji: '🍓', isBig: true };
  if (/спасибо|благодар|круто|супер|класс|топ|обожа|любл/.test(t)) return { emoji: '❤️', isBig: false };
  if (/огонь|пушка|браво|вау|🔥|👏/.test(t)) return { emoji: '🔥', isBig: false };
  if (/песн|трек|музык|спой|эфир|стрим/.test(t)) return { emoji: '🎵', isBig: false };
  return { emoji: '🍓', isBig: false };
}

async function telegram(token, method, body) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.json();
}

export async function handleWebhook(request, env) {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!env.TELEGRAM_BOT_TOKEN || !env.WEBHOOK_SECRET) return new Response('Unavailable', { status: 503 });
  if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) {
    return new Response('Forbidden', { status: 403 });
  }
  let update;
  try { update = await request.json(); } catch { return new Response('Bad request', { status: 400 }); }
  const msg = update?.message;
  if (!msg?.chat?.id || !msg?.message_id || msg.from?.is_bot) return new Response('OK');
  const text = msg.text || msg.caption || '';
  const { emoji, isBig } = pickReaction(text);
  const react = e => telegram(env.TELEGRAM_BOT_TOKEN, 'setMessageReaction', {
    chat_id: msg.chat.id, message_id: msg.message_id,
    reaction: [{ type: 'emoji', emoji: e }], is_big: isBig,
  });
  try {
    const result = await react(emoji);
    if (!result.ok && result.error_code === 400 && emoji !== '👍') await react('👍');
  } catch { /* Do not prevent /start from working if reactions fail. */ }
  if (msg.chat.type === 'private' && /^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
    try {
      const result = await telegram(env.TELEGRAM_BOT_TOKEN, 'sendMessage', {
        chat_id: msg.chat.id,
        text: 'Открывайте аудиоплеер по кнопке ниже 👇',
        reply_markup: { inline_keyboard: [[{
          text: '🎧 Открыть плеер', web_app: { url: env.WEBAPP_URL || WEBAPP_URL },
        }]] },
      });
      if (!result.ok) return new Response('Telegram error', { status: 502 });
    } catch { return new Response('Telegram unavailable', { status: 502 }); }
  }
  return new Response('OK');
}
