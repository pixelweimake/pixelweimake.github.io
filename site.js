{
const $ = s => document.querySelector(s), root = document.documentElement, body = document.body;
const t = (zh, en) => `<span lang="zh-Hant">${zh}</span><span lang="en">${en}</span>`;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('#field'), stage = $('#stage'), panel = $('#panel'), seek = $('#seek');

/* 語言：記住選擇，第一次來依瀏覽器語言 */
const label = () => {
  const zh = root.dataset.lang === 'zh';
  root.lang = zh ? 'zh-Hant' : 'en'; seek.ariaLabel = zh ? '時間' : 'Time';
  if (work) canvas.ariaLabel = (zh ? work.zh : work.en).join(zh ? '，' : '. ');
};
let work = null, saved; try { saved = localStorage.getItem('lang'); } catch {}
root.dataset.lang = saved === 'zh' || saved === 'en' ? saved : /^zh/i.test(navigator.language) ? 'zh' : 'en';
$('#lang').onclick = () => { root.dataset.lang = root.dataset.lang === 'zh' ? 'en' : 'zh'; label(); try { localStorage.setItem('lang', root.dataset.lang); } catch {} };

/* 清單 */
const paint = (line, m) => { // 和影片面板同樣的上色
  let out = '', at = 0;
  for (const [tok] of line.matchAll(/\w+|\s+|[^\w\s]+/gu)) {
    const s = tok.slice(0, Math.max(0, m - at)); at += tok.length; if (!s) break;
    const c = /^(for|in|while)$/.test(tok) ? 'k' : /^(\d+|True|on)$/.test(tok) ? 'n' : line[at] === '(' && /^\w/.test(tok) ? 'f' : /^\w/.test(tok) ? '' : 'o';
    out += `<span class="${c}">${s}</span>`;
  }
  return out;
};
$('#files').innerHTML = WORKS.map(w => `<li id="li-${w.id}"><a class="name" href="#${w.id}">${w.file}${w.wip ? `<small>${t('製作中', 'in progress')}</small>` : ''}</a>
  <div class="more" hidden><p>${t(w.zh[1], w.en[1])}${(w.refs || []).map(r => ` <span lang="zh-Hant"><a href="${r[1]}">看實景：${r[0]}</a></span><span lang="en"><a href="${r[3]}">See the real place: ${r[2]}</a></span>`).join('')}</p>
  <div class="code">${w.code.map((c, i) => `<button type="button" data-s="${c[1]}"><i>${w.line + i}</i><span>${paint(c[0], 99)}</span></button>`).join('')}</div></div></li>`).join('');

/* 四個入口：Watch、Source、Reel、桌布 */
const icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const acts = () => {
  const w = work, off = (n, x) => `<span class="act off">${icon(n)}${x}</span>`;
  $('#acts').innerHTML = `<button class="act main" type="button" data-watch>${icon('play')}Watch</button>
    ${w.source ? `<button class="act" type="button" data-src>${icon('code')}Source</button>` : off('code', 'Source')}
    ${w.ig ? `<a class="act" href="${w.ig}">${icon('reel')}Reel</a>` : off('reel', t('未發布', 'Soon'))}
    ${w.wip ? off('down', t('桌布', 'Wallpaper')) : `<button class="act" type="button" data-sizes aria-expanded="false" aria-controls="sizes">${icon('down')}${t('桌布', 'Wallpaper')}</button>`}
    <div id="sizes" hidden><button type="button" data-w="3840x2160">${t('電腦', 'Desktop')}<small>3840×2160</small></button><button type="button" data-w="1290x2796">${t('手機', 'Phone')}<small>1290×2796</small></button></div>`;
};
const menu = on => { $('#sizes').hidden = !on; $('[data-sizes]')?.setAttribute('aria-expanded', on); };

/* 影片：先顯示完成畫面的圖，影片能播了再接上 */
const films = {};
const jump = (v, s) => new Promise(ok => { v.addEventListener('seeked', ok, { once: true }); v.currentTime = s; });
const film = w => films[w.id] ??= (() => {
  const f = { w, img: new Image(), v: null };
  f.still = new Promise((ok, no) => { f.img.onload = ok; f.img.onerror = no; f.img.src = `stills/${w.id}.jpg`; });
  f.film = (async () => {
    const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto' });
    v.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none'; v.ariaHidden = 'true'; body.append(v);
    const url = `films/${w.id}.mp4`, ready = new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
    const r = await fetch(url, { headers: { Range: 'bytes=0-1' } });              // 主機不支援分段讀取就整支載入，才能跳時間
    v.src = r.status === 206 ? url : URL.createObjectURL(await r.blob()); await ready;
    await jump(v, w.open); return f.v = v;
  })();
  f.film.catch(() => { delete films[w.id]; });
  return f;
})();

let cur = null, next = null, start = 0, paused = still, dirty = true;
const field = Field(canvas, document.fonts.load('40px Films', '@#').catch(() => {}));
const run = f => { if (f?.v) paused ? f.v.pause() : f.v.play().catch(() => {}); };
const open = async w => {
  if (w === work) return;
  work = w; label(); acts();
  for (const x of WORKS) { const li = $('#li-' + x.id), on = x === w; li.querySelector('.more').hidden = !on; on ? li.firstChild.setAttribute('aria-current', 'true') : li.firstChild.removeAttribute('aria-current'); }
  seek.max = w.secs; for (const b of document.querySelectorAll('.track b')) b.remove();
  seek.insertAdjacentHTML('beforebegin', w.code.map(c => `<b style="left:calc(6px + (100% - 12px) * ${c[1] / w.secs})"></b>`).join(''));
  $('#steps').innerHTML = w.steps.map((s, i) => `<li><button type="button" data-s="${s[0]}"><img src="steps/${w.id}-${i + 1}.jpg" alt="" width="720" height="1280" loading="lazy"><b>${s[0].toFixed(1)} s</b><p>${t(s[1], s[2])}</p></button></li>`).join('');
  const f = film(w); if (f.v) { f.v.pause(); await jump(f.v, w.open); } else { panelSync(w.open); await f.still; }
  if (work !== w) return;
  if (next) { cur?.v?.pause(); cur = next; field?.swap(); }       // 上一次換場還沒結束就直接接手
  if (cur !== f) { next = f; start = performance.now(); } else next = null;
  dirty = true; run(f);
  if (!f.v) { await f.film; if (work === w) { run(f); dirty = true; } }
};
const route = () => open(WORKS.find(w => '#' + w.id === location.hash) || WORKS[0]);
addEventListener('hashchange', route);

/* 版面：影片寬度取 180 的倍數，每格字元剛好是整數像素，才不會糊 */
let box = [0, 0, 1, 1], dpr = 1;
const layout = () => {
  dpr = Math.min(devicePixelRatio || 1, 3);
  const phone = matchMedia('(max-width:640px)').matches, focus = body.classList.contains('focus'), w = stage.clientWidth, h = stage.clientHeight;
  const left = phone || focus ? 0 : panel.offsetWidth, bar = phone ? 0 : focus ? 84 : 102, pad = phone ? 0 : focus ? 8 : 20;
  const right = left ? parseFloat(getComputedStyle(panel).paddingLeft) - pad : 0; // 左右留白一樣寬
  const room = Math.min(w - left - right - pad * 2, (h - bar - pad * 2) * .75, phone ? 1e4 : focus ? 1080 : Math.max(560, h * .58)) * dpr;
  const step = phone ? 1 : room < 540 || focus ? 90 : 180, sw = Math.floor(room / step + .02) * step, sh = sw / .75;
  box = [Math.round((left + (w - left - right) / 2) * dpr - sw / 2), phone ? 0 : Math.round((h - bar) * dpr / 2 - sh / 2), sw, sh];
  const dw = Math.max(sw / dpr, 330), dx = Math.min(box[0] / dpr - (dw - sw / dpr) / 2, w - dw - 16);
  $('#deck').style.cssText = `--x:${dx}px;--y:${(box[1] + sh) / dpr}px;--w:${dw}px`;
  dirty = true;
};
const mouse = { x: 0, y: 0, r: 0, on: false };
const move = e => { const b = canvas.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; mouse.on = true; dirty = true; };
stage.addEventListener('pointermove', move); stage.addEventListener('pointerdown', move);
for (const e of ['pointerleave', 'pointerup', 'pointercancel']) stage.addEventListener(e, x => { if (e === 'pointerleave' || x.pointerType !== 'mouse') mouse.on = false; });
new ResizeObserver(layout).observe(stage); addEventListener('resize', layout);

let shown = '';
const panelSync = s => {
  if (!seek.matches(':active')) seek.value = s;
  seek.style.setProperty('--at', s / work.secs * 100 + '%'); $('#clock').value = s.toFixed(2);
  const past = s < 1.3, key = [], rows = $('#li-' + work.id).querySelectorAll('.code button'); let last = -1;
  work.code.forEach((c, i) => { key[i] = past || s >= c[2] ? 99 : s < c[1] ? 0 : Math.ceil((s - c[1]) / (c[2] - c[1]) * c[0].length); if (key[i]) last = i; });
  if (shown === work.id + key) return; shown = work.id + key;
  $('#now').innerHTML = last < 0 ? '' : paint(work.code[last][0], key[last]);
  rows.forEach((b, i) => { b.className = key[i] ? i === last ? 'cur' : '' : 'later'; b.lastChild.innerHTML = paint(work.code[i][0], key[i] || 99); });
};
const pic = f => f.v || f.img;
const frame = now => {
  requestAnimationFrame(frame);
  mouse.r += ((mouse.on ? 1 : 0) - mouse.r) * .16; if (mouse.r > .004 && mouse.r < .996) dirty = true;
  const f = next || cur; if (!f || !field) return;
  if (!next && (!f.v || f.v.paused) && !dirty) return;
  dirty = false;
  const k = next ? still ? 1 : Math.min(1, (now - start) / 1300) : 0;
  if (cur) field.load(pic(cur), false);
  if (next) field.load(pic(next), true);
  field.draw(Math.round(stage.clientWidth * dpr), Math.round(stage.clientHeight * dpr), box,
    { loupe: [mouse.x * dpr, mouse.y * dpr, mouse.r * Math.min(96 * dpr, box[2] * .2)], k });
  if (k >= 1) { cur?.v?.pause(); cur = next; next = null; field.swap(); dirty = true; }
  if (f.w === work && f.v) panelSync(f.v.currentTime);
};
layout(); requestAnimationFrame(frame);

/* 播放列 */
const playLabel = () => { $('#play').innerHTML = icon(paused ? 'play' : 'pause'); $('#play').ariaLabel = paused ? '播放 Play' : '暫停 Pause'; };
playLabel();
const pause = on => { paused = on; playLabel(); run(next || cur); };
$('#play').onclick = () => pause(!paused);
const go = async s => { const f = films[work.id], v = f.v || await f.film; if (f.w === work) { await jump(v, s); dirty = true; } };
seek.oninput = () => go(+seek.value);
const focus = on => { body.classList.toggle('focus', on); layout(); };
$('#leave').onclick = () => { focus(false); $('[data-watch]').focus({ preventScroll: true }); };
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#code').open) { if ($('#sizes').hidden) focus(false); else menu(false); }
  if (e.key === ' ' && e.target === body) { e.preventDefault(); pause(!paused); }
});

/* 存檔 */
const save = async (name, blob) => {
  if (window.claude?.use) { const d = await claude.use('downloads'); if (d) return d.save({ filename: name, data: blob }).catch(() => {}); } // claude.ai 預覽頁專用
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
};

/* 桌布：完成畫面加上外圍的字元，依桌布尺寸重新排 */
const wallpaper = async (w, h) => {
  const f = films[work.id]; await f.still; if (next) return;
  const sw = Math.min(Math.round(h * .75 * .94 / 180), Math.floor(w / 180)) * 180, sh = sw / .75;
  field.load(f.img, false); field.draw(w, h, [Math.round((w - sw) / 2), Math.round((h - sh) / 2), sw, sh], { spill: w > h ? .55 : .42 });
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png')); dirty = true;
  await save(`pixel-weimake-${f.w.id}-${w}x${h}.png`, blob);
};

/* 原始碼 */
const sheet = $('#code'); let text = '';
const copied = on => { $('#copy').innerHTML = on ? t('已複製', 'Copied') : t('複製', 'Copy'); };
const source = async w => {
  const r = await fetch(`source/${w.source}.txt`); if (!r.ok) return;
  text = await r.text(); copied(false); $('#code-name').textContent = w.source + '.py';
  const kit = /^import kit$/m.test(text), base = !kit && w.id !== 'sleigh', sci = text.includes('from scipy') ? t('、SciPy', ', SciPy') : '';   // 需要哪些東西，看程式本身
  const more = kit ? t('，還有共用引擎 <a href="source/kit.txt" download="kit.py">kit.py</a>', ', plus the shared engine <a href="source/kit.txt" download="kit.py">kit.py</a>') : base ? t('，還有 sleigh.py 的原始碼 make_sleigh_v3.py', ', plus make_sleigh_v3.py from sleigh.py') : '';
  $('#code-note').innerHTML = t(`可以下載、執行和學習，禁止商用和重新發布。需要 Python 3、NumPy、Pillow、FFmpeg${sci}${more}。`, `Free to download, run and study. No commercial use or republishing. Needs Python 3, NumPy, Pillow, FFmpeg${sci}${more}.`);
  const pre = sheet.querySelector('pre'); pre.replaceChildren(...text.trimEnd().split('\n').map(l => { const d = document.createElement('div'); d.textContent = l || ' '; return d; }));
  sheet.showModal(); pre.scrollTo(0, 0);
};
$('#shut').onclick = () => sheet.close();
sheet.onclick = e => { if (e.target === sheet) sheet.close(); };
$('#copy').onclick = () => navigator.clipboard.writeText(text).then(() => copied(true)).catch(() => {});
$('#save').onclick = () => save($('#code-name').textContent, new Blob([text], { type: 'text/x-python' }));
$('#files').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(+b.dataset.s); });
$('#steps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { go(+b.dataset.s); scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); } });
document.addEventListener('click', e => {
  const b = e.target.closest('#acts button'), d = b?.dataset, on = $('#sizes').hidden; menu(false);
  if (!b) return;
  if ('watch' in d) { focus(true); $('#leave').focus({ preventScroll: true }); pause(false); go(0); scrollTo(0, 0); }
  else if ('src' in d) source(work); else if ('sizes' in d) menu(on); else if (d.w) wallpaper(...d.w.split('x').map(Number));
});

/* 沒有 WebGL2 的瀏覽器：直接放影片 */
const plain = async () => {
  const f = films[work.id], v = await f.film; if (f.w !== work) return;
  for (const x of stage.querySelectorAll('video')) { x.pause(); x.remove(); }
  v.style.cssText = `position:absolute;left:${box[0] / dpr}px;top:${box[1] / dpr}px;width:${box[2] / dpr}px`; v.ontimeupdate = () => f.w === work && panelSync(v.currentTime);
  stage.append(v); cur = f; run(f);
};
route(); if (!field) { canvas.hidden = true; plain(); addEventListener('hashchange', plain); }
}
