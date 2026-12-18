// 由 McBopomofo (MIT) 的 BPMFBase.txt + phrase.occ 產生 dict.json：{讀音: "依常用度排序的字"}
// 用法：node tools/build_dict.mjs <BPMFBase.txt> <phrase.occ> > dict.json
import { readFileSync } from 'node:fs';
const [base, occ] = process.argv.slice(2).map(p => readFileSync(p, 'utf8').split('\n'));
const freq = new Map();
for (const l of occ) { const [w, n] = l.split(' '); if ([...w].length === 1) freq.set(w, +n); }
const dict = {};
for (const l of base) {
  const [ch, reading, , , set] = l.trim().split(/\s+/);
  if (set !== 'big5' || !/^[ㄅ-ㄩ][ㄅ-ㄩ˙ˊˇˋ]*$/.test(reading)) continue; // 只收常用字、注音開頭的讀音
  (dict[reading] ??= []).push(ch);
}
for (const r in dict) dict[r] = [...new Set(dict[r])].sort((a, b) => (freq.get(b) || 0) - (freq.get(a) || 0)).join('');
// _r：所有字依常用度排序，供「不打聲調」時跨聲調合併排序
const all = [...new Set(Object.values(dict).join(""))];
dict._r = all.filter(c => freq.has(c)).sort((a, b) => freq.get(b) - freq.get(a)).join("");
process.stdout.write(JSON.stringify(dict));
