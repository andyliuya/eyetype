import { zhuyinNext, candidates, layout, classify, train } from './logic.js';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const DEFAULT_PHRASES = '是\n不是\n我會痛\n幫我翻身\n太熱了\n太冷了\n我好累\n我很好\n不要擔心\n我想回家\n我想你們\n謝謝\n我愛你';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('eyetype.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('eyetype.' + k, JSON.stringify(v)); } catch {} },
};
const cfg = Object.assign({ grid: innerWidth > 700 ? '3x2' : '2x2', dwell: 1.5, phrases: DEFAULT_PHRASES }, store.get('cfg', {}));

// ---- 文字與注音緩衝 ----
let text = store.get('text', ''), buf = '';
const dict = await (await fetch('dict.json')).json();
const keys = Object.keys(dict).filter(k => k !== '_r');
const showText = () => { $('out').textContent = text; $('buf').textContent = buf; store.set('text', text); };
const append = s => { text += s; showText(); };
// 加護病房不出聲：改成全螢幕大字給旁人看，點一下或 10 秒後收起
let bigTimer;
const showBig = s => {
  if (!s) return;
  $('big').textContent = s; $('big').hidden = false;
  clearTimeout(bigTimer); bigTimer = setTimeout(() => { $('big').hidden = true; }, 10000);
};
$('big').onclick = () => { $('big').hidden = true; };

// ---- 選單樹 ----
const BACK = { label: '↩ 返回', back: true };
const act = (label, fn) => ({ label, fn });
function root() {
  if (buf) {
    const next = zhuyinNext(keys, buf), cand = candidates(dict, dict._r, buf);
    return [
      cand.length ? { label: '選字：' + cand.slice(0, 4).join(''), items: cand.map(c => act(c, () => { append(c); buf = ''; })) } : null,
      next.length ? { label: '下一個注音', items: next.map(z => act(z, () => { buf += z; })) } : null,
      act('⌫ 退一格', () => { buf = buf.slice(0, -1); }),
      act('✕ 取消注音', () => { buf = ''; }),
    ];
  }
  return [
    { label: '常用語', items: cfg.phrases.split('\n').map(s => s.trim()).filter(Boolean).map(p => act(p, () => { append(p); showBig(p); })) },
    { label: '注音', items: zhuyinNext(keys, '').map(z => act(z, () => { buf = z; })) },
    act('放大給人看', () => showBig(text)),
    { label: '更多', items: [
      act('⌫ 刪一字', () => { text = [...text].slice(0, -1).join(''); }),
      act('，', () => append('，')), act('。', () => append('。')), act('？', () => append('？')),
      act('空格', () => append(' ')),
      act('清除全部', () => { text = ''; }),
      act('暫停', () => setPaused(true)),
    ] },
  ];
}

let stack = [], cells = [], cols = 2, rows = 2;
function render(extraClass = {}) {
  const items = stack.length ? stack.at(-1) : root();
  // root 裡暫時沒有的選項是 null，先濾掉
  cells = layout(items.filter(Boolean), cols * rows, stack.length ? BACK : null);
  const g = $('grid');
  g.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  g.style.gridTemplateRows = `repeat(${rows},minmax(0,1fr))`;
  // zy：注音／單字用注音板式的大字
  const short = c => (c.items || [c]).every(x => x.label.length <= 2);
  g.innerHTML = cells.map((c, i) => `<div class="cell ${!c ? 'empty' : c.back ? 'back' : short(c) ? 'zy' : c.items ? 'grp' : ''} ${extraClass[i] || ''}" data-i="${i}"></div>`).join('');
  [...g.children].forEach((el, i) => { el.textContent = cells[i]?.label ?? ''; });
}
function select(i) {
  const c = cells[i];
  if (!c) return;
  if (c.back) stack.pop();
  else if (c.items) stack.push(c.items);
  else { c.fn(); stack = []; showText(); }
  render();
}

// ---- 停留選取（眼動和觸控共用） ----
let cur = -1, acc = 0, cool = 0, last = 0, paused = false;
function tick(z, t) {
  const dt = last ? Math.min(t - last, 100) : 0; last = t;
  if (paused || t < cool || z < 0) return;                 // z<0：不確定／眨眼，進度凍結不歸零
  if (z !== cur) { cur = z; acc = 0; }
  else acc += dt;
  const p = cells[z] ? Math.min(acc / (cfg.dwell * 1000), 1) : 0;
  [...$('grid').children].forEach((el, i) => { el.classList.toggle('on', i === z); el.style.setProperty('--p', i === z ? p : 0); });
  if (p >= 1) { select(z); acc = 0; cool = t + 700; }
}
function setPaused(v) {
  paused = v;
  $('over').hidden = !v;
  $('over').textContent = '已暫停\n閉眼 2 秒繼續（或點這裡）';
  $('status').textContent = v ? '暫停' : '使用中';
}
$('over').onclick = () => setPaused(false);

// ---- 眼動 ----
let landmarker, video = $('cam');
async function startCamera() {
  $('status').textContent = '載入中…';
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640, height: 480 }, audio: false });
  video.srcObject = stream;
  await video.play();
  if (!landmarker) {
    const { FaceLandmarker, FilesetResolver } = await import(MP + '/vision_bundle.mjs');
    const fs = await FilesetResolver.forVisionTasks(MP + '/wasm');
    const opts = d => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true });
    landmarker = await FaceLandmarker.createFromOptions(fs, opts('GPU')).catch(() => FaceLandmarker.createFromOptions(fs, opts('CPU')));
  }
}

// 每格的特徵：眼球方向 blendshape、虹膜在眼眶內的相對位置、鼻尖位置（容許些微轉頭）
let ema = null, lastVT = -1;
function readFace() {
  if (video.currentTime === lastVT) return undefined;
  lastVT = video.currentTime;
  const r = landmarker.detectForVideo(video, performance.now());
  if (!r.faceLandmarks?.length) return null;
  const b = Object.fromEntries(r.faceBlendshapes[0].categories.map(c => [c.categoryName, c.score]));
  const L = r.faceLandmarks[0];
  const rel = (iris, a, c, t, d) => [(L[iris].x - L[a].x) / (L[c].x - L[a].x), (L[iris].y - L[t].y) / ((L[d].y - L[t].y) || 1e-3)];
  const f = [
    b.eyeLookOutLeft - b.eyeLookInLeft, b.eyeLookUpLeft - b.eyeLookDownLeft,
    b.eyeLookInRight - b.eyeLookOutRight, b.eyeLookUpRight - b.eyeLookDownRight,
    ...rel(468, 33, 133, 159, 145), ...rel(473, 362, 263, 386, 374), L[1].x, L[1].y,
  ];
  ema = ema ? ema.map((v, i) => v * 0.7 + f[i] * 0.3) : f;
  return { f: ema, blink: (b.eyeBlinkLeft + b.eyeBlinkRight) / 2 };
}
const frame = () => new Promise(r => requestAnimationFrame(r));

async function calibrate() {
  stack = []; render();
  const samples = [], blinks = [];
  $('over').hidden = false;
  $('over').textContent = '校正：請盯著出現的紅點，不用動頭';
  await new Promise(r => setTimeout(r, 2500));
  $('over').hidden = true;
  for (let i = 0; i < cols * rows; i++) {
    render({ [i]: 'target' });
    const t0 = performance.now(), ss = [], bb = [];
    while (performance.now() - t0 < 2200) {
      await frame();
      const s = readFace();
      if (s && performance.now() - t0 > 900) { ss.push(s.f); bb.push(s.blink); } // 前 0.9 秒讓眼睛移過去
    }
    if (ss.length < 5) { alertOver('看不到臉，請調整位置後重新校正'); return null; }
    samples.push(ss); blinks.push(bb.reduce((a, v) => a + v, 0) / bb.length);
  }
  const model = train(samples);
  model.blinkThr = Math.min(0.92, Math.max(...blinks) + 0.25); // 往下看時眼皮也會垂，閉眼門檻要高於校正時最大值
  store.set('model.' + cfg.grid, model);
  return model;
}
function alertOver(msg) { $('over').hidden = false; $('over').textContent = msg; $('status').textContent = '有問題'; }

let running = 0;
async function runEye(useSaved) {
  const id = ++running;
  try { await startCamera(); } catch (e) { alertOver('無法開啟鏡頭：' + e.message); return; }
  try { await navigator.wakeLock?.request('screen'); } catch {}
  const model = (useSaved && store.get('model.' + cfg.grid)) || await calibrate();
  if (!model || id !== running) return;
  paused = false; $('over').hidden = true; $('status').textContent = '使用中';
  stack = []; render();
  let closedSince = 0, toggled = false;
  while (id === running) {
    await frame();
    const t = performance.now(), s = readFace();
    if (s === undefined) continue;
    if (!s) { $('status').textContent = '找不到臉'; tick(-1, t); continue; }
    if (!paused) $('status').textContent = '使用中';
    if (s.blink > model.blinkThr) {
      closedSince ||= t;
      if (!toggled && t - closedSince > 2000) { setPaused(!paused); toggled = true; }
      tick(-1, t); continue;
    }
    closedSince = 0; toggled = false;
    tick(classify(s.f, model), t);
  }
}

// ---- 觸控／滑鼠模式 ----
let simZone = -1;
async function runTouch() {
  const id = ++running;
  video.srcObject?.getTracks().forEach(t => t.stop());
  paused = false; $('over').hidden = true; $('status').textContent = '觸控模式';
  stack = []; render();
  while (id === running) { await frame(); tick(simZone, performance.now()); }
}
const zoneAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.cell'); return el ? +el.dataset.i : -1; };
$('grid').addEventListener('pointermove', e => { simZone = zoneAt(e); });
$('grid').addEventListener('pointerleave', () => { simZone = -1; });
$('grid').addEventListener('click', e => { const i = zoneAt(e); if (i >= 0 && running && !paused) select(i); });

// ---- 設定 ----
const dlg = $('settings');
function openSettings() {
  $('gridSel').value = cfg.grid; $('dwell').value = cfg.dwell; $('dwellVal').textContent = cfg.dwell; $('phrases').value = cfg.phrases;
  $('goSaved').disabled = !store.get('model.' + cfg.grid);
  dlg.showModal();
}
$('dwell').oninput = e => { $('dwellVal').textContent = e.target.value; };
$('gridSel').onchange = e => { $('goSaved').disabled = !store.get('model.' + e.target.value); };
function applySettings() {
  cfg.grid = $('gridSel').value; cfg.dwell = +$('dwell').value; cfg.phrases = $('phrases').value || DEFAULT_PHRASES;
  store.set('cfg', cfg);
  [cols, rows] = cfg.grid.split('x').map(Number);
  dlg.close();
}
$('goEye').onclick = () => { applySettings(); runEye(false); };
$('goSaved').onclick = () => { applySettings(); runEye(true); };
$('goTouch').onclick = () => { applySettings(); runTouch(); };
$('setBtn').onclick = () => { running++; openSettings(); };

[cols, rows] = cfg.grid.split('x').map(Number);
showText(); render(); openSettings();
