const state = {
  projects: [],
  key: null,
  project: null,
  merge: null,
  busy: new Set(),
  search: '',
  health: null,
  editing: null,
};

const projectView = document.getElementById('project-view');
const projectList = document.getElementById('project-list');
const emptyView = document.getElementById('empty');
const searchInput = document.getElementById('search');
const toastEl = document.getElementById('toast');

let toastTimer = null;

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
    projects { key folderName fileName refCount shotCount }
  }
`;

const Q_PROJECT = `
  query Project($key: ID!) {
    project(key: $key) {
      key
      data {
        references { id type prompt }
        shots { id prompt duration dialog ref_ids }
        metadata {
          updatedAt
          selectedRefs { targetId fileName url }
          selectedVideos { targetId fileName url }
          ignoredVideos
        }
      }
      assets {
        refs { refId files urls selectedFile selectedUrl }
        videos { shotId files urls selectedFile selectedUrl isIgnored }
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

const M_MERGE = `
  mutation Merge($projectKey: ID!) {
    mergeProjectVideos(projectKey: $projectKey) {
      success projectKey message outputUrl mergedShotIds skippedShotIds subtitleFile
    }
  }
`;

const M_SYNC_DURATIONS = `
  mutation SyncDurations($projectKey: ID!) {
    syncDurations(projectKey: $projectKey) {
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
  mutation UpdateShot($projectKey: ID!, $shotId: ID!, $prompt: String, $duration: Int) {
    updateShot(projectKey: $projectKey, shotId: $shotId, prompt: $prompt, duration: $duration) {
      success projectKey targetId message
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

function isBusy(key) {
  return state.busy.has(key);
}

function isEditing(kind, id) {
  return Boolean(state.editing && state.editing.kind === kind && state.editing.id === id);
}

/** 卡片內的就地編輯表單（ref 只有 prompt，shot 另有 duration）。 */
function renderEditForm(kind, id, { prompt, duration = null }) {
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

function sortFiles(files, selected) {
  return [...files].sort((a, b) => {
    if (a === selected) return -1;
    if (b === selected) return 1;
    return 0;
  });
}

/* ---------- Sidebar ---------- */

function renderProjectList() {
  const query = state.search.trim().toLowerCase();
  const items = state.projects.filter((project) => project.key.toLowerCase().includes(query));

  if (!items.length) {
    projectList.innerHTML = `<div class="sidebar-hint">${state.projects.length ? '沒有符合搜尋的專案。' : '沒有找到符合格式的專案。請確認 rootDir 第一層子資料夾中有 references / shots 劇本 JSON。'}</div>`;
    return;
  }

  projectList.innerHTML = items.map((project) => `
    <button type="button" class="project-item ${project.key === state.key ? 'active' : ''}" data-key="${esc(project.key)}">
      <span class="project-key">${esc(project.key)}</span>
      <span class="project-sub">
        <span>${project.refCount} 參考圖</span>
        <span>${project.shotCount} 分鏡</span>
      </span>
    </button>
  `).join('');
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
  emptyView.innerHTML = `
    <div class="empty-art">◫</div>
    <h2>${esc(title)}</h2>
    <p>${esc(message)}</p>
  `;
}

function mediaBlock(url, kind, alt) {
  if (!url) {
    return `
      <div class="media ${kind === 'ref' ? 'image-media' : 'video-media'}">
        <div class="media-empty">尚未產出檔案<br><span class="muted">可生成 Mock 版本，或把檔案放進 output/&lt;劇本檔名&gt;/${kind === 'ref' ? 'refs' : 'video'} 目錄</span></div>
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
  return sortFiles(files, selectedFile).map((fileName) => `
    <button type="button"
      class="chip ${fileName === selectedFile ? 'selected' : ''}"
      data-action="select-${kind}"
      data-id="${esc(targetId)}"
      data-file="${esc(fileName)}"
      title="${esc(fileName)}${fileName === selectedFile ? '（目前選用）' : '（點擊選用）'}"
    >${esc(fileName)}</button>
  `).join('');
}

function renderRefCard(reference, asset, metadata) {
  const busy = isBusy(`ref:${reference.id}`) || isBusy(`select:ref:${reference.id}`);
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
            ${busy ? '生成中…' : '生成參考圖'}
          </button>
        </div>`;

  return `
    <article class="card ref-card">
      ${mediaBlock(previewUrl, 'ref', reference.id)}
      <div class="card-body">
        <div class="card-title">
          <h3>${esc(reference.id)}</h3>
          <span class="badge">${esc(reference.type)}</span>
          ${selectedFile ? '<span class="badge ok">已選用</span>' : ''}
          ${editing ? '' : `<button type="button" class="btn ghost mini" data-action="edit" data-kind="ref" data-id="${esc(reference.id)}">編輯</button>`}
        </div>
        ${body}
      </div>
    </article>
  `;
}

function renderShotCard(shot, asset, metadata, refAssetMap) {
  const busy = isBusy(`video:${shot.id}`) || isBusy(`select:video:${shot.id}`) || isBusy(`ignore:${shot.id}`);
  const files = asset?.files || [];
  const urls = asset?.urls || [];
  const selectedFile = asset?.selectedFile || null;
  const ignored = Boolean(asset?.isIgnored);
  const selectedEntry = metadata.selectedVideos.find((entry) => entry.targetId === shot.id);
  const previewUrl = selectedEntry?.url || asset?.selectedUrl || urls[0] || null;

  const selectedRefIds = new Set(metadata.selectedRefs.map((entry) => entry.targetId));
  const refTags = shot.ref_ids.length
    ? shot.ref_ids.map((refId) => {
      const refAsset = refAssetMap.get(refId);
      const ok = selectedRefIds.has(refId) && Boolean(refAsset?.selectedUrl);
      return `<span class="ref-tag ${ok ? 'ok' : ''}" title="${ok ? '已選用參考圖' : '尚未選用參考圖'}">${esc(refId)}</span>`;
    }).join('')
    : '<span class="muted">無</span>';

  const editing = isEditing('shot', shot.id);

  const body = editing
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
          <button type="button" class="btn primary" data-action="generate-video" data-id="${esc(shot.id)}" ${busy ? 'disabled' : ''}>
            ${isBusy(`video:${shot.id}`) ? '生成中…' : '生成影片'}
          </button>
          <label class="switch" title="勾選後，最終合併會跳過此分鏡（不會刪除檔案）">
            <input type="checkbox" data-action="toggle-ignore" data-id="${esc(shot.id)}" ${ignored ? 'checked' : ''} ${busy ? 'disabled' : ''}>
            忽略合併
          </label>
        </div>`;

  return `
    <article class="card shot-card ${ignored ? 'ignored' : ''}">
      <div class="media-wrap" style="position:relative">
        ${mediaBlock(previewUrl, 'video', shot.id)}
        <span class="duration-badge">${shot.duration}s</span>
        ${ignored ? '<span class="ignored-flag">不參與合併</span>' : ''}
      </div>
      <div class="card-body">
        <div class="card-title">
          <h3>${esc(shot.id)}</h3>
          ${selectedFile ? '<span class="badge ok">已選用</span>' : '<span class="badge warn">未選影片</span>'}
          ${ignored ? '<span class="badge warn">已忽略</span>' : ''}
          ${editing ? '' : `<button type="button" class="btn ghost mini" data-action="edit" data-kind="shot" data-id="${esc(shot.id)}">編輯</button>`}
        </div>
        ${body}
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

function renderProject() {
  if (!state.project) {
    renderEmptyState('選擇一個專案', '左側會列出 rootDir 第一層子資料夾中，符合 references / shots 格式的劇本 JSON。');
    return;
  }

  emptyView.classList.add('hidden');
  projectView.classList.remove('hidden');

  const { key, data, assets } = state.project;
  const metadata = data.metadata;
  const refAssetMap = new Map(assets.refs.map((asset) => [asset.refId, asset]));
  const videoAssetMap = new Map(assets.videos.map((asset) => [asset.shotId, asset]));
  const mergeBusy = isBusy('merge');
  const autoBusy = isBusy('auto-select');
  const durationBusy = isBusy('sync-durations');

  const refCards = data.references.map((reference) => renderRefCard(reference, refAssetMap.get(reference.id), metadata)).join('');
  const shotCards = data.shots.map((shot) => renderShotCard(shot, videoAssetMap.get(shot.id), metadata, refAssetMap)).join('');

  projectView.innerHTML = `
    <header class="project-header">
      <div>
        <div class="crumb">專案</div>
        <h2>${esc(key)}</h2>
        <div class="meta-row">
          <span class="pill">${data.references.length} 參考圖</span>
          <span class="pill">${data.shots.length} 分鏡</span>
          <span class="pill">metadata：${esc(formatDate(metadata.updatedAt))}</span>
          ${metadata.ignoredVideos.length ? `<span class="pill">忽略 ${metadata.ignoredVideos.length} 個</span>` : ''}
        </div>
      </div>
      <div class="header-actions">
        <button type="button" class="btn ghost" data-action="reload">重新載入</button>
        <a class="btn ghost" href="/graphql" target="_blank" rel="noopener">GraphiQL</a>
        <button type="button" class="btn ghost" data-action="sync-durations" ${durationBusy || mergeBusy ? 'disabled' : ''}
          title="依台詞字數重算每個分鏡的 duration，會改寫劇本 JSON">
          ${durationBusy ? '校正中…' : '依台詞校正時長'}
        </button>
        <button type="button" class="btn ghost" data-action="auto-select" ${autoBusy || mergeBusy ? 'disabled' : ''}
          title="把目錄中已有、但尚未選用的檔案補選為最新版本">
          ${autoBusy ? '選用中…' : '全部選用最新版'}
        </button>
        <button type="button" class="btn primary" data-action="merge" ${mergeBusy ? 'disabled' : ''}>
          ${mergeBusy ? '合併中…' : '合併最終影片'}
        </button>
      </div>
    </header>

    ${renderMergeBanner(state.merge)}

    <section class="section">
      <div class="section-head">
        <h3>參考圖</h3>
        <span class="count">${data.references.length}</span>
        <span class="hint">點擊版本可切換選用；生成新版本不會自動覆蓋既有選擇</span>
      </div>
      <div class="card-grid ref-grid">
        ${refCards || '<div class="empty-note">這個專案沒有 references。</div>'}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h3>分鏡</h3>
        <span class="count">${data.shots.length}</span>
        <span class="hint">勾選「忽略合併」的分鏡會保留檔案，但不會進入最終影片</span>
      </div>
      <div class="card-grid">
        ${shotCards || '<div class="empty-note">這個專案沒有 shots。</div>'}
      </div>
    </section>
  `;
}

/* ---------- Actions ---------- */

async function openProject(key) {
  if (!key) return;
  state.key = key;
  state.merge = null;
  state.editing = null;
  localStorage.setItem('nve.projectKey', key);
  renderProjectList();

  emptyView.classList.add('hidden');
  projectView.classList.remove('hidden');
  projectView.innerHTML = '<div class="loading">載入專案…</div>';

  try {
    const data = await gql(Q_PROJECT, { key });
    if (!data.project) throw new Error(`找不到專案：${key}`);
    state.project = data.project;
    renderProject();
  } catch (error) {
    state.project = null;
    renderEmptyState('載入失敗', error.message);
    showToast(error.message, 'error');
  }
}

async function refreshProject({ keepMerge = false } = {}) {
  if (!state.key) return;
  const data = await gql(Q_PROJECT, { key: state.key });
  if (!data.project) throw new Error('找不到專案');
  state.project = data.project;
  if (!keepMerge) state.merge = null;
  renderProject();
}

async function generateAsset(kind, id) {
  const busyKey = `${kind}:${id}`;
  if (!state.project || isBusy(busyKey)) return;
  state.busy.add(busyKey);
  renderProject();

  try {
    if (kind === 'ref') {
      const data = await gql(M_GENERATE_REF, { projectKey: state.project.key, refId: id });
      showToast(data.generateRefImage.message || '已生成參考圖', 'ok');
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

async function syncDurations() {
  if (!state.project || isBusy('sync-durations')) return;
  const ok = window.confirm(
    `會依台詞字數重算 duration 並改寫劇本 JSON：\n${state.project.key}\n\n（沒有台詞的分鏡維持原值）`,
  );
  if (!ok) return;

  state.busy.add('sync-durations');
  renderProject();

  try {
    const data = await gql(M_SYNC_DURATIONS, { projectKey: state.project.key });
    showToast(data.syncDurations.message || '已校正時長', 'ok');
    await refreshProject();
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    state.busy.delete('sync-durations');
    renderProject();
  }
}

async function saveEdit(kind, id) {
  if (!state.project) return;
  const form = document.querySelector(`[data-edit="${kind}:${id}"]`);
  if (!form) return;

  const promptEl = form.querySelector('[data-field="prompt"]');
  const durationEl = form.querySelector('[data-field="duration"]');
  const prompt = promptEl ? promptEl.value : null;
  const durationRaw = durationEl ? durationEl.value.trim() : null;

  if (durationEl) {
    const duration = Number(durationRaw);
    if (!Number.isInteger(duration) || duration < 0 || duration > 60) {
      showToast('Duration 必須是 0-60 的整數秒', 'error');
      durationEl.focus();
      return;
    }
  }

  const busyKey = `edit:${kind}:${id}`;
  if (isBusy(busyKey)) return;
  state.busy.add(busyKey);

  try {
    const data = kind === 'ref'
      ? await gql(M_UPDATE_REF, { projectKey: state.project.key, refId: id, prompt })
      : await gql(M_UPDATE_SHOT, {
        projectKey: state.project.key,
        shotId: id,
        prompt,
        duration: durationEl ? Number(durationRaw) : null,
      });
    const payload = kind === 'ref' ? data.updateReference : data.updateShot;
    showToast(payload.message || '已更新', 'ok');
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
    const data = await gql(M_MERGE, { projectKey: state.project.key });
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

/* ---------- Events ---------- */

projectList.addEventListener('click', (event) => {
  const button = event.target.closest('.project-item');
  if (!button) return;
  openProject(button.dataset.key);
});

projectView.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === 'generate-ref') generateAsset('ref', id);
  else if (action === 'generate-video') generateAsset('video', id);
  else if (action === 'select-ref') selectAsset('ref', id, button.dataset.file);
  else if (action === 'select-video') selectAsset('video', id, button.dataset.file);
  else if (action === 'merge') mergeProject();
  else if (action === 'auto-select') autoSelectAll();
  else if (action === 'sync-durations') syncDurations();
  else if (action === 'edit') {
    state.editing = { kind: button.dataset.kind, id };
    renderProject();
    const form = document.querySelector(`[data-edit="${button.dataset.kind}:${id}"]`);
    form?.querySelector('[data-field="prompt"]')?.focus();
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
  if (!input.matches('[data-action="toggle-ignore"]')) return;
  toggleIgnore(input.dataset.id, input.checked);
});

searchInput.addEventListener('input', () => {
  state.search = searchInput.value;
  renderProjectList();
});

document.getElementById('refresh-projects').addEventListener('click', async () => {
  const projects = await loadProjects();
  if (state.key && !projects.some((project) => project.key === state.key)) {
    state.key = null;
    state.project = null;
    localStorage.removeItem('nve.projectKey');
    renderEmptyState('選擇一個專案', '目前的專案已不存在，請從左側重新選擇。');
  }
});

/* ---------- Init ---------- */

(async function init() {
  await loadHealth();
  const projects = await loadProjects();
  const savedKey = localStorage.getItem('nve.projectKey');
  const initialKey = savedKey && projects.some((project) => project.key === savedKey)
    ? savedKey
    : projects[0]?.key;
  if (initialKey) {
    await openProject(initialKey);
  } else {
    renderEmptyState('沒有可用專案', '請確認 config.json 的 rootDir，以及第一層子資料夾中的劇本 JSON 是否包含 references 與 shots 陣列。');
  }
})();
