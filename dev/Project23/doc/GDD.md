戀愛文字時間管理遊戲：領域模型與 UI 介面開發指南（V1）

本開發指南定義了結合「時間管理」、「資源取捨」與「雙軌事件推進」的戀愛文字遊戲核心架構。為了讓後續不同版本的表現層能獨立演進，系統在架構上採用嚴格的讀寫分離與介面契約（IModelGetterV1 / IControllerV1）：所有數值計算、條件判定、事件過期與撤銷邏輯皆封裝於資料端，UI 端僅負責渲染已計算完成的 ViewModel，並將玩家操作轉換為標準指令回傳。

以下章節將依序展開核心領域模型、事件與對話節點圖架構、UI 端介面契約，以及將遊戲機制直接寫入註解的核心流程虛擬碼。

1. 架構總覽與分層邊界

在進入資料結構之前，開發團隊必須先對齊資料端（Domain / Engine）與表現層（UI / View）的職責切分。下表列出兩端在第一版架構中的責任邊界，確保規則變更或 UI 改版時不會產生耦合。

架構層級	負責模組	核心職責與限制
領域與引擎層（資料端）	Domain Entities、Event Engine、Tick Processor	維護全域真實狀態（Single Source of Truth）；執行體力扣減、跨日回復、傾心冷卻、條件評估、事件撤銷與結局判定；實作 IModelGetterV1 與 IControllerV1。
UI 契約層（介面邊界）	ViewModels、ActionResult	作為唯讀投影與指令回執；將複雜的旗標與數值檢查轉換為可直接顯示的布林狀態（例如條件是否打勾）或提示字串。
表現層（UI 端）	地圖畫面、傾心清單、對話框、結算彈窗	嚴禁自行判斷「是否解鎖」、「體力是否足夠」或「對話下一句去哪」；僅呼叫 IControllerV1 並依回傳的 nextScreen 或錯誤碼切換畫面。

透過這道邊界，未來若要推出第二版 UI（例如加入地圖角色動態立繪或好感曲線圖），資料端只需新增對應的 IModelGetterV2 與 IControllerV2 實作，無需改動核心引擎。

2. 核心領域模型與機制註解

核心領域模型由時間環境、主角資源、傾心系統、攻略對象與地圖經濟五大模組構成。以下虛擬碼採用 TypeScript 風格的型別定義，並將關鍵的平衡數值與設計意圖直接寫入註解中，供前後端實作時直接對照。

2.1 時間、天候與跨日結算（GameClock）

整個遊戲的節奏建立在有限的週期與不可逆的時間流動上。每天切分為四個時段，並透過早晨的天氣預報引導玩家提前準備道具。

type TimeSlot = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';
type Weather = 'SUNNY' | 'CLOUDY' | 'RAINY';

interface GameClock {
  // 當前天數（從 1 開始）
  day: number;

  // 遊戲總天數上限：設定為 21 天（3 週、共 84 格時間）。
  // 機制意義：14 天會讓後期多線欄位來不及發揮；30 天以上則容易把所有事件補滿而失去得失感。
  // 第 21 天 NIGHT 結束時不跨日，直接觸發結局判定。
  maxDay: 21;

  // 每日固定切分為 4 格自由行動時段
  slot: TimeSlot;

  // 平日白天（MORNING/AFTERNOON）角色多在學校或打工地點；
  // 假日則開放較多休閒地點與高報酬打工或長程約會。
  isHoliday: boolean;

  // 每日早上決定當日基礎天氣
  weather: Weather;

  // 每日早上生成（0~100%），在 HUD 顯示「今日傍晚降雨機率」，
  // 讓玩家有機會趁不耗時間格的空檔先去商店買傘，降低純隨機的挫折感。
  eveningRainChance: number;
}


2.2 主角資源、吸引力數值與背包（Player）

主角模型管理體力、金錢、三項吸引力數值、道具庫存與劇情旗標。其中體力採用「隔夜不回滿」的設計，用以避免玩家每日執行固定公式化的打工與鍛鍊。

type ItemId = string;
type FlagId = string;

interface PlayerStats {
  // 知性：透過圖書館、書店、講座提升（例如：林詩涵路線核心需求）
  intelligence: number;
  // 體格：透過健身房、慢跑、體力打工提升（例如：江宥希路線核心需求）
  physique: number;
  // 魅力：透過打理儀容、觀察穿搭、社交場合提升
  charm: number;
}

interface Player {
  // 體力上限固定為 100。
  // 機制關鍵：跨日睡眠僅固定回復 +65 體力（不直接回滿 100）。
  // 若連續兩天高強度耗能（打工 -40、鍛鍊 -30），第三天體力會見底，
  // 迫使玩家穿插「不耗體力的劇情日」、「回家休息 (+25)」或「花錢買補給品」。
  stamina: number;
  maxStamina: 100;

  // 金錢：用於購買事件關鍵道具、體力補給品、高價道歉禮物與鍛鍊增幅裝備
  money: number;

  // 三項吸引力數值（建議收斂為 3 項，避免變成純數值打工）
  // 機制限制：僅能作為「主動事件」的前置門檻，嚴禁卡住「被動事件」的觸發，
  // 以免玩家在限時窗口前夕因數值差一點而無法補救。
  stats: PlayerStats;

  // 持有道具與數量（如折疊傘、手沖黑咖啡、運動肌貼、道歉點心禮盒）
  inventory: Map<ItemId, number>;

  // 劇情旗標集合：
  // 1. 正向彩蛋旗標（如 FLAG_UMBRELLA_BORROWER）：解鎖後續額外台詞與加分。
  // 2. 負面心結旗標（如 FLAG_HURT_YUHSI）：踩雷選項寫入，會動態喚醒補償用主動事件，
  //    且若至第 21 天仍未消除，將無法達成該角色的戀人結局。
  flags: Set<FlagId>;
}


2.3 傾心系統與切換冷卻（FocusSystem）

傾心系統決定玩家當前能「預先查看哪些角色的潛在事件與前置條件」。為了兼顧操作流暢度與選擇重量，切換對象時沒有情報真空期，而是改採「切換後必須等待固定時間格數才能再次切換」的鎖定冷卻。

type HeroineId = string;

interface FocusSlot {
  slotIndex: number;
  heroineId: HeroineId | null;

  // 距離此欄位可再次切換的剩餘推進格數。
  // 機制規則：
  // 1. 無情報真空期：切換瞬間即更換 heroineId，UI 立刻顯示新對象的潛在事件清單。
  // 2. 鎖定代價：切換當下不消耗時間格，但將 cooldownRemaining 重置為 6~8 格（1.5~2 天）。
  // 3. 每次執行消耗 1 格時間的行動，所有欄位的 cooldownRemaining 各減 1（最低為 0）。
  cooldownRemaining: number;
}

interface FocusSystem {
  // 初期為 1（強制專注單人，體驗純愛取捨）；
  // 遊戲中後期（如第 8~10 天或主角數值總和達標）解鎖至 2 以上，進入「時間管理大師」階段。
  maxSlots: number;

  // 各欄位獨立計算冷卻時間
  slots: FocusSlot[];
}


2.4 攻略對象、作息表與情報拼圖（Heroine & Intel）

每個攻略對象除了好感度（信任度）外，還綁定了一份時空作息表與已解鎖情報集合。情報不再只是純文字提示，而是解鎖特定主動事件的必要鑰匙。

type IntelId = string;
type LocationId = string;

interface ScheduleRule {
  isHoliday: boolean;
  slot: TimeSlot;
  // 若為 undefined 代表不限天氣
  allowedWeathers?: Weather[];
  locationId: LocationId;
}

interface Heroine {
  id: HeroineId;
  name: string;
  bio: string;

  // 信任度初始為 0（下限保底為 0，避免負數體驗過差）。
  // 結局門檻：Trust >= 80 配合關鍵事件完成與無負面旗標，可達成戀人結局；
  // 45~79 且已破冰則落入友人／曖昧未滿結局。
  trust: number;

  // 已取得的該角色情報（作為解鎖 ActiveEvent 的鑰匙，所有角色檔案皆可隨時檢視）
  unlockedIntelIds: Set<IntelId>;

  // 作息規則：決定該角色在特定時間與天氣下會出現在哪個地點
  schedule: ScheduleRule[];

  // 結局判定參照用的事件與負面旗標索引
  icebreakerEventId: EventId;
  finalRelationshipEventId: EventId;
  negativeFlagIds: FlagId[];
}

interface Intel {
  id: IntelId;
  heroineId: HeroineId;
  // SCHEDULE（作息線索）、PREFERENCE（送禮喜好）、SECRET（心防與地雷）
  category: 'SCHEDULE' | 'PREFERENCE' | 'SECRET';
  summary: string;
}


2.5 地圖地點、常駐行動與商店經濟（Location & MapAction）

地圖上的常駐行動負責資源轉換，而商店物品則設計為不消耗時間格，讓玩家能用金錢換取時間彈性或補救失誤。

type ActionId = string;

interface MapAction {
  id: ActionId;
  label: string;
  // 標準行動（打工、鍛鍊、打聽情報、休息）固定消耗 1 格時間（並扣減傾心冷卻）；
  // 商店買道具或使用補給品消耗 0 格時間。
  costTimeSlots: 0 | 1;

  // 體力變化（負數為消耗，正數為回復）：
  // - 打工賺錢：-40 體力（例如賺取 +800 元）
  // - 能力鍛鍊：-30 體力（對應屬性 +3；若有商店增幅裝備可提高）
  // - 打聽情報：-15 體力（穩定取得特定作息或喜好情報的管道）
  // - 提早休息：+25 體力（犧牲 1 格時間調節跨日體力）
  staminaDelta: number;

  moneyDelta?: number;
  statRewards?: Partial<PlayerStats>;
  grantIntelIds?: IntelId[];
}

interface ShopItem {
  itemId: ItemId;
  name: string;
  price: number;
  category:
    | 'EVENT_KEY'      // 事件關鍵道具（如折疊傘、黑咖啡、運動肌貼），約 150~300 元
    | 'STAMINA_SUPPLY' // 體力補給品（如提神飲料、自用咖啡，回復 20~30 體力），約 200 元
    | 'APOLOGY_GIFT'   // 補償道歉禮物（消除負面旗標用），約 600~1000 元
    | 'EFFICIENCY_GEAR'// 數值裝備或鍛鍊增幅品（用錢換鍛鍊時間），約 1500~2500 元
    | 'INTEL_GUIDE';   // 情報刊物（用錢代替打聽行動），隨機或指定解鎖情報
  staminaRestore?: number;
  dailyUseLimit?: number; // 補給品建議設每日上限，防止無腦喝水破壞體力限制
}

interface Location {
  id: LocationId;
  name: string;
  availableActions: MapAction[];
  shopItems?: ShopItem[];
}


3. 事件引擎與對話節點圖

本系統的核心特色在於嚴格區分「被動事件」與「主動事件」的責任，並使用扁平化的節點圖來管理對話分支與副作用結算。

3.1 動靜雙軌事件模型（PassiveEvent vs. ActiveEvent）

被動事件代表有時間窗口限制的機遇，考驗玩家的時間排程；主動事件代表無時限的階段互動（包含一次性的「閒聊 1 / 閒聊 2」與特別邀約），考驗玩家的數值投資與情報蒐集。

type EventId = string;
type EventStatus = 'LOCKED' | 'AVAILABLE' | 'COMPLETED' | 'EXPIRED' | 'REVOKED';

interface GameEventBase {
  id: EventId;
  heroineId: HeroineId;
  type: 'PASSIVE' | 'ACTIVE';

  // 防劇透設計：事件尚未解鎖（LOCKED）時，傾心清單顯示模糊的 hintTitle；
  // 條件達成轉為 AVAILABLE 後，才顯示正式 title。
  title: string;
  hintTitle: string;

  status: EventStatus;

  // 動態隱藏機制（用於「踩雷補償事件」）：
  // 平時設為 true 而不顯示於傾心清單，避免劇透玩家「之後會失言」；
  // 一旦玩家選錯選項寫入負面 Flag，此事件立即浮現於清單並列出補救道具與條件。
  hideUntilFlagMet?: boolean;

  // 對話節點圖（扁平陣列，由 nodeId 串接）
  scriptNodes: DialogueNode[];
  entryNodeId: string;
}

// ① 被動／限時事件
interface PassiveEvent extends GameEventBase {
  type: 'PASSIVE';
  locationId: LocationId; // 必須親臨該地點才可觸發

  // 時間窗口：超過 maxDay 未完成即轉為 EXPIRED（錯過即永久關閉）
  timeWindow: {
    minDay?: number;
    maxDay?: number;
    allowedSlots: TimeSlot[];
    allowedWeathers?: Weather[];
  };

  // 機制鐵則：被動事件刻意不包含 stats（吸引力數值）門檻，
  // 確保玩家只要時間對、前置劇情對就能觸發。
  prerequisites: {
    eventIds?: EventId[];
    minTrust?: number;
    requiredFlags?: FlagId[];
  };

  // 撤銷機制：完成此被動事件（例如正式破冰）後，
  // 仍處於 LOCKED 或 AVAILABLE 的舊階段主動事件（例如「客套階段的閒聊 1」）將標記為 REVOKED。
  // 觸發前系統必須檢查並彈出警告，讓玩家自行取捨是否先去清掉主動事件。
  revokesActiveEventIds: EventId[];
}

// ② 主動事件（含階段性「閒聊 1、閒聊 2」與特別邀約、道歉補償）
interface ActiveEvent extends GameEventBase {
  type: 'ACTIVE';
  // 無時間窗口限制；一旦解鎖，玩家點擊即保證成功（無隨機被拒機制）。
  // 執行完畢後即轉為 COMPLETED，不可重複刷取。
  prerequisites: {
    minTrust?: number;
    requiredIntelIds?: IntelId[];
    requiredStats?: Partial<PlayerStats>; // 數值門檻統一集中於此
    requiredItems?: ItemId[];             // 例如探班咖啡、道歉禮盒（觸發時可消耗）
    requiredFlags?: FlagId[];             // 例如負面旗標
    eventIds?: EventId[];
  };
}


3.2 扁平化對話節點圖與三層副作用（DialogueNode）

為了支撐「選項分歧後各自反應數句，再匯聚回主線」的敘事節奏，對話腳本採用以 id 互相參照的扁平化節點圖，而非巢狀樹狀結構。

type DialogueNode = LineNode | ChoiceNode | BranchNode;

interface NodeEffects {
  trustDelta?: number;
  staminaDelta?: number;      // 少數選項額外耗體（如幫忙搬重物 -5~-10）
  consumeItems?: ItemId[];    // 消耗關鍵道具或補償禮物
  grantIntelIds?: IntelId[];  // 可用於「踩雷換情報（Fail Forward）」或日常獎勵
  grantFlags?: FlagId[];
  clearFlags?: FlagId[];      // 補償事件完成後用於消除負面心結旗標
  statRewards?: Partial<PlayerStats>;
}

// ① 台詞／旁白節點
interface LineNode {
  id: string;
  type: 'LINE';
  speaker: 'NARRATOR' | 'PLAYER' | HeroineId;
  expression?: string;
  sfx?: string;
  text: string;
  // 副作用層級 2（延遲或匯聚獎勵）：走到這句時才寫入狀態（如閒聊結束固定給魅力 +1）
  effects?: NodeEffects;
  // nextNodeId 為 null 時代表事件結束，結算時間格並切換至結算畫面
  nextNodeId: string | null;
}

// ② 選項節點（建議每 10~15 句台詞穿插一次選項，維持互動體感）
interface ChoiceOption {
  label: string;
  // 選項內的額外檢定（如「需持有道具：折疊傘」或「體格 >= 8」）；
  // 未達標時反灰不可選，但同節點必保留不卡關的普通選項。
  condition?: {
    requiredItem?: ItemId;
    minStat?: Partial<PlayerStats>;
  };
  // 副作用層級 1（最主要）：選下後立即寫入領域狀態（供後續 BranchNode 讀取），
  // 同時暫存於 eventLog，待事件結束時於結算彈窗一次呈現。
  effects?: NodeEffects;
  targetNodeId: string | null;
}

interface ChoiceNode {
  id: string;
  type: 'CHOICE';
  choices: ChoiceOption[];
}

// ③ 條件分歧節點（資料端自動運算並跳轉，不暴露給 UI）
interface BranchNode {
  id: string;
  type: 'BRANCH';
  condition: {
    requiredFlags?: FlagId[]; // 例如檢查是否擁有「借傘人」旗標以播放彩蛋台詞
    minTrust?: number;
  };
  trueNodeId: string;
  falseNodeId: string;
}


4. UI 端介面契約設計（V1）

UI 端透過 IModelGetterV1 取得所有渲染所需的 ViewModel，並透過 IControllerV1 提交玩家意圖。所有跨物件的條件比對、防劇透標題替換與撤銷警告組裝，皆已在資料端處理完畢。

4.1 唯讀資料供應介面（IModelGetterV1）

export interface IModelGetterV1 {
  // 頂部全域狀態列（天數、時段、天氣與降雨機率、體力、金錢、三項數值）
  getHudState(): HudViewModel;

  // 大地圖各地點摘要（顯示在場女孩頭像、是否有可觸發事件提示）
  getMapLocations(): LocationSummaryVM[];

  // 點進特定地點後的完整資訊（常駐行動清單、在場女孩與可觸發的動靜事件）
  getLocationDetail(locationId: string): LocationDetailVM;

  // 傾心系統總覽（含各欄位對象與剩餘冷卻格數）
  getFocusOverview(): FocusOverviewVM;

  // 取得特定傾心對象的潛在事件清單（含模糊/正式標題與逐項條件打勾狀態）
  getHeroineFocusList(heroineId: string): HeroineFocusDetailVM;

  // 角色情報檔案（所有女孩皆可查看已取得情報與當前關係階段）
  getHeroineProfiles(): HeroineProfileVM[];

  // 背包與特定地點商店清單
  getInventory(): InventoryItemVM[];
  getShopItems(locationId: string): ShopItemVM[];

  // 對話畫面狀態（進行中回傳 LINE 或 CHOICE，否則回傳 null）
  getCurrentDialogueState(): DialogueViewModel | null;

  // 最近一次事件結束後的累積結算資料（供彈出結算卡片使用）
  getLastEventSettlement(): EventSettlementVM | null;

  // 若已達第 21 天夜晚結束後，回傳最終結局資料
  getEndingResult(): EndingResultVM | null;
}


為了讓 UI 元件能直接綁定渲染而不必自行解析邏輯，核心 ViewModel 的欄位設計如下：

export interface HudViewModel {
  day: number;
  maxDay: number;
  slot: TimeSlot;
  isHoliday: boolean;
  weather: Weather;
  eveningRainChance: number;
  stamina: number;
  maxStamina: number;
  money: number;
  stats: { intelligence: number; physique: number; charm: number };
}

export interface FocusOverviewVM {
  maxSlots: number;
  slots: Array<{
    slotIndex: number;
    heroineId: HeroineId | null;
    heroineName: string | null;
    cooldownRemaining: number; // 0 代表可立即切換
    canSwitch: boolean;
  }>;
}

export interface PotentialEventVM {
  eventId: EventId;
  type: 'PASSIVE' | 'ACTIVE';
  displayTitle: string;      // LOCKED 時回傳 hintTitle；AVAILABLE 後回傳正式 title
  status: EventStatus;
  timeWindowHint?: string;   // 例如 "第 3 天前・雨天傍晚"
  conditions: Array<{
    description: string;     // 例如 "知性 >= 10" 或 "持有道具：折疊傘"
    isMet: boolean;          // UI 直接依此繪製 [✓] 或未完成圖示
  }>;
}

export interface HeroineFocusDetailVM {
  heroineId: HeroineId;
  heroineName: string;
  trust: number;
  // 已過濾掉 hideUntilFlagMet === true 且旗標尚未成立的動態補償事件
  potentialEvents: PotentialEventVM[];
}

export interface HeroineProfileVM {
  heroineId: HeroineId;
  name: string;
  bio: string;
  trust: number;
  unlockedIntel: Intel[];
}

export interface TriggerableEventVM {
  eventId: EventId;
  type: 'PASSIVE' | 'ACTIVE';
  title: string;
  // 若為會撤銷主動事件的被動事件，此陣列非空，UI 應顯示警告圖示
  revokeWarnings: Array<{
    eventId: EventId;
    title: string;
  }>;
}

export interface LocationDetailVM {
  locationId: LocationId;
  locationName: string;
  actions: Array<{
    actionId: ActionId;
    label: string;
    costTimeSlots: 0 | 1;
    staminaDelta: number;
    canExecute: boolean;     // 體力不足時為 false
    disableReason?: string;
  }>;
  presentHeroines: Array<{
    heroineId: HeroineId;
    name: string;
    triggerableEvents: TriggerableEventVM[];
  }>;
}

export interface DialogueViewModel {
  eventId: EventId;
  eventTitle: string;
  nodeType: 'LINE' | 'CHOICE'; // 資料端已自動跳過 BranchNode
  speakerName?: string;
  expression?: string;
  sfx?: string;
  text?: string;
  choices?: Array<{
    choiceIndex: number;
    label: string;
    isSelectable: boolean;
    lockReason?: string;     // 例如 "需要：折疊傘"
  }>;
}

export interface EventSettlementVM {
  eventTitle: string;
  trustDelta: number;
  staminaDelta: number;
  consumedItems: string[];
  unlockedIntelSummaries: string[];
  revokedEventTitles: string[];
}

export type EndingResultVM =
  | { type: 'ROMANCE'; heroine: HeroineProfileVM }
  | { type: 'FINAL_CHOICE'; candidates: HeroineProfileVM[] }
  | { type: 'SHURABA_SPECIAL'; heroines: HeroineProfileVM[] }
  | { type: 'FRIEND_BITTERSWEET'; heroine: HeroineProfileVM }
  | { type: 'SOLO_GROWTH' | 'SOLO_PLAIN'; highlightStat?: keyof PlayerStats };


4.2 使用者意圖操作介面（IControllerV1）

UI 端所有點擊事件皆透過 IControllerV1 呼叫資料端，並根據回傳的 ActionResult 決定下一步畫面轉場。

export type ActionFailureReason =
  | 'INSUFFICIENT_STAMINA'
  | 'INSUFFICIENT_MONEY'
  | 'DAILY_LIMIT_REACHED'
  | 'COOLDOWN_ACTIVE'
  | 'CONDITION_NOT_MET'
  | 'REQUIRE_REVOKE_CONFIRM'; // 兩段式防呆：提示即將撤銷尚未看過的主動事件

export type NextScreen =
  | 'STAY_MAP'
  | 'ENTER_DIALOGUE'
  | 'SHOW_SETTLEMENT'
  | 'SHOW_ENDING';

export type ActionResult =
  | { success: true; nextScreen: NextScreen; toastMessage?: string }
  | { success: false; reason: ActionFailureReason; message: string };

export interface IControllerV1 {
  // 1. 切換傾心對象（0 時間消耗；立即生效並重置該欄位冷卻為 6~8 格）
  switchFocus(slotIndex: number, targetHeroineId: HeroineId): ActionResult;

  // 2. 執行地圖常駐行動（打工、鍛鍊、打聽情報、休息；成功後推進 1 格時間）
  executeMapAction(locationId: LocationId, actionId: ActionId): ActionResult;

  // 3. 商店購買與補給品使用（0 時間消耗）
  buyItem(itemId: ItemId, quantity: number): ActionResult;
  useSupplyItem(itemId: ItemId): ActionResult;

  // 4. 事件觸發與對話推進
  // 若該被動事件會撤銷主動事件且 confirmRevokeWarning 為 false，
  // 資料端將回傳 REQUIRE_REVOKE_CONFIRM，待 UI 確認後再以 true 重新呼叫。
  startEvent(eventId: EventId, confirmRevokeWarning?: boolean): ActionResult;
  advanceDialogue(): ActionResult;
  selectChoice(choiceIndex: number): ActionResult;

  // 5. 關閉結算彈窗並清除暫存結算資料
  acknowledgeSettlement(): ActionResult;
}


5. 核心遊戲迴圈與狀態流轉虛擬碼

以下虛擬碼示範引擎內部如何串接領域模型與介面請求，涵蓋「傾心切換與時間推進 Tick」、「事件啟動防呆與對話跳轉」以及「第 21 天結局結算」。所有核心遊戲機制均以註解標示於對應步驟旁。

5.1 傾心切換與時間推進 Tick（switchFocus & advanceTimeSlot）

傾心切換不消耗時間格但啟動冷卻；而任何消耗 1 格時間的行動皆須經過 advanceTimeSlot，統一處理冷卻遞減、跨日睡覺回體、過期事件關閉與新事件解鎖。

function switchFocus(
  state: GameState,
  slotIndex: number,
  targetHeroineId: HeroineId
): ActionResult {
  const slot = state.focus.slots[slotIndex];
  if (!slot || slotIndex >= state.focus.maxSlots) {
    return { success: false, reason: 'CONDITION_NOT_MET', message: '無效的傾心欄位' };
  }

  // 冷卻檢查：只有冷卻歸 0 時才能切換對象
  if (slot.cooldownRemaining > 0) {
    return {
      success: false,
      reason: 'COOLDOWN_ACTIVE',
      message: `距離下次可切換尚餘 ${slot.cooldownRemaining} 格時間`,
    };
  }

  // 無情報真空期：切換瞬間立即更換對象並顯示新清單，同時重置冷卻為 6~8 格（此處設為 6）
  slot.heroineId = targetHeroineId;
  slot.cooldownRemaining = 6;

  return { success: true, nextScreen: 'STAY_MAP' };
}

function advanceTimeSlot(state: GameState): NextScreen {
  // 1. 檢查是否已來到遊戲終點（第 21 天夜晚結束）
  if (state.clock.day === state.clock.maxDay && state.clock.slot === 'NIGHT') {
    state.endingResult = evaluateEnding(state);
    return 'SHOW_ENDING';
  }

  // 2. 推進時間格（MORNING -> AFTERNOON -> EVENING -> NIGHT -> 隔日 MORNING）
  const nextSlotMap: Record<TimeSlot, TimeSlot> = {
    MORNING: 'AFTERNOON',
    AFTERNOON: 'EVENING',
    EVENING: 'NIGHT',
    NIGHT: 'MORNING',
  };
  const prevSlot = state.clock.slot;
  state.clock.slot = nextSlotMap[prevSlot];

  // 3. 若從 NIGHT 跨日到隔天 MORNING，執行跨日結算
  if (prevSlot === 'NIGHT') {
    state.clock.day += 1;
    state.clock.isHoliday = checkIsHoliday(state.clock.day);

    // 核心體力機制：睡覺固定回復 +65 體力（不回滿 100），
    // 若前一天把體力耗盡至 0，隔天僅有 65 體力，製造跨日排程壓力。
    state.player.stamina = Math.min(state.player.maxStamina, state.player.stamina + 65);

    // 重置每日補給品飲用次數並生成當日天氣與傍晚降雨機率
    resetDailySupplyLimits(state.player);
    rollDailyWeatherAndRainChance(state.clock);
  }

  // 4. 傾心冷卻遞減：每個欄位獨立扣減 1 格（最低為 0）
  for (const slot of state.focus.slots) {
    if (slot.cooldownRemaining > 0) {
      slot.cooldownRemaining -= 1;
    }
  }

  // 5. 重算所有被動事件的時限過期狀態（EXPIRED）
  for (const ev of state.events.values()) {
    if (ev.type === 'PASSIVE' && (ev.status === 'LOCKED' || ev.status === 'AVAILABLE')) {
      if (ev.timeWindow.maxDay !== undefined && state.clock.day > ev.timeWindow.maxDay) {
        // 錯過限時窗口：永久標記為 EXPIRED，製造真實的得失感
        ev.status = 'EXPIRED';
      }
    }
  }

  // 6. 重新評估所有 LOCKED 事件的前置條件，符合者轉為 AVAILABLE；
  //    若為 hideUntilFlagMet === true 的動態補償事件，getHeroineFocusList 僅在負面 Flag 成立後才投影至 UI。
  reEvaluateEventUnlocks(state);

  return 'STAY_MAP';
}


5.2 事件啟動、撤銷防呆與對話推進

此段虛擬碼展示 IControllerV1 如何保護玩家不誤踩撤銷地雷，以及如何在對話中即時寫入副作用、同時將表現層提示延遲至事件結束時統一結算。

function startEvent(
  state: GameState,
  eventId: EventId,
  confirmRevokeWarning: boolean = false
): ActionResult {
  const ev = state.events.get(eventId);
  if (!ev || ev.status !== 'AVAILABLE') {
    return { success: false, reason: 'CONDITION_NOT_MET', message: '事件尚未解鎖或已失效' };
  }

  // 若為被動事件，檢查是否會撤銷尚未完成的主動事件（兩段式防呆）
  if (ev.type === 'PASSIVE' && ev.revokesActiveEventIds.length > 0 && !confirmRevokeWarning) {
    const pendingRevokes = ev.revokesActiveEventIds
      .map(id => state.events.get(id))
      .filter(target => target && (target.status === 'LOCKED' || target.status === 'AVAILABLE'));

    if (pendingRevokes.length > 0) {
      const titles = pendingRevokes.map(t => t!.title).join('、');
      return {
        success: false,
        reason: 'REQUIRE_REVOKE_CONFIRM',
        message: `完成此事件後，將無法再觸發：【${titles}】，確定要繼續嗎？`,
      };
    }
  }

  // 初始化當前對話執行器與暫存結算紀錄（eventLog）
  state.activeDialogue = {
    eventId: ev.id,
    currentNodeId: resolveNextNonBranchNode(state, ev, ev.entryNodeId),
    settlementBuffer: createEmptySettlement(ev.title),
  };

  return { success: true, nextScreen: 'ENTER_DIALOGUE' };
}

function selectChoice(state: GameState, choiceIndex: number): ActionResult {
  const session = state.activeDialogue!;
  const ev = state.events.get(session.eventId)!;
  const node = findNode(ev, session.currentNodeId) as ChoiceNode;
  const option = node.choices[choiceIndex];

  // 1. 立即將選項副作用寫入領域狀態（確保同一場對話後續的 BranchNode 能讀到新旗標或信任度）
  //    同時記錄至 settlementBuffer，待事件結束後於結算彈窗一次顯示。
  if (option.effects) {
    applyEffectsAndRecordBuffer(state, ev.heroineId, option.effects, session.settlementBuffer);
  }

  // 2. 推進至目標節點（自動穿透任何 BranchNode），若為 null 則進入事件結算
  return moveToNodeOrFinish(state, ev, option.targetNodeId);
}

function moveToNodeOrFinish(
  state: GameState,
  ev: GameEventBase,
  rawNextNodeId: string | null
): ActionResult {
  const resolvedId = resolveNextNonBranchNode(state, ev, rawNextNodeId);

  if (resolvedId !== null) {
    state.activeDialogue!.currentNodeId = resolvedId;
    const nextNode = findNode(ev, resolvedId);
    // 若為 LINE 節點且帶有延遲／匯聚副作用，於抵達該句時套用
    if (nextNode.type === 'LINE' && nextNode.effects) {
      applyEffectsAndRecordBuffer(
        state,
        ev.heroineId,
        nextNode.effects,
        state.activeDialogue!.settlementBuffer
      );
    }
    return { success: true, nextScreen: 'ENTER_DIALOGUE' };
  }

  // --- 事件結束結算（nextNodeId === null） ---
  // 1. 標記事件完成（主動事件如「閒聊 1」做完即消失，不允許原地重複刷取）
  ev.status = 'COMPLETED';

  // 2. 若為被動事件，永久撤銷對應的舊階段主動事件
  if (ev.type === 'PASSIVE') {
    for (const activeId of ev.revokesActiveEventIds) {
      const target = state.events.get(activeId);
      if (target && (target.status === 'LOCKED' || target.status === 'AVAILABLE')) {
        target.status = 'REVOKED';
        state.activeDialogue!.settlementBuffer.revokedEventTitles.push(target.title);
      }
    }
  }

  // 3. 保存結算彈窗資料並推進 1 格時間（同時檢查是否觸發第 21 天結局）
  state.lastSettlement = state.activeDialogue!.settlementBuffer;
  state.activeDialogue = null;

  const postTickScreen = advanceTimeSlot(state);
  return {
    success: true,
    nextScreen: postTickScreen === 'SHOW_ENDING' ? 'SHOW_ENDING' : 'SHOW_SETTLEMENT',
  };
}


5.3 第 21 天結局判定流程（evaluateEnding）

結局判定結合「關鍵里程碑事件」、「信任度門檻」與「負面旗標狀態」，確保玩家不能只靠無腦刷數值通關，而必須真正兼顧時間節點與心結修復。

function evaluateEnding(state: GameState): EndingResultVM {
  const romanceCandidates: Heroine[] = [];
  const friendCandidates: Heroine[] = [];

  for (const heroine of state.heroines.values()) {
    const finalEvent = state.events.get(heroine.finalRelationshipEventId);
    const icebreakerEvent = state.events.get(heroine.icebreakerEventId);
    const hasUnresolvedNegativeFlag = heroine.negativeFlagIds.some(flag =>
      state.player.flags.has(flag)
    );

    // 1. 戀人結局條件：最終關係事件完成 + Trust >= 80 + 無未消除的負面心結旗標
    if (
      finalEvent?.status === 'COMPLETED' &&
      heroine.trust >= 80 &&
      !hasUnresolvedNegativeFlag
    ) {
      romanceCandidates.push(heroine);
      continue;
    }

    // 2. 友人／曖昧未滿結局條件：已完成破冰 + Trust 介於 45~79（或帶傷未補救）
    if (icebreakerEvent?.status === 'COMPLETED' && heroine.trust >= 45) {
      friendCandidates.push(heroine);
    }
  }

  // 多人同時達標時：檢查是否觸發排他承諾衝突（修羅場結局），否則進入最終日抉擇
  if (romanceCandidates.length >= 2) {
    if (hasExclusiveCommitmentConflict(state, romanceCandidates)) {
      return {
        type: 'SHURABA_SPECIAL',
        heroines: romanceCandidates.map(toHeroineProfileVM),
      };
    }
    return {
      type: 'FINAL_CHOICE',
      candidates: romanceCandidates.map(toHeroineProfileVM),
    };
  }

  if (romanceCandidates.length === 1) {
    return { type: 'ROMANCE', heroine: toHeroineProfileVM(romanceCandidates[0]) };
  }

  // 無人達戀人門檻，取最高信任度進入友人／遺憾結局
  if (friendCandidates.length > 0) {
    friendCandidates.sort((a, b) => b.trust - a.trust);
    return {
      type: 'FRIEND_BITTERSWEET',
      heroine: toHeroineProfileVM(friendCandidates[0]),
    };
  }

  // 3. 保底：個人成長結局（單項吸引力數值或金錢達極高門檻，否則為平淡的三週）
  return evaluateSoloEnding(state.player);
}
