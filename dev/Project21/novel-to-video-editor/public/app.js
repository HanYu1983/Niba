const TABS = ['shots', 'refs', 'publish', 'json'];
const DEFAULT_TAB = 'shots';

/**
 * 分鏡生成尺寸選項；必須與後端 src/metadataService.mjs 的 VIDEO_SIZE_PRESETS 一致。
 * value 使用 "<寬>x<高>"，方便直接從 select 讀取。
 */
const VIDEO_SIZE_OPTIONS = [
  { width: 352, height: 608, orientation: '直式' },
  { width: 416, height: 736, orientation: '直式' },
  { width: 480, height: 864, orientation: '直式' },
  { width: 544, height: 960, orientation: '直式' },
  { width: 608, height: 352, orientation: '橫式' },
  { width: 736, height: 416, orientation: '橫式' },
  { width: 864, height: 480, orientation: '橫式' },
  { width: 960, height: 544, orientation: '橫式' },
];
const DEFAULT_VIDEO_SIZE = { width: 352, height: 608 };

/**
 * 分鏡影片生成可勾選的引用類型（對應 references[].type；與後端 REF_TYPE_OPTIONS 一致）。
 * 目前只列 character / env / audio，其他類型之後再加；預設只勾 character 與 audio。
 */
const REF_TYPE_OPTIONS = [
  { value: 'character', label: 'character', hint: '角色參考圖' },
  { value: 'env', label: 'env', hint: '環境參考圖' },
  { value: 'audio', label: 'audio', hint: '參考音訊' },
];
const DEFAULT_REF_TYPES = ['character', 'audio'];

/**
 * 合併轉場的選擇存在 localStorage，換專案／重整都沿用。
 * 可選的效果清單由 GraphQL 的 mergeTransitions 提供（來源是 workspace/lib/transitions.mjs），
 * 前端不自己寫死名稱。
 */
const MERGE_TRANSITION_KEY = 'nve.mergeTransition';
const MERGE_SECONDS_KEY = 'nve.mergeSeconds';
const MERGE_SECONDS_RANGE = { min: 0.05, max: 3 };
const TAB_LABELS = {
  shots: '分鏡',
  refs: '參考圖',
  publish: '合併 / YouTube',
  json: 'Raw JSON',
};

const state = {
  projects: [],
  key: null,
  project: null,
  /** 左側排序：'name'（名稱／未命名用 key）| 'key' | 'created'（新→舊）。 */
  sort: (() => {
    const saved = localStorage.getItem('nve.sort');
    return ['name', 'key', 'created'].includes(saved) ? saved : 'name';
  })(),
  /** 專案資訊編輯草稿：{ name, description }；null 表示使用 metadata 現值。 */
  infoDraft: null,
  /** 'project' | 'completed'：completed 是 app-metadata.json 的管理頁。 */
  view: 'project',
  /** app-metadata.json：{ path, completedProjects: [{ key, exists, refCount, shotCount }] } */
  appMetadata: { path: '', completedProjects: [] },
  merge: null,
  /**
   * 合併轉場選單：null = 還沒查；{ list, error }。
   * 使用者選擇：{ transition, seconds }；seconds = null 表示用該效果的預設長度。
   */
  mergeTransitions: null,
  mergeForm: {
    transition: localStorage.getItem(MERGE_TRANSITION_KEY) || 'none',
    seconds: (() => {
      const raw = localStorage.getItem(MERGE_SECONDS_KEY);
      const value = Number(raw);
      return raw !== null && Number.isFinite(value) && value > 0 ? value : null;
    })(),
  },
  busy: new Set(),
  search: '',
  /** 工具列目前展開的下拉選單：null | 'project' | 'tools' */
  menu: null,
  health: null,
  editing: null,
  /** 批次生成進度：{ kind, total, processed, ok, failed[], currentId, stopRequested, finished } */
  batch: null,
  /** raw JSON 編輯器：null = 關閉；開啟時 { content, byteSize, updatedAt, dirty, error, saving, loading } */
  raw: null,
  /** 單一參考／分鏡的 raw JSON 彈窗：null = 關閉；開啟時 { kind, id, content, byteSize, updatedAt, preview, dirty, error, saving, loading } */
  itemRaw: null,
  /** 合併專案 JSON 頁（view === 'merge'）：選擇來源順序 → 決定重名版本與目標 → 結果。 */
  jsonMerge: {
    step: 'select',
    selected: [],
    preview: null,
    choices: {},
    targetFolder: '',
    fileName: '',
    loading: false,
    submitting: false,
    error: null,
    result: null,
  },
  /** Google / YouTube 登入狀態（由 /auth/google/status 提供）。 */
  google: { authenticated: false, expired: false, expiresAt: null },
  /** 合併成果物：{ videos: [], subtitles: [] } */
  artifacts: { videos: [], subtitles: [] },
  uploadOpen: false,
  uploadBusy: false,
  uploadResult: null,
  uploadForm: null,
  /** 字幕燒錄：{ video, subtitle }、忙碌狀態與結果。 */
  burnForm: null,
  burnBusy: false,
  burnResult: null,
  /** TikTok 登入狀態（由 /api/tiktok/status 提供）。 */
  tiktok: { authenticated: false, expired: false, expiresAt: null, message: '檢查中…' },
  tiktokBusy: false,
  tiktokResult: null,
  tiktokForm: null,
  tiktokPollTimer: null,
  /** creator_info：暱稱、頭像、可用隱私選項、最長影片秒數。 */
  tiktokCreator: null,
  tiktokCreatorError: null,
  /** 參考圖模型清單：null = 還沒查；{ models, defaultModel, error, url }。 */
  refModels: null,
  refModelsLoading: false,
  tab: DEFAULT_TAB,
  youtubePlaylists: [],
  youtubePlaylistsLoading: false,
  youtubePlaylistCreating: false,
  newPlaylistName: '',
};

const projectView = document.getElementById('project-view');
const completedView = document.getElementById('completed-view');
const mergeView = document.getElementById('merge-view');
const projectList = document.getElementById('project-list');
const emptyView = document.getElementById('empty');
const searchInput = document.getElementById('search');
const toastEl = document.getElementById('toast');
const completedCountEl = document.getElementById('completed-count');

let toastTimer = null;
let suppressHash = false;
let routeToken = 0;

function parseRoute() {
  const raw = location.hash.startsWith('#') ? location.hash.slice(1) : '';
  const params = new URLSearchParams(raw);
  const project = params.get('project') || '';
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : DEFAULT_TAB;
  const viewParam = params.get('view');
  const view = viewParam === 'completed' ? 'completed' : viewParam === 'merge' ? 'merge' : 'project';
  // 左側篩選（q）與排序（sort）也放在 hash，方便分享／重新整理時還原；
  // 沒帶 sort 時回空字串，由呼叫端沿用 localStorage 的設定。
  const q = params.get('q') || '';
  const sortParam = params.get('sort');
  const sort = SORT_ORDER.includes(sortParam) ? sortParam : '';
  return { project, tab, view, q, sort };
}

function buildHash({
  project = state.key || '',
  tab = state.tab || DEFAULT_TAB,
  view = state.view || 'project',
  q = state.search || '',
  sort = state.sort || 'name',
} = {}) {
  const params = new URLSearchParams();
  if (view === 'completed' || view === 'merge') {
    params.set('view', view);
  } else {
    if (project) params.set('project', project);
    const safeTab = TABS.includes(tab) ? tab : DEFAULT_TAB;
    if (project || safeTab !== DEFAULT_TAB) params.set('tab', safeTab);
  }
  const keyword = String(q || '').trim();
  if (keyword) params.set('q', keyword);
  const safeSort = SORT_ORDER.includes(sort) ? sort : 'name';
  if (safeSort !== 'name') params.set('sort', safeSort);
  const query = params.toString();
  return query ? `#${query}` : '';
}

function syncHash(next = {}, { replace = false } = {}) {
  const hash = buildHash(next);
  if (hash === location.hash) return false;
  if (replace) {
    const url = `${location.pathname}${location.search}${hash}`;
    history.replaceState(null, '', url);
  } else {
    location.hash = hash;
  }
  return true;
}

function navigate(next = {}, options = {}) {
  const view = next.view !== undefined
    ? next.view
    : (next.project !== undefined ? 'project' : state.view);
  return syncHash({
    project: next.project !== undefined ? next.project : state.key,
    tab: next.tab !== undefined ? next.tab : state.tab,
    view,
  }, options);
}

/* ---------- GraphQL ---------- */

async function gql(query, variables = {}) {
  const response = await fetch('/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.errors?.[0]?.message || `HTTP ${response.status}`);
  }
  if (payload?.errors?.length) {
    throw new Error(payload.errors.map((item) => item.message).join('\n'));
  }
  return payload?.data;
}

const Q_PROJECTS = `
  query Projects {
    projects { key folderName fileName refCount shotCount name displayName createdAt createdMs isFavorite }
  }
`;

const M_SET_FAVORITE = `
  mutation SetFavorite($projectKey: ID!, $favorite: Boolean!) {
    setProjectFavorite(projectKey: $projectKey, favorite: $favorite) {
      success projectKey isFavorite message
    }
  }
`;

const Q_APP_METADATA = `
  query AppMetadata {
    appMetadata {
      path
      completedProjects { key folderName fileName exists refCount shotCount }
    }
  }
`;

const Q_MERGE_PREVIEW = `
  query MergeProjectsPreview($projectKeys: [ID!]!) {
    mergeProjectsPreview(projectKeys: $projectKeys) {
      totalReferences totalShots warnings
      sources { key order name displayName refCount shotCount outputExists }
      conflicts {
        id kind defaultProjectKey
        versions { projectKey order projectName rawJson type prompt duration dialog refIds }
      }
    }
  }
`;

const M_MERGE_PROJECTS = `
  mutation MergeProjects($projectKeys: [ID!]!, $targetFolder: String!, $fileName: String!, $choices: [MergeConflictChoiceInput!]) {
    mergeProjects(projectKeys: $projectKeys, targetFolder: $targetFolder, fileName: $fileName, choices: $choices) {
      success projectKey message refCount shotCount conflictCount copiedFiles copiedBytes missingOutputs warnings
    }
  }
`;

const M_SET_COMPLETED = `
  mutation SetCompleted($projectKey: ID!, $completed: Boolean!) {
    setProjectCompleted(projectKey: $projectKey, completed: $completed) {
      success projectKey isCompleted message
    }
  }
`;

const M_UPDATE_PROJECT_INFO = `
  mutation UpdateProjectInfo($projectKey: ID!, $name: String, $description: String) {
    updateProjectInfo(projectKey: $projectKey, name: $name, description: $description) {
      success projectKey name description message
    }
  }
`;

const M_UPDATE_GENERATION = `
  mutation UpdateGenerationSettings($projectKey: ID!, $width: Int, $height: Int, $turbo: Boolean, $refModel: String, $refTypes: [String!]) {
    updateGenerationSettings(projectKey: $projectKey, width: $width, height: $height, turbo: $turbo, refModel: $refModel, refTypes: $refTypes) {
      success projectKey message
      generation { width height turbo refModel refTypes }
    }
  }
`;

const Q_REF_MODELS = `
  query RefModels {
    refModels { models defaultModel error url }
  }
`;

const M_CREATE_PROJECT = `
  mutation CreateProject($fileName: String!) {
    createProject(fileName: $fileName) {
      success projectKey folderName fileName message
    }
  }
`;

const M_SET_PROJECT_LINK = `
  mutation SetProjectLink($projectKey: ID!, $targetKey: ID!) {
    setProjectLink(projectKey: $projectKey, targetKey: $targetKey) {
      success projectKey message
      links { targetKey targetName targetExists }
    }
  }
`;

const M_REMOVE_PROJECT_LINK = `
  mutation RemoveProjectLink($projectKey: ID!, $targetKey: ID!) {
    removeProjectLink(projectKey: $projectKey, targetKey: $targetKey) {
      success projectKey message
      links { targetKey targetName targetExists }
    }
  }
`;

const M_CLEAR_PROJECT_LINKS = `
  mutation ClearProjectLinks($projectKey: ID!) {
    clearProjectLinks(projectKey: $projectKey) {
      success projectKey message
      links { targetKey targetName targetExists }
    }
  }
`;

const M_SYNC_PROJECT_LINK = `
  mutation SyncProjectLink($projectKey: ID!, $targetKey: ID) {
    syncProjectLink(projectKey: $projectKey, targetKey: $targetKey) {
      success projectKey message syncedCount failedCount
      targets { targetKey ok message refCount shotCount byteSize warnings }
    }
  }
`;

const Q_PROJECT = `
  query Project($key: ID!) {
    project(key: $key) {
      key
      data {
        references { id type prompt }
        shots { id prompt duration dialog ref_ids music_prompt music_duration music_volume preview }
        metadata {
          name
          description
          updatedAt
          selectedRefs { targetId fileName url }
          selectedVideos { targetId fileName url }
          ignoredVideos
          flaggedShots
          generation { width height turbo refModel refTypes }
          links { targetKey targetName targetExists }
          youtube { title description playlist privacy }
          tiktok { title privacy disableComment disableDuet disableStitch }
          music { volume duck fade }
        }
      }
      assets {
        refs { refId files urls selectedFile selectedUrl }
        videos { shotId files urls selectedFile selectedUrl isIgnored isFlagged }
        music { shotId files urls selectedFile selectedUrl }
      }
    }
  }
`;

const M_GENERATE_REF = `
  mutation GenerateRef($projectKey: ID!, $refId: ID!) {
    generateRefImage(projectKey: $projectKey, refId: $refId) {
      success projectKey targetId message generatedFile generatedUrl
    }
  }
`;

const M_SUBMIT_VIDEO_BATCH = `
  mutation SubmitVideoBatch($projectKey: ID!, $shotIds: [ID!]) {
    submitVideoBatch(projectKey: $projectKey, shotIds: $shotIds) {
      success projectKey message submitted failed
      items { shotId promptId seed status error }
    }
  }
`;

const M_DOWNLOAD_ALL_VIDEOS = `
  mutation DownloadAllVideos($projectKey: ID!) {
    downloadAllVideos(projectKey: $projectKey) {
      success projectKey message downloaded pending failed
    }
  }
`;

const M_RESET_VIDEO_JOBS = `
  mutation ResetVideoJobs($projectKey: ID!) {
    resetVideoJobs(projectKey: $projectKey) {
      success projectKey message resetCount reportCleared
    }
  }
`;

const Q_VIDEO_STATUS = `
  query VideoBatchStatus($projectKey: ID!) {
    videoBatchStatus(projectKey: $projectKey) {
      projectKey readyCount pendingCount failedCount jobsUpdatedAt
      shots { shotId status promptId fileName error }
    }
  }
`;

const M_GENERATE_ALL_REFS = `
  mutation GenerateAllRefs($projectKey: ID!) {
    generateAllRefs(projectKey: $projectKey) {
      success projectKey message generatedCount failedCount
      items { id fileName error }
    }
  }
`;

const M_GENERATE_VIDEO = `
  mutation GenerateVideo($projectKey: ID!, $shotId: ID!) {
    generateShotVideo(projectKey: $projectKey, shotId: $shotId) {
      success projectKey targetId message generatedFile generatedUrl
    }
  }
`;

const M_SELECT_REF = `
  mutation SelectRef($projectKey: ID!, $refId: ID!, $fileName: String!) {
    selectRefImage(projectKey: $projectKey, refId: $refId, fileName: $fileName) {
      success projectKey targetId selectedFile selectedUrl
    }
  }
`;

const M_SELECT_VIDEO = `
  mutation SelectVideo($projectKey: ID!, $shotId: ID!, $fileName: String!) {
    selectShotVideo(projectKey: $projectKey, shotId: $shotId, fileName: $fileName) {
      success projectKey targetId selectedFile selectedUrl
    }
  }
`;

const M_TOGGLE_IGNORE = `
  mutation ToggleIgnore($projectKey: ID!, $shotId: ID!, $ignored: Boolean!) {
    setShotVideoIgnored(projectKey: $projectKey, shotId: $shotId, ignored: $ignored) {
      success projectKey shotId isIgnored
    }
  }
`;

const M_TOGGLE_FLAG = `
  mutation ToggleFlag($projectKey: ID!, $shotId: ID!, $flagged: Boolean!) {
    setShotFlagged(projectKey: $projectKey, shotId: $shotId, flagged: $flagged) {
      success projectKey shotId isFlagged
    }
  }
`;

const M_MERGE = `
  mutation Merge($projectKey: ID!, $transition: String, $transitionSeconds: Float) {
    mergeProjectVideos(projectKey: $projectKey, transition: $transition, transitionSeconds: $transitionSeconds) {
      success projectKey message outputUrl mergedShotIds skippedShotIds subtitleFile musicTimeline transition transitionSeconds
    }
  }
`;

const Q_MERGE_TRANSITIONS = `
  query MergeTransitions {
    mergeTransitions { id label defaultDuration overlapSec }
  }
`;

const M_SYNC_DURATIONS = `
  mutation SyncDurations($projectKey: ID!, $shotIds: [ID!]) {
    syncDurations(projectKey: $projectKey, shotIds: $shotIds) {
      success projectKey message changed totalSeconds dryRun
      shots { id duration }
    }
  }
`;

const M_UPDATE_REF = `
  mutation UpdateReference($projectKey: ID!, $refId: ID!, $prompt: String!) {
    updateReference(projectKey: $projectKey, refId: $refId, prompt: $prompt) {
      success projectKey targetId message
    }
  }
`;

const M_UPDATE_SHOT = `
  mutation UpdateShot($projectKey: ID!, $shotId: ID!, $prompt: String, $duration: Int, $musicPrompt: String, $musicDuration: Float, $musicVolume: Float, $preview: Boolean) {
    updateShot(
      projectKey: $projectKey
      shotId: $shotId
      prompt: $prompt
      duration: $duration
      musicPrompt: $musicPrompt
      musicDuration: $musicDuration
      musicVolume: $musicVolume
      preview: $preview
    ) {
      success projectKey targetId message
    }
  }
`;

const M_GENERATE_MUSIC = `
  mutation GenerateShotMusic($projectKey: ID!, $shotId: ID!) {
    generateShotMusic(projectKey: $projectKey, shotId: $shotId) {
      success projectKey shotId message generatedFile generatedUrl
    }
  }
`;

const M_MOVE_SHOT = `
  mutation MoveShot($projectKey: ID!, $shotId: ID!, $direction: String!) {
    moveShot(projectKey: $projectKey, shotId: $shotId, direction: $direction) {
      success projectKey targetId direction message
    }
  }
`;

const M_AUTO_SELECT = `
  mutation AutoSelectLatest($projectKey: ID!) {
    autoSelectLatest(projectKey: $projectKey) {
      success projectKey message selectedRefCount selectedVideoCount
    }
  }
`;

const Q_PROJECT_RAW = `
  query ProjectRaw($key: ID!) {
    projectRawJson(key: $key) {
      key fileName byteSize updatedAt content
    }
  }
`;

const M_UPDATE_RAW = `
  mutation UpdateRawJson($projectKey: ID!, $content: String!) {
    updateRawJson(projectKey: $projectKey, content: $content) {
      success projectKey message byteSize refCount shotCount warnings
    }
  }
`;

const Q_ITEM_RAW = `
  query ItemRaw($projectKey: ID!, $kind: String!, $id: ID!) {
    itemRawJson(projectKey: $projectKey, kind: $kind, id: $id) {
      projectKey kind targetId byteSize updatedAt content
    }
  }
`;

const M_UPDATE_ITEM_RAW = `
  mutation UpdateItemRawJson($projectKey: ID!, $kind: String!, $id: ID!, $content: String!) {
    updateItemRawJson(projectKey: $projectKey, kind: $kind, id: $id, content: $content) {
      success projectKey kind targetId message byteSize refCount shotCount warnings
    }
  }
`;

const M_COPY_REF_TO_PROJECT = `
  mutation CopyReferenceToProject($projectKey: ID!, $refId: ID!, $targetKey: ID!) {
    copyReferenceToProject(projectKey: $projectKey, refId: $refId, targetKey: $targetKey) {
      success projectKey targetKey refId action copiedFiles copiedBytes folderExists message
    }
  }
`;

const M_UPDATE_YOUTUBE_META = `
  mutation UpdateYoutubeMeta($projectKey: ID!, $title: String, $description: String, $playlist: String, $privacy: String) {
    updateYoutubeMeta(projectKey: $projectKey, title: $title, description: $description, playlist: $playlist, privacy: $privacy) {
      success projectKey message
      youtube { title description playlist privacy }
    }
  }
`;

const Q_PROJECT_ARTIFACTS = `
  query ProjectArtifacts($key: ID!) {
    projectArtifacts(projectKey: $key) {
      videos { name url size updatedAt }
      subtitles { name url size updatedAt }
      musicTimelines { name url size updatedAt }
    }
  }
`;

/* ---------- Helpers ---------- */

const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

function formatDate(value) {
  if (!value) return '尚未更新';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-TW', { hour12: false });
}

function showToast(message, type = 'info') {
  toastEl.textContent = message;
  toastEl.className = `toast show ${type === 'error' ? 'error' : type === 'ok' ? 'ok' : ''}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.className = 'toast';
  }, type === 'error' ? 6500 : 3800);
}

function formatSize(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function shortDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-TW', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function syncGoogleUi() {
  const statusEl = document.getElementById('google-status');
  const loginBtn = document.getElementById('google-login');
  const logoutBtn = document.getElementById('google-logout');
  const google = state.google;
  if (!statusEl || !loginBtn || !logoutBtn) return;
  const needRelogin = google.authenticated && google.scopeOk === false;
  statusEl.textContent = needRelogin
    ? 'Google：需重新授權（缺字幕權限）'
    : google.authenticated
      ? `Google：已登入${google.expiresAt ? `（${shortDate(google.expiresAt)} 到期）` : ''}`
      : (google.expired ? 'Google：已過期' : 'Google：未登入');
  statusEl.className = `google-status ${google.authenticated ? (google.scopeOk === false ? 'warn' : 'ok') : (google.expired ? 'warn' : '')}`;
  loginBtn.classList.toggle('hidden', google.authenticated && !needRelogin);
  loginBtn.textContent = google.expired || needRelogin ? '重新登入 Google' : '登入 Google';
  logoutBtn.classList.toggle('hidden', !google.authenticated);
}

async function loadGoogleStatus() {
  try {
    const response = await fetch('/auth/google/status');
    state.google = await response.json();
  } catch (error) {
    state.google = { authenticated: false, expired: false, expiresAt: null };
  }
  syncGoogleUi();
}

let oauthWindow = null;

async function loginGoogle() {
  try {
    const response = await fetch('/auth/google/start');
    const data = await response.json();
    oauthWindow = window.open(data.url, 'nve-google-oauth', 'width=560,height=760');
    if (!oauthWindow) {
      showToast('彈窗被封鎖，請允許本頁彈出視窗後再試一次。', 'error');
      return;
    }
    oauthWindow.focus();
    showToast('已開啟 Google 登入視窗，完成授權後請回到本頁。');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function logoutGoogle() {
  try {
    const response = await fetch('/auth/google/logout', { method: 'POST' });
    const payload = await response.json();
    showToast(payload.message || '已登出 Google', 'ok');
  } catch (error) {
    showToast(error.message, 'error');
  }
  await loadGoogleStatus();
  state.uploadOpen = false;
  state.uploadResult = null;
  if (state.project) renderProject();
}

window.addEventListener('message', async (event) => {
  if (event.data?.type !== 'nve-google-auth') return;
  if (oauthWindow && event.source !== oauthWindow) return;
  await loadGoogleStatus();
  if (event.data.ok) showToast('Google 登入成功', 'ok');
  if (state.project) renderProject();
});

function isBusy(key) {
  return state.busy.has(key);
}

/** 上傳按鈕的權限判斷：除了已登入，還必須具備字幕上傳所需的 scope。 */
function googleUploadReady() {
  return Boolean(state.google.authenticated && state.google.scopeOk !== false);
}

async function loadTikTokStatus() {
  try {
    const response = await fetch('/api/tiktok/status');
    const payload = await response.json().catch(() => ({}));
    state.tiktok = payload.ok === false
      ? { authenticated: false, expired: false, message: payload.error || 'TikTok 狀態查詢失敗' }
      : payload;
  } catch (error) {
    state.tiktok = { authenticated: false, expired: false, message: error.message || 'TikTok 狀態查詢失敗' };
  }
  if (state.tiktok.authenticated) await loadTikTokCreatorInfo();
}

/**
 * 取得創作者資訊：TikTok 規定 Direct Post 必須顯示帳號，且隱私選項
 * 只能使用 creator_info 回傳的 privacy_level_options。
 */
async function loadTikTokCreatorInfo() {
  try {
    const response = await fetch('/api/tiktok/creator-info');
    const payload = await response.json().catch(() => ({}));
    if (payload.ok) {
      state.tiktokCreator = payload;
      state.tiktokCreatorError = null;
    } else {
      state.tiktokCreator = null;
      state.tiktokCreatorError = payload.error || `HTTP ${response.status}`;
    }
  } catch (error) {
    state.tiktokCreator = null;
    state.tiktokCreatorError = error.message || String(error);
  }
}

function tiktokUploadReady(mode) {
  if (!state.tiktok.authenticated) return false;
  // 草稿（收件匣）需要 video.upload；Direct Post 需要 video.publish。
  const scopeFlag = mode === 'draft' ? state.tiktok.uploadScopeOk : state.tiktok.scopeOk;
  return scopeFlag !== false;
}

function isEditing(kind, id) {
  return Boolean(state.editing && state.editing.kind === kind && state.editing.id === id);
}

/** 卡片內的就地編輯表單（ref 只有 prompt；shot 是影片 prompt/duration；shot-music 是音樂提示詞/長度/音量）。 */
function renderEditForm(kind, id, { prompt, duration = null, musicPrompt = '', musicDuration = 0, musicVolume = 1 }) {
  if (kind === 'shot-music') {
    const volumePct = Math.round((Number.isFinite(Number(musicVolume)) ? Number(musicVolume) : 1) * 100);
    return `
      <div class="edit-form" data-edit="${esc(`shot-music:${id}`)}">
        <label class="edit-field">
          <span>音樂提示詞</span>
          <textarea data-field="music_prompt" rows="4" spellcheck="false" placeholder="描述配樂風格、樂器與情緒；留空表示不配樂">${esc(musicPrompt)}</textarea>
        </label>
        <div class="edit-row">
          <label class="edit-field duration-field">
            <span>音樂長度（秒）</span>
            <input type="number" data-field="music_duration" min="0" max="360" step="1" value="${esc(musicDuration ?? 0)}">
          </label>
          <label class="edit-field duration-field">
            <span>音樂音量（%，100 = 跟隨全域）</span>
            <input type="number" data-field="music_volume" min="0" max="200" step="5" value="${esc(volumePct)}">
          </label>
        </div>
        <div class="edit-actions">
          <button type="button" class="btn primary" data-action="save-edit" data-kind="shot-music" data-id="${esc(id)}">儲存</button>
          <button type="button" class="btn ghost" data-action="cancel-edit">取消</button>
        </div>
        <p class="edit-hint">儲存會直接改寫劇本 JSON 的 music_prompt / music_duration / music_volume（100% = 跟隨全域音量、0% = 靜音；實際音量 = 全域 × 分鏡）。</p>
      </div>
    `;
  }
  return `
    <div class="edit-form" data-edit="${esc(`${kind}:${id}`)}">
      <label class="edit-field">
        <span>Prompt</span>
        <textarea data-field="prompt" rows="${kind === 'shot' ? 5 : 6}" spellcheck="false">${esc(prompt)}</textarea>
      </label>
      ${kind === 'shot' ? `
        <label class="edit-field duration-field">
          <span>Duration（秒）</span>
          <input type="number" data-field="duration" min="0" max="60" step="1" value="${esc(duration ?? 0)}">
        </label>` : ''}
      <div class="edit-actions">
        <button type="button" class="btn primary" data-action="save-edit" data-kind="${kind}" data-id="${esc(id)}">儲存</button>
        <button type="button" class="btn ghost" data-action="cancel-edit">取消</button>
      </div>
      <p class="edit-hint">儲存會直接改寫劇本 JSON。</p>
    </div>
  `;
}

const BATCH_LABELS = { ref: '參考', shot: '分鏡' };

/** 批次生成的目標 id；分鏡會跳過已勾選「忽略合併」的項目。 */
function batchTargets(kind) {
  if (!state.project) return [];
  if (kind === 'ref') return state.project.data.references.map((item) => item.id);
  const ignored = new Set(
    state.project.assets.videos.filter((asset) => asset.isIgnored).map((asset) => asset.shotId),
  );
  return state.project.data.shots
    .filter((shot) => !ignored.has(shot.id))
    .map((shot) => shot.id);
}

function batchIsRunning() {
  return Boolean(state.batch && !state.batch.finished);
}

/** 選用狀態標籤：只有手動點過版本才會顯示「已選用」，其餘由工具自動取最新。 */
function assetSelectionBadge(asset, kind) {
  if (asset?.selectedFile) return '<span class="badge ok">已選用</span>';
  if (asset?.files?.length) return '<span class="badge">工具取最新</span>';
  return kind === 'video' ? '<span class="badge warn">尚無影片</span>' : '';
}

/** 批次進度橫幅；完成後保留失敗清單，直到使用者關閉。 */
function renderBatchBanner(batch) {
  if (!batch) return '';
  const label = BATCH_LABELS[batch.kind] || '項目';
  const percent = batch.total ? Math.round((batch.processed / batch.total) * 100) : 100;
  const running = !batch.finished;

  const title = running
    ? (batch.toolMode
      ? `正在透過工具批次生成全部${label}（1 次呼叫）`
      : batch.asyncMode
        ? `背景下載分鏡：${batch.processed} / ${batch.total}`
        : `正在生成${label}：${batch.processed + 1} / ${batch.total}`)
    : batch.failed.length
      ? `批次結束：成功 ${batch.ok} 個，失敗 ${batch.failed.length} 個`
      : batch.asyncMode
        ? `背景下載完成：${batch.ok} 個分鏡已生成`
        : `批次完成：${batch.ok} 個${label}已生成`;

  const detail = running
    ? (batch.toolMode
      ? `一次呼叫 workspace/tools/generate_refs_from_json.mjs 處理 ${batch.total} 個 ref，完成前請勿關閉頁面。`
      : batch.asyncMode
        ? `已投稿至 ComfyUI，背景服務會自動下載；可關閉或重整頁面，回來會自動恢復進度。${batch.message ? ` ${batch.message}` : ''}`
        : `目前：${batch.currentId || '準備中…'}${batch.stopRequested ? '（已請求停止，會在目前這一筆完成後結束）' : ''}`)
    : batch.stopRequested
      ? `已停止，尚有 ${batch.total - batch.processed} 個未處理。`
      : '工具會自動使用最新版本；metadata 只在手動點選版本時寫入。';

  const failures = batch.failed.length
    ? `<ul class="batch-failures">${batch.failed.map((item) => `
        <li title="${esc(item.message)}"><b>${esc(item.id)}</b>：${esc(item.message.split('\n')[0])}</li>
      `).join('')}</ul>`
    : '';

  return `
    <section class="batch-banner ${running ? '' : batch.failed.length ? 'warn' : 'ok'}">
      <div class="batch-main">
        <h3>${esc(title)}</h3>
        <p>${esc(detail)}</p>
        <div class="progress" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-bar" style="width:${percent}%"></div>
        </div>
        ${failures}
      </div>
      <div class="batch-side">
        ${running
          ? (batch.toolMode
            ? '<span class="batch-note">工具批次無法中斷</span>'
            : batch.asyncMode
              ? '<button type="button" class="btn ghost" data-action="stop-batch">停止追蹤</button>'
              : `<button type="button" class="btn ghost" data-action="stop-batch" ${batch.stopRequested ? 'disabled' : ''}>${batch.stopRequested ? '停止中…' : '停止批次'}</button>`)
          : '<button type="button" class="btn ghost" data-action="dismiss-batch">關閉</button>'}
      </div>
    </section>
  `;
}

/** Raw JSON 編輯面板。文字內容由 state.raw 提供，input 時不整頁重繪以免游標跳動。 */
function renderRawPanel() {
  const raw = state.raw;
  if (!raw) return '';

  const statusClass = raw.error ? 'bad' : raw.dirty ? 'warn' : 'ok';
  const statusText = raw.error
    ? raw.error
    : raw.dirty
      ? (raw.preview ? `尚未儲存 · ${raw.preview}` : '尚未儲存 · 檢查中…')
      : (raw.preview || '與檔案一致');

  return `
    <section class="raw-panel">
      <div class="raw-head">
        <h3>Raw JSON</h3>
        <span class="raw-file">${esc(state.project?.key || '')}</span>
        <span class="raw-status ${statusClass}">${esc(statusText)}</span>
        <span class="raw-meta">${raw.loading ? '讀取中…' : `${raw.byteSize} bytes${raw.updatedAt ? ` · ${esc(formatDate(raw.updatedAt))}` : ''}`}</span>
        <div class="raw-actions">
          <button type="button" class="btn ghost" data-action="raw-download" ${raw.loading ? 'disabled' : ''}>下載 JSON</button>
          <button type="button" class="btn ghost" data-action="raw-reload" ${raw.loading || raw.saving ? 'disabled' : ''}>從檔案重新載入</button>
          <button type="button" class="btn primary" data-action="raw-save" ${raw.loading || raw.saving || !raw.dirty || raw.error ? 'disabled' : ''}>
            ${raw.saving ? '儲存中…' : '儲存並覆蓋'}
          </button>
          <button type="button" class="btn ghost" data-action="raw-close">關閉</button>
        </div>
      </div>
      <textarea class="raw-editor" data-role="raw-editor" spellcheck="false" wrap="off"
        aria-label="劇本 raw JSON">${esc(raw.content)}</textarea>
      <p class="raw-hint">儲存會直接覆蓋後台劇本 JSON（寫回時統一為 2 空白縮排）。必須是合法 JSON，且保留 references / shots 陣列；下載的是目前編輯區的內容。</p>
    </section>
  `;
}

const ITEM_KIND_LABELS = { ref: '參考', shot: '分鏡' };

function describeItemRaw(kind, parsed) {
  const keys = Object.keys(parsed);
  const extra = kind === 'shot' && Array.isArray(parsed.ref_ids)
    ? ` · ref_ids ${parsed.ref_ids.length} 個`
    : '';
  return `JSON 有效 · ${keys.length} 個欄位${extra}`;
}

/** 單一參考／分鏡的 RAW JSON 彈窗；文字內容由 state.itemRaw 提供，input 時不重繪。 */
function renderItemRawModal() {
  const item = state.itemRaw;
  if (!item) return '';
  const label = ITEM_KIND_LABELS[item.kind] || '項目';
  const statusClass = item.error ? 'bad' : item.dirty ? 'warn' : 'ok';
  const statusText = item.loading
    ? '讀取中…'
    : item.error
      ? item.error
      : item.dirty
        ? (item.preview ? `尚未儲存 · ${item.preview}` : '尚未儲存 · 檢查中…')
        : (item.preview || '與檔案一致');

  return `
    <div class="item-raw-backdrop" data-action="item-raw-backdrop">
      <section class="item-raw-modal" role="dialog" aria-modal="true" aria-label="${esc(label)} ${esc(item.id)} 的 RAW JSON">
        <div class="raw-head">
          <h3>RAW JSON · ${esc(label)} ${esc(item.id)}</h3>
          <span class="raw-file">${esc(state.project?.key || '')}</span>
          <span class="raw-status ${statusClass}">${esc(statusText)}</span>
          <span class="raw-meta">${item.loading ? '讀取中…' : `${item.byteSize} bytes${item.updatedAt ? ` · ${esc(formatDate(item.updatedAt))}` : ''}`}</span>
          <div class="raw-actions">
            <button type="button" class="btn ghost" data-action="item-raw-reload" ${item.loading || item.saving ? 'disabled' : ''}>從檔案重新載入</button>
            <button type="button" class="btn primary" data-action="item-raw-save" ${item.loading || item.saving || !item.dirty || item.error ? 'disabled' : ''}>
              ${item.saving ? '儲存中…' : '儲存'}
            </button>
            <button type="button" class="btn ghost" data-action="item-raw-close">關閉</button>
          </div>
        </div>
        <textarea class="raw-editor" data-role="item-raw-editor" spellcheck="false" wrap="off"
          aria-label="${esc(label)} ${esc(item.id)} RAW JSON" ${item.loading || item.saving ? 'disabled' : ''}>${esc(item.content)}</textarea>
        <p class="raw-hint">只覆蓋這一個${esc(label)}物件，其他內容不動；id 必須維持 <code>${esc(item.id)}</code>，寫回統一為 2 空白縮排。儲存前會驗證整份劇本格式。</p>
      </section>
    </div>
  `;
}

const SORT_LABELS = { name: '名稱', key: 'Key', created: '建立時間' };
const SORT_ORDER = ['name', 'key', 'created'];

/** key -> 檔名（去掉 .json），作為未命名專案的上傳標題。 */
function fileBaseName(key) {
  return ((key || '').split('/').pop() || '').replace(/\.json$/i, '');
}

/** 專案顯示名稱：有名稱用名稱，否則回退 key（列表大標規則）。 */
function projectDisplayName(project = state.project) {
  const name = (project?.data?.metadata?.name || '').trim();
  return name || project?.key || '';
}

/** 上傳用標題：有名稱用名稱，否則用檔名（不含 .json）。 */
function projectUploadTitle(project = state.project) {
  const name = (project?.data?.metadata?.name || '').trim();
  return name || fileBaseName(project?.key);
}

function projectDescription(project = state.project) {
  return project?.data?.metadata?.description || '';
}

/** 專案資訊表單值：有未儲存草稿時優先顯示草稿。 */
function projectInfoValues() {
  const meta = state.project?.data?.metadata || {};
  return {
    name: state.infoDraft?.name ?? (meta.name || ''),
    description: state.infoDraft?.description ?? (meta.description || ''),
  };
}

/** 左側排序：最愛優先，其餘依目前模式排序。 */
function sortProjectList(items) {
  const mode = state.sort;
  return [...items].sort((a, b) => {
    if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
    if (mode === 'created') {
      const diff = (Number(b.createdMs) || 0) - (Number(a.createdMs) || 0);
      if (diff) return diff;
    } else if (mode === 'name') {
      const an = String(a.name || a.key || '').trim();
      const bn = String(b.name || b.key || '').trim();
      const cmp = an.localeCompare(bn, 'zh-Hant');
      if (cmp) return cmp;
    }
    return String(a.key).localeCompare(String(b.key), 'zh-Hant');
  });
}

/** 左側專案列表與合併頁共用的篩選＋排序：套用搜尋字串（名稱／key）與目前排序模式。 */
function visibleProjects() {
  const query = state.search.trim().toLowerCase();
  return sortProjectList(
    (state.projects || []).filter((project) => {
      if (!query) return true;
      return String(project.key || '').toLowerCase().includes(query)
        || String(project.name || '').toLowerCase().includes(query);
    }),
  );
}

function updateSortButton() {
  const button = document.getElementById('sort-toggle');
  if (!button) return;
  const label = SORT_LABELS[state.sort] || SORT_LABELS.name;
  button.textContent = label;
  button.title = `目前排序：${label}（點擊切換 名稱 → Key → 建立時間）`;
  button.setAttribute('aria-label', `目前排序：${label}，點擊切換`);
}

function youtubeFormForProject(project) {
  const yt = project?.data?.metadata?.youtube || {};
  const privacy = ['private', 'unlisted', 'public'].includes(yt.privacy) ? yt.privacy : 'public';
  return {
    // 標題已改由專案名稱決定；保留 title 只為相容舊狀態與預覽。
    title: projectUploadTitle(project),
    description: projectDescription(project) || (typeof yt.description === 'string' ? yt.description : ''),
    playlist: typeof yt.playlist === 'string' ? yt.playlist.trim() : '',
    privacy,
  };
}

function tiktokFormForProject(project) {
  const tt = project?.data?.metadata?.tiktok || {};
  const privacy = ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'].includes(tt.privacy)
    ? tt.privacy
    : 'SELF_ONLY';
  return {
    // 標題已改由專案名稱決定。
    title: projectUploadTitle(project),
    privacy,
    disableComment: Boolean(tt.disableComment),
    disableDuet: Boolean(tt.disableDuet),
    disableStitch: Boolean(tt.disableStitch),
    // direct = Direct Post；draft = 上傳到收件匣。預設草稿模式（未審核 App 也能用）。
    mode: 'draft',
  };
}

// 與 YouTube 面板一致：預設選最後生成的字幕。
// 若選定影片有自己的同名字幕，優先選它（避免燒到別支影片的字幕）。
// 已含 .subtitled 的成品本身就是燒好字幕的版本，不再重複燒錄。
function defaultTikTokSubtitle(videoName) {
  if (isPreBurnedVideo(videoName)) return 'none';
  const subtitles = state.artifacts?.subtitles || [];
  if (!subtitles.length) return 'none';
  const base = String(videoName || '').replace(/\.[^.]+$/, '');
  const match = subtitles.find((item) => item.name.replace(/\.[^.]+$/, '') === base);
  return (match || subtitles[0]).name;
}

function syncTikTokFormFromDom() {
  const panel = document.querySelector('.tiktok-panel');
  if (!panel) return;
  const current = state.tiktokForm || tiktokFormForProject(state.project);
  const video = panel.querySelector('[name="tt-video"]:checked')?.value || current.video || '';
  const videoChanged = Boolean(current.video) && current.video !== video;
  let subtitle = panel.querySelector('[data-role="tt-subtitle"]')?.value ?? current.subtitle ?? 'none';
  if (videoChanged && current.subtitle !== 'none') {
    subtitle = defaultTikTokSubtitle(video);
  }
  state.tiktokForm = {
    ...current,
    video,
    subtitle,
    title: projectUploadTitle(),
    privacy: panel.querySelector('[data-role="tt-privacy"]')?.value || current.privacy || 'SELF_ONLY',
    disableComment: Boolean(panel.querySelector('[data-role="tt-disable-comment"]')?.checked),
    disableDuet: Boolean(panel.querySelector('[data-role="tt-disable-duet"]')?.checked),
    disableStitch: Boolean(panel.querySelector('[data-role="tt-disable-stitch"]')?.checked),
    mode: panel.querySelector('[data-role="tt-mode"]')?.value || current.mode || 'draft',
  };
}

function syncUploadFormFromDom() {
  // 頁面同時有字幕燒錄面板（也是 .upload-panel），必須限定 YouTube 面板。
  const panel = document.querySelector('.youtube-panel');
  if (!panel) return;
  const current = state.uploadForm || youtubeFormForProject(state.project);
  state.uploadForm = {
    ...current,
    video: panel.querySelector('[name="yt-video"]:checked')?.value || current.video || '',
    subtitle: panel.querySelector('[name="yt-subtitle"]:checked')?.value || '',
    title: projectUploadTitle(),
    description: projectDescription(),
    playlist: panel.querySelector('[data-role="yt-playlist"]')?.value ?? current.playlist ?? '',
    privacy: panel.querySelector('[data-role="yt-privacy"]')?.value || current.privacy || 'public',
  };
  const newPlaylistInput = panel.querySelector('[data-role="yt-new-playlist"]');
  if (newPlaylistInput) state.newPlaylistName = newPlaylistInput.value;
}

async function fetchYoutubePlaylists({ silent = false } = {}) {
  if (!googleUploadReady()) return [];
  syncUploadFormFromDom();
  state.youtubePlaylistsLoading = true;
  renderProject();
  try {
    const response = await fetch('/api/youtube/playlists');
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    state.youtubePlaylists = Array.isArray(payload.playlists) ? payload.playlists : [];
    if (!silent) showToast('已更新播放清單列表', 'ok');
    return state.youtubePlaylists;
  } catch (error) {
    if (!silent) showToast(error.message, 'error');
    return [];
  } finally {
    state.youtubePlaylistsLoading = false;
    renderProject();
  }
}

async function createYoutubePlaylist() {
  if (state.youtubePlaylistCreating) return;
  syncUploadFormFromDom();
  const title = (state.newPlaylistName || '').trim();
  if (!title) {
    showToast('請輸入新播放清單名稱', 'error');
    renderProject();
    document.querySelector('[data-role="yt-new-playlist"]')?.focus();
    return;
  }
  state.youtubePlaylistCreating = true;
  renderProject();
  try {
    const response = await fetch('/api/youtube/playlists', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    const created = payload.playlist;
    if (created?.id) {
      const exists = state.youtubePlaylists.some((item) => item.id === created.id);
      state.youtubePlaylists = exists ? state.youtubePlaylists : [...state.youtubePlaylists, created];
      state.youtubePlaylists.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hant'));
      state.uploadForm = { ...(state.uploadForm || youtubeFormForProject(state.project)), playlist: created.title || title };
      state.newPlaylistName = '';
      showToast(`已建立播放清單：${created.title || title}`, 'ok');
    }
    await fetchYoutubePlaylists({ silent: true });
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.youtubePlaylistCreating = false;
    renderProject();
  }
}

const SUBTITLED_SUFFIX_RE = /\.subtitled(?:\.[^.]+)+$/i;
const MUSIC_SUFFIX_RE = /\.music\.[^.]+$/i;

/** 是否為已燒好字幕的成品（檔名含 .subtitled；也包含 .subtitled.music）。 */
function isPreBurnedVideo(videoName) {
  return SUBTITLED_SUFFIX_RE.test(String(videoName || ''));
}

/** 是否已含燒錄音樂（檔名含 .music；也包含 .subtitled.music）。 */
function hasBurnedMusic(videoName) {
  return MUSIC_SUFFIX_RE.test(String(videoName || ''));
}

/** 燒錄副檔名標記的四種狀態文字。 */
function burnTagLabel(videoName) {
  const subtitle = isPreBurnedVideo(videoName);
  const music = hasBurnedMusic(videoName);
  if (subtitle && music) return '字幕＋音樂';
  if (subtitle) return '已燒字幕';
  if (music) return '已燒音樂';
  return '原始';
}

/**
 * 可燒錄的影片：已同時含字幕與音樂的成品排除（沒有東西可再燒）。
 * 只燒了其中一種的影片仍可選，補燒另一種後會變成 .subtitled.music。
 */
function burnableVideos() {
  return (state.artifacts?.videos || []).filter((item) => !(isPreBurnedVideo(item.name) && hasBurnedMusic(item.name)));
}

/**
 * 組出燒錄輸出檔名：保留已有的另一種標記，固定 .subtitled 在前、.music 在後。
 *   final_xxx.mp4 + subtitles        -> final_xxx.subtitled.mp4
 *   final_xxx.mp4 + music            -> final_xxx.music.mp4
 *   final_xxx.music.mp4 + subtitles  -> final_xxx.subtitled.music.mp4
 *   final_xxx.subtitled.mp4 + music  -> final_xxx.subtitled.music.mp4
 */
function burnOutputName(videoName, { subtitles = false, music = false } = {}) {
  if (!videoName) return '';
  const ext = /\.[^.]+$/.exec(videoName)?.[0] || '.mp4';
  let base = videoName.slice(0, -ext.length);
  let hasSub = false;
  let hasMusic = false;
  let changed = true;
  while (changed) {
    changed = false;
    if (/\.subtitled$/i.test(base)) { hasSub = true; base = base.replace(/\.subtitled$/i, ''); changed = true; }
    else if (/\.music$/i.test(base)) { hasMusic = true; base = base.replace(/\.music$/i, ''); changed = true; }
  }
  const wantSub = subtitles || hasSub;
  const wantMusic = music || hasMusic;
  return `${base}${wantSub ? '.subtitled' : ''}${wantMusic ? '.music' : ''}${ext}`;
}

/** 音樂燒錄的全域混音預設：讀專案 metadata.music，缺值時退回工具預設。 */
function musicMixDefaults() {
  const mix = state.project?.data?.metadata?.music || {};
  const volume = Number(mix.volume);
  const fade = Number(mix.fade);
  return {
    volume: Number.isFinite(volume) && volume >= 0 && volume <= 2 ? volume : 0.35,
    duck: typeof mix.duck === 'boolean' ? mix.duck : true,
    fade: Number.isFinite(fade) && fade >= 0 && fade <= 30 ? fade : 1.2,
  };
}

function burnFormDefaults() {
  return {
    video: burnableVideos()[0]?.name || '',
    subtitle: (state.artifacts?.subtitles || [])[0]?.name || '',
    timeline: (state.artifacts?.musicTimelines || [])[0]?.name || '',
    ...musicMixDefaults(),
  };
}

function syncBurnFormFromDom() {
  const panel = document.querySelector('.burn-panel');
  if (!panel) return;
  const current = state.burnForm || burnFormDefaults();
  const volumeRaw = panel.querySelector('[data-role="burn-volume"]')?.value;
  const volumePct = Number(volumeRaw);
  const fadeRaw = panel.querySelector('[data-role="burn-fade"]')?.value;
  const fadeNum = Number(fadeRaw);
  state.burnForm = {
    ...current,
    video: panel.querySelector('[data-role="burn-video"]')?.value || current.video || '',
    subtitle: panel.querySelector('[data-role="burn-subtitle"]')?.value || current.subtitle || '',
    timeline: panel.querySelector('[data-role="burn-timeline"]')?.value || current.timeline || '',
    volume: volumeRaw !== undefined && volumeRaw !== '' && Number.isFinite(volumePct)
      ? Math.min(2, Math.max(0, volumePct / 100))
      : current.volume,
    fade: fadeRaw !== undefined && fadeRaw !== '' && Number.isFinite(fadeNum)
      ? Math.min(30, Math.max(0, fadeNum))
      : current.fade,
    duck: panel.querySelector('[data-role="burn-duck"]')
      ? Boolean(panel.querySelector('[data-role="burn-duck"]').checked)
      : current.duck,
  };
}

function renderBurnPanel() {
  const videos = burnableVideos();
  const subtitles = state.artifacts?.subtitles || [];
  const timelines = state.artifacts?.musicTimelines || [];
  const form = state.burnForm || burnFormDefaults();
  const selectedVideo = videos.some((item) => item.name === form.video)
    ? form.video
    : (videos[0]?.name || '');
  const selectedSubtitle = subtitles.some((item) => item.name === form.subtitle)
    ? form.subtitle
    : (subtitles[0]?.name || '');
  const selectedTimeline = timelines.some((item) => item.name === form.timeline)
    ? form.timeline
    : (timelines[0]?.name || '');
  const videoHasSubtitle = isPreBurnedVideo(selectedVideo);
  const videoHasMusic = hasBurnedMusic(selectedVideo);
  const subtitleOutput = selectedVideo && !videoHasSubtitle ? burnOutputName(selectedVideo, { subtitles: true }) : '';
  const musicOutput = selectedVideo && !videoHasMusic ? burnOutputName(selectedVideo, { music: true }) : '';
  const busy = Boolean(state.burnBusy);
  const canBurnSub = Boolean(selectedVideo && !videoHasSubtitle && selectedSubtitle) && !busy;
  const canBurnMusic = Boolean(selectedVideo && !videoHasMusic && selectedTimeline) && !busy;
  const mixDefaults = musicMixDefaults();
  const mixVolume = Number.isFinite(Number(form.volume)) ? Number(form.volume) : mixDefaults.volume;
  const mixFade = Number.isFinite(Number(form.fade)) ? Number(form.fade) : mixDefaults.fade;
  const mixDuck = typeof form.duck === 'boolean' ? form.duck : mixDefaults.duck;
  const volumePct = Math.round(mixVolume * 100);
  const volumeDb = mixVolume > 0 ? `${(20 * Math.log10(mixVolume)).toFixed(1)} dB` : '靜音';

  const videoOptions = videos.length
    ? videos.map((item) => `<option value="${esc(item.name)}" ${item.name === selectedVideo ? 'selected' : ''}>${esc(item.name)}（${esc(burnTagLabel(item.name))}）${item.updatedAt ? ` · ${esc(shortDate(item.updatedAt))}` : ''}</option>`).join('')
    : '<option value="">（尚無可燒錄的影片）</option>';
  const subtitleOptions = subtitles.length
    ? subtitles.map((item) => `<option value="${esc(item.name)}" ${item.name === selectedSubtitle ? 'selected' : ''}>${esc(item.name)}</option>`).join('')
    : '<option value="">（尚無字幕檔）</option>';
  const timelineOptions = timelines.length
    ? timelines.map((item) => `<option value="${esc(item.name)}" ${item.name === selectedTimeline ? 'selected' : ''}>${esc(item.name)}${item.updatedAt ? `（${esc(shortDate(item.updatedAt))}）` : ''}</option>`).join('')
    : '<option value="">（尚無音樂時間段檔，請先合併影片）</option>';

  const result = state.burnResult
    ? (state.burnResult.ok
      ? `<div class="upload-result ok">已燒錄：<a href="${esc(state.burnResult.url)}" target="_blank" rel="noopener">${esc(state.burnResult.fileName)}</a>${state.burnResult.size ? ` · ${esc(formatSize(state.burnResult.size))}` : ''}${state.burnResult.tracks ? ` · ${esc(String(state.burnResult.tracks))} 段音樂` : ''}</div>`
      : `<div class="upload-result bad">${esc(state.burnResult.error)}</div>`)
    : '';

  const hints = [];
  if (subtitleOutput) hints.push(`字幕 → <code>${esc(subtitleOutput)}</code>`);
  if (musicOutput) hints.push(`音樂 → <code>${esc(musicOutput)}</code>`);
  const hintHtml = selectedVideo
    ? `${hints.length ? `${hints.join('；')}。` : '此影片已同時含字幕與音樂。'}原檔不會被覆蓋。副檔名標記：<code>.subtitled</code>（字幕）、<code>.music</code>（音樂）、<code>.subtitled.music</code>（兩者）。`
    : '尚無可燒錄的影片；已同時含字幕與音樂的成品會從這份清單排除。';

  return `
    <div class="upload-panel burn-panel">
      <div class="burn-fields">
        <label class="edit-field"><span>影片（原始或已燒錄其中一種）</span>
          <select data-role="burn-video" ${videos.length ? '' : 'disabled'}>${videoOptions}</select>
        </label>
        <label class="edit-field"><span>字幕檔${videoHasSubtitle ? '（影片已含字幕）' : ''}</span>
          <select data-role="burn-subtitle" ${subtitles.length && !videoHasSubtitle ? '' : 'disabled'}>${subtitleOptions}</select>
        </label>
        <label class="edit-field"><span>音樂時間段${videoHasMusic ? '（影片已含音樂）' : ''}</span>
          <select data-role="burn-timeline" ${timelines.length && !videoHasMusic ? '' : 'disabled'}>${timelineOptions}</select>
        </label>
      </div>
      <div class="burn-mix-fields">
        <label class="edit-field"><span>音樂音量（%・約 ${esc(volumeDb)}）</span>
          <input type="number" data-role="burn-volume" min="0" max="200" step="5" value="${esc(volumePct)}" ${busy ? 'disabled' : ''}>
        </label>
        <label class="edit-field"><span>淡入／淡出（秒）</span>
          <input type="number" data-role="burn-fade" min="0" max="30" step="0.1" value="${esc(mixFade)}" ${busy ? 'disabled' : ''}>
        </label>
        <label class="switch burn-duck-switch" title="人聲出現時以 sidechain 壓低音樂；關閉則音樂維持固定音量">
          <input type="checkbox" data-role="burn-duck" ${mixDuck ? 'checked' : ''} ${busy ? 'disabled' : ''}>
          人聲出現時壓低音樂（duck）
        </label>
      </div>
      <div class="upload-actions">
        <button type="button" class="btn primary" data-action="burn-subtitles" ${canBurnSub ? '' : 'disabled'}>
          ${state.burnBusy === 'subtitles' ? '燒錄字幕中…（可能需要幾分鐘）' : '燒錄字幕'}
        </button>
        <button type="button" class="btn primary" data-action="burn-music" ${canBurnMusic ? '' : 'disabled'}>
          ${state.burnBusy === 'music' ? '燒錄音樂中…' : '燒錄音樂'}
        </button>
        <span class="hint">${hintHtml} 音樂實際音量 = 全域音量 × 分鏡 <code>music_volume</code>；混音設定會記在專案 metadata。</span>
      </div>
      ${result}
    </div>
  `;
}

function renderUploadPanel() {
  const artifacts = state.artifacts || { videos: [], subtitles: [], musicTimelines: [] };
  if (!googleUploadReady()) {
    return `<div class="empty-note">${state.google.authenticated
      ? 'Google 已登入但缺少 YouTube 字幕權限（youtube.force-ssl），請按左下角「重新登入 Google」後再試。'
      : '請先於左下角登入 Google，才能上傳至 YouTube。'}</div>`;
  }

  const form = state.uploadForm || youtubeFormForProject(state.project);
  const selectedVideo = artifacts.videos.some((item) => item.name === form.video)
    ? form.video
    : artifacts.videos[0]?.name;
  const videoHasSubtitle = isPreBurnedVideo(selectedVideo);

  // 字幕與影片一致：未指定（或指定檔已不存在）時預設選最後生成的字幕；
  // 明確選了「不上傳字幕」（空字串）才維持不選。
  const newestSubtitle = artifacts.subtitles[0]?.name || '';
  const selectedSubtitle = form.subtitle === undefined || form.subtitle === null
    ? newestSubtitle
    : form.subtitle === ''
      ? ''
      : artifacts.subtitles.some((item) => item.name === form.subtitle)
        ? form.subtitle
        : newestSubtitle;
  const uploadTitle = projectUploadTitle();
  const uploadDescription = projectDescription();

  const playlists = Array.isArray(state.youtubePlaylists) ? state.youtubePlaylists : [];
  const selectedPlaylist = form.playlist || '';
  const playlistOptions = [
    '<option value="">（不加入播放清單）</option>',
    ...playlists.map((item) => `<option value="${esc(item.title)}" ${item.title === selectedPlaylist ? 'selected' : ''}>${esc(item.title)}</option>`),
  ];
  if (selectedPlaylist && !playlists.some((item) => item.title === selectedPlaylist)) {
    playlistOptions.push(`<option value="${esc(selectedPlaylist)}" selected>${esc(selectedPlaylist)}（目前 metadata）</option>`);
  }

  const videoRows = artifacts.videos.length
    ? artifacts.videos.map((item) => `
      <label class="artifact-row">
        <input type="radio" name="yt-video" value="${esc(item.name)}" ${item.name === selectedVideo ? 'checked' : ''}>
        <span class="artifact-name">${esc(item.name)}</span>
        <span class="artifact-meta">${esc(formatSize(item.size))}${item.updatedAt ? ` · ${esc(shortDate(item.updatedAt))}` : ''}</span>
        <a href="${esc(item.url)}" target="_blank" rel="noopener">預覽</a>
      </label>`).join('')
    : '<div class="empty-note">尚無合併影片，請先按「合併最終影片」。</div>';

  const subtitleRows = videoHasSubtitle
    ? '<div class="empty-note">已選 .subtitled 影片：字幕已燒在畫面中，上傳時不會再附字幕檔。</div>'
    : `
    <label class="artifact-row">
      <input type="radio" name="yt-subtitle" value="" ${selectedSubtitle === '' ? 'checked' : ''}>
      <span class="artifact-name">不上傳字幕</span>
    </label>
    ${artifacts.subtitles.map((item) => `
      <label class="artifact-row">
        <input type="radio" name="yt-subtitle" value="${esc(item.name)}" ${item.name === selectedSubtitle ? 'checked' : ''}>
        <span class="artifact-name">${esc(item.name)}</span>
        <span class="artifact-meta">${esc(formatSize(item.size))}</span>
        <a href="${esc(item.url)}" target="_blank" rel="noopener">預覽</a>
      </label>`).join('')}`;

  const result = state.uploadResult
    ? `<div class="upload-result ok">已上傳：<a href="${esc(state.uploadResult.url)}" target="_blank" rel="noopener">${esc(state.uploadResult.videoId)}</a>${state.uploadResult.captionId ? ` · 字幕 ${esc(state.uploadResult.captionId)}${state.uploadResult.captionStatus ? `（${esc(state.uploadResult.captionStatus)}）` : ''}` : ''}${state.uploadResult.playlist?.title ? ` · 播放清單 ${esc(state.uploadResult.playlist.title)}${state.uploadResult.playlist.created ? '（已新建）' : ''}` : ''}${state.uploadResult.playlistError ? ` · 播放清單警告：${esc(state.uploadResult.playlistError)}` : ''}</div>`
    : '';

  return `
    <div class="upload-panel youtube-panel">
      <div class="upload-grid">
        <div class="upload-col"><h4>影片</h4>${videoRows}</div>
        <div class="upload-col"><h4>字幕（選配）</h4>${subtitleRows}</div>
      </div>
      <div class="upload-fixed-info">
        <div class="info-row"><span class="info-label">標題</span><span class="info-value">${esc(uploadTitle || '（未命名，使用檔名）')}</span></div>
        <div class="info-row"><span class="info-label">簡介</span><p class="info-description">${uploadDescription ? esc(uploadDescription) : '（未設定，可在上方「專案資訊」填寫）'}</p></div>
        <span class="hint">標題與簡介取自上方「專案資訊」，上傳時自動帶入。</span>
      </div>
      <div class="upload-fields">
        <label class="edit-field"><span>播放清單（可不選）</span>
          <div class="playlist-row">
            <select data-role="yt-playlist">
              ${playlistOptions.join('')}
            </select>
            <button type="button" class="btn ghost mini" data-action="refresh-yt-playlists" ${state.youtubePlaylistsLoading ? 'disabled' : ''}>${state.youtubePlaylistsLoading ? '更新中…' : '重新整理'}</button>
          </div>
        </label>
        <label class="edit-field"><span>新增播放清單</span>
          <div class="playlist-row">
            <input type="text" data-role="yt-new-playlist" value="${esc(state.newPlaylistName || '')}" placeholder="輸入新播放清單名稱">
            <button type="button" class="btn ghost mini" data-action="create-yt-playlist" ${state.youtubePlaylistCreating ? 'disabled' : ''}>${state.youtubePlaylistCreating ? '建立中…' : '建立'}</button>
          </div>
        </label>
        <label class="edit-field"><span>公開狀態</span>
          <select data-role="yt-privacy">
            <option value="private" ${form.privacy === 'private' ? 'selected' : ''}>私人（private）</option>
            <option value="unlisted" ${form.privacy === 'unlisted' ? 'selected' : ''}>不公開（unlisted）</option>
            <option value="public" ${form.privacy === 'public' ? 'selected' : ''}>公開（public）</option>
          </select>
        </label>
      </div>
      <div class="upload-actions">
        <button type="button" class="btn primary" data-action="upload-youtube" ${state.uploadBusy || !artifacts.videos.length ? 'disabled' : ''}>
          ${state.uploadBusy ? '上傳中…' : '上傳到 YouTube'}
        </button>
        <span class="hint">影片與字幕預設選最後生成的檔案；公開狀態預設「公開」，可改選私人／不公開；播放清單預設不選。播放清單與公開狀態會存入專案 metadata；標題／簡介使用上方「專案資訊」。</span>
      </div>
      ${result}
    </div>
  `;
}

function renderTikTokPanel() {
  const artifacts = state.artifacts || { videos: [], subtitles: [], musicTimelines: [] };
  const form = state.tiktokForm || tiktokFormForProject(state.project);
  const ready = tiktokUploadReady(form.mode);
  const selectedVideo = artifacts.videos.some((item) => item.name === form.video)
    ? form.video
    : artifacts.videos[0]?.name;

  const subtitleOptions = artifacts.subtitles || [];
  // 選到 .subtitled 成品時代表字幕已燒在畫面裡，自動跳過再燒一次。
  const isPreBurned = isPreBurnedVideo(selectedVideo);
  const autoSubtitle = defaultTikTokSubtitle(selectedVideo);
  let selectedSubtitle = form.subtitle;
  if (isPreBurned) {
    selectedSubtitle = 'none';
  } else if (selectedSubtitle === undefined || selectedSubtitle === null) {
    selectedSubtitle = autoSubtitle;
  } else if (selectedSubtitle !== 'none' && !subtitleOptions.some((item) => item.name === selectedSubtitle)) {
    selectedSubtitle = autoSubtitle;
  }
  const willBurn = Boolean(selectedSubtitle && selectedSubtitle !== 'none');
  const isDraft = form.mode === 'draft';
  const disabled = isDraft ? 'disabled' : '';

  const privacyLabels = {
    PUBLIC_TO_EVERYONE: '公開',
    MUTUAL_FOLLOW_FRIENDS: '互關朋友',
    FOLLOWER_OF_CREATOR: '粉絲',
    SELF_ONLY: '私人（僅自己）',
  };
  // TikTok 規定隱私選項只能使用 creator_info 回傳的 privacy_level_options。
  const privacyOptions = state.tiktokCreator?.privacyLevelOptions?.length
    ? state.tiktokCreator.privacyLevelOptions
    : Object.keys(privacyLabels);
  const privacyValue = privacyOptions.includes(form.privacy) ? form.privacy : privacyOptions[0];
  const creator = state.tiktokCreator;
  const creatorNote = creator
    ? `<div class="tt-creator">
        ${creator.avatarUrl ? `<img src="${esc(creator.avatarUrl)}" alt="" width="24" height="24">` : ''}
        <span>${esc(creator.nickname || creator.username || 'TikTok 帳號')}</span>
        ${creator.username ? `<span class="hint">@${esc(creator.username)}</span>` : ''}
        ${creator.maxVideoPostDurationSec ? `<span class="hint">最長 ${esc(String(creator.maxVideoPostDurationSec))} 秒</span>` : ''}
      </div>`
    : '';

  const authNote = ready
    ? ''
    : `<div class="upload-result bad">${esc(state.tiktok.message || '尚未登入 TikTok，請先準備 tiktok-token.json。')}</div>`;

  const videoRows = artifacts.videos.length
    ? artifacts.videos.map((item) => `
      <label class="artifact-row">
        <input type="radio" name="tt-video" value="${esc(item.name)}" ${item.name === selectedVideo ? 'checked' : ''}>
        <span class="artifact-name">${esc(item.name)}</span>
        <span class="artifact-meta">${esc(formatSize(item.size))}${item.updatedAt ? ` · ${esc(shortDate(item.updatedAt))}` : ''}</span>
        <a href="${esc(item.url)}" target="_blank" rel="noopener">預覽</a>
      </label>`).join('')
    : '<div class="empty-note">尚無合併影片，請先按「合併最終影片」。</div>';

  const statusText = {
    PROCESSING_UPLOAD: '上傳處理中',
    PROCESSING_DOWNLOAD: 'TikTok 下載處理中',
    SEND_TO_USER_INBOX: '已送入收件匣，等待在 App 內發布',
    PUBLISH_COMPLETE: '發布完成',
    FAILED: '發布失敗',
  }[state.tiktokResult?.status] || state.tiktokResult?.status || '';

  const failReasonText = state.tiktokResult?.failReason
    ? (state.tiktokResult.failReasonText || '')
    : '';
  const result = state.tiktokResult
    ? `<div class="upload-result ${state.tiktokResult.status === 'FAILED' ? 'bad' : 'ok'}">
        發布 ID：${esc(state.tiktokResult.publishId || '')}${statusText ? ` · 狀態：${esc(statusText)}` : ''}${state.tiktokResult.mode === 'draft' ? ' · 草稿模式' : ''}${state.tiktokResult.burned ? ` · 已燒錄字幕${state.tiktokResult.subtitleFile ? `（${esc(state.tiktokResult.subtitleFile)}）` : ''}` : (state.tiktokResult.ignoredSubtitleFile ? ' · 已忽略字幕（影片已含字幕）' : '')}
        ${state.tiktokResult.postIds?.length ? ` · 影片 ID：${state.tiktokResult.postIds.map((id) => esc(id)).join('、')}` : ''}
        ${state.tiktokResult.failReason ? ` · 原因：${esc(state.tiktokResult.failReason)}${failReasonText ? `（${esc(failReasonText)}）` : ''}` : ''}
        ${state.tiktokResult.fallbackFromDirect ? `<br>Direct Post 被 TikTok 拒絕（App 未審核），已自動改存成草稿。${state.tiktokResult.directError ? `<br>${esc(String(state.tiktokResult.directError).split('\n')[0])}` : ''}` : ''}
        ${state.tiktokResult.status === 'SEND_TO_USER_INBOX' ? '<br>請打開 TikTok App → 收件匣，完成編輯後按發布。' : ''}
      </div>`
    : '';

  return `
    <div class="upload-panel tiktok-panel">
      ${authNote}${creatorNote}
      <div class="upload-grid">
        <div class="upload-col"><h4>影片</h4>${videoRows}</div>
        <div class="upload-col">
          <h4>發布設定</h4>
          <label class="edit-field"><span>發布模式</span>
            <select data-role="tt-mode">
              <option value="draft" ${isDraft ? 'selected' : ''}>存成草稿（送到 TikTok 收件匣）</option>
              <option value="direct" ${!isDraft ? 'selected' : ''}>直接發布（Direct Post）</option>
            </select>
          </label>
          <label class="edit-field"><span>隱私${isDraft ? '（草稿模式由 App 內設定）' : ''}</span>
            <select data-role="tt-privacy" ${disabled}>
              ${privacyOptions.map((value) => `<option value="${esc(value)}" ${value === privacyValue ? 'selected' : ''}>${esc(privacyLabels[value] || value)}</option>`).join('')}
            </select>
          </label>
          <label class="edit-field"><span>字幕（燒錄進影片${isPreBurned ? '；已選 .subtitled 成品，自動不燒錄' : ''}）</span>
            <select data-role="tt-subtitle" ${isPreBurned ? 'disabled' : ''}>
              <option value="none" ${selectedSubtitle === 'none' ? 'selected' : ''}>${isPreBurned ? '不燒錄字幕（影片已含字幕）' : '不燒錄字幕'}</option>
              ${subtitleOptions.map((item) => `<option value="${esc(item.name)}" ${item.name === selectedSubtitle ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}
            </select>
          </label>
          <label class="switch"><input type="checkbox" data-role="tt-disable-comment" ${form.disableComment ? 'checked' : ''} ${disabled}>關閉留言</label>
          <label class="switch"><input type="checkbox" data-role="tt-disable-duet" ${form.disableDuet ? 'checked' : ''} ${disabled}>關閉合拍</label>
          <label class="switch"><input type="checkbox" data-role="tt-disable-stitch" ${form.disableStitch ? 'checked' : ''} ${disabled}>關閉拼接</label>
        </div>
      </div>
      <div class="upload-fixed-info">
        <div class="info-row"><span class="info-label">標題</span><span class="info-value">${esc(projectUploadTitle() || '（未命名，使用檔名）')}</span></div>
        <span class="hint">TikTok 標題取自上方「專案資訊」的專案名稱${isDraft ? '；草稿模式仍由 App 內輸入' : ''}。</span>
      </div>
      <div class="upload-actions">
        <button type="button" class="btn primary" data-action="upload-tiktok" ${state.tiktokBusy || !ready || !artifacts.videos.length ? 'disabled' : ''}>
          ${state.tiktokBusy
            ? (willBurn ? '燒錄字幕並上傳中…' : '上傳中…')
            : (willBurn
              ? (isDraft ? '燒錄字幕並存成草稿' : '燒錄字幕並發布')
              : (isDraft ? '存成草稿' : '發布到 TikTok'))}
        </button>
        <span class="hint">TikTok 沒有字幕檔上傳 API：選字幕會先用 ffmpeg 重新編碼燒錄，再上傳。App 未通過審核（unaudited）時，Direct Post 只能發到「私人帳號」；此時請把帳號設為私人，或改用「存成草稿」模式，影片會送到 TikTok 收件匣，由你在 App 內完成發布。</span>
      </div>
      ${result}
    </div>
  `;
}

/* ---------- Sidebar ---------- */

function renderProjectList() {
  const items = visibleProjects();
  const completedTotal = state.appMetadata?.completedProjects?.length || 0;
  updateSortButton();

  if (!items.length) {
    let hint;
    if (state.projects.length) hint = '沒有符合搜尋的專案（會同時搜尋名稱與 key）。';
    else if (completedTotal) hint = `所有專案都已標記為已完成（${completedTotal} 個），可從上方「已完成專案」頁面取消標記。`;
    else hint = '沒有找到符合格式的專案。請確認 rootDir 第一層子資料夾中有 references / shots 劇本 JSON。';
    projectList.innerHTML = `<div class="sidebar-hint">${hint}</div>`;
    return;
  }

  projectList.innerHTML = items.map((project) => {
    const hasName = Boolean(String(project.name || '').trim());
    return `
    <div class="project-item ${project.key === state.key && state.view === 'project' ? 'active' : ''}" data-key="${esc(project.key)}" role="button" tabindex="0">
      <span class="project-main">
        <span class="project-key" title="${esc(project.key)}">${esc(hasName ? project.name : project.key)}</span>
        <span class="project-sub">
          ${hasName ? `<span class="project-sub-key" title="${esc(project.key)}">${esc(project.key)}</span>` : ''}
          <span>${project.refCount} 參考圖</span>
          <span>${project.shotCount} 分鏡</span>
        </span>
      </span>
      <button type="button" class="done-btn" data-action="complete-project" data-key="${esc(project.key)}"
        title="標記為已完成（會從左側列表移除）" aria-label="標記為已完成">✓</button>
      <button type="button" class="fav-btn ${project.isFavorite ? 'on' : ''}" data-action="toggle-favorite" data-key="${esc(project.key)}"
        title="${project.isFavorite ? '取消我的最愛' : '加入我的最愛'}" aria-label="${project.isFavorite ? '取消我的最愛' : '加入我的最愛'}">${project.isFavorite ? '★' : '☆'}</button>
    </div>
  `;
  }).join('');
}

function updateCompletedCount() {
  const total = state.appMetadata?.completedProjects?.length || 0;
  if (completedCountEl) completedCountEl.textContent = String(total);
}

async function loadAppMetadata() {
  try {
    const data = await gql(Q_APP_METADATA);
    state.appMetadata = data.appMetadata || { path: '', completedProjects: [] };
  } catch (error) {
    state.appMetadata = { path: '', completedProjects: [], error: error.message };
  }
  updateCompletedCount();
  return state.appMetadata;
}

async function toggleFavorite(key) {
  const target = state.projects.find((project) => project.key === key);
  const favorite = !target?.isFavorite;
  try {
    const data = await gql(M_SET_FAVORITE, { projectKey: key, favorite });
    showToast(data.setProjectFavorite.message || '已更新我的最愛', 'ok');
    await loadProjects(); // 以伺服器回傳的排序為準，最愛會移到最前面
  } catch (error) {
    showToast(error.message, 'error');
  }
}

/**
 * 從左側列表把專案標記為已完成：先跳確認框，確定後寫入 app-metadata.json。
 * 被標記的專案會立刻從列表消失；若它正好是開啟中的專案，會自動切到其他專案。
 */
async function completeProject(key) {
  const confirmed = window.confirm(
    `將「${key}」標記為已完成？\n\n標記後會從左側專案列表移除，可在「已完成專案」頁面取消標記。`,
  );
  if (!confirmed) return;

  try {
    const data = await gql(M_SET_COMPLETED, { projectKey: key, completed: true });
    showToast(data.setProjectCompleted.message || '已標記為已完成', 'ok');
    await Promise.all([loadProjects(), loadAppMetadata()]);

    if (state.view === 'completed') {
      renderCompletedView();
      return;
    }
    if (state.view === 'merge') {
      state.jsonMerge.selected = state.jsonMerge.selected.filter((item) => item !== key);
      state.jsonMerge.preview = null;
      renderJsonMergeView();
      return;
    }
    if (state.key !== key) {
      renderProjectList();
      return;
    }

    // 目前開啟的專案被標記完成：改開第一個還在列表中的專案。
    const next = state.projects[0]?.key;
    state.key = null;
    state.project = null;
    localStorage.removeItem('nve.projectKey');
    if (next) {
      navigate({ project: next, tab: state.tab, view: 'project' });
    } else {
      navigate({ view: 'project' }, { replace: true });
      state.view = 'project';
      renderProjectList();
      renderEmptyState('沒有可用專案', '所有專案都已標記為已完成，可從「已完成專案」頁面取消標記。');
    }
  } catch (error) {
    showToast(error.message, 'error');
  }
}

/** 管理頁取消標記：確認後寫回 app-metadata.json，專案會重新出現在左側列表。 */
async function uncompleteProject(key) {
  const confirmed = window.confirm(`取消「${key}」的已完成標記？\n\n取消後會重新出現在左側專案列表。`);
  if (!confirmed) return;

  try {
    const data = await gql(M_SET_COMPLETED, { projectKey: key, completed: false });
    showToast(data.setProjectCompleted.message || '已取消標記', 'ok');
    await Promise.all([loadProjects(), loadAppMetadata()]);
    renderCompletedView();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

function renderCompletedView() {
  state.view = 'completed';
  emptyView.classList.add('hidden');
  projectView.classList.add('hidden');
  mergeView.classList.add('hidden');
  completedView.classList.remove('hidden');

  const entries = state.appMetadata?.completedProjects || [];
  const pathLabel = state.appMetadata?.path || 'app-metadata.json';
  const errorBanner = state.appMetadata?.error
    ? `<div class="empty-note">讀取 app metadata 失敗：${esc(state.appMetadata.error)}</div>`
    : '';

  const rows = entries.map((entry) => `
    <div class="completed-row">
      <div class="completed-main">
        <span class="project-key">${esc(entry.key)}</span>
        <span class="project-sub">
          <span class="status-tag ${entry.exists ? 'ok' : 'warn'}">${entry.exists ? '檔案存在' : '檔案不存在'}</span>
          ${Number.isInteger(entry.refCount) ? `<span>${entry.refCount} 參考圖</span>` : ''}
          ${Number.isInteger(entry.shotCount) ? `<span>${entry.shotCount} 分鏡</span>` : ''}
        </span>
      </div>
      <div class="completed-actions">
        ${entry.exists ? `<button type="button" class="btn ghost mini" data-action="open-completed-project" data-key="${esc(entry.key)}">開啟</button>` : ''}
        <button type="button" class="btn ghost mini danger" data-action="uncomplete-project" data-key="${esc(entry.key)}">取消標記</button>
      </div>
    </div>
  `).join('');

  completedView.innerHTML = `
    <header class="project-header">
      <div>
        <div class="crumb">App metadata</div>
        <h2>已完成專案</h2>
        <div class="meta-row">
          <span class="pill">${entries.length} 個已完成</span>
          <span class="pill path-pill" title="${esc(pathLabel)}">${esc(pathLabel)}</span>
        </div>
      </div>
      <div class="header-actions">
        <button type="button" class="btn ghost" data-action="reload-completed">重新載入</button>
        <button type="button" class="btn ghost" data-action="close-completed">回專案</button>
      </div>
    </header>

    ${errorBanner}

    <section class="section">
      <div class="section-head">
        <h3>已標記完成</h3>
        <span class="count">${entries.length}</span>
        <span class="hint">清單存於 app-metadata.json；這裡取消標記後，專案會重新出現在左側列表</span>
      </div>
      ${entries.length
        ? `<div class="completed-list">${rows}</div>`
        : '<div class="empty-note">目前沒有已完成的專案。可從左側專案列表的 ✓ 按鈕標記。</div>'}
    </section>
  `;
}

/* ---------- 合併專案 JSON ---------- */

/** 可選來源：與左側專案列表相同（套用搜尋與排序；已完成專案不會出現）。 */
function mergeSourceProjects() {
  return visibleProjects();
}

function resetJsonMergeState() {
  Object.assign(state.jsonMerge, {
    step: 'select',
    selected: [],
    preview: null,
    choices: {},
    targetFolder: state.health?.newProjectDir || '',
    fileName: '',
    loading: false,
    submitting: false,
    error: null,
    result: null,
  });
}

function renderJsonMergeSelected(selectedProjects, busy) {
  if (!selectedProjects.length) {
    return '<div class="empty-note">尚未選擇專案。從下方清單點選，點選順序就是編號（1 最前面）。</div>';
  }
  return `
    <div class="merge-selected-list">
      ${selectedProjects.map((project, index) => {
        const label = project.displayName || project.name || project.key;
        return `
          <div class="merge-selected-row">
            <span class="merge-order-badge" title="合併優先權">${index + 1}</span>
            <span class="merge-selected-main">
              <span class="project-key">${esc(label)}</span>
              <span class="project-sub">
                ${label !== project.key ? `<span class="project-sub-key">${esc(project.key)}</span>` : ''}
                <span>${project.refCount} 參考</span>
                <span>${project.shotCount} 分鏡</span>
              </span>
            </span>
            <span class="merge-selected-actions">
              <button type="button" class="btn ghost mini" data-action="merge-json-up" data-key="${esc(project.key)}" ${index === 0 || busy ? 'disabled' : ''} title="往前移（提高優先權）">↑</button>
              <button type="button" class="btn ghost mini" data-action="merge-json-down" data-key="${esc(project.key)}" ${index === selectedProjects.length - 1 || busy ? 'disabled' : ''} title="往後移（降低優先權）">↓</button>
              <button type="button" class="btn ghost mini danger" data-action="merge-json-remove" data-key="${esc(project.key)}" ${busy ? 'disabled' : ''}>移除</button>
            </span>
          </div>`;
      }).join('')}
    </div>
  `;
}

function renderJsonMergePickList(allProjects, selectedKeys, busy, emptyText = '沒有可選的專案 JSON。') {
  if (!allProjects.length) return `<div class="empty-note">${esc(emptyText)}</div>`;
  return `
    <div class="merge-pick-list">
      ${allProjects.map((project) => {
        const order = selectedKeys.indexOf(project.key);
        const picked = order !== -1;
        const label = project.displayName || project.name || project.key;
        return `
          <button type="button" class="merge-pick-row ${picked ? 'picked' : ''}" data-action="merge-json-toggle" data-key="${esc(project.key)}" ${busy ? 'disabled' : ''}>
            <span class="merge-order-badge ${picked ? '' : 'empty'}">${picked ? order + 1 : '＋'}</span>
            <span class="merge-selected-main">
              <span class="project-key">${esc(label)}</span>
              <span class="project-sub">
                ${label !== project.key ? `<span class="project-sub-key">${esc(project.key)}</span>` : ''}
                <span>${project.refCount} 參考</span>
                <span>${project.shotCount} 分鏡</span>
              </span>
            </span>
            <span class="merge-pick-state">${picked ? `第 ${order + 1} 順位` : '點選加入'}</span>
          </button>`;
      }).join('')}
    </div>
  `;
}

function renderJsonMergeSelect(merge) {
  const allProjects = mergeSourceProjects();
  // 已選清單不受搜尋篩選影響：即使搜尋隱藏了某個已選專案，它仍留在順序清單中。
  const activeByKey = new Map((state.projects || []).map((project) => [project.key, project]));
  const selectedProjects = merge.selected.map((key) => activeByKey.get(key)).filter(Boolean);
  // 專案若已在別處被標記完成或刪除，就從已選清單移除，避免合併到不在列表中的專案。
  if (selectedProjects.length !== merge.selected.length) {
    merge.selected = selectedProjects.map((project) => project.key);
  }
  const busy = merge.loading;
  return `
    <section class="section">
      <div class="section-head">
        <h3>1. 選擇要合併的專案 JSON 與順序</h3>
        <span class="count">${selectedProjects.length}</span>
        <span class="hint">點選順序就是編號：編號越前面，它的 references / shots 在扁平合併後越前面，重名元素也預設採用它的版本</span>
      </div>
      ${renderJsonMergeSelected(selectedProjects, busy)}
      <div class="merge-next-row">
        <button type="button" class="btn primary" data-action="merge-json-next" ${selectedProjects.length < 2 || busy ? 'disabled' : ''}>
          ${busy ? '檢查合併中…' : '下一步：檢查重名元素'}
        </button>
        <button type="button" class="btn ghost" data-action="merge-json-clear" ${!selectedProjects.length || busy ? 'disabled' : ''}>清空選擇</button>
        ${selectedProjects.length < 2 ? '<span class="hint">至少選擇 2 個專案</span>' : ''}
      </div>
      ${merge.error ? `<div class="upload-result bad">${esc(merge.error)}</div>` : ''}
    </section>
    <section class="section">
      <div class="section-head">
        <h3>可選專案</h3>
        <span class="count">${allProjects.length}</span>
        <span class="hint">與左側列表同步：套用左側搜尋與排序；已完成的專案不會出現</span>
      </div>
      ${renderJsonMergePickList(
        allProjects,
        merge.selected,
        busy,
        (state.projects || []).length ? '沒有符合搜尋的專案（與左側搜尋同步）。' : '沒有可選的專案 JSON。',
      )}
    </section>
  `;
}

function renderMergeConflictCard(conflict, choices, busy) {
  const choiceKey = `${conflict.kind}:${conflict.id}`;
  const selectedKey = choices[choiceKey] || conflict.defaultProjectKey;
  const kindLabel = conflict.kind === 'ref' ? '參考' : '分鏡';
  const versions = conflict.versions.map((version) => {
    const checked = version.projectKey === selectedKey;
    const meta = conflict.kind === 'ref'
      ? `<span class="status-tag">${esc(version.type || 'character_with_env')}</span>`
      : `<span class="status-tag">${version.duration ?? 0} 秒</span>`
        + (version.refIds?.length ? `<span class="hint">refs：${esc(version.refIds.join(', '))}</span>` : '');
    return `
      <label class="merge-version-option ${checked ? 'selected' : ''}">
        <input type="radio" name="merge-choice-${esc(choiceKey)}" data-role="merge-choice"
          data-kind="${esc(conflict.kind)}" data-id="${esc(conflict.id)}"
          value="${esc(version.projectKey)}" ${checked ? 'checked' : ''} ${busy ? 'disabled' : ''}>
        <span class="merge-version-body">
          <span class="merge-version-head">
            <span class="merge-order-badge small">${version.order}</span>
            <span class="project-key">${esc(version.projectName)}</span>
            <span class="project-sub-key">${esc(version.projectKey)}</span>
            ${version.order === 1 ? '<span class="status-tag ok">最優先（預設）</span>' : ''}
            ${meta}
          </span>
          <span class="merge-version-prompt">${esc(version.prompt)}</span>
          ${conflict.kind === 'shot' && version.dialog ? `<span class="merge-version-dialog">台詞：${esc(version.dialog)}</span>` : ''}
        </span>
      </label>`;
  }).join('');
  return `
    <article class="merge-conflict-card">
      <div class="merge-conflict-head">
        <span class="badge">${kindLabel}</span>
        <b class="project-key">${esc(conflict.id)}</b>
        <span class="hint">${conflict.versions.length} 個版本，選 1 個</span>
      </div>
      <div class="merge-version-list">${versions}</div>
    </article>
  `;
}

function renderJsonMergeResolve(merge) {
  const preview = merge.preview;
  const busy = merge.submitting;
  const conflicts = preview?.conflicts || [];
  const refConflicts = conflicts.filter((conflict) => conflict.kind === 'ref');
  const shotConflicts = conflicts.filter((conflict) => conflict.kind === 'shot');
  const sources = preview?.sources || [];
  const folders = [...new Set([
    ...(state.projects || []).map((project) => project.folderName),
    state.health?.newProjectDir,
  ].filter(Boolean))];
  const folder = merge.targetFolder || state.health?.newProjectDir || 'default_story';
  const rawFile = (merge.fileName || '').trim();
  const fileName = /\.json$/i.test(rawFile) ? rawFile : `${rawFile || '…'}.json`;
  const customized = conflicts.filter((conflict) => {
    const picked = merge.choices[`${conflict.kind}:${conflict.id}`];
    return picked && picked !== conflict.defaultProjectKey;
  }).length;

  const conflictSection = conflicts.length
    ? `
      <section class="section">
        <div class="section-head">
          <h3>2. 決定重名元素的版本</h3>
          <span class="count">${conflicts.length}</span>
          <button type="button" class="btn ghost mini" data-action="merge-json-default-choices" ${customized === 0 || busy ? 'disabled' : ''}>全部改用最優先版本</button>
          <span class="hint">預設為順序最前面的版本；已自訂 ${customized} 個</span>
        </div>
        ${refConflicts.length ? `
          <h4 class="merge-conflict-group">參考（${refConflicts.length}）</h4>
          <div class="merge-conflict-list">${refConflicts.map((conflict) => renderMergeConflictCard(conflict, merge.choices, busy)).join('')}</div>
        ` : ''}
        ${shotConflicts.length ? `
          <h4 class="merge-conflict-group">分鏡（${shotConflicts.length}）</h4>
          <div class="merge-conflict-list">${shotConflicts.map((conflict) => renderMergeConflictCard(conflict, merge.choices, busy)).join('')}</div>
        ` : ''}
      </section>`
    : `
      <section class="section">
        <div class="section-head">
          <h3>2. 重名元素</h3>
          <span class="hint">沒有重名的 id，所有元素直接依順序扁平合併</span>
        </div>
        <div class="empty-note">沒有重名元素，可直接確認合併。</div>
      </section>`;

  return `
    <section class="section">
      <div class="section-head">
        <h3>合併摘要</h3>
        <span class="hint">${sources.map((source) => `#${source.order} ${source.displayName}`).join(' → ')}</span>
      </div>
      <div class="merge-summary-grid">
        <div class="merge-summary-card"><b>${preview?.totalReferences ?? 0}</b><span>合併後參考</span></div>
        <div class="merge-summary-card"><b>${preview?.totalShots ?? 0}</b><span>合併後分鏡</span></div>
        <div class="merge-summary-card"><b>${conflicts.length}</b><span>重名元素</span></div>
        <div class="merge-summary-card"><b>${sources.filter((source) => source.outputExists).length}/${sources.length}</b><span>來源有 output</span></div>
      </div>
      ${preview?.warnings?.length ? `<div class="upload-result bad">資料提醒：${esc(preview.warnings.join('；'))}</div>` : ''}
    </section>
    ${conflictSection}
    <section class="section">
      <div class="section-head">
        <h3>3. 合併後專案位置</h3>
        <span class="hint">建立新專案 JSON（不覆蓋既有專案），並把各來源 output 內對應的生成檔案複製到新專案 output</span>
      </div>
      <div class="merge-target-grid">
        <label class="edit-field"><span>資料夾（rootDir 底下第一層）</span>
          <input type="text" data-role="merge-target-folder" list="merge-folder-options" value="${esc(folder)}" placeholder="例如 default_story" ${busy ? 'disabled' : ''}>
          <datalist id="merge-folder-options">${folders.map((name) => `<option value="${esc(name)}"></option>`).join('')}</datalist>
        </label>
        <label class="edit-field"><span>檔名（可省略 .json）</span>
          <input type="text" data-role="merge-target-file" value="${esc(merge.fileName || '')}" placeholder="例如 merged_story" ${busy ? 'disabled' : ''}>
        </label>
      </div>
      <p class="merge-target-preview">合併後 key：<code data-role="merge-target-preview">${esc(`${folder}/${fileName}`)}</code></p>
      <p class="hint merge-copy-note">會複製：每個採用的 reference 的 <code>refs/&lt;refId&gt;/</code>、每個採用的 shot 的 <code>video/&lt;shotId&gt;/</code>，以及其他輸出檔（例如 final_*.mp4、字幕）；<code>render_jobs.json</code>、<code>download_report.json</code> 不複製。頂層其他欄位沿用 #1 專案。</p>
      ${merge.error ? `<div class="upload-result bad">${esc(merge.error)}</div>` : ''}
      <div class="merge-next-row">
        <button type="button" class="btn primary" data-action="merge-json-submit" ${busy || !rawFile || !folder.trim() ? 'disabled' : ''}>${busy ? '合併中…' : '確認合併'}</button>
        <button type="button" class="btn ghost" data-action="merge-json-back" ${busy ? 'disabled' : ''}>上一步</button>
      </div>
    </section>
  `;
}

function renderJsonMergeDone(merge) {
  const result = merge.result;
  return `
    <section class="section">
      <div class="section-head">
        <h3>合併完成</h3>
      </div>
      <div class="upload-result ok">${esc(result.message)}</div>
      <div class="merge-summary-grid">
        <div class="merge-summary-card"><b>${result.refCount}</b><span>參考</span></div>
        <div class="merge-summary-card"><b>${result.shotCount}</b><span>分鏡</span></div>
        <div class="merge-summary-card"><b>${result.conflictCount}</b><span>重名元素</span></div>
        <div class="merge-summary-card"><b>${result.copiedFiles}</b><span>複製檔案（${esc(formatSize(result.copiedBytes))}）</span></div>
      </div>
      ${result.missingOutputs?.length ? `<div class="upload-result bad">以下來源沒有 output 資料夾，未複製檔案：${esc(result.missingOutputs.join('、'))}</div>` : ''}
      ${result.warnings?.length ? `<div class="upload-result bad">資料提醒：${esc(result.warnings.join('；'))}</div>` : ''}
      <p class="merge-target-preview">新專案：<code>${esc(result.projectKey)}</code></p>
      <div class="merge-next-row">
        <button type="button" class="btn primary" data-action="merge-json-open" data-key="${esc(result.projectKey)}">開啟新專案</button>
        <button type="button" class="btn ghost" data-action="merge-json-reset">再合併一次</button>
        <button type="button" class="btn ghost" data-action="merge-json-close">回專案</button>
      </div>
    </section>
  `;
}

function renderJsonMergeView() {
  state.view = 'merge';
  emptyView.classList.add('hidden');
  projectView.classList.add('hidden');
  completedView.classList.add('hidden');
  mergeView.classList.remove('hidden');

  const merge = state.jsonMerge;
  const stepIndex = merge.step === 'resolve' ? 2 : merge.step === 'done' ? 3 : 1;
  const steps = ['選擇專案順序', '重名版本與輸出位置', '完成'];
  const stepsHtml = `
    <ol class="merge-steps">
      ${steps.map((label, index) => {
        const cls = index + 1 === stepIndex ? 'active' : index + 1 < stepIndex ? 'done' : '';
        return `<li class="${cls}"><span>${index + 1}</span>${esc(label)}</li>`;
      }).join('')}
    </ol>`;

  let body;
  if (merge.step === 'resolve' && merge.preview) body = renderJsonMergeResolve(merge);
  else if (merge.step === 'done' && merge.result) body = renderJsonMergeDone(merge);
  else body = renderJsonMergeSelect(merge);

  mergeView.innerHTML = `
    <header class="project-header">
      <div>
        <div class="crumb">專案 JSON 合併</div>
        <h2>合併多個專案 JSON</h2>
        <div class="meta-row">
          <span class="pill">已選 ${merge.selected.length} 個來源</span>
          ${merge.preview ? `<span class="pill">${merge.preview.totalReferences} 參考 / ${merge.preview.totalShots} 分鏡</span>` : ''}
          <span class="pill">${merge.step === 'done' ? '完成' : merge.step === 'resolve' ? '待確認' : '選擇來源'}</span>
        </div>
      </div>
      <div class="header-actions">
        <button type="button" class="btn ghost" data-action="merge-json-reload" ${merge.loading || merge.submitting ? 'disabled' : ''}>重新掃描</button>
        <button type="button" class="btn ghost" data-action="merge-json-close">回專案</button>
      </div>
    </header>
    ${stepsHtml}
    ${body}
  `;
}

function jsonMergeToggle(key) {
  const merge = state.jsonMerge;
  const index = merge.selected.indexOf(key);
  if (index === -1) merge.selected.push(key);
  else merge.selected.splice(index, 1);
  merge.preview = null;
  merge.error = null;
  renderJsonMergeView();
}

function jsonMergeMove(key, delta) {
  const merge = state.jsonMerge;
  const index = merge.selected.indexOf(key);
  const next = index + delta;
  if (index === -1 || next < 0 || next >= merge.selected.length) return;
  [merge.selected[index], merge.selected[next]] = [merge.selected[next], merge.selected[index]];
  merge.preview = null;
  merge.error = null;
  renderJsonMergeView();
}

async function jsonMergeNext() {
  const merge = state.jsonMerge;
  if (merge.loading) return;
  if (merge.selected.length < 2) {
    showToast('請至少選擇 2 個專案 JSON', 'error');
    return;
  }
  merge.loading = true;
  merge.error = null;
  renderJsonMergeView();
  try {
    const data = await gql(Q_MERGE_PREVIEW, { projectKeys: merge.selected });
    const preview = data?.mergeProjectsPreview;
    if (!preview) throw new Error('預覽沒有回傳結果');
    merge.preview = preview;
    merge.choices = {};
    for (const conflict of preview.conflicts || []) {
      merge.choices[`${conflict.kind}:${conflict.id}`] = conflict.defaultProjectKey;
    }
    merge.targetFolder = merge.targetFolder || state.health?.newProjectDir || 'default_story';
    if (!merge.fileName) {
      const now = new Date();
      const pad = (value) => String(value).padStart(2, '0');
      merge.fileName = `merged_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
    }
    merge.step = 'resolve';
  } catch (error) {
    merge.error = error.message || String(error);
    showToast(merge.error, 'error');
  } finally {
    merge.loading = false;
    renderJsonMergeView();
  }
}

async function jsonMergeSubmit() {
  const merge = state.jsonMerge;
  if (merge.submitting) return;
  const folder = (merge.targetFolder || '').trim();
  const file = (merge.fileName || '').trim();
  if (!folder) {
    showToast('請輸入資料夾名稱', 'error');
    return;
  }
  if (!file) {
    showToast('請輸入檔名', 'error');
    return;
  }
  const conflicts = merge.preview?.conflicts || [];
  const choices = conflicts.map((conflict) => ({
    kind: conflict.kind,
    id: conflict.id,
    projectKey: merge.choices[`${conflict.kind}:${conflict.id}`] || conflict.defaultProjectKey,
  }));
  const customized = choices.filter((choice, index) => choice.projectKey !== conflicts[index].defaultProjectKey).length;
  const targetKey = `${folder}/${/\.json$/i.test(file) ? file : `${file}.json`}`;
  const confirmed = window.confirm(
    `要把 ${merge.selected.length} 個專案 JSON 合併成新專案嗎？\n\n`
    + `輸出位置：${targetKey}\n`
    + `合併後：${merge.preview?.totalReferences ?? 0} 個參考、${merge.preview?.totalShots ?? 0} 個分鏡\n`
    + `重名元素：${conflicts.length} 個${customized ? `（其中 ${customized} 個改用非預設版本）` : '（全部採用最優先版本）'}\n\n`
    + '會建立新劇本 JSON，並把各來源 output 內對應的生成檔案複製到新專案的 output；不會覆蓋既有專案。',
  );
  if (!confirmed) return;

  merge.submitting = true;
  merge.error = null;
  renderJsonMergeView();
  try {
    const data = await gql(M_MERGE_PROJECTS, {
      projectKeys: merge.selected,
      targetFolder: folder,
      fileName: file,
      choices,
    });
    const result = data?.mergeProjects;
    if (!result) throw new Error('合併沒有回傳結果');
    merge.result = result;
    merge.step = 'done';
    showToast(result.message || '合併完成', 'ok');
    await loadProjects();
  } catch (error) {
    merge.error = error.message || String(error);
    showToast(merge.error, 'error');
  } finally {
    merge.submitting = false;
    renderJsonMergeView();
  }
}

async function jsonMergeReload() {
  const merge = state.jsonMerge;
  if (merge.loading) return;
  merge.loading = true;
  renderJsonMergeView();
  try {
    await Promise.all([loadProjects(), loadAppMetadata()]);
  } catch (error) {
    showToast(error.message || String(error), 'error');
  } finally {
    merge.loading = false;
    renderJsonMergeView();
  }
}

function closeJsonMergeView() {
  const next = state.key && state.projects.some((project) => project.key === state.key)
    ? state.key
    : state.projects[0]?.key;
  if (next) {
    navigate({ project: next, tab: state.tab, view: 'project' });
  } else {
    navigate({ view: 'project' }, { replace: true });
    state.view = 'project';
    renderProjectList();
    renderEmptyState('選擇一個專案', '目前沒有進行中的專案；可從左側選擇或建立新專案。');
  }
}

async function loadProjects() {
  try {
    const data = await gql(Q_PROJECTS);
    state.projects = data.projects || [];
    renderProjectList();
    return state.projects;
  } catch (error) {
    projectList.innerHTML = `<div class="sidebar-hint">專案列表載入失敗：${esc(error.message)}</div>`;
    return [];
  }
}

async function loadHealth() {
  try {
    const response = await fetch('/health');
    const health = await response.json();
    state.health = health;
    const badge = document.getElementById('mode-badge');
    badge.textContent = health.useMock ? 'Mock 生成' : '真實生成器';
    badge.className = `mode-badge ${health.useMock ? '' : 'real'}`;
    const rootInfo = document.getElementById('root-info');
    rootInfo.textContent = health.rootDir;
    rootInfo.title = health.rootDir;
  } catch {
    document.getElementById('mode-badge').textContent = '無法取得狀態';
  }
}

/* ---------- Project rendering ---------- */

function renderEmptyState(title, message) {
  emptyView.classList.remove('hidden');
  projectView.classList.add('hidden');
  completedView.classList.add('hidden');
  mergeView.classList.add('hidden');
  emptyView.innerHTML = `
    <div class="empty-art">◫</div>
    <h2>${esc(title)}</h2>
    <p>${esc(message)}</p>
  `;
}

/** reference.type 為 audio（不分大小寫）時，這個參考產出的是音訊而非圖片。 */
function isAudioRef(reference) {
  return String(reference?.type ?? '').toLowerCase() === 'audio';
}

function mediaBlock(url, kind, alt) {
  const dirName = kind === 'ref' || kind === 'audio' ? 'refs' : 'video';
  const mediaClass = kind === 'video' ? 'video-media' : kind === 'audio' ? 'audio-media' : 'image-media';
  if (!url) {
    return `
      <div class="media ${mediaClass}">
        <div class="media-empty">尚未產出檔案<br><span class="muted">可生成 Mock 版本，或把檔案放進 output/&lt;劇本檔名&gt;/${dirName} 目錄</span></div>
      </div>`;
  }
  if (kind === 'audio') {
    return `
      <div class="media audio-media">
        <audio src="${esc(url)}" controls preload="metadata"></audio>
      </div>`;
  }
  if (kind === 'ref') {
    return `
      <div class="media image-media">
        <img src="${esc(url)}" alt="${esc(alt)}" loading="lazy">
      </div>`;
  }
  return `
    <div class="media video-media">
      <video src="${esc(url)}" controls preload="metadata" playsinline></video>
    </div>`;
}

function versionChips(kind, targetId, files, selectedFile) {
  if (!files.length) return '<span class="muted" style="font-size:11px">尚無版本</span>';
  // 版本一律照伺服器回傳的固定順序（建立時間新→舊）呈現；
  // 選用只改「選取標記」，不會把選中的檔案移到最前面。
  return files.map((fileName) => `
    <button type="button"
      class="chip ${fileName === selectedFile ? 'selected' : ''}"
      data-action="select-${kind}"
      data-id="${esc(targetId)}"
      data-file="${esc(fileName)}"
      title="${esc(fileName)}${fileName === selectedFile ? '（目前選用）' : '（點擊選用）'}"
    >${esc(fileName)}</button>
  `).join('');
}

/** 複製參考的目標專案：未標記完成的專案（state.projects 已排除已完成）且不含目前專案。 */
function copyRefOptionLabel(project) {
  const name = String(project?.name || '').trim();
  return name && name !== project.key ? `${name} (${project.key})` : project.key;
}

function copyRefTargets() {
  const current = state.project?.key;
  return state.projects
    .filter((project) => project.key !== current)
    .sort((a, b) => copyRefOptionLabel(a).localeCompare(copyRefOptionLabel(b), 'zh-Hant'));
}

function renderCopyRefRow(reference, disabled) {
  const targets = copyRefTargets();
  const options = targets.map((project) => `
    <option value="${esc(project.key)}">${esc(copyRefOptionLabel(project))}</option>`).join('');
  return `
    <div class="copy-ref-row" title="把這個參考的 JSON 元素與 refs/${esc(reference.id)}/ 內所有檔案複製到另一個專案">
      <span class="copy-ref-label">複製到</span>
      <select data-action="copy-ref-target" data-id="${esc(reference.id)}"
        aria-label="將參考 ${esc(reference.id)} 複製到其他專案"
        ${disabled || !targets.length ? 'disabled' : ''}>
        <option value="">${targets.length ? '選擇目標專案…' : '沒有其他專案'}</option>
        ${options}
      </select>
    </div>`;
}

async function copyRefToProject(refId, targetKey, selectEl) {
  if (!state.project || !refId || !targetKey) return;
  const target = state.projects.find((project) => project.key === targetKey);
  const targetLabel = target ? copyRefOptionLabel(target) : targetKey;
  const busyKey = `copy-ref:${refId}`;
  if (isBusy(busyKey)) return;

  const confirmed = window.confirm(
    `要將參考「${refId}」複製到專案：\n${targetLabel}\n\n`
    + `• 目標劇本的 references：同 id 會覆蓋該筆，沒有則新增到最後（upsert）\n`
    + `• 會把 refs/${refId}/ 內所有已生成檔案（含子目錄）複製到目標專案，同名檔案覆蓋\n\n`
    + '確定要複製嗎？',
  );
  if (!confirmed) {
    if (selectEl) selectEl.value = '';
    return;
  }

  state.busy.add(busyKey);
  renderProject();
  try {
    const data = await gql(M_COPY_REF_TO_PROJECT, {
      projectKey: state.project.key,
      refId,
      targetKey,
    });
    const result = data?.copyReferenceToProject;
    showToast(result?.message || '已複製參考', 'ok');
    await loadProjects();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

function renderRefCard(reference, asset, metadata) {
  const busy = isBusy(`ref:${reference.id}`) || isBusy(`select:ref:${reference.id}`) || isBusy(`copy-ref:${reference.id}`);
  const audio = isAudioRef(reference);
  const noun = audio ? '參考音訊' : '參考圖';
  const files = asset?.files || [];
  const urls = asset?.urls || [];
  const selectedFile = asset?.selectedFile || null;
  const selectedEntry = metadata.selectedRefs.find((entry) => entry.targetId === reference.id);
  const previewUrl = selectedEntry?.url || asset?.selectedUrl || urls[0] || null;
  const editing = isEditing('ref', reference.id);

  const body = editing
    ? renderEditForm('ref', reference.id, { prompt: reference.prompt })
    : `
        <p class="prompt" title="${esc(reference.prompt)}">${esc(reference.prompt)}</p>
        <div class="versions">
          <div class="versions-label"><span>版本</span><span>${files.length} 個檔案</span></div>
          <div class="chips">${versionChips('ref', reference.id, files, selectedFile)}</div>
        </div>
        <div class="card-actions">
          <button type="button" class="btn primary" data-action="generate-ref" data-id="${esc(reference.id)}" ${busy ? 'disabled' : ''}>
            ${busy ? '生成中…' : `生成${noun}`}
          </button>
        </div>
        ${renderCopyRefRow(reference, busy)}`;

  return `
    <article class="card ref-card">
      ${mediaBlock(previewUrl, audio ? 'audio' : 'ref', reference.id)}
      <div class="card-body">
        <div class="card-title">
          <h3>${esc(reference.id)}</h3>
          <span class="badge">${esc(reference.type)}</span>
          ${assetSelectionBadge(asset, 'ref')}
          ${editing ? '' : `
            <div class="card-title-actions">
              <button type="button" class="btn ghost mini" data-action="open-item-raw" data-kind="ref" data-id="${esc(reference.id)}" title="編輯這個參考的原始 JSON">RAW</button>
              <button type="button" class="btn ghost mini" data-action="edit" data-kind="ref" data-id="${esc(reference.id)}">編輯</button>
            </div>`}
        </div>
        ${body}
      </div>
    </article>
  `;
}

function renderShotCard(shot, asset, metadata, refAssetMap, index = 0, total = 0, musicAsset = null) {
  const busy = isBusy(`video:${shot.id}`) || isBusy(`select:video:${shot.id}`) || isBusy(`ignore:${shot.id}`)
    || isBusy(`flag:${shot.id}`) || isBusy(`move:${shot.id}`) || isBusy(`music:${shot.id}`) || isBusy(`preview:${shot.id}`)
    || isBusy(`duration:${shot.id}`) || isBusy('sync-durations');
  const files = asset?.files || [];
  const urls = asset?.urls || [];
  const selectedFile = asset?.selectedFile || null;
  const ignored = Boolean(asset?.isIgnored);
  const flagged = Boolean(asset?.isFlagged);
  const preview = Boolean(shot.preview);
  const previewSize = previewSizeFor(metadata?.generation);
  const selectedEntry = metadata.selectedVideos.find((entry) => entry.targetId === shot.id);
  const previewUrl = selectedEntry?.url || asset?.selectedUrl || urls[0] || null;

  const selectedRefIds = new Set(metadata.selectedRefs.map((entry) => entry.targetId));
  // 引用類型白名單（分鏡 tab 上方的「引用類型」勾選）：被允許的參考 id 以粗體顯示。
  const allowedRefTypes = new Set(generationRefTypes(metadata?.generation));
  const refTypeById = new Map(
    (state.project?.data?.references || []).map((reference) => [reference.id, String(reference.type ?? '').toLowerCase()]),
  );
  const refTags = shot.ref_ids.length
    ? shot.ref_ids.map((refId) => {
      const refAsset = refAssetMap.get(refId);
      const ok = selectedRefIds.has(refId) && Boolean(refAsset?.selectedUrl);
      const type = refTypeById.get(refId) || '';
      const allowed = allowedRefTypes.has(type);
      const stateText = ok ? '已選用參考' : '尚未選用參考';
      const typeText = type
        ? `類型 ${type}，${allowed ? '會被引用送進生成' : '未勾選此類型，不會送進生成'}`
        : '未設定類型，不會送進生成';
      return `<span class="ref-tag ${ok ? 'ok' : ''} ${allowed ? 'allowed' : ''}" title="${esc(`${stateText}（${typeText}）`)}">${esc(refId)}</span>`;
    }).join('')
    : '<span class="muted">無</span>';

  const editingVideo = isEditing('shot', shot.id);
  const editingMusic = isEditing('shot-music', shot.id);

  const musicPrompt = String(shot.music_prompt ?? '');
  const musicDuration = Number(shot.music_duration) || 0;
  const musicVolume = Number.isFinite(Number(shot.music_volume)) ? Number(shot.music_volume) : 1;
  const musicFiles = musicAsset?.files || [];
  const musicUrls = musicAsset?.urls || [];
  const musicUrl = musicAsset?.selectedUrl || musicUrls[0] || null;
  const musicBusy = isBusy(`music:${shot.id}`);

  const videoBody = editingVideo
    ? renderEditForm('shot', shot.id, { prompt: shot.prompt, duration: shot.duration })
    : `
        ${shot.dialog ? `<blockquote class="dialog">${esc(shot.dialog)}</blockquote>` : ''}
        <div class="ref-line"><span>參考圖</span>${refTags}</div>
        <details class="prompt-details">
          <summary>Prompt</summary>
          <p>${esc(shot.prompt)}</p>
        </details>
        <div class="versions">
          <div class="versions-label"><span>版本</span><span>${files.length} 個檔案</span></div>
          <div class="chips">${versionChips('video', shot.id, files, selectedFile)}</div>
        </div>
        <div class="card-actions">
          <label class="switch preview-switch" title="勾選後，生成影片忽略上方尺寸與 turbo 設定，改用目前選擇的${esc(previewSize.orientation)}最小尺寸（${previewSize.width}×${previewSize.height}）＋ turbo 提交 ComfyUI">
            <input type="checkbox" data-action="toggle-preview" data-id="${esc(shot.id)}" ${preview ? 'checked' : ''} ${busy ? 'disabled' : ''}>
            預覽
          </label>
          <button type="button" class="btn primary" data-action="generate-video" data-id="${esc(shot.id)}" ${busy ? 'disabled' : ''}>
            ${isBusy(`video:${shot.id}`) ? '生成中…' : '生成影片'}
          </button>
        </div>
        ${preview ? `<p class="preview-hint">預覽模式：忽略上方生成設定，使用 ${esc(previewSize.orientation)}最小尺寸 ${previewSize.width}×${previewSize.height} ＋ turbo 提交</p>` : ''}`;

  const musicBody = editingMusic
    ? renderEditForm('shot-music', shot.id, { musicPrompt, musicDuration, musicVolume })
    : `
        <p class="music-prompt ${musicPrompt.trim() ? '' : 'empty'}">${musicPrompt.trim() ? esc(musicPrompt) : '（未填寫音樂提示詞，不配樂）'}</p>
        <div class="music-meta">
          <span class="music-duration">音樂長度：${musicDuration > 0 ? `${musicDuration}s` : `未設定（生成時改用分鏡長度 ${shot.duration}s）`}</span>
          <span class="music-volume">音量：${musicVolume <= 0 ? '靜音' : `${Math.round(musicVolume * 100)}%`}${Math.abs(musicVolume - 1) < 0.0001 ? '（跟隨全域）' : ''}</span>
          <span class="muted">${musicFiles.length ? `已生成 ${musicFiles.length} 個檔案` : '尚無音樂檔'}</span>
        </div>
        ${musicUrl ? `<div class="music-player"><audio src="${esc(musicUrl)}" controls preload="metadata"></audio></div>` : ''}
        <div class="card-actions">
          <button type="button" class="btn" data-action="generate-music" data-id="${esc(shot.id)}"
            title="提交 ComfyUI 生成這個分鏡的配樂（使用 music_prompt 與 music_duration）"
            ${musicBusy || !musicPrompt.trim() ? 'disabled' : ''}>
            ${musicBusy ? '生成音樂中…' : '生成音樂'}
          </button>
        </div>`;

  return `
    <article class="card shot-card ${ignored ? 'ignored' : ''} ${flagged ? 'flagged' : ''}">
      <div class="card-body">
        <div class="card-title">
          <h3>${esc(shot.id)}</h3>
          ${assetSelectionBadge(asset, 'video')}
          ${ignored ? '<span class="badge warn">已忽略</span>' : ''}
          ${flagged ? '<span class="badge danger">有瑕疵</span>' : ''}
          <div class="card-title-actions">
            <button type="button" class="btn ghost mini move-btn" data-action="move-shot" data-dir="up" data-id="${esc(shot.id)}"
              title="將這個分鏡往前移一格（改寫劇本 shots 順序）" aria-label="分鏡前移"
              ${busy || index <= 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn ghost mini move-btn" data-action="move-shot" data-dir="down" data-id="${esc(shot.id)}"
              title="將這個分鏡往後移一格（改寫劇本 shots 順序）" aria-label="分鏡後移"
              ${busy || index >= total - 1 ? 'disabled' : ''}>↓</button>
            <label class="switch" title="勾選後，最終合併會跳過此分鏡（不會刪除檔案）">
              <input type="checkbox" data-action="toggle-ignore" data-id="${esc(shot.id)}" ${ignored ? 'checked' : ''} ${busy ? 'disabled' : ''}>
              忽略合併
            </label>
            <label class="switch flag-switch" title="標記此分鏡有瑕疵、需要重做（僅註記，不影響合併與生成）">
              <input type="checkbox" data-action="toggle-flag" data-id="${esc(shot.id)}" ${flagged ? 'checked' : ''} ${busy ? 'disabled' : ''}>
              標記瑕疵
            </label>
            <button type="button" class="btn ghost mini" data-action="open-item-raw" data-kind="shot" data-id="${esc(shot.id)}"
              title="編輯這個分鏡（影片＋音樂）的整份原始 JSON">RAW</button>
          </div>
        </div>

        <section class="shot-block shot-video-block" data-block="video">
          <div class="shot-block-head">
            <span class="shot-block-title">影片</span>
            <span class="shot-block-meta">${shot.duration}s</span>
            ${editingVideo ? '' : `
              <div class="shot-block-actions">
                <button type="button" class="btn ghost mini" data-action="sync-shot-duration" data-id="${esc(shot.id)}"
                  title="依這個分鏡的台詞字數重算 duration（只改本分鏡，沒有台詞則維持原值）"
                  ${busy ? 'disabled' : ''}>${isBusy(`duration:${shot.id}`) ? '校正中…' : '校正時長'}</button>
                <button type="button" class="btn ghost mini" data-action="edit" data-kind="shot" data-id="${esc(shot.id)}"
                  title="編輯這個分鏡的影片 prompt / duration">編輯</button>
              </div>`}
          </div>
          <div class="media-wrap" style="position:relative">
            ${mediaBlock(previewUrl, 'video', shot.id)}
            <span class="duration-badge">${shot.duration}s</span>
            ${ignored ? '<span class="ignored-flag">不參與合併</span>' : ''}
            ${flagged ? '<span class="flagged-flag">有瑕疵</span>' : ''}
          </div>
          ${videoBody}
        </section>

        <section class="shot-block shot-music-block" data-block="music">
          <div class="shot-block-head">
            <span class="shot-block-title">音樂</span>
            ${editingMusic ? '' : `
              <div class="shot-block-actions">
                <button type="button" class="btn ghost mini" data-action="edit" data-kind="shot-music" data-id="${esc(shot.id)}"
                  title="編輯這個分鏡的音樂提示詞與音樂長度">編輯</button>
              </div>`}
          </div>
          ${musicBody}
        </section>
      </div>
    </article>
  `;
}

function renderMergeBanner(merge) {
  if (!merge) return '';
  const mergedIds = merge.mergedShotIds.map((id) => `<span>${esc(id)}</span>`).join('');
  const skippedIds = merge.skippedShotIds.map((id) => `<span>${esc(id)}</span>`).join('');
  return `
    <section class="merge-banner ${merge.success ? 'ok' : 'warn'}">
      <div>
        <h3>${merge.success ? '合併完成' : '無法合併'}</h3>
        <p>${esc(merge.message || '')}</p>
        ${mergedIds ? `<div class="merge-ids">已合併 ${mergedIds}</div>` : ''}
        ${skippedIds ? `<div class="merge-ids">已跳過 ${skippedIds}</div>` : ''}
      </div>
      <div class="merge-side">
        ${merge.outputUrl ? `<video class="merge-video" src="${esc(merge.outputUrl)}" controls playsinline></video>` : ''}
        ${merge.outputUrl ? `<a class="btn ghost" href="${esc(merge.outputUrl)}" target="_blank" rel="noopener">開啟影片</a>` : ''}
        ${merge.subtitleFile ? `<span class="muted" style="font-size:11px">字幕：${esc(merge.subtitleFile)}</span>` : ''}
        <button type="button" class="btn ghost" data-action="dismiss-merge">關閉</button>
      </div>
    </section>
  `;
}

/** 分頁按鈕：常按，直接放在工具列上，不收進下拉選單。 */
function renderTabButtons() {
  return TABS.map((tab) => `
    <button type="button" class="tab-btn ${state.tab === tab ? 'active' : ''}" data-action="switch-tab" data-tab="${tab}">
      ${esc(TAB_LABELS[tab])}
    </button>`).join('');
}

/**
 * 合併轉場選單：效果 + 長度。
 * 效果清單來自後端（workspace/lib/transitions.mjs），所以新增效果時這裡不用改。
 */
function renderMergeTransitionField(busy) {
  const list = state.mergeTransitions?.list || [];
  const current = state.mergeForm.transition;
  const option = list.find((item) => item.id === current) || null;
  const loading = !state.mergeTransitions;
  const disabled = busy || !list.length;

  const options = list.length
    ? list.map((item) => `
        <option value="${esc(item.id)}" ${item.id === current ? 'selected' : ''}>${esc(item.label)}</option>`).join('')
    : `<option value="${esc(current)}" selected>${loading ? '讀取中…' : '無可用效果'}</option>`;

  const seconds = state.mergeForm.seconds ?? option?.defaultDuration ?? 0;
  const showSeconds = Boolean(option) && option.id !== 'none';
  // 不吃片長的效果（overlapSec = 0）要講清楚，使用者才知道字幕時間軸不會被推移。
  const keepsLength = option ? Number(option.overlapSec) === 0 : true;
  const hint = !option || option.id === 'none'
    ? '硬切，接縫不做處理'
    : `每個接縫 ${seconds}s，${keepsLength ? '總長不變（字幕時間軸不動）' : '每個接縫會縮短片長（字幕時間軸自動跟著位移）'}`;

  return `
    <span class="toolbar-field" title="${esc(hint)}">
      <span class="toolbar-field-label">轉場</span>
      <select data-role="merge-transition" ${disabled ? 'disabled' : ''}
        aria-label="合併轉場效果">
        ${options}
      </select>
    </span>
    ${showSeconds ? `
      <span class="toolbar-field" title="轉場長度（秒）；太長會自動被限制在單段長度的一半以內">
        <input type="number" data-role="merge-seconds" value="${seconds}"
          min="${MERGE_SECONDS_RANGE.min}" max="${MERGE_SECONDS_RANGE.max}" step="0.05"
          ${busy ? 'disabled' : ''} aria-label="轉場長度（秒）">
        <span class="toolbar-field-unit">秒</span>
      </span>` : ''}
  `;
}

/** 背景查詢可用的轉場效果；只讀工具輸出的註冊表，不會動到任何影片。 */
async function loadMergeTransitions({ force = false } = {}) {
  if (state.mergeTransitions?.list?.length && !force) return;
  try {
    const data = await gql(Q_MERGE_TRANSITIONS);
    const list = Array.isArray(data?.mergeTransitions) ? data.mergeTransitions : [];
    state.mergeTransitions = {
      list,
      error: list.length ? null : '後端沒有回傳任何轉場效果',
    };
  } catch (error) {
    state.mergeTransitions = {
      list: [{ id: 'none', label: '硬切（不處理接縫）', defaultDuration: 0, overlapSec: 0 }],
      error: error.message || String(error),
    };
  }

  // 存下來的效果可能已經被移除（或 config 換了預設值），退回清單第一個。
  const list = state.mergeTransitions.list;
  if (list.length && !list.some((item) => item.id === state.mergeForm.transition)) {
    setMergeTransition(list[0].id, { rerender: false });
  }
  if (state.project) renderProject();
}

/** 選了哪個轉場：寫回 state + localStorage，重繪是為了顯示／隱藏長度欄。 */
function setMergeTransition(id, { rerender = true } = {}) {
  const next = String(id || 'none');
  if (next === state.mergeForm.transition) return;
  state.mergeForm = { ...state.mergeForm, transition: next };
  localStorage.setItem(MERGE_TRANSITION_KEY, next);
  if (rerender) renderProject();
}

/** 轉場長度：夾在合理範圍內，留空則回到該效果的預設值。 */
function setMergeSeconds(value) {
  const raw = String(value ?? '').trim();
  if (!raw) {
    state.mergeForm = { ...state.mergeForm, seconds: null };
    localStorage.removeItem(MERGE_SECONDS_KEY);
    renderProject();
    return;
  }
  const parsed = Number(raw);
  const option = (state.mergeTransitions?.list || []).find((item) => item.id === state.mergeForm.transition);
  const fallback = option?.defaultDuration > 0 ? option.defaultDuration : 0.25;
  const clamped = Number.isFinite(parsed)
    ? Math.min(MERGE_SECONDS_RANGE.max, Math.max(MERGE_SECONDS_RANGE.min, parsed))
    : fallback;
  state.mergeForm = { ...state.mergeForm, seconds: clamped };
  localStorage.setItem(MERGE_SECONDS_KEY, String(clamped));
  renderProject();
}

/** 送給後端的轉場參數；硬切時完全不帶，讓後端走無損 concat。 */
function mergeTransitionPayload() {
  const { transition, seconds } = state.mergeForm;
  if (!transition || transition === 'none') return {};
  const payload = { transition };
  if (Number.isFinite(Number(seconds)) && Number(seconds) > 0) payload.transitionSeconds = Number(seconds);
  return payload;
}

/**
 * 專案工具列：把所有動作收在同一列。
 * 常按的（分頁、校正時長、轉場、合併影片）直接顯示，其餘依性質分組進下拉選單。
 */
function renderToolbar({ mergeBusy, batchBusy, durationBusy, autoBusy }) {
  const open = state.menu;
  const menuClass = (name) => `menu ${open === name ? 'open' : ''}`;
  const expanded = (name) => (open === name ? 'true' : 'false');

  return `
    <nav class="toolbar" aria-label="專案工具列">
      <div class="toolbar-tabs">${renderTabButtons()}</div>

      <span class="toolbar-sep" aria-hidden="true"></span>

      <button type="button" class="btn ghost" data-action="sync-durations" ${durationBusy || mergeBusy || batchBusy ? 'disabled' : ''}
        title="依台詞字數重算每個分鏡的 duration，會改寫劇本 JSON">
        ${durationBusy ? '校正中…' : '校正時長'}
      </button>

      ${renderMergeTransitionField(mergeBusy || batchBusy)}

      <button type="button" class="btn primary" data-action="merge" ${mergeBusy || batchBusy ? 'disabled' : ''}>
        ${mergeBusy ? '合併中…' : '合併影片'}
      </button>

      <span class="toolbar-sep" aria-hidden="true"></span>

      <div class="${menuClass('project')}">
        <button type="button" class="btn ghost menu-toggle" data-action="toggle-menu" data-menu="project"
          aria-haspopup="true" aria-expanded="${expanded('project')}">專案 ▾</button>
        <div class="menu-panel" role="menu">
          <div class="menu-panel-inner">
            <button type="button" class="menu-item" role="menuitem" data-action="reload">重新載入專案</button>
            <button type="button" class="menu-item" role="menuitem" data-action="auto-select"
              ${autoBusy || mergeBusy || batchBusy ? 'disabled' : ''}
              title="把目錄中已有、但尚未選用的檔案補選為最新版本">
              ${autoBusy ? '選用中…' : '全部選用最新版'}
            </button>
          </div>
        </div>
      </div>

      <div class="${menuClass('tools')}">
        <button type="button" class="btn ghost menu-toggle" data-action="toggle-menu" data-menu="tools"
          aria-haspopup="true" aria-expanded="${expanded('tools')}">工具 ▾</button>
        <div class="menu-panel" role="menu">
          <div class="menu-panel-inner">
            <button type="button" class="menu-item" role="menuitem" data-action="open-graphiql">GraphiQL</button>
          </div>
        </div>
      </div>
    </nav>
  `;
}

function generationSizeValue(generation = {}) {
  const width = Number(generation.width) || DEFAULT_VIDEO_SIZE.width;
  const height = Number(generation.height) || DEFAULT_VIDEO_SIZE.height;
  return `${width}x${height}`;
}

/** 專案目前勾選的引用類型；未設定時退回預設（character + audio）。 */
function generationRefTypes(generation = {}) {
  const stored = Array.isArray(generation.refTypes)
    ? generation.refTypes.map((value) => String(value).toLowerCase()).filter(Boolean)
    : [];
  return stored.length ? stored : [...DEFAULT_REF_TYPES];
}

/**
 * 預覽模式使用的尺寸：沿用目前選擇的直式／橫式，取該方向面積最小的選項。
 * 與後端 metadataService.previewVideoSize 同一套規則（直式 352×608、橫式 608×352）。
 */
function previewSizeFor(generation = {}) {
  const width = Number(generation.width) || DEFAULT_VIDEO_SIZE.width;
  const height = Number(generation.height) || DEFAULT_VIDEO_SIZE.height;
  const landscape = width > height;
  const pool = VIDEO_SIZE_OPTIONS.filter((item) => (item.width > item.height) === landscape);
  const candidates = pool.length ? pool : VIDEO_SIZE_OPTIONS;
  return candidates.reduce((best, item) => (
    item.width * item.height < best.width * best.height ? item : best
  ), candidates[0]);
}

/** 分鏡 tab 上方的生成設定：尺寸、turbo 與引用類型；變更就寫回專案 metadata。 */
function renderGenerationSettings(metadata) {
  const generation = metadata.generation || {};
  const currentSize = generationSizeValue(generation);
  const turbo = generation.turbo !== false;
  const enabledTypes = generationRefTypes(generation);
  const busy = isBusy('generation');
  const options = VIDEO_SIZE_OPTIONS.map((item) => {
    const value = `${item.width}x${item.height}`;
    const selected = value === currentSize ? ' selected' : '';
    return `<option value="${value}"${selected}>${item.width}×${item.height}（${item.orientation}）</option>`;
  }).join('');
  const typeChecks = REF_TYPE_OPTIONS.map((item) => {
    const checked = enabledTypes.includes(item.value) ? ' checked' : '';
    return `
      <label class="gen-check" title="${esc(item.hint)}（只影響 r2v 生成時送出的參考）">
        <input type="checkbox" data-role="gen-ref-type" value="${esc(item.value)}"${checked} ${busy ? 'disabled' : ''}>
        <span>${esc(item.label)}</span>
      </label>`;
  }).join('');
  return `
    <div class="generation-bar">
      <label class="gen-field">
        <span>生成尺寸</span>
        <select data-role="gen-size" ${busy ? 'disabled' : ''}>${options}</select>
      </label>
      <label class="gen-switch" title="生成時加上 --turbo，速度較快但畫質可能不同">
        <input type="checkbox" data-role="gen-turbo" ${turbo ? 'checked' : ''} ${busy ? 'disabled' : ''}>
        <span>使用 turbo</span>
      </label>
      <div class="gen-field gen-ref-types" title="只把勾選類型的參考（ref_ids）送進影片生成；未勾選的參考會被略過">
        <span>引用類型</span>
        <div class="gen-ref-type-list">${typeChecks}</div>
      </div>
      <span class="hint">只影響之後生成的分鏡；已生成的影片不受影響${busy ? '（儲存中…）' : ''}</span>
    </div>
  `;
}

/**
 * 專案目前生效的參考圖模型：metadata 的值優先；空字串代表沿用 config 預設
 * （後端在 refModels.defaultModel 提供），兩者都沒有時回空字串。
 */
function refModelValue(metadata) {
  const stored = String(metadata?.generation?.refModel || '').trim();
  return stored || String(state.refModels?.defaultModel || '').trim();
}

function renderRefModelBar(metadata) {
  if (state.refModels === null && !state.refModelsLoading) loadRefModels();
  const current = refModelValue(metadata);
  const models = [...(state.refModels?.models || [])];
  // metadata 指定的模型可能已不在 ComfyUI 上；仍保留在清單裡讓使用者看得到目前值。
  if (current && !models.includes(current)) models.unshift(current);
  const busy = isBusy('generation');
  const loading = state.refModelsLoading && !models.length;
  const options = models.length
    ? models.map((model) => `<option value="${esc(model)}"${model === current ? ' selected' : ''}>${esc(model)}</option>`).join('')
    : '<option value="">（讀取模型清單中…）</option>';
  const hint = state.refModels?.error
    ? `讀取 ComfyUI 模型清單失敗：${state.refModels.error}`
    : '只影響之後生成的參考圖（單筆與「生成全部」）；已生成的圖片不受影響';
  return `
    <div class="generation-bar ref-model-bar">
      <label class="gen-field">
        <span>參考圖模型</span>
        <select data-role="gen-ref-model" ${busy || loading ? 'disabled' : ''}>${options}</select>
      </label>
      <button type="button" class="btn ghost mini" data-action="reload-ref-models"
        ${busy || state.refModelsLoading ? 'disabled' : ''}>${state.refModelsLoading ? '讀取中…' : '重新整理模型'}</button>
      <span class="hint">${esc(hint)}</span>
    </div>
  `;
}

/** 背景查詢後端的參考圖模型清單；只讀 ComfyUI /object_info，不會送出工作。 */
async function loadRefModels({ force = false } = {}) {
  if (state.refModelsLoading || (state.refModels && !force)) return;
  state.refModelsLoading = true;
  if (state.tab === 'refs') renderProject();
  try {
    const data = await gql(Q_REF_MODELS);
    state.refModels = data.refModels
      ? {
          models: Array.isArray(data.refModels.models) ? data.refModels.models : [],
          defaultModel: data.refModels.defaultModel || '',
          error: data.refModels.error || null,
          url: data.refModels.url || null,
        }
      : { models: [], defaultModel: '', error: '後端沒有回傳模型清單', url: null };
  } catch (error) {
    state.refModels = { models: [], defaultModel: '', error: error.message || String(error), url: null };
  } finally {
    state.refModelsLoading = false;
    if (state.tab === 'refs') renderProject();
  }
}

function projectOptionLabel(project) {
  const name = String(project.name || '').trim();
  return name ? `${name}（${project.key}）` : project.key;
}

/** 專案連結列（1 對多）：可逐一新增／移除目標；同步會覆蓋全部已連結專案。 */
function renderProjectLinkBar(project) {
  const links = project?.data?.metadata?.links || [];
  const busy = isBusy('project-link');
  const linkedKeys = new Set(links.map((link) => link.targetKey));
  const others = state.projects.filter((item) => item.key !== project.key && !linkedKeys.has(item.key));
  const options = ['<option value="">選擇要連結的專案…</option>'];

  for (const item of others) {
    options.push(`<option value="${esc(item.key)}">${esc(projectOptionLabel(item))}</option>`);
  }

  const status = links.length
    ? `<span class="link-status on">已連結 <strong>${links.length}</strong> 個專案</span>`
    : '<span class="link-status">未連結</span>';

  const chips = links.length
    ? `<span class="link-chips">${links.map((link) => {
      const label = link.targetName || link.targetKey;
      const warn = link.targetExists ? '' : '<span class="link-warn" title="目標不存在">！</span>';
      return `<span class="link-chip" title="${esc(link.targetKey)}">${warn}`
        + `<span class="link-chip-name">${esc(label)}</span>`
        + `<button type="button" class="link-chip-sync" data-action="sync-project-link" data-target="${esc(link.targetKey)}"`
        + ` title="用目前專案的劇本 JSON 覆蓋這個目標" ${busy || !link.targetExists ? 'disabled' : ''}>同步提示詞</button>`
        + `<button type="button" class="link-chip-x" data-action="remove-project-link" data-target="${esc(link.targetKey)}"`
        + ` title="移除這個連結" aria-label="移除連結" ${busy ? 'disabled' : ''}>×</button></span>`;
    }).join('')}</span>`
    : '';

  return `
    <div class="link-bar">
      <span class="link-label">專案連結</span>
      ${status}
      ${chips}
      <select data-role="link-target" ${busy || !others.length ? 'disabled' : ''}>${options.join('')}</select>
      <button type="button" class="btn ghost mini" data-action="set-project-link" ${busy || !others.length ? 'disabled' : ''}>
        新增連結
      </button>
      ${links.length ? `
        <button type="button" class="btn ghost mini" data-action="clear-project-links" ${busy ? 'disabled' : ''}>全部解除</button>
      ` : ''}
      <span class="hint">A → B（可多個 B）：每個目標都有自己的「同步提示詞」按鈕，只覆蓋該目標的劇本 JSON；各目標的生成尺寸、metadata 與既有影片不受影響</span>
    </div>
  `;
}

function renderShotsTab(project, refAssetMap, videoAssetMap, metadata, batchBusy, musicAssetMap = new Map()) {
  const { data } = project;
  const shotBatch = state.batch?.kind === 'shot' ? state.batch : null;
  const shotBatchLabel = shotBatch && !shotBatch.finished ? `下載中 ${shotBatch.processed}/${shotBatch.total}` : '生成全部';
  const shotCards = data.shots.map((shot, index) => renderShotCard(
    shot,
    videoAssetMap.get(shot.id),
    metadata,
    refAssetMap,
    index,
    data.shots.length,
    musicAssetMap.get(shot.id),
  )).join('');
  return `
    <section class="section">
      <div class="section-head">
        <h3>分鏡</h3>
        <span class="count">${data.shots.length}</span>
        <button type="button" class="btn ghost mini" data-action="generate-all-shots"
          ${batchBusy || !data.shots.length ? 'disabled' : ''}
          title="投稿所有未忽略分鏡，背景服務自動下載結果">${esc(shotBatchLabel)}</button>
        <button type="button" class="btn ghost mini" data-action="download-all-videos"
          ${batchBusy || isBusy('video:download-all') || !data.shots.length ? 'disabled' : ''}
          title="對 render_jobs.json 內所有分鏡重跑一次下載，忽略既有檔案與先前失敗紀錄">
          ${isBusy('video:download-all') ? '下載中…' : '強制下載全部影片'}
        </button>
        <button type="button" class="btn ghost mini" data-action="reset-video-jobs"
          ${isBusy('video:reset') || !data.shots.length ? 'disabled' : ''}
          title="把 render_jobs.json 內所有分鏡標記為 ready 並清除 prompt_id，之後不再被背景下載或頁面載入偵測（不取消 ComfyUI 工作，也不刪除已下載影片）">
          ${isBusy('video:reset') ? '清除中…' : '清除待下載狀態'}
        </button>
        <span class="hint">勾選「忽略合併」的分鏡會保留檔案，但不會進入最終影片，批次生成也會跳過；分鏡卡片的 ↑／↓ 可調整順序（會改寫劇本 shots 陣列）</span>
      </div>
      ${renderGenerationSettings(metadata)}
      <div class="card-grid">
        ${shotCards || '<div class="empty-note">這個專案沒有 shots。</div>'}
      </div>
    </section>
  `;
}

function renderRefsTab(project, refAssetMap, metadata, batchBusy) {
  const { data } = project;
  const refBatch = state.batch?.kind === 'ref' ? state.batch : null;
  const refBatchLabel = refBatch && !refBatch.finished ? '工具批次生成中…' : '生成全部';
  const refCards = data.references.map((reference) => renderRefCard(reference, refAssetMap.get(reference.id), metadata)).join('');
  return `
    <section class="section">
      <div class="section-head">
        <h3>參考圖／音訊</h3>
        <span class="count">${data.references.length}</span>
        <button type="button" class="btn ghost mini" data-action="generate-all-refs"
          ${batchBusy || !data.references.length ? 'disabled' : ''}
          title="一次呼叫 workspace/tools/generate_refs_from_json.mjs 生成全部參考（audio 類型會自動改用 t2v_prompt_to_audio.mjs 產生參考音訊）">${esc(refBatchLabel)}</button>
        <span class="hint">工具會自動使用最新版本；點擊版本才會寫入 metadata 記錄選用</span>
      </div>
      ${renderRefModelBar(metadata)}
      <div class="card-grid ref-grid">
        ${refCards || '<div class="empty-note">這個專案沒有 references。</div>'}
      </div>
    </section>
  `;
}

function renderProjectInfoSection() {
  const info = projectInfoValues();
  const titlePreview = info.name.trim() || fileBaseName(state.project?.key) || '';
  const dirty = Boolean(state.infoDraft);
  return `
    <section class="section" id="project-info-section">
      <div class="section-head">
        <h3>專案資訊</h3>
        <span class="hint">名稱同時是左側大標與上傳標題；留空時列表顯示 key、上傳標題用檔名。簡介會自動帶入 YouTube 說明。</span>
      </div>
      <div class="project-info-panel">
        <label class="edit-field"><span>專案名稱（可留空，最多 100 字）</span>
          <input type="text" data-role="project-name" maxlength="100" value="${esc(info.name)}" placeholder="例如：雨夜的偵探">
        </label>
        <label class="edit-field"><span>視頻簡介</span>
          <textarea data-role="project-description" rows="4" spellcheck="false" placeholder="上傳 YouTube 時自動帶入">${esc(info.description)}</textarea>
        </label>
        <div class="info-actions">
          <button type="button" class="btn primary" data-action="save-project-info" ${isBusy('project-info') ? 'disabled' : ''}>${isBusy('project-info') ? '儲存中…' : '儲存專案資訊'}</button>
          <span class="hint">上傳標題：${esc(titlePreview || '（檔名）')}</span>
          ${dirty ? '<span class="hint">有未儲存的修改</span>' : ''}
        </div>
      </div>
    </section>
  `;
}

function renderPublishTab() {
  return `
    ${renderProjectInfoSection()}

    <section class="section" id="burn-section">
      <div class="section-head">
        <h3>字幕／音樂燒錄</h3>
        <span class="hint">把 SRT 燒成硬字幕、把音樂時間段混進音軌；副檔名 <code>.subtitled</code>、<code>.music</code>，兩者都有為 <code>.subtitled.music</code>；不需要登入平台</span>
      </div>
      ${renderBurnPanel()}
    </section>

    <section class="section" id="upload-section">
      <div class="section-head">
        <h3>合併成果物／YouTube 上傳</h3>
        <span class="count">${(state.artifacts.videos?.length || 0) + (state.artifacts.subtitles?.length || 0)}</span>
        <span class="hint">${googleUploadReady() ? '勾選影片與字幕即可上傳；標題與簡介取自上方「專案資訊」' : '需先登入並授權 YouTube 字幕權限'}</span>
      </div>
      ${renderUploadPanel()}
    </section>

    <section class="section" id="tiktok-section">
      <div class="section-head">
        <h3>TikTok 上傳</h3>
        <span class="hint">${tiktokUploadReady() ? '選擇合併影片，編輯標題與隱私後直接發布' : '需先準備有效的 TikTok token（tiktok-token.json）'}</span>
      </div>
      ${renderTikTokPanel()}
    </section>
  `;
}

function renderJsonTab() {
  if (!state.raw) {
    return `
      <section class="section">
        <div class="section-head">
          <h3>Raw JSON</h3>
          <span class="hint">直接編輯／下載後台劇本 JSON</span>
        </div>
        <div class="empty-note">
          <button type="button" class="btn primary" data-action="open-raw">載入 Raw JSON</button>
        </div>
      </section>
    `;
  }
  return renderRawPanel();
}

function renderProject() {
  if (state.view === 'completed' || state.view === 'merge') return;
  if (!state.project) {
    renderEmptyState('選擇一個專案', '左側會列出 rootDir 第一層子資料夾中，符合 references / shots 格式的劇本 JSON。');
    return;
  }

  emptyView.classList.add('hidden');
  completedView.classList.add('hidden');
  mergeView.classList.add('hidden');
  projectView.classList.remove('hidden');

  const { key, data, assets } = state.project;
  const metadata = data.metadata;
  const customName = String(metadata.name || '').trim();
  const displayName = projectDisplayName(state.project);
  const refAssetMap = new Map(assets.refs.map((asset) => [asset.refId, asset]));
  const videoAssetMap = new Map(assets.videos.map((asset) => [asset.shotId, asset]));
  const musicAssetMap = new Map((assets.music || []).map((asset) => [asset.shotId, asset]));
  const mergeBusy = isBusy('merge');
  const autoBusy = isBusy('auto-select');
  const durationBusy = isBusy('sync-durations');
  const batchBusy = batchIsRunning();
  const tab = TABS.includes(state.tab) ? state.tab : DEFAULT_TAB;

  let tabContent = '';
  if (tab === 'refs') tabContent = renderRefsTab(state.project, refAssetMap, metadata, batchBusy);
  else if (tab === 'publish') tabContent = renderPublishTab();
  else if (tab === 'json') tabContent = renderJsonTab();
  else tabContent = renderShotsTab(state.project, refAssetMap, videoAssetMap, metadata, batchBusy, musicAssetMap);

  projectView.innerHTML = `
    <header class="project-header">
      <div>
        <div class="crumb">${customName ? esc(key) : '專案'}</div>
        <h2>${esc(displayName)}</h2>
        <div class="meta-row">
          <span class="pill">${data.references.length} 參考圖</span>
          <span class="pill">${data.shots.length} 分鏡</span>
          <span class="pill">metadata：${esc(formatDate(metadata.updatedAt))}</span>
          ${metadata.ignoredVideos.length ? `<span class="pill">忽略 ${metadata.ignoredVideos.length} 個</span>` : ''}
          ${metadata.flaggedShots?.length ? `<span class="pill danger">瑕疵 ${metadata.flaggedShots.length} 個</span>` : ''}
        </div>
      </div>
    </header>

    ${renderToolbar({ mergeBusy, batchBusy, durationBusy, autoBusy })}
    ${renderProjectLinkBar(state.project)}
    ${renderBatchBanner(state.batch)}
    ${renderMergeBanner(state.merge)}

    ${tabContent}
    ${renderItemRawModal()}
  `;
}

/* ---------- Actions ---------- */

function resetProjectViewState() {
  state.menu = null;
  state.merge = null;
  state.editing = null;
  state.batch = null;
  state.raw = null;
  state.itemRaw = null;
  state.infoDraft = null;
  state.artifacts = { videos: [], subtitles: [], musicTimelines: [] };
  state.uploadOpen = false;
  state.uploadResult = null;
  state.uploadForm = null;
  state.tiktokBusy = false;
  state.tiktokResult = null;
  state.tiktokForm = null;
  state.burnBusy = false;
  state.burnResult = null;
  state.burnForm = null;
  if (state.tiktokPollTimer) clearTimeout(state.tiktokPollTimer);
  state.tiktokPollTimer = null;
}

async function openProject(key, { syncRoute = true, force = false } = {}) {
  if (!key) return;
  if (!force && state.key === key && state.project?.key === key) {
    if (syncRoute) navigate({ project: key, tab: state.tab }, { replace: true });
    return;
  }

  if (syncRoute) {
    navigate({ project: key, tab: state.tab });
    // hashchange 會觸發實際載入；若 hash 沒變（同 key）則繼續往下載。
    const route = parseRoute();
    if (route.project === key && location.hash === buildHash({ project: key, tab: state.tab, view: 'project' })) {
      // 可能是同 hash（不會觸發 hashchange），仍需載入。
    } else {
      return;
    }
  }

  await loadProject(key);
}

async function loadProject(key) {
  const token = ++routeToken;
  state.key = key;
  state.view = 'project';
  localStorage.setItem('nve.projectKey', key);
  resetProjectViewState();
  renderProjectList();

  emptyView.classList.add('hidden');
  completedView.classList.add('hidden');
  mergeView.classList.add('hidden');
  projectView.classList.remove('hidden');
  projectView.innerHTML = '<div class="loading">載入專案…</div>';

  try {
    const [data, artifacts] = await Promise.all([
      gql(Q_PROJECT, { key }),
      gql(Q_PROJECT_ARTIFACTS, { key }).catch(() => null),
    ]);
    if (token !== routeToken) return;
    if (!data.project) throw new Error(`找不到專案：${key}`);
    state.project = data.project;
    state.artifacts = artifacts?.projectArtifacts || { videos: [], subtitles: [], musicTimelines: [] };
    state.uploadForm = youtubeFormForProject(state.project);
    state.tiktokForm = tiktokFormForProject(state.project);
    renderProject();
    await maybeResumeVideoBatch();
  } catch (error) {
    if (token !== routeToken) return;
    state.project = null;
    renderEmptyState('載入失敗', error.message);
    showToast(error.message, 'error');
  }
}

async function refreshProject({ keepMerge = false } = {}) {
  if (!state.key) return;
  const key = state.key;
  const [data, artifacts] = await Promise.all([
    gql(Q_PROJECT, { key }),
    gql(Q_PROJECT_ARTIFACTS, { key }).catch(() => null),
  ]);
  if (key !== state.key) return;
  if (!data.project) throw new Error('找不到專案');
  state.project = data.project;
  state.artifacts = artifacts?.projectArtifacts || { videos: [], subtitles: [] };
  if (!state.uploadForm) state.uploadForm = youtubeFormForProject(state.project);
  if (!state.tiktokForm) state.tiktokForm = tiktokFormForProject(state.project);
  if (!keepMerge) state.merge = null;
  renderProject();
}

async function generateAsset(kind, id) {
  const busyKey = `${kind}:${id}`;
  if (!state.project || isBusy(busyKey)) return;
  const realMode = state.health?.useMock === false;
  if (kind === 'shot' && realMode && batchIsRunning()) {
    showToast('已有影片投稿正在追蹤，請先等它結束或停止追蹤。', 'error');
    return;
  }
  state.busy.add(busyKey);
  renderProject();

  try {
    if (kind === 'ref') {
      const data = await gql(M_GENERATE_REF, { projectKey: state.project.key, refId: id });
      showToast(data.generateRefImage.message || '已生成參考圖', 'ok');
    } else if (realMode) {
      // 真實模式：單鏡也走投稿 + 背景下載 + 狀態輪詢，不讓 HTTP 等到 ComfyUI 算完。
      await submitSingleShotVideo(id);
    } else {
      const data = await gql(M_GENERATE_VIDEO, { projectKey: state.project.key, shotId: id });
      showToast(data.generateShotVideo.message || '已生成影片', 'ok');
    }
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

async function generateShotMusic(shotId) {
  if (!state.project) return;
  const busyKey = `music:${shotId}`;
  if (isBusy(busyKey)) return;
  state.busy.add(busyKey);
  renderProject();

  try {
    const data = await gql(M_GENERATE_MUSIC, { projectKey: state.project.key, shotId });
    showToast(data?.generateShotMusic?.message || `已生成音樂：${shotId}`, 'ok');
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

async function selectAsset(kind, id, fileName) {
  if (!state.project) return;
  const busyKey = `select:${kind}:${id}`;
  if (isBusy(busyKey)) return;
  state.busy.add(busyKey);
  renderProject();

  try {
    if (kind === 'ref') {
      const data = await gql(M_SELECT_REF, { projectKey: state.project.key, refId: id, fileName });
      showToast(`已選用參考圖：${data.selectRefImage.selectedFile}`, 'ok');
    } else {
      const data = await gql(M_SELECT_VIDEO, { projectKey: state.project.key, shotId: id, fileName });
      showToast(`已選用影片：${data.selectShotVideo.selectedFile}`, 'ok');
    }
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

async function toggleFlag(shotId, flagged) {
  if (!state.project) return;
  const busyKey = `flag:${shotId}`;
  if (isBusy(busyKey)) return;
  state.busy.add(busyKey);
  renderProject();

  try {
    await gql(M_TOGGLE_FLAG, { projectKey: state.project.key, shotId, flagged });
    showToast(flagged ? `已標記瑕疵：${shotId}` : `已取消瑕疵標記：${shotId}`, 'ok');
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

async function toggleIgnore(shotId, ignored) {
  if (!state.project) return;
  const busyKey = `ignore:${shotId}`;
  if (isBusy(busyKey)) return;
  state.busy.add(busyKey);
  renderProject();

  try {
    await gql(M_TOGGLE_IGNORE, { projectKey: state.project.key, shotId, ignored });
    showToast(ignored ? `已忽略分鏡：${shotId}` : `已恢復分鏡：${shotId}`, 'ok');
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

/** 切換分鏡的預覽模式（寫回劇本 JSON 的 shots[].preview）。 */
async function togglePreview(shotId, preview) {
  if (!state.project) return;
  const busyKey = `preview:${shotId}`;
  if (isBusy(busyKey)) return;
  state.busy.add(busyKey);
  renderProject();

  try {
    const data = await gql(M_UPDATE_SHOT, { projectKey: state.project.key, shotId, preview });
    if (preview) {
      const size = previewSizeFor(state.project.data?.metadata?.generation);
      showToast(`已開啟預覽模式：${shotId}（生成時使用 ${size.width}×${size.height}＋ turbo，忽略生成設定）`, 'ok');
    } else {
      showToast(data?.updateShot?.message || `已關閉預覽模式：${shotId}`, 'ok');
    }
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
    renderProject();
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

async function moveShot(shotId, direction) {
  if (!state.project) return;
  const busyKey = `move:${shotId}`;
  if (isBusy(busyKey)) return;
  state.busy.add(busyKey);
  renderProject();

  try {
    const data = await gql(M_MOVE_SHOT, { projectKey: state.project.key, shotId, direction });
    const fallback = direction === 'up' ? `已將 ${shotId} 前移` : `已將 ${shotId} 後移`;
    showToast(data?.moveShot?.message || fallback, 'ok');
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

async function saveProjectInfo() {
  if (!state.project || isBusy('project-info')) return;
  const panel = document.querySelector('.project-info-panel');
  const name = panel?.querySelector('[data-role="project-name"]')?.value ?? '';
  const description = panel?.querySelector('[data-role="project-description"]')?.value ?? '';

  state.busy.add('project-info');
  renderProject();
  try {
    const data = await gql(M_UPDATE_PROJECT_INFO, {
      projectKey: state.project.key,
      name,
      description,
    });
    state.infoDraft = null;
    showToast(data.updateProjectInfo.message || '已更新專案資訊', 'ok');
    await refreshProject({ keepMerge: true });
    // 左側列表的名稱／排序會跟著變。
    await loadProjects();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete('project-info');
    renderProject();
  }
}

async function saveGenerationSettings() {
  if (!state.project || isBusy('generation')) return;
  const bar = document.querySelector('.generation-bar');
  const sizeValue = bar?.querySelector('[data-role="gen-size"]')?.value || '';
  const [width, height] = sizeValue.split('x').map((value) => Number(value));
  const turboInput = bar?.querySelector('[data-role="gen-turbo"]');
  if (!Number.isFinite(width) || !Number.isFinite(height) || !turboInput) return;
  const refTypes = [...(bar?.querySelectorAll('[data-role="gen-ref-type"]') || [])]
    .filter((input) => input.checked)
    .map((input) => input.value);
  if (!refTypes.length) {
    showToast('至少要勾選一種引用類型（character / env / audio）', 'error');
    renderProject();
    return;
  }

  state.busy.add('generation');
  renderProject();
  try {
    const data = await gql(M_UPDATE_GENERATION, {
      projectKey: state.project.key,
      width,
      height,
      turbo: Boolean(turboInput.checked),
      refTypes,
    });
    showToast(data.updateGenerationSettings.message || '已儲存生成設定', 'ok');
    await refreshProject({ keepMerge: true });
  } catch (error) {
    showToast(error.message, 'error');
    // 失敗時重繪，把 UI 還原成 metadata 現值。
    renderProject();
  } finally {
    state.busy.delete('generation');
    renderProject();
  }
}

async function saveRefModel(model) {
  if (!state.project || isBusy('generation')) return;
  state.busy.add('generation');
  renderProject();
  try {
    const data = await gql(M_UPDATE_GENERATION, {
      projectKey: state.project.key,
      refModel: model,
    });
    showToast(data.updateGenerationSettings.message || '已儲存參考圖模型', 'ok');
    await refreshProject({ keepMerge: true });
  } catch (error) {
    showToast(error.message, 'error');
    // 失敗時重繪，把 UI 還原成 metadata 現值。
    renderProject();
  } finally {
    state.busy.delete('generation');
    renderProject();
  }
}

async function createProject() {
  if (isBusy('create-project')) return;
  const folder = state.health?.newProjectDir || 'default_story';
  const input = window.prompt(`在 ${folder}/ 建立新專案\n請輸入檔名（可省略 .json）：`, 'new_story');
  if (input === null) return;

  const fileName = input.trim();
  if (!fileName) {
    showToast('檔名不能是空的', 'error');
    return;
  }

  state.busy.add('create-project');
  const button = document.getElementById('create-project');
  if (button) {
    button.disabled = true;
    button.textContent = '建立中…';
  }
  try {
    const data = await gql(M_CREATE_PROJECT, { fileName });
    showToast(data.createProject.message || '已建立新專案', 'ok');
    await loadProjects();
    navigate({ view: 'project', project: data.createProject.projectKey, tab: 'json' });
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete('create-project');
    if (button) {
      button.disabled = false;
      button.textContent = '＋ 新增專案';
    }
  }
}

async function setProjectLinkFromSelect() {
  if (!state.project || isBusy('project-link')) return;
  const select = document.querySelector('[data-role="link-target"]');
  const targetKey = select?.value || '';
  if (!targetKey) {
    showToast('請先選擇要連結的專案', 'error');
    return;
  }
  if (targetKey === state.project.key) {
    showToast('不能連結到自己的專案', 'error');
    return;
  }

  state.busy.add('project-link');
  renderProject();
  try {
    const data = await gql(M_SET_PROJECT_LINK, { projectKey: state.project.key, targetKey });
    showToast(data.setProjectLink.message || '已新增專案連結', 'ok');
    await refreshProject({ keepMerge: true });
    await loadProjects();
  } catch (error) {
    showToast(error.message, 'error');
    renderProject();
  } finally {
    state.busy.delete('project-link');
    renderProject();
  }
}

async function removeProjectLink(targetKey) {
  if (!state.project || isBusy('project-link') || !targetKey) return;
  const link = (state.project.data.metadata.links || []).find((item) => item.targetKey === targetKey);
  const label = link
    ? (link.targetName ? `${link.targetName}（${link.targetKey}）` : link.targetKey)
    : targetKey;
  const ok = window.confirm(
    `確定要移除「${state.project.key}」→「${label}」的連結嗎？\n\n只會移除這個連結，不會刪除任何劇本或素材。`,
  );
  if (!ok) return;

  state.busy.add('project-link');
  renderProject();
  try {
    const data = await gql(M_REMOVE_PROJECT_LINK, { projectKey: state.project.key, targetKey });
    showToast(data.removeProjectLink.message || '已移除連結', 'ok');
    await refreshProject({ keepMerge: true });
    await loadProjects();
  } catch (error) {
    showToast(error.message, 'error');
    renderProject();
  } finally {
    state.busy.delete('project-link');
    renderProject();
  }
}

async function clearProjectLinks() {
  if (!state.project || isBusy('project-link')) return;
  const links = state.project.data.metadata.links || [];
  if (!links.length) return;
  const ok = window.confirm(
    `確定要解除「${state.project.key}」的全部 ${links.length} 個連結嗎？\n\n只會移除連結，不會刪除任何劇本或素材。`,
  );
  if (!ok) return;

  state.busy.add('project-link');
  renderProject();
  try {
    const data = await gql(M_CLEAR_PROJECT_LINKS, { projectKey: state.project.key });
    showToast(data.clearProjectLinks.message || '已解除全部連結', 'ok');
    await refreshProject({ keepMerge: true });
    await loadProjects();
  } catch (error) {
    showToast(error.message, 'error');
    renderProject();
  } finally {
    state.busy.delete('project-link');
    renderProject();
  }
}

async function syncProjectLink(targetKey) {
  if (!state.project || isBusy('project-link')) return;
  const allLinks = state.project.data.metadata.links || [];
  if (!allLinks.length) return;

  const only = typeof targetKey === 'string' ? targetKey.trim() : '';
  const links = only ? allLinks.filter((link) => link.targetKey === only) : allLinks;
  if (only && !links.length) {
    showToast('這個目標已不在連結清單中，請重新整理', 'error');
    return;
  }

  if (state.raw?.dirty) {
    showToast('Raw JSON 有尚未儲存的修改，請先儲存再同步提示詞', 'error');
    return;
  }

  const targetLabel = (link) => (link.targetName ? `${link.targetName}（${link.targetKey}）` : link.targetKey);
  const firstLine = only
    ? `即將用「${state.project.key}」的整份劇本 JSON 覆蓋「${targetLabel(links[0])}」`
      + `${links[0].targetExists ? '' : '（目前不存在，會同步失敗）'}。\n\n`
    : `即將用「${state.project.key}」的整份劇本 JSON 覆蓋以下 ${links.length} 個專案：\n\n`
      + `${links.map((link) => `• ${targetLabel(link)}${link.targetExists ? '' : '（不存在，會同步失敗）'}`).join('\n')}\n\n`;
  const ok = window.confirm(
    firstLine
    + `• ${only ? '該目標' : '各目標'}的參考圖、分鏡提示詞、順序與時長都會被來源內容取代\n`
    + `• ${only ? '該目標' : '各目標'}的專案名稱、生成尺寸、選用版本與已生成影片不會受影響\n\n`
    + `此操作會直接改寫${only ? '該目標' : '所有目標'}的劇本檔，確定要同步嗎？`,
  );
  if (!ok) return;

  state.busy.add('project-link');
  renderProject();
  try {
    const data = await gql(M_SYNC_PROJECT_LINK, {
      projectKey: state.project.key,
      targetKey: only || null,
    });
    const result = data.syncProjectLink;
    showToast(result.message || '已同步提示詞', result.syncedCount > 0 ? 'ok' : 'error');
    await refreshProject({ keepMerge: true });
    await loadProjects();
  } catch (error) {
    showToast(error.message, 'error');
    renderProject();
  } finally {
    state.busy.delete('project-link');
    renderProject();
  }
}

async function syncDurations() {
  if (!state.project || isBusy('sync-durations')) return;
  const ok = window.confirm(
    `會依台詞字數重算 duration 並改寫劇本 JSON：\n${state.project.key}\n\n（沒有台詞的分鏡維持原值）`,
  );
  if (!ok) return;

  state.busy.add('sync-durations');
  renderProject();

  try {
    const data = await gql(M_SYNC_DURATIONS, { projectKey: state.project.key, shotIds: null });
    showToast(data.syncDurations.message || '已校正時長', 'ok');
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete('sync-durations');
    renderProject();
  }
}

/** 只重算單一分鏡的 duration（依台詞字數），其餘分鏡維持原值。 */
async function syncShotDuration(shotId) {
  if (!state.project || isBusy(`duration:${shotId}`) || isBusy('sync-durations')) return;
  const busyKey = `duration:${shotId}`;
  state.busy.add(busyKey);
  renderProject();

  try {
    const data = await gql(M_SYNC_DURATIONS, { projectKey: state.project.key, shotIds: [shotId] });
    const result = data.syncDurations;
    showToast(result.message || `已校正 ${shotId} 時長`, 'ok');
    if (result.shots?.length) {
      // 用後端回傳的實際寫入值就地更新，避免多一次整份專案查詢。
      const durations = new Map(result.shots.map((shot) => [shot.id, shot.duration]));
      state.project.data.shots = state.project.data.shots.map((shot) => (
        durations.has(shot.id) ? { ...shot, duration: durations.get(shot.id) } : shot
      ));
    }
    await refreshProject({ keepMerge: true });
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

async function saveEdit(kind, id) {
  if (!state.project) return;
  const form = document.querySelector(`[data-edit="${kind}:${id}"]`);
  if (!form) return;

  let busyKey;
  let request;

  if (kind === 'shot-music') {
    const promptEl = form.querySelector('[data-field="music_prompt"]');
    const durationEl = form.querySelector('[data-field="music_duration"]');
    const volumeEl = form.querySelector('[data-field="music_volume"]');
    const musicPrompt = promptEl ? promptEl.value : '';
    const durationRaw = durationEl ? durationEl.value.trim() : '';
    const musicDuration = Number(durationRaw);
    if (durationRaw === '' || !Number.isFinite(musicDuration) || musicDuration < 0 || musicDuration > 360) {
      showToast('音樂長度必須是 0-360 的數字秒數', 'error');
      durationEl?.focus();
      return;
    }
    const volumeRaw = volumeEl ? volumeEl.value.trim() : '100';
    const volumePct = Number(volumeRaw);
    if (volumeRaw === '' || !Number.isFinite(volumePct) || volumePct < 0 || volumePct > 200) {
      showToast('音樂音量必須是 0-200 的百分比（100 = 跟隨全域）', 'error');
      volumeEl?.focus();
      return;
    }
    busyKey = `edit:${kind}:${id}`;
    request = () => gql(M_UPDATE_SHOT, {
      projectKey: state.project.key,
      shotId: id,
      musicPrompt,
      musicDuration,
      musicVolume: volumePct / 100,
    });
  } else if (kind === 'ref') {
    const promptEl = form.querySelector('[data-field="prompt"]');
    busyKey = `edit:${kind}:${id}`;
    request = () => gql(M_UPDATE_REF, {
      projectKey: state.project.key,
      refId: id,
      prompt: promptEl ? promptEl.value : '',
    });
  } else {
    const promptEl = form.querySelector('[data-field="prompt"]');
    const durationEl = form.querySelector('[data-field="duration"]');
    const durationRaw = durationEl ? durationEl.value.trim() : '';
    if (durationEl) {
      const duration = Number(durationRaw);
      if (!Number.isInteger(duration) || duration < 0 || duration > 60) {
        showToast('Duration 必須是 0-60 的整數秒', 'error');
        durationEl.focus();
        return;
      }
    }
    busyKey = `edit:${kind}:${id}`;
    request = () => gql(M_UPDATE_SHOT, {
      projectKey: state.project.key,
      shotId: id,
      prompt: promptEl ? promptEl.value : null,
      duration: durationEl ? Number(durationRaw) : null,
    });
  }

  if (isBusy(busyKey)) return;
  state.busy.add(busyKey);

  try {
    const data = await request();
    const payload = kind === 'ref'
      ? data.updateReference
      : data.updateShot;
    showToast(payload?.message || '已更新', 'ok');
    state.editing = null;
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete(busyKey);
    renderProject();
  }
}

async function autoSelectAll() {
  if (!state.project || isBusy('auto-select')) return;
  state.busy.add('auto-select');
  renderProject();

  try {
    const data = await gql(M_AUTO_SELECT, { projectKey: state.project.key });
    showToast(data.autoSelectLatest.message || '已選用最新版本', 'ok');
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete('auto-select');
    renderProject();
  }
}

async function mergeProject() {
  if (!state.project || isBusy('merge')) return;
  state.busy.add('merge');
  renderProject();

  try {
    const data = await gql(M_MERGE, { projectKey: state.project.key, ...mergeTransitionPayload() });
    state.merge = data.mergeProjectVideos;
    showToast(state.merge.message || (state.merge.success ? '合併完成' : '合併未完成'), state.merge.success ? 'ok' : 'error');
    await refreshProject({ keepMerge: true });
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete('merge');
    renderProject();
  }
}

/* ---------- 批次生成 ---------- */

/** 單鏡投稿：重用批次投稿 + 背景下載 + 狀態輪詢，只是目標只有一個分鏡。 */
async function submitSingleShotVideo(shotId) {
  const batch = {
    kind: 'shot',
    toolMode: false,
    asyncMode: true,
    targetIds: [shotId],
    total: 1,
    processed: 0,
    ok: 0,
    currentId: shotId,
    failed: [],
    submitFailed: [],
    stopRequested: false,
    finished: false,
    pollTimer: null,
    message: `已投稿 ${shotId}，背景服務將自動下載`,
  };
  state.batch = batch;
  renderProject();
  await runVideoSubmitBatch(batch);
}

async function startBatch(kind) {
  if (!state.project || batchIsRunning()) return;
  const ids = batchTargets(kind);
  if (!ids.length) {
    showToast(kind === 'ref' ? '這個專案沒有參考圖' : '沒有可生成的分鏡（可能全部都被忽略）', 'error');
    return;
  }

  const label = BATCH_LABELS[kind];
  const toolMode = kind === 'ref';
  const asyncMode = kind === 'shot';
  const skipped = kind === 'shot' ? state.project.data.shots.length - ids.length : 0;
  const note = skipped ? `\n另有 ${skipped} 個分鏡已勾選「忽略合併」，這次會跳過。` : '';
  const confirmed = window.confirm(
    toolMode
      ? `要一次呼叫 workspace 工具生成全部 ${ids.length} 個參考（含音訊）嗎？\n\n${state.project.key}\n\n`
        + '工具會不分批次一次處理所有 references（audio 類型改用 t2v_prompt_to_audio 產生參考音訊），完成前請勿關閉頁面。'
      : `要投稿全部 ${ids.length} 個分鏡嗎？\n\n${state.project.key}${note}\n\n`
        + '投稿後立即返回，背景服務會自動下載結果；期間可以關閉或重整頁面，回到本頁會自動繼續顯示進度。',
  );
  if (!confirmed) return;

  const batch = {
    kind,
    toolMode,
    asyncMode,
    targetIds: ids,
    total: ids.length,
    processed: 0,
    ok: 0,
    currentId: null,
    failed: [],
    submitFailed: [],
    stopRequested: false,
    finished: false,
    pollTimer: null,
  };
  state.batch = batch;

  renderProject();

  // 參考圖走工具原生批次；分鏡先快速投稿，再由背景下載 + 狀態輪詢。
  if (toolMode) {
    await runRefToolBatch(batch);
    return;
  }
  await runVideoSubmitBatch(batch);
}

/** 分鏡：先投稿（不等待），再進入狀態輪詢。 */
async function runVideoSubmitBatch(batch) {
  state.busy.add('video:submit');
  renderProject();
  try {
    const data = await gql(M_SUBMIT_VIDEO_BATCH, {
      projectKey: state.project.key,
      shotIds: batch.targetIds,
    });
    const result = data?.submitVideoBatch;
    if (!result) throw new Error('投稿沒有回傳結果');
    batch.submitFailed = (result.items || [])
      .filter((item) => item.status === 'failed')
      .map((item) => ({ id: item.shotId, message: item.error || '投稿失敗' }));
    batch.failed = [...batch.submitFailed];
    batch.ok = 0;
    batch.processed = batch.failed.length;
    if (result.message) batch.message = result.message;
    if (!batch.failed.length) showToast(result.message || `已投稿 ${result.submitted} 個分鏡`, 'ok');
    else showToast(result.message || `投稿失敗 ${result.failed} 個`, 'error');
  } catch (error) {
    batch.submitFailed = [{ id: state.project.key, message: error.message || String(error) }];
    batch.failed = [...batch.submitFailed];
    batch.processed = batch.total;
  } finally {
    state.busy.delete('video:submit');
    renderProject();
  }
  await pollVideoStatus(batch);
}

/** 每 5 秒查一次背景下載狀態；完成或失敗數到達總數就收尾。 */
async function pollVideoStatus(batch) {
  if (!state.key || batch.finished || batch.stopRequested) return;
  try {
    const data = await gql(Q_VIDEO_STATUS, { projectKey: state.key });
    // 等待期間若使用者已清除狀態／關閉橫幅，這次回應直接丟棄。
    if (batch.finished || state.batch !== batch) return;
    const status = data?.videoBatchStatus;
    if (!status) throw new Error('查不到影片批次狀態');
    const byId = new Map(status.shots.map((item) => [item.shotId, item]));
    const ready = batch.targetIds.filter((id) => byId.get(id)?.status === 'ready').length;
    const statusFailures = batch.targetIds
      .filter((id) => ['failed', 'stale'].includes(byId.get(id)?.status))
      .map((id) => ({
        id,
        message: byId.get(id)?.error
          || (byId.get(id)?.status === 'stale' ? '投稿過久，請按「強制下載全部影片」' : '背景下載失敗'),
      }));
    // 投稿階段就失敗的項目沒有 prompt_id，狀態會是 idle，必須保留否則永遠輪詢不完。
    const knownFailures = batch.submitFailed || [];
    const knownIds = new Set(knownFailures.map((item) => item.id));
    const failures = [
      ...knownFailures,
      ...statusFailures.filter((item) => !knownIds.has(item.id)),
    ];
    const changed = ready !== batch.ok || failures.length !== batch.failed.length;
    batch.ok = ready;
    batch.failed = failures;
    batch.processed = ready + failures.length;
    if (changed) {
      try {
        await refreshProject({ keepMerge: true });
      } catch {
        // 狀態已更新，刷新失敗不中斷輪詢。
      }
    }
    if (batch.processed >= batch.total) {
      finishVideoBatch(batch);
      return;
    }
  } catch (error) {
    batch.lastError = error.message || String(error);
  }
  if (!batch.finished) {
    batch.pollTimer = setTimeout(() => pollVideoStatus(batch), 5000);
  }
}

/** 強制重抓所有已投稿分鏡；用于背景漏抓或先前回報失敗的情況。 */
async function forceDownloadAllVideos() {
  if (!state.project || isBusy('video:download-all')) return;
  state.busy.add('video:download-all');
  renderProject();
  try {
    const data = await gql(M_DOWNLOAD_ALL_VIDEOS, { projectKey: state.project.key });
    const result = data?.downloadAllVideos;
    if (!result) throw new Error('強制下載沒有回傳結果');
    showToast(result.message || '強制下載完成', result.failed ? 'error' : 'ok');
    await refreshProject({ keepMerge: true });
    await maybeResumeVideoBatch();
  } catch (error) {
    showToast(error.message || String(error), 'error');
  } finally {
    state.busy.delete('video:download-all');
    renderProject();
  }
}

/** 清除 render_jobs.json 的投稿狀態：全部標記 ready、清 prompt_id，停止自動追蹤。 */
async function resetVideoJobs() {
  if (!state.project || isBusy('video:reset')) return;
  const running = batchIsRunning();
  const confirmed = window.confirm(
    `要把 ${state.project.key} 的 render_jobs.json 內所有分鏡標記為 ready 並清除 prompt_id 嗎？\n\n`
    + '・之後頁面載入與背景下載服務都不再偵測這些投稿（不會再跳出「背景下載分鏡」）。\n'
    + '・不會取消 ComfyUI 上已投稿的工作，也不會刪除已下載的影片。\n'
    + (running ? '・目前正在追蹤的背景下載會立即停止追蹤。\n' : ''),
  );
  if (!confirmed) return;
  state.busy.add('video:reset');
  renderProject();
  try {
    const data = await gql(M_RESET_VIDEO_JOBS, { projectKey: state.project.key });
    const result = data?.resetVideoJobs;
    if (!result) throw new Error('清除沒有回傳結果');
    if (state.batch?.asyncMode && !state.batch.finished) {
      clearTimeout(state.batch.pollTimer);
      state.batch.pollTimer = null;
      state.batch.stopRequested = true;
      state.batch.finished = true;
    }
    state.batch = null;
    showToast(result.message || '已清除待下載狀態', 'ok');
    await refreshProject({ keepMerge: true });
  } catch (error) {
    showToast(error.message || String(error), 'error');
  } finally {
    state.busy.delete('video:reset');
    renderProject();
  }
}

function finishVideoBatch(batch) {
  clearTimeout(batch.pollTimer);
  batch.pollTimer = null;
  batch.currentId = null;
  batch.finished = true;
  renderProject();
  const parts = [`完成 ${batch.ok} 個`];
  if (batch.failed.length) parts.push(`失敗 ${batch.failed.length} 個`);
  const label = batch.targetIds.length === 1 ? `分鏡 ${batch.targetIds[0]}` : '分鏡批次';
  showToast(`${label}：${parts.join('，')}`, batch.failed.length ? 'error' : 'ok');
}

/** 頁面載入／切換專案時，若還有 pending 的投稿就恢復追蹤。 */
async function maybeResumeVideoBatch() {
  if (!state.key) return;
  try {
    const data = await gql(Q_VIDEO_STATUS, { projectKey: state.key });
    const status = data?.videoBatchStatus;
    const ids = (status?.shots || [])
      .filter((item) => item.status === 'queued' || item.status === 'running')
      .map((item) => item.shotId);
    if (!ids.length) return;
    const batch = {
      kind: 'shot',
      toolMode: false,
      asyncMode: true,
      targetIds: ids,
      total: ids.length,
      processed: 0,
      ok: 0,
      failed: [],
      submitFailed: [],
      stopRequested: false,
      finished: false,
      pollTimer: null,
      resumed: true,
      message: '已從服務端恢復投稿進度',
    };
    state.batch = batch;
    renderProject();
    await pollVideoStatus(batch);
  } catch {
    // 恢復失敗不影響一般操作。
  }
}

/** 參考圖：一次呼叫 generateAllRefs mutation，由 workspace 工具批次處理全部 refs。 */
async function runRefToolBatch(batch) {
  state.busy.add('ref:all');
  renderProject();
  try {
    const data = await gql(M_GENERATE_ALL_REFS, { projectKey: state.project.key });
    const result = data?.generateAllRefs;
    if (!result) throw new Error('生成器沒有回傳結果');
    batch.ok = result.generatedCount ?? 0;
    batch.failed = (result.items || [])
      .filter((item) => !item.fileName)
      .map((item) => ({ id: item.id, message: item.error || '生成失敗' }));
    batch.processed = batch.total;
    try {
      await refreshProject();
    } catch {
      // 工具已生成檔案，刷新失敗不視為生成失敗。
    }
  } catch (error) {
    batch.failed = [{ id: state.project.key, message: error.message || String(error) }];
    batch.processed = batch.total;
  } finally {
    state.busy.delete('ref:all');
    batch.currentId = null;
    batch.finished = true;
    renderProject();
    const parts = [`成功 ${batch.ok} 個`];
    if (batch.failed.length) parts.push(`失敗 ${batch.failed.length} 個`);
    showToast(`參考圖工具批次：${parts.join('，')}`, batch.failed.length ? 'error' : 'ok');
  }
}

function stopBatch() {
  if (!state.batch || state.batch.finished) return;
  if (state.batch.asyncMode) {
    clearTimeout(state.batch.pollTimer);
    state.batch.pollTimer = null;
    state.batch.stopRequested = true;
    state.batch.finished = true;
    renderProject();
    showToast('已停止追蹤；背景下載仍會繼續，稍後按「重新載入」即可看到結果。');
    return;
  }
  state.batch.stopRequested = true;
  renderProject();
}

/* ---------- Raw JSON 編輯器 ---------- */

async function loadRawJson() {
  const data = await gql(Q_PROJECT_RAW, { key: state.key });
  if (!data?.projectRawJson) throw new Error('找不到專案的 raw JSON');
  const payload = data.projectRawJson;
  let preview = null;
  try {
    const parsed = JSON.parse(payload.content);
    preview = `JSON 有效 · ${parsed.references?.length ?? 0} 參考圖 · ${parsed.shots?.length ?? 0} 分鏡`;
  } catch {
    // 檔案在磁碟上就不可解析時，後端 loadProject 應已攔下；這裡保守留空。
  }
  state.raw = {
    content: payload.content,
    byteSize: payload.byteSize,
    updatedAt: payload.updatedAt,
    preview,
    dirty: false,
    error: null,
    saving: false,
    loading: false,
  };
}

async function openRawJson() {
  if (!state.key || state.raw?.loading) return;
  if (state.raw) {
    renderProject();
    return;
  }
  state.busy.add('raw:load');
  state.raw = {
    content: '', byteSize: 0, updatedAt: null, preview: null,
    dirty: false, error: null, saving: false, loading: true,
  };
  renderProject();
  try {
    await loadRawJson();
  } catch (error) {
    state.raw = null;
    showToast(error.message, 'error');
  } finally {
    state.busy.delete('raw:load');
    renderProject();
  }
}

function closeRawJson({ navigateAway = false } = {}) {
  if (!state.raw) {
    if (navigateAway) navigate({ tab: 'shots' });
    return true;
  }
  if (state.raw.dirty && !window.confirm('有尚未儲存的修改，確定要關閉嗎？')) return false;
  state.raw = null;
  if (navigateAway) navigate({ tab: 'shots' });
  else renderProject();
  return true;
}

async function reloadRawJson() {
  if (!state.raw) return;
  if (state.raw.dirty && !window.confirm('重新載入會捨棄目前編輯內容，確定繼續嗎？')) return;
  state.raw.loading = true;
  renderProject();
  try {
    await loadRawJson();
    showToast('已從檔案重新載入', 'ok');
  } catch (error) {
    state.raw.loading = false;
    showToast(error.message, 'error');
  } finally {
    renderProject();
  }
}

function syncRawStatusDom() {
  const raw = state.raw;
  if (!raw) return;

  const statusEl = projectView.querySelector('.raw-status');
  if (statusEl) {
    statusEl.className = `raw-status ${raw.error ? 'bad' : raw.dirty ? 'warn' : 'ok'}`;
    statusEl.textContent = raw.error
      || (raw.dirty ? `尚未儲存${raw.preview ? ` · ${raw.preview}` : ' · 檢查中…'}` : (raw.preview || '與檔案一致'));
  }

  const metaEl = projectView.querySelector('.raw-meta');
  if (metaEl) {
    metaEl.textContent = raw.loading ? '讀取中…' : `${raw.byteSize} bytes${raw.updatedAt ? ` · ${formatDate(raw.updatedAt)}` : ''}`;
  }

  const saveBtn = projectView.querySelector('[data-action="raw-save"]');
  if (saveBtn) {
    saveBtn.disabled = Boolean(raw.saving) || !raw.dirty || Boolean(raw.error);
    saveBtn.textContent = raw.saving ? '儲存中…' : '儲存並覆蓋';
  }
}

let rawValidateTimer = null;

function scheduleRawValidate() {
  if (rawValidateTimer) clearTimeout(rawValidateTimer);
  rawValidateTimer = setTimeout(() => {
    rawValidateTimer = null;
    if (!state.raw) return;
    const raw = state.raw;
    raw.byteSize = new TextEncoder().encode(raw.content).length;
    try {
      const parsed = JSON.parse(raw.content);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('最外層必須是 JSON 物件');
      }
      if (!Array.isArray(parsed.references) || !Array.isArray(parsed.shots)) {
        throw new Error('必須包含 references 與 shots 陣列');
      }
      raw.error = null;
      raw.preview = `JSON 有效 · ${parsed.references.length} 參考圖 · ${parsed.shots.length} 分鏡`;
    } catch (error) {
      raw.error = `JSON 錯誤：${error.message}`;
      raw.preview = null;
    }
    syncRawStatusDom();
  }, 180);
}

function onRawInput(event) {
  if (!state.raw || !event.target.matches('[data-role="raw-editor"]')) return;
  state.raw.content = event.target.value;
  state.raw.dirty = true;
  scheduleRawValidate();
  syncRawStatusDom();
}

function downloadRawJson() {
  if (!state.raw || !state.project) return;
  const blob = new Blob([state.raw.content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = state.project.key.split('/').pop() || 'project.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`已下載 ${link.download}`, 'ok');
}

async function saveRawJson() {
  const raw = state.raw;
  if (!raw || raw.saving || !state.project) return;
  if (raw.error) {
    showToast(raw.error, 'error');
    return;
  }
  const confirmed = window.confirm(
    `會直接覆蓋後台劇本 JSON：\n${state.project.key}\n\n`
    + '寫入前會驗證格式，寫回後統一為 2 空白縮排。確定要覆蓋嗎？',
  );
  if (!confirmed) return;

  raw.saving = true;
  syncRawStatusDom();
  try {
    const data = await gql(M_UPDATE_RAW, { projectKey: state.project.key, content: raw.content });
    showToast(data.updateRawJson.message || '已覆蓋劇本 JSON', 'ok');
    await loadRawJson();       // 取回實際落檔內容（縮排會被統一）。
    await refreshProject();
    await loadProjects();
  } catch (error) {
    raw.saving = false;
    showToast(error.message, 'error');
  } finally {
    syncRawStatusDom();
  }
}

/* ---------- 單一參考／分鏡 RAW JSON 編輯器 ---------- */

async function loadItemRaw() {
  const item = state.itemRaw;
  if (!item) return;
  const data = await gql(Q_ITEM_RAW, { projectKey: state.key, kind: item.kind, id: item.id });
  const payload = data?.itemRawJson;
  if (!payload) throw new Error('找不到這個項目的 RAW JSON');
  let preview = null;
  try {
    const parsed = JSON.parse(payload.content);
    preview = describeItemRaw(item.kind, parsed);
  } catch {
    // 磁碟上的內容若已不可解析，交給後端 loadProject 攔下；這裡保守留空。
  }
  state.itemRaw = {
    ...item,
    content: payload.content,
    byteSize: payload.byteSize,
    updatedAt: payload.updatedAt,
    preview,
    dirty: false,
    error: null,
    saving: false,
    loading: false,
  };
}

async function openItemRaw(kind, id) {
  if (!state.project || !id || !ITEM_KIND_LABELS[kind]) return;
  if (state.itemRaw?.loading) return;
  if (state.itemRaw) {
    if (state.itemRaw.kind === kind && state.itemRaw.id === id) return;
    if (state.itemRaw.dirty && !window.confirm('目前有尚未儲存的項目 RAW JSON 修改，確定要切換嗎？')) return;
  }
  state.itemRaw = {
    kind, id, content: '', byteSize: 0, updatedAt: null, preview: null,
    dirty: false, error: null, saving: false, loading: true,
  };
  renderProject();
  try {
    await loadItemRaw();
  } catch (error) {
    state.itemRaw = null;
    showToast(error.message, 'error');
  } finally {
    renderProject();
    projectView.querySelector('[data-role="item-raw-editor"]')?.focus();
  }
}

function closeItemRaw() {
  const item = state.itemRaw;
  if (!item) return;
  if (item.dirty && !window.confirm('有尚未儲存的修改，確定要關閉嗎？')) return;
  state.itemRaw = null;
  renderProject();
}

async function reloadItemRaw() {
  const item = state.itemRaw;
  if (!item || item.loading || item.saving) return;
  if (item.dirty && !window.confirm('重新載入會捨棄目前編輯內容，確定繼續嗎？')) return;
  item.loading = true;
  renderProject();
  try {
    await loadItemRaw();
    showToast('已從檔案重新載入', 'ok');
  } catch (error) {
    if (state.itemRaw) state.itemRaw.loading = false;
    showToast(error.message, 'error');
  } finally {
    renderProject();
  }
}

function syncItemRawStatusDom() {
  const item = state.itemRaw;
  if (!item) return;
  const modal = projectView.querySelector('.item-raw-modal');
  if (!modal) return;

  const statusEl = modal.querySelector('.raw-status');
  if (statusEl) {
    statusEl.className = `raw-status ${item.error ? 'bad' : item.dirty ? 'warn' : 'ok'}`;
    statusEl.textContent = item.error
      || (item.dirty ? `尚未儲存${item.preview ? ` · ${item.preview}` : ' · 檢查中…'}` : (item.preview || '與檔案一致'));
  }

  const metaEl = modal.querySelector('.raw-meta');
  if (metaEl) {
    metaEl.textContent = item.loading ? '讀取中…' : `${item.byteSize} bytes${item.updatedAt ? ` · ${formatDate(item.updatedAt)}` : ''}`;
  }

  const saveBtn = modal.querySelector('[data-action="item-raw-save"]');
  if (saveBtn) {
    saveBtn.disabled = Boolean(item.saving) || !item.dirty || Boolean(item.error);
    saveBtn.textContent = item.saving ? '儲存中…' : '儲存';
  }
}

let itemRawValidateTimer = null;

function scheduleItemRawValidate() {
  if (itemRawValidateTimer) clearTimeout(itemRawValidateTimer);
  itemRawValidateTimer = setTimeout(() => {
    itemRawValidateTimer = null;
    const item = state.itemRaw;
    if (!item) return;
    item.byteSize = new TextEncoder().encode(item.content).length;
    try {
      const parsed = JSON.parse(item.content);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('最外層必須是 JSON 物件');
      }
      if (typeof parsed.id !== 'string' || parsed.id.trim() === '') {
        throw new Error('缺少 id');
      }
      if (parsed.id !== item.id) {
        throw new Error(`id 不可修改（必須維持 ${item.id}）`);
      }
      if (item.kind === 'shot' && (!Number.isInteger(parsed.duration) || parsed.duration < 0)) {
        throw new Error('duration 必須是 >= 0 的整數');
      }
      if (item.kind === 'shot' && parsed.ref_ids !== undefined && !Array.isArray(parsed.ref_ids)) {
        throw new Error('ref_ids 必須是字串陣列');
      }
      if (item.kind === 'ref' && typeof parsed.prompt !== 'string') {
        throw new Error('prompt 必須是字串');
      }
      item.error = null;
      item.preview = describeItemRaw(item.kind, parsed);
    } catch (error) {
      item.error = `JSON 錯誤：${error.message}`;
      item.preview = null;
    }
    syncItemRawStatusDom();
  }, 180);
}

function onItemRawInput(event) {
  const item = state.itemRaw;
  if (!item || !event.target.matches('[data-role="item-raw-editor"]')) return;
  item.content = event.target.value;
  item.dirty = true;
  scheduleItemRawValidate();
  syncItemRawStatusDom();
}

async function saveItemRaw() {
  const item = state.itemRaw;
  if (!item || item.saving || !state.project) return;
  if (item.error) {
    showToast(item.error, 'error');
    return;
  }
  const label = ITEM_KIND_LABELS[item.kind] || '項目';
  const confirmed = window.confirm(
    `會直接改寫後台劇本 JSON 中「${label} ${item.id}」的內容：\n${state.project.key}\n\n`
    + '只覆蓋這一個物件，其他參考／分鏡與頂層欄位不變；id 不可修改，寫回後統一為 2 空白縮排。確定要儲存嗎？',
  );
  if (!confirmed) return;

  item.saving = true;
  syncItemRawStatusDom();
  try {
    const data = await gql(M_UPDATE_ITEM_RAW, {
      projectKey: state.project.key,
      kind: item.kind,
      id: item.id,
      content: item.content,
    });
    showToast(data.updateItemRawJson.message || '已更新 RAW JSON', 'ok');
    await loadItemRaw();
    await refreshProject();
  } catch (error) {
    if (state.itemRaw) state.itemRaw.saving = false;
    showToast(error.message, 'error');
  } finally {
    syncItemRawStatusDom();
  }
}

function toggleUploadPanel() {
  state.uploadOpen = !state.uploadOpen;
  renderProject();
  if (state.uploadOpen) {
    document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

async function burnSubtitles() {
  if (!state.project || state.burnBusy) return;
  syncBurnFormFromDom();
  const form = state.burnForm || burnFormDefaults();
  if (!form.video) {
    showToast('請選擇要燒錄字幕的影片', 'error');
    return;
  }
  if (isPreBurnedVideo(form.video)) {
    showToast('此影片已含 .subtitled 後綴（已燒字幕），請選擇原始影片或僅含音樂的影片', 'error');
    return;
  }
  if (!form.subtitle) {
    showToast('請選擇字幕檔（.srt）', 'error');
    return;
  }

  state.burnBusy = 'subtitles';
  state.burnResult = null;
  renderProject();

  try {
    const response = await fetch('/api/subtitles/burn', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        projectKey: state.project.key,
        videoFile: form.video,
        subtitleFile: form.subtitle,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    state.burnResult = payload;
    showToast(`已燒錄字幕：${payload.fileName}`, 'ok');
    // 重新抓成果物，新的 .subtitled 檔會出現在上傳清單最前面
    await refreshProject({ keepMerge: true });
    state.burnForm = {
      video: form.video,
      subtitle: form.subtitle,
      timeline: form.timeline,
      volume: form.volume,
      duck: form.duck,
      fade: form.fade,
    };
  } catch (error) {
    state.burnResult = { ok: false, error: error.message || String(error) };
    showToast(String(error.message || error).split('\n')[0], 'error');
  } finally {
    state.burnBusy = false;
    renderProject();
  }
}

async function burnMusic() {
  if (!state.project || state.burnBusy) return;
  syncBurnFormFromDom();
  const form = state.burnForm || burnFormDefaults();
  if (!form.video) {
    showToast('請選擇要燒錄音樂的影片', 'error');
    return;
  }
  if (hasBurnedMusic(form.video)) {
    showToast('此影片已含 .music 後綴（已燒音樂），請選擇原始影片或僅含字幕的影片', 'error');
    return;
  }
  if (!form.timeline) {
    showToast('請選擇音樂時間段檔（.music.json）', 'error');
    return;
  }

  state.burnBusy = 'music';
  state.burnResult = null;
  renderProject();

  try {
    const response = await fetch('/api/music/burn', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        projectKey: state.project.key,
        videoFile: form.video,
        timelineFile: form.timeline,
        musicVolume: form.volume,
        duck: form.duck,
        fade: form.fade,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    state.burnResult = payload;
    showToast(`已燒錄音樂：${payload.fileName}`, 'ok');
    // 重新抓成果物，新的 .music 檔會出現在上傳清單最前面
    await refreshProject({ keepMerge: true });
    state.burnForm = {
      video: form.video,
      subtitle: form.subtitle,
      timeline: form.timeline,
      volume: form.volume,
      duck: form.duck,
      fade: form.fade,
    };
  } catch (error) {
    state.burnResult = { ok: false, error: error.message || String(error) };
    showToast(String(error.message || error).split('\n')[0], 'error');
  } finally {
    state.burnBusy = false;
    renderProject();
  }
}

async function uploadToYoutube() {
  if (!state.project || state.uploadBusy) return;
  if (!googleUploadReady()) {
    showToast('Google 帳號缺少 YouTube 字幕權限，請先重新登入。', 'error');
    return;
  }
  const panel = document.querySelector('.youtube-panel');
  const videoFile = panel?.querySelector('[name="yt-video"]:checked')?.value;
  const pickedSubtitleFile = panel?.querySelector('[name="yt-subtitle"]:checked')?.value || null;
  // 已含 .subtitled 的影片字幕已燒在畫面中，不再附字幕檔。
  const subtitleFile = isPreBurnedVideo(videoFile) ? null : pickedSubtitleFile;
  // 標題／簡介不再由面板輸入，直接取專案資訊。
  const title = projectUploadTitle();
  const description = projectDescription();
  const playlist = panel?.querySelector('[data-role="yt-playlist"]')?.value || '';
  const privacy = panel?.querySelector('[data-role="yt-privacy"]')?.value || 'public';
  if (!videoFile) {
    showToast('請選擇要上傳的影片', 'error');
    return;
  }

  state.uploadForm = { video: videoFile, subtitle: subtitleFile, title, description, playlist, privacy };
  state.uploadResult = null;
  state.uploadBusy = true;
  renderProject();

  try {
    const response = await fetch('/api/youtube/upload', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        projectKey: state.project.key,
        videoFile,
        subtitleFile,
        title,
        description,
        playlist,
        privacy,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    state.uploadResult = payload;
    const playlistMsg = payload.playlist?.title
      ? `（播放清單：${payload.playlist.title}${payload.playlist.created ? '，已新建' : ''}）`
      : '';
    const warn = payload.playlistError ? `（播放清單未加入：${payload.playlistError}）` : '';
    showToast((payload.captionId ? '影片與字幕已上傳到 YouTube' : '影片已上傳到 YouTube') + playlistMsg + warn, payload.playlistError ? 'error' : 'ok');
    if (payload.url) window.open(payload.url, '_blank', 'noopener');
    // 伺服端會把標題/簡介/播放清單寫入 metadata，刷新讓畫面與檔案一致
    await refreshProject({ keepMerge: true });
    state.uploadForm = youtubeFormForProject(state.project);
    await loadGoogleStatus();
  } catch (error) {
    if (/登入已過期|尚未登入|請重新登入/.test(error.message)) await loadGoogleStatus();
    showToast(error.message, 'error');
  } finally {
    state.uploadBusy = false;
    renderProject();
  }
}

async function uploadToTiktok() {
  if (!state.project || state.tiktokBusy) return;
  syncTikTokFormFromDom();
  const form = state.tiktokForm;
  if (!tiktokUploadReady(form?.mode)) {
    showToast(form?.mode === 'draft'
      ? '尚未登入 TikTok 或缺少 video.upload 權限，請先完成授權。'
      : '尚未登入 TikTok 或缺少 video.publish 權限，請先完成授權。', 'error');
    return;
  }
  if (!form?.video) {
    showToast('請選擇要上傳的影片', 'error');
    return;
  }

  state.tiktokBusy = true;
  state.tiktokResult = null;
  renderProject();

  try {
    const response = await fetch('/api/tiktok/upload', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        projectKey: state.project.key,
        videoFile: form.video,
        subtitleFile: !isPreBurnedVideo(form.video) && form.subtitle && form.subtitle !== 'none' ? form.subtitle : null,
        title: projectUploadTitle(),
        privacy: form.privacy || 'SELF_ONLY',
        disableComment: Boolean(form.disableComment),
        disableDuet: Boolean(form.disableDuet),
        disableStitch: Boolean(form.disableStitch),
        mode: form.mode === 'draft' ? 'draft' : 'direct',
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    state.tiktokResult = { ...payload, mode: payload.mode || form.mode };
    const draft = payload.mode === 'draft';
    showToast(
      payload.fallbackFromDirect
        ? 'Direct Post 被 TikTok 拒絕（App 未審核），已自動改存成草稿，請到 App 內完成發布'
        : draft
          ? `已存入 TikTok 收件匣草稿${payload.burned ? '（已燒錄字幕）' : (payload.ignoredSubtitleFile ? '（已忽略額外字幕，影片已含字幕）' : '')}，請到 App 內完成發布`
          : (payload.burned
            ? `TikTok 字幕已燒錄並送出發布（publish_id=${payload.publishId}）`
            : (payload.ignoredSubtitleFile
              ? `影片已含字幕，已忽略額外字幕並送出發布（publish_id=${payload.publishId}）`
              : `已送出 TikTok 發布（publish_id=${payload.publishId}）`)),
      'ok',
    );
    // 伺服端會把標題/隱私等設定寫入 metadata，刷新讓畫面與檔案一致
    await refreshProject({ keepMerge: true });
    state.tiktokForm = {
      ...tiktokFormForProject(state.project),
      video: form.video,
      subtitle: form.subtitle,
      mode: form.mode,
    };
    if (payload.publishId) pollTikTokStatus(payload.publishId);
  } catch (error) {
    if (/尚未登入 TikTok|TikTok token/.test(error.message)) await loadTikTokStatus();
    // 錯誤訊息可能包含 TikTok 的錯誤碼、建議與 log_id，完整內容放進結果面板，
    // toast 只顯示第一行。
    state.tiktokResult = {
      status: 'FAILED',
      mode: form.mode,
      burned: false,
      failReason: error.message || String(error),
    };
    showToast(String(error.message || error).split('\n')[0], 'error');
  } finally {
    state.tiktokBusy = false;
    renderProject();
  }
}

async function pollTikTokStatus(publishId, attempt = 0) {
  if (!publishId) return;
  clearTimeout(state.tiktokPollTimer);
  state.tiktokPollTimer = null;

  try {
    const response = await fetch(`/api/tiktok/publish-status?publishId=${encodeURIComponent(publishId)}`);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    state.tiktokResult = { ...(state.tiktokResult || {}), publishId, ...payload };
    syncTikTokFormFromDom();
    renderProject();
    if (payload.status === 'PUBLISH_COMPLETE') {
      showToast('TikTok 發布完成', 'ok');
      return;
    }
    if (payload.status === 'SEND_TO_USER_INBOX') {
      showToast('影片已送入 TikTok 收件匣，請到 App 內完成發布', 'ok');
      return;
    }
    if (payload.status === 'FAILED') {
      showToast(`TikTok 發布失敗：${payload.failReasonText || payload.failReason || '未知原因'}`, 'error');
      return;
    }
  } catch (error) {
    if (attempt >= 3) {
      state.tiktokResult = {
        ...(state.tiktokResult || {}),
        publishId,
        failReason: `狀態查詢失敗：${error.message || String(error)}`,
      };
      renderProject();
    }
  }

  if (attempt < 120) {
    state.tiktokPollTimer = setTimeout(() => pollTikTokStatus(publishId, attempt + 1), 5000);
  }
}

/* ---------- Events ---------- */

projectList.addEventListener('click', (event) => {
  const fav = event.target.closest('[data-action="toggle-favorite"]');
  if (fav) {
    event.stopPropagation();
    toggleFavorite(fav.dataset.key);
    return;
  }
  const done = event.target.closest('[data-action="complete-project"]');
  if (done) {
    event.stopPropagation();
    completeProject(done.dataset.key);
    return;
  }
  const item = event.target.closest('.project-item');
  if (!item) return;
  navigate({ project: item.dataset.key, tab: state.tab, view: 'project' });
});

projectList.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (event.target.closest('button')) return; // 讓星標按鈕自己處理
  const item = event.target.closest('.project-item');
  if (!item) return;
  event.preventDefault();
  navigate({ project: item.dataset.key, tab: state.tab, view: 'project' });
});

completedView.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const key = button.dataset.key;

  if (action === 'uncomplete-project') uncompleteProject(key);
  else if (action === 'open-completed-project') navigate({ project: key, tab: 'shots', view: 'project' });
  else if (action === 'reload-completed') {
    loadAppMetadata()
      .then(() => renderCompletedView())
      .catch((error) => showToast(error.message, 'error'));
  } else if (action === 'close-completed') {
    const next = state.key && state.projects.some((project) => project.key === state.key)
      ? state.key
      : state.projects[0]?.key;
    if (next) navigate({ project: next, tab: state.tab, view: 'project' });
    else {
      navigate({ view: 'project' }, { replace: true });
      state.view = 'project';
      renderProjectList();
      renderEmptyState('選擇一個專案', '目前沒有進行中的專案；可從「已完成專案」頁面取消標記。');
    }
  }
});

mergeView.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const key = button.dataset.key;

  if (action === 'merge-json-toggle' || action === 'merge-json-remove') jsonMergeToggle(key);
  else if (action === 'merge-json-up') jsonMergeMove(key, -1);
  else if (action === 'merge-json-down') jsonMergeMove(key, 1);
  else if (action === 'merge-json-clear') {
    state.jsonMerge.selected = [];
    state.jsonMerge.preview = null;
    state.jsonMerge.error = null;
    renderJsonMergeView();
  } else if (action === 'merge-json-next') jsonMergeNext();
  else if (action === 'merge-json-back') {
    state.jsonMerge.step = 'select';
    state.jsonMerge.error = null;
    renderJsonMergeView();
  } else if (action === 'merge-json-default-choices') {
    for (const conflict of state.jsonMerge.preview?.conflicts || []) {
      state.jsonMerge.choices[`${conflict.kind}:${conflict.id}`] = conflict.defaultProjectKey;
    }
    renderJsonMergeView();
  } else if (action === 'merge-json-submit') jsonMergeSubmit();
  else if (action === 'merge-json-open') navigate({ project: key, tab: 'shots', view: 'project' });
  else if (action === 'merge-json-reset') {
    resetJsonMergeState();
    renderJsonMergeView();
  } else if (action === 'merge-json-close') closeJsonMergeView();
  else if (action === 'merge-json-reload') jsonMergeReload();
});

mergeView.addEventListener('input', (event) => {
  const target = event.target;
  const merge = state.jsonMerge;
  if (!target.matches('[data-role="merge-target-folder"], [data-role="merge-target-file"]')) return;
  if (target.matches('[data-role="merge-target-folder"]')) merge.targetFolder = target.value;
  else merge.fileName = target.value;

  const folder = (merge.targetFolder || '').trim();
  const rawFile = (merge.fileName || '').trim();
  const fileName = /\.json$/i.test(rawFile) ? rawFile : `${rawFile || '…'}.json`;
  const preview = mergeView.querySelector('[data-role="merge-target-preview"]');
  if (preview) preview.textContent = `${folder || '…'}/${fileName}`;
  const submit = mergeView.querySelector('[data-action="merge-json-submit"]');
  if (submit) submit.disabled = merge.submitting || !rawFile || !folder;
});

mergeView.addEventListener('change', (event) => {
  const input = event.target;
  if (!input.matches('[data-role="merge-choice"]')) return;
  state.jsonMerge.choices[`${input.dataset.kind}:${input.dataset.id}`] = input.value;
  renderJsonMergeView();
});

projectView.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;

  // 工具列下拉選單：切換開關；其他項目交給下方動作處理，選單由 document 的點擊監聽收起。
  if (action === 'toggle-menu') {
    const name = button.dataset.menu || '';
    state.menu = state.menu === name ? null : name;
    renderProject();
    return;
  }

  if (action === 'generate-ref') generateAsset('ref', id);
  else if (action === 'generate-video') generateAsset('video', id);
  else if (action === 'generate-music') generateShotMusic(id);
  else if (action === 'reload-ref-models') loadRefModels({ force: true });
  else if (action === 'generate-all-refs') startBatch('ref');
  else if (action === 'generate-all-shots') startBatch('shot');
  else if (action === 'download-all-videos') forceDownloadAllVideos();
  else if (action === 'reset-video-jobs') resetVideoJobs();
  else if (action === 'stop-batch') stopBatch();
  else if (action === 'dismiss-batch') {
    if (state.batch?.pollTimer) clearTimeout(state.batch.pollTimer);
    state.batch = null;
    renderProject();
  }
  else if (action === 'select-ref') selectAsset('ref', id, button.dataset.file);
  else if (action === 'select-video') selectAsset('video', id, button.dataset.file);
  else if (action === 'merge') mergeProject();
  else if (action === 'auto-select') autoSelectAll();
  else if (action === 'save-project-info') saveProjectInfo();
  else if (action === 'set-project-link') setProjectLinkFromSelect();
  else if (action === 'remove-project-link') removeProjectLink(button.dataset.target);
  else if (action === 'clear-project-links') clearProjectLinks();
  else if (action === 'sync-project-link') syncProjectLink(button.dataset.target);
  else if (action === 'sync-durations') syncDurations();
  else if (action === 'sync-shot-duration') syncShotDuration(id);
  else if (action === 'switch-tab') {
    const tab = button.dataset.tab;
    if (!TABS.includes(tab) || tab === state.tab) return;
    if (state.tab === 'json' && state.raw?.dirty && !window.confirm('有尚未儲存的 Raw JSON 修改，確定要切換分頁嗎？')) return;
    navigate({ tab });
  }
  else if (action === 'toggle-raw') {
    if (state.tab === 'json') closeRawJson({ navigateAway: true });
    else navigate({ tab: 'json' });
  }
  else if (action === 'open-raw') openRawJson();
  else if (action === 'open-graphiql') {
    window.open('/graphql', '_blank', 'noopener');
    if (state.menu) {
      state.menu = null;
      renderProject();
    }
  }
  else if (action === 'toggle-upload') {
    if (state.tab === 'publish') navigate({ tab: 'shots' });
    else navigate({ tab: 'publish' });
  }
  else if (action === 'refresh-yt-playlists') fetchYoutubePlaylists();
  else if (action === 'create-yt-playlist') createYoutubePlaylist();
  else if (action === 'burn-subtitles') burnSubtitles();
  else if (action === 'burn-music') burnMusic();
  else if (action === 'upload-youtube') uploadToYoutube();
  else if (action === 'upload-tiktok') uploadToTiktok();
  else if (action === 'raw-download') downloadRawJson();
  else if (action === 'raw-reload') reloadRawJson();
  else if (action === 'raw-save') saveRawJson();
  else if (action === 'raw-close') navigate({ tab: 'shots' });
  else if (action === 'open-item-raw') openItemRaw(button.dataset.kind, id);
  else if (action === 'move-shot') moveShot(id, button.dataset.dir);
  else if (action === 'item-raw-close') closeItemRaw();
  else if (action === 'item-raw-reload') reloadItemRaw();
  else if (action === 'item-raw-save') saveItemRaw();
  else if (action === 'item-raw-backdrop') {
    if (event.target === button) closeItemRaw();
  }
  else if (action === 'edit') {
    state.editing = { kind: button.dataset.kind, id };
    renderProject();
    const form = document.querySelector(`[data-edit="${button.dataset.kind}:${id}"]`);
    const field = button.dataset.kind === 'shot-music' ? 'music_prompt' : 'prompt';
    form?.querySelector(`[data-field="${field}"]`)?.focus();
  } else if (action === 'save-edit') saveEdit(button.dataset.kind, id);
  else if (action === 'cancel-edit') {
    state.editing = null;
    renderProject();
  }
  else if (action === 'reload') refreshProject().catch((error) => showToast(error.message, 'error'));
  else if (action === 'dismiss-merge') {
    state.merge = null;
    renderProject();
  }
});

projectView.addEventListener('change', (event) => {
  const input = event.target;
  if (input.matches('[data-action="toggle-ignore"]')) {
    toggleIgnore(input.dataset.id, input.checked);
    return;
  }
  if (input.matches('[data-action="toggle-flag"]')) {
    toggleFlag(input.dataset.id, input.checked);
    return;
  }
  if (input.matches('[data-action="toggle-preview"]')) {
    togglePreview(input.dataset.id, input.checked);
    return;
  }
  if (input.matches('[data-action="copy-ref-target"]')) {
    copyRefToProject(input.dataset.id, input.value, input);
    return;
  }
  if (input.matches('[data-role="gen-size"], [data-role="gen-turbo"], [data-role="gen-ref-type"]')) {
    saveGenerationSettings();
    return;
  }
  if (input.matches('[data-role="gen-ref-model"]')) {
    saveRefModel(input.value);
    return;
  }
  if (input.matches('[data-role="merge-transition"]')) {
    setMergeTransition(input.value);
    return;
  }
  if (input.matches('[data-role="merge-seconds"]')) {
    setMergeSeconds(input.value);
    return;
  }
  if (input.matches('[data-role="yt-playlist"]')) {
    state.uploadForm = { ...(state.uploadForm || youtubeFormForProject(state.project)), playlist: input.value };
  }
  if (input.matches('[name="yt-video"], [name="yt-subtitle"], [data-role="yt-privacy"]')) {
    syncUploadFormFromDom();
  }
  if (input.matches('[data-role="burn-video"], [data-role="burn-subtitle"], [data-role="burn-timeline"], [data-role="burn-volume"], [data-role="burn-fade"], [data-role="burn-duck"]')) {
    syncBurnFormFromDom();
    // 重繪讓輸出檔名預覽與按鈕狀態跟著更新。
    renderProject();
  }
  if (input.matches('[data-role="tt-privacy"], [data-role="tt-subtitle"], [data-role="tt-mode"], [data-role="tt-disable-comment"], [data-role="tt-disable-duet"], [data-role="tt-disable-stitch"], [name="tt-video"]')) {
    syncTikTokFormFromDom();
    // 換影片、字幕或發布模式時重繪，讓字幕預設值、欄位可用狀態與按鈕文字同步。
    if (input.matches('[data-role="tt-subtitle"], [data-role="tt-mode"], [name="tt-video"]')) renderProject();
  }
});

projectView.addEventListener('input', (event) => {
  const target = event.target;
  if (target.matches('[data-role="raw-editor"]')) onRawInput(event);
  if (target.matches('[data-role="item-raw-editor"]')) onItemRawInput(event);
  if (target.matches('[data-role="yt-new-playlist"]')) state.newPlaylistName = target.value;
  if (target.matches('[data-role="project-name"], [data-role="project-description"]')) {
    // 只記草稿，不重繪，避免輸入時游標跳動。
    const panel = document.querySelector('.project-info-panel');
    state.infoDraft = {
      name: panel?.querySelector('[data-role="project-name"]')?.value ?? '',
      description: panel?.querySelector('[data-role="project-description"]')?.value ?? '',
    };
  }
});

searchInput.addEventListener('input', () => {
  state.search = searchInput.value;
  // 同步到網址 hash（replaceState，不觸發 hashchange、不塞滿瀏覽器歷史）
  syncHash({}, { replace: true });
  renderProjectList();
  if (state.view === 'merge') renderJsonMergeView();
});

document.getElementById('google-login').addEventListener('click', loginGoogle);
document.getElementById('google-logout').addEventListener('click', logoutGoogle);

document.getElementById('open-completed').addEventListener('click', () => {
  if (state.view === 'completed') {
    renderCompletedView();
    return;
  }
  navigate({ view: 'completed' });
});

document.getElementById('open-merge').addEventListener('click', () => {
  if (state.view === 'merge') {
    renderJsonMergeView();
    return;
  }
  navigate({ view: 'merge' });
});

document.getElementById('sort-toggle').addEventListener('click', () => {
  const index = SORT_ORDER.indexOf(state.sort);
  state.sort = SORT_ORDER[(index + 1) % SORT_ORDER.length] || 'name';
  localStorage.setItem('nve.sort', state.sort);
  syncHash({}, { replace: true });
  updateSortButton();
  renderProjectList();
  if (state.view === 'merge') renderJsonMergeView();
});

document.getElementById('create-project').addEventListener('click', createProject);

document.getElementById('refresh-projects').addEventListener('click', async () => {
  const [projects] = await Promise.all([loadProjects(), loadAppMetadata()]);
  if (state.view === 'completed') {
    renderCompletedView();
    return;
  }
  if (state.view === 'merge') {
    renderJsonMergeView();
    return;
  }
  if (state.key && !projects.some((project) => project.key === state.key)) {
    state.key = null;
    state.project = null;
    localStorage.removeItem('nve.projectKey');
    renderEmptyState('選擇一個專案', '目前的專案已不存在或已標記為完成，請從左側重新選擇。');
  }
});

/* ---------- Routing / Init ---------- */

async function ensureYoutubePlaylistsLoaded({ force = false } = {}) {
  if (!googleUploadReady()) return;
  if (state.youtubePlaylistsLoading) return;
  if (!force && state.youtubePlaylists.length) return;
  await fetchYoutubePlaylists({ silent: true });
}

async function applyRoute({ initial = false } = {}) {
  const route = parseRoute();
  const nextTab = TABS.includes(route.tab) ? route.tab : DEFAULT_TAB;
  const nextKey = route.project || '';

  // 左側篩選與排序以 hash 為準：有帶 q 就套用（沒帶代表清空）；有帶 sort 就套用並記回 localStorage。
  state.search = route.q;
  if (searchInput.value !== state.search) searchInput.value = state.search;
  if (route.sort) {
    state.sort = route.sort;
    localStorage.setItem('nve.sort', state.sort);
  }
  updateSortButton();

  // app-metadata.json 管理頁：不需要專案，直接渲染清單。
  if (route.view === 'completed') {
    state.view = 'completed';
    state.tab = nextTab;
    renderProjectList();
    await loadAppMetadata();
    renderCompletedView();
    return;
  }

  // 合併專案 JSON 頁：不需要目前專案，直接渲染合併精靈。
  if (route.view === 'merge') {
    state.view = 'merge';
    state.tab = nextTab;
    if (!state.jsonMerge.targetFolder) {
      state.jsonMerge.targetFolder = state.health?.newProjectDir || '';
    }
    renderProjectList();
    renderJsonMergeView();
    return;
  }

  state.view = 'project';

  // If hash is missing project on first load, fallback to localStorage / first project.
  if (initial && !nextKey) {
    const savedKey = localStorage.getItem('nve.projectKey');
    const fallback = savedKey && state.projects.some((project) => project.key === savedKey)
      ? savedKey
      : state.projects[0]?.key;
    if (fallback) {
      navigate({ project: fallback, tab: nextTab }, { replace: true });
      return;
    }
    state.key = null;
    state.project = null;
    state.tab = nextTab;
    renderProjectList();
    renderEmptyState('沒有可用專案', '請確認 config.json 的 rootDir，以及第一層子資料夾中的劇本 JSON 是否包含 references 與 shots 陣列。');
    return;
  }

  if (!nextKey) {
    state.key = null;
    state.project = null;
    state.tab = nextTab;
    renderProjectList();
    renderEmptyState('選擇一個專案', '左側會列出 rootDir 第一層子資料夾中，符合 references / shots 格式的劇本 JSON。');
    return;
  }

  const known = state.projects.some((project) => project.key === nextKey);
  if (!known) {
    const completedEntry = (state.appMetadata?.completedProjects || []).find((entry) => entry.key === nextKey);
    // 管理頁的「開啟」：已完成的專案仍可直接載入，只是不會出現在左側列表。
    if (completedEntry?.exists) {
      await loadProject(nextKey);
      showToast('此專案已標記為完成；取消標記後才會回到左側列表。');
      return;
    }
    state.key = nextKey;
    state.project = null;
    state.tab = nextTab;
    renderProjectList();
    if (completedEntry) {
      renderEmptyState('專案已標記為完成', '這個專案已標記為已完成，不會出現在左側列表；可在「已完成專案」頁面取消標記後再開啟。');
    } else {
      renderEmptyState('找不到專案', `路由指定的專案不存在：${nextKey}`);
    }
    return;
  }

  const tabChanged = state.tab !== nextTab;
  const keyChanged = state.key !== nextKey || state.project?.key !== nextKey;
  state.tab = nextTab;

  if (keyChanged) {
    await loadProject(nextKey);
  } else if (tabChanged) {
    // 切到 JSON 分頁時自動載入 raw（若尚未載入）
    if (state.tab === 'json' && !state.raw && !isBusy('raw:load')) {
      openRawJson().catch((error) => showToast(error.message, 'error'));
    }
    renderProject();
  } else if (initial) {
    // same route, ensure rendered
    renderProjectList();
    if (!state.project) await loadProject(nextKey);
    else renderProject();
  }

  if (state.tab === 'publish') ensureYoutubePlaylistsLoaded().catch(() => {});
}

window.addEventListener('hashchange', () => {
  applyRoute().catch((error) => showToast(error.message, 'error'));
});

// 點在選單外面（或選了選單項目）就收起工具列下拉選單。
// toggle-menu 自己會切換狀態並重繪，這裡跳過避免互相覆蓋。
document.addEventListener('click', (event) => {
  if (!state.menu) return;
  if (event.target.closest('[data-action="toggle-menu"]')) return;
  state.menu = null;
  renderProject();
});

// Esc 也能收起選單或項目 RAW 彈窗。
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (state.itemRaw) {
    closeItemRaw();
    return;
  }
  if (!state.menu) return;
  state.menu = null;
  renderProject();
});

(async function init() {
  await Promise.all([loadHealth(), loadGoogleStatus(), loadTikTokStatus(), loadMergeTransitions()]);
  updateSortButton();
  await Promise.all([loadProjects(), loadAppMetadata()]);
  await applyRoute({ initial: true });
})();
