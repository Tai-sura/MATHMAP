# HKDSE Compulsory Part 數學知識地圖 3D 互動實驗室 ＋ IG Reel

由 **序幕（中二聯立方程兩線一點）→ 七大站 → 終幕（中五四心三條件一顆心）** 的完整互動 3D 教學實驗室，配搭 `38` 秒 `9:16` 爆品宣傳片。

## 核心檔案

- **互動網頁實驗室**：`index.html`（離線可執行 Three.js + OrbitControls + HDR Bloom，支援 `繁體中文 / EN (EMI)` 切換、`localStorage` 記憶及手機 `390px` 響應式排版）
- **5 大視角 × 3+1 暗線濾鏡**：
  - `全覽星圖` / `一條線的世界（線→拋物線→圓）` / `換座標工具箱（Log 網格實時拉直）` / `四心解剖（銳角/直角/鈍角 O,H 飛出形外）` / `考試模式`
  - 暗線：`換座標 (金)`、`條件→方程 (綠)`、`圖↔數 (藍)`
- **完整教材與轉化模組**：
  - `src/pastPapers.js`：獨立可編輯之 HKEAA 真題對照欄（預留年份／題號核對欄位）
  - `src/mathMapData.js`：`R1–R4` 一題多路、5 步解題流程鏈、`LP 線性規劃計數機程式延伸`、14 項雙語術語表及 8 題 3D 聯動 DSE 小測
- **38 秒 `9:16` 宣傳片**：`renders/dse_mathmap_38s_reel.mp4`、`renders/dse_mathmap_ig_cover.png`、`renders/dse_mathmap_overview_card.png`

## 本地啟動與驗證

```powershell
# 啟動本地預覽伺服器
node scripts/serve.mjs

# 執行數學精度、雙語切換與手機排版自動化 QA
node scripts/verify_interactive.mjs
```
