// 純邏輯（無 DOM），方便用 node 自測
export const TONES = 'ˊˇˋ˙';

// buf 之後還能接哪些注音／聲調（只列出字典裡真的有的組合）
export function zhuyinNext(keys, buf) {
  const out = new Set();
  for (const k of keys) if (k.length > buf.length && k.startsWith(buf)) out.add(k[buf.length]);
  if (TONES.includes(buf.at(-1))) out.clear(); // 已打聲調就結束
  return [...out].sort((a, b) => order(a) - order(b));
}
const ORDER = 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ' + TONES;
const order = c => ORDER.indexOf(c);

// 候選字：沒打聲調就合併五聲，依常用度排序
export function candidates(dict, rank, buf) {
  if (TONES.includes(buf.at(-1))) return [...(dict[buf] || '')];
  const all = ['', ...TONES].flatMap(t => [...(dict[buf + t] || '')]);
  const r = c => { const i = rank.indexOf(c); return i < 0 ? 1e9 : i; };
  return [...new Set(all)].sort((a, b) => r(a) - r(b));
}

// 把 items 排進 n 格；放不下就平均分組，每組變成可再展開的一格
export function layout(items, n, back) {
  const slots = n - (back ? 1 : 0);
  let cells;
  if (items.length <= slots) cells = items.slice();
  else {
    cells = [];
    const size = Math.ceil(items.length / slots);
    for (let i = 0; i < items.length; i += size) {
      const g = items.slice(i, i + size);
      cells.push(g.length === 1 ? g[0] : { label: preview(g), items: g });
    }
  }
  if (back) cells.push(back);
  while (cells.length < n) cells.push(null); // 空格＝讓眼睛休息的地方
  return cells;
}
// 單字（注音、候選字）像注音板一樣全部列出；長的（常用語）只列前幾個
const preview = g => {
  const n = g.every(x => x.label.length <= 2) ? 24 : 4;
  return g.slice(0, n).map(x => x.label).join(' ') + (g.length > n ? ' …' : '');
};

export const dists = (f, model) => model.centers.map(c => c.reduce((s, v, i) => s + ((f[i] - v) * model.scale[i]) ** 2, 0));

// 校正後的最近中心分類；兩個最近中心距離太接近就回 -1（不確定，不累計停留）
// 數值壞掉（NaN）一律回 -1：排序遇到 NaN 會原地不動，結果永遠是第 0 格（左上角）
export function classify(f, model) {
  const d = dists(f, model);
  if (!d.every(Number.isFinite)) return -1;
  const idx = [...d.keys()].sort((a, b) => d[a] - d[b]);
  if (idx.length > 1 && d[idx[0]] >= 0.85 ** 2 * d[idx[1]]) return -1; // 用乘法：兩個都是 0 時也算不確定
  return idx[0];
}

// 由每格的樣本算中心與各特徵的權重。
// 只用類內標準差當權重時，校正那 1 秒剛好很穩的特徵會被過度信任，之後一飄就主導判斷；
// 所以加上「格與格之間距離的一半」當下限：一個特徵最多被信任到半格的精度。
// again：校正最後再看一次第 0 格的樣本。前後兩次的差距＝這段時間的漂移（追蹤器收斂、頭或手機慢慢移動），
// 跟格內抖動合起來當雜訊，才不會把漂移誤當成「眼睛有轉、分得開」。
export function train(samples, again = null) {
  const dim = samples[0][0].length, mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const centers = samples.map(ss => [...Array(dim).keys()].map(i => mean(ss.map(s => s[i]))));
  const within = [...Array(dim).keys()].map(i => {
    const w2 = mean(samples.flatMap((ss, z) => ss.map(s => (s[i] - centers[z][i]) ** 2)));
    const rep = again ? mean(again.map(s => s[i])) - centers[0][i] : 0;
    return Math.sqrt(w2 + rep ** 2);
  });
  const scale = within.map((w, i) => {
    const c = centers.map(x => x[i]), between = mean(c.map(v => (v - mean(c)) ** 2));
    return 1 / (Math.sqrt(w ** 2 + between / 4) + 1e-3);
  });
  return { centers, scale, within };
}

// 即時眼動位置（紅點）：依跟每格的距離加權平均各格中心點；越近權重越大，不確定時就落在格子之間
export function gazePoint(d, pts) {
  const m = Math.min(...d), w = d.map(v => Math.exp(-(v - m) / 2));
  const s = w.reduce((a, v) => a + v, 0);
  return { x: pts.reduce((a, p, k) => a + p.x * w[k], 0) / s, y: pts.reduce((a, p, k) => a + p.y * w[k], 0) / s };
}

// 每兩格分不分得開：中心差距 ÷ 校正時的抖動量（只有雜訊時約 1，眼睛真的有轉會遠大於 2）
export function separation(model, cols) {
  const out = [];
  model.centers.forEach((a, i) => model.centers.forEach((b, j) => {
    if (j <= i) return;
    const d = Math.sqrt(a.reduce((s, v, k) => s + ((v - b[k]) / Math.max(model.within[k], 1e-4)) ** 2, 0));
    const dir = Math.floor(i / cols) === Math.floor(j / cols) ? '左右' : i % cols === j % cols ? '上下' : '斜對角';
    out.push({ i, j, d, dir });
  }));
  return out;
}
