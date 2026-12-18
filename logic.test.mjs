// node logic.test.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { zhuyinNext, candidates, layout, classify, train } from './logic.js';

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
console.log('ok');
