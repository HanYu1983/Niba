# game-data.json 生成指南（給 AI）

> 這份文件指導另一個 AI 從零或擴充生成 `elmDev/public/assets/game-data.json`。
> 它是《三週物語》的**唯一初始資料檔**：定義開局狀態、角色、情報、地點、常駐行動、商店與全部事件劇本。
> 程式載入時由 `Domain/JsonCodec.elm` 的 `decodeGameData` 嚴格解碼，**任何欄位型別錯誤或列舉拼錯都會讓遊戲無法啟動**，因此請先讀完「硬約束」再動手。
>
> 搭配閱讀：
> - `doc/Characters.md`：男主與四位女角的人設、名字情報節奏、服裝五階段
> - `doc/EventRules.md`：事件類型、前置條件、劇本條件、常駐行動完整表
> - `elmDev/src/Domain/Types.elm`：所有型別的單一真相源
> - `elmDev/public/assets/game-data.json`：目前可運作的範本

---

## 一、頂層結構（`decodeGameData` 需要全部 10 個欄位）

```json
{
  "clock": { ... },
  "player": { ... },
  "focus": { ... },
  "heroines": [ ... ],
  "intels": [ ... ],
  "locations": [ ... ],
  "events": [ ... ],
  "itemNames": { ... },
  "currentLocationId": "loc_library",
  "rngSeed": 20261227
}
```

| 欄位 | 型別 | 說明 |
|---|---|---|
| `clock` | object | 開局時間與天氣 |
| `player` | object | 開局主角資源 |
| `focus` | object | 傾心系統開局槽位 |
| `heroines` | `List Heroine` | 攻略對象（開局即全部列出，解鎖由劇情決定） |
| `intels` | `List Intel` | 全部情報定義（含名字／外號情報） |
| `locations` | `List Location` | 地圖地點、常駐行動、商店物品 |
| `events` | `List GameEvent` | 全部事件與對話劇本 |
| `itemNames` | `Dict ItemId String` | 道具 id → 顯示名稱（供 toast／背包／商店查表） |
| `currentLocationId` | `LocationId` | 開局所在地點，須存在於 `locations` |
| `rngSeed` | `Int` | 天氣隨機種子（純函式 LCG，固定可重現） |

### 列舉值（務必拼寫一致，大小寫敏感）

| 型別 | 可用值 |
|---|---|
| `TimeSlot` | `Morning`、`Afternoon`、`Evening`、`Night` |
| `Weather` | `Sunny`、`Cloudy`、`Rainy` |
| `IntelCategory` | `ScheduleIntel`、`PreferenceIntel`、`SecretIntel`、`NameIntel`、`AliasIntel` |
| `ShopCategory` | `EventKey`、`StaminaSupply`、`ApologyGift`、`EfficiencyGear`、`IntelGuide` |
| `EventType` | `Passive`、`Active` |
| `EventStatus` | `Locked`、`Available`、`Completed`、`Expired`、`Revoked` |
| `Speaker.tag` | `Narrator`、`PlayerSpeaker`、`InnerThought`、`HeroineSpeaker`（後者需 `id`） |
| `GameEvent.tag` | `PassiveGameEvent`、`ActiveGameEvent` |
| `DialogueNode.tag` | `LineNode`、`ChoiceNode`、`BranchNode` |

---

## 二、各區塊 Schema

### 2.1 `clock`
```json
{ "day": 1, "maxDay": 21, "slot": "Morning", "isHoliday": false, "weather": "Cloudy", "eveningRainChance": 35 }
```
`day` 從 1 起、`maxDay` 通常 21（3 週）；`eveningRainChance` 為 0–100 整數。

### 2.2 `player`
```json
{
  "stamina": 100, "maxStamina": 100, "money": 1200,
  "stats": { "intelligence": 0, "physique": 0, "charm": 0 },
  "inventory": {}, "flags": []
}
```
`inventory` 為 `ItemId -> 數量`；`flags` 為字串陣列（開局為空）。

### 2.3 `focus`
```json
{ "maxSlots": 1, "slots": [ { "slotIndex": 0, "heroineId": "h_lin", "cooldownRemaining": 0 } ] }
```
`slots` 長度須等於 `maxSlots`，`slotIndex` 從 0 連續遞增；`heroineId` 可為 `null`。

### 2.4 `heroines`（每筆 12 欄）
```json
{
  "id": "h_lin",
  "name": "林詩涵",
  "alias": "書桌上的女孩",
  "nameIntelId": "intel_lin_name",
  "aliasIntelId": "intel_lin_alias",
  "bio": "……",
  "trust": 0,
  "unlockedIntelIds": [],
  "schedule": [ { "isHoliday": false, "slot": "Morning", "allowedWeathers": [], "locationId": "loc_library" } ],
  "icebreakerEventId": "ev_lin_icebreak",
  "finalRelationshipEventId": "ev_lin_final",
  "negativeFlagIds": ["FLAG_HURT_LIN"]
}
```
- `alias`、`nameIntelId`、`aliasIntelId` 可省略或 `null`（解碼器有容錯，`alias` 缺預設 `""`）。
- `schedule` 每筆：`isHoliday`(bool)、`slot`(TimeSlot)、`allowedWeathers`(Weather 陣列，空＝不限)、`locationId`。
- `unlockedIntelIds` 開局為空（情報由劇情／打聽行動取得）；`trust` 開局 0。
- `icebreakerEventId` 完成＝該角色解鎖；`negativeFlagIds` 列出會阻擋最終事件的負面旗標。

### 2.5 `intels`（每筆 4 欄）
```json
{ "id": "intel_lin_name", "heroineId": "h_lin", "category": "NameIntel", "summary": "她叫林詩涵，是圖書館的文靜學妹。" }
```
`category` 動到 `NameIntel`／`AliasIntel` 會影響 `displayName` 顯示邏輯，見「名字情報機制」。

### 2.6 `locations`（每筆 4 欄）
```json
{
  "id": "loc_library", "name": "圖書館",
  "availableActions": [
    { "id": "act_read", "label": "博覽群書", "costTimeSlots": 1, "staminaDelta": -30,
      "moneyDelta": 0, "statRewards": { "intelligence": 3, "physique": 0, "charm": 0 }, "grantIntelIds": [] }
  ],
  "shopItems": [
    { "itemId": "item_tape", "name": "運動肌貼", "price": 180, "category": "EventKey",
      "staminaRestore": null, "dailyUseLimit": null, "description": "……" }
  ]
}
```
- `MapAction`：`costTimeSlots` 目前全為 1；`grantIntelIds` 依順序頒發第一條尚未取得的情報。
- `ShopItem`：`staminaRestore`、`dailyUseLimit` 為 `Int` 或 `null`；Supply 類兩者通常搭配使用。

### 2.7 `events`（每筆 2 種 tag）

**共同 `base`：**
```json
{
  "id": "ev_lin_chat1", "heroineId": "h_lin", "eventType": "Active",
  "title": "客套的書桌閒聊", "hintTitle": "……", "status": "Locked",
  "hideUntilFlagMet": false, "scriptNodes": [ ... ], "entryNodeId": "l1_0"
}
```
`title`／`hintTitle`／劇本文本中的 `{heroineId}` 會在顯示時替換為當下名稱（見「硬約束」）。

**`ActiveGameEvent`：**
```json
{ "tag": "ActiveGameEvent", "base": { ... }, "prerequisites": { ... } }
```

**`PassiveGameEvent`：**
```json
{
  "tag": "PassiveGameEvent", "base": { ... },
  "locationId": "loc_library",
  "timeWindow": { "minDay": 2, "maxDay": 12, "allowedSlots": ["Morning", "Afternoon"], "allowedWeathers": [] },
  "prerequisites": { ... },
  "revokesActiveEventIds": ["ev_lin_chat1"]
}
```

**`prerequisites`（7 欄，全部為 AND）：**
```json
{
  "minTrust": null,
  "requiredIntelIds": [],
  "requiredStats": { "intelligence": 0, "physique": 0, "charm": 0 },
  "requiredItems": [], "requiredFlags": [], "eventIds": [],
  "requiredActionCounts": [ { "locationId": "loc_mall", "actionId": "act_groom", "minCount": 4 } ]
}
```
`requiredActionCounts` 等缺欄位有容錯（預設 `[]`），但**建議一律寫齊**。完整語意見 `doc/EventRules.md`。

### 2.8 劇本節點（`scriptNodes`）

**`LineNode`**：
```json
{
  "tag": "LineNode", "id": "l1_0",
  "speaker": { "tag": "Narrator" },
  "expression": null, "sfx": null,
  "text": "午後的圖書館只剩翻頁聲……",
  "effects": null,
  "nextNodeId": "l1_1"
}
```
- `speaker`：`Narrator` / `PlayerSpeaker` / `InnerThought` / `HeroineSpeaker` + `id`。
- `expression`：可為情緒字串（`害羞`、`微笑`、`緊張`、`感動`、`靦腆`、`無奈`、`好奇` 等），會觸發立繪預設動作；`sfx` 可為音效名稱或 `null`。
- **主角內心戲請用 `InnerThought`**（第一人稱「我・心聲」），每個事件 1–2 段，見 `doc/Characters.md`。
- `nextNodeId`：`null` 代表事件結束。

**`ChoiceNode`**：
```json
{
  "tag": "ChoiceNode", "id": "l1_2",
  "choices": [
    { "label": "聊起她手上的古典小說", "condition": null,
      "effects": { "trustDelta": 5, "staminaDelta": 0, "consumeItems": [],
                   "grantIntelIds": ["intel_lin_pref"], "grantFlags": [],
                   "clearFlags": [], "statRewards": { "intelligence": 0, "physique": 0, "charm": 0 } },
      "targetNodeId": "l1_3" }
  ]
}
```
- `condition`：`null` 或 `{ "requiredItem": null | "itemId", "minStat": null | {intelligence,physique,charm} }`。
- `effects`：`null` 或完整 7 欄 `NodeEffects`（見上）。

**`BranchNode`**：
```json
{ "tag": "BranchNode", "id": "li_3", "requiredFlags": ["FLAG_LIN_ICEBROKEN"],
  "minTrust": null, "trueNodeId": "li_4", "falseNodeId": "li_5" }
```

---

## 三、硬約束（違反會導致解碼失敗或劇情 bug）

1. **ID 引用完整**：`currentLocationId`、`heroine.icebreakerEventId`、`finalRelationshipEventId`、`schedule[].locationId`、`intel.heroineId`、`focus.slots[].heroineId`、`event.base.heroineId`、`PassiveEvent.locationId`、`prerequisites` 內所有 id、`revokesActiveEventIds`、`grantIntelIds`、`requiredItem`／`consumeItems`、`itemNames` 的鍵——都必須指向已定義的實體。
2. **節點圖連通且無斷鏈**：每個 `entryNodeId`、`nextNodeId`、`targetNodeId`、`trueNodeId`、`falseNodeId` 都必須存在於同一事件的 `scriptNodes`；從 `entryNodeId` 出發能走到結尾（`nextNodeId: null`），不要產生孤立節點或死循環。
3. **開局事件狀態**：`events` 中開局一律 `status: "Locked"`，讓 `reEvaluateEventUnlocks` 依前置條件解鎖；不要手動設 `Available`。
4. **劇本不寫死真名**：對話 `text`、`title`、`hintTitle`、`ChoiceNode.label` 中提到角色時，一律用 `{heroineId}` 佔位符（如 `{h_lin}`），由 `Engine.resolveText` 在顯示時替換為當下 `displayName`。開局 `unlockedIntelIds` 為空，若寫死真名會提前劇透。
5. **名字情報配對**：若角色設 `nameIntelId`／`aliasIntelId`，`intels` 中必須有對應 `NameIntel`／`AliasIntel`，並安排由某事件的 `grantIntelIds` 頒發（名字／外號情報**只由事件頒發，不由打聽行動頒發**）。
6. **解鎖與最終事件**：每個角色至少要有 `icebreakerEventId` 與 `finalRelationshipEventId` 對應事件；最終事件的前置通常含 `eventIds: [icebreakerEventId]` 與高 `minTrust`，且引擎會自動排除 `hasNegativeFlag` 為真的情況。
7. **`NodeEffects` 欄位齊全**：只要 `effects` 不是 `null`，7 個欄位都要寫（`trustDelta`、`staminaDelta`、`consumeItems`、`grantIntelIds`、`grantFlags`、`clearFlags`、`statRewards`），因解碼器用 `Decode.map7` 逐欄讀取。
8. **天氣／時段窗口合理**：被動事件 `allowedSlots`／`allowedWeathers` 空陣列表「不限」；`minDay`/`maxDay` 為 `null` 表不限。天氣由 `rngSeed` 決定，別假設固定天氣。
9. **繁體中文**：所有面向玩家的文字用繁體中文，與現有資料一致。

---

## 四、可以自己發揮創意的部分

以下是**允許且鼓勵**自由創作的範圍，只要遵守上述硬約束即可：

### 4.1 全新世界的角色與劇情（最自由的區塊）
- **新增／改寫女角**：人數不限（現有 4 位），可自訂名字、印象外號、bio、外貌設定（外貌提示詞在 `image-manifest.json`，與本檔分開）、性格、心防地雷、專屬負面旗標、作息排程。
- **設計名字情報節奏**：仿 `doc/Characters.md`，決定每位角色是「破冰即得真名」「破冰得外號、熟了得真名」或「一路只留外號」，並把情報分配給合適事件。
- **原創事件鏈**：每條鏈的典型結構為
  `閒聊／初遇（Active）→ 破冰（Passive，含獨特解鎖條件）→ 深化（Active/Passive，頒發情報）→ 可選失言（Active，寫入負面旗標 + hideUntilFlagMet 補救事件）→ 最終（Active，高信任 + 關鍵情報 + 無負面旗標）`。
- **創意解鎖鉤子**：善用 `requiredActionCounts`（如「打理儀容 > 3 次」）、`requiredIntelIds`、`requiredFlags`、`eventIds`、`requiredStats`、`requiredItems`、`timeWindow`，做出「行為觸發機遇」的驚喜。

### 4.2 主角內心戲（重點，模仿「效率型迴避者」）
- 每個事件穿插 1–2 段 `InnerThought`，第一人稱「我」，讓**表面動作與心裡想法相反**。
- 呼應機制：時間格、天氣預報、體力、名字情報、傾心冷卻、三週倒數、道歉禮物、常駐行動次數等，都可以成為內心戲素材。
- 語氣克制、帶自嘲與冷靜觀察，不煽情、不中二。可另訂主角人設，但需先更新 `doc/Characters.md` 並全事件一致。

### 4.3 對話與選項文案
- `text` 可自由撰寫旁白、女主對白與主角台詞；善用 `expression` 帶情緒（`害羞`/`微笑`/`緊張`/`感動`/`靦腆`/`無奈`/`好奇`/`生氣`…）與 `sfx`。
- `ChoiceNode` 建議提供 2 個以上選項，做出「體貼克制 vs 主動直率」或「溫柔 vs 效率」的取捨，並用 `effects` 給不同信任度／情報／旗標回報。
- 可用 `BranchNode` 依 `requiredFlags`／`minTrust` 做事件內分歧，讓不同玩法看到不同後續台詞。

### 4.4 地點、常駐行動與商店經濟
- 可增減地點與行動，調整 `staminaDelta`／`moneyDelta`／`statRewards` 做 resource 平衡；`grantIntelIds` 可放 3 條情報讓打聽行動逐次解鎖。
- 商店物品可自訂價格、類別、`staminaRestore`、`dailyUseLimit`、描述；記得同步 `itemNames`。
- 平衡建議：跨日睡眠只回復 +65（引擎固定），故需有「+25 休息行動」與「花錢補給品」讓玩家調節體力。

### 4.5 數值與難度曲線
- `clock.maxDay`、`player` 初始值、`focus.maxSlots`、`minTrust` 門檻、`requiredStats` 需求皆可依難度調整。
- 建議最終事件 `minTrust` 落在 45 上下，搭配 1–2 條關鍵情報，避免純刷數值通關。

### 4.6 不應自由更動的部分
- 列舉字串、欄位名稱、`decodeGameData` 的 10 個頂層欄位：這些與 Elm 型別綁死，改了要同步改 `Domain/Types.elm` 與 `Domain/JsonCodec.elm`，否則解碼失敗。
- `expression` 若用新字串，不會報錯但不會觸發立繪動作（除非同步在 `Contract/StageAdapter.elm` 的 `expressionMotion` 加對應）。

---

## 五、生成後的自檢清單

產出 JSON 後，請逐項確認（可用 Python 寫一次性驗證腳本）：

- [ ] `json.load` 成功，頂層 10 欄齊全，所有列舉值拼寫正確
- [ ] 所有 id 引用（角色／地點／情報／事件／道具／旗標）都存在
- [ ] 每個事件的 `entryNodeId` 與所有 `nextNodeId`/`targetNodeId`/`trueNodeId`/`falseNodeId` 都指向同事件內節點，且無死循環
- [ ] 所有非 null 的 `effects` 都有完整 7 欄
- [ ] 劇本文本無寫死真名，只有 `{heroineId}` 佔位符，且佔位符 id 都有效
- [ ] 每位女角有 `icebreakerEventId`／`finalRelationshipEventId` 對應事件；名字／外號情報有對應事件頒發
- [ ] 開局事件皆 `Locked`；`currentLocationId` 存在於 `locations`
- [ ] 用 `elm make` 重新編譯 `elm.js`，並在瀏覽器實測開局、觸發破冰、播放劇本（內心戲樣式與佔位符替換是否正常）

> 完成後若也更新了立绘／場景／事件圖，需同步 `image-manifest.json` 並執行 `nodeDev/generate-images.mjs`；兩份 manifest 以 `id` 互相對應。
