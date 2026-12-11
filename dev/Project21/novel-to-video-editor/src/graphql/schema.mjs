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

    "對應 <劇本檔名>.metadata.json 的完整狀態。"
  type ProjectMetadata {
    "專案顯示名稱（可留空）；同時作為上傳社群平台的影片標題。"
    name: String!
    "視頻簡介；上傳 YouTube 時自動帶入說明。"
    description: String!
    "這份 metadata 對應的生成尺寸。"
    size: String!
    updatedAt: String
    selectedRefs: [SelectedAssetEntry!]!
    selectedVideos: [SelectedAssetEntry!]!
    "勾選不參與最終合併的 shot_id 列表。"
    ignoredVideos: [ID!]!
    "被標記為「有瑕疵、待重做」的 shot_id 列表；僅註記，不影響合併與生成。"
    flaggedShots: [ID!]!
    "YouTube 上傳表單預設值。"
    youtube: YoutubeMeta!
    "TikTok 上傳表單預設值。"
    tiktok: TiktokMeta!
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
    "這個 asset 屬於哪個生成尺寸。"
    size: String!
    "output/<劇本檔名>/video[/<尺寸>]/<shotId>/ 內所有影片檔名（新到舊）。"
    files: [String!]!
    urls: [String!]!
    selectedFile: String
    selectedUrl: String
    isIgnored: Boolean!
    "是否被使用者標記為「有瑕疵、待重做」。"
    isFlagged: Boolean!
  }

  type ProjectAssets {
    refs: [RefAsset!]!
    videos: [VideoAsset!]!
    "這份 assets 對應的生成尺寸（例如 416x736）。"
    size: String!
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
    "啟用的生成尺寸清單（尺寸下拉選單只列這些）。"
    enabledSizes: [String!]!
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

  "單一生成尺寸。每個尺寸都有自己的輸出環境（影片、render_jobs、合併成品）。"
  type SizeProfile {
    "格式 <寬>x<高>，例如 416x736。"
    key: String!
    width: Int!
    height: Int!
    "portrait（直式）/ landscape（橫式）"
    orientation: String!
    "是否為目前預設尺寸（舊的平鋪 video/ 路徑）。"
    isDefault: Boolean!
    "是否在 app-metadata.json 的啟用清單中。"
    enabled: Boolean!
  }

  type SizeProfiles {
    presets: [SizeProfile!]!
    enabled: [String!]!
    "目前預設尺寸（config.generation.video.defaultSize）。"
    defaultSize: String!
  }

  type EnabledSizesResult {
    success: Boolean!
    enabled: [String!]!
    message: String
  }

  type MergedArtifact {
    name: String!
    url: String!
    "檔案位元組大小。"
    size: Int!
    "這個成果物屬於哪個生成尺寸（例如 416x736）。"
    resolution: String!
    updatedAt: String
  }

  type MergedArtifacts {
    videos: [MergedArtifact!]!
    subtitles: [MergedArtifact!]!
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

  type VideoBatchStatus {
    projectKey: ID!
    "這份狀態對應的生成尺寸。"
    size: String!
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

  type Query {
    "列出所有符合 references / shots 格式的專案（最愛優先，其餘按 key 排序）；已標記完成的專案不會出現。"
    projects: [ProjectSummary!]!

    "讀取 app-metadata.json 與其中已完成的專案清單。"
    appMetadata: AppMetadata!

    "依 projectKey 回傳原始劇本、靜態資源列表與 metadata 狀態。size 決定看哪一套尺寸的影片。"
    project(key: ID!, size: String): ProjectDetail

    "讀取劇本檔的原始 JSON 文字（給 raw 編輯器與下載使用）。"
    projectRawJson(key: ID!): RawJsonPayload

    "列出合併後的 final_* 影片與字幕，供 YouTube 上傳頁勾選。"
    projectArtifacts(projectKey: ID!): MergedArtifacts!

    "查詢批次投稿後各分鏡的下載狀態；可供前端輪詢。size 省略時用預設尺寸。"
    videoBatchStatus(projectKey: ID!, size: String): VideoBatchStatus!

    "可用的生成尺寸清單與目前啟用的尺寸（app-metadata.json）。"
    sizeProfiles: SizeProfiles!
  }

  type Mutation {
    "設定專案為我的最愛；寫入 editor-state.json，不影響劇本與其 metadata。"
    setProjectFavorite(projectKey: ID!, favorite: Boolean!): FavoriteResult!

    "標記／取消標記專案為已完成；寫入 app-metadata.json，標記後不會出現在 projects 列表。"
    setProjectCompleted(projectKey: ID!, completed: Boolean!): CompletedResult!

    "設定啟用的生成尺寸清單（寫入 app-metadata.json）；至少保留一個。"
    setEnabledSizes(sizes: [String!]!): EnabledSizesResult!

    "更新專案名稱與視頻簡介（寫入 <劇本>.metadata.json）；名稱同時作為上傳標題。"
    updateProjectInfo(projectKey: ID!, name: String, description: String): ProjectInfoResult!

    "生成參考圖；不會寫入 metadata（工具會自動使用最新檔案）。"
    generateRefImage(projectKey: ID!, refId: ID!, size: String): GenerationResult!

    "一次呼叫 workspace 工具生成全部參考圖；不帶 --id，由工具走完整個 references。"
    generateAllRefs(projectKey: ID!, size: String): GenerateAllRefsResult!

    "生成 R2V 影片；沒有手動選用時會使用 refs/<refId> 內最新的圖，不會寫入 metadata。"
    generateShotVideo(projectKey: ID!, shotId: ID!, size: String): GenerationResult!

    "批次投稿分鏡到 ComfyUI（不等待生成完成）；shotIds 省略時為全部未忽略分鏡。"
    submitVideoBatch(projectKey: ID!, shotIds: [ID!], size: String): SubmitVideoBatchResult!

    "強制重抓 render_jobs.json 內所有影片（忽略既有檔案與先前的失敗紀錄）。"
    downloadAllVideos(projectKey: ID!, size: String): DownloadVideosResult!

    "指定某個 ref_id 使用哪個圖片檔，寫入 metadata.json。"
    selectRefImage(projectKey: ID!, refId: ID!, fileName: String!, size: String): SelectAssetResult!

    "修改某個 reference 的 prompt，直接寫回劇本 JSON。"
    updateReference(projectKey: ID!, refId: ID!, prompt: String!): UpdateItemResult!

    "修改某個分鏡的 prompt / duration（可只傳其中一個），直接寫回劇本 JSON。"
    updateShot(projectKey: ID!, shotId: ID!, prompt: String, duration: Int): UpdateItemResult!

    """
    以整份 raw JSON 覆蓋劇本檔（會先驗證 JSON 語法與 references / shots 格式）。
    寫回時統一為 2 空白縮排＋結尾換行。
    """
    updateRawJson(projectKey: ID!, content: String!): UpdateRawJsonResult!

    "更新專案的 YouTube 上傳預設資訊（寫入 metadata.json）。"
    updateYoutubeMeta(projectKey: ID!, title: String, description: String, playlist: String, privacy: String, size: String): YoutubeMetaResult!

    "更新專案的 TikTok 上傳預設資訊（寫入 metadata.json）。"
    updateTiktokMeta(projectKey: ID!, title: String, privacy: String, disableComment: Boolean, disableDuet: Boolean, disableStitch: Boolean, size: String): TiktokMetaResult!

    "指定某個 shot_id 使用哪個影片檔，寫入 metadata.json。"
    selectShotVideo(projectKey: ID!, shotId: ID!, fileName: String!, size: String): SelectAssetResult!

    "設定某個分鏡是否在最終合併時忽略（不刪檔、不動劇本）。"
    setShotVideoIgnored(projectKey: ID!, shotId: ID!, ignored: Boolean!, size: String): ToggleIgnoreResult!

    "標記／取消標記某個分鏡為「有瑕疵」；純註記，不影響合併與生成。"
    setShotFlagged(projectKey: ID!, shotId: ID!, flagged: Boolean!, size: String): ToggleFlagResult!

    "把尚未選用但已有檔案的參考圖／影片補選為最新版本；已選用的不會被改動。"
    autoSelectLatest(projectKey: ID!, size: String): AutoSelectResult!

    """
    依台詞字數重算每個分鏡的 duration（呼叫 set_durations_from_dialog）。
    預設會改寫劇本 JSON；dryRun 只回報不寫檔。
    """
    syncDurations(
      projectKey: ID!
      rate: Float
      minDuration: Float
      dryRun: Boolean = false
    ): SyncDurationsResult!

    "依 shots 順序合併未忽略且已選定的影片，輸出 output/<劇本檔名>/final_<timestamp>.mp4。"
    mergeProjectVideos(projectKey: ID!, size: String): MergeResult!
  }
`;
