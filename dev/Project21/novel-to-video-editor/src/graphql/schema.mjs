export const typeDefs = /* GraphQL */ `
  """
  參考圖類型。文件規格以 character_with_env 為主，但為了相容現有劇本
  （例如 type: "character"），此欄位採用 String。
  """
  type ReferenceItem {
    id: ID!
    type: String!
    prompt: String!
  }

  type ShotItem {
    id: ID!
    prompt: String!
    duration: Int!
    dialog: String!
    ref_ids: [String!]!
    "v2 劇本：此分鏡的配樂提示詞（可為空字串）。"
    music_prompt: String!
    "v2 劇本：此分鏡要求的配樂長度（秒）。"
    music_duration: Float!
    "v2 劇本：此分鏡的音樂相對音量（線性 0–2，1 = 跟隨全域音量，0 = 靜音）。"
    music_volume: Float!
    "預覽模式：為 true 時生成影片忽略生成尺寸／turbo 設定，改用目前選擇的直式／橫式最小尺寸＋ turbo。"
    preview: Boolean!
  }

  "metadata.json 中已選用的單筆資源。"
  type SelectedAssetEntry {
    targetId: ID!
    fileName: String!
    url: String!
  }

  "YouTube 上傳預設資訊（存於專案 metadata）。"
  type YoutubeMeta {
    title: String!
    description: String!
    playlist: String!
    "private / unlisted / public"
    privacy: String!
  }

  "TikTok 上傳預設資訊（存於專案 metadata）。"
  type TiktokMeta {
    title: String!
    "PUBLIC_TO_EVERYONE / MUTUAL_FOLLOW_FRIENDS / FOLLOWER_OF_CREATOR / SELF_ONLY"
    privacy: String!
    disableComment: Boolean!
    disableDuet: Boolean!
    disableStitch: Boolean!
  }

  "音樂燒錄的全域混音設定（存於專案 metadata）。實際音量 = volume × 分鏡 music_volume。"
  type MusicMeta {
    "全域 master 音量（線性 0–2，1 = 100%；預設 0.35 ≈ −9.1 dB）。"
    volume: Float!
    "人聲出現時是否以 sidechain 壓低音樂（ducking）。"
    duck: Boolean!
    "每段音樂淡入／淡出秒數（0 = 關閉）。"
    fade: Float!
  }

  "分鏡生成設定（存於專案 metadata）。"
  type GenerationMeta {
    "分鏡影片寬度（像素）。"
    width: Int!
    "分鏡影片高度（像素）。"
    height: Int!
    "生成時是否加上 --turbo。"
    turbo: Boolean!
    "參考圖生成模型（UNET 檔名）；空字串代表沿 config 預設。"
    refModel: String!
    "影片生成（r2v）允許引用的參考類型白名單（對應 references[].type，小寫）；預設 character 與 audio。"
    refTypes: [String!]!
  }

  "ComfyUI 可用的參考圖模型清單（唯讀查詢，不會送出工作）。"
  type RefModelList {
    "z-image turbo（zit）UNET 模型檔名，依字母排序。"
    models: [String!]!
    "config.generation.refs.model 的預設模型；即使 ComfyUI 查詢失敗也會回傳。"
    defaultModel: String!
    "查詢 ComfyUI 失敗時的錯誤訊息；成功時為 null。"
    error: String
    "實際查詢的 ComfyUI 位址；查詢失敗時仍會帶上。"
    url: String
  }

  "專案連結（A → B）：只存在來源專案的 metadata。"
  type ProjectLink {
    "目標專案 key，例如 test_story9/story.json。"
    targetKey: ID!
    "目標專案目前的顯示名稱；沒有名稱或找不到時為空字串。"
    targetName: String!
    "目標專案檔目前是否存在。"
    targetExists: Boolean!
  }

  "對應 <劇本檔名>.metadata.json 的完整狀態。"
  type ProjectMetadata {
    "專案顯示名稱（可留空）；同時作為上傳社群平台的影片標題。"
    name: String!
    "視頻簡介；上傳 YouTube 時自動帶入說明。"
    description: String!
    updatedAt: String
    selectedRefs: [SelectedAssetEntry!]!
    selectedVideos: [SelectedAssetEntry!]!
    "勾選不參與最終合併的 shot_id 列表。"
    ignoredVideos: [ID!]!
    "被標記為「有瑕疵、待重做」的 shot_id 列表；僅註記，不影響合併與生成。"
    flaggedShots: [ID!]!
    "分鏡生成尺寸與 turbo 開關。"
    generation: GenerationMeta!
    "專案連結（A → B，1 對多）；沒有連結時為空陣列。"
    links: [ProjectLink!]!
    "YouTube 上傳表單預設值。"
    youtube: YoutubeMeta!
    "TikTok 上傳表單預設值。"
    tiktok: TiktokMeta!
    "音樂燒錄的全域混音設定。"
    music: MusicMeta!
  }

  type ProjectData {
    references: [ReferenceItem!]!
    shots: [ShotItem!]!
    metadata: ProjectMetadata!
  }

  type RefAsset {
    refId: ID!
    "output/<劇本檔名>/refs/<refId>/ 內所有圖片檔名（新到舊）。"
    files: [String!]!
    urls: [String!]!
    selectedFile: String
    selectedUrl: String
  }

  type VideoAsset {
    shotId: ID!
    "output/<劇本檔名>/video/<shotId>/ 內所有影片檔名（新到舊）。"
    files: [String!]!
    urls: [String!]!
    selectedFile: String
    selectedUrl: String
    isIgnored: Boolean!
    "是否被使用者標記為「有瑕疵、待重做」。"
    isFlagged: Boolean!
  }

  "output/<劇本檔名>/music/<shotId>/ 內已生成的音樂檔。"
  type MusicAsset {
    shotId: ID!
    "音樂檔名（新到舊）。"
    files: [String!]!
    urls: [String!]!
    "最新一個音樂檔名；沒有檔案時為 null。"
    selectedFile: String
    selectedUrl: String
  }

  type ProjectAssets {
    refs: [RefAsset!]!
    videos: [VideoAsset!]!
    "每個分鏡的音樂檔（output/<劇本檔名>/music/<shotId>/）。"
    music: [MusicAsset!]!
  }

  type ProjectSummary {
    "格式：<子資料夾名稱>/<檔名>.json，例如 test_story5/story.json"
    key: ID!
    folderName: String!
    fileName: String!
    refCount: Int!
    shotCount: Int!
    "專案名稱（存在 <劇本>.metadata.json，可為空字串）。"
    name: String!
    "列表大標：有名稱用名稱，否則用 key。"
    displayName: String!
    "劇本 JSON 的建立時間（ISO 字串）。"
    createdAt: String
    "劇本 JSON 的建立時間（epoch 毫秒，供前端排序）。"
    createdMs: Float!
    "是否為編輯器全域 state 中標記的最愛（列表優先顯示）。"
    isFavorite: Boolean!
  }

  type FavoriteResult {
    success: Boolean!
    projectKey: ID!
    isFavorite: Boolean!
    message: String
  }

  "app-metadata.json 中標記為已完成的專案。"
  type CompletedProjectEntry {
    "格式：<子資料夾名稱>/<檔名>.json"
    key: ID!
    folderName: String
    fileName: String
    "專案檔目前是否仍存在（檔案被刪除後仍可取消標記）。"
    exists: Boolean!
    refCount: Int
    shotCount: Int
  }

  "整個 app 共用的 metadata（app-metadata.json）。"
  type AppMetadata {
    "app-metadata.json 的實際路徑。"
    path: String!
    "已標記完成的專案；這些專案不會出現在 projects 列表。"
    completedProjects: [CompletedProjectEntry!]!
  }

  type CompletedResult {
    success: Boolean!
    projectKey: ID!
    isCompleted: Boolean!
    message: String
  }

  type ProjectInfoResult {
    success: Boolean!
    projectKey: ID!
    name: String!
    description: String!
    message: String
  }

  type ProjectDetail {
    key: ID!
    data: ProjectData!
    assets: ProjectAssets!
  }

  "output/<劇本檔名>/ 內合併工具產生的成果物。"
  type MergedArtifact {
    name: String!
    url: String!
    "檔案位元組大小。"
    size: Int!
    updatedAt: String
  }

  type MergedArtifacts {
    videos: [MergedArtifact!]!
    subtitles: [MergedArtifact!]!
    "合併時同步產生的音樂時間段檔（final_*.music.json）。"
    musicTimelines: [MergedArtifact!]!
  }

  type GenerationResult {
    success: Boolean!
    projectKey: ID!
    targetId: ID!
    message: String
    generatedFile: String
    generatedUrl: String
    assets: ProjectAssets!
    metadata: ProjectMetadata!
  }

  "分鏡音樂生成結果（output/<劇本檔名>/music/<shotId>/）。"
  type ShotMusicResult {
    success: Boolean!
    projectKey: ID!
    shotId: ID!
    message: String
    generatedFile: String
    generatedUrl: String
    assets: ProjectAssets!
  }

  type RefBatchItem {
    id: ID!
    fileName: String
    error: String
  }

  type VideoSubmitItem {
    shotId: ID!
    promptId: String
    seed: Int
    status: String
    error: String
  }

  type SubmitVideoBatchResult {
    success: Boolean!
    projectKey: ID!
    message: String
    submitted: Int!
    failed: Int!
    items: [VideoSubmitItem!]!
  }

  type VideoStatusItem {
    shotId: ID!
    "idle / queued / running / ready / failed / stale（投稿過久，已停止背景重試）"
    status: String!
    promptId: String
    fileName: String
    error: String
  }

  type DownloadVideosResult {
    success: Boolean!
    projectKey: ID!
    message: String!
    downloaded: Int!
    pending: Int!
    failed: Int!
  }

  type ResetVideoJobsResult {
    success: Boolean!
    projectKey: ID!
    message: String!
    "被改寫為 ready 的分鏡數。"
    resetCount: Int!
    "從 download_report.json 移除的失敗／待處理紀錄數。"
    reportCleared: Int!
  }

  type VideoBatchStatus {
    projectKey: ID!
    shots: [VideoStatusItem!]!
    readyCount: Int!
    pendingCount: Int!
    failedCount: Int!
    jobsUpdatedAt: String
  }

  type GenerateAllRefsResult {
    success: Boolean!
    projectKey: ID!
    message: String
    generatedCount: Int!
    failedCount: Int!
    items: [RefBatchItem!]!
    assets: ProjectAssets!
  }

  type SelectAssetResult {
    success: Boolean!
    projectKey: ID!
    targetId: ID!
    selectedFile: String!
    selectedUrl: String!
    metadata: ProjectMetadata!
  }

  type ToggleIgnoreResult {
    success: Boolean!
    projectKey: ID!
    shotId: ID!
    isIgnored: Boolean!
    metadata: ProjectMetadata!
  }

  "標記／取消標記某個分鏡「有瑕疵」的結果。"
  type ToggleFlagResult {
    success: Boolean!
    projectKey: ID!
    shotId: ID!
    isFlagged: Boolean!
    metadata: ProjectMetadata!
  }

  type MergeResult {
    success: Boolean!
    projectKey: ID!
    message: String
    outputUrl: String
    mergedShotIds: [ID!]!
    skippedShotIds: [ID!]!
    "合併時同步產生的字幕檔名（例如 final_xxx.zh-Hant.srt），沒有則為 null。"
    subtitleFile: String
    "合併時同步產生的音樂時間段檔名（例如 final_xxx.music.json），沒有則為 null。"
    musicTimeline: String
    "這次合併實際使用的轉場效果 id；none 表示硬切。"
    transition: String!
    "這次合併實際使用的轉場長度（秒）；硬切時為 0。"
    transitionSeconds: Float!
  }

  """
  一個可用的轉場效果。清單來自 workspace/lib/transitions.mjs，
  UI 的選單直接照這份資料長出來，不必另外維護。
  """
  type TransitionOption {
    id: ID!
    label: String!
    "這個效果的預設長度（秒）；0 表示它不吃長度（例如硬切）。"
    defaultDuration: Float!
    "接縫吃掉的片長（秒）：0 = 總長不變，負值 = 每個接縫會縮短影片。"
    overlapSec: Float!
  }

  type SyncDurationsResult {
    success: Boolean!
    projectKey: ID!
    message: String
    "實際被改寫的分鏡數量。"
    changed: Int!
    "校正後的總時長（秒）。"
    totalSeconds: Float
    "校正後的分鏡清單（dryRun 時為試算結果，不改寫檔案）。"
    shots: [ShotItem!]!
    dryRun: Boolean!
  }

  type UpdateItemResult {
    success: Boolean!
    projectKey: ID!
    targetId: ID!
    message: String
    "改寫後的分鏡清單，方便前端就地更新。"
    shots: [ShotItem!]!
    "改寫後的參考圖清單。"
    references: [ReferenceItem!]!
  }

  "調整分鏡順序的結果。"
  type MoveShotResult {
    success: Boolean!
    projectKey: ID!
    targetId: ID!
    "實際移動的方向：up（前移）或 down（後移）。"
    direction: String!
    message: String
    "移動後的完整分鏡順序。"
    shots: [ShotItem!]!
    "改寫後的參考圖清單。"
    references: [ReferenceItem!]!
  }

  type AutoSelectResult {
    success: Boolean!
    projectKey: ID!
    message: String
    "目前總共已選用的參考圖數量。"
    selectedRefCount: Int!
    "目前總共已選用的影片數量。"
    selectedVideoCount: Int!
    assets: ProjectAssets!
    metadata: ProjectMetadata!
  }

  "劇本檔的原始文字內容，供 UI 直接編輯／下載。"
  type RawJsonPayload {
    key: ID!
    fileName: String!
    "檔案位元組大小（UTF-8）。"
    byteSize: Int!
    "檔案最後修改時間（ISO 8601）。"
    updatedAt: String
    "磁碟上的原樣內容（未經正規化、未重新縮排）。"
    content: String!
  }

  type UpdateRawJsonResult {
    success: Boolean!
    projectKey: ID!
    message: String
    "寫入後的檔案位元組大小。"
    byteSize: Int!
    refCount: Int!
    shotCount: Int!
    "寫入成功但仍需注意的資料提醒（例如 shot 引用不存在的 ref）。"
    warnings: [String!]!
  }

  "單一參考或分鏡項目的原始 JSON，供 UI 直接編輯。"
  type ItemRawJsonPayload {
    projectKey: ID!
    "ref 或 shot。"
    kind: String!
    targetId: ID!
    "項目內容的位元組大小（UTF-8）。"
    byteSize: Int!
    "劇本檔最後修改時間（ISO 8601）。"
    updatedAt: String
    "該項目在劇本 JSON 內的原始物件（2 空白縮排）。"
    content: String!
  }

  type UpdateItemRawJsonResult {
    success: Boolean!
    projectKey: ID!
    "ref 或 shot。"
    kind: String!
    targetId: ID!
    message: String
    "寫入後的劇本檔位元組大小。"
    byteSize: Int!
    refCount: Int!
    shotCount: Int!
    "寫入成功但仍需注意的資料提醒（例如 shot 引用不存在的 ref）。"
    warnings: [String!]!
  }

  "把單一 reference 與其生成檔案複製到另一個專案的結果。"
  type CopyReferenceResult {
    success: Boolean!
    projectKey: ID!
    targetKey: ID!
    refId: ID!
    "inserted（目標原本沒有同 id 參考）或 updated（目標已有同 id，覆蓋）。"
    action: String!
    "從 refs/<refId>/ 複製過去的檔案數（含子目錄）。"
    copiedFiles: Int!
    "複製的位元組總數。"
    copiedBytes: Int!
    "來源是否已有 refs/<refId>/ 資料夾；false 代表只複製了 JSON 元素。"
    folderExists: Boolean!
    refCount: Int!
    shotCount: Int!
    warnings: [String!]!
    message: String
  }

  type YoutubeMetaResult {
    success: Boolean!
    projectKey: ID!
    message: String
    youtube: YoutubeMeta!
  }

  type TiktokMetaResult {
    success: Boolean!
    projectKey: ID!
    message: String
    tiktok: TiktokMeta!
  }

  type GenerationSettingsResult {
    success: Boolean!
    projectKey: ID!
    message: String
    generation: GenerationMeta!
  }

  "新增空白專案的結果。"
  type CreateProjectResult {
    success: Boolean!
    projectKey: ID!
    folderName: String!
    fileName: String!
    message: String
  }

  "合併 JSON 的來源專案摘要。"
  type MergeProjectSource {
    key: ID!
    "使用者選擇的順序（1 起算，越前面優先權越高）。"
    order: Int!
    name: String!
    displayName: String!
    refCount: Int!
    shotCount: Int!
    "來源專案是否已有 output/<劇本檔名>/ 資料夾。"
    outputExists: Boolean!
  }

  "同 id 元素在合併時的一個候選版本。"
  type MergeConflictVersion {
    projectKey: ID!
    order: Int!
    projectName: String!
    "元素原始 JSON（2 空白縮排），保留未知欄位。"
    rawJson: String!
    "reference 才有：type。"
    type: String
    prompt: String!
    "shot 才有：duration。"
    duration: Int
    "shot 才有：dialog。"
    dialog: String
    "shot 才有：ref_ids。"
    refIds: [String!]
  }

  "合併時同 id 的元素（reference 或 shot）衝突。"
  type MergeConflict {
    id: ID!
    "ref 或 shot。"
    kind: String!
    "預設版本來源（順序最前面的專案）。"
    defaultProjectKey: ID!
    versions: [MergeConflictVersion!]!
  }

  "合併預覽：扁平化後的數量與重名衝突清單。"
  type MergePreview {
    sources: [MergeProjectSource!]!
    totalReferences: Int!
    totalShots: Int!
    conflicts: [MergeConflict!]!
    warnings: [String!]!
  }

  "合併時對某個同 id 元素指定要採用的來源專案。"
  input MergeConflictChoiceInput {
    "ref 或 shot。"
    kind: String!
    id: ID!
    "要採用哪個來源專案的版本（必須是該元素的候選版本之一）。"
    projectKey: ID!
  }

  "合併多個專案 JSON 的結果。"
  type MergeProjectsResult {
    success: Boolean!
    projectKey: ID!
    message: String!
    refCount: Int!
    shotCount: Int!
    conflictCount: Int!
    copiedFiles: Int!
    copiedBytes: Int!
    "沒有 output 資料夾可複製的來源專案 key。"
    missingOutputs: [ID!]!
    warnings: [String!]!
  }

  "設定或解除專案連結的結果。"
  type ProjectLinkResult {
    success: Boolean!
    projectKey: ID!
    message: String
    "操作後剩下的連結清單；全部解除時為空陣列。"
    links: [ProjectLink!]!
  }

  "同步到單一目標專案的結果。"
  type SyncProjectTargetResult {
    targetKey: ID!
    "這個目標是否同步成功。"
    ok: Boolean!
    message: String!
    "寫入後目標的參考圖數量；失敗時為 0。"
    refCount: Int!
    "寫入後目標的分鏡數量；失敗時為 0。"
    shotCount: Int!
    "寫入的位元組數；失敗時為 0。"
    byteSize: Int!
    "寫入成功但仍需注意的資料提醒（例如 shot 引用不存在的 ref）。"
    warnings: [String!]!
  }

  "把來源專案的整份劇本 JSON 覆蓋到全部連結目標的結果。"
  type SyncProjectLinkResult {
    "至少一個目標成功即為 true；逐一結果見 targets。"
    success: Boolean!
    projectKey: ID!
    message: String
    "已同步成功的目標數。"
    syncedCount: Int!
    "同步失敗的目標數。"
    failedCount: Int!
    targets: [SyncProjectTargetResult!]!
  }

  type Query {
    "列出所有符合 references / shots 格式的專案（最愛優先，其餘按 key 排序）；已標記完成的專案不會出現。"
    projects: [ProjectSummary!]!

    "讀取 app-metadata.json 與其中已完成的專案清單。"
    appMetadata: AppMetadata!

    "依 projectKey 回傳原始劇本、靜態資源列表與 metadata 狀態。"
    project(key: ID!): ProjectDetail

    "讀取劇本檔的原始 JSON 文字（給 raw 編輯器與下載使用）。"
    projectRawJson(key: ID!): RawJsonPayload

    "讀取單一 reference / shot 的原始 JSON 物件（kind 為 ref 或 shot）；專案不存在時回傳 null。"
    itemRawJson(projectKey: ID!, kind: String!, id: ID!): ItemRawJsonPayload

    "列出合併後的 final_* 影片與字幕，供 YouTube 上傳頁勾選。"
    projectArtifacts(projectKey: ID!): MergedArtifacts!

    "查詢批次投稿後各分鏡的下載狀態；可供前端輪詢。"
    videoBatchStatus(projectKey: ID!): VideoBatchStatus!

    """
    預覽合併多個專案 JSON：依 projectKeys 順序扁平化合併 references / shots，
    回傳扁平後數量與同 id 衝突清單（預設版本為順序最前面的專案）。不會寫入任何檔案。
    """
    mergeProjectsPreview(projectKeys: [ID!]!): MergePreview!

    "列出 ComfyUI 上的 z-image turbo（zit）模型，供參考圖生成選擇；只讀 /object_info，不送出工作。"
    refModels: RefModelList!

    "列出合併可用的轉場效果（來自 workspace/lib/transitions.mjs）。"
    mergeTransitions: [TransitionOption!]!
  }

  type Mutation {
    "設定專案為我的最愛；寫入 editor-state.json，不影響劇本與其 metadata。"
    setProjectFavorite(projectKey: ID!, favorite: Boolean!): FavoriteResult!

    "標記／取消標記專案為已完成；寫入 app-metadata.json，標記後不會出現在 projects 列表。"
    setProjectCompleted(projectKey: ID!, completed: Boolean!): CompletedResult!

    "更新專案名稱與視頻簡介（寫入 <劇本>.metadata.json）；名稱同時作為上傳標題。"
    updateProjectInfo(projectKey: ID!, name: String, description: String): ProjectInfoResult!

    "生成參考圖；不會寫入 metadata（工具會自動使用最新檔案）。"
    generateRefImage(projectKey: ID!, refId: ID!): GenerationResult!

    "一次呼叫 workspace 工具生成全部參考圖；不帶 --id，由工具走完整個 references。"
    generateAllRefs(projectKey: ID!): GenerateAllRefsResult!

    "生成 R2V 影片；沒有手動選用時會使用 refs/<refId> 內最新的圖，不會寫入 metadata。"
    generateShotVideo(projectKey: ID!, shotId: ID!): GenerationResult!

    """
    依分鏡的 music_prompt / music_duration 提交 ComfyUI 生成配樂，
    檔案寫到 output/<劇本檔名>/music/<shotId>/。music_prompt 為空或長度無效時回傳錯誤。
    """
    generateShotMusic(projectKey: ID!, shotId: ID!): ShotMusicResult!

    "批次投稿分鏡到 ComfyUI（不等待生成完成）；shotIds 省略時為全部未忽略分鏡。"
    submitVideoBatch(projectKey: ID!, shotIds: [ID!]): SubmitVideoBatchResult!

    "強制重抓 render_jobs.json 內所有影片（忽略既有檔案與先前的失敗紀錄）。"
    downloadAllVideos(projectKey: ID!): DownloadVideosResult!

    """
    把 render_jobs.json 內所有分鏡標記為 ready 並清除 prompt_id，
    同時從 download_report.json 移除對應紀錄，之後不再被背景下載或頁面載入偵測。
    不會取消 ComfyUI 上已投稿的工作，也不會刪除已下載的影片。
    """
    resetVideoJobs(projectKey: ID!): ResetVideoJobsResult!

    "指定某個 ref_id 使用哪個圖片檔，寫入 metadata.json。"
    selectRefImage(projectKey: ID!, refId: ID!, fileName: String!): SelectAssetResult!

    "修改某個 reference 的 prompt，直接寫回劇本 JSON。"
    updateReference(projectKey: ID!, refId: ID!, prompt: String!): UpdateItemResult!

    """
    修改某個分鏡的 prompt / duration / music_prompt / music_duration / music_volume / preview（可只傳其中幾個），
    直接寫回劇本 JSON。
    """
    updateShot(
      projectKey: ID!
      shotId: ID!
      prompt: String
      duration: Int
      musicPrompt: String
      musicDuration: Float
      "分鏡音樂相對音量（線性 0–2，1 = 跟隨全域音量，0 = 靜音）。"
      musicVolume: Float
      "預覽模式：true 時生成影片忽略尺寸／turbo 設定，改用目前方向最小尺寸＋ turbo。"
      preview: Boolean
    ): UpdateItemResult!

    """
    將某個分鏡在 shots[] 中的順序前移或後移一格（direction 為 up 或 down），
    直接改寫劇本 JSON；第一個分鏡前移、最後一個分鏡後移會回傳錯誤。
    """
    moveShot(projectKey: ID!, shotId: ID!, direction: String!): MoveShotResult!

    """
    以整份 raw JSON 覆蓋劇本檔（會先驗證 JSON 語法與 references / shots 格式）。
    寫回時統一為 2 空白縮排＋結尾換行。
    """
    updateRawJson(projectKey: ID!, content: String!): UpdateRawJsonResult!

    """
    以單一 reference / shot 的 raw JSON 覆蓋該項目（kind 為 ref 或 shot）。
    只替換目標項目，其他項目與頂層未知欄位原樣保留；id 不可修改。
    寫入前會驗證整份劇本格式，寫回統一為 2 空白縮排＋結尾換行。
    """
    updateItemRawJson(projectKey: ID!, kind: String!, id: ID!, content: String!): UpdateItemRawJsonResult!

    "更新專案的 YouTube 上傳預設資訊（寫入 metadata.json）。"
    updateYoutubeMeta(projectKey: ID!, title: String, description: String, playlist: String, privacy: String): YoutubeMetaResult!

    "更新專案的 TikTok 上傳預設資訊（寫入 metadata.json）。"
    updateTiktokMeta(projectKey: ID!, title: String, privacy: String, disableComment: Boolean, disableDuet: Boolean, disableStitch: Boolean): TiktokMetaResult!

    """
    更新專案的分鏡生成設定與參考圖模型（寫入 metadata.json）。
    width / height 必須是支援的尺寸組合（608×352、736×416、864×480、960×544 及其直式）；
    只傳 turbo 或 refModel 時尺寸維持原值。未設定過的專案預設 352×608、使用 turbo。
    refModel 省略時維持原值；傳空字串代表回到 config 預設模型。
    refTypes 是影片生成（r2v）引用的參考類型白名單（例如 ["character", "audio"]），
    省略時維持原值，預設為 character + audio；至少要勾選一種類型。
    """
    updateGenerationSettings(projectKey: ID!, width: Int, height: Int, turbo: Boolean, refModel: String, refTypes: [String!]): GenerationSettingsResult!

    """
    在 config.newProjectDir（預設 default_story）建立一份空的劇本 JSON。
    fileName 可省略 .json；已存在時回傳錯誤，不會覆蓋。
    """
    createProject(fileName: String!): CreateProjectResult!

    """
    合併多個專案 JSON 成新專案（不可覆蓋既有專案）：
    references / shots 依 projectKeys 順序扁平合併，同 id 元素依 choices 選擇版本（預設最前面的專案）；
    寫入 <targetFolder>/<fileName> 後，把各來源 output/<劇本檔名>/ 內對應的生成檔案
    （refs/<refId>/、video/<shotId>/ 及其他輸出檔）複製到新專案 output 中。
    """
    mergeProjects(
      projectKeys: [ID!]!
      targetFolder: String!
      fileName: String!
      choices: [MergeConflictChoiceInput!]
    ): MergeProjectsResult!

    "新增專案連結 A → B（1 對多；只寫入 A 的 metadata，B 不會自動連回）。"
    setProjectLink(projectKey: ID!, targetKey: ID!): ProjectLinkResult!

    "移除 A 的單一連結；不影響任何劇本或素材。"
    removeProjectLink(projectKey: ID!, targetKey: ID!): ProjectLinkResult!

    "解除 A 的全部連結；不影響任何劇本或素材。"
    clearProjectLinks(projectKey: ID!): ProjectLinkResult!

    """
    同步提示詞：把來源專案的整份劇本 JSON 覆蓋到連結目標。
    只改目標的劇本檔；目標的 metadata（名稱、生成尺寸、選用版本）與既有影片不受影響。
    指定 targetKey 時只同步該目標；省略時同步全部已連結目標。
    單一目標失敗不會中止其他目標，逐一結果見 targets。
    """
    syncProjectLink(projectKey: ID!, targetKey: ID): SyncProjectLinkResult!

    """
    把來源專案的某個 reference 元素 upsert 到目標專案的 references[]，
    並把 refs/<refId>/ 內所有已生成檔案（含子目錄）複製到目標專案。
    目標已有同 id 的 reference 時覆蓋該筆，否則附加；寫入前驗證目標劇本格式。
    """
    copyReferenceToProject(projectKey: ID!, refId: ID!, targetKey: ID!): CopyReferenceResult!

    "指定某個 shot_id 使用哪個影片檔，寫入 metadata.json。"
    selectShotVideo(projectKey: ID!, shotId: ID!, fileName: String!): SelectAssetResult!

    "設定某個分鏡是否在最終合併時忽略（不刪檔、不動劇本）。"
    setShotVideoIgnored(projectKey: ID!, shotId: ID!, ignored: Boolean!): ToggleIgnoreResult!

    "標記／取消標記某個分鏡為「有瑕疵」；純註記，不影響合併與生成。"
    setShotFlagged(projectKey: ID!, shotId: ID!, flagged: Boolean!): ToggleFlagResult!

    "把尚未選用但已有檔案的參考圖／影片補選為最新版本；已選用的不會被改動。"
    autoSelectLatest(projectKey: ID!): AutoSelectResult!

    """
    依台詞字數重算每個分鏡的 duration（呼叫 set_durations_from_dialog）。
    shotIds 有值時只重算指定分鏡，其餘分鏡維持原值。
    預設會改寫劇本 JSON；dryRun 只回報不寫檔。
    """
    syncDurations(
      projectKey: ID!
      rate: Float
      minDuration: Float
      dryRun: Boolean = false
      shotIds: [ID!]
    ): SyncDurationsResult!

    """
    依 shots 順序合併未忽略且已選定的影片，輸出 output/<劇本檔名>/final_<timestamp>.mp4。

    transition 指定接縫的轉場效果（名稱見 mergeTransitions）；省略時用 config.merge.transition。
    transitionSeconds 省略時用該效果的預設長度。有轉場時一律重新編碼；
    像 dip 這種不吃片長的效果不會改變總長，字幕時間軸也跟著不變。
    """
    mergeProjectVideos(
      projectKey: ID!
      transition: String
      transitionSeconds: Float
    ): MergeResult!
  }
`;
