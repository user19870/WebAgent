 
'use strict';
(() => {
/* ========== 雲端供應商 ========== */
const PROVIDERS = [
  ['OpenAI', 'https://api.openai.com'],
  ['Claude (Anthropic)', 'https://api.anthropic.com'],
  ['Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai'],
  ['OpenRouter', 'https://openrouter.ai/api'],
  ['DeepSeek', 'https://api.deepseek.com'],
  ['Groq', 'https://api.groq.com/openai']
];
const group = document.createElement('optgroup');
group.label = '雲端 API';
group.append(...PROVIDERS.map(([name, url]) => new Option(name, url)));
$('preset').append(group);
if (PROVIDERS.some(p => p[1] === settings.url)) $('preset').value = settings.url;

/* ========== API Key：依網站分開保存，避免送錯家 ========== */
const keyInput = $('api-key');
const oldLabel = keyInput.closest('label');
keyInput.placeholder = 'API Key（本地留空）';
$('server-url').after(keyInput);
oldLabel.remove();

const remember = document.createElement('input');
remember.type = 'checkbox';
const rememberLabel = document.createElement('label');
rememberLabel.className = 'toggle';
rememberLabel.append(remember, '記住 Key');
keyInput.after(rememberLabel);

const saved = store.get('lac.keys', {});
const memory = { ...saved };
const origin = () => { try { return new URL(baseUrl()).origin; } catch { return ''; } };
let currentOrigin = '';

function loadKey() {
  currentOrigin = origin();
  keyInput.value = memory[currentOrigin] || '';
  remember.checked = !!saved[currentOrigin];
}
function saveKey() {
  if (!currentOrigin) return;
  memory[currentOrigin] = keyInput.value.trim();
  keyInput.value = memory[currentOrigin];
  if (remember.checked && keyInput.value) saved[currentOrigin] = keyInput.value;
  else delete saved[currentOrigin];
  store.set('lac.keys', saved);
}
keyInput.addEventListener('input', saveKey);
remember.addEventListener('change', saveKey);
$('preset').addEventListener('change', loadKey);
$('server-url').addEventListener('input', loadKey);
loadKey();

/* ========== 處理各家 API 的差異 ========== */
const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  let url;
  try { url = new URL(input); } catch { return nativeFetch(input, init); }
  const isModels = url.pathname.endsWith('/v1/models');
  const isChat = url.pathname.endsWith('/v1/chat/completions');
  const isCloud = PROVIDERS.some(p => new URL(p[1]).hostname === url.hostname);
  if (!isCloud || (!isModels && !isChat)) return nativeFetch(input, init);

  const headers = new Headers(init.headers);
  if (url.hostname === 'generativelanguage.googleapis.com')
    url.pathname = url.pathname.replace('/openai/v1/', '/openai/');
  if (url.hostname === 'api.anthropic.com') {
    headers.set('anthropic-dangerous-direct-browser-access', 'true');
    if (isModels) {
      headers.set('x-api-key', (headers.get('Authorization') || '').replace(/^Bearer /, ''));
      headers.set('anthropic-version', '2023-06-01');
      headers.delete('Authorization');
      url.search = '?limit=1000';
    }
  }

  if (isModels) {
    const res = await nativeFetch(url, { ...init, headers });
    if (!res.ok) return res;
    const json = await res.json();
    const data = (json.data || [])
      .map(m => ({ ...m, id: m.id.replace(/^models\//, '') }))
      .filter(m => !/embed|whisper|tts|audio|image|moderation|dall-e|realtime|transcri|sora|veo|imagen/i.test(m.id));
    return new Response(JSON.stringify({ data }), { status: 200 });
  }

  const body = JSON.parse(init.body);
  if (url.hostname === 'api.openai.com' && body.max_tokens) {
    body.max_completion_tokens = body.max_tokens;
    delete body.max_tokens;
  }
  const post = () => nativeFetch(url, { ...init, headers, body: JSON.stringify(body) });
  let res = await post();
  // 有些模型不接受 temperature，拿掉後重試一次
  if (res.status === 400 && /temperature/i.test(await res.clone().text())) {
    delete body.temperature;
    res = await post();
  }
  return res;
};
})(); 