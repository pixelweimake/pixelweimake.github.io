{
const $ = s => document.querySelector(s), root = document.documentElement, body = document.body;
const t = (zh, en) => `<span lang="zh-Hant">${zh}</span><span lang="en">${en}</span>`;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width:640px)');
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
  <div class="more" hidden><p>${t(w.zh[1], w.en[1])}${(w.refs || []).map(r => ` <span lang="zh-Hant"><a href="${r[1]}" target="_blank" rel="noopener">看實景：${r[0]}</a></span><span lang="en"><a href="${r[3]}" target="_blank" rel="noopener">See the real place: ${r[2]}</a></span>`).join('')}</p>
  <div class="code">${w.code.map((c, i) => `<button type="button" data-s="${c[1]}"><i>${w.line + i}</i><span>${paint(c[0], 99)}</span></button>`).join('')}</div></div></li>`).join('');

/* 四個入口：Watch、Source、Reel、桌布 */
const icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const touch = matchMedia('(pointer:coarse)').matches;
const desk = `<button type="button" data-w="3840x2160">${t('電腦', 'Desktop')}<small>3840×2160</small></button>`, phone = `<button type="button" data-w="1290x2796">${t('手機', 'Phone')}<small>1290×2796</small></button>`;
const acts = () => {
  const w = work, off = (n, x) => `<span class="act off">${icon(n)}${x}</span>`;
  $('#acts').innerHTML = `<button class="act main" type="button" data-watch>${icon('play')}Watch</button>
    ${w.source ? `<button class="act" type="button" data-src>${icon('code')}Source</button>` : off('code', 'Source')}
    ${w.ig ? `<a class="act" href="${w.ig}" target="_blank" rel="noopener">${icon('reel')}Reel</a>` : off('reel', t('未發布', 'Soon'))}
    ${w.wip ? off('down', t('桌布', 'Wallpaper')) : `<button class="act" type="button" data-sizes aria-expanded="false" aria-controls="sizes">${icon('down')}${t('桌布', 'Wallpaper')}</button>`}
    <div id="sizes" hidden>${touch ? phone + desk : desk + phone}</div>`;
};
const menu = on => { $('#sizes').hidden = !on; $('[data-sizes]')?.setAttribute('aria-expanded', on); };

/* 影片：先顯示完成畫面的圖，整支下載完才接上，播放途中就不會因為網路停下來 */
const films = {}, files = {};
const jump = (v, s) => new Promise(ok => { const t = setTimeout(ok, 3000); v.addEventListener('seeked', () => { clearTimeout(t); ok(); }, { once: true }); v.currentTime = s; });
const fetched = async f => {                                         // 下載時把進度寫在播放列
  const r = await fetch(`films/${f.w.id}.mp4`, { signal: f.stop.signal }); if (!r.ok) throw Error(r.status);
  const all = +r.headers.get('content-length'), parts = [], rd = r.body.getReader(); let n = 0;
  for (let e; !(e = await rd.read()).done;) { parts.push(e.value); n += e.value.length; if (all && f.w === work) $('#clock').value = Math.min(99, Math.floor(n / all * 100)) + '%'; }
  return new Blob(parts, { type: 'video/mp4' });
};
const film = w => films[w.id] ??= (() => {
  const f = { w, img: new Image(), v: null, stop: new AbortController() };
  f.still = new Promise((ok, no) => { f.img.onload = ok; f.img.onerror = no; f.img.src = `stills/${w.id}.jpg`; });
  f.film = (async () => {
    f.url = files[w.id] ??= URL.createObjectURL(await fetched(f));
    const v = f.el = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto' });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none'; v.ariaHidden = 'true'; body.append(v);
    const ready = new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; }); v.src = f.url; v.load(); await ready;
    await jump(v, w.open); return f.v = v;
  })();
  f.film.catch(() => { if (films[w.id] === f) delete films[w.id]; });
  return f;
})();
const tidy = () => {                                                 // 手機能同時開的影片有限，沒在用的就放掉（檔案留著）
  for (const f of Object.values(films)) if (f !== cur && f !== next && f.w !== work) {
    f.stop.abort(); delete films[f.w.id];
    if (f.el) { f.el.pause(); f.el.removeAttribute('src'); f.el.load(); f.el.remove(); }
  }
};

let cur = null, next = null, start = 0, paused = still, dirty = true;
const field = Field(canvas, document.fonts.load('40px Films', '@#').catch(() => {}));
const run = f => { if (f && !f.v && !films[f.w.id] && !paused) { const w = f.w; work = null; return open(w); } if (f?.v) paused ? f.v.pause() : f.v.play().catch(e => { if (e.name === 'NotAllowedError') { paused = true; playLabel(); } }); }; // 例如 iPhone 低耗電模式不給自動播放
const wait = on => body.classList.toggle('loading', on);
const open = async w => {
  if (w === work) return;
  work = w; label(); acts();
  for (const x of WORKS) { const li = $('#li-' + x.id), on = x === w; li.querySelector('.more').hidden = !on; on ? li.firstChild.setAttribute('aria-current', 'true') : li.firstChild.removeAttribute('aria-current'); }
  seek.max = w.secs; for (const b of document.querySelectorAll('.track b')) b.remove();
  seek.insertAdjacentHTML('beforebegin', w.code.map(c => `<b style="left:calc(6px + (100% - 12px) * ${c[1] / w.secs})"></b>`).join(''));
  $('#steps').innerHTML = w.steps.map((s, i) => `<li><button type="button" data-s="${s[0]}"><img src="steps/${w.id}-${i + 1}.jpg" alt="" width="720" height="1280" loading="lazy"><b>${s[0].toFixed(1)} s</b><p>${t(s[1], s[2])}</p></button></li>`).join('');
  const f = film(w); f.film.catch(() => {}); if (f.v) { f.v.pause(); await jump(f.v, w.open); } else { panelSync(w.open); await f.still; }
  if (work !== w) return;
  if (next) { cur?.v?.pause(); cur = next; field?.swap(); }       // 上一次換場還沒結束就直接接手
  if (cur !== f) { next = f; start = performance.now(); } else next = null;
  dirty = true; run(f); wait(!f.v); tidy();
  if (f.v) return;
  await f.film.catch(() => {}); if (work !== w || films[w.id] && films[w.id] !== f) return;
  wait(false); dirty = true;
  if (f.v) run(f); else { paused = true; playLabel(); $('#clock').value = '--'; }   // 下載失敗：按播放會重試
};
const route = () => open(WORKS.find(w => '#' + w.id === location.hash) || WORKS[0]);
addEventListener('hashchange', route);

/* 版面：影片寬度取 180 的倍數，每格字元剛好是整數像素，才不會糊 */
let box = [0, 0, 1, 1], dpr = 1;
const layout = () => {
  dpr = Math.min(devicePixelRatio || 1, 3);
  const phone = matchMedia('(max-width:640px)').matches, focus = body.classList.contains('focus'), w = stage.clientWidth, h = stage.clientHeight;
  const left = phone || focus ? 0 : panel.offsetWidth, bar = phone ? 0 : focus ? 84 : 102, pad = phone ? 0 : focus ? 8 : 20, deck = phone && focus ? $('#deck').offsetHeight : 0;
  const right = left ? parseFloat(getComputedStyle(panel).paddingLeft) - pad : 0; // 左右留白一樣寬
  const room = Math.min(w - left - right - pad * 2, (h - bar - pad * 2) * .75, phone ? 1e4 : focus ? 1080 : Math.max(560, h * .58)) * dpr;
  const step = phone ? 1 : room < 540 || focus ? 90 : 180, sw = Math.floor(room / step + .02) * step, sh = sw / .75;
  box = [Math.round((left + (w - left - right) / 2) * dpr - sw / 2), phone && !focus ? 0 : Math.max(0, Math.round((h - bar - deck) * dpr / 2 - sh / 2)), sw, sh];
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
  if (!next && canvas.getBoundingClientRect().bottom < 0) { if (f.v) panelSync(f.v.currentTime); return; }   // 捲過去看不到就不畫，省電
  const tick = f.v && Math.floor(f.v.currentTime * 30);               // 影片每秒 30 格，沒有新的一格就不重傳，手機才不會吃力
  const fresh = dirty || next || tick !== f.tick; if (!fresh) return; f.tick = tick;
  dirty = false;
  const k = next ? still ? 1 : Math.min(1, (now - start) / 1300) : 0;
  if (cur) field.load(pic(cur), false);
  if (next) field.load(pic(next), true);
  field.draw(Math.round(stage.clientWidth * dpr), Math.round(stage.clientHeight * dpr), box,
    { loupe: [mouse.x * dpr, mouse.y * dpr, mouse.r * Math.min(96 * dpr, box[2] * .2)], k, spill: small.matches && body.classList.contains('focus') ? .6 : .3 });
  if (k >= 1) { cur?.v?.pause(); cur = next; next = null; field.swap(); dirty = true; tidy(); }
  if (f.w === work && f.v) panelSync(f.v.currentTime);
};
layout(); requestAnimationFrame(frame);

/* 播放列 */
const playLabel = () => { $('#play').innerHTML = icon(paused ? 'play' : 'pause'); $('#play').ariaLabel = paused ? '播放 Play' : '暫停 Pause'; };
playLabel();
const pause = on => { paused = on; playLabel(); run(next || cur); };
$('#play').onclick = () => pause(!paused);
/* 看門狗：該播卻沒在動，先再按一次播放，還是不動就跳一小步，最後重新載入影片 */
let last = -1, stuck = 0;
setInterval(async () => {
  const f = next || cur, v = f?.v; if (!v || paused || document.hidden || v.seeking && stuck < 4) return;
  if (v.currentTime !== last) { last = v.currentTime; stuck = 0; return wait(false); }
  wait(true); stuck++;
  if (stuck === 4) v.currentTime = Math.max(0, last - .05);
  else if (stuck === 8) { const at = last; stuck = 0; v.load(); await new Promise(ok => { v.addEventListener('loadeddata', ok, { once: true }); setTimeout(ok, 4000); }); await jump(v, at); }
  if (f === (next || cur)) run(f);
}, 500);
const go = async s => { const f = film(work), v = f.v || await f.film.catch(() => null); if (v && f.w === work) { await jump(v, s); dirty = true; } };
seek.oninput = () => go(+seek.value);
const focus = on => { body.classList.toggle('focus', on); layout(); if (!on) $('[data-watch]')?.focus({ preventScroll: true }); };
/* 手機按上一頁：先關掉 Watch 或原始碼，不會離開網站 */
const enter = () => { try { history.pushState({ layer: 1 }, ''); } catch {} };
const back = () => { if (history.state?.layer) history.back(); else if (body.classList.contains('focus')) focus(false); };
addEventListener('popstate', () => { if (history.state?.layer) return; if ($('#code').open) $('#code').close(); if (body.classList.contains('focus')) focus(false); });
$('#leave').onclick = back;
const up = () => scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
$('#home').onclick = up;
const bar = () => body.classList.toggle('scrolled', scrollY > 8); addEventListener('scroll', bar, { passive: true }); bar();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { run(next || cur); dirty = true; } });
stage.addEventListener('click', e => {                               // 點影片：播放或暫停
  const b = stage.getBoundingClientRect(), x = (e.clientX - b.left) * dpr - box[0], y = (e.clientY - b.top) * dpr - box[1];
  if (x >= 0 && y >= 0 && x < box[2] && y < box[3] && $('#sizes').hidden) pause(!paused);
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#code').open) { if (!$('#sizes').hidden) menu(false); else if (body.classList.contains('focus')) back(); }
  if (e.key === ' ' && e.target === body) { e.preventDefault(); pause(!paused); }
});

/* 存檔 */
const save = async (name, blob) => {
  if (window.claude?.use) { const d = await claude.use('downloads'); if (d) return d.save({ filename: name, data: blob }).catch(() => {}); } // claude.ai 預覽頁專用
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
};

const photo = async (name, blob) => {                                // 手機用分享選單，才能直接存到照片
  const files = [new File([blob], name, { type: 'image/png' })];
  if (touch && !window.claude && navigator.canShare?.({ files })) try { return await navigator.share({ files }); } catch (e) { if (e.name === 'AbortError') return; }
  await save(name, blob);
};

/* 桌布：完成畫面加上外圍的字元，依桌布尺寸重新排 */
const wallpaper = async (w, h) => {
  while (next) await new Promise(ok => setTimeout(ok, 100));
  const f = film(work); await f.still;
  const sw = Math.min(Math.round(h * .75 * .94 / 180), Math.floor(w / 180)) * 180, sh = sw / .75;
  field.load(f.img, false); field.draw(w, h, [Math.round((w - sw) / 2), Math.round((h - sh) / 2), sw, sh], { spill: w > h ? .55 : .42 });
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png')); dirty = true;
  await photo(`pixel-weimake-${f.w.id}-${w}x${h}.png`, blob);
};

/* 原始碼 */
const sheet = $('#code'); let text = '';
const copied = on => { $('#copy').innerHTML = on ? t('已複製', 'Copied') : t('複製', 'Copy'); };
const source = async w => {
  const r = await fetch(`source/${w.source}.txt`); if (!r.ok) return;
  text = await r.text(); copied(false); if (sheet.open) return; $('#code-name').textContent = w.source + '.py';
  const kit = /^import kit$/m.test(text), base = !kit && w.id !== 'sleigh', sci = text.includes('from scipy') ? t('、SciPy', ', SciPy') : '';   // 需要哪些東西，看程式本身
  const more = kit ? t('，還有共用引擎 <a href="source/kit.txt" download="kit.py">kit.py</a>', ', plus the shared engine <a href="source/kit.txt" download="kit.py">kit.py</a>') : base ? t('，還有 sleigh.py 的原始碼 make_sleigh_v3.py', ', plus make_sleigh_v3.py from sleigh.py') : '';
  $('#code-note').innerHTML = t(`可以下載、執行和學習，禁止商用和重新發布。需要 Python 3、NumPy、Pillow、FFmpeg${sci}${more}。`, `Free to download, run and study. No commercial use or republishing. Needs Python 3, NumPy, Pillow, FFmpeg${sci}${more}.`);
  const pre = sheet.querySelector('pre'); pre.replaceChildren(...text.trimEnd().split('\n').map(l => { const d = document.createElement('div'); d.textContent = l || ' '; return d; }));
  enter(); sheet.showModal(); pre.scrollTo(0, 0);
};
$('#shut').onclick = () => sheet.close(); sheet.addEventListener('close', back);
sheet.onclick = e => { if (e.target === sheet) sheet.close(); };
$('#copy').onclick = () => navigator.clipboard.writeText(text).then(() => { copied(true); setTimeout(copied, 2000, false); }).catch(() => {});
$('#save').onclick = () => save($('#code-name').textContent, new Blob([text], { type: 'text/x-python' }));
$('#files').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(+b.dataset.s); if (small.matches && (b || e.target.closest('.name'))) up(); }); // 手機上影片在上面，點了就帶回去看
$('#steps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { go(+b.dataset.s); up(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('#acts button'), d = b?.dataset, on = $('#sizes').hidden; menu(false);
  if (!b) return;
  if ('watch' in d) { enter(); scrollTo(0, 0); focus(true); $('#leave').focus({ preventScroll: true }); pause(false); go(0).then(() => run(next || cur)); }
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
