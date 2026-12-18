// node logic.test.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { zhuyinNext, candidates, layout, classify, train, separation, gazePoint } from './logic.js';

const dict = JSON.parse(readFileSync(new URL('./dict.json', import.meta.url)));
const keys = Object.keys(dict).filter(k => k !== '_r');

assert.ok(zhuyinNext(keys, '').includes('ㄅ'));
assert.ok(!zhuyinNext(keys, '').some(c => 'ˊˇˋ˙'.includes(c))); // 不能以聲調開頭
assert.ok(!zhuyinNext(keys, 'ㄅ').includes('ㄅ'));           // ㄅㄅ 不存在
assert.ok(zhuyinNext(keys, 'ㄨㄛ').includes('ˇ'));
assert.deepStrictEqual(zhuyinNext(keys, 'ㄨㄛˇ'), []);
assert.strictEqual(candidates(dict, dict._r, 'ㄨㄛˇ')[0], '我');
assert.strictEqual(candidates(dict, dict._r, 'ㄕ')[0], '是');   // 不打聲調也能排出常用字
assert.strictEqual(candidates(dict, dict._r, 'ㄉㄜ')[0], '的');

const items = [...'abcdefghij'].map(label => ({ label }));
const back = { label: '返回' };
const c = layout(items, 4, back);
assert.strictEqual(c.length, 4);
assert.strictEqual(c[3], back);
assert.deepStrictEqual(c.slice(0, 3).flatMap(x => x.items.map(i => i.label)).join(''), 'abcdefghij');
assert.deepStrictEqual(layout(items.slice(0, 2), 6, null).filter(Boolean).length, 2);

const m = train([[[0, 0], [0.1, 0]], [[1, 1], [1.1, 1]]]);
assert.strictEqual(classify([0.05, 0], m), 0);
assert.strictEqual(classify([1, 1.05], m), 1);
assert.strictEqual(classify([0.55, 0.5], m), -1);              // 正中間＝不確定

// 校正時某特徵剛好幾乎不抖（B），使用時一飄就不能壓過明確的特徵（A 明顯在第 0 格）
const jitter = (a, sa, b, sb) => [-1, 1, -1, 1, 0, 0].map((k, i) => [a + k * sa * (i % 3 ? 1 : 0.5), b + k * sb]);
const m2 = train([jitter(0, 0.05, 0, 0.001), jitter(1, 0.05, 0.5, 0.001)]);
assert.strictEqual(classify([0.1, 0.3], m2), 0);

// 分離度：眼睛真的有轉（格子中心差很多）→ 分得開；只有雜訊 → 分不開
const noisy = c => [...Array(20).keys()].map(k => c.map(v => v + (k % 2 ? 0.01 : -0.01)));
const good = train([noisy([0, 0]), noisy([0.1, 0]), noisy([0, 0.1]), noisy([0.1, 0.1])]);
assert.ok(separation(good, 2).every(p => p.d > 2));
const flat = train([noisy([0, 0]), noisy([0.1, 0]), noisy([0, 0.002]), noisy([0.1, 0.002])]); // 上下幾乎沒差
const weak = separation(flat, 2).filter(p => p.d < 2);
assert.deepStrictEqual(weak.map(p => p.dir).sort(), ['上下', '上下']);

// 只有隨時間漂移（眼睛沒動）：雖然每格中心不同，最後回看第 0 格也漂走了 → 要判定分不開
const driftModel = train([0, 1, 2, 3].map(z => noisy([0.05 * z, 0.05 * z])), noisy([0.2, 0.2]));
assert.ok(separation(driftModel, 2).some(p => p.d < 2));
// 眼睛真的有轉：回看第 0 格回到原處 → 分得開
const goodAgain = train([noisy([0, 0]), noisy([0.1, 0]), noisy([0, 0.1]), noisy([0.1, 0.1])], noisy([0.003, 0]));
assert.ok(separation(goodAgain, 2).every(p => p.d > 2));

// 數值壞掉或每格中心都一樣（畫面凍結）時，不能預設成第 0 格（左上角）
assert.strictEqual(classify([NaN, 0], m), -1);
const frozen = train([[[0.3, 0.3], [0.3, 0.3]], [[0.3, 0.3], [0.3, 0.3]], [[0.3, 0.3], [0.3, 0.3]]]);
assert.strictEqual(classify([0.3, 0.3], frozen), -1);
assert.strictEqual(classify([0.5, 0.1], frozen), -1);
console.log('ok');

// 紅點：距離一樣 → 在正中間；明顯靠近某格 → 幾乎在那格中心
const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }];
assert.deepStrictEqual(gazePoint([3, 3, 3, 3], pts), { x: 50, y: 50 });
const p = gazePoint([0.5, 20, 20, 30], pts);
assert.ok(p.x < 1 && p.y < 1);
console.log('ok 紅點');
