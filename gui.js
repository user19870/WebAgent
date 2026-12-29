 
'use strict';
(() => {
/* ================= 常用指令 ================= */
const byteSize = n => n.bin ?? new Blob([n.s]).size;
const node = (fs, p) => {
  const n = getNode(fs, resolve(fs, p));
  if (!n) throw new Error(`${p}: No such file or directory`);
  return n;
};
const need = a => { if (!a.length) throw new Error('missing operand'); return a; };
const unescapeStr = s => s.replace(/\\n/g, '\n').replace(/\\t/g, '\t');

Object.assign(COMMANDS, {
  hostname: fs => readFile(fs, '/etc/hostname'),
  uname: (fs, a) => a.includes('-a') ? 'Linux sandbox 1.0 virtual\n' : 'Linux\n',
  id: () => 'uid=1000(user) gid=1000(user) groups=1000(user)\n',
  env: fs => `HOME=${HOME}\nUSER=user\nPWD=${fs.cwd}\nSHELL=/bin/sh\n`,
  printenv(fs, a) {
    const vars = Object.fromEntries(lines(COMMANDS.env(fs)).map(l => l.split('=')));
    return a.length ? unlines(a.filter(k => has(vars, k)).map(k => vars[k])) : COMMANDS.env(fs);
  },
  which: (fs, a) => unlines(need(a).map(c => {
    if (!has(COMMANDS, c)) throw new Error(`${c}: not found`);
    return '/usr/bin/' + c;
  })),
  basename(fs, a) {
    let n = need(a)[0].replace(/\/+$/, '').split('/').pop();
    if (a[1] && n.endsWith(a[1])) n = n.slice(0, -a[1].length);
    return n + '\n';
  },
  dirname: (fs, a) => (need(a)[0].replace(/\/+$/, '').replace(/\/?[^\/]*$/, '') || (a[0].startsWith('/') ? '/' : '.')) + '\n',
  realpath: (fs, a) => unlines(need(a).map(p => { node(fs, p); return resolve(fs, p); })),
  stat: (fs, a) => need(a).map(p => {
    const n = node(fs, p);
    return `  File: ${resolve(fs, p)}\n  Type: ${n.t === 'd' ? 'directory' : 'regular file'}\n  Size: ${n.t === 'd' ? 4096 : byteSize(n)}\n`;
  }).join(''),
  file: (fs, a) => unlines(need(a).map(p => {
    const n = node(fs, p);
    return `${p}: ${n.t === 'd' ? 'directory' : n.bin !== undefined ? 'data' : n.s === '' ? 'empty' : 'text'}`;
  })),
  du(fs, args) {
    const [f, a] = parseFlags(args);
    const total = n => n.t === 'f' ? byteSize(n) : Object.values(n.c).reduce((s, c) => s + total(c), 0);
    const out = [];
    for (const p of a.length ? a : ['.']) {
      const add = (n, path) => out.push(`${f.has('h') ? sizeText(total(n)) : Math.ceil(total(n) / 1024)}\t${path}`);
      const root = node(fs, p);
      if (f.has('s')) add(root, p);
      else walk(root, p, (n, path) => { if (n.t === 'd') add(n, path); });
    }
    return unlines(out);
  },
  nl: (fs, a, stdin) => unlines(lines(inputs(fs, a, stdin)).map((l, i) => String(i + 1).padStart(6) + '\t' + l)),
  tac: (fs, a, stdin) => unlines(lines(inputs(fs, a, stdin)).reverse()),
  rev: (fs, a, stdin) => unlines(lines(inputs(fs, a, stdin)).map(l => [...l].reverse().join(''))),
  seq(fs, a) {
    const n = need(a).map(Number);
    const [start, step, end] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n;
    if (![start, step, end].every(Number.isFinite) || !step) throw new Error('invalid argument');
    const out = [];
    for (let i = start; step > 0 ? i <= end : i >= end; i += step) {
      if (out.length >= 10000) throw new Error('範圍太大');
      out.push(String(i));
    }
    return unlines(out);
  },
  cut(fs, args, stdin) {
    let delim = '\t', fields = '', chars = '';
    const names = [];
    for (let i = 0; i < args.length; i++) {
      const m = /^-([dfc])(.*)$/.exec(args[i]);
      if (!m) { names.push(args[i]); continue; }
      const v = m[2] || args[++i] || '';
      if (m[1] === 'd') delim = v; else if (m[1] === 'f') fields = v; else chars = v;
    }
    const spec = fields || chars;
    if (!spec) throw new Error('需要 -f 或 -c');
    const ranges = spec.split(',').map(r => {
      const [x, y] = r.split('-');
      return [+x || 1, y === undefined ? +x : +y || Infinity];
    });
    const pick = arr => arr.filter((_, i) => ranges.some(([x, y]) => i + 1 >= x && i + 1 <= y));
    return unlines(lines(inputs(fs, names, stdin)).map(l =>
      chars ? pick([...l]).join('') : l.includes(delim) ? pick(l.split(delim)).join(delim) : l));
  },
  tr(fs, args, stdin) {
    const del = args[0] === '-d';
    const sets = need(del ? args.slice(1) : args).map(s => [...unescapeStr(s).replace(/(.)-(.)/g, (_, x, y) => {
      let r = '';
      for (let c = x.charCodeAt(0); c <= y.charCodeAt(0); c++) r += String.fromCharCode(c);
      return r;
    })]);
    const [from, to = []] = sets;
    if (!del && !to.length) throw new Error('missing operand');
    return [...stdin].map(c => {
      const i = from.indexOf(c);
      return i < 0 ? c : del ? '' : to[Math.min(i, to.length - 1)];
    }).join('');
  },
  printf(fs, a) {
    const format = unescapeStr(need(a).shift());
    const count = (format.match(/%[sd]/g) || []).length;
    let out = '';
    do {
      out += format.replace(/%([sd%])/g, (_, t) => t === '%' ? '%' : t === 'd' ? String(parseInt(a.shift() || 0, 10)) : a.shift() ?? '');
    } while (count && a.length);
    return out;
  },
  diff(fs, args) {
    const [, a] = parseFlags(args);
    if (a.length !== 2) throw new Error('用法: diff 檔案1 檔案2');
    const x = lines(readFile(fs, a[0])), y = lines(readFile(fs, a[1]));
    if (x.length * y.length > 4e6) throw new Error('檔案太大');
    const t = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
    for (let i = x.length - 1; i >= 0; i--)
      for (let j = y.length - 1; j >= 0; j--)
        t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { i++; j++; }
      else if (j >= y.length || (i < x.length && t[i + 1][j] >= t[i][j + 1])) out.push('- ' + x[i++]);
      else out.push('+ ' + y[j++]);
    }
    return unlines(out);
  },
  base64(fs, args, stdin) {
    const [f, a] = parseFlags(args);
    const s = inputs(fs, a, stdin);
    if (f.has('d')) return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
    let bin = '';
    for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
    return btoa(bin) + '\n';
  },
  xargs(fs, args, stdin) {
    const [cmd = 'echo', ...rest] = args;
    if (!has(COMMANDS, cmd)) throw new Error(`${cmd}: command not found`);
    return COMMANDS[cmd](fs, [...rest, ...(stdin.match(/\S+/g) || [])], '');
  },
  help: () => '可用指令: ' + Object.keys(COMMANDS).join(' ') +
    '\n支援 | > >> && || ; heredoc 萬用字元\nrender 檔案.js 執行畫布程式；render -k 停止；render --log 看輸出與錯誤\n'
});

/* ================= 畫布視窗 ================= */
/* 這個函式在 Worker 裡執行，無窮迴圈也不會卡住主畫面 */
function workerMain() {
  let canvas, ctx, stopped = false, sent = 0;
  const mouse = { x: 0, y: 0, down: false }, keys = new Set(), clicks = [], presses = [];
  const send = (type, text) => { if (sent++ < 50) postMessage({ type, text }); };
  const fmt = v => { if (typeof v === 'string') return v; try { return JSON.stringify(v) ?? String(v); } catch { return String(v); } };
  console.log = console.info = console.warn = (...a) => send('log', a.map(fmt).join(' '));
  console.error = (...a) => send('error', a.map(fmt).join(' '));
  const fail = e => {
    stopped = true;
    const text = e && e.message ? `${e.name}: ${e.message}` : String(e);
    send('error', text);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#300'; ctx.fillRect(0, 0, canvas.width, 40);
    ctx.fillStyle = '#f88'; ctx.font = '12px monospace'; ctx.textAlign = 'left';
    ctx.fillText(text, 6, 24, canvas.width - 12);
  };
  const safe = fn => (...a) => {
    if (stopped) return;
    try { const r = fn(...a); if (r && r.catch) r.catch(fail); } catch (e) { fail(e); }
  };
  const next = cb => self.requestAnimationFrame ? requestAnimationFrame(cb) : setTimeout(() => cb(performance.now()), 16);
  const loop = fn => {
    let last = performance.now();
    const tick = now => {
      safe(fn)(Math.max(0, (now - last) / 1000));
      last = now;
      if (!stopped) next(tick);
    };
    next(tick);
  };
  self.onunhandledrejection = e => fail(e.reason);
  self.onerror = message => { send('error', String(message)); };
  self.onmessage = ({ data: d }) => {
    if (d.type === 'init') { canvas = d.canvas; ctx = canvas.getContext('2d'); }
    else if (d.type === 'run') {
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      safe(() => new AsyncFunction('canvas', 'ctx', 'width', 'height', 'mouse', 'keys', 'loop', 'onClick', 'onKey', '{\n' + d.code + '\n}')(
        canvas, ctx, canvas.width, canvas.height, mouse, keys, loop, f => clicks.push(f), f => presses.push(f)))();
    } else if (d.type === 'mouse') {
      Object.assign(mouse, { x: d.x, y: d.y, down: d.down });
      if (d.kind === 'pointerdown') clicks.forEach(f => safe(f)(d.x, d.y));
    } else if (d.type === 'key') {
      if (d.kind === 'keydown') { keys.add(d.key); presses.forEach(f => safe(f)(d.key)); }
      else keys.delete(d.key);
    }
  };
}

/* 這個函式在隔離的 iframe 裡執行：轉送滑鼠、鍵盤事件 */
function frameMain(source) {
  const cv = document.querySelector('canvas');
  const off = cv.transferControlToOffscreen();
  const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
  worker.onmessage = e => parent.postMessage(e.data, '*');
  worker.onerror = e => parent.postMessage({ type: 'error', text: e.message || 'Worker 啟動失敗' }, '*');
  worker.postMessage({ type: 'init', canvas: off }, [off]);
  let down = false;
  for (const kind of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    cv.addEventListener(kind, e => {
      const r = cv.getBoundingClientRect();
      if (kind === 'pointerdown') { down = true; cv.focus(); cv.setPointerCapture(e.pointerId); }
      else if (kind !== 'pointermove') down = false;
      worker.postMessage({ type: 'mouse', kind, down, x: (e.clientX - r.left) * 1920 / r.width, y: (e.clientY - r.top) * 1080 / r.height });
    });
  }
  for (const kind of ['keydown', 'keyup']) {
    addEventListener(kind, e => { e.preventDefault(); worker.postMessage({ type: 'key', kind, key: e.key }); });
  }
  addEventListener('message', e => { if (e.source === parent) worker.postMessage(e.data); });
  parent.postMessage({ type: 'ready' }, '*');
}

const win = document.createElement('div');
win.id = 'win';
$('term').after(win);
const toggle = document.createElement('button');
toggle.className = 'ghost';
toggle.textContent = '視窗';
$('reset-fs').after(toggle);

let gui = false, frame = null, code = '', logs = [];
function show(v) {
  gui = v;
  $('term').style.display = v ? 'none' : '';
  win.style.display = v ? 'block' : 'none';
  toggle.textContent = v ? '退出視窗' : '視窗';
}
function stop() {
  if (document.fullscreenElement === win) document.exitFullscreen().catch(() => {});
  frame = null;
  win.replaceChildren();
}
toggle.onclick = async () => {
  if (document.fullscreenElement === win) {
    await document.exitFullscreen().catch(() => {});
    show(false);
    return;
  }
  if (!gui) show(true);
  try {
    await win.requestFullscreen();
  } catch (e) {
    console.error('無法進入全螢幕：', e);
  }
};
win.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement !== win && gui) show(false);
});

function start(src) {
  stop();
  code = src; logs = [];
  const html = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'">
<style>html,body{margin:0;height:100%}canvas{width:100%;height:100%;display:block;touch-action:none;outline:0}</style>
<canvas width="1920" height="1080" tabindex="0"></canvas>
<script>(${frameMain})(${JSON.stringify(`(${workerMain})()`)})<\/script>`;
  frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');   // 碰不到主頁面和 localStorage
  frame.srcdoc = html;
  win.append(frame);
  $('agent-panel').classList.remove('hidden');
  show(true);
}

addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow) return;
  const d = e.data;
  if (d.type === 'ready') return frame.contentWindow.postMessage({ type: 'run', code }, '*');
  const line = `[${d.type === 'error' ? '錯誤' : 'log'}] ${String(d.text).slice(0, 500)}`;
  logs.push(line);
  $('term').textContent += line + '\n';
  $('term').scrollTop = $('term').scrollHeight;
});

COMMANDS.render = (fs, a) => {
  if (a[0] === '-k') { stop(); return '已停止\n'; }
  if (a[0] === '--log') return logs.length ? unlines(logs) : '（目前沒有輸出或錯誤）\n';
  const src = readFile(fs, need(a)[0]);
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  new AsyncFunction(src);   // 只檢查語法，不執行
  start(src);
  return `已啟動 ${a[0]}\n`;
};

/* 切換對話時停止畫布 */
const originalOpen = openChat;
openChat = c => { stop(); show(false); originalOpen(c); };

/* 告訴 Agent 新功能怎麼用 */
const originalBuild = buildHistory;
buildHistory = (chat, agent) => {
  const result = originalBuild(chat, agent);
  if (agent) result.messages[0].content += `

補充（優先於前面的限制）：
可以用 <run>render 檔案.js</run> 在 320x240 的畫布執行 JavaScript。
腳本在 Worker 中執行，沒有 document、window，不能 import 或上網。
直接可用：canvas, ctx, width, height, mouse{x,y,down}, keys(Set), loop(dt => {}), onClick((x,y) => {}), onKey(key => {})。
執行後用 <run>render --log</run> 檢查錯誤；render -k 停止。
目前可用指令：${Object.keys(COMMANDS).join(' ')}`;
  return result;
};
})();
 