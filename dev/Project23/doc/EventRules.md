# 事件類型與前置條件｜《三週物語》

> 本文件列舉目前程式中**所有可用的事件類型、事件狀態、前置條件欄位，以及劇本內的條件／分支**，做為設計與新增事件的參考。  
> 單一真相源：`elmDev/src/Domain/Types.elm`、`elmDev/src/Domain/Engine.elm`、`elmDev/src/Domain/JsonCodec.elm`；資料格式見 `elmDev/public/assets/game-data.json`。

---

## 一、事件類型（EventType / GameEvent）

事件在最上層分為兩大類，另有 `EventStatus` 描述生命週期。

### 1.1 兩大事件類型

| 類型       | `eventType` | JSON `tag`         | 觸發方式                        | 時段／天氣限制         | 過期                         | 專屬欄位                                              |
| -------- | ----------- | ------------------ | --------------------------- | --------------- | -------------------------- | ------------------------------------------------- |
| **被動事件** | `Passive`   | `PassiveGameEvent` | 在指定地點、指定時間窗口內「可觸發」時出現於地點詳情  | 有（`timeWindow`） | 會（超過 `maxDay` 轉 `Expired`） | `locationId`、`timeWindow`、`revokesActiveEventIds` |
| **主動事件** | `Active`    | `ActiveGameEvent`  | 無時限，前置達標即解鎖，隨時可從傾心清單／地點詳情觸發 | 無               | 不會                         | 無                                                 |

> 被動事件考驗「時間排程」；主動事件考驗「數值投資與情報蒐集」。兩者都共用同一份 `Prerequisites`。

### 1.2 事件狀態（EventStatus）

| 狀態          | 意義                                                                            |
| ----------- | ----------------------------------------------------------------------------- |
| `Locked`    | 尚未解鎖；每次 `reEvaluateEventUnlocks` 會重算 `evaluatePrerequisites`，通過即轉 `Available` |
| `Available` | 已解鎖、可觸發（被動事件仍須符合 `isTriggerableAt` 的地點／時段／天氣才會出現在該地點）                         |
| `Completed` | 已完成；劇情旗標、情報、信任度等副作用已結算                                                        |
| `Expired`   | 已錯過（被動事件超過 `maxDay` 且先前為 `Locked`/`Available` 時轉入，永久關閉）                       |
| `Revoked`   | 已撤銷（被另一事件 `revokesActiveEventIds` 撤銷而關閉）                                      |

### 1.3 解鎖與可觸發的判定流程

- **`reEvaluateEventUnlocks`**：將 `Locked` 且 `evaluatePrerequisites == True` 的事件轉為 `Available`。在 `newGame` 與每次 `advanceTimeSlot` 後執行。
- **`isTriggerableAt state locationId ev`**：事件須為 `Available`；被動事件另須 `locationId` 相符、目前 `slot` 在 `allowedSlots`、天氣符合同 `allowedWeathers`（空列表＝不限）、`day` 在 `[minDay, maxDay]`；主動事件只要 `Available` 即可。
- **角色解鎖（`isHeroineUnlocked`）**：該角色 `icebreakerEventId`（第一個／破冰事件）為 `Completed`，角色才會出現在傾心清單與角色檔案。未解鎖時大頭像為黑底「?」，但進入地點仍可見立繪並觸發破冰事件。

---

## 二、事件前置條件（Prerequisites）

所有條件**必須全部滿足**（邏輯 AND）才會通過 `evaluatePrerequisites`。共 7 個通用欄位，另加 3 條事件層級的特殊規則。

### 2.1 通用前置欄位

| 欄位（JSON 名稱）            | 型別                            | 判定                              | 說明                         |
| ---------------------- | ----------------------------- | ------------------------------- | -------------------------- |
| `minTrust`             | `Maybe Int`                   | `heroine.trust >= minTrust`     | 該事件所屬女主的信任度下限；`null` 表示不限  |
| `requiredIntelIds`     | `List IntelId`                | 全部 `∈ heroine.unlockedIntelIds` | 須已取得的情報（含作息／喜好／心防／真名／外號情報） |
| `requiredStats`        | `PlayerStats`                 | 知性／體格／魅力三項皆 `>=` 需求             | 玩家吸引力數值門檻；0 表示不限           |
| `requiredItems`        | `List ItemId`                 | 全部持有數量 `> 0`                    | 須持有的道具（如事件關鍵道具、補償禮物）       |
| `requiredFlags`        | `List FlagId`                 | 全部 `∈ player.flags`             | 須已寫入的劇情旗標                  |
| `eventIds`             | `List EventId`                | 全部指定事件為 `Completed`             | 須先完成的前置事件（用來串事件鏈）          |
| `requiredActionCounts` | `List ActionCountRequirement` | 各項 `>= minCount`                | 常駐行動執行次數門檻，見下              |

### 2.2 常駐行動次數（`ActionCountRequirement`）

```json
{ "locationId": "loc_mall", "actionId": "act_groom", "minCount": 4 }
```

|   |   |
| - | - |

- 統計鍵為 `locationId ++ "|" ++ actionId`，存於 `GameState.actionCounts`（並隨存檔持久化）。
- 每次成功執行常駐行動就 +1，且**先累加次數再重評事件解鎖**，因此達標當下即可觸發事件。
- 語意是「至少執行 `minCount` 次」；若要表達「大於 3 次」，設 `minCount: 4`。UI 條件顯示為「執行 > (minCount-1) 次（目前 N）」。
- 目前實際使用：`ev_ruo_glance`（白若初破冰）要求 `loc_mall・act_groom` `minCount: 4`。

### 2.3 被動事件的時間窗口（`TimeWindow`，僅 `PassiveGameEvent`）

| 欄位                | 型別              | 判定                                                                 |
| ----------------- | --------------- | ------------------------------------------------------------------ |
| `minDay`          | `Maybe Int`     | `clock.day >= minDay`                                              |
| `maxDay`          | `Maybe Int`     | `clock.day <= maxDay`；超過則 `expirePassiveEvents` 轉 `Expired`        |
| `allowedSlots`    | `List TimeSlot` | 空＝不限；否則 `clock.slot` 須在其中（`Morning`/`Afternoon`/`Evening`/`Night`） |
| `allowedWeathers` | `List Weather`  | 空＝不限；否則 `clock.weather` 須在其中（`Sunny`/`Cloudy`/`Rainy`）             |

> `evaluatePrerequisites` 只檢查 `minDay`/`maxDay`；`allowedSlots`/`allowedWeathers` 由 `isTriggerableAt` 在「當下能否於此地點觸發」時檢查。

### 2.4 事件層級特殊規則

| 規則           | 欄位／來源                                                | 判定                                                      | 說明                                                          |
| ------------ | ---------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| **隱藏直到旗標達成** | `EventBase.hideUntilFlagMet`                         | 若為 `true`，須 `requiredFlags` 至少一項已達成                     | 平時不顯示於傾心清單（防劇透「之後會失言」）；一旦踩中負面旗標才浮現並列出補救條件                   |
| **最終事件負面旗標** | `Heroine.finalRelationshipEventId`、`negativeFlagIds` | 若本事件是該女主的最終事件，須 `not (hasNegativeFlag state heroineId)` | 仍有未消除的心結（任一 `negativeFlagIds` 在 `player.flags` 中）時，最終事件無法解鎖 |
| **撤銷警告**     | `PassiveEvent.revokesActiveEventIds`                 | 觸發前由 `pendingRevokes` 列出仍為 `Locked`/`Available` 的目標主動事件 | 完成被動事件會撤銷那些主動事件，觸發前彈出確認讓玩家取捨                                |

---

## 三、劇本內條件（非事件前置，作用於對話中）

這兩類**不是** `Prerequisites`，而是劇本節點內的條件，別與上面混淆：

### 3.1 選項條件（`ChoiceCondition`）

套用在 `ChoiceNode` 的每個 `ChoiceOption.condition`，決定該選項是否可選（`canExecuteChoiceCondition`／`choiceLockReason`）：

| 欄位             | 型別                  | 判定             |
| -------------- | ------------------- | -------------- |
| `requiredItem` | `Maybe ItemId`      | 持有數量 `> 0`     |
| `minStat`      | `Maybe PlayerStats` | 三項吸引力皆 `>=` 需求 |

### 3.2 分支節點（`BranchNode`）

劇本內的 `BranchNode` 依 `requiredFlags`（全部持有）與 `minTrust`（信任度 `>=`）分往 `trueNodeId`／`falseNodeId`。轉換到舞台播放器時，這些會映射成腳本變數（`flag:<FlagId>`、`trust:<HeroineId>`）在播放器內求值。

### 3.3 節點副作用（`NodeEffects`）

`LineNode`／`ChoiceOption` 的 `effects` 可攜帶副作用，在走到節點時套用一次：

| 欄位              | 型別             | 說明               |
| --------------- | -------------- | ---------------- |
| `trustDelta`    | `Int`          | 信任度增減            |
| `staminaDelta`  | `Int`          | 體力增減             |
| `consumeItems`  | `List ItemId`  | 消耗道具             |
| `grantIntelIds` | `List IntelId` | 頒發情報（含名字／外號情報）   |
| `grantFlags`    | `List FlagId`  | 寫入劇情旗標           |
| `clearFlags`    | `List FlagId`  | 清除旗標（用於補償事件消除心結） |
| `statRewards`   | `PlayerStats`  | 吸引力數值增加          |

---

## 四、JSON 撰寫範例

一個被動事件（含時間窗口、行動次數前置與撤銷）：

```json
{
  "tag": "PassiveGameEvent",
  "base": {
    "id": "ev_ruo_glance",
    "heroineId": "h_ruo",
    "eventType": "Passive",
    "title": "櫃檯後的第四眼",
    "hintTitle": "……",
    "status": "Locked",
    "hideUntilFlagMet": false,
    "scriptNodes": [],
    "entryNodeId": "rg_0"
  },
  "locationId": "loc_mall",
  "timeWindow": {
    "minDay": 1, "maxDay": 18,
    "allowedSlots": ["Morning", "Afternoon", "Evening", "Night"],
    "allowedWeathers": []
  },
  "prerequisites": {
    "minTrust": null,
    "requiredIntelIds": [],
    "requiredStats": { "intelligence": 0, "physique": 0, "charm": 0 },
    "requiredItems": [],
    "requiredFlags": [],
    "eventIds": [],
    "requiredActionCounts": [
      { "locationId": "loc_mall", "actionId": "act_groom", "minCount": 4 }
    ]
  },
  "revokesActiveEventIds": []
}
```

一個主動事件（含信任度、情報、前置事件）：

```json
{
  "tag": "ActiveGameEvent",
  "base": { "...": "與上同，eventType 為 Active" },
  "prerequisites": {
    "minTrust": 45,
    "requiredIntelIds": ["intel_ruo_secret"],
    "requiredStats": { "intelligence": 0, "physique": 0, "charm": 0 },
    "requiredItems": [],
    "requiredFlags": [],
    "eventIds": ["ev_ruo_glance"],
    "requiredActionCounts": []
  }
}
```

> `decodePrerequisites` 對 `requiredActionCounts` 等缺欄位做容錯（預設 `[]`），舊資料可相容。



---

## 五、目前可用條件速查表

| 類別      | 可用項                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------- |
| 事件類型    | `Passive`（被動・限時）、`Active`（主動・階段）                                                                                          |
| 事件狀態    | `Locked`、`Available`、`Completed`、`Expired`、`Revoked`                                                                      |
| 通用前置（7） | `minTrust`、`requiredIntelIds`、`requiredStats`（知性／體格／魅力）、`requiredItems`、`requiredFlags`、`eventIds`、`requiredActionCounts` |
| 被動時間窗口  | `minDay`、`maxDay`、`allowedSlots`、`allowedWeathers`                                                                        |
| 事件層級規則  | `hideUntilFlagMet`、最終事件 `negativeFlagIds` 排除、`revokesActiveEventIds` 撤銷                                                   |
| 劇本選項條件  | `requiredItem`、`minStat`                                                                                                  |
| 劇本分支條件  | `requiredFlags`、`minTrust`                                                                                                |


---

## 六、常駐行動一覽（MapAction）

常駐行動定義於各地點的 `availableActions`，型別為 `MapAction`：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `id` | `ActionId` | 行動唯一識別（與 `requiredActionCounts.actionId` 對應） |
| `label` | `String` | UI 顯示名稱 |
| `costTimeSlots` | `Int` | 消耗時間格（目前全為 1；消耗 1 格時會推進時段並遞減傾心冷卻） |
| `staminaDelta` | `Int` | 體力增減（負數為消耗；體力不足時無法執行） |
| `moneyDelta` | `Int` | 金錢增減 |
| `statRewards` | `PlayerStats` | 知性／體格／魅力增加 |
| `grantIntelIds` | `List IntelId` | 依清單順序頒發**第一條尚未取得**的情報（每次至多一條） |

> 每次成功執行，會以 `locationId ++ "|" ++ actionId` 為鍵將 `GameState.actionCounts` 累加 1，並**先累加再重評事件解鎖**，故可作為 `requiredActionCounts` 的前置條件。
> 商店物品（`shopItems`）不消耗時間格、不計入 `actionCounts`，與常駐行動分開。

### 各地點常駐行動（共 6 地點、15 項）

| 地點 | `locationId` | `actionId` | 名稱 | 體力 | 金錢 | 數值獎勵 | 頒發情報 |
|---|---|---|---|---|---|---|---|
| 圖書館 | `loc_library` | `act_read` | 博覽群書 | −30 | 0 | 知性 +3 | — |
| 圖書館 | `loc_library` | `act_ask_lin` | 向管理員打聽 | −15 | 0 | — | `intel_lin_sched` / `intel_lin_pref` / `intel_lin_secret` |
| 圖書館 | `loc_library` | `act_rest_library` | 靠窗小憩 | +25 | 0 | — | — |
| 健身房 | `loc_gym` | `act_train` | 重量訓練 | −30 | 0 | 體格 +3 | — |
| 健身房 | `loc_gym` | `act_ask_yuxi` | 打聽田徑社消息 | −15 | 0 | — | `intel_yuxi_sched` / `intel_yuxi_pref` / `intel_yuxi_secret` |
| 健身房 | `loc_gym` | `act_rest_gym` | 拉伸休息 | +25 | 0 | — | — |
| 咖啡廳 | `loc_cafe` | `act_barista` | 吧檯工讀 | −40 | +800 | — | — |
| 咖啡廳 | `loc_cafe` | `act_observe` | 觀察穿搭 | −30 | 0 | 魅力 +3 | — |
| 咖啡廳 | `loc_cafe` | `act_ask_su` | 向常客打聽 | −15 | 0 | — | `intel_su_sched` / `intel_su_pref` / `intel_su_secret` |
| 商店街 | `loc_mall` | `act_parttime` | 促銷打工 | −40 | +800 | — | — |
| 商店街 | `loc_mall` | `act_groom` | 打理儀容 | −30 | 0 | 魅力 +3 | — |
| 公園 | `loc_park` | `act_jog` | 晨跑鍛鍊 | −30 | 0 | 體格 +3 | — |
| 公園 | `loc_park` | `act_rest_park` | 草地上休息 | +25 | 0 | — | — |
| 家裡 | `loc_home` | `act_rest_home` | 提早休息 | +25 | 0 | — | — |
| 家裡 | `loc_home` | `act_notes` | 整理讀書筆記 | −15 | 0 | 知性 +2 | — |

### 與事件前置的對應

- `requiredActionCounts` 直接使用上表的 `locationId` + `actionId` 組合。目前唯一使用範例：`ev_ruo_glance`（白若初破冰）要求 `loc_mall`・`act_groom`（打理儀容）`minCount: 4`，即累計執行 > 3 次。
- 三個「打聽」行動（`-15` 體力）是取得對應女主「作息／喜好／心防」情報的途徑；「名字／印象外號」情報則只由事件頒發，不經由打聽行動。
