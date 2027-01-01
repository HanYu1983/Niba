import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/index.mjs';
import { loadConfig } from '../src/config.mjs';
import { burnSubtitlesWithTool } from '../src/generators/subtitleBurner.mjs';
import { burnOutputName, hasBurnedMusic, hasBurnedSubtitle, parseBurnTags } from '../src/burnNaming.mjs';
import { buildMusicArgs } from '../src/generators/musicGenerator.mjs';
import { srtToAss } from '../../workspace/lib/srt_ass.mjs';
import { parseLastJson } from '../src/lib/tools.mjs';
import { runProcess } from '../src/lib/ffmpeg.mjs';
import { buildRefBatchArgs } from '../src/generators/refBatchGenerator.mjs';
import { buildRefArgs } from '../src/generators/refGenerator.mjs';
import { srtToTimedTextXml } from '../src/youtubeService.mjs';

const STORY = {
  // 未知欄位：改寫時必須原樣保留（不可被正規化洗掉）。
  meta: { note: 'keep_me' },
  references: [
    { id: 'ref_hero', type: 'character', prompt: 'a calm detective in a rainy city' },
    { id: 'ref_room', prompt: 'a dim apartment living room with a broken window' },
  ],
  shots: [
    {
      id: 'shot_01',
      prompt: 'the detective walks into the rainy alley',
      duration: 2,
      dialog: '今晚的雨不太對勁。',
      ref_ids: ['ref_hero'],
    },
    {
      id: 'shot_02',
      prompt: 'close-up of the detective noticing the broken window',
      duration: 2,
      dialog: '',
      ref_ids: ['ref_hero', 'ref_room'],
    },
    {
      id: 'shot_03',
      prompt: 'transition shot',
      duration: 1,
      dialog: '',
      ref_ids: [],
    },
  ],
};

const AUDIO_STORY = {
  references: [
    { id: 'ref_voice', type: 'audio', prompt: 'a calm male narrator voice in the rain' },
    { id: 'ref_scene', type: 'character', prompt: 'a rainy alley at night' },
  ],
  shots: [
    {
      id: 'shot_audio',
      prompt: 'the narrator speaks over the rainy alley',
      duration: 2,
      dialog: '雨還在下。',
      ref_ids: ['ref_voice', 'ref_scene'],
    },
  ],
};

const MUSIC_STORY = {
  meta: { note: 'keep_music' },
  references: [
    { id: 'ref_scene', type: 'character', prompt: 'a quiet lecture hall' },
  ],
  shots: [
    {
      id: 'shot_01',
      prompt: 'opening shot without music',
      duration: 5,
      dialog: '',
      ref_ids: [],
      music_prompt: '',
      music_duration: 0,
    },
    {
      id: 'shot_02',
      prompt: 'professor delivers the final line',
      duration: 6,
      dialog: '寫給死者看的。',
      ref_ids: ['ref_scene'],
      music_prompt: 'Low, somber cello drone with sparse piano notes',
      music_duration: 12,
      music_volume: 0.5,
    },
  ],
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'nve-smoke-'));
  const demoDir = path.join(tempRoot, 'demo');
  await fs.mkdir(demoDir, { recursive: true });
  await fs.writeFile(path.join(demoDir, 'story.json'), `${JSON.stringify(STORY, null, 2)}\n`, 'utf8');
  const zetaDir = path.join(tempRoot, 'zeta');
  await fs.mkdir(zetaDir, { recursive: true });
  await fs.writeFile(path.join(zetaDir, 'story.json'), `${JSON.stringify(STORY, null, 2)}\n`, 'utf8');
  const editorStatePath = path.join(tempRoot, 'editor-state.json');
  const appMetadataPath = path.join(tempRoot, 'app-metadata.json');
  const googleTokenPath = path.join(tempRoot, 'google-token.json');

  let instance;
  const checks = [];

  try {
    instance = await startServer(
      {
        rootDir: tempRoot,
        port: 0,
        useMock: true,
        editorStatePath,
        appMetadataPath,
        auth: { tokenPath: googleTokenPath },
        tiktok: {
          clientSecretPath: path.join(tempRoot, 'tiktok_client_secret.json'),
          tokenPath: path.join(tempRoot, 'tiktok-token.json'),
        },
      },
      { quiet: true },
    );
    const base = instance.url;

    const gql = async (query, variables = {}) => {
      const response = await fetch(`${base}/graphql`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
      });
      const payload = await response.json();
      return payload;
    };
    const queryOk = async (query, variables = {}) => {
      const payload = await gql(query, variables);
      assert(!payload.errors, `GraphQL 錯誤：${JSON.stringify(payload.errors)}`);
      return payload.data;
    };
    const mutationError = async (query, variables = {}) => {
      const payload = await gql(query, variables);
      assert(payload.errors?.length, '預期 GraphQL 回傳錯誤，但沒有 errors');
      return payload.errors[0].message;
    };

    const Q_PROJECTS = '{ projects { key folderName fileName refCount shotCount name displayName createdAt createdMs isFavorite } }';
    const Q_PROJECT = `query($key: ID!) {
      project(key: $key) {
        key
        data {
          references { id type prompt }
          shots { id prompt duration dialog ref_ids music_prompt music_duration music_volume preview }
          metadata { name description updatedAt selectedRefs { targetId fileName url } selectedVideos { targetId fileName url } ignoredVideos flaggedShots generation { width height turbo refModel refTypes } links { targetKey targetName targetExists } music { volume duck fade } }
        }
        assets {
          refs { refId files urls selectedFile selectedUrl }
          videos { shotId files urls selectedFile selectedUrl isIgnored isFlagged }
          music { shotId files urls selectedFile selectedUrl }
        }
      }
    }`;

    // 1. 專案列表
    const projectsData = await queryOk(Q_PROJECTS);
    const summary = projectsData.projects.find((item) => item.key === 'demo/story.json');
    assert(summary, 'projects 應包含 demo/story.json');
    assert(summary.refCount === 2, `refCount 應為 2，實際 ${summary.refCount}`);
    assert(summary.shotCount === 3, `shotCount 應為 3，實際 ${summary.shotCount}`);
    assert(projectsData.projects.every((item) => item.isFavorite === false), '初始不應有最愛');
    assert(projectsData.projects[0].key === 'demo/story.json', '初始應按 key 排序');
    checks.push('projects 列表與計數');

    // 1b. 我的最愛：寫入 editor-state.json、列表優先排序、不碰劇本檔
    const M_FAVORITE = `mutation($k: ID!, $f: Boolean!) {
      setProjectFavorite(projectKey: $k, favorite: $f) {
        success projectKey isFavorite message
      }
    }`;
    const favOn = (await queryOk(M_FAVORITE, { k: 'zeta/story.json', f: true })).setProjectFavorite;
    assert(favOn.success && favOn.isFavorite, '加入最愛應回傳 isFavorite=true');
    const savedState = JSON.parse(await fs.readFile(editorStatePath, 'utf8'));
    assert(savedState.favorites.length === 1 && savedState.favorites[0] === 'zeta/story.json',
      `editor-state.json 應記錄最愛 key，實際：${JSON.stringify(savedState)}`);
    const zetaRaw = await fs.readFile(path.join(zetaDir, 'story.json'), 'utf8');
    assert(!zetaRaw.includes('favorite'), '最愛不應寫入劇本 JSON');
    let favoriteList = (await queryOk(Q_PROJECTS)).projects;
    assert(favoriteList[0].key === 'zeta/story.json', '最愛應排在列表最前面');
    assert(favoriteList.find((item) => item.key === 'zeta/story.json').isFavorite === true, '列表應標示 isFavorite');
    const favAgain = (await queryOk(M_FAVORITE, { k: 'zeta/story.json', f: true })).setProjectFavorite;
    assert(favAgain.message.includes('原本'), '重複加入最愛不應產生變化');
    const favOff = (await queryOk(M_FAVORITE, { k: 'zeta/story.json', f: false })).setProjectFavorite;
    assert(favOff.isFavorite === false, '取消最愛應回傳 isFavorite=false');
    favoriteList = (await queryOk(Q_PROJECTS)).projects;
    assert(favoriteList[0].key === 'demo/story.json', '取消最愛後應回復 key 排序');
    assert(JSON.parse(await fs.readFile(editorStatePath, 'utf8')).favorites.length === 0, '取消後 editor-state 應清空最愛');
    checks.push('editor-state 我的最愛寫入與列表優先排序');

    const badFavoriteKey = await mutationError(M_FAVORITE, { k: '../escape.json', f: true });
    assert(badFavoriteKey.includes('不合法') || badFavoriteKey.includes('格式'),
      `無效 key 應被拒絕，實際：${badFavoriteKey}`);
    checks.push('我的最愛拒絕無效 projectKey');

    // 1c. app-metadata.json：已完成的專案不出現在 projects，可從管理頁取消標記
    const M_COMPLETED = `mutation($k: ID!, $c: Boolean!) {
      setProjectCompleted(projectKey: $k, completed: $c) {
        success projectKey isCompleted message
      }
    }`;
    const Q_APP_METADATA = `query {
      appMetadata { path completedProjects { key folderName fileName exists refCount shotCount } }
    }`;

    const completedOn = (await queryOk(M_COMPLETED, { k: 'zeta/story.json', c: true })).setProjectCompleted;
    assert(completedOn.success && completedOn.isCompleted, '標記完成應回傳 isCompleted=true');
    let completedList = (await queryOk(Q_PROJECTS)).projects;
    assert(!completedList.some((item) => item.key === 'zeta/story.json'), '已完成的專案不應出現在 projects 列表');

    const appMeta = (await queryOk(Q_APP_METADATA)).appMetadata;
    assert(appMeta.path === appMetadataPath, `appMetadata.path 應為 ${appMetadataPath}，實際 ${appMeta.path}`);
    assert(appMeta.completedProjects.length === 1, `已完成清單應有 1 筆，實際 ${JSON.stringify(appMeta.completedProjects)}`);
    const completedEntry = appMeta.completedProjects[0];
    assert(completedEntry.key === 'zeta/story.json' && completedEntry.exists === true,
      `已完成清單應標示檔案存在，實際 ${JSON.stringify(completedEntry)}`);
    assert(completedEntry.refCount === 2 && completedEntry.shotCount === 3,
      `已完成清單應帶 refCount/shotCount，實際 ${JSON.stringify(completedEntry)}`);

    const savedAppMeta = JSON.parse(await fs.readFile(appMetadataPath, 'utf8'));
    assert(savedAppMeta.completedProjects.includes('zeta/story.json'),
      `app-metadata.json 應記錄已完成 key，實際：${JSON.stringify(savedAppMeta)}`);
    const zetaStoryAfterCompleted = await fs.readFile(path.join(zetaDir, 'story.json'), 'utf8');
    assert(!zetaStoryAfterCompleted.includes('completed'), '已完成標記不應寫入劇本 JSON');

    const completedAgain = (await queryOk(M_COMPLETED, { k: 'zeta/story.json', c: true })).setProjectCompleted;
    assert(completedAgain.message.includes('原本'), '重複標記完成不應產生變化');

    const badCompletedKey = await mutationError(M_COMPLETED, { k: '../escape.json', c: true });
    assert(badCompletedKey.includes('不合法') || badCompletedKey.includes('格式'),
      `已完成標記應拒絕無效 projectKey，實際：${badCompletedKey}`);

    const completedOff = (await queryOk(M_COMPLETED, { k: 'zeta/story.json', c: false })).setProjectCompleted;
    assert(completedOff.isCompleted === false, '取消完成標記應回傳 isCompleted=false');
    completedList = (await queryOk(Q_PROJECTS)).projects;
    assert(completedList.some((item) => item.key === 'zeta/story.json'), '取消標記後專案應重新出現在列表');
    assert((await queryOk(Q_APP_METADATA)).appMetadata.completedProjects.length === 0, '取消後 app-metadata 應清空清單');
    checks.push('app-metadata 已完成專案過濾與取消標記');

    // 2. 專案初始狀態
    let detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.data.references[1].type === 'character_with_env', '缺少 type 時應預設 character_with_env');
    assert(detail.assets.refs.length === 2 && detail.assets.videos.length === 3, 'assets 應依 references/shots 數量產生');
    assert(detail.assets.refs.every((ref) => ref.files.length === 0), '初始不應有參考圖檔案');
    assert(detail.data.metadata.ignoredVideos.length === 0, '初始 ignoredVideos 應為空');
    assert(detail.data.metadata.flaggedShots.length === 0, '初始 flaggedShots 應為空');
    checks.push('project 初始資料與 assets');

    // 2b. 專案名稱／簡介：存在自己的 metadata，列表回傳名稱與建立時間
    assert(detail.data.metadata.name === '' && detail.data.metadata.description === '', '初始名稱／簡介應為空字串');
    let listSummary = (await queryOk(Q_PROJECTS)).projects.find((item) => item.key === 'demo/story.json');
    assert(listSummary.name === '' && listSummary.displayName === 'demo/story.json',
      `未命名時 displayName 應為 key，實際 ${JSON.stringify(listSummary)}`);
    assert(Number(listSummary.createdMs) > 0 && typeof listSummary.createdAt === 'string',
      `列表應回傳建立時間，實際 ${JSON.stringify(listSummary)}`);

    const M_PROJECT_INFO = `mutation($k: ID!, $n: String, $d: String) {
      updateProjectInfo(projectKey: $k, name: $n, description: $d) {
        success projectKey name description message
      }
    }`;
    const infoSaved = (await queryOk(M_PROJECT_INFO, {
      k: 'demo/story.json',
      n: '雨夜偵探',
      d: '一段測試用的視頻簡介',
    })).updateProjectInfo;
    assert(infoSaved.success && infoSaved.name === '雨夜偵探', 'updateProjectInfo 應回傳新名稱');
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.data.metadata.name === '雨夜偵探', '專案名稱應寫入自己的 metadata');
    assert(detail.data.metadata.description === '一段測試用的視頻簡介', '視頻簡介應寫入自己的 metadata');

    listSummary = (await queryOk(Q_PROJECTS)).projects.find((item) => item.key === 'demo/story.json');
    assert(listSummary.name === '雨夜偵探' && listSummary.displayName === '雨夜偵探',
      `命名後列表應以大標顯示名稱，實際 ${JSON.stringify(listSummary)}`);
    const infoMetadataPath = path.join(demoDir, 'story.metadata.json');
    const infoRaw = JSON.parse(await fs.readFile(infoMetadataPath, 'utf8'));
    assert(infoRaw.name === '雨夜偵探' && infoRaw.description === '一段測試用的視頻簡介',
      `名稱／簡介應落在專案 metadata，實際 ${JSON.stringify(infoRaw)}`);
    assert(!('name' in JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'))),
      '名稱不應寫入劇本 JSON');

    const tooLongName = await mutationError(M_PROJECT_INFO, {
      k: 'demo/story.json',
      n: '名'.repeat(101),
      d: '',
    });
    assert(tooLongName.includes('100'), `名稱超過 100 字應被拒絕，實際：${tooLongName}`);

    const infoCleared = (await queryOk(M_PROJECT_INFO, {
      k: 'demo/story.json',
      n: '',
      d: '',
    })).updateProjectInfo;
    assert(infoCleared.name === '', '名稱應可清空');
    listSummary = (await queryOk(Q_PROJECTS)).projects.find((item) => item.key === 'demo/story.json');
    assert(listSummary.displayName === 'demo/story.json', '清空名稱後列表應回退顯示 key');
    checks.push('專案名稱／簡介寫入 metadata 與列表顯示');

    // 2c. 分鏡生成設定：預設 352×608 + turbo + 引用類型 character/audio，變更寫入 metadata，尺寸需在白名單內
    assert(detail.data.metadata.generation.width === 352 && detail.data.metadata.generation.height === 608,
      `預設生成尺寸應為 352×608，實際 ${JSON.stringify(detail.data.metadata.generation)}`);
    assert(detail.data.metadata.generation.turbo === true, '新專案預設應使用 turbo');
    assert(detail.data.metadata.generation.refModel === '', '新專案預設參考圖模型應為空字串（沿用 config）');
    assert(
      JSON.stringify(detail.data.metadata.generation.refTypes) === JSON.stringify(['character', 'audio']),
      `新專案預設引用類型應只勾 character 與 audio，實際 ${JSON.stringify(detail.data.metadata.generation.refTypes)}`,
    );

    const M_GENERATION = `mutation($k: ID!, $w: Int, $h: Int, $t: Boolean, $m: String, $rt: [String!]) {
      updateGenerationSettings(projectKey: $k, width: $w, height: $h, turbo: $t, refModel: $m, refTypes: $rt) {
        success projectKey message generation { width height turbo refModel refTypes }
      }
    }`;
    const genSaved = (await queryOk(M_GENERATION, {
      k: 'demo/story.json', w: 736, h: 416, t: false,
    })).updateGenerationSettings;
    assert(
      genSaved.success && genSaved.generation.width === 736
      && genSaved.generation.height === 416 && genSaved.generation.turbo === false,
      `生成設定應更新，實際 ${JSON.stringify(genSaved)}`,
    );
    const genRaw = JSON.parse(await fs.readFile(path.join(demoDir, 'story.metadata.json'), 'utf8'));
    assert(
      genRaw.generation?.width === 736 && genRaw.generation?.height === 416 && genRaw.generation?.turbo === false,
      `生成設定應落在專案 metadata，實際 ${JSON.stringify(genRaw.generation)}`,
    );

    const badSize = await mutationError(M_GENERATION, {
      k: 'demo/story.json', w: 123, h: 456, t: true,
    });
    assert(badSize.includes('不支援'), `不支援的尺寸應被拒絕，實際：${badSize}`);

    const turboOnly = (await queryOk(M_GENERATION, { k: 'demo/story.json', t: true })).updateGenerationSettings;
    assert(
      turboOnly.generation.width === 736 && turboOnly.generation.height === 416 && turboOnly.generation.turbo === true,
      '只更新 turbo 時尺寸應維持原值',
    );

    // 2d. 參考圖模型：存 metadata、只改尺寸不會蓋掉、拒絕路徑字元
    const modelSaved = (await queryOk(M_GENERATION, {
      k: 'demo/story.json', m: 'zit_v12.safetensors',
    })).updateGenerationSettings;
    assert(modelSaved.generation.refModel === 'zit_v12.safetensors',
      `參考圖模型應寫入 generation.refModel，實際 ${JSON.stringify(modelSaved.generation)}`);
    assert(modelSaved.generation.width === 736 && modelSaved.generation.height === 416,
      '只更新參考圖模型時尺寸應維持原值');
    const modelRaw = JSON.parse(await fs.readFile(path.join(demoDir, 'story.metadata.json'), 'utf8'));
    assert(modelRaw.generation?.refModel === 'zit_v12.safetensors',
      `參考圖模型應落在專案 metadata，實際 ${JSON.stringify(modelRaw.generation)}`);
    const sizeOnly = (await queryOk(M_GENERATION, { k: 'demo/story.json', w: 736, h: 416 })).updateGenerationSettings;
    assert(sizeOnly.generation.refModel === 'zit_v12.safetensors', '只改尺寸時參考圖模型應保留');
    const badModel = await mutationError(M_GENERATION, { k: 'demo/story.json', m: '../evil.safetensors' });
    assert(badModel.includes('參考圖模型'), `含路徑字元的模型名稱應被拒絕，實際：${badModel}`);

    // 2d-2. 引用類型（ref-types）：勾選清單存 metadata.generation.refTypes，省略時維持原值、空陣列被拒絕
    const typesSaved = (await queryOk(M_GENERATION, {
      k: 'demo/story.json', rt: ['character', 'env', 'audio'],
    })).updateGenerationSettings;
    assert(
      JSON.stringify(typesSaved.generation.refTypes) === JSON.stringify(['character', 'env', 'audio']),
      `引用類型應寫入 generation.refTypes，實際 ${JSON.stringify(typesSaved.generation.refTypes)}`,
    );
    assert(
      typesSaved.generation.width === 736 && typesSaved.generation.height === 416
      && typesSaved.generation.refModel === 'zit_v12.safetensors',
      '只改引用類型時尺寸與參考圖模型應保留',
    );
    const typesRaw = JSON.parse(await fs.readFile(path.join(demoDir, 'story.metadata.json'), 'utf8'));
    assert(
      JSON.stringify(typesRaw.generation?.refTypes) === JSON.stringify(['character', 'env', 'audio']),
      `引用類型應落在專案 metadata，實際 ${JSON.stringify(typesRaw.generation)}`,
    );
    const typesKeep = (await queryOk(M_GENERATION, { k: 'demo/story.json', t: true })).updateGenerationSettings;
    assert(
      JSON.stringify(typesKeep.generation.refTypes) === JSON.stringify(['character', 'env', 'audio']),
      `只更新 turbo 時引用類型應保留，實際 ${JSON.stringify(typesKeep.generation.refTypes)}`,
    );
    const typesCase = (await queryOk(M_GENERATION, {
      k: 'demo/story.json', rt: ['Character', 'AUDIO', 'character'],
    })).updateGenerationSettings;
    assert(
      JSON.stringify(typesCase.generation.refTypes) === JSON.stringify(['character', 'audio']),
      `引用類型應去重並轉小寫，實際 ${JSON.stringify(typesCase.generation.refTypes)}`,
    );
    const blankType = await mutationError(M_GENERATION, { k: 'demo/story.json', rt: ['character', '  '] });
    assert(blankType.includes('非空字串'), `空白引用類型應被拒絕，實際：${blankType}`);
    const emptyTypes = await mutationError(M_GENERATION, { k: 'demo/story.json', rt: [] });
    assert(emptyTypes.includes('至少要勾選一種引用類型'), `空引用類型應被拒絕，實際：${emptyTypes}`);
    await queryOk(M_GENERATION, { k: 'demo/story.json', rt: ['character', 'audio'] });
    checks.push('分鏡生成設定（尺寸／turbo）與參考圖模型寫入 metadata');
    checks.push('引用類型白名單（generation.refTypes）');

    // 2d-3. 分鏡預覽模式：shots[].preview 預設 false，updateShot 可開關並寫回劇本 JSON
    assert(
      detail.data.shots.every((shot) => shot.preview === false),
      `分鏡 preview 預設應為 false，實際 ${JSON.stringify(detail.data.shots.map((shot) => shot.preview))}`,
    );
    const previewOn = (await queryOk(`mutation($k: ID!, $s: ID!) {
      updateShot(projectKey: $k, shotId: $s, preview: true) {
        success message shots { id preview }
      }
    }`, { k: 'demo/story.json', s: 'shot_02' })).updateShot;
    assert(
      previewOn.success && previewOn.message.includes('預覽')
      && previewOn.shots.find((shot) => shot.id === 'shot_02').preview === true
      && previewOn.shots.find((shot) => shot.id === 'shot_01').preview === false,
      `updateShot preview=true 應只開啟該分鏡的預覽模式，實際：${JSON.stringify(previewOn)}`,
    );
    const previewDisk = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(
      previewDisk.shots[1].preview === true && previewDisk.shots[0].preview === undefined,
      `preview 應寫回劇本 JSON 的對應分鏡，實際 ${JSON.stringify(previewDisk.shots.map((shot) => shot.preview))}`,
    );
    const previewOff = (await queryOk(`mutation($k: ID!, $s: ID!) {
      updateShot(projectKey: $k, shotId: $s, preview: false) { success message shots { id preview } }
    }`, { k: 'demo/story.json', s: 'shot_02' })).updateShot;
    assert(
      previewOff.success && previewOff.message.includes('預覽')
      && previewOff.shots.find((shot) => shot.id === 'shot_02').preview === false,
      `updateShot preview=false 應關閉預覽模式，實際：${JSON.stringify(previewOff)}`,
    );
    checks.push('分鏡預覽模式（shots[].preview）');

    // 3. 生成參考圖 A（autoSelect 預設 true）
    let generated = (await queryOk(`mutation($k: ID!, $r: ID!) {
      generateRefImage(projectKey: $k, refId: $r) { success message generatedFile generatedUrl }
    }`, { k: 'demo/story.json', r: 'ref_hero' })).generateRefImage;
    assert(generated.success && generated.generatedFile.endsWith('.svg'), '應生成 SVG mock 參考圖');
    const refHeroDir = path.join(demoDir, 'output', 'story', 'refs', 'ref_hero');
    assert((await fs.readdir(refHeroDir)).includes(generated.generatedFile), '參考圖檔案應存在');
    assert(generated.generatedUrl.includes('/output/story/refs/ref_hero/'), `參考圖 URL 應使用 output/<劇本檔名>/refs，實際：${generated.generatedUrl}`);
    const refImageResponse = await fetch(`${base}${generated.generatedUrl}`);
    assert(refImageResponse.status === 200, '參考圖靜態 URL 應可讀取');
    assert((refImageResponse.headers.get('content-type') || '').includes('image/svg+xml'), '參考圖 content-type 應為 SVG');
    checks.push('generateRefImage + 靜態 URL');

    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.data.metadata.selectedRefs.length === 0, '生成參考圖不應寫入 metadata');
    assert(detail.assets.refs.find((ref) => ref.refId === 'ref_hero').selectedFile === null, '沒有手動選用時 selectedFile 應為 null');
    assert(detail.assets.refs.find((ref) => ref.refId === 'ref_hero').files.length === 1, 'generated 檔案仍應出現在 assets');
    checks.push('生成參考圖不寫 metadata');

    // 4. 再生成一次，新增版本但仍不寫 metadata
    const generated2 = (await queryOk(`mutation($k: ID!, $r: ID!) {
      generateRefImage(projectKey: $k, refId: $r) { generatedFile }
    }`, { k: 'demo/story.json', r: 'ref_hero' })).generateRefImage;
    assert(generated2.generatedFile !== generated.generatedFile, '第二次生成應建立新版本檔案');
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.assets.refs.find((ref) => ref.refId === 'ref_hero').files.length === 2, 'ref_hero 應有兩個版本');
    assert(detail.data.metadata.selectedRefs.length === 0, '重新生成仍不應寫入 metadata');
    checks.push('多版本生成不寫 metadata');

    // 5. 生成第二張參考圖
    await queryOk(`mutation($k: ID!, $r: ID!) {
      generateRefImage(projectKey: $k, refId: $r) { success }
    }`, { k: 'demo/story.json', r: 'ref_room' });

    // 6. 手動切換版本
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    const heroAsset = detail.assets.refs.find((ref) => ref.refId === 'ref_hero');
    const otherFile = heroAsset.files.find((file) => file !== heroAsset.selectedFile);
    const selectedResult = (await queryOk(`mutation($k: ID!, $r: ID!, $f: String!) {
      selectRefImage(projectKey: $k, refId: $r, fileName: $f) { success selectedFile selectedUrl }
    }`, { k: 'demo/story.json', r: 'ref_hero', f: otherFile })).selectRefImage;
    assert(selectedResult.selectedFile === otherFile, '手動選用應更新 selectedFile');
    assert(selectedResult.selectedUrl.includes(encodeURIComponent(otherFile)), 'selectedUrl 應包含檔名');
    checks.push('selectRefImage 切換版本');

    // 7. 生成影片
    const videoResult = (await queryOk(`mutation($k: ID!, $s: ID!) {
      generateShotVideo(projectKey: $k, shotId: $s) { success message generatedFile generatedUrl }
    }`, { k: 'demo/story.json', s: 'shot_01' })).generateShotVideo;
    assert(videoResult.success && videoResult.generatedFile.endsWith('.mp4'), '應生成 MP4 mock 影片');
    assert(videoResult.generatedUrl.includes('/output/story/video/shot_01/'), `影片 URL 應使用 output/<劇本檔名>/video，實際：${videoResult.generatedUrl}`);
    const videoResponse = await fetch(`${base}${videoResult.generatedUrl}`);
    assert(videoResponse.status === 200, '影片靜態 URL 應可讀取');
    assert((videoResponse.headers.get('content-type') || '').includes('video/mp4'), '影片 content-type 應為 video/mp4');
    const rangeResponse = await fetch(`${base}${videoResult.generatedUrl}`, { headers: { range: 'bytes=0-99' } });
    assert(rangeResponse.status === 206, `Range 請求應回 206，實際 ${rangeResponse.status}`);
    assert((await rangeResponse.arrayBuffer()).byteLength === 100, 'Range 長度應為 100');
    checks.push('generateShotVideo + Range 串流');

    // 7b. 生成尺寸取自專案 metadata（2c 已改成 736×416）
    const videoFilePath = path.join(demoDir, 'output', 'story', 'video', 'shot_01', videoResult.generatedFile);
    const probe = await runProcess(instance.config.ffmpegPath, ['-hide_banner', '-i', videoFilePath], {
      timeoutMs: 30_000,
      allowNonZero: true,
    });
    assert(probe.stderr.includes('736x416'),
      `Mock 影片應套用專案設定的 736×416，實際：${probe.stderr.split(/\r?\n/).find((line) => line.includes('Video:')) || probe.stderr}`);
    checks.push('生成尺寸取自專案 metadata');

    // 8. 生成第二個分鏡的影片（shot_02 用到未手動選用的 ref_room，應自動取最新圖）
    await queryOk(`mutation($k: ID!, $s: ID!) {
      generateShotVideo(projectKey: $k, shotId: $s) { success }
    }`, { k: 'demo/story.json', s: 'shot_02' });
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.data.metadata.selectedVideos.length === 0, '生成影片不應寫入 metadata');
    assert(detail.data.metadata.selectedRefs.length === 1, '只有手動點過的 ref 應留在 metadata');
    checks.push('生成影片不寫 metadata，未選用 ref 取最新圖');

    // 9. 尚未處理 shot_03 時合併應失敗
    const failedMerge = (await queryOk(`mutation($k: ID!) {
      mergeProjectVideos(projectKey: $k) { success message outputUrl mergedShotIds skippedShotIds }
    }`, { k: 'demo/story.json' })).mergeProjectVideos;
    assert(failedMerge.success === false, '缺少未忽略分鏡的影片時合併應失敗');
    assert(failedMerge.message.includes('shot_03'), '錯誤訊息應指出 shot_03');
    checks.push('合併前缺檔檢查');

    // 10. 忽略 shot_03
    const toggle = (await queryOk(`mutation($k: ID!, $s: ID!, $i: Boolean!) {
      setShotVideoIgnored(projectKey: $k, shotId: $s, ignored: $i) { success isIgnored metadata { ignoredVideos } }
    }`, { k: 'demo/story.json', s: 'shot_03', i: true })).setShotVideoIgnored;
    assert(toggle.isIgnored === true && toggle.metadata.ignoredVideos.includes('shot_03'), 'ignoredVideos 應包含 shot_03');
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.assets.videos.find((video) => video.shotId === 'shot_03').isIgnored === true, 'VideoAsset.isIgnored 應為 true');
    checks.push('setShotVideoIgnored');

    // 10a. 標記瑕疵（純註記，不影響合併與生成）
    const flag = (await queryOk(`mutation($k: ID!, $s: ID!, $f: Boolean!) {
      setShotFlagged(projectKey: $k, shotId: $s, flagged: $f) { success isFlagged metadata { flaggedShots } }
    }`, { k: 'demo/story.json', s: 'shot_02', f: true })).setShotFlagged;
    assert(flag.isFlagged === true && flag.metadata.flaggedShots.includes('shot_02'), 'flaggedShots 應包含 shot_02');
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.assets.videos.find((video) => video.shotId === 'shot_02').isFlagged === true, 'VideoAsset.isFlagged 應為 true');
    assert(detail.data.metadata.ignoredVideos.includes('shot_03'), '標記瑕疵不應改動 ignoredVideos');
    const metadataFlagged = JSON.parse(await fs.readFile(path.join(demoDir, 'story.metadata.json'), 'utf8'));
    assert(Array.isArray(metadataFlagged.flaggedShots) && metadataFlagged.flaggedShots.includes('shot_02'),
      'metadata.json 應保存 flaggedShots');
    const unflagged = (await queryOk(`mutation($k: ID!, $s: ID!, $f: Boolean!) {
      setShotFlagged(projectKey: $k, shotId: $s, flagged: $f) { success isFlagged metadata { flaggedShots } }
    }`, { k: 'demo/story.json', s: 'shot_02', f: false })).setShotFlagged;
    assert(unflagged.isFlagged === false && unflagged.metadata.flaggedShots.length === 0, '取消標記應移除 flaggedShots');
    checks.push('setShotFlagged');

    // 11. 合併（跳過 shot_03）
    const merged = (await queryOk(`mutation($k: ID!) {
      mergeProjectVideos(projectKey: $k) { success message outputUrl mergedShotIds skippedShotIds }
    }`, { k: 'demo/story.json' })).mergeProjectVideos;
    assert(merged.success === true, `合併應成功：${merged.message}`);
    assert(JSON.stringify(merged.mergedShotIds) === JSON.stringify(['shot_01', 'shot_02']), 'mergedShotIds 排序應依 shots 順序');
    assert(JSON.stringify(merged.skippedShotIds) === JSON.stringify(['shot_03']), 'skippedShotIds 應為 shot_03');
    const finalResponse = await fetch(`${base}${merged.outputUrl}`);
    assert(finalResponse.status === 200, '最終影片 URL 應可讀取');
    assert((finalResponse.headers.get('content-type') || '').includes('video/mp4'), '最終影片 content-type 應為 video/mp4');
    const finalFile = path.join(demoDir, 'output', 'story', decodeURIComponent(path.basename(new URL(merged.outputUrl, base).pathname)));
    assert((await fs.stat(finalFile)).size > 0, '最終影片檔案應存在');
    checks.push('mergeProjectVideos + 忽略分鏡');

    // 12. metadata.json 落檔位置
    const metadataPath = path.join(demoDir, 'story.metadata.json');
    const metadataRaw = JSON.parse(await fs.readFile(metadataPath, 'utf8'));
    assert(metadataRaw.projectKey === 'demo/story.json', 'metadata.projectKey 應正確');
    assert(Array.isArray(metadataRaw.ignoredVideos) && metadataRaw.ignoredVideos.includes('shot_03'), 'metadata.json 應保存 ignoredVideos');
    checks.push('metadata.json 寫入');

    // 12a. TikTok metadata 寫入 + 未登入狀態（不呼叫真實 TikTok API）
    const tiktokMeta = (await queryOk(`mutation($k: ID!) {
      updateTiktokMeta(projectKey: $k, title: "TikTok 測試", privacy: "SELF_ONLY", disableComment: true, disableDuet: false, disableStitch: true) {
        success message tiktok { title privacy disableComment disableDuet disableStitch }
      }
    }`, { k: 'demo/story.json' })).updateTiktokMeta;
    assert(tiktokMeta.success === true, 'updateTiktokMeta 應成功');
    assert(tiktokMeta.tiktok.title === 'TikTok 測試', 'tiktok.title 應寫入');
    assert(tiktokMeta.tiktok.privacy === 'SELF_ONLY', 'tiktok.privacy 應寫入');
    assert(tiktokMeta.tiktok.disableComment === true && tiktokMeta.tiktok.disableStitch === true, 'tiktok 開關應寫入');
    const metadataTiktok = JSON.parse(await fs.readFile(metadataPath, 'utf8')).tiktok;
    assert(metadataTiktok?.title === 'TikTok 測試', 'metadata.json 應保存 tiktok 設定');
    const tiktokStatus = await (await fetch(`${base}/api/tiktok/status`)).json();
    assert(tiktokStatus.ok === true && tiktokStatus.authenticated === false, '沒有 token 時 TikTok 狀態應為未登入');
    checks.push('TikTok metadata 與登入狀態');

    // 12a-2. TikTok 上傳：未審核 App 的 Direct Post 限制要翻成中文解法；
    //        草稿模式（收件匣）不需要審核，且必須打對端點、不帶 post_info。
    const ttOutputDir = path.join(demoDir, 'output', 'story');
    const ttVideoName = 'final_tiktok_test.mp4';
    await fs.mkdir(ttOutputDir, { recursive: true });
    await fs.writeFile(path.join(ttOutputDir, ttVideoName), 'fake-video-bytes', 'utf8');
    const ttTokenPath = path.join(tempRoot, 'tiktok-token.json');
    await fs.writeFile(ttTokenPath, JSON.stringify({
      exchangedAt: new Date().toISOString(),
      ok: true,
      token: {
        access_token: 'test-token',
        expires_in: 7200,
        refresh_token: 'test-refresh',
        scope: 'user.info.basic,video.publish,video.upload',
      },
    }), 'utf8');

    const realFetch = globalThis.fetch;
    const ttCalls = [];
    let ttDirectCalls = 0;
    let ttDirectBody = null;
    let ttInboxBody = null;
    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      if (target === 'https://open.tiktokapis.com/v2/post/publish/video/init/') {
        ttDirectBody = JSON.parse(init.body);
        ttDirectCalls += 1;
        if (ttDirectCalls === 1) {
          return new Response(JSON.stringify({
            error: {
              code: 'unaudited_client_can_only_post_to_private_accounts',
              message: 'Unaudited clients can only post to a private account. Please review our Content Sharing Guidelines.',
              log_id: 'log-unaudited',
            },
          }), { status: 403, headers: { 'content-type': 'application/json' } });
        }
        return new Response(JSON.stringify({
          error: {
            code: 'privacy_level_option_mismatch',
            message: 'privacy_level is not among the options',
            log_id: 'log-privacy',
          },
        }), { status: 403, headers: { 'content-type': 'application/json' } });
      }
      if (target === 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/') {
        ttInboxBody = JSON.parse(init.body);
        ttCalls.push('inbox-init');
        return new Response(JSON.stringify({
          data: { publish_id: 'v_inbox_file~1', upload_url: 'https://upload.test/inbox' },
          error: { code: 'ok', message: '', log_id: 'log-ok' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (target === 'https://upload.test/inbox') {
        ttCalls.push(`put:${init.body.length}`);
        return new Response('', { status: 201 });
      }
      if (target === 'https://open.tiktokapis.com/v2/post/publish/creator_info/query/') {
        return new Response(JSON.stringify({
          data: {
            creator_username: 'tester',
            creator_nickname: '測試帳號',
            creator_avatar_url: '',
            privacy_level_options: ['PUBLIC_TO_EVERYONE', 'SELF_ONLY'],
            max_video_post_duration_sec: 600,
          },
          error: { code: 'ok', message: '', log_id: 'log-creator' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (target === 'https://open.tiktokapis.com/v2/post/publish/status/fetch/') {
        return new Response(JSON.stringify({
          data: { status: 'FAILED', fail_reason: 'spam_risk_too_many_posts', publicaly_available_post_id: [] },
          error: { code: 'ok', message: '', log_id: 'log-status' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return realFetch(url, init);
    };

    const postTikTok = async (body) => {
      const response = await realFetch(`${base}/api/tiktok/upload`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ projectKey: 'demo/story.json', videoFile: ttVideoName, ...body }),
      });
      return { status: response.status, body: await response.json().catch(() => ({})) };
    };

    try {
      // Direct Post 碰到未審核限制時，後端會自動改存草稿（字幕已燒好，不必重來）。
      const direct = await postTikTok({ mode: 'direct', title: 'x', privacy: 'SELF_ONLY' });
      assert(direct.status === 200 && direct.body.ok === true, `未審核 Direct Post 應自動改存草稿，實際：${JSON.stringify(direct.body)}`);
      assert(direct.body.mode === 'draft' && direct.body.fallbackFromDirect === true, '應標記 fallbackFromDirect 並回報 draft 模式');
      assert(direct.body.directError.includes('unaudited_client_can_only_post_to_private_accounts'), '應保留 Direct Post 的錯誤碼供顯示');
      assert(ttDirectBody?.post_info?.privacy_level === 'SELF_ONLY', 'Direct Post 應帶 post_info');

      // 其他錯誤（例如隱私選項不符）不應自動改草稿，要回中文解法。
      const rejected = await postTikTok({ mode: 'direct', title: 'x', privacy: 'SELF_ONLY' });
      assert(rejected.status === 400, `隱私選項不符應回 400，實際 ${rejected.status}`);
      assert(rejected.body.error.includes('privacy_level_option_mismatch'), '錯誤應包含 TikTok 錯誤碼');
      assert(rejected.body.error.includes('建議'), '錯誤應附中文建議');
      assert(rejected.body.error.includes('log-privacy'), '錯誤應包含 log_id');

      const draft = await postTikTok({ mode: 'draft' });
      assert(draft.status === 200 && draft.body.ok === true, `草稿模式應成功，實際：${JSON.stringify(draft.body)}`);
      assert(draft.body.mode === 'draft' && draft.body.publishId === 'v_inbox_file~1', '草稿模式應回傳 inbox publish_id');
      assert(ttInboxBody && !('post_info' in ttInboxBody), '草稿模式不應帶 post_info');
      assert(ttInboxBody.source_info.source === 'FILE_UPLOAD', '草稿模式應使用檔案上傳');
      assert(ttCalls.some((call) => call.startsWith('put:')), '草稿模式應實際上傳影片位元組');
      assert(ttCalls.filter((call) => call === 'inbox-init').length === 2, '自動退回與手動草稿應各初始化一次');

      const statusPayload = await (await realFetch(`${base}/api/tiktok/publish-status?publishId=v_inbox_file~1`)).json();
      assert(statusPayload.status === 'FAILED', '狀態查詢應回傳 FAILED');
      assert(statusPayload.failReasonText.includes('上限'), 'fail_reason 應翻成中文說明');

      const creator = await (await realFetch(`${base}/api/tiktok/creator-info`)).json();
      assert(creator.ok === true && creator.nickname === '測試帳號', '應回傳創作者暱稱');
      assert(creator.privacyLevelOptions.length === 2, `隱私選項應取自 creator_info，實際：${JSON.stringify(creator.privacyLevelOptions)}`);
      assert(creator.maxVideoPostDurationSec === 600, '應回傳最長影片秒數');
      checks.push('TikTok 未審核錯誤說明與草稿模式上傳');
      checks.push('TikTok creator_info 隱私選項');
    } finally {
      globalThis.fetch = realFetch;
      await fs.rm(ttTokenPath, { force: true });
      await fs.rm(path.join(ttOutputDir, ttVideoName), { force: true });
    }

    // 12b. 清空 metadata 後，autoSelectLatest 應把既有檔案補選為最新版本
    await fs.rm(metadataPath, { force: true });
    const autoSelected = (await queryOk(`mutation($k: ID!) {
      autoSelectLatest(projectKey: $k) { success message selectedRefCount selectedVideoCount }
    }`, { k: 'demo/story.json' })).autoSelectLatest;
    assert(autoSelected.success === true, 'autoSelectLatest 應成功');
    assert(autoSelected.selectedRefCount === 2, `應補選 2 張參考圖，實際 ${autoSelected.selectedRefCount}`);
    assert(autoSelected.selectedVideoCount === 2, `應補選 2 個影片（shot_03 無檔案），實際 ${autoSelected.selectedVideoCount}`);
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.assets.refs.every((ref) => ref.selectedFile), '每個有檔案的參考圖都應被選用');
    assert(detail.assets.videos.find((video) => video.shotId === 'shot_03').selectedFile === null, '沒有檔案的分鏡應保持未選用');
    checks.push('autoSelectLatest 補選既有素材');

    // 12c. syncDurations：依台詞字數重算 duration（呼叫 set_durations_from_dialog）
    const synced = (await queryOk(`mutation($k: ID!) {
      syncDurations(projectKey: $k, rate: 2) { success message changed totalSeconds shots { id duration } }
    }`, { k: 'demo/story.json' })).syncDurations;
    assert(synced.success === true, 'syncDurations 應成功');
    assert(synced.changed === 1, `應只有 shot_01 被改寫，實際 ${synced.changed}`);
    const syncedShot = synced.shots.find((shot) => shot.id === 'shot_01');
    assert(syncedShot.duration === 5, `shot_01 台詞 9 字 @2 字/秒 應為 5 秒，實際 ${syncedShot.duration}`);
    const rewritten = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(rewritten.shots.find((shot) => shot.id === 'shot_01').duration === 5, '劇本 JSON 應被改寫為新時長');
    checks.push('syncDurations 依台詞校正時長');

    // 12d. dryRun 不應改寫劇本
    const drySynced = (await queryOk(`mutation($k: ID!) {
      syncDurations(projectKey: $k, rate: 1, dryRun: true) { changed dryRun shots { id duration } }
    }`, { k: 'demo/story.json' })).syncDurations;
    assert(drySynced.dryRun === true && drySynced.changed >= 1, 'dryRun 應回報需要調整的分鏡');
    assert(drySynced.shots.find((shot) => shot.id === 'shot_01').duration === 9, 'dryRun 應回報試算結果（9 字 @1 字/秒）');
    const untouched = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(untouched.shots.find((shot) => shot.id === 'shot_01').duration === 5, 'dryRun 不應改寫劇本 JSON');
    checks.push('syncDurations dryRun 不寫檔');

    // 12e. updateReference / updateShot 直接改寫劇本 JSON
    const updatedRef = (await queryOk(`mutation($k: ID!, $r: ID!, $p: String!) {
      updateReference(projectKey: $k, refId: $r, prompt: $p) { success message targetId }
    }`, { k: 'demo/story.json', r: 'ref_hero', p: 'a rewritten hero prompt' })).updateReference;
    assert(updatedRef.success === true, 'updateReference 應成功');

    const updatedShot = (await queryOk(`mutation($k: ID!, $s: ID!, $p: String!, $d: Int) {
      updateShot(projectKey: $k, shotId: $s, prompt: $p, duration: $d) { success message }
    }`, { k: 'demo/story.json', s: 'shot_02', p: 'a rewritten shot prompt', d: 4 })).updateShot;
    assert(updatedShot.success === true, 'updateShot 應成功');

    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(
      detail.data.references.find((ref) => ref.id === 'ref_hero').prompt === 'a rewritten hero prompt',
      '專案查詢應立即反映新的 reference.prompt（快取需失效）',
    );
    const edited = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(edited.references.find((ref) => ref.id === 'ref_hero').prompt === 'a rewritten hero prompt', '劇本 JSON 的 reference.prompt 應被改寫');
    assert(edited.shots.find((shot) => shot.id === 'shot_02').prompt === 'a rewritten shot prompt', '劇本 JSON 的 shot.prompt 應被改寫');
    assert(edited.shots.find((shot) => shot.id === 'shot_02').duration === 4, '劇本 JSON 的 shot.duration 應被改寫');
    assert(edited.meta?.note === 'keep_me', '未定義欄位（meta）應原樣保留');

    const badDuration = await mutationError(`mutation($k: ID!, $s: ID!) {
      updateShot(projectKey: $k, shotId: $s, duration: -1) { success }
    }`, { k: 'demo/story.json', s: 'shot_02' });
    assert(badDuration.includes('duration'), `非法 duration 應被拒絕，實際：${badDuration}`);
    const unknownShot = await mutationError(`mutation($k: ID!) {
      updateShot(projectKey: $k, shotId: "no_such_shot", prompt: "x") { success }
    }`, { k: 'demo/story.json' });
    assert(unknownShot.includes('沒有 shot'), `不存在的 shot 應被拒絕，實際：${unknownShot}`);
    checks.push('updateReference / updateShot 改寫劇本 JSON');

    // 12e-1. moveShot 調整分鏡順序（前移／後移一格）
    const M_MOVE_SHOT = `mutation($k: ID!, $s: ID!, $d: String!) {
      moveShot(projectKey: $k, shotId: $s, direction: $d) {
        success projectKey targetId direction message shots { id prompt duration }
      }
    }`;
    const shotOrder = async () => JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8')).shots.map((shot) => shot.id);
    assert(JSON.stringify(await shotOrder()) === JSON.stringify(['shot_01', 'shot_02', 'shot_03']), `測試前分鏡順序應為 01/02/03，實際 ${await shotOrder()}`);

    const movedUp = (await queryOk(M_MOVE_SHOT, { k: 'demo/story.json', s: 'shot_02', d: 'up' })).moveShot;
    assert(movedUp.success === true && movedUp.direction === 'up' && movedUp.targetId === 'shot_02', 'moveShot up 應成功');
    assert(
      JSON.stringify(movedUp.shots.map((shot) => shot.id)) === JSON.stringify(['shot_02', 'shot_01', 'shot_03']),
      `moveShot up 後回傳順序應為 02/01/03，實際 ${movedUp.shots.map((shot) => shot.id)}`,
    );
    assert(JSON.stringify(await shotOrder()) === JSON.stringify(['shot_02', 'shot_01', 'shot_03']), 'moveShot up 應寫回劇本 JSON');
    assert(movedUp.message.includes('前移'), `moveShot 訊息應說明前移，實際：${movedUp.message}`);

    const movedDisk = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(movedDisk.meta?.note === 'keep_me', '調整順序應保留頂層未知欄位');
    assert(
      movedDisk.shots.find((shot) => shot.id === 'shot_02').prompt === 'a rewritten shot prompt'
      && movedDisk.shots.find((shot) => shot.id === 'shot_02').duration === 4,
      '調整順序不應改動分鏡內容',
    );
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(
      JSON.stringify(detail.data.shots.map((shot) => shot.id)) === JSON.stringify(['shot_02', 'shot_01', 'shot_03']),
      '專案查詢應立即反映新的分鏡順序（快取需失效）',
    );

    const movedDown = (await queryOk(M_MOVE_SHOT, { k: 'demo/story.json', s: 'shot_02', d: 'down' })).moveShot;
    assert(movedDown.success === true && movedDown.direction === 'down', 'moveShot down 應成功');
    assert(JSON.stringify(await shotOrder()) === JSON.stringify(['shot_01', 'shot_02', 'shot_03']), 'moveShot down 應還原順序');

    const firstUpErr = await mutationError(M_MOVE_SHOT, { k: 'demo/story.json', s: 'shot_01', d: 'up' });
    assert(firstUpErr.includes('最前面'), `第一個分鏡前移應被拒絕，實際：${firstUpErr}`);
    const lastDownErr = await mutationError(M_MOVE_SHOT, { k: 'demo/story.json', s: 'shot_03', d: 'down' });
    assert(lastDownErr.includes('最後面'), `最後一個分鏡後移應被拒絕，實際：${lastDownErr}`);
    const badDirErr = await mutationError(M_MOVE_SHOT, { k: 'demo/story.json', s: 'shot_02', d: 'left' });
    assert(badDirErr.includes('up 或 down'), `非法 direction 應被拒絕，實際：${badDirErr}`);
    const moveUnknownErr = await mutationError(M_MOVE_SHOT, { k: 'demo/story.json', s: 'no_such_shot', d: 'up' });
    assert(moveUnknownErr.includes('沒有 shot'), `不存在的 shot 應被拒絕，實際：${moveUnknownErr}`);
    assert(JSON.stringify(await shotOrder()) === JSON.stringify(['shot_01', 'shot_02', 'shot_03']), '越界或非法移動不應改動劇本順序');
    checks.push('moveShot 分鏡前移／後移');

    // 12f. projectRawJson 讀原檔 / updateRawJson 整份覆蓋
    const rawBefore = (await queryOk(`query($k: ID!) {
      projectRawJson(key: $k) { key fileName byteSize updatedAt content }
    }`, { k: 'demo/story.json' })).projectRawJson;
    assert(rawBefore.fileName === 'story.json' && rawBefore.byteSize > 0, 'projectRawJson 應回傳檔名與大小');
    assert(rawBefore.content.includes('"keep_me"'), 'raw 內容應保留未知欄位 meta');

    const rawPayload = JSON.parse(rawBefore.content);
    rawPayload.meta.rawEdited = true;
    rawPayload.shots[2].prompt = 'raw overwritten';
    const overwritten = (await queryOk(`mutation($k: ID!, $c: String!) {
      updateRawJson(projectKey: $k, content: $c) { success message byteSize refCount shotCount warnings }
    }`, { k: 'demo/story.json', c: JSON.stringify(rawPayload, null, 4) })).updateRawJson;
    assert(overwritten.success === true && overwritten.refCount === 2 && overwritten.shotCount === 3, 'updateRawJson 應回傳寫入後的統計');
    assert(overwritten.byteSize > 0, 'updateRawJson 應回傳寫入後的大小');

    const rawAfter = (await queryOk(`query($k: ID!) {
      projectRawJson(key: $k) { content }
    }`, { k: 'demo/story.json' })).projectRawJson;
    assert(rawAfter.content.includes('\n  "references": ['), '寫回應統一為 2 空白縮排');
    const diskRaw = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(diskRaw.meta?.note === 'keep_me' && diskRaw.meta?.rawEdited === true, '整份覆蓋仍應保留自訂欄位');
    assert(diskRaw.shots[2].prompt === 'raw overwritten', '整份覆蓋應寫入新的 shot.prompt');

    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.data.shots[2].prompt === 'raw overwritten', '覆蓋後查詢應立即反映新內容（快取需失效）');

    const badRawJson = await mutationError(`mutation($k: ID!, $c: String!) {
      updateRawJson(projectKey: $k, content: $c) { success }
    }`, { k: 'demo/story.json', c: '{ not json' });
    assert(badRawJson.includes('JSON 解析失敗'), `非法 JSON 應被拒絕，實際：${badRawJson}`);
    const badRawShape = await mutationError(`mutation($k: ID!, $c: String!) {
      updateRawJson(projectKey: $k, content: $c) { success }
    }`, { k: 'demo/story.json', c: '{"references": [], "meta": {}}' });
    assert(badRawShape.includes('shots'), `缺少 shots 應被拒絕，實際：${badRawShape}`);
    const stillRaw = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(stillRaw.meta?.rawEdited === true, '驗證失敗不應改動劇本檔');
    const missingRaw = (await queryOk(`query($k: ID!) { projectRawJson(key: $k) { content } }`, { k: 'demo/nope.json' })).projectRawJson;
    assert(missingRaw === null, '不存在的專案 raw 查詢應回 null');
    checks.push('projectRawJson / updateRawJson 整份覆蓋與驗證');

    // 12f-1. itemRawJson / updateItemRawJson 單一參考／分鏡 raw 編輯
    const Q_ITEM_RAW = `query($k: ID!, $kind: String!, $id: ID!) {
      itemRawJson(projectKey: $k, kind: $kind, id: $id) { projectKey kind targetId byteSize updatedAt content }
    }`;
    const M_ITEM_RAW = `mutation($k: ID!, $kind: String!, $id: ID!, $c: String!) {
      updateItemRawJson(projectKey: $k, kind: $kind, id: $id, content: $c) {
        success projectKey kind targetId message byteSize refCount shotCount warnings
      }
    }`;

    const refItemRaw = (await queryOk(Q_ITEM_RAW, { k: 'demo/story.json', kind: 'ref', id: 'ref_hero' })).itemRawJson;
    assert(
      refItemRaw.kind === 'ref' && refItemRaw.targetId === 'ref_hero' && refItemRaw.byteSize > 0 && refItemRaw.updatedAt,
      `itemRawJson 應回傳項目資訊，實際：${JSON.stringify(refItemRaw)}`,
    );
    const refItem = JSON.parse(refItemRaw.content);
    assert(
      refItem.id === 'ref_hero' && refItem.type === 'character' && refItem.prompt === 'a rewritten hero prompt',
      `itemRawJson 應回傳該參考目前內容，實際：${refItemRaw.content}`,
    );

    const shotItemRaw = (await queryOk(Q_ITEM_RAW, { k: 'demo/story.json', kind: 'shot', id: 'shot_02' })).itemRawJson;
    const shotItem = JSON.parse(shotItemRaw.content);
    assert(
      shotItemRaw.kind === 'shot' && shotItem.id === 'shot_02' && shotItem.duration === 4
      && shotItem.prompt === 'a rewritten shot prompt' && shotItem.ref_ids.length === 2,
      `itemRawJson 應回傳 shot 目前欄位，實際：${shotItemRaw.content}`,
    );

    refItem.prompt = 'edited through item raw';
    refItem.extra_flag = true;
    const savedRef = (await queryOk(M_ITEM_RAW, {
      k: 'demo/story.json', kind: 'ref', id: 'ref_hero', c: JSON.stringify(refItem, null, 4),
    })).updateItemRawJson;
    assert(
      savedRef.success && savedRef.kind === 'ref' && savedRef.targetId === 'ref_hero'
      && savedRef.refCount === 2 && savedRef.shotCount === 3 && savedRef.byteSize > 0,
      `updateItemRawJson ref 應成功並回傳統計，實際：${JSON.stringify(savedRef)}`,
    );

    shotItem.dialog = '改寫後的台詞';
    shotItem.duration = 3;
    const savedShotItem = (await queryOk(M_ITEM_RAW, {
      k: 'demo/story.json', kind: 'shot', id: 'shot_02', c: JSON.stringify(shotItem, null, 4),
    })).updateItemRawJson;
    assert(savedShotItem.success && savedShotItem.kind === 'shot', `updateItemRawJson shot 應成功，實際：${JSON.stringify(savedShotItem)}`);

    const afterItemEdit = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(
      afterItemEdit.references[0].prompt === 'edited through item raw' && afterItemEdit.references[0].extra_flag === true,
      '單一參考 raw 編輯應寫回並保留自訂欄位',
    );
    assert(
      afterItemEdit.references[1].prompt === STORY.references[1].prompt,
      '編輯 ref_hero 不應改動其他參考',
    );
    assert(
      afterItemEdit.shots[1].dialog === '改寫後的台詞' && afterItemEdit.shots[1].duration === 3,
      '單一 shot raw 編輯應寫回 dialog / duration',
    );
    assert(
      afterItemEdit.shots[0].prompt === STORY.shots[0].prompt && afterItemEdit.shots[2].prompt === 'raw overwritten',
      '編輯 shot_02 不應改動其他分鏡',
    );
    assert(
      afterItemEdit.meta?.note === 'keep_me' && afterItemEdit.meta?.rawEdited === true,
      '單一項目 raw 編輯應保留頂層自訂欄位',
    );
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(
      detail.data.references.find((ref) => ref.id === 'ref_hero').prompt === 'edited through item raw'
      && detail.data.shots.find((shot) => shot.id === 'shot_02').dialog === '改寫後的台詞',
      '專案查詢應立即反映 item raw 修改（快取需失效）',
    );

    const itemIdChanged = await mutationError(M_ITEM_RAW, {
      k: 'demo/story.json', kind: 'ref', id: 'ref_hero', c: JSON.stringify({ ...refItem, id: 'ref_other' }),
    });
    assert(itemIdChanged.includes('不可修改 id'), `修改 id 應被拒絕，實際：${itemIdChanged}`);
    const itemBadJson = await mutationError(M_ITEM_RAW, {
      k: 'demo/story.json', kind: 'ref', id: 'ref_hero', c: '{ not json',
    });
    assert(itemBadJson.includes('JSON 解析失敗'), `非法 JSON 應被拒絕，實際：${itemBadJson}`);
    const itemBadShape = await mutationError(M_ITEM_RAW, {
      k: 'demo/story.json', kind: 'shot', id: 'shot_02', c: JSON.stringify({ ...shotItem, duration: -1 }),
    });
    assert(itemBadShape.includes('duration'), `非法 duration 應被拒絕，實際：${itemBadShape}`);
    const itemMissing = await mutationError(M_ITEM_RAW, {
      k: 'demo/story.json', kind: 'ref', id: 'no_such_ref', c: JSON.stringify({ id: 'no_such_ref', prompt: 'x' }),
    });
    assert(itemMissing.includes('沒有 reference'), `不存在的 ref 應被拒絕，實際：${itemMissing}`);
    const itemBadKind = await mutationError(M_ITEM_RAW, {
      k: 'demo/story.json', kind: 'video', id: 'shot_02', c: '{}',
    });
    assert(itemBadKind.includes('不支援'), `不支援的 kind 應被拒絕，實際：${itemBadKind}`);
    const itemStill = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(
      itemStill.references[0].prompt === 'edited through item raw' && itemStill.shots[1].duration === 3,
      'item raw 驗證失敗不應改動劇本檔',
    );
    const missingItemRaw = (await queryOk(Q_ITEM_RAW, {
      k: 'demo/nope.json', kind: 'ref', id: 'ref_hero',
    })).itemRawJson;
    assert(missingItemRaw === null, '不存在的專案 itemRaw 查詢應回 null');
    const missingItemQuery = await mutationError(Q_ITEM_RAW, {
      k: 'demo/story.json', kind: 'ref', id: 'no_such_ref',
    });
    assert(missingItemQuery.includes('沒有 reference'), `查詢不存在的項目應報錯，實際：${missingItemQuery}`);
    checks.push('itemRawJson / updateItemRawJson 單一項目 raw 編輯與驗證');

    // 12f-1b. copyReferenceToProject：reference upsert 到目標專案 + 複製 refs/<refId>/ 全部檔案
    const listFilesRecursive = async (dir, baseDir = dir) => {
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
      }
      const files = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...await listFilesRecursive(full, baseDir));
        else if (entry.isFile()) files.push(path.relative(baseDir, full).replace(/\\/g, '/'));
      }
      return files.sort();
    };
    const M_COPY_REF = `mutation($k: ID!, $r: ID!, $t: ID!) {
      copyReferenceToProject(projectKey: $k, refId: $r, targetKey: $t) {
        success projectKey targetKey refId action copiedFiles copiedBytes folderExists refCount shotCount warnings message
      }
    }`;

    const copyDstDir = path.join(tempRoot, 'copy_dst');
    await fs.mkdir(copyDstDir, { recursive: true });
    await fs.writeFile(path.join(copyDstDir, 'story.json'), `${JSON.stringify({
      meta: { keep: 'dst' },
      references: [{ id: 'ref_other', type: 'character', prompt: 'other prompt' }],
      shots: [],
    }, null, 2)}\n`, 'utf8');

    const srcRefDir = path.join(demoDir, 'output', 'story', 'refs', 'ref_hero');
    const srcRefFiles = await listFilesRecursive(srcRefDir);
    assert(srcRefFiles.length >= 2, `來源 ref_hero 應已有生成檔案，實際：${srcRefFiles.length}`);

    const firstCopy = (await queryOk(M_COPY_REF, {
      k: 'demo/story.json', r: 'ref_hero', t: 'copy_dst/story.json',
    })).copyReferenceToProject;
    assert(
      firstCopy.success && firstCopy.projectKey === 'demo/story.json' && firstCopy.targetKey === 'copy_dst/story.json'
      && firstCopy.refId === 'ref_hero' && firstCopy.action === 'inserted'
      && firstCopy.refCount === 2 && firstCopy.shotCount === 0 && firstCopy.folderExists === true,
      `copyReferenceToProject 首次應新增到目標，實際：${JSON.stringify(firstCopy)}`,
    );
    assert(
      firstCopy.copiedFiles === srcRefFiles.length && firstCopy.copiedBytes > 0,
      `應複製來源資料夾全部檔案，實際：${firstCopy.copiedFiles}/${srcRefFiles.length}`,
    );
    const dstRefDir = path.join(copyDstDir, 'output', 'story', 'refs', 'ref_hero');
    const dstRefFiles = await listFilesRecursive(dstRefDir);
    assert(JSON.stringify(dstRefFiles) === JSON.stringify(srcRefFiles), `目標檔案清單應與來源一致，實際：${JSON.stringify(dstRefFiles)}`);
    for (const rel of srcRefFiles) {
      const [srcBuf, dstBuf] = await Promise.all([
        fs.readFile(path.join(srcRefDir, rel)),
        fs.readFile(path.join(dstRefDir, rel)),
      ]);
      assert(srcBuf.equals(dstBuf), `複製的檔案內容應一致：${rel}`);
    }
    const dstRaw1 = JSON.parse(await fs.readFile(path.join(copyDstDir, 'story.json'), 'utf8'));
    assert(
      dstRaw1.references.length === 2 && dstRaw1.references[0].id === 'ref_other'
      && dstRaw1.references[1].id === 'ref_hero' && dstRaw1.references[1].prompt === 'edited through item raw'
      && dstRaw1.references[1].extra_flag === true,
      `目標應附加來源 reference 並保留自訂欄位，實際：${JSON.stringify(dstRaw1.references)}`,
    );
    assert(dstRaw1.meta?.keep === 'dst' && Array.isArray(dstRaw1.shots), '目標原有頂層欄位與 shots 應保留');

    // 再次複製：同 id 應覆蓋（updated），檔案同名覆蓋
    await fs.writeFile(path.join(dstRefDir, srcRefFiles[0]), 'stale-content');
    const refHeroRaw = (await queryOk(Q_ITEM_RAW, { k: 'demo/story.json', kind: 'ref', id: 'ref_hero' })).itemRawJson;
    const refHeroUpdated = { ...JSON.parse(refHeroRaw.content), prompt: 'copy updated prompt' };
    await queryOk(M_ITEM_RAW, {
      k: 'demo/story.json', kind: 'ref', id: 'ref_hero', c: JSON.stringify(refHeroUpdated),
    });
    const secondCopy = (await queryOk(M_COPY_REF, {
      k: 'demo/story.json', r: 'ref_hero', t: 'copy_dst/story.json',
    })).copyReferenceToProject;
    assert(
      secondCopy.success && secondCopy.action === 'updated' && secondCopy.refCount === 2,
      `同 id 再次複製應為 updated 且不重複新增，實際：${JSON.stringify(secondCopy)}`,
    );
    const dstRaw2 = JSON.parse(await fs.readFile(path.join(copyDstDir, 'story.json'), 'utf8'));
    assert(
      dstRaw2.references.length === 2 && dstRaw2.references[1].prompt === 'copy updated prompt'
      && dstRaw2.references[1].extra_flag === true,
      'upsert 應覆蓋目標同 id 的 reference',
    );
    const [srcFirstBuf, dstFirstBuf] = await Promise.all([
      fs.readFile(path.join(srcRefDir, srcRefFiles[0])),
      fs.readFile(path.join(dstRefDir, srcRefFiles[0])),
    ]);
    assert(srcFirstBuf.equals(dstFirstBuf), '再次複製應覆蓋目標的同名舊檔');

    // 來源沒有 refs/<refId>/ 資料夾：只複製 JSON 元素，不建立空資料夾
    const plainSrcDir = path.join(tempRoot, 'copy_plain');
    await fs.mkdir(plainSrcDir, { recursive: true });
    await fs.writeFile(path.join(plainSrcDir, 'story.json'), `${JSON.stringify({
      references: [{ id: 'ref_plain', type: 'character', prompt: 'no files yet' }],
      shots: [],
    }, null, 2)}\n`, 'utf8');
    const plainCopy = (await queryOk(M_COPY_REF, {
      k: 'copy_plain/story.json', r: 'ref_plain', t: 'copy_dst/story.json',
    })).copyReferenceToProject;
    assert(
      plainCopy.success && plainCopy.action === 'inserted' && plainCopy.refCount === 3
      && plainCopy.folderExists === false && plainCopy.copiedFiles === 0,
      `沒有來源資料夾時應只複製 JSON，實際：${JSON.stringify(plainCopy)}`,
    );
    const plainTargetFolder = await fs.stat(path.join(copyDstDir, 'output', 'story', 'refs', 'ref_plain')).catch(() => null);
    assert(plainTargetFolder === null, '沒有來源資料夾時不應建立目標空資料夾');
    const dstDetail = (await queryOk(Q_PROJECT, { key: 'copy_dst/story.json' })).project;
    assert(
      JSON.stringify(dstDetail.data.references.map((ref) => ref.id)) === JSON.stringify(['ref_other', 'ref_hero', 'ref_plain']),
      `專案查詢應立即反映 upsert 後的 references，實際：${JSON.stringify(dstDetail.data.references.map((ref) => ref.id))}`,
    );

    const copySame = await mutationError(M_COPY_REF, { k: 'demo/story.json', r: 'ref_hero', t: 'demo/story.json' });
    assert(copySame.includes('同一個專案'), `複製到自己是應被拒絕，實際：${copySame}`);
    const copyMissingRef = await mutationError(M_COPY_REF, { k: 'demo/story.json', r: 'no_such_ref', t: 'copy_dst/story.json' });
    assert(copyMissingRef.includes('沒有 reference'), `來源缺少 ref 應被拒絕，實際：${copyMissingRef}`);
    const copyMissingTarget = await mutationError(M_COPY_REF, { k: 'demo/story.json', r: 'ref_hero', t: 'no_such/story.json' });
    assert(copyMissingTarget.includes('找不到專案'), `目標不存在應被拒絕，實際：${copyMissingTarget}`);
    const copyEmptyRef = await mutationError(M_COPY_REF, { k: 'demo/story.json', r: '', t: 'copy_dst/story.json' });
    assert(copyEmptyRef.includes('沒有指定'), `空 refId 應被拒絕，實際：${copyEmptyRef}`);
    const appSourceForCopy = await (await fetch(`${base}/app.js`)).text();
    assert(
      appSourceForCopy.includes('data-action="copy-ref-target"') && appSourceForCopy.includes('複製到'),
      '前端應有參考卡片的「複製到」下拉選單',
    );
    checks.push('copyReferenceToProject：reference upsert + 複製生成資料夾全部檔案');

    // 12f-1c. mergeProjectsPreview / mergeProjects：多專案 JSON 扁平合併 + 重名版本 + 複製 output
    const writeMergeFixture = async (folder, fileName, data, files = []) => {
      const dir = path.join(tempRoot, folder);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, fileName), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
      for (const file of files) {
        const full = path.join(dir, 'output', fileName.replace(/\.json$/i, ''), file.path);
        await fs.mkdir(path.dirname(full), { recursive: true });
        await fs.writeFile(full, file.content, 'utf8');
        if (file.mtime) await fs.utimes(full, file.mtime, file.mtime);
      }
    };
    const mergeA = {
      meta: { note: 'from_a' },
      references: [
        { id: 'ref_shared', type: 'character', prompt: 'A shared prompt', custom: 'keepA' },
        { id: 'ref_a', type: 'character', prompt: 'only A' },
      ],
      shots: [
        { id: 'shot_shared', prompt: 'A shared shot', duration: 3, dialog: 'A line', ref_ids: ['ref_shared', 'ref_a'], extra: 1 },
        { id: 'shot_a', prompt: 'only A shot', duration: 2, dialog: '', ref_ids: ['ref_a'] },
      ],
    };
    const mergeB = {
      meta: { note: 'from_b' },
      references: [
        { id: 'ref_shared', type: 'character', prompt: 'B shared prompt', custom: 'keepB' },
        { id: 'ref_b', type: 'audio', prompt: 'only B audio' },
      ],
      shots: [
        { id: 'shot_shared', prompt: 'B shared shot', duration: 5, dialog: 'B line', ref_ids: ['ref_shared', 'ref_b'], extra: 2 },
        { id: 'shot_b', prompt: 'only B shot', duration: 2, dialog: '', ref_ids: ['ref_b'] },
      ],
    };
    const mergeC = {
      references: [
        { id: 'ref_shared', type: 'character', prompt: 'C shared prompt', custom: 'keepC' },
        { id: 'ref_c', type: 'character', prompt: 'only C' },
      ],
      shots: [
        { id: 'shot_shared', prompt: 'C shared shot', duration: 4, dialog: 'C line', ref_ids: ['ref_shared', 'ref_c'], extra: 3 },
        { id: 'shot_c', prompt: 'only C shot', duration: 2, dialog: '', ref_ids: ['ref_c'] },
      ],
    };
    const mergeD = {
      references: [{ id: 'ref_d', type: 'character', prompt: 'only D' }],
      shots: [{ id: 'shot_d', prompt: 'only D shot', duration: 2, dialog: '', ref_ids: ['ref_d'] }],
    };
    const oldMergeTime = new Date('2020-01-02T03:04:05.000Z');
    await writeMergeFixture('merge_a', 'part1.json', mergeA, [
      { path: 'refs/ref_shared/plate_a1.png', content: 'A-ref-shared' },
      { path: 'refs/ref_a/plate_a.png', content: 'A-ref-a', mtime: oldMergeTime },
      { path: 'video/shot_shared/clip_a.mp4', content: 'A-shot-shared' },
      { path: 'video/shot_a/clip_a.mp4', content: 'A-shot-a' },
      { path: 'final_a.mp4', content: 'final-a' },
      { path: 'refs/refs_report.json', content: '{"refs":[]}' },
      { path: 'video/render_jobs.json', content: '{"shots":[{"id":"shot_a","status":"queued","prompt_id":"x"}]}' },
      { path: 'video/download_report.json', content: '{"shots":[],"pending":[],"failed":[]}' },
    ]);
    await writeMergeFixture('merge_b', 'part2.json', mergeB, [
      { path: 'refs/ref_shared/plate_b1.png', content: 'B-ref-shared' },
      { path: 'refs/ref_b/voice.wav', content: 'B-audio' },
      { path: 'video/shot_shared/clip_b.mp4', content: 'B-shot-shared' },
      { path: 'video/shot_b/clip_b.mp4', content: 'B-shot-b' },
      { path: 'final_b.mp4', content: 'final-b' },
      { path: 'video/render_jobs.json', content: '{"shots":[{"id":"shot_b","status":"queued","prompt_id":"y"}]}' },
      { path: 'video/download_report.json', content: '{"shots":[],"pending":[],"failed":[]}' },
    ]);
    await writeMergeFixture('merge_c', 'part3.json', mergeC, [
      { path: 'refs/ref_shared/plate_c.png', content: 'C-ref-shared' },
      { path: 'refs/ref_c/plate_c.png', content: 'C-ref-c' },
      { path: 'video/shot_shared/clip_c.mp4', content: 'C-shot-shared' },
      { path: 'video/shot_c/clip_c.mp4', content: 'C-shot-c' },
    ]);
    await writeMergeFixture('merge_d', 'part4.json', mergeD, []);

    const Q_MERGE_PREVIEW = `query($keys: [ID!]!) {
      mergeProjectsPreview(projectKeys: $keys) {
        totalReferences totalShots warnings
        sources { key order name displayName refCount shotCount outputExists }
        conflicts {
          id kind defaultProjectKey
          versions { projectKey order projectName rawJson type prompt duration dialog refIds }
        }
      }
    }`;
    const M_MERGE = `mutation($keys: [ID!]!, $folder: String!, $file: String!, $choices: [MergeConflictChoiceInput!]) {
      mergeProjects(projectKeys: $keys, targetFolder: $folder, fileName: $file, choices: $choices) {
        success projectKey message refCount shotCount conflictCount copiedFiles copiedBytes missingOutputs warnings
      }
    }`;
    const mergeKeys = ['merge_a/part1.json', 'merge_b/part2.json', 'merge_c/part3.json'];
    const mergePreview = (await queryOk(Q_MERGE_PREVIEW, { keys: mergeKeys })).mergeProjectsPreview;
    assert(
      mergePreview.sources.map((source) => `${source.key}:${source.order}:${source.outputExists}`).join('|')
        === 'merge_a/part1.json:1:true|merge_b/part2.json:2:true|merge_c/part3.json:3:true',
      `合併預覽來源順序或 output 狀態不正確，實際：${JSON.stringify(mergePreview.sources)}`,
    );
    assert(mergePreview.totalReferences === 4 && mergePreview.totalShots === 4,
      `扁平合併後應為 4 參考 / 4 分鏡，實際：${mergePreview.totalReferences}/${mergePreview.totalShots}`);
    assert(mergePreview.conflicts.length === 2, `應有 2 個重名衝突，實際：${mergePreview.conflicts.length}`);
    const refConflict = mergePreview.conflicts.find((item) => item.kind === 'ref' && item.id === 'ref_shared');
    assert(refConflict && refConflict.defaultProjectKey === 'merge_a/part1.json' && refConflict.versions.length === 3,
      `ref_shared 衝突應有 3 個版本且預設為 #1，實際：${JSON.stringify(refConflict)}`);
    assert(refConflict.versions.map((version) => version.order).join(',') === '1,2,3'
      && refConflict.versions[1].prompt === 'B shared prompt' && refConflict.versions[1].rawJson.includes('keepB'),
    '衝突版本應保留順序與原始 JSON 未知欄位');
    const shotConflict = mergePreview.conflicts.find((item) => item.kind === 'shot' && item.id === 'shot_shared');
    assert(shotConflict && shotConflict.versions.length === 3
      && shotConflict.versions[2].duration === 4 && shotConflict.versions[2].dialog === 'C line'
      && shotConflict.versions[2].refIds.join(',') === 'ref_shared,ref_c',
    `shot_shared 衝突版本內容不正確，實際：${JSON.stringify(shotConflict)}`);

    const defaultMerge = (await queryOk(M_MERGE, {
      keys: mergeKeys, folder: 'merged', file: 'all', choices: [],
    })).mergeProjects;
    assert(defaultMerge.success && defaultMerge.projectKey === 'merged/all.json',
      `合併應建立 merged/all.json，實際：${JSON.stringify(defaultMerge)}`);
    assert(defaultMerge.refCount === 4 && defaultMerge.shotCount === 4 && defaultMerge.conflictCount === 2,
      `合併統計不正確，實際：${JSON.stringify(defaultMerge)}`);
    assert(defaultMerge.copiedFiles === 10, `預設合併應複製 10 個檔案，實際：${defaultMerge.copiedFiles}`);

    const mergedPath = path.join(tempRoot, 'merged', 'all.json');
    const mergedJson = JSON.parse(await fs.readFile(mergedPath, 'utf8'));
    assert(mergedJson.meta?.note === 'from_a', '頂層其他欄位應沿用順序最前面的專案');
    assert(mergedJson.references.map((item) => item.id).join(',') === 'ref_shared,ref_a,ref_b,ref_c',
      `references 扁平順序不正確：${mergedJson.references.map((item) => item.id).join(',')}`);
    assert(mergedJson.shots.map((item) => item.id).join(',') === 'shot_shared,shot_a,shot_b,shot_c',
      `shots 扁平順序不正確：${mergedJson.shots.map((item) => item.id).join(',')}`);
    assert(mergedJson.references[0].prompt === 'A shared prompt' && mergedJson.references[0].custom === 'keepA',
      '預設應採用最優先（A）版本並保留未知欄位');
    assert(mergedJson.shots[0].prompt === 'A shared shot' && mergedJson.shots[0].extra === 1,
      '預設分鏡應採用最優先（A）版本並保留未知欄位');
    assert(mergedJson.references.find((item) => item.id === 'ref_b').type === 'audio', 'audio 參考類型應保留');

    const mergedOut = path.join(tempRoot, 'merged', 'output', 'all');
    const mergeFileExists = async (rel, baseDir = mergedOut) => {
      try {
        await fs.stat(path.join(baseDir, rel));
        return true;
      } catch {
        return false;
      }
    };
    assert(await mergeFileExists('refs/ref_shared/plate_a1.png')
      && !(await mergeFileExists('refs/ref_shared/plate_b1.png'))
      && !(await mergeFileExists('refs/ref_shared/plate_c.png')),
    '重名參考只應複製被選用版本（A）的檔案');
    assert(await mergeFileExists('refs/ref_a/plate_a.png')
      && await mergeFileExists('refs/ref_b/voice.wav')
      && await mergeFileExists('refs/ref_c/plate_c.png'),
    '各來源未衝突的參考檔案都應複製');
    assert(await mergeFileExists('video/shot_shared/clip_a.mp4')
      && !(await mergeFileExists('video/shot_shared/clip_b.mp4'))
      && !(await mergeFileExists('video/shot_shared/clip_c.mp4')),
    '重名分鏡只應複製被選用版本（A）的檔案');
    assert(await mergeFileExists('video/shot_a/clip_a.mp4')
      && await mergeFileExists('video/shot_b/clip_b.mp4')
      && await mergeFileExists('video/shot_c/clip_c.mp4'),
    '各來源未衝突的分鏡影片都應複製');
    assert(await mergeFileExists('final_a.mp4') && await mergeFileExists('final_b.mp4'),
      '其他輸出檔（例如 final_*.mp4）應複製到新專案 output');
    assert(!(await mergeFileExists('video/render_jobs.json'))
      && !(await mergeFileExists('video/download_report.json'))
      && !(await mergeFileExists('refs/refs_report.json')),
    '背景下載狀態檔與報告不應複製');
    const sourceOldStat = await fs.stat(path.join(tempRoot, 'merge_a', 'output', 'part1', 'refs', 'ref_a', 'plate_a.png'));
    const copiedOldStat = await fs.stat(path.join(mergedOut, 'refs', 'ref_a', 'plate_a.png'));
    assert(Math.abs(sourceOldStat.mtimeMs - copiedOldStat.mtimeMs) < 2000,
      '複製檔案應保留原 mtime，讓編輯器自動取最新的順序和來源一致');

    const mergedDetail = (await queryOk(Q_PROJECT, { key: 'merged/all.json' })).project;
    assert(mergedDetail && mergedDetail.data.references.length === 4 && mergedDetail.data.shots.length === 4,
      '合併後專案應可被編輯器載入並看到 4 參考 / 4 分鏡');
    assert(mergedDetail.assets.refs.find((asset) => asset.refId === 'ref_shared')?.files.join(',') === 'plate_a1.png',
      '合併後 ref_shared 應只看到被選用版本的檔案');
    assert(mergedDetail.assets.videos.find((asset) => asset.shotId === 'shot_shared')?.files.join(',') === 'clip_a.mp4',
      '合併後 shot_shared 應只看到被選用版本的影片');
    const projectsAfterMerge = (await queryOk(Q_PROJECTS)).projects.map((project) => project.key);
    assert(projectsAfterMerge.includes('merged/all.json'), '專案列表應出現合併後的新專案');

    const pickedMerge = (await queryOk(M_MERGE, {
      keys: mergeKeys,
      folder: 'merged',
      file: 'picked.json',
      choices: [
        { kind: 'ref', id: 'ref_shared', projectKey: 'merge_b/part2.json' },
        { kind: 'shot', id: 'shot_shared', projectKey: 'merge_c/part3.json' },
      ],
    })).mergeProjects;
    assert(pickedMerge.success && pickedMerge.projectKey === 'merged/picked.json' && pickedMerge.conflictCount === 2,
      `指定版本合併應成功，實際：${JSON.stringify(pickedMerge)}`);
    const pickedJson = JSON.parse(await fs.readFile(path.join(tempRoot, 'merged', 'picked.json'), 'utf8'));
    assert(pickedJson.references[0].id === 'ref_shared'
      && pickedJson.references[0].prompt === 'B shared prompt'
      && pickedJson.references[0].custom === 'keepB',
    '選擇 B 版本後內容應來自 B，且位置仍在最前面');
    assert(pickedJson.shots[0].id === 'shot_shared'
      && pickedJson.shots[0].prompt === 'C shared shot'
      && pickedJson.shots[0].extra === 3,
    '選擇 C 版本後分鏡內容應來自 C，且位置仍在最前面');
    const pickedOut = path.join(tempRoot, 'merged', 'output', 'picked');
    assert(await mergeFileExists('refs/ref_shared/plate_b1.png', pickedOut)
      && !(await mergeFileExists('refs/ref_shared/plate_a1.png', pickedOut))
      && !(await mergeFileExists('refs/ref_shared/plate_c.png', pickedOut)),
    'ref_shared 只應複製被選用（B）版本的檔案');
    assert(await mergeFileExists('video/shot_shared/clip_c.mp4', pickedOut)
      && !(await mergeFileExists('video/shot_shared/clip_a.mp4', pickedOut))
      && !(await mergeFileExists('video/shot_shared/clip_b.mp4', pickedOut)),
    'shot_shared 只應複製被選用（C）版本的檔案');

    const partialMerge = (await queryOk(M_MERGE, {
      keys: ['merge_a/part1.json', 'merge_d/part4.json'],
      folder: 'merged',
      file: 'partial.json',
    })).mergeProjects;
    assert(partialMerge.success && partialMerge.refCount === 3 && partialMerge.shotCount === 3,
      `缺少 output 的來源仍應完成 JSON 合併，實際：${JSON.stringify(partialMerge)}`);
    assert(partialMerge.missingOutputs.length === 1 && partialMerge.missingOutputs[0] === 'merge_d/part4.json',
      `missingOutputs 應標出來源，實際：${JSON.stringify(partialMerge.missingOutputs)}`);
    assert(partialMerge.copiedFiles === 5, `只應複製有 output 來源的 5 個檔案，實際：${partialMerge.copiedFiles}`);

    const mergeDupErr = await mutationError(
      'query($keys: [ID!]!) { mergeProjectsPreview(projectKeys: $keys) { totalReferences } }',
      { keys: ['merge_a/part1.json', 'merge_a/part1.json'] },
    );
    assert(mergeDupErr.includes('重複'), `重複選取專案應被拒絕，實際：${mergeDupErr}`);
    const mergeFewErr = await mutationError(
      'query($keys: [ID!]!) { mergeProjectsPreview(projectKeys: $keys) { totalReferences } }',
      { keys: ['merge_a/part1.json'] },
    );
    assert(mergeFewErr.includes('至少選擇 2 個'), `少於 2 個專案應被拒絕，實際：${mergeFewErr}`);
    const mergeExistsErr = await mutationError(M_MERGE, { keys: mergeKeys, folder: 'merged', file: 'all' });
    assert(mergeExistsErr.includes('已存在'), `目標已存在應被拒絕，實際：${mergeExistsErr}`);
    const mergeBadChoiceErr = await mutationError(M_MERGE, {
      keys: mergeKeys,
      folder: 'merged',
      file: 'bad_choice',
      choices: [{ kind: 'ref', id: 'ref_a', projectKey: 'merge_b/part2.json' }],
    });
    assert(mergeBadChoiceErr.includes('沒有來自'), `不合法的版本來源應被拒絕，實際：${mergeBadChoiceErr}`);
    assert(!(await mergeFileExists('bad_choice.json', path.join(tempRoot, 'merged'))), '驗證失敗不應建立專案檔');
    const mergeUnknownChoiceErr = await mutationError(M_MERGE, {
      keys: mergeKeys,
      folder: 'merged',
      file: 'bad_choice2',
      choices: [{ kind: 'ref', id: 'nope', projectKey: 'merge_a/part1.json' }],
    });
    assert(mergeUnknownChoiceErr.includes('找不到要套用選擇的元素'), `不存在的元素選擇應被拒絕，實際：${mergeUnknownChoiceErr}`);
    const mergeBadFileErr = await mutationError(M_MERGE, { keys: mergeKeys, folder: 'merged', file: '../evil' });
    assert(mergeBadFileErr.includes('不合法的檔名'), `非法檔名應被拒絕，實際：${mergeBadFileErr}`);

    const appSourceForMerge = await (await fetch(`${base}/app.js`)).text();
    const htmlSourceForMerge = await (await fetch(`${base}/`)).text();
    assert(htmlSourceForMerge.includes('id="open-merge"') && htmlSourceForMerge.includes('id="merge-view"'),
      '首頁應有合併專案 JSON 入口與專用頁面容器');
    assert(appSourceForMerge.includes('merge-json-next') && appSourceForMerge.includes('mergeProjectsPreview')
      && appSourceForMerge.includes('重名元素'),
    '前端應有合併 JSON 的精靈頁與重名版本選擇');
    assert(appSourceForMerge.includes('function visibleProjects()')
      && appSourceForMerge.includes('return visibleProjects();')
      && appSourceForMerge.includes('沒有符合搜尋的專案'),
    '合併頁可選專案清單應與左側列表共用 visibleProjects 的搜尋與排序');
    checks.push('mergeProjectsPreview / mergeProjects 合併專案 JSON 與複製 output');

    // 12f-2. 新增專案 + 專案連結（A → B）與同步提示詞
    const newProjectDir = instance.config.newProjectDir;
    assert(newProjectDir === 'default_story', `新專案預設資料夾應為 default_story，實際：${newProjectDir}`);
    const health = await (await fetch(`${base}/health`)).json();
    assert(health.newProjectDir === 'default_story', 'health 應回報 newProjectDir');

    const M_CREATE = `mutation($f: String!) {
      createProject(fileName: $f) { success projectKey folderName fileName message }
    }`;
    const created = (await queryOk(M_CREATE, { f: 'linked_target' })).createProject;
    assert(
      created.success && created.projectKey === 'default_story/linked_target.json'
      && created.folderName === 'default_story' && created.fileName === 'linked_target.json',
      `createProject 應在預設資料夾建立專案，實際 ${JSON.stringify(created)}`,
    );
    const createdDisk = JSON.parse(await fs.readFile(path.join(tempRoot, 'default_story', 'linked_target.json'), 'utf8'));
    assert(
      Array.isArray(createdDisk.references) && createdDisk.references.length === 0
      && Array.isArray(createdDisk.shots) && createdDisk.shots.length === 0,
      '新專案應是符合結構的空 JSON（references / shots 空陣列）',
    );

    const createdList = (await queryOk(Q_PROJECTS)).projects.some((item) => item.key === created.projectKey);
    assert(createdList, '新專案應出現在專案列表');
    const createdDetail = (await queryOk(Q_PROJECT, { key: created.projectKey })).project;
    assert(createdDetail && createdDetail.data.shots.length === 0, '新專案查詢應可讀取（0 分鏡）');
    assert(
      createdDetail.data.metadata.generation.width === 352 && createdDetail.data.metadata.links.length === 0,
      '新專案應有預設生成設定且沒有連結',
    );

    const duplicate = await mutationError(M_CREATE, { f: 'linked_target.json' });
    assert(duplicate.includes('已存在'), `重複建立應被拒絕，實際：${duplicate}`);
    const badName = await mutationError(M_CREATE, { f: '../escape' });
    assert(badName.includes('不合法'), `不合法檔名應被拒絕，實際：${badName}`);

    const second = (await queryOk(M_CREATE, { f: 'linked_target2' })).createProject;
    assert(second.success && second.projectKey === 'default_story/linked_target2.json', '應可建立第二個目標專案');
    checks.push('新增空白專案（預設資料夾／重複與非法檔名）');

    // 先讓兩個目標有自己的名稱與生成設定，同步後必須保留。
    await queryOk(`mutation($k: ID!, $n: String) {
      updateProjectInfo(projectKey: $k, name: $n) { success }
    }`, { k: created.projectKey, n: '大尺寸專案' });
    await queryOk(M_GENERATION, { k: created.projectKey, w: 960, h: 544, t: false });
    await queryOk(`mutation($k: ID!, $n: String) {
      updateProjectInfo(projectKey: $k, name: $n) { success }
    }`, { k: second.projectKey, n: '第二目標' });

    const M_SET_LINK = `mutation($k: ID!, $t: ID!) {
      setProjectLink(projectKey: $k, targetKey: $t) {
        success projectKey message links { targetKey targetName targetExists }
      }
    }`;
    const linked = (await queryOk(M_SET_LINK, { k: 'demo/story.json', t: created.projectKey })).setProjectLink;
    assert(
      linked.success && linked.links.length === 1
      && linked.links[0].targetKey === created.projectKey
      && linked.links[0].targetExists === true && linked.links[0].targetName === '大尺寸專案',
      `A 應建立到 B 的連結，實際 ${JSON.stringify(linked)}`,
    );
    const linkedAgain = (await queryOk(M_SET_LINK, { k: 'demo/story.json', t: created.projectKey })).setProjectLink;
    assert(linkedAgain.links.length === 1, '重複新增同一目標不應產生重複連結');
    const linkedSecond = (await queryOk(M_SET_LINK, { k: 'demo/story.json', t: second.projectKey })).setProjectLink;
    assert(
      linkedSecond.links.length === 2 && linkedSecond.links.some((link) => link.targetKey === second.projectKey),
      `A 應可連結多個目標，實際 ${JSON.stringify(linkedSecond.links)}`,
    );

    const storedLinks = JSON.parse(await fs.readFile(path.join(demoDir, 'story.metadata.json'), 'utf8'));
    assert(
      Array.isArray(storedLinks.links) && storedLinks.links.length === 2 && !('link' in storedLinks),
      'metadata 應以 links 陣列儲存（相容舊 link 讀取，但寫入只用 links）',
    );

    const targetAfterLink = (await queryOk(Q_PROJECT, { key: created.projectKey })).project;
    assert(targetAfterLink.data.metadata.links.length === 0, 'B 不應自動反向連結到 A');
    const secondAfterLink = (await queryOk(Q_PROJECT, { key: second.projectKey })).project;
    assert(secondAfterLink.data.metadata.links.length === 0, '第二個目標也不應自動反向連結到 A');

    const selfLink = await mutationError(M_SET_LINK, { k: created.projectKey, t: created.projectKey });
    assert(selfLink.includes('自己'), `連結自己應被拒絕，實際：${selfLink}`);
    const missingLink = await mutationError(M_SET_LINK, { k: 'demo/story.json', t: 'default_story/nope.json' });
    assert(missingLink.includes('找不到'), `連結不存在的專案應被拒絕，實際：${missingLink}`);
    checks.push('專案連結 1 對多（單向、去重與目標驗證）');

    // 舊版單一 link 物件仍應被讀成 links 陣列。
    const secondMetaPath = path.join(tempRoot, 'default_story', 'linked_target2.metadata.json');
    const secondMeta = JSON.parse(await fs.readFile(secondMetaPath, 'utf8'));
    secondMeta.link = { targetKey: 'demo/story.json' };
    delete secondMeta.links;
    await fs.writeFile(secondMetaPath, `${JSON.stringify(secondMeta, null, 2)}\n`, 'utf8');
    const legacyDetail = (await queryOk(Q_PROJECT, { key: second.projectKey })).project;
    assert(
      legacyDetail.data.metadata.links.length === 1
      && legacyDetail.data.metadata.links[0].targetKey === 'demo/story.json',
      '舊版 link 物件應相容轉成 links 陣列',
    );

    const M_SYNC_LINK = `mutation($k: ID!, $t: ID) {
      syncProjectLink(projectKey: $k, targetKey: $t) {
        success projectKey message syncedCount failedCount
        targets { targetKey ok message refCount shotCount byteSize warnings }
      }
    }`;
    const sourceDiskText = await fs.readFile(path.join(demoDir, 'story.json'), 'utf8');

    // 指定 targetKey 時只同步該目標（UI 每個目標各有一顆同步按鈕）。
    const secondBeforeSingle = await fs.readFile(path.join(tempRoot, 'default_story', 'linked_target2.json'), 'utf8');
    const singleSynced = (await queryOk(M_SYNC_LINK, {
      k: 'demo/story.json',
      t: created.projectKey,
    })).syncProjectLink;
    assert(
      singleSynced.success && singleSynced.syncedCount === 1 && singleSynced.targets.length === 1
      && singleSynced.targets[0].targetKey === created.projectKey
      && singleSynced.targets[0].ok,
      `指定目標時只應同步該目標，實際 ${JSON.stringify(singleSynced)}`,
    );
    const secondAfterSingle = await fs.readFile(path.join(tempRoot, 'default_story', 'linked_target2.json'), 'utf8');
    assert(secondAfterSingle === secondBeforeSingle, '指定目標同步不應碰其他連結目標');
    const firstAfterSingle = JSON.parse(await fs.readFile(path.join(tempRoot, 'default_story', 'linked_target.json'), 'utf8'));
    assert(firstAfterSingle.shots[2].prompt === 'raw overwritten', '指定目標應收到來源劇本');
    checks.push('指定單一目標同步');

    const notLinked = await mutationError(M_SYNC_LINK, { k: 'demo/story.json', t: 'demo/nope.json' });
    assert(notLinked.includes('不在連結清單'), `同步未連結的目標應被拒絕，實際：${notLinked}`);

    const linkSynced = (await queryOk(M_SYNC_LINK, { k: 'demo/story.json' })).syncProjectLink;
    assert(
      linkSynced.success && linkSynced.syncedCount === 2 && linkSynced.failedCount === 0
      && linkSynced.targets.length === 2 && linkSynced.targets.every((item) => item.ok),
      `同步應覆蓋全部連結目標，實際 ${JSON.stringify(linkSynced)}`,
    );
    assert(
      linkSynced.targets.every((item) => item.refCount === 2 && item.shotCount === 3 && item.byteSize > 0),
      '每個目標都應回傳寫入後的統計',
    );

    for (const targetKey of [created.projectKey, second.projectKey]) {
      const targetFile = path.join(tempRoot, 'default_story', `${targetKey.split('/')[1]}`);
      const targetDiskText = await fs.readFile(targetFile, 'utf8');
      assert(
        JSON.stringify(JSON.parse(targetDiskText)) === JSON.stringify(JSON.parse(sourceDiskText)),
        `同步後 ${targetKey} 的劇本 JSON 應與來源完全相同（含未知欄位）`,
      );
    }
    const sourceAfterSync = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8'));
    assert(sourceAfterSync.shots[2].prompt === 'raw overwritten', '同步不應改動來源劇本');

    const targetDetail = (await queryOk(Q_PROJECT, { key: created.projectKey })).project;
    assert(
      targetDetail.data.metadata.name === '大尺寸專案'
      && targetDetail.data.metadata.generation.width === 960
      && targetDetail.data.metadata.generation.height === 544
      && targetDetail.data.metadata.generation.turbo === false,
      '同步只改劇本 JSON，目標名稱與生成設定必須保留',
    );
    assert(targetDetail.data.shots[2].prompt === 'raw overwritten', '目標查詢應立即看到同步後的提示詞');
    const secondDetail = (await queryOk(Q_PROJECT, { key: second.projectKey })).project;
    assert(secondDetail.data.metadata.name === '第二目標', '第二個目標的名稱也必須保留');
    checks.push('同步提示詞覆蓋全部連結並保留各目標 metadata');

    // 單一目標失敗（檔案被刪）不應中止其他目標。
    const secondTargetFile = path.join(tempRoot, 'default_story', 'linked_target2.json');
    await fs.rm(secondTargetFile);
    const partial = (await queryOk(M_SYNC_LINK, { k: 'demo/story.json' })).syncProjectLink;
    const partialFails = partial.targets.filter((item) => !item.ok);
    assert(
      partial.syncedCount === 1 && partial.failedCount === 1
      && partial.targets.length === 2 && partialFails.length === 1
      && partialFails[0].targetKey === second.projectKey
      && partialFails[0].message.includes('不存在'),
      `單一目標失敗仍應同步其他目標，實際 ${JSON.stringify(partial)}`,
    );
    await fs.writeFile(secondTargetFile, `${JSON.stringify({ references: [], shots: [] }, null, 2)}\n`, 'utf8');
    checks.push('單一目標失敗不影響其他目標');

    // 移除單一連結：再同步時不應再碰被移除的目標。
    const M_REMOVE_LINK = `mutation($k: ID!, $t: ID!) {
      removeProjectLink(projectKey: $k, targetKey: $t) {
        success projectKey message links { targetKey targetName targetExists }
      }
    }`;
    const secondDiskBefore = await fs.readFile(path.join(tempRoot, 'default_story', 'linked_target2.json'), 'utf8');
    const removed = (await queryOk(M_REMOVE_LINK, { k: 'demo/story.json', t: second.projectKey })).removeProjectLink;
    assert(
      removed.success && removed.links.length === 1 && removed.links[0].targetKey === created.projectKey,
      `移除單一連結後應只剩另一個目標，實際 ${JSON.stringify(removed.links)}`,
    );
    const resync = (await queryOk(M_SYNC_LINK, { k: 'demo/story.json' })).syncProjectLink;
    assert(
      resync.syncedCount === 1 && resync.targets.length === 1
      && resync.targets[0].targetKey === created.projectKey,
      '移除後的同步只應處理剩下的目標',
    );
    const secondDiskAfter = await fs.readFile(path.join(tempRoot, 'default_story', 'linked_target2.json'), 'utf8');
    assert(secondDiskAfter === secondDiskBefore, '已移除的目標不應被再次覆蓋');
    checks.push('移除單一連結');

    const M_CLEAR_LINKS = `mutation($k: ID!) {
      clearProjectLinks(projectKey: $k) { success projectKey message links { targetKey } }
    }`;
    const cleared = (await queryOk(M_CLEAR_LINKS, { k: 'demo/story.json' })).clearProjectLinks;
    assert(cleared.success && cleared.links.length === 0, '全部解除後 links 應為空陣列');
    const syncAfterClear = await mutationError(M_SYNC_LINK, { k: 'demo/story.json' });
    assert(syncAfterClear.includes('尚未建立'), `沒有連結時同步應被拒絕，實際：${syncAfterClear}`);
    checks.push('解除全部連結');

    // 12g. 批次生成所需的依序呼叫（逐筆 mutation 都應建立新版本並自動選用）
    const batchRefIds = ['ref_hero', 'ref_room'];
    for (const refId of batchRefIds) {
      await queryOk(`mutation($k: ID!, $r: ID!) {
        generateRefImage(projectKey: $k, refId: $r) { success }
      }`, { k: 'demo/story.json', r: refId });
    }
    detail = (await queryOk(Q_PROJECT, { key: 'demo/story.json' })).project;
    assert(detail.assets.refs.every((ref) => ref.files.length >= 2), '批次生成後每個 ref 都應有新版本');
    assert(detail.data.metadata.selectedRefs.length === 2, '批次生成後仍應保留 2 個已選用 ref');
    checks.push('逐筆批次生成的版本與選用狀態');

    // 13. 靜態資源安全限制
    const traversal = await fetch(`${base}/assets/demo/%2e%2e/story.json`);
    assert([403, 404].includes(traversal.status), `路徑穿越應被拒絕，實際 ${traversal.status}`);
    const storyLeak = await fetch(`${base}/assets/demo/story.json`);
    assert([403, 404].includes(storyLeak.status), `劇本 JSON 不應被靜態服務，實際 ${storyLeak.status}`);
    const metadataLeak = await fetch(`${base}/assets/demo/story.metadata.json`);
    assert([403, 404].includes(metadataLeak.status), `metadata 不應被靜態服務，實際 ${metadataLeak.status}`);
    checks.push('靜態資源路徑限制');

    // 14. 錯誤處理
    const notFound = (await queryOk(Q_PROJECT, { key: 'demo/nope.json' })).project;
    assert(notFound === null, '不存在的專案應回傳 null');
    const badKeyMessage = await mutationError(`mutation($k: ID!) {
      mergeProjectVideos(projectKey: $k) { success }
    }`, { k: '../escape.json' });
    assert(badKeyMessage.includes('projectKey'), `非法 key 應回錯，實際：${badKeyMessage}`);
    const badFileMessage = await mutationError(`mutation($k: ID!, $r: ID!, $f: String!) {
      selectRefImage(projectKey: $k, refId: $r, fileName: $f) { success }
    }`, { k: 'demo/story.json', r: 'ref_hero', f: '../story.json' });
    assert(badFileMessage.includes('不合法') || badFileMessage.includes('找不到'), `非法檔名應被拒絕，實際：${badFileMessage}`);
    checks.push('錯誤處理與路徑防護');

    // 15. UI 與 GraphiQL
    const home = await fetch(`${base}/`);
    assert(home.status === 200 && (await home.text()).includes('小說轉視頻'), '首頁應可讀取');
    const appJs = await fetch(`${base}/app.js`);
    assert(appJs.status === 200, 'app.js 應可讀取');
    const appJsText = await appJs.text();
    // 前端的 document 必須宣告並傳入 $shotIds，否則單鏡按鈕會投稿全部分鏡。
    const submitDocMatch = appJsText.match(/const M_SUBMIT_VIDEO_BATCH = `([\s\S]*?)`;/);
    assert(submitDocMatch, '找不到前端 M_SUBMIT_VIDEO_BATCH document');
    const frontSubmit = (await queryOk(submitDocMatch[1], {
      projectKey: 'demo/story.json',
      shotIds: ['shot_01'],
    })).submitVideoBatch;
    assert(
      frontSubmit.submitted === 1 && frontSubmit.items.length === 1 && frontSubmit.items[0].shotId === 'shot_01',
      `前端單鏡投稿 document 必須只提交一個分鏡，實際：${JSON.stringify(frontSubmit)}`,
    );
    checks.push('前端單鏡投稿 document 只提交指定分鏡');
    // 頁面同時有字幕燒錄面板（也是 .upload-panel），YouTube 上傳必須限定 .youtube-panel。
    const youtubePanelQueries = appJsText.match(/document\.querySelector\('\.youtube-panel'\)/g) || [];
    assert(youtubePanelQueries.length >= 2, 'YouTube 上傳與表單同步都必須查詢 .youtube-panel');
    assert(
      !/document\.querySelector\('\.upload-panel'\)/.test(appJsText),
      '不可用 .upload-panel 查詢 YouTube 面板，會誤抓字幕燒錄面板',
    );
    checks.push('YouTube 上傳面板查詢限定 .youtube-panel');
    // 分鏡卡片的「標記瑕疵」開關：前端 document 要宣告 $flagged，事件要接上 toggleFlag。
    const flagDocMatch = appJsText.match(/const M_TOGGLE_FLAG = `([\s\S]*?)`;/);
    assert(flagDocMatch && flagDocMatch[1].includes('$flagged'), '前端 M_TOGGLE_FLAG 必須宣告 $flagged');
    assert(appJsText.includes('data-action="toggle-flag"'), '分鏡卡片應有標記瑕疵開關');
    assert(appJsText.includes("input.matches('[data-action=\"toggle-flag\"]')"), 'toggle-flag 需綁定 change 事件');
    const frontFlag = (await queryOk(flagDocMatch[1], {
      projectKey: 'demo/story.json',
      shotId: 'shot_01',
      flagged: true,
    })).setShotFlagged;
    assert(frontFlag.isFlagged === true, '前端標記瑕疵 document 應可標記分鏡');
    await queryOk(flagDocMatch[1], { projectKey: 'demo/story.json', shotId: 'shot_01', flagged: false });
    checks.push('分鏡標記瑕疵開關');
    // 分鏡順序前移／後移：卡片標題要有 ↑／↓ 按鈕，事件接上 moveShot，document 要宣告 $direction。
    const moveDocMatch = appJsText.match(/const M_MOVE_SHOT = `([\s\S]*?)`;/);
    assert(moveDocMatch && moveDocMatch[1].includes('$direction'), '前端 M_MOVE_SHOT 必須宣告 $direction');
    assert(
      appJsText.includes('data-action="move-shot"') && appJsText.includes('data-dir="up"') && appJsText.includes('data-dir="down"'),
      '分鏡卡片應有前移／後移按鈕',
    );
    assert(
      appJsText.includes("action === 'move-shot'") && appJsText.includes('function moveShot('),
      'move-shot 需有對應處理與 moveShot 函式',
    );
    const frontMoveUp = (await queryOk(moveDocMatch[1], {
      projectKey: 'demo/story.json',
      shotId: 'shot_03',
      direction: 'up',
    })).moveShot;
    assert(frontMoveUp.success === true && frontMoveUp.direction === 'up', '前端 moveShot document 應可前移分鏡');
    const frontMoveDown = (await queryOk(moveDocMatch[1], {
      projectKey: 'demo/story.json',
      shotId: 'shot_03',
      direction: 'down',
    })).moveShot;
    assert(frontMoveDown.success === true && frontMoveDown.direction === 'down', '前端 moveShot document 應可後移分鏡');
    const restoredOrder = JSON.parse(await fs.readFile(path.join(demoDir, 'story.json'), 'utf8')).shots.map((shot) => shot.id);
    assert(JSON.stringify(restoredOrder) === JSON.stringify(['shot_01', 'shot_02', 'shot_03']), '前移後再後移應還原分鏡順序');
    checks.push('分鏡前移／後移按鈕');
    // 版本順序固定：選用版本只改標記，不可把選中的檔案移到 chips 最前面。
    assert(!appJsText.includes('sortFiles('), '版本 chips 不可依選用狀態重排（sortFiles 應已移除）');
    const versionChipsBody = appJsText.match(/function versionChips\([\s\S]*?\n\}/);
    assert(versionChipsBody && versionChipsBody[0].includes('files.map('),
      'versionChips 應直接照 files 的固定順序渲染');
    checks.push('版本選用不改變排序');
    // 工具列：分頁、常按動作與下拉選單收在同一列；常按的不可被收進選單。
    assert(appJsText.includes('class="toolbar"'), '專案頁應有統一的工具列');
    assert(!appJsText.includes('renderTabBar('), '分頁應併入工具列，不再有獨立 tab-bar');
    assert(appJsText.includes('renderTabButtons()'), '分頁按鈕應由 renderTabButtons 產生');
    assert(appJsText.includes('data-action="toggle-menu"'), '工具列應有下拉選單切換鈕');
    assert(appJsText.includes("action === 'toggle-menu'"), 'toggle-menu 需有對應處理');
    const toolbarBody = appJsText.match(/function renderToolbar\([\s\S]*?\n\}/);
    assert(toolbarBody, '應有 renderToolbar 函式');
    for (const action of ['sync-durations', 'merge']) {
      assert(toolbarBody[0].includes(`data-action="${action}"`), `工具列應直接顯示 ${action}（常按按鈕不下拉）`);
    }
    assert(toolbarBody[0].includes('renderTabButtons()'), '分頁按鈕應直接放在工具列內');
    assert(/function renderTabButtons\([\s\S]*?data-action="switch-tab"/.test(appJsText), '分頁按鈕需帶 switch-tab');
    assert(toolbarBody[0].includes('data-action="toggle-menu"'), '工具列需含下拉選單');
    assert(!toolbarBody[0].includes('data-action="reload"') || toolbarBody[0].indexOf('menu-panel') < toolbarBody[0].indexOf('data-action="reload"'),
      '重新載入等低頻動作應放在下拉選單內');
    // 分頁已提供 Raw JSON / 發布，工具選單不再重複放捷徑。
    assert(!toolbarBody[0].includes('data-action="toggle-raw"'), '工具選單不應再有 Raw JSON 捷徑');
    assert(!toolbarBody[0].includes('data-action="toggle-upload"'), '工具選單不應再有上傳 YouTube／回分頁捷徑');
    checks.push('工具列整合與下拉選單');
    // 下拉面板必須緊貼按鈕，否則滑出按鈕、還沒進入面板的空隙會讓 :hover 中斷。
    const cssText = await fs.readFile(new URL('../public/style.css', import.meta.url), 'utf8');
    const menuPanelRule = cssText.match(/\.menu-panel \{([\s\S]*?)\n\}/);
    assert(menuPanelRule, '應有 .menu-panel 樣式');
    assert(/top: 100%/.test(menuPanelRule[1]), '下拉面板必須緊貼按鈕（top: 100%）');
    assert(/padding-top:/.test(menuPanelRule[1]), '視覺間距要用面板自身的 padding-top，維持 hover 連續');
    assert(!/calc\(100% \+/.test(menuPanelRule[1]), '不可用 calc(100% + N) 製造空隙，會讓 hover 斷鏈');
    checks.push('下拉選單 hover 不斷鏈');
    // 同時「忽略合併」與「有瑕疵」時，卡片以忽略合併的黃色為準（不可被紅色 .shot-card.flagged 蓋掉）。
    assert(
      /\.shot-card\.ignored\.flagged \{[\s\S]*?border-color: rgba\(251, 191, 36/.test(cssText),
      '同時忽略＋瑕疵時卡片邊框應顯示忽略的黃色',
    );
    assert(
      /\.shot-card\.ignored\.flagged \.media-wrap::after \{[\s\S]*?rgba\(251, 191, 36/.test(cssText),
      '同時忽略＋瑕疵時媒體外框應顯示忽略的黃色',
    );
    assert(
      /\.shot-card\.ignored\.flagged \.flagged-flag \{[\s\S]*?var\(--warn\)/.test(cssText)
      && /\.shot-card\.ignored\.flagged \.badge\.danger \{[\s\S]*?var\(--warn\)/.test(cssText),
      '同時忽略＋瑕疵時「有瑕疵」標籤與 badge 應改為忽略的黃色',
    );
    checks.push('瑕疵＋忽略同時顯示忽略黃色');
    // 分鏡卡片：影片區塊／音樂區塊、編輯按鈕移入各自區塊、RAW 編輯整份分鏡 JSON、音樂生成按鈕。
    const shotCardSrc = appJsText.match(/function renderShotCard\([\s\S]*?\n\}/);
    assert(shotCardSrc, '應有 renderShotCard');
    assert(shotCardSrc[0].includes('data-block="video"') && shotCardSrc[0].includes('data-block="music"'),
      '分鏡卡片應分成影片區塊與音樂區塊');
    const titleArea = shotCardSrc[0].split('shot-video-block')[0];
    assert(titleArea.includes('data-action="open-item-raw"') && !titleArea.includes('data-action="edit"'),
      'RAW 按鈕應留在卡片標題列編輯整份分鏡 JSON，編輯按鈕應移出標題列');
    assert(
      titleArea.includes('data-action="toggle-ignore"') && titleArea.includes('data-action="toggle-flag"')
      && titleArea.indexOf('data-action="toggle-flag"') < titleArea.indexOf('data-action="open-item-raw"'),
      '忽略合併與標記瑕疵開關應移到標題列 RAW 按鈕旁（屬於 shot JSON 元素的功能）',
    );
    const afterTitleArea = shotCardSrc[0].split('shot-video-block')[1] || '';
    assert(
      !afterTitleArea.includes('data-action="toggle-ignore"') && !afterTitleArea.includes('data-action="toggle-flag"'),
      '忽略合併與標記瑕疵開關不應留在影片區塊的 card-actions',
    );
    assert(
      shotCardSrc[0].includes("const allowedRefTypes = new Set(generationRefTypes(metadata?.generation))")
      && shotCardSrc[0].includes("${allowed ? 'allowed' : ''}")
      && /\.ref-tag\.allowed \{[\s\S]*?font-weight: 700/.test(cssText),
      '分鏡卡片的參考圖 id 在被引用類型允許時應以粗體（.ref-tag.allowed）顯示',
    );
    assert(
      /shot-video-block[\s\S]*?data-action="edit" data-kind="shot"/.test(shotCardSrc[0])
      && /shot-music-block[\s\S]*?data-action="edit" data-kind="shot-music"/.test(shotCardSrc[0]),
      '影片與音樂區塊應各自有自己的編輯按鈕',
    );
    assert(
      shotCardSrc[0].includes('data-action="generate-music"')
      && shotCardSrc[0].includes('music_prompt')
      && shotCardSrc[0].includes('music_duration'),
      '音樂區塊應顯示音樂提示詞、音樂長度並有生成音樂按鈕',
    );
    assert(
      /function renderEditForm\([\s\S]*?kind === 'shot-music'/.test(appJsText)
      && appJsText.includes('data-field="music_prompt"')
      && appJsText.includes('data-field="music_duration"'),
      '音樂區塊編輯表單應可修改 music_prompt / music_duration',
    );
    assert(
      appJsText.includes('const M_GENERATE_MUSIC')
      && appJsText.includes('function generateShotMusic(')
      && appJsText.includes("action === 'generate-music'"),
      '前端應有 generateShotMusic mutation 與對應事件',
    );
    assert(
      /\.shot-block \{/.test(cssText) && /\.shot-music-block \{/.test(cssText)
      && /\.music-prompt \{/.test(cssText) && /\.music-player audio \{/.test(cssText),
      '分鏡影片／音樂區塊與音樂播放器應有樣式',
    );
    checks.push('分鏡影片／音樂雙區塊與音樂生成按鈕');
    // 燒錄副檔名四種組合：原始 / .subtitled / .music / .subtitled.music。
    assert(burnOutputName('final_x.mp4', { subtitles: true }) === 'final_x.subtitled.mp4', '字幕燒錄應輸出 .subtitled');
    assert(burnOutputName('final_x.mp4', { music: true }) === 'final_x.music.mp4', '音樂燒錄應輸出 .music');
    assert(
      burnOutputName('final_x.music.mp4', { subtitles: true }) === 'final_x.subtitled.music.mp4'
      && burnOutputName('final_x.subtitled.mp4', { music: true }) === 'final_x.subtitled.music.mp4',
      '兩種都燒應輸出 .subtitled.music（順序固定）',
    );
    const bothTags = parseBurnTags('final_x.subtitled.music.mp4');
    assert(bothTags.base === 'final_x' && bothTags.subtitles && bothTags.music, 'parseBurnTags 應拆出兩種標記');
    assert(hasBurnedSubtitle('final_x.subtitled.music.mp4') && hasBurnedMusic('final_x.subtitled.music.mp4'), '雙燒成品應同時算已燒字幕與音樂');
    assert(!hasBurnedSubtitle('final_x.music.mp4') && !hasBurnedMusic('final_x.subtitled.mp4'), '單燒成品不可被誤判成另一種');
    assert(
      appJsText.includes('data-action="burn-music"')
      && appJsText.includes('data-role="burn-timeline"')
      && appJsText.includes('function burnMusic(')
      && appJsText.includes("fetch('/api/music/burn'")
      && appJsText.includes('musicTimelines'),
      '燒錄面板應有音樂時間段選單、燒錄音樂按鈕與 /api/music/burn 呼叫',
    );
    assert(
      appJsText.includes('function hasBurnedMusic(') && appJsText.includes('function burnTagLabel('),
      '前端應以 .subtitled / .music 兩種標記判斷可補燒的組合',
    );
    assert(
      appJsText.includes('data-role="burn-volume"')
      && appJsText.includes('data-role="burn-fade"')
      && appJsText.includes('data-role="burn-duck"')
      && appJsText.includes('function musicMixDefaults('),
      '燒錄面板應有全域音樂音量、淡入淡出秒數與 duck 開關',
    );
    assert(
      appJsText.includes('data-field="music_volume"')
      && appJsText.includes('$musicVolume')
      && appJsText.includes('class="music-volume"'),
      '分鏡音樂區塊應可編輯並顯示 music_volume（百分比）',
    );
    assert(
      /\.burn-mix-fields \{/.test(cssText) && /\.edit-row \{/.test(cssText),
      '混音欄位與音樂編輯雙欄應有樣式',
    );
    checks.push('燒錄副檔名四種組合與音樂燒錄 UI');
    // 已完成專案：左側列表要有標記按鈕，且要能開啟 app-metadata 管理頁。
    const completedDocMatch = appJsText.match(/const M_SET_COMPLETED = `([\s\S]*?)`;/);
    assert(completedDocMatch && completedDocMatch[1].includes('$completed'),
      '前端 M_SET_COMPLETED 必須宣告 $completed，否則標記不會生效');
    const frontCompleted = (await queryOk(completedDocMatch[1], {
      projectKey: 'zeta/story.json',
      completed: true,
    })).setProjectCompleted;
    assert(frontCompleted.isCompleted === true, '前端已完成 document 應可標記專案');
    await queryOk(completedDocMatch[1], { projectKey: 'zeta/story.json', completed: false });
    assert(/data-action="complete-project"/.test(appJsText), '左側列表應有標記完成的按鈕');
    assert(appJsText.includes('renderCompletedView') && appJsText.includes('uncompleteProject'),
      '前端應有 app-metadata 管理頁與取消標記功能');
    const indexHtmlText = await (await fetch(`${base}/`)).text();
    assert(indexHtmlText.includes('id="completed-view"') && indexHtmlText.includes('id="open-completed"'),
      '首頁應有已完成專案管理頁與入口按鈕');
    checks.push('已完成專案管理頁與標記按鈕');
    // 新增專案與專案連結：左側要有入口，專案頁要有目標選單與同步按鈕。
    assert(indexHtmlText.includes('id="create-project"'), '首頁左側應有「新增專案」按鈕');
    assert(appJsText.includes('const M_CREATE_PROJECT') && appJsText.includes('function createProject('),
      '前端應有 M_CREATE_PROJECT 與 createProject');
    assert(appJsText.includes('data-role="link-target"') && appJsText.includes('data-action="set-project-link"'),
      '專案頁應有連結目標選單與新增連結按鈕');
    assert(appJsText.includes('data-action="remove-project-link"') && appJsText.includes('data-action="clear-project-links"'),
      '連結列應可逐一移除與全部解除');
    assert(
      /data-action="sync-project-link" data-target=/.test(appJsText)
      && appJsText.includes('link-chip-sync') && appJsText.includes('link-chip-name'),
      '每個連結目標都應有自己的「同步提示詞」按鈕',
    );
    assert(/const M_SYNC_PROJECT_LINK = `[\s\S]*?\$targetKey/.test(appJsText),
      '前端同步 document 必須宣告 $targetKey，才能只同步單一目標');
    assert(appJsText.includes('M_SYNC_PROJECT_LINK') && appJsText.includes('M_REMOVE_PROJECT_LINK')
      && appJsText.includes('M_SET_PROJECT_LINK') && appJsText.includes('M_CLEAR_PROJECT_LINKS'),
      '前端應有新增／移除／全部解除／同步的 GraphQL document');
    assert(/\.link-bar \{/.test(cssText) && /\.create-project-btn \{/.test(cssText) && /\.link-chip \{/.test(cssText),
      '新增專案、連結列與連結 chips 應有樣式');
    checks.push('新增專案與專案連結 UI');

    // 15b. 專案名稱／排序／上傳標題自動代入
    assert(indexHtmlText.includes('id="sort-toggle"'), '左側應有排序切換按鈕');
    assert(appJsText.includes('sortProjectList') && appJsText.includes("nve.sort"),
      '前端應有 name / key / created 三種排序並記住選擇');
    assert(appJsText.includes('M_UPDATE_PROJECT_INFO') && appJsText.includes('saveProjectInfo'),
      '前端應能儲存專案名稱與簡介');
    assert(appJsText.includes('data-role="project-name"') && appJsText.includes('data-role="project-description"'),
      '專案資訊應有名稱與簡介欄位');
    assert(!/data-role="yt-title"/.test(appJsText) && !/data-role="tt-title"/.test(appJsText),
      '上傳面板不應再有標題輸入框（標題改由專案名稱自動代入）');
    assert(appJsText.includes('projectUploadTitle') && appJsText.includes('projectDescription'),
      '上傳時應自動使用專案名稱與簡介');
    assert(
      appJsText.includes('M_UPDATE_GENERATION')
      && appJsText.includes('data-role="gen-size"')
      && appJsText.includes('data-role="gen-turbo"'),
      '分鏡 tab 應有生成尺寸下拉與 turbo 開關',
    );
    assert(
      appJsText.includes('data-role="gen-ref-type"')
      && appJsText.includes('REF_TYPE_OPTIONS')
      && appJsText.includes("value: 'character'")
      && appJsText.includes("value: 'env'")
      && appJsText.includes("value: 'audio'")
      && appJsText.includes("DEFAULT_REF_TYPES = ['character', 'audio']"),
      '分鏡 tab 應有引用類型勾選（character / env / audio，預設 character + audio）',
    );
    assert(appJsText.includes('refTypes: $refTypes') && appJsText.includes('generation { width height turbo refModel refTypes }'),
      '生成設定 mutation 與查詢應帶 refTypes');
    assert(
      /\.gen-ref-types[\s\S]*?\.gen-check\b/.test(cssText),
      '引用類型勾選群組應有樣式',
    );
    assert(
      appJsText.includes('data-action="toggle-preview"')
      && appJsText.includes('function previewSizeFor(')
      && appJsText.includes('function togglePreview(')
      && appJsText.includes('preview: $preview')
      && appJsText.includes('preview-switch')
      && appJsText.includes('class="preview-hint"'),
      '分鏡影片區塊應有預覽勾選（左側）、預覽尺寸計算與 togglePreview',
    );
    assert(
      /\.preview-switch input:checked[\s\S]*?\.preview-hint/.test(cssText),
      '預覽開關與提示應有樣式',
    );
    checks.push('專案名稱／排序與上傳標題自動代入');

    // 15c. 左側篩選（q）與排序（sort）同步到網址 hash
    const parseRouteBody = appJsText.match(/function parseRoute\(\) \{[\s\S]*?\n\}/);
    const buildHashBody = appJsText.match(/function buildHash\([\s\S]*?\r?\n\}\r?\n\r?\nfunction syncHash/);
    assert(parseRouteBody && parseRouteBody[0].includes("params.get('q')") && parseRouteBody[0].includes("params.get('sort')"),
      'parseRoute 應讀取 hash 的 q 與 sort');
    assert(buildHashBody && buildHashBody[0].includes("params.set('q'") && buildHashBody[0].includes("params.set('sort'"),
      'buildHash 應把篩選 q 與排序 sort 寫進 hash');
    assert(appJsText.includes('state.search = route.q') && appJsText.includes('state.sort = route.sort'),
      'applyRoute 應把 hash 的 q／sort 套回左側篩選與排序');
    assert(/searchInput\.addEventListener\('input',[\s\S]*?syncHash\(\{\}, \{ replace: true \}\)/.test(appJsText),
      '輸入搜尋時應以 replaceState 同步 hash');
    assert(/getElementById\('sort-toggle'\)\.addEventListener\('click',[\s\S]*?syncHash\(\{\}, \{ replace: true \}\)/.test(appJsText),
      '切換排序時應以 replaceState 同步 hash');
    checks.push('左側篩選／排序同步網址 hash');

    const graphiql = await fetch(`${base}/graphql`, { headers: { accept: 'text/html' } });
    assert(graphiql.status === 200 && (await graphiql.text()).includes('GraphiQL'), 'GraphiQL 應可讀取');
    checks.push('Web UI 與 GraphiQL');

    // 16. 真實模式合併走 workspace/tools/concat_videos_from_report.mjs（同時產生字幕）
    const realInstance = await startServer({
      rootDir: tempRoot,
      port: 0,
      useMock: false,
      // 避免測試讀到使用者真實的 tiktok-token.json / app-metadata.json。
      appMetadataPath,
      tiktok: { tokenPath: ttTokenPath, clientSecretPath: path.join(tempRoot, 'tiktok_client_secret.json') },
    }, { quiet: true });
    try {
      const realGql = async (query, variables = {}) => {
        const response = await fetch(`${realInstance.url}/graphql`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query, variables }),
        });
        return response.json();
      };
      // shot_03 沒有影片，先忽略；shot_01 / shot_02 已在 12b 由 autoSelectLatest 補選。
      await realGql(`mutation($k: ID!, $s: ID!, $i: Boolean!) {
        setShotVideoIgnored(projectKey: $k, shotId: $s, ignored: $i) { success }
      }`, { k: 'demo/story.json', s: 'shot_03', i: true });

      const realMerge = (await realGql(`mutation($k: ID!) {
        mergeProjectVideos(projectKey: $k) { success message outputUrl mergedShotIds skippedShotIds subtitleFile }
      }`, { k: 'demo/story.json' })).data.mergeProjectVideos;
      assert(realMerge.success === true, `真實模式合併應成功：${realMerge.message}`);
      assert(realMerge.mergedShotIds.length === 2, `應合併 2 個分鏡，實際 ${realMerge.mergedShotIds.length}`);
      assert(
        realMerge.subtitleFile && realMerge.subtitleFile.endsWith('.srt'),
        `工具合併應產生字幕檔，實際 ${realMerge.subtitleFile}`,
      );
      const srtPath = path.join(demoDir, 'output', 'story', realMerge.subtitleFile);
      assert((await fs.stat(srtPath)).size > 0, '字幕檔應存在且有內容');
      const realFinalName = decodeURIComponent(path.basename(new URL(realMerge.outputUrl, realInstance.url).pathname));
      assert((await fs.stat(path.join(demoDir, 'output', 'story', realFinalName))).size > 0, '工具合併的影片應存在');
      checks.push('concat_videos_from_report 合併 + 字幕');

      // 16-0. crossfade 轉場合併：濾鏡圖改由檔案傳入（-/filter_complex），
      // 避免長專案（數十個分鏡）在 Windows 上超過命令列長度上限而 ENAMETOOLONG。
      const crossMerge = (await realGql(`mutation($k: ID!) {
        mergeProjectVideos(projectKey: $k, transition: "crossfade", transitionSeconds: 0.15) {
          success message outputUrl subtitleFile transition transitionSeconds
        }
      }`, { k: 'demo/story.json' })).data.mergeProjectVideos;
      assert(crossMerge.success === true, `crossfade 轉場合併應成功：${crossMerge.message}`);
      assert(crossMerge.transition === 'crossfade', `應回報 crossfade，實際 ${crossMerge.transition}`);
      assert(
        crossMerge.subtitleFile && crossMerge.subtitleFile.endsWith('.srt'),
        `crossfade 合併應同時產生字幕檔，實際 ${crossMerge.subtitleFile}`,
      );
      const crossSrtPath = path.join(demoDir, 'output', 'story', crossMerge.subtitleFile);
      assert((await fs.stat(crossSrtPath)).size > 0, 'crossfade 字幕檔應存在且有內容');
      const crossFinalName = decodeURIComponent(path.basename(new URL(crossMerge.outputUrl, realInstance.url).pathname));
      const crossFinalPath = path.join(demoDir, 'output', 'story', crossFinalName);
      assert((await fs.stat(crossFinalPath)).size > 0, 'crossfade 合併的影片應存在');
      // 清掉本次產物，避免影響後續成果物清單的斷言。
      await fs.rm(crossFinalPath, { force: true });
      await fs.rm(crossSrtPath, { force: true });
      checks.push('crossfade 轉場合併與字幕（濾鏡圖檔案化）');

      // TikTok 沒有字幕 API：合併產生的 SRT 必須能燒進 final 影片再上傳。
      // 燒錄實作在 workspace/tools/burn_subtitles_into_video.mjs，這裡驗證編輯器叫用工具的流程。
      const burnConfig = await loadConfig({ rootDir: tempRoot, port: 0, useMock: false });
      const burnPath = path.join(demoDir, 'output', 'story', 'burn_check.mp4');
      const burnResult = await burnSubtitlesWithTool(burnConfig, {
        videoPath: path.join(demoDir, 'output', 'story', realFinalName),
        subtitlePath: srtPath,
        outputPath: burnPath,
      });
      assert(burnResult.size > 0, '字幕燒錄應產生非空輸出');
      assert(burnResult.source === 'tool', `應走 workspace 工具燒錄，實際：${burnResult.source}`);
      await fs.rm(burnPath, { force: true });
      checks.push('TikTok 字幕燒錄（workspace 工具）');

      // 16a. 上傳頁的「燒錄字幕」端點：輸出 <原名>.subtitled.<ext>，且成品不可再當來源。
      const burnExt = path.extname(realFinalName);
      const expectedBurnName = `${path.basename(realFinalName, burnExt)}.subtitled${burnExt}`;
      const burnResponse = await fetch(`${realInstance.url}/api/subtitles/burn`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          projectKey: 'demo/story.json',
          videoFile: realFinalName,
          subtitleFile: realMerge.subtitleFile,
        }),
      });
      const burnJson = await burnResponse.json().catch(() => ({}));
      assert(burnResponse.status === 200 && burnJson.ok === true, `燒錄端點應成功，實際：${JSON.stringify(burnJson)}`);
      assert(burnJson.fileName === expectedBurnName, `輸出檔名應為 ${expectedBurnName}，實際 ${burnJson.fileName}`);
      assert((await fs.stat(path.join(ttOutputDir, expectedBurnName))).size > 0, '燒錄端點應產生非空檔案');

      const artifactsAfterBurn = (await realGql(`query($k: ID!) {
        projectArtifacts(projectKey: $k) { videos { name } }
      }`, { k: 'demo/story.json' })).data.projectArtifacts;
      assert(
        artifactsAfterBurn.videos.some((item) => item.name === expectedBurnName),
        '燒錄成品應出現在成果物清單',
      );

      const reBurn = await fetch(`${realInstance.url}/api/subtitles/burn`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          projectKey: 'demo/story.json',
          videoFile: expectedBurnName,
          subtitleFile: realMerge.subtitleFile,
        }),
      });
      const reBurnJson = await reBurn.json().catch(() => ({}));
      assert(reBurn.status === 400 && /\.subtitled/.test(reBurnJson.error || ''), '已含 .subtitled 的影片應被拒絕再燒錄');

      const burnGet = await fetch(`${realInstance.url}/api/subtitles/burn`);
      assert(burnGet.status === 405, '燒錄端點只接受 POST');

      await fs.rm(path.join(ttOutputDir, expectedBurnName), { force: true });
      checks.push('字幕燒錄端點（.subtitled.mp4）');

      // 16a-3. 音樂時間段與音樂燒錄：
      // concat 工具依實際參與合併的分鏡產生 <out>.music.json（被忽略的分鏡不出現），
      // /api/music/burn 依該檔混音；四種副檔名組合（原始 / .subtitled / .music / .subtitled.music）
      // 都要走得通，且同一種不可重複燒。
      const musicRoot = path.join(demoDir, 'output', 'story', 'music');
      for (const [shotId, freq] of [['shot_01', 440], ['shot_02', 550]]) {
        const dir = path.join(musicRoot, shotId);
        await fs.mkdir(dir, { recursive: true });
        await runProcess(realInstance.config.ffmpegPath, [
          '-hide_banner', '-loglevel', 'error', '-y',
          '-f', 'lavfi', '-i', `sine=frequency=${freq}:duration=1`,
          '-ar', '48000', path.join(dir, 'music_test.wav'),
        ]);
      }
      const setMusic = async (shotId, prompt, duration, volume) => {
        const res = await realGql(`mutation($k: ID!, $s: ID!, $p: String!, $d: Float, $mv: Float) {
          updateShot(projectKey: $k, shotId: $s, musicPrompt: $p, musicDuration: $d, musicVolume: $mv) { success }
        }`, { k: 'demo/story.json', s: shotId, p: prompt, d: duration, mv: volume });
        assert(res.data?.updateShot?.success === true, `設定 ${shotId} 音樂提示詞應成功：${JSON.stringify(res)}`);
      };
      await setMusic('shot_01', 'tense strings', 2, 0.5);
      await setMusic('shot_02', 'soft piano', 2, 1.25);

      const musicMerge = (await realGql(`mutation($k: ID!) {
        mergeProjectVideos(projectKey: $k, transition: "crossfade", transitionSeconds: 0.15) {
          success message outputUrl mergedShotIds skippedShotIds subtitleFile musicTimeline
        }
      }`, { k: 'demo/story.json' })).data.mergeProjectVideos;
      assert(musicMerge.success === true, `含音樂的合併應成功：${musicMerge.message}`);
      assert(
        musicMerge.musicTimeline && musicMerge.musicTimeline.endsWith('.music.json'),
        `合併應產生 .music.json 音樂時間段，實際 ${musicMerge.musicTimeline}`,
      );
      const musicTimelinePath = path.join(ttOutputDir, musicMerge.musicTimeline);
      const musicTimeline = JSON.parse(await fs.readFile(musicTimelinePath, 'utf8'));
      assert(
        Array.isArray(musicTimeline.cues) && musicTimeline.cues.length === 2,
        `音樂時間段應有 2 段（shot_01、shot_02），實際 ${musicTimeline.cues?.length}`,
      );
      assert(
        musicTimeline.cues.map((cue) => cue.id).join(',') === 'shot_01,shot_02',
        `音樂時間段只含參與合併的分鏡，實際 ${JSON.stringify(musicTimeline.cues.map((cue) => cue.id))}`,
      );
      assert(
        musicTimeline.cues[0].start_sec === 0
        && musicTimeline.cues[0].end_sec === musicTimeline.cues[1].start_sec
        && musicTimeline.cues[1].end_sec === musicTimeline.expected_duration_sec,
        `音樂時間段應接續並對齊轉場後的總長：${JSON.stringify(musicTimeline.cues)}`,
      );
      assert(
        path.resolve(musicTimeline.music_dir) === path.resolve(musicRoot),
        `music_dir 應指向 output/<劇本>/music，實際 ${musicTimeline.music_dir}`,
      );
      assert(
        musicTimeline.cues[0].volume === 0.5 && musicTimeline.cues[1].volume === 1.25,
        `音樂時間段應帶分鏡 music_volume（未設定預設 1），實際 ${JSON.stringify(musicTimeline.cues.map((cue) => cue.volume))}`,
      );
      const artifactsWithTimeline = (await realGql(`query($k: ID!) {
        projectArtifacts(projectKey: $k) { videos { name } subtitles { name } musicTimelines { name url } }
      }`, { k: 'demo/story.json' })).data.projectArtifacts;
      assert(
        artifactsWithTimeline.musicTimelines.some((item) => item.name === musicMerge.musicTimeline),
        '成果物清單應列出 final_*.music.json',
      );
      checks.push('音樂時間段（.music.json）與成果物列表');

      // 音樂可跨鏡頭：music_duration 比該分鏡的時間格長時，cue 延伸到後續分鏡，
      // 直到音樂長度用完、下一個 cue 開始或影片結束。
      const mergeMusicTimeline = async () => {
        const merged = (await realGql(`mutation($k: ID!) {
          mergeProjectVideos(projectKey: $k) {
            success message outputUrl mergedShotIds skippedShotIds subtitleFile musicTimeline
          }
        }`, { k: 'demo/story.json' })).data.mergeProjectVideos;
        assert(merged.success === true, `跨鏡頭音樂合併應成功：${merged.message}`);
        const timeline = JSON.parse(await fs.readFile(path.join(ttOutputDir, merged.musicTimeline), 'utf8'));
        const finalName = decodeURIComponent(path.basename(new URL(merged.outputUrl, realInstance.url).pathname));
        for (const name of [finalName, merged.subtitleFile, merged.musicTimeline]) {
          if (name) await fs.rm(path.join(ttOutputDir, name), { force: true });
        }
        return timeline;
      };

      await setMusic('shot_02', '', 0, 1);
      await setMusic('shot_01', 'tense strings', 6, 1);
      const spanTimeline = await mergeMusicTimeline();
      assert(
        spanTimeline.cues.length === 1
        && spanTimeline.cues[0].id === 'shot_01'
        && spanTimeline.cues[0].shot_end_sec === 5
        && spanTimeline.cues[0].end_sec === 6
        && spanTimeline.cues[0].duration_sec === 6,
        `music_duration 較長時音樂應跨過後續分鏡（0–6s，分鏡本身 0–5s）：${JSON.stringify(spanTimeline.cues)}`,
      );

      await setMusic('shot_01', 'tense strings', 20, 1);
      await setMusic('shot_02', 'soft piano', 20, 1.25);
      const clampTimeline = await mergeMusicTimeline();
      assert(
        clampTimeline.cues.length === 2
        && clampTimeline.cues[0].end_sec === clampTimeline.cues[1].start_sec
        && clampTimeline.cues[1].end_sec === clampTimeline.expected_duration_sec,
        `跨鏡頭音樂應在下一個 cue 開始或影片結束時收斂：${JSON.stringify(clampTimeline.cues)}`,
      );
      await setMusic('shot_01', 'tense strings', 2, 0.5);
      await setMusic('shot_02', 'soft piano', 2, 1.25);
      checks.push('音樂跨鏡頭延伸（music_duration 長於分鏡）');

      // 忽略含音樂的分鏡：它的音樂不可出現在時間段裡。
      await realGql(`mutation($k: ID!, $s: ID!, $i: Boolean!) {
        setShotVideoIgnored(projectKey: $k, shotId: $s, ignored: $i) { success }
      }`, { k: 'demo/story.json', s: 'shot_02', i: true });
      const ignoredMusicMerge = (await realGql(`mutation($k: ID!) {
        mergeProjectVideos(projectKey: $k) {
          success message outputUrl mergedShotIds skippedShotIds subtitleFile musicTimeline
        }
      }`, { k: 'demo/story.json' })).data.mergeProjectVideos;
      assert(ignoredMusicMerge.success === true, `忽略分鏡後的合併應成功：${ignoredMusicMerge.message}`);
      const ignoredTimeline = JSON.parse(
        await fs.readFile(path.join(ttOutputDir, ignoredMusicMerge.musicTimeline), 'utf8'),
      );
      assert(
        ignoredTimeline.cues.length === 1 && ignoredTimeline.cues[0].id === 'shot_01',
        `被忽略的 shot_02 音樂不應出現在時間段，實際 ${JSON.stringify(ignoredTimeline.cues.map((cue) => cue.id))}`,
      );
      await realGql(`mutation($k: ID!, $s: ID!, $i: Boolean!) {
        setShotVideoIgnored(projectKey: $k, shotId: $s, ignored: $i) { success }
      }`, { k: 'demo/story.json', s: 'shot_02', i: false });
      const ignoredFinalName = decodeURIComponent(path.basename(new URL(ignoredMusicMerge.outputUrl, realInstance.url).pathname));
      await fs.rm(path.join(ttOutputDir, ignoredFinalName), { force: true });
      if (ignoredMusicMerge.subtitleFile) await fs.rm(path.join(ttOutputDir, ignoredMusicMerge.subtitleFile), { force: true });
      if (ignoredMusicMerge.musicTimeline) await fs.rm(path.join(ttOutputDir, ignoredMusicMerge.musicTimeline), { force: true });
      checks.push('忽略分鏡不產生音樂時間段');

      const mmFinalName = decodeURIComponent(path.basename(new URL(musicMerge.outputUrl, realInstance.url).pathname));
      const mmExt = path.extname(mmFinalName);
      const mmBase = path.basename(mmFinalName, mmExt);
      const mmTimeline = musicMerge.musicTimeline;
      const mmSrt = musicMerge.subtitleFile;
      const postBurn = async (pathname, body) => {
        const response = await fetch(`${realInstance.url}${pathname}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ projectKey: 'demo/story.json', ...body }),
        });
        return { status: response.status, json: await response.json().catch(() => ({})) };
      };

      // 原始 + 音樂 → .music.mp4（同時指定全域音量、duck、fade，應存進 metadata）
      const musicBurn = await postBurn('/api/music/burn', {
        videoFile: mmFinalName,
        timelineFile: mmTimeline,
        musicVolume: 0.6,
        duck: false,
        fade: 0.5,
      });
      assert(musicBurn.status === 200 && musicBurn.json.ok === true, `音樂燒錄端點應成功，實際：${JSON.stringify(musicBurn.json)}`);
      assert(
        musicBurn.json.fileName === `${mmBase}.music${mmExt}`,
        `音樂燒錄應輸出 ${mmBase}.music${mmExt}，實際 ${musicBurn.json.fileName}`,
      );
      assert((await fs.stat(path.join(ttOutputDir, musicBurn.json.fileName))).size > 0, '音樂燒錄應產生非空檔案');
      assert(musicBurn.json.tracks === 2, `應混入 2 段音樂，實際 ${musicBurn.json.tracks}`);
      assert(
        musicBurn.json.mix?.volume === 0.6 && musicBurn.json.mix?.duck === false && musicBurn.json.mix?.fade === 0.5,
        `端點應回報套用的混音設定，實際：${JSON.stringify(musicBurn.json.mix)}`,
      );
      const savedMusicMeta = (await realGql(`query($k: ID!) {
        project(key: $k) { data { metadata { music { volume duck fade } } } }
      }`, { k: 'demo/story.json' })).data.project.data.metadata.music;
      assert(
        savedMusicMeta.volume === 0.6 && savedMusicMeta.duck === false && savedMusicMeta.fade === 0.5,
        `混音設定應存進 metadata.music，實際：${JSON.stringify(savedMusicMeta)}`,
      );
      // 工具乾跑：實際音量 = 全域 master × 分鏡 music_volume。
      const dryBurn = await runProcess(process.execPath, [
        path.join(realInstance.config.toolsDir, 'burn_music_into_video.mjs'),
        '--video', path.join(ttOutputDir, mmFinalName),
        '--timeline', musicTimelinePath,
        '--music', musicRoot,
        '--music-volume', '0.5',
        '--no-duck',
        '--fade', '0',
        '--dry-run',
      ], { timeoutMs: 60000 });
      const drySummary = parseLastJson(dryBurn.stdout);
      assert(
        drySummary?.music_volume === 0.5 && drySummary?.duck === false && drySummary?.fade?.enabled === false,
        `乾跑摘要應反映 --music-volume / --no-duck / --fade 0，實際：${JSON.stringify({ music_volume: drySummary?.music_volume, duck: drySummary?.duck, fade: drySummary?.fade })}`,
      );
      assert(
        drySummary.tracks[0].cue_volume === 0.5 && drySummary.tracks[0].effective_volume === 0.25
        && drySummary.tracks[1].cue_volume === 1.25 && drySummary.tracks[1].effective_volume === 0.625,
        `有效音量應為全域 × 分鏡，實際：${JSON.stringify(drySummary.tracks.map((track) => [track.cue_volume, track.effective_volume]))}`,
      );
      assert(
        drySummary.filter_graph.includes('volume=0.25') && drySummary.filter_graph.includes('volume=0.625'),
        '濾鏡圖應使用乘算後的有效音量',
      );
      const badMix = await postBurn('/api/music/burn', {
        videoFile: mmFinalName,
        timelineFile: mmTimeline,
        musicVolume: 5,
      });
      assert(badMix.status === 400 && /音樂音量/.test(badMix.json.error || ''), `非法音樂音量應被拒絕，實際：${JSON.stringify(badMix.json)}`);

      // .music.mp4 + 字幕 → .subtitled.music.mp4
      const bothFromMusic = await postBurn('/api/subtitles/burn', {
        videoFile: `${mmBase}.music${mmExt}`,
        subtitleFile: mmSrt,
      });
      assert(
        bothFromMusic.status === 200 && bothFromMusic.json.fileName === `${mmBase}.subtitled.music${mmExt}`,
        `已燒音樂的影片再燒字幕應輸出 .subtitled.music，實際：${JSON.stringify(bothFromMusic.json)}`,
      );

      // .subtitled.mp4 + 音樂 → .subtitled.music.mp4
      const subOnly = await postBurn('/api/subtitles/burn', { videoFile: mmFinalName, subtitleFile: mmSrt });
      assert(
        subOnly.status === 200 && subOnly.json.fileName === `${mmBase}.subtitled${mmExt}`,
        `字幕燒錄應輸出 .subtitled，實際：${JSON.stringify(subOnly.json)}`,
      );
      const bothFromSub = await postBurn('/api/music/burn', {
        videoFile: `${mmBase}.subtitled${mmExt}`,
        timelineFile: mmTimeline,
      });
      assert(
        bothFromSub.status === 200 && bothFromSub.json.fileName === `${mmBase}.subtitled.music${mmExt}`,
        `已燒字幕的影片再燒音樂應輸出 .subtitled.music，實際：${JSON.stringify(bothFromSub.json)}`,
      );
      assert(
        (await fs.stat(path.join(ttOutputDir, `${mmBase}.subtitled.music${mmExt}`))).size > 0,
        '.subtitled.music 成品應存在且有內容',
      );

      // 同一種不可重複燒。
      const reMusic = await postBurn('/api/music/burn', {
        videoFile: `${mmBase}.subtitled.music${mmExt}`,
        timelineFile: mmTimeline,
      });
      assert(reMusic.status === 400 && /\.music/.test(reMusic.json.error || ''), '已含 .music 的影片應被拒絕再燒音樂');
      const reSubBoth = await postBurn('/api/subtitles/burn', {
        videoFile: `${mmBase}.subtitled.music${mmExt}`,
        subtitleFile: mmSrt,
      });
      assert(reSubBoth.status === 400 && /\.subtitled/.test(reSubBoth.json.error || ''), '已含 .subtitled 的影片應被拒絕再燒字幕');
      const musicBurnGet = await fetch(`${realInstance.url}/api/music/burn`);
      assert(musicBurnGet.status === 405, '音樂燒錄端點只接受 POST');

      for (const name of [
        mmFinalName,
        mmSrt,
        mmTimeline,
        `${mmBase}.music${mmExt}`,
        `${mmBase}.subtitled${mmExt}`,
        `${mmBase}.subtitled.music${mmExt}`,
      ]) {
        if (name) await fs.rm(path.join(ttOutputDir, name), { force: true });
      }
      await setMusic('shot_01', '', 0, 1);
      await setMusic('shot_02', '', 0, 1);
      await fs.rm(musicRoot, { recursive: true, force: true });
      checks.push('音樂燒錄端點與四種副檔名組合（.subtitled / .music）');

      // 16a-2. TikTok 上傳：已含 .subtitled 的影片已自帶字幕，指定的字幕檔應自動忽略。
      const preBurnedName = 'final_preburn_check.subtitled.mp4';
      await fs.copyFile(path.join(ttOutputDir, realFinalName), path.join(ttOutputDir, preBurnedName));
      await fs.writeFile(ttTokenPath, JSON.stringify({
        exchangedAt: new Date().toISOString(),
        ok: true,
        token: {
          access_token: 'test-token',
          expires_in: 7200,
          refresh_token: 'test-refresh',
          scope: 'user.info.basic,video.publish,video.upload',
        },
      }), 'utf8');
      const preBurnedCalls = [];
      globalThis.fetch = async (url, init = {}) => {
        const target = String(url);
        if (target === 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/') {
          preBurnedCalls.push('init');
          return new Response(JSON.stringify({
            data: { publish_id: 'v_preburn_file~1', upload_url: 'https://upload.test/preburn' },
            error: { code: 'ok', message: '', log_id: 'log-preburn' },
          }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        if (target === 'https://upload.test/preburn') {
          preBurnedCalls.push('put');
          return new Response('', { status: 201 });
        }
        return realFetch(url, init);
      };
      try {
        const preBurnedUpload = await realFetch(`${realInstance.url}/api/tiktok/upload`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            projectKey: 'demo/story.json',
            videoFile: preBurnedName,
            subtitleFile: realMerge.subtitleFile,
            mode: 'draft',
          }),
        });
        const preBurnedJson = await preBurnedUpload.json().catch(() => ({}));
        assert(
          preBurnedUpload.status === 200 && preBurnedJson.ok === true,
          `已含 .subtitled 的影片應自動忽略字幕並上傳，實際：${JSON.stringify(preBurnedJson)}`,
        );
        assert(preBurnedJson.burned === false, '預燒影片不應再燒字幕');
        assert(preBurnedJson.subtitleFile === null, '預燒影片回傳的 subtitleFile 應為 null');
        assert(
          preBurnedJson.ignoredSubtitleFile === realMerge.subtitleFile,
          `應回報被忽略的字幕檔，實際：${JSON.stringify(preBurnedJson)}`,
        );
        assert(preBurnedCalls.includes('init') && preBurnedCalls.includes('put'), '忽略字幕後仍應正常上傳影片');
      } finally {
        globalThis.fetch = realFetch;
        await fs.rm(ttTokenPath, { force: true });
        await fs.rm(path.join(ttOutputDir, preBurnedName), { force: true });
      }
      checks.push('TikTok 已燒錄影片自動忽略字幕');

      // 16b. 長台詞必須自動換行，避免燒錄後超出畫面被截掉。
      const longLine = '這是一段非常長的中文字幕用來測試自動換行是否會超出畫面寬度而被截掉'.repeat(2);
      const assProbe = srtToAss(`1\n00:00:00,000 --> 00:00:02,000\n${longLine}\n`, {
        width: 416,
        height: 736,
      });
      assert(assProbe.stats.cueCount === 1, 'ASS 應保留字幕 cue');
      assert(assProbe.ass.includes('PlayResX: 416') && assProbe.ass.includes('PlayResY: 736'), 'ASS 應使用影片實際尺寸');
      assert(assProbe.ass.includes('WrapStyle: 0'), 'ASS 應使用智慧換行');
      assert(assProbe.ass.includes('\\N'), '長台詞應插入換行');
      assert(
        assProbe.stats.maxLineUnits <= assProbe.stats.maxUnits + 0.01,
        `每行字寬應在限制內（${assProbe.stats.maxLineUnits} <= ${assProbe.stats.maxUnits}）`,
      );
      checks.push('TikTok 字幕自動換行（不超出畫面）');
    } finally {
      await realInstance.close().catch(() => {});
    }

    // 17. 工具缺失時：生成要回明確錯誤，合併要退回內建 ffmpeg
    const brokenInstance = await startServer({
      rootDir: tempRoot,
      port: 0,
      useMock: false,
      tools: { dir: path.join(tempRoot, 'no-such-tools') },
    }, { quiet: true });
    try {
      const brokenGql = async (query, variables = {}) => {
        const response = await fetch(`${brokenInstance.url}/graphql`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query, variables }),
        });
        return response.json();
      };
      const refError = await brokenGql(`mutation($k: ID!, $r: ID!) {
        generateRefImage(projectKey: $k, refId: $r) { success }
      }`, { k: 'demo/story.json', r: 'ref_hero' });
      const refMessage = refError.errors?.[0]?.message ?? '';
      assert(refMessage.includes('找不到工具腳本'), `缺少工具時應回明確錯誤，實際：${refMessage}`);

      const refModelFallback = (await brokenGql(`{ refModels { models defaultModel error } }`)).data.refModels;
      assert(refModelFallback.error?.includes('找不到工具腳本'), '模型清單工具缺失時應回報 error 而不是整個查詢失敗');
      assert(refModelFallback.defaultModel === 'moodyRealMix_zitV7.safetensors',
        `查詢失敗時仍應帶 config 預設模型，實際 ${JSON.stringify(refModelFallback)}`);

      const fallbackMerge = (await brokenGql(`mutation($k: ID!) {
        mergeProjectVideos(projectKey: $k) { success message outputUrl }
      }`, { k: 'demo/story.json' })).data.mergeProjectVideos;
      assert(fallbackMerge.success === true, `工具不可用時應退回內建合併，實際：${fallbackMerge.message}`);
      assert(fallbackMerge.message.includes('內建合併'), `訊息應說明已退回內建合併，實際：${fallbackMerge.message}`);
      checks.push('工具缺失的錯誤處理與合併退回');

      // 17b. 磁碟有圖但沒有 metadata：直接取最新圖，不誤報缺少也不寫 metadata
      await fs.rm(metadataPath, { force: true });
      const shotError = await brokenGql(`mutation($k: ID!, $s: ID!) {
        generateShotVideo(projectKey: $k, shotId: $s) { success }
      }`, { k: 'demo/story.json', s: 'shot_01' });
      const shotMessage = shotError.errors?.[0]?.message ?? '';
      assert(!shotMessage.includes('缺少參考圖'), `不應再誤報缺少參考圖，實際：${shotMessage}`);
      assert(shotMessage.includes('找不到工具腳本'), `應通過參考圖檢查後才在工具階段失敗，實際：${shotMessage}`);
      let metadataStillAbsent = false;
      try {
        await fs.stat(metadataPath);
      } catch (error) {
        metadataStillAbsent = error.code === 'ENOENT';
      }
      assert(metadataStillAbsent, '生成影片即使取了最新圖，也不應建立 metadata');
      checks.push('沒有 metadata 時取最新圖且不寫入');
    } finally {
      await brokenInstance.close().catch(() => {});
    }

    // 18. 工具輸出的 JSON 摘要解析（含多段 JSON 與字串內的大括號）
    const sample = [
      '{"queued": 1, "note": "path C:\\\\a{b}\\\\c"}',
      'ref_x -> out/ref_x/plate',
      '{"finished": 1, "failed": []}',
      'some trailing log line',
    ].join('\n');
    const parsed = parseLastJson(sample);
    assert(parsed && parsed.finished === 1, 'parseLastJson 應取出最後一段 JSON');
    assert(parsed.failed.length === 0, 'parseLastJson 應正確解析陣列');
    assert(parseLastJson('no json here') === null, 'parseLastJson 無 JSON 時應回 null');
    checks.push('工具輸出 JSON 解析');

    // 19. Google OAuth 狀態與授權 URL（不實際呼叫 Google）
    const authStatus = await fetch(`${base}/auth/google/status`).then((response) => response.json());
    assert(authStatus.authenticated === false && authStatus.expired === false, '初始應為未登入');
    assert(authStatus.redirectUri.endsWith('/auth/google/callback'), `callback URL 不正確：${authStatus.redirectUri}`);
    const startResponse = await fetch(`${base}/auth/google/start`);
    const startData = await startResponse.json();
    const authUrl = new URL(startData.url);
    const scope = authUrl.searchParams.get('scope') || '';
    assert(scope.includes('https://www.googleapis.com/auth/youtube.upload'), 'scope 應包含 YouTube 上傳');
    assert(scope.includes('https://www.googleapis.com/auth/youtube'), 'scope 應包含 YouTube 管理（建立播放清單／改標題簡介）');
    assert(scope.includes('https://www.googleapis.com/auth/youtube.readonly'), 'scope 應包含 YouTube 唯讀（查詢播放清單）');
    assert(scope.includes('https://www.googleapis.com/auth/youtube.force-ssl'),
      'scope 應包含 youtube.force-ssl，否則 captions.insert / list 會回 403');
    assert(authUrl.searchParams.get('access_type') === 'offline', '應要求 offline access 以取得 refresh token');
    assert(authUrl.searchParams.get('state'), '授權 URL 應帶 CSRF state');
    assert((startResponse.headers.get('set-cookie') || '').includes('nve_oauth_state='), 'start 應設定 state cookie');
    const badCallback = await fetch(`${base}/auth/google/callback?code=fake&state=wrong`);
    assert(badCallback.status === 400, 'state 不符的 callback 應回 400');
    checks.push('Google OAuth 狀態與授權 URL');

    // 20. 本機 token 效期判斷、登出與上傳前的登入檢查
    const mergedOutputDir = path.join(demoDir, 'output', 'story');
    await fs.mkdir(mergedOutputDir, { recursive: true });
    await fs.writeFile(path.join(mergedOutputDir, 'final_test.mp4'), 'fake-video', 'utf8');
    await fs.writeFile(path.join(mergedOutputDir, 'final_test.zh-Hant.srt'),
      '1\n00:00:00,500 --> 00:00:02,000\n你好，世界。\n', 'utf8');
    const uploadWithoutLogin = await fetch(`${base}/api/youtube/upload`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectKey: 'demo/story.json', videoFile: 'final_test.mp4' }),
    });
    assert(uploadWithoutLogin.status === 401, `未登入上傳應回 401，實際 ${uploadWithoutLogin.status}`);
    assert((await uploadWithoutLogin.json()).error.includes('尚未登入'), '未登入訊息應明確');
    const validToken = {
      access_token: 'fake-token',
      token_type: 'Bearer',
      scope: 'openid email profile https://www.googleapis.com/auth/youtube.upload '
        + 'https://www.googleapis.com/auth/youtube.force-ssl '
        + 'https://www.googleapis.com/auth/youtube https://www.googleapis.com/auth/youtube.readonly',
      obtainedAt: new Date().toISOString(),
      expiresIn: 3600,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
    await fs.writeFile(googleTokenPath, `${JSON.stringify(validToken, null, 2)}\n`, 'utf8');
    const validStatus = await fetch(`${base}/auth/google/status`).then((response) => response.json());
    assert(validStatus.authenticated === true && validStatus.scopeOk === true, '有效且完整 scope 的 token 應顯示已登入');

    // 20b. 有 token 但缺 force-ssl：視為需要重新授權，上傳應回 401
    const missingScopeToken = {
      ...validToken,
      scope: 'https://www.googleapis.com/auth/youtube.upload',
    };
    await fs.writeFile(googleTokenPath, `${JSON.stringify(missingScopeToken, null, 2)}\n`, 'utf8');
    const scopeStatus = await fetch(`${base}/auth/google/status`).then((response) => response.json());
    assert(scopeStatus.authenticated === true && scopeStatus.scopeOk === false, '缺 scope 時仍算已登入但 scopeOk 應為 false');
    assert(scopeStatus.missingScopes.includes('https://www.googleapis.com/auth/youtube.force-ssl'),
      '應明確列出缺少的 force-ssl scope');
    const uploadNoScope = await fetch(`${base}/api/youtube/upload`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectKey: 'demo/story.json', videoFile: 'final_test.mp4' }),
    });
    assert(uploadNoScope.status === 401, `缺 scope 上傳應回 401，實際 ${uploadNoScope.status}`);
    assert((await uploadNoScope.json()).error.includes('重新登入'), '缺 scope 訊息應要求重新登入');
    checks.push('缺少字幕 scope 時要求重新授權');

    await fs.writeFile(googleTokenPath, `${JSON.stringify({ ...validToken, expiresAt: new Date(Date.now() - 1000).toISOString() }, null, 2)}\n`, 'utf8');
    const expiredStatus = await fetch(`${base}/auth/google/status`).then((response) => response.json());
    assert(expiredStatus.authenticated === false && expiredStatus.expired === true, '過期 token 應顯示已過期');
    await fs.writeFile(googleTokenPath, `${JSON.stringify(validToken, null, 2)}\n`, 'utf8');
    const logoutResponse = await fetch(`${base}/auth/google/logout`, { method: 'POST' });
    assert(logoutResponse.ok, '登出應成功');
    let tokenStillExists = true;
    try {
      await fs.stat(googleTokenPath);
    } catch (error) {
      tokenStillExists = error.code !== 'ENOENT';
    }
    assert(!tokenStillExists, '登出應刪除本機 token');
    checks.push('本機 token 效期與登出');

    // 21. 合併成果物列表與 SRT 轉 TimedText XML
    const artifacts = (await queryOk(`query($k: ID!) {
      projectArtifacts(projectKey: $k) { videos { name url size } subtitles { name url size } }
    }`, { k: 'demo/story.json' })).projectArtifacts;
    assert(artifacts.videos.some((item) => item.name === 'final_test.mp4'), '應列出 final_ 影片');
    assert(artifacts.subtitles.some((item) => item.name === 'final_test.zh-Hant.srt'), '應列出 final_ 字幕');
    assert(artifacts.videos.find((item) => item.name === 'final_test.mp4').url.includes('/output/story/final_test.mp4'),
      '成果物 URL 應指向 output/<劇本檔名>');
    const xml = srtToTimedTextXml('1\n00:00:01,000 --> 00:00:03,000\n第一 & <第二>\n');
    assert(xml.includes('<p t="1000" d="2000">'), `SRT 時間轉換不正確：${xml}`);
    assert(xml.includes('第一 &amp; &lt;第二&gt;'), '字幕內容應做 XML 跳脫');
    checks.push('合併成果物列表與字幕轉換');

    // 22. 一次呼叫工具生成全部參考圖（mock）；不帶 --id 才會由工具走完整 references
    const batchArgs = buildRefBatchArgs(
      { filePath: 'story.json', refsDir: 'output/story/refs' },
      { generation: { refs: { width: 8, height: 9, force: true } } },
    );
    assert(!batchArgs.includes('--id'), '工具批次不應帶 --id，否則只會生成單一 ref');
    assert(batchArgs.includes('--force') && batchArgs.includes('--width'), '工具批次應帶尺寸與 force');
    assert(!batchArgs.includes('--model'), '沒有指定模型時不應帶 --model，讓工具用預設');
    const modelArgs = buildRefBatchArgs(
      { filePath: 'story.json', refsDir: 'output/story/refs' },
      { generation: { refs: { width: 8, height: 9, force: true, model: 'zit_v12.safetensors' } } },
    );
    assert(modelArgs.includes('--model') && modelArgs[modelArgs.indexOf('--model') + 1] === 'zit_v12.safetensors',
      '指定參考圖模型時應帶 --model <檔名>');
    assert(instance.config.generation.refs.model === 'moodyRealMix_zitV7.safetensors',
      `參考圖模型 config 預設應為 moodyRealMix_zitV7，實際 ${instance.config.generation.refs.model}`);
    const singleArgs = buildRefArgs(
      { filePath: 'story.json', refsDir: 'output/story/refs' },
      { id: 'ref_hero' },
      { generation: { refs: { width: 8, height: 9, force: true, model: 'moodyProMix_zitV13.safetensors' } } },
    );
    assert(singleArgs.includes('--model') && singleArgs[singleArgs.indexOf('--model') + 1] === 'moodyProMix_zitV13.safetensors',
      '單筆參考圖生成也應帶 --model <檔名>');
    const batchDir = path.join(tempRoot, 'batch');
    await fs.mkdir(batchDir, { recursive: true });
    await fs.writeFile(path.join(batchDir, 'story.json'), `${JSON.stringify(STORY, null, 2)}\n`, 'utf8');
    const allRefs = (await queryOk(`mutation($k: ID!) {
      generateAllRefs(projectKey: $k) {
        success projectKey message generatedCount failedCount
        items { id fileName error }
        assets { refs { refId files } }
      }
    }`, { k: 'batch/story.json' })).generateAllRefs;
    assert(allRefs.success && allRefs.generatedCount === STORY.references.length && allRefs.failedCount === 0,
      `應一次生成全部 ${STORY.references.length} 張參考圖，實際：${allRefs.message}`);
    assert(allRefs.items.every((item) => item.fileName && !item.error), '每一筆都應回傳檔名且沒有錯誤');
    assert(allRefs.assets.refs.every((ref) => ref.files.length === 1), 'assets 應立即反映新生成的檔案');
    const batchDetail = (await queryOk(Q_PROJECT, { key: 'batch/story.json' })).project;
    assert(batchDetail.data.metadata.selectedRefs.length === 0, '批次生成也不應寫入 metadata');
    checks.push('generateAllRefs 一次生成全部參考圖');

    // 22b. audio 類型參考：參數改用 --audio-duration，Mock 產生 WAV 並以 audio/wav 提供
    const audioDir = path.join(tempRoot, 'audio');
    await fs.mkdir(audioDir, { recursive: true });
    await fs.writeFile(path.join(audioDir, 'story.json'), `${JSON.stringify(AUDIO_STORY, null, 2)}\n`, 'utf8');
    const audioSingleArgs = buildRefArgs(
      { filePath: 'story.json', refsDir: 'output/story/refs' },
      { id: 'ref_voice', type: 'audio' },
      { generation: { refs: { width: 8, height: 9, force: true, model: 'moodyProMix_zitV13.safetensors', audioDuration: 7 } } },
    );
    assert(audioSingleArgs.includes('--audio-duration') && audioSingleArgs[audioSingleArgs.indexOf('--audio-duration') + 1] === '7',
      `audio 參考生成應帶 --audio-duration 7，實際：${JSON.stringify(audioSingleArgs)}`);
    assert(!audioSingleArgs.includes('--width') && !audioSingleArgs.includes('--height') && !audioSingleArgs.includes('--model'),
      `audio 參考生成不應帶圖片尺寸或模型，實際：${JSON.stringify(audioSingleArgs)}`);
    const audioBatchArgs = buildRefBatchArgs(
      { filePath: 'story.json', refsDir: 'output/story/refs' },
      { generation: { refs: { width: 8, height: 9, force: true, audioDuration: 9 } } },
    );
    assert(audioBatchArgs.includes('--audio-duration') && audioBatchArgs[audioBatchArgs.indexOf('--audio-duration') + 1] === '9',
      `批次生成應帶 --audio-duration 9，實際：${JSON.stringify(audioBatchArgs)}`);

    const audioGen = (await queryOk(`mutation($k: ID!, $r: ID!) {
      generateRefImage(projectKey: $k, refId: $r) { success message generatedFile generatedUrl }
    }`, { k: 'audio/story.json', r: 'ref_voice' })).generateRefImage;
    assert(audioGen.success && audioGen.generatedFile.endsWith('.wav'),
      `audio 參考應生成 WAV，實際：${JSON.stringify(audioGen)}`);
    assert(audioGen.message.includes('參考音訊'), `audio 參考訊息應標示參考音訊，實際：${audioGen.message}`);
    assert(audioGen.generatedUrl.includes('/output/story/refs/ref_voice/'),
      `audio 參考 URL 應指向 refs/ref_voice，實際：${audioGen.generatedUrl}`);
    const audioResponse = await fetch(`${base}${audioGen.generatedUrl}`);
    assert(audioResponse.status === 200, `audio 參考靜態 URL 應可讀取，實際 ${audioResponse.status}`);
    assert((audioResponse.headers.get('content-type') || '').includes('audio/wav'),
      `audio 參考 content-type 應為 audio/wav，實際：${audioResponse.headers.get('content-type')}`);
    const wavHead = Buffer.from(await audioResponse.arrayBuffer()).subarray(0, 4).toString('ascii');
    assert(wavHead === 'RIFF', `audio 參考應為 RIFF/WAV，實際檔頭：${wavHead}`);
    checks.push('generateRefImage（audio）+ WAV 靜態 URL');

    const audioAll = (await queryOk(`mutation($k: ID!) {
      generateAllRefs(projectKey: $k) {
        success generatedCount failedCount
        items { id fileName error }
        assets { refs { refId files } }
      }
    }`, { k: 'audio/story.json' })).generateAllRefs;
    assert(audioAll.success && audioAll.generatedCount === AUDIO_STORY.references.length && audioAll.failedCount === 0,
      `批次生成應同時處理音訊與圖片參考，實際：${JSON.stringify(audioAll.items)}`);
    const voiceItem = audioAll.items.find((item) => item.id === 'ref_voice');
    const sceneItem = audioAll.items.find((item) => item.id === 'ref_scene');
    assert(voiceItem?.fileName?.endsWith('.wav'), `ref_voice 應產生 .wav，實際：${JSON.stringify(voiceItem)}`);
    assert(sceneItem?.fileName?.endsWith('.svg'), `ref_scene 應產生 .svg，實際：${JSON.stringify(sceneItem)}`);
    const audioAsset = audioAll.assets.refs.find((ref) => ref.refId === 'ref_voice');
    assert(audioAsset.files.length === 2 && audioAsset.files.every((name) => name.endsWith('.wav')),
      `assets.refs 對 audio 參考應只列出音訊檔，實際：${JSON.stringify(audioAsset)}`);
    const audioSelect = (await queryOk(`mutation($k: ID!, $r: ID!, $f: String!) {
      selectRefImage(projectKey: $k, refId: $r, fileName: $f) { success selectedFile selectedUrl }
    }`, { k: 'audio/story.json', r: 'ref_voice', f: voiceItem.fileName })).selectRefImage;
    assert(audioSelect.selectedFile === voiceItem.fileName && audioSelect.selectedUrl.includes(encodeURIComponent(voiceItem.fileName)),
      `audio 參考應可選用版本，實際：${JSON.stringify(audioSelect)}`);
    checks.push('generateAllRefs 混合音訊／圖片參考與選用');

    // 22c. v2 分鏡音樂：music_prompt / music_duration 編輯、Mock 生成與 v2 工具 dry-run
    const musicProjectDir = path.join(tempRoot, 'musicproj');
    await fs.mkdir(musicProjectDir, { recursive: true });
    await fs.writeFile(path.join(musicProjectDir, 'story.json'), `${JSON.stringify(MUSIC_STORY, null, 2)}\n`, 'utf8');

    const musicDetail = (await queryOk(Q_PROJECT, { key: 'musicproj/story.json' })).project;
    const musicShot1 = musicDetail.data.shots.find((shot) => shot.id === 'shot_01');
    const musicShot2 = musicDetail.data.shots.find((shot) => shot.id === 'shot_02');
    assert(musicShot1.music_prompt === '' && musicShot1.music_duration === 0,
      `未填音樂欄位的分鏡應正規化為空字串／0，實際：${JSON.stringify(musicShot1)}`);
    assert(musicShot1.music_volume === 1,
      `未填 music_volume 的分鏡應正規化為 1（跟隨全域），實際：${JSON.stringify(musicShot1)}`);
    assert(musicShot2.music_prompt.includes('cello') && musicShot2.music_duration === 12 && musicShot2.music_volume === 0.5,
      `music_prompt / music_duration / music_volume 應由劇本讀入，實際：${JSON.stringify(musicShot2)}`);
    assert(
      musicDetail.data.metadata.music.volume === 0.35
      && musicDetail.data.metadata.music.duck === true
      && musicDetail.data.metadata.music.fade === 1.2,
      `metadata.music 應有預設混音設定，實際：${JSON.stringify(musicDetail.data.metadata.music)}`,
    );
    assert(Array.isArray(musicDetail.assets.music) && musicDetail.assets.music.length === 2,
      'assets.music 應為每個分鏡各回一筆');

    const updatedMusic = (await queryOk(`mutation($k: ID!, $s: ID!, $mp: String!, $md: Float!, $mv: Float!) {
      updateShot(projectKey: $k, shotId: $s, musicPrompt: $mp, musicDuration: $md, musicVolume: $mv) {
        success message shots { id prompt duration music_prompt music_duration music_volume }
      }
    }`, {
      k: 'musicproj/story.json',
      s: 'shot_02',
      mp: 'Warm solo piano with soft strings',
      md: 18,
      mv: 0.8,
    })).updateShot;
    assert(
      updatedMusic.success === true
      && updatedMusic.message.includes('music_prompt')
      && updatedMusic.message.includes('music_duration=18s')
      && updatedMusic.message.includes('music_volume=0.8'),
      `updateShot 應可更新音樂欄位並回報，實際：${JSON.stringify(updatedMusic)}`,
    );
    const musicShotAfter = updatedMusic.shots.find((shot) => shot.id === 'shot_02');
    assert(
      musicShotAfter.music_prompt === 'Warm solo piano with soft strings'
      && musicShotAfter.music_duration === 18
      && musicShotAfter.music_volume === 0.8,
      'updateShot 回傳的 shots 應反映新的音樂欄位',
    );
    assert(musicShotAfter.prompt === MUSIC_STORY.shots[1].prompt && musicShotAfter.duration === MUSIC_STORY.shots[1].duration,
      '只更新音樂欄位時不應改動影片 prompt / duration');
    const musicDisk = JSON.parse(await fs.readFile(path.join(musicProjectDir, 'story.json'), 'utf8'));
    assert(
      musicDisk.shots[1].music_prompt === 'Warm solo piano with soft strings'
      && musicDisk.shots[1].music_duration === 18
      && musicDisk.shots[1].music_volume === 0.8,
      '音樂欄位應寫回劇本 JSON',
    );
    assert(musicDisk.meta?.note === 'keep_music', '更新音樂欄位應保留頂層未知欄位');

    const zeroMusicVolume = (await queryOk(`mutation($k: ID!, $s: ID!, $mv: Float!) {
      updateShot(projectKey: $k, shotId: $s, musicVolume: $mv) { success shots { id music_volume } }
    }`, { k: 'musicproj/story.json', s: 'shot_02', mv: 0 })).updateShot;
    assert(
      zeroMusicVolume.success === true && zeroMusicVolume.shots.find((shot) => shot.id === 'shot_02').music_volume === 0,
      'music_volume = 0 應代表靜音並被接受',
    );
    await queryOk(`mutation($k: ID!, $s: ID!, $mv: Float!) {
      updateShot(projectKey: $k, shotId: $s, musicVolume: $mv) { success }
    }`, { k: 'musicproj/story.json', s: 'shot_02', mv: 0.8 });

    const badMusicDuration = await mutationError(`mutation($k: ID!, $s: ID!) {
      updateShot(projectKey: $k, shotId: $s, musicDuration: -1) { success }
    }`, { k: 'musicproj/story.json', s: 'shot_02' });
    assert(badMusicDuration.includes('music_duration'), `非法 music_duration 應被拒絕，實際：${badMusicDuration}`);

    const badMusicVolume = await mutationError(`mutation($k: ID!, $s: ID!, $mv: Float!) {
      updateShot(projectKey: $k, shotId: $s, musicVolume: $mv) { success }
    }`, { k: 'musicproj/story.json', s: 'shot_02', mv: 2.5 });
    assert(badMusicVolume.includes('music_volume'), `非法 music_volume 應被拒絕，實際：${badMusicVolume}`);

    const emptyMusicPromptErr = await mutationError(`mutation($k: ID!, $s: ID!) {
      generateShotMusic(projectKey: $k, shotId: $s) { success }
    }`, { k: 'musicproj/story.json', s: 'shot_01' });
    assert(emptyMusicPromptErr.includes('音樂提示詞') || emptyMusicPromptErr.includes('music_prompt'),
      `沒有 music_prompt 的分鏡不應送出音樂生成，實際：${emptyMusicPromptErr}`);

    const musicGen = (await queryOk(`mutation($k: ID!, $s: ID!) {
      generateShotMusic(projectKey: $k, shotId: $s) {
        success message generatedFile generatedUrl
        assets { music { shotId files urls selectedFile selectedUrl } }
      }
    }`, { k: 'musicproj/story.json', s: 'shot_02' })).generateShotMusic;
    assert(musicGen.success && musicGen.generatedFile.endsWith('.wav'),
      `Mock 音樂生成應產生 WAV，實際：${JSON.stringify(musicGen)}`);
    assert(musicGen.generatedUrl.includes('/output/story/music/shot_02/'),
      `音樂 URL 應指向 output/<劇本>/music/shot_02，實際：${musicGen.generatedUrl}`);
    const musicAsset = musicGen.assets.music.find((asset) => asset.shotId === 'shot_02');
    assert(musicAsset.files.length === 1 && musicAsset.selectedFile === musicGen.generatedFile,
      `assets.music 應列出新生成的音樂檔，實際：${JSON.stringify(musicAsset)}`);
    const musicResponse = await fetch(`${base}${musicGen.generatedUrl}`);
    assert(musicResponse.status === 200, `音樂靜態 URL 應可讀取，實際 ${musicResponse.status}`);
    assert((musicResponse.headers.get('content-type') || '').includes('audio/wav'),
      `音樂 content-type 應為 audio/wav，實際：${musicResponse.headers.get('content-type')}`);
    const musicHead = Buffer.from(await musicResponse.arrayBuffer()).subarray(0, 4).toString('ascii');
    assert(musicHead === 'RIFF', `音樂檔頭應為 RIFF/WAV，實際：${musicHead}`);

    const musicArgs = buildMusicArgs(
      { filePath: path.join(musicProjectDir, 'story.json'), outputDir: path.join(musicProjectDir, 'output', 'story'), musicDir: path.join(musicProjectDir, 'output', 'story', 'music') },
      { id: 'shot_02' },
      { generation: { music: { force: true, quality: 'V0', steps: 30, cfg: 1.7, timeoutSec: 900 } } },
    );
    assert(
      musicArgs.includes('--output') && musicArgs[musicArgs.indexOf('--output') + 1].endsWith(path.join('output', 'story', 'music'))
      && musicArgs[musicArgs.indexOf('--id') + 1] === 'shot_02'
      && musicArgs.includes('--force') && musicArgs[musicArgs.indexOf('--quality') + 1] === 'V0',
      `音樂生成工具參數應指向 music 目錄與分鏡 id，實際：${JSON.stringify(musicArgs)}`,
    );

    // v2 工具：只處理有 music_prompt 的 shot，music_duration 為 0 時退回 shot.duration
    const v2Tool = fileURLToPath(new URL('../../workspace/tools/generate_music_from_json_v2.mjs', import.meta.url));
    const v2Json = path.join(tempRoot, 'v2-story.json');
    await fs.writeFile(v2Json, `${JSON.stringify({
      shots: [
        { id: 'shot_a', prompt: 'a', duration: 5, music_prompt: '', music_duration: 0 },
        { id: 'shot_b', prompt: 'b', duration: 8, music_prompt: 'warm piano', music_duration: 0 },
        { id: 'shot_c', prompt: 'c', duration: 8, music_prompt: 'No music, room tone only', music_duration: 10 },
        { id: 'shot_d', prompt: 'd', duration: 8, music_prompt: 'strings', music_duration: 30 },
      ],
    }, null, 2)}\n`, 'utf8');
    const v2Dry = await runProcess(process.execPath, [
      v2Tool,
      '--json', v2Json,
      '--output', path.join(tempRoot, 'v2-music'),
      '--dry-run',
    ]);
    const v2Summary = parseLastJson(v2Dry.stdout);
    assert(v2Summary.shots === 4 && v2Summary.submitting === 2 && v2Summary.no_music_skipped === 2,
      `v2 工具應略過空白與 No music 的 shot，只提交 2 筆，實際：${JSON.stringify(v2Summary)}`);
    assert(v2Dry.stdout.includes('shot_b 8s (fallback shot.duration)') && v2Dry.stdout.includes('shot_d 30s'),
      `v2 工具應以 music_duration 為主、缺失時退回 shot.duration，實際輸出：${v2Dry.stdout}`);
    const v2ById = await runProcess(process.execPath, [
      v2Tool,
      '--json', v2Json,
      '--output', path.join(tempRoot, 'v2-music'),
      '--id', 'shot_d',
      '--dry-run',
    ]);
    const v2ByIdSummary = parseLastJson(v2ById.stdout);
    assert(v2ByIdSummary.shots === 1 && v2ByIdSummary.submitting === 1,
      `--id 應接受 shot id 並只處理該筆，實際：${JSON.stringify(v2ByIdSummary)}`);
    checks.push('分鏡音樂（music_prompt / music_duration、Mock 生成、v2 工具）');

    // 22d. generate_videos_from_json.mjs 的 --ref-types：all 才代表全部；空值代表全部不允許（退回 t2v）
    const vTool = fileURLToPath(new URL('../../workspace/tools/generate_videos_from_json.mjs', import.meta.url));
    const vStoryPath = path.join(tempRoot, 'vref-story.json');
    const vRefsRoot = path.join(tempRoot, 'vref-refs');
    const vOut = path.join(tempRoot, 'vref-out');
    await fs.writeFile(vStoryPath, `${JSON.stringify({
      references: [
        { id: 'ref_hero', type: 'character', prompt: 'hero' },
        { id: 'ref_scene', type: 'env', prompt: 'scene' },
        { id: 'ref_voice', type: 'audio', prompt: 'voice' },
      ],
      shots: [
        { id: 'shot_a', prompt: 'a', duration: 5, ref_ids: ['ref_hero', 'ref_scene', 'ref_voice'] },
        { id: 'shot_b', prompt: 'b', duration: 5, ref_ids: [] },
      ],
    }, null, 2)}\n`, 'utf8');
    for (const [refId, fileName] of [['ref_hero', 'hero.png'], ['ref_scene', 'scene.png'], ['ref_voice', 'voice.wav']]) {
      await fs.mkdir(path.join(vRefsRoot, refId), { recursive: true });
      await fs.writeFile(path.join(vRefsRoot, refId, fileName), 'fake');
    }
    const vBase = [vTool, '--json', vStoryPath, '--output', vOut, '--refs', vRefsRoot, '--mode', 'r2v', '--dry-run'];
    const vEmpty = await runProcess(process.execPath, vBase);
    const vEmptySummary = parseLastJson(vEmpty.stdout);
    assert(
      vEmptySummary.ref_types.length === 0 && vEmptySummary.t2v_fallbacks === 2
      && vEmpty.stdout.includes('shot_a 5s no refs [t2v:no_allowed_refs] excluded=ref_hero,ref_scene,ref_voice'),
      `未給 --ref-types 時應全部不允許、退回 t2v，實際：${JSON.stringify(vEmptySummary)}\n${vEmpty.stdout}`,
    );
    const vAll = await runProcess(process.execPath, [...vBase, '--ref-types', 'all']);
    const vAllSummary = parseLastJson(vAll.stdout);
    assert(
      JSON.stringify(vAllSummary.ref_types) === JSON.stringify(['all'])
      && vAllSummary.audio_refs === 1 && vAllSummary.t2v_fallbacks === 1
      && /shot_a 5s refs=.*hero\.png.*scene\.png.* audio=.*voice\.wav/.test(vAll.stdout),
      `--ref-types all 應允許全部類型，實際：${JSON.stringify(vAllSummary)}\n${vAll.stdout}`,
    );
    const vChar = await runProcess(process.execPath, [...vBase, '--ref-types', 'character']);
    const vCharSummary = parseLastJson(vChar.stdout);
    assert(
      JSON.stringify(vCharSummary.ref_types) === JSON.stringify(['character'])
      && vCharSummary.audio_refs === 0
      && vChar.stdout.includes('excluded=ref_scene,ref_voice')
      && vChar.stdout.includes('shot_a 5s refs=') && vChar.stdout.includes('hero.png'),
      `--ref-types character 只應保留 character 類型，實際：${JSON.stringify(vCharSummary)}\n${vChar.stdout}`,
    );
    checks.push('generate_videos_from_json --ref-types（all＝全部、空＝t2v）');

    // 23. Mock 模式：批次投稿立即完成，狀態查詢反映已下載
    const mockSubmit = (await queryOk(`mutation($k: ID!, $ids: [ID!]) {
      submitVideoBatch(projectKey: $k, shotIds: $ids) {
        success projectKey message submitted failed items { shotId status error }
      }
    }`, { k: 'demo/story.json', ids: ['shot_01', 'shot_02'] })).submitVideoBatch;
    assert(mockSubmit.success && mockSubmit.submitted === 2 && mockSubmit.failed === 0,
      `Mock 投稿應立即完成，實際：${mockSubmit.message}`);
    assert(mockSubmit.items.every((item) => item.status === 'ready'), 'Mock 投稿結果應為 ready');
    const mockStatus = (await queryOk(`query($k: ID!) {
      videoBatchStatus(projectKey: $k) {
        projectKey readyCount pendingCount failedCount
        shots { shotId status fileName }
      }
    }`, { k: 'demo/story.json' })).videoBatchStatus;
    assert(mockStatus.readyCount >= 2 && mockStatus.pendingCount === 0, 'Mock 狀態查詢應顯示已 ready 且無 pending');
    checks.push('submitVideoBatch / videoBatchStatus（Mock）');

    // 24. 真實模式：投稿快速回傳、背景下載後狀態轉為 ready（假工具，不碰 ComfyUI）
    const asyncDir = path.join(tempRoot, 'async');
    const asyncTools = path.join(tempRoot, 'async-tools');
    await fs.mkdir(asyncDir, { recursive: true });
    await fs.mkdir(asyncTools, { recursive: true });
    await fs.writeFile(path.join(asyncDir, 'story.json'), `${JSON.stringify(STORY, null, 2)}\n`, 'utf8');
    for (const reference of STORY.references) {
      const refDir = path.join(asyncDir, 'output', 'story', 'refs', reference.id);
      await fs.mkdir(refDir, { recursive: true });
      await fs.writeFile(path.join(refDir, 'plate.png'), 'fake-image');
    }
    const submitArgsLog = path.join(tempRoot, 'submit-args.json');
    const stageFilesLog = path.join(tempRoot, 'stage-files.json');
    const downloadArgsLog = path.join(tempRoot, 'download-args.json');
    await fs.writeFile(path.join(asyncTools, 'generate_videos_from_json.mjs'), `
import fs from 'node:fs';
const a = process.argv.slice(2);
const log = ${JSON.stringify(submitArgsLog)};
const all = fs.existsSync(log) ? JSON.parse(fs.readFileSync(log, 'utf8')) : [];
all.push(a);
fs.writeFileSync(log, JSON.stringify(all));
const get = (k) => a[a.indexOf(k) + 1];
const id = get('--id');
const refsRoot = a.includes('--refs') ? get('--refs') : null;
if (refsRoot) {
  const stageLog = ${JSON.stringify(stageFilesLog)};
  const entries = fs.existsSync(stageLog) ? JSON.parse(fs.readFileSync(stageLog, 'utf8')) : [];
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = dir + '/' + entry.name;
      if (entry.isDirectory()) walk(full);
      else files.push(full.slice(refsRoot.length + 1));
    }
  };
  walk(refsRoot);
  entries.push({ id, files: files.sort() });
  fs.writeFileSync(stageLog, JSON.stringify(entries));
}
const out = get('--output');
const file = out + '/render_jobs.json';
fs.mkdirSync(out, { recursive: true });
let info = { version: 1, shots: [] };
if (fs.existsSync(file)) info = JSON.parse(fs.readFileSync(file, 'utf8'));
info.submitted_at = new Date().toISOString();
const at = info.shots.findIndex((s) => s.id === id);
const entry = { id, status: 'queued', prompt_id: 'prompt_' + id };
if (at >= 0) info.shots[at] = entry; else info.shots.push(entry);
fs.writeFileSync(file, JSON.stringify(info, null, 2));
console.log(JSON.stringify({ submitted: 1, failed: [] }));
`);
    await fs.writeFile(path.join(asyncTools, 'download_videos_from_json.mjs'), `
import fs from 'node:fs';
const a = process.argv.slice(2);
fs.writeFileSync(${JSON.stringify(downloadArgsLog)}, JSON.stringify(a));
const vals = (k) => a.reduce((r, v, i) => (v === k ? [...r, ...String(a[i + 1]).split(',')] : r), []);
const out = vals('--output')[0];
const ids = a.includes('--id') ? vals('--id') : [];
const info = JSON.parse(fs.readFileSync(out + '/render_jobs.json', 'utf8'));
const targets = ids.length ? ids : info.shots.map((s) => s.id);
const rows = [];
for (const id of targets) {
  const dir = out + '/' + id;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(dir + '/clip.mp4', 'fake');
  rows.push({ id, status: 'success', files: [dir + '/clip.mp4'] });
}
fs.writeFileSync(out + '/download_report.json', JSON.stringify({ shots: rows, pending: [], failed: [] }, null, 2));
console.log(JSON.stringify({ downloaded: rows.length, pending: [], failed: [] }));
`);
    let asyncInstance;
    try {
      asyncInstance = await startServer({
        rootDir: tempRoot, port: 0, useMock: false,
        tools: { dir: asyncTools },
        generation: { video: { downloadPollSec: 5 } },
        editorStatePath: path.join(tempRoot, 'async-state.json'),
        auth: { tokenPath: path.join(tempRoot, 'async-token.json') },
      }, { quiet: true });
      const asyncGql = async (query, variables = {}) => {
        const response = await fetch(`${asyncInstance.url}/graphql`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query, variables }),
        });
        const payload = await response.json();
        if (payload.errors) throw new Error(payload.errors.map((e) => e.message).join('\n'));
        return payload.data;
      };
      const submitted = (await asyncGql(`mutation($k: ID!) {
        submitVideoBatch(projectKey: $k) {
          success submitted failed items { shotId promptId status error }
        }
      }`, { k: 'async/story.json' })).submitVideoBatch;
      assert(submitted.success && submitted.submitted === STORY.shots.length,
        `投稿應快速完成，實際：${JSON.stringify(submitted)}`);
      assert(submitted.items.every((item) => item.promptId && item.status === 'queued'),
        '投稿結果應為 queued 且帶 promptId');
      const before = (await asyncGql(`query($k: ID!) {
        videoBatchStatus(projectKey: $k) { pendingCount readyCount shots { shotId status } }
      }`, { k: 'async/story.json' })).videoBatchStatus;
      assert(before.pendingCount === STORY.shots.length && before.readyCount === 0, '下載前應全部 pending');

      await asyncInstance.videoJobs.sweep();
      const after = (await asyncGql(`query($k: ID!) {
        videoBatchStatus(projectKey: $k) { pendingCount readyCount failedCount shots { shotId status fileName } }
      }`, { k: 'async/story.json' })).videoBatchStatus;
      assert(after.readyCount === STORY.shots.length && after.pendingCount === 0 && after.failedCount === 0,
        `背景下載後應全部 ready，實際：${JSON.stringify(after)}`);
      const submitArgs = JSON.parse(await fs.readFile(submitArgsLog, 'utf8'));
      assert(submitArgs.length === STORY.shots.length, '每個分鏡都應有一次投稿指令');
      assert(submitArgs.every((args) => args.includes('--id') && args.includes('--seed')),
        '投稿指令應帶 --id / --seed');
      assert(submitArgs.some((args) => args.includes('--refs')), '有參考圖的分鏡應帶 --refs 暫存目錄');
      assert(
        submitArgs.every((args) => {
          const at = args.indexOf('--ref-types');
          return at >= 0 && args[at + 1] === 'character,audio';
        }),
        `投稿指令應帶預設 --ref-types character,audio，實際：${JSON.stringify(submitArgs.map((args) => args[args.indexOf('--ref-types') + 1]))}`,
      );
      // 預設只勾 character + audio：未勾選的類型（STORY 的 ref_room 未設 type → character_with_env）不 stage。
      const defaultStageEntries = JSON.parse(await fs.readFile(stageFilesLog, 'utf8'));
      const shot02Stage = defaultStageEntries.find((entry) => entry.id === 'shot_02');
      assert(
        shot02Stage && shot02Stage.files.includes('ref_hero/plate.png')
        && !shot02Stage.files.some((file) => file.startsWith('ref_room/')),
        `未勾選類型的參考不應被 stage，實際：${JSON.stringify(shot02Stage)}`,
      );
      const downloadArgs = JSON.parse(await fs.readFile(downloadArgsLog, 'utf8'));
      assert(downloadArgs.includes('--no-wait'), '背景下載應使用 --no-wait');
      const idFlagCount = downloadArgs.filter((value) => value === '--id').length;
      const idValues = String(downloadArgs[downloadArgs.indexOf('--id') + 1] || '').split(',');
      assert(idFlagCount === 1 && idValues.length === STORY.shots.length,
        'workspace 的 parseArgs 不接受重複 --id，必須合併成單一逗號參數');

      // 24a. 真實模式分鏡套用 audio 參考：音訊與圖片都應被 stage 到 --refs 目錄
      const audioStageDir = path.join(tempRoot, 'audio-live');
      await fs.mkdir(audioStageDir, { recursive: true });
      await fs.writeFile(path.join(audioStageDir, 'story.json'), `${JSON.stringify(AUDIO_STORY, null, 2)}\n`, 'utf8');
      const audioRefsDir = path.join(audioStageDir, 'output', 'story', 'refs');
      await fs.mkdir(path.join(audioRefsDir, 'ref_voice'), { recursive: true });
      await fs.writeFile(path.join(audioRefsDir, 'ref_voice', 'voice.wav'), 'RIFFfake');
      await fs.mkdir(path.join(audioRefsDir, 'ref_scene'), { recursive: true });
      await fs.writeFile(path.join(audioRefsDir, 'ref_scene', 'plate.png'), 'fake-image');
      const audioSubmitted = (await asyncGql(`mutation($k: ID!) {
        submitVideoBatch(projectKey: $k) {
          success submitted failed items { shotId promptId status error }
        }
      }`, { k: 'audio-live/story.json' })).submitVideoBatch;
      assert(audioSubmitted.success && audioSubmitted.submitted === 1 && audioSubmitted.failed === 0,
        `帶 audio 參考的分鏡應可投稿，實際：${JSON.stringify(audioSubmitted)}`);
      const stageEntries = JSON.parse(await fs.readFile(stageFilesLog, 'utf8'));
      const audioStage = stageEntries.find((entry) => entry.id === 'shot_audio');
      assert(audioStage && audioStage.files.includes('ref_voice/voice.wav') && audioStage.files.includes('ref_scene/plate.png'),
        `audio 與圖片參考都應被 stage 到 --refs 目錄，實際：${JSON.stringify(audioStage)}`);
      checks.push('分鏡套用 audio 參考（stage 音訊檔）');

      // 24a-2. 引用類型白名單：只 stage 勾選類型，工具也收到對應的 --ref-types
      await asyncGql(`mutation($k: ID!) {
        updateGenerationSettings(projectKey: $k, refTypes: ["character"]) { success }
      }`, { k: 'audio-live/story.json' });
      const audioOnlyCharacter = (await asyncGql(`mutation($k: ID!) {
        submitVideoBatch(projectKey: $k) {
          success submitted failed items { shotId promptId status error }
        }
      }`, { k: 'audio-live/story.json' })).submitVideoBatch;
      assert(
        audioOnlyCharacter.success && audioOnlyCharacter.submitted === 1 && audioOnlyCharacter.failed === 0,
        `只勾 character 時 audio 參考應被略過，實際：${JSON.stringify(audioOnlyCharacter)}`,
      );
      const stageAfterFilter = JSON.parse(await fs.readFile(stageFilesLog, 'utf8'))
        .filter((entry) => entry.id === 'shot_audio')
        .at(-1);
      assert(
        stageAfterFilter && stageAfterFilter.files.includes('ref_scene/plate.png')
        && !stageAfterFilter.files.includes('ref_voice/voice.wav'),
        `只勾 character 時不應 stage audio 參考，實際：${JSON.stringify(stageAfterFilter)}`,
      );
      const filteredArgs = JSON.parse(await fs.readFile(submitArgsLog, 'utf8')).at(-1);
      const filteredAt = filteredArgs.indexOf('--ref-types');
      assert(
        filteredAt >= 0 && filteredArgs[filteredAt + 1] === 'character',
        `投稿指令 --ref-types 應跟著設定變成 character，實際：${JSON.stringify(filteredArgs)}`,
      );
      checks.push('引用類型白名單過濾參考（--ref-types）');

      // 24a-3. 分鏡預覽模式：勾選 preview 的分鏡忽略全域尺寸／turbo，改用目前方向最小尺寸＋ turbo
      const previewDir = path.join(tempRoot, 'preview-live');
      await fs.mkdir(previewDir, { recursive: true });
      const previewStory = {
        ...STORY,
        shots: STORY.shots.map((shot) => ({ ...shot, preview: shot.id === 'shot_02' })),
      };
      await fs.writeFile(path.join(previewDir, 'story.json'), `${JSON.stringify(previewStory, null, 2)}\n`, 'utf8');
      for (const reference of STORY.references) {
        const refDir = path.join(previewDir, 'output', 'story', 'refs', reference.id);
        await fs.mkdir(refDir, { recursive: true });
        await fs.writeFile(path.join(refDir, 'plate.png'), 'fake-image');
      }
      await asyncGql(`mutation($k: ID!) {
        updateGenerationSettings(projectKey: $k, width: 960, height: 544, turbo: false) { success }
      }`, { k: 'preview-live/story.json' });
      const previewSubmitted = (await asyncGql(`mutation($k: ID!) {
        submitVideoBatch(projectKey: $k) { success submitted failed items { shotId status } }
      }`, { k: 'preview-live/story.json' })).submitVideoBatch;
      assert(
        previewSubmitted.success && previewSubmitted.submitted === previewStory.shots.length,
        `預覽模式分鏡應可投稿，實際：${JSON.stringify(previewSubmitted)}`,
      );
      const previewArgs = JSON.parse(await fs.readFile(submitArgsLog, 'utf8')).slice(-previewStory.shots.length);
      const argOf = (args, flag) => args[args.indexOf(flag) + 1];
      const previewShot02Args = previewArgs.find((args) => argOf(args, '--id') === 'shot_02');
      const previewShot01Args = previewArgs.find((args) => argOf(args, '--id') === 'shot_01');
      assert(
        argOf(previewShot02Args, '--width') === '608'
        && argOf(previewShot02Args, '--height') === '352'
        && previewShot02Args.includes('--turbo'),
        `勾預覽的分鏡應使用橫式最小尺寸 608×352 + --turbo，實際：${JSON.stringify(previewShot02Args)}`,
      );
      assert(
        argOf(previewShot01Args, '--width') === '960'
        && argOf(previewShot01Args, '--height') === '544'
        && previewShot01Args.includes('--no-turbo'),
        `未勾預覽的分鏡應維持全域設定 960×544 --no-turbo，實際：${JSON.stringify(previewShot01Args)}`,
      );
      // 改成直式後，預覽分鏡應跟著換成直式最小尺寸 352×608（仍強制 turbo）
      await asyncGql(`mutation($k: ID!) {
        updateGenerationSettings(projectKey: $k, width: 544, height: 960, turbo: false) { success }
      }`, { k: 'preview-live/story.json' });
      const previewPortrait = (await asyncGql(`mutation($k: ID!) {
        submitVideoBatch(projectKey: $k, shotIds: ["shot_02"]) { success submitted failed items { shotId status } }
      }`, { k: 'preview-live/story.json' })).submitVideoBatch;
      assert(previewPortrait.success && previewPortrait.submitted === 1,
        `單獨投稿預覽分鏡應成功，實際：${JSON.stringify(previewPortrait)}`);
      const previewPortraitArgs = JSON.parse(await fs.readFile(submitArgsLog, 'utf8')).at(-1);
      assert(
        argOf(previewPortraitArgs, '--width') === '352'
        && argOf(previewPortraitArgs, '--height') === '608'
        && previewPortraitArgs.includes('--turbo'),
        `直式預覽分鏡應使用 352×608 + --turbo，實際：${JSON.stringify(previewPortraitArgs)}`,
      );
      checks.push('分鏡預覽模式（最小尺寸＋ turbo）');
      // 停止 preview-live 的背景追蹤，避免清理 tempRoot 時還有 sweep 在讀檔（Windows EBUSY）。
      await asyncGql(`mutation($k: ID!) {
        resetVideoJobs(projectKey: $k) { success }
      }`, { k: 'preview-live/story.json' });

      // 缺少 audio 參考檔時要明確指出是音訊
      const missingAudioDir = path.join(tempRoot, 'audio-missing');
      await fs.mkdir(missingAudioDir, { recursive: true });
      await fs.writeFile(path.join(missingAudioDir, 'story.json'), `${JSON.stringify(AUDIO_STORY, null, 2)}\n`, 'utf8');
      const missingRefsDir = path.join(missingAudioDir, 'output', 'story', 'refs');
      await fs.mkdir(path.join(missingRefsDir, 'ref_scene'), { recursive: true });
      await fs.writeFile(path.join(missingRefsDir, 'ref_scene', 'plate.png'), 'fake-image');
      const missingSubmitted = (await asyncGql(`mutation($k: ID!) {
        submitVideoBatch(projectKey: $k) {
          success submitted failed items { shotId status error }
        }
      }`, { k: 'audio-missing/story.json' })).submitVideoBatch;
      assert(missingSubmitted.failed === 1 && missingSubmitted.items[0].status === 'failed',
        `缺 audio 參考檔時應失敗，實際：${JSON.stringify(missingSubmitted)}`);
      assert(missingSubmitted.items[0].error.includes('ref_voice') && missingSubmitted.items[0].error.includes('音訊'),
        `缺 audio 參考檔的錯誤應標示音訊，實際：${missingSubmitted.items[0].error}`);
      checks.push('缺少 audio 參考檔的錯誤訊息');

      // 未勾選 audio 類型時，缺 audio 參考檔不應再擋下投稿
      await asyncGql(`mutation($k: ID!) {
        updateGenerationSettings(projectKey: $k, refTypes: ["character"]) { success }
      }`, { k: 'audio-missing/story.json' });
      const missingFiltered = (await asyncGql(`mutation($k: ID!) {
        submitVideoBatch(projectKey: $k) {
          success submitted failed items { shotId status error }
        }
      }`, { k: 'audio-missing/story.json' })).submitVideoBatch;
      assert(
        missingFiltered.success && missingFiltered.submitted === 1 && missingFiltered.failed === 0,
        `未勾 audio 時缺 audio 參考檔不應擋下投稿，實際：${JSON.stringify(missingFiltered)}`,
      );

      // 24b. 檔案被刪掉時，強制下載應重抓回來
      await fs.rm(path.join(asyncDir, 'output', 'story', 'video', 'shot_01', 'clip.mp4'), { force: true });
      const forced = (await asyncGql(`mutation($k: ID!) {
        downloadAllVideos(projectKey: $k) { success message downloaded pending failed }
      }`, { k: 'async/story.json' })).downloadAllVideos;
      assert(forced.success && forced.downloaded === STORY.shots.length, `強制下載應重抓全部，實際：${forced.message}`);
      assert((await fs.stat(path.join(asyncDir, 'output', 'story', 'video', 'shot_01', 'clip.mp4'))).isFile(),
        '被刪掉的影片應被強制下載回來');

      // 24c. 舊投稿（ComfyUI 已清 history）應標為 stale，不再被背景輪詢
      const staleDir = path.join(tempRoot, 'stale');
      await fs.mkdir(staleDir, { recursive: true });
      await fs.writeFile(path.join(staleDir, 'story.json'), `${JSON.stringify(STORY, null, 2)}\n`, 'utf8');
      const staleVideoDir = path.join(staleDir, 'output', 'story', 'video');
      await fs.mkdir(staleVideoDir, { recursive: true });
      await fs.writeFile(path.join(staleVideoDir, 'render_jobs.json'), JSON.stringify({
        version: 1,
        submitted_at: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
        shots: [{ id: 'shot_01', status: 'queued', prompt_id: 'old_prompt' }],
      }, null, 2));
      const staleStatus = (await asyncGql(`query($k: ID!) {
        videoBatchStatus(projectKey: $k) { pendingCount shots { shotId status error } }
      }`, { k: 'stale/story.json' })).videoBatchStatus;
      assert(staleStatus.pendingCount === 0, '超過 24 小時的舊 job 不應再算 pending');
      assert(staleStatus.shots[0].status === 'stale' && staleStatus.shots[0].error.includes('強制下載'),
        `舊 job 應標為 stale 並提示強制下載，實際：${JSON.stringify(staleStatus.shots[0])}`);

      // 24c-2. 清除待下載狀態：render_jobs 全部標記 ready、清 prompt_id，download_report 失敗紀錄也移除
      await fs.writeFile(path.join(staleVideoDir, 'download_report.json'), JSON.stringify({
        shots: [{ id: 'shot_01', status: 'failed', error: 'old' }],
        pending: [{ id: 'shot_01' }],
        failed: [{ id: 'shot_01', status: 'failed' }],
      }, null, 2));
      const resetResult = (await asyncGql(`mutation($k: ID!) {
        resetVideoJobs(projectKey: $k) { success message resetCount reportCleared }
      }`, { k: 'stale/story.json' })).resetVideoJobs;
      assert(resetResult.success && resetResult.resetCount === 1 && resetResult.reportCleared === 3,
        `resetVideoJobs 應標記 1 個分鏡並清除 3 筆 report 紀錄，實際：${JSON.stringify(resetResult)}`);
      const resetJobs = JSON.parse(await fs.readFile(path.join(staleVideoDir, 'render_jobs.json'), 'utf8'));
      assert(resetJobs.shots[0].status === 'ready' && resetJobs.shots[0].prompt_id === null && !resetJobs.shots[0].error,
        `render_jobs 分鏡應為 ready 且無 prompt_id／error，實際：${JSON.stringify(resetJobs.shots[0])}`);
      const resetReport = JSON.parse(await fs.readFile(path.join(staleVideoDir, 'download_report.json'), 'utf8'));
      assert(resetReport.shots.length === 0 && resetReport.pending.length === 0 && resetReport.failed.length === 0,
        `download_report 的相關紀錄應被移除，實際：${JSON.stringify(resetReport)}`);
      const resetStatus = (await asyncGql(`query($k: ID!) {
        videoBatchStatus(projectKey: $k) { pendingCount readyCount failedCount shots { shotId status promptId } }
      }`, { k: 'stale/story.json' })).videoBatchStatus;
      assert(resetStatus.pendingCount === 0 && resetStatus.failedCount === 0
        && resetStatus.shots[0].status === 'idle' && resetStatus.shots[0].promptId === null,
        `清除後分鏡應為 idle，不再被偵測，實際：${JSON.stringify(resetStatus)}`);

      // 即使 download_report 之後又被寫入舊失敗紀錄，entry.status = ready 仍應視為已結案
      await fs.writeFile(path.join(staleVideoDir, 'download_report.json'), JSON.stringify({
        shots: [{ id: 'shot_01', status: 'failed' }], pending: [], failed: [{ id: 'shot_01' }],
      }, null, 2));
      const afterLateReport = (await asyncGql(`query($k: ID!) {
        videoBatchStatus(projectKey: $k) { pendingCount failedCount shots { shotId status } }
      }`, { k: 'stale/story.json' })).videoBatchStatus;
      assert(afterLateReport.failedCount === 0 && afterLateReport.shots[0].status === 'idle',
        `已標記 ready 的分鏡不應再被舊失敗紀錄判為 failed，實際：${JSON.stringify(afterLateReport)}`);

      // 重複清除應為 0，且沒有 render_jobs.json 的專案也要正常回應
      const resetAgain = (await asyncGql(`mutation($k: ID!) {
        resetVideoJobs(projectKey: $k) { success message resetCount reportCleared }
      }`, { k: 'stale/story.json' })).resetVideoJobs;
      assert(resetAgain.success && resetAgain.resetCount === 0,
        `重複清除不應再改寫分鏡數，實際：${JSON.stringify(resetAgain)}`);
      const noJobsDir = path.join(tempRoot, 'nojobs');
      await fs.mkdir(noJobsDir, { recursive: true });
      await fs.writeFile(path.join(noJobsDir, 'story.json'), `${JSON.stringify(STORY, null, 2)}\n`, 'utf8');
      const noJobs = (await asyncGql(`mutation($k: ID!) {
        resetVideoJobs(projectKey: $k) { success message resetCount reportCleared }
      }`, { k: 'nojobs/story.json' })).resetVideoJobs;
      assert(noJobs.success && noJobs.resetCount === 0 && noJobs.message.includes('render_jobs.json'),
        `沒有 render_jobs.json 應回傳提示，實際：${JSON.stringify(noJobs)}`);
      checks.push('resetVideoJobs 清除待下載狀態');

      // 24d. 同一分鏡已有舊影片時，重新投稿後不可被舊檔誤判為 ready
      const oldFileDir = path.join(tempRoot, 'old-file');
      await fs.mkdir(oldFileDir, { recursive: true });
      await fs.writeFile(path.join(oldFileDir, 'story.json'), `${JSON.stringify(STORY, null, 2)}\n`, 'utf8');
      for (const reference of STORY.references) {
        const refDir = path.join(oldFileDir, 'output', 'story', 'refs', reference.id);
        await fs.mkdir(refDir, { recursive: true });
        await fs.writeFile(path.join(refDir, 'plate.png'), 'fake-image');
      }
      const oldShotDir = path.join(oldFileDir, 'output', 'story', 'video', 'shot_01');
      await fs.mkdir(oldShotDir, { recursive: true });
      const oldVideo = path.join(oldShotDir, 'clip.mp4');
      await fs.writeFile(oldVideo, 'old-video');
      const oldTime = new Date(Date.now() - 3600_000);
      await fs.utimes(oldVideo, oldTime, oldTime);
      await fs.writeFile(path.join(oldFileDir, 'output', 'story', 'video', 'render_jobs.json'), JSON.stringify({
        version: 1,
        submitted_at: new Date().toISOString(),
        shots: [{ id: 'shot_01', status: 'queued', prompt_id: 'new_prompt_after_old_file' }],
      }, null, 2));

      const beforeFresh = (await asyncGql(`query($k: ID!) {
        videoBatchStatus(projectKey: $k) { pendingCount readyCount shots { shotId status fileName } }
      }`, { k: 'old-file/story.json' })).videoBatchStatus;
      const beforeShot = beforeFresh.shots.find((shot) => shot.shotId === 'shot_01');
      assert(beforeFresh.pendingCount === 1 && beforeFresh.readyCount === 0 && beforeShot?.status === 'queued',
        `有舊檔但尚未下載本次新檔時不應算 ready，實際：${JSON.stringify(beforeShot)}`);

      // 下載完成（假工具會寫入新檔，mtime 會是現在）後才算 ready
      const forcedOldFile = (await asyncGql(`mutation($k: ID!) {
        downloadAllVideos(projectKey: $k) { success downloaded pending failed }
      }`, { k: 'old-file/story.json' })).downloadAllVideos;
      assert(forcedOldFile.success && forcedOldFile.downloaded >= 1,
        `下載新檔應成功，實際：${JSON.stringify(forcedOldFile)}`);
      const afterFresh = (await asyncGql(`query($k: ID!) {
        videoBatchStatus(projectKey: $k) { pendingCount readyCount shots { shotId status fileName } }
      }`, { k: 'old-file/story.json' })).videoBatchStatus;
      const afterShot = afterFresh.shots.find((shot) => shot.shotId === 'shot_01');
      assert(afterFresh.readyCount >= 1 && afterShot?.status === 'ready',
        `新檔下載後應變成 ready，實際：${JSON.stringify(afterShot)}`);
      checks.push('分鏡投稿 + 背景下載 + 狀態輪詢');
    } finally {
      if (asyncInstance) await asyncInstance.close().catch(() => {});
    }

    console.log('\n✅ Smoke test 全數通過：');
    for (const check of checks) console.log(`   - ${check}`);
  } finally {
    if (instance) await instance.close().catch(() => {});
    // Windows 上背景輪詢的假工具可能還在收尾，短暫鎖住 tempRoot；重試幾次再刪。
    await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

main().catch((error) => {
  console.error('\n❌ Smoke test 失敗：');
  console.error(error.stack || error);
  process.exitCode = 1;
});
