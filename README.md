# 票選之魂

一款 2D 橫向捲軸魂類遊戲，以虛構的台灣政治諷刺為題材。打開網頁就能玩，不用安裝。

**▶ 線上試玩：https://ruijun711.github.io/soul-game/**

> 本作人物與情節純屬虛構，不指涉任何真實人物或政黨。

## 故事

選舉前夜，城市被「選票瘴氣」籠罩，所有人都變成只會喊口號的狂熱者。你是一位無黨籍的里長候選人，帶著一把紀念品木劍，穿過選舉夜的街道和廟口夜市，闖進議事殿堂，挑戰連任第十屆的萬年議員。

## 怎麼玩

用瀏覽器（Chrome、Edge、Firefox）打開 `index.html` 就能開始。

| 按鍵 | 動作 |
|---|---|
| ← → 或 A D | 移動 |
| 空白鍵 | 跳躍（↓ + 空白鍵：穿過木板） |
| Shift | 翻滾（有無敵時間，耗耐力） |
| J | 輕攻擊（連按可打三段） |
| K | 重攻擊（慢，但傷害高，可打斷揮旗手） |
| L | 吃便當補血（吃的時候不能動） |
| E | 進入服務處：休息與升級 |
| Enter | 標題畫面繼續上次進度 |

## 系統

- **血量與耐力**：攻擊、翻滾都耗耐力，耐力用完就只能挨打
- **便當**：一次 3 個，每個回復 45% 血量
- **服務處**：休息會補滿血量、耐力和便當，但小怪也會全部復活；同時也是存檔點
- **選票**：打倒敵人得到選票，在服務處用來升級血量、耐力或攻擊
- **落選**：死亡後選票掉在原地，回去就能撿回；在撿回前再死一次，選票就沒了

## 關卡

1. **選舉夜街道**：教學區，有助選員和揮旗手
2. **街道服務處**
3. **廟口夜市**：選天宮、小吃攤，有宣傳車和網軍小精靈
4. **議事殿堂大門**：Boss 前最後一個服務處
5. **議事殿堂**：Boss 戰

## 敵人

| 敵人 | 行為 |
|---|---|
| 助選員 | 走過來，近距離甩傳單 |
| 揮旗手 | 攻擊距離長，揮旗前有明顯預兆 |
| 宣傳車 | 按喇叭「叭叭！」之後直線衝撞，要跳過或翻滾躲開 |
| 網軍小精靈 | 在空中飛，丟留言彈幕 |

### Boss：萬年議員

- **第一階段**：拍桌衝撞、丟文件夾、麥克風音波
- **第二階段**（血量剩一半）：大喊「我抗議！！」後狂暴，招式變快，新增**灑票雨**和**搶主席台**（跳躍砸地，落地有震波）

每一招出手前都有預兆動作，可以學起來躲。

## 專案結構

```
index.html            遊戲入口
js/game.js            遊戲程式（物理、戰鬥、敵人、Boss、介面、背景）
js/sprites.js         打包好的精靈圖（由 tools/pack_sprites.py 產生）
tools/gen_specs.py    用程式畫出所有角色，輸出 PixelSpec 檔
tools/pack_sprites.py 把繪製好的圖片打包成 js/sprites.js
art/specs/            每個角色的 PixelSpec 檔
```

## 美術

所有美術都是用程式繪製的，沒有使用 AI 生圖：

- **角色和道具**：在 `tools/gen_specs.py` 中用程式畫成像素圖，再用 [agent-sprite-forge](https://github.com/0x0funky/agent-sprite-forge) 的 codeart2d 工具輸出成 PNG，並做品質檢查
- **背景**：在 `js/game.js` 中直接用 Canvas 繪製

### 修改角色外觀

需要 Python 3、numpy、Pillow，以及 agent-sprite-forge 插件。

```bash
python tools/gen_specs.py
# 對每個角色執行 codeart2d 的 render_pixelspec.py，輸出到 art/out/<名稱>
python "<codeart2d 路徑>/scripts/render_pixelspec.py" --spec art/specs/player.pixelspec.json --output-dir art/out/player --preview-scale 4
python tools/pack_sprites.py
```

角色名稱：`player`、`worker`、`waver`、`truck`、`imp`、`boss`、`office`、`items`。

### 調整難度

數值都在 `js/game.js`，例如：

- Boss 血量：`makeBoss()` 中的 `hp`、`max`
- 玩家攻擊傷害：`SWING`
- 敵人血量和掉落選票：`makeEnemy()`
- 升級費用：`upCost()`
