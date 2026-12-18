# 眼動打字

給臥床、無法用手的人：用手機或平板的前鏡頭偵測眼睛看哪一格，**看著停住就選中**，可以選常用語（會念出來）或用注音打國字。純網頁，不用安裝。

## 使用
1. 用 Chrome / Safari 開網址，允許使用鏡頭。手機或平板固定在病人正前方 40–60 公分，光線充足。
2. 設定格數（手機 2×2、平板 3×2）、停留時間，按「開始」。
3. 校正：依序盯著每一格的紅點約 2 秒。換位置或換人就重新校正。
4. 使用：看著某格直到它填滿就選中。**閉眼 2 秒＝暫停／繼續**。空白格是讓眼睛休息的地方。
5. 打國字：注音 → 一個個選注音（只會出現字典裡存在的組合，聲調可省略）→ 選字。

照護者可以用「觸控／滑鼠模式」先試用。

## 限制
- 前鏡頭不是專業眼動儀，只能分辨幾個大區塊；頭部大幅移動後要重新校正。
- 臉部偵測用 Google MediaPipe（在瀏覽器本機運算，影像不會上傳）。

## 開發
- 純靜態檔：`index.html`、`app.js`、`logic.js`、`dict.json`。
- 自測：`node logic.test.mjs`
- 字典由 [McBopomofo 小麥注音](https://github.com/openvanilla/McBopomofo)（MIT）的 `BPMFBase.txt`、`phrase.occ` 產生：`node tools/build_dict.mjs BPMFBase.txt phrase.occ > dict.json`
