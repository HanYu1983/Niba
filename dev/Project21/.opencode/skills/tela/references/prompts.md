# MiniMax-H3 Prompt 範本（tela）

`Ref2VA` 與多參考任務在 `cfg=1.0`、6 步蒸餾下，**一句話的 prompt 幾乎一定會原封不動複製 `<Video 1>`**。務必用官方六段式，存成 `.txt` 後以 `--prompt @prompt.txt` 傳入（HTTP API 只吃字面文字，不吃 `@file`）。

官方指南：

- Ref2VA：<https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_ref_en.md>
- Base T2VA/FL2VA：<https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md>
- Prompt 寫作 skill：<https://github.com/MiniMax-AI/MiniMax-H3/blob/main/skills/h3-prompt-writing/SKILL.md>

## 骨架

```text
subject_definitions:
<Subject 1>: ...
<Scene 1>: ...

summary:
[reference generation] 一句話描述整段影片要做什麼。

retention_analysis:
<Subject 1> (throughout [Shot 1]): 哪些特徵 must be fully_preserved、從哪個 <Picture N> 來。

detailed_description:
[Shot 1] 鏡頭、光線、機位、動作、表情、台詞 <d>[English] ...</d>。
[Shot 2] ...

overall_soundscape: 環境音、呼吸、布料聲、麥克風距離感。

non_diegetic_music: N/A 或配樂描述。
```

## 範例 A：身份鎖定的 Ref2VA 自拍＋耳語（單圖參考）

對應 `--ref face.png:0.92mp --frames 124 --audio generate`。

```text
subject_definitions:
<Subject 1>: The young woman from <Picture 1>, keeping her exact face, eyes, eyebrows, nose, lips, skin tone, and dark brown hair.

summary:
[reference generation] Casual handheld vertical front-facing iPhone video of <Subject 1> lying on an unmade bed in a normal apartment bedroom, leaning close to the phone camera to whisper.

retention_analysis:
<Subject 1> (throughout [Shot 1]): face, identity, natural skin, and hair fully_preserved from <Picture 1>.

detailed_description:
[Shot 1] Live-action, casual unedited vertical front-facing iPhone selfie video. <Subject 1> (S1), wearing a plain dark grey cotton t-shirt, lies on her stomach propped on her elbows on an unmade white bed in a slightly cluttered ordinary bedroom lit by flat overcast daylight from a window off to the side. The front camera has deep focus so the plain wall, nightstand, and messy sheets remain clearly visible, with slight natural handheld shake and matte, low-contrast phone exposure. She looks straight into the lens with a relaxed, neutral expression, then shifts slightly forward on the bed so her face comes close to the phone. (S1), speaking in a quiet, natural, breathy whisper close to the phone mic says: <d>[English] You know... I do not exist.</d> She stays still for a brief moment looking calmly at the camera.

overall_soundscape: Quiet apartment room tone, soft rustle of bedsheets, natural breath before speaking, close phone-mic voice proximity.

non_diegetic_music: N/A
```

## 範例 B：換角＋背景替換（多參考、沿用 guide 音軌）

`--ref subject.png` → `<Picture 1>`、`--ref background.png` → `<Picture 2>`、`--ref guide.mp4` → `<Video 1>` + `<Audio 1>`。

```text
subject_definitions:
<Subject 1>: The woman from <Picture 1>, keeping her exact face, hairstyle, build, and outfit.
<Scene 1>: The indoor studio setting from <Picture 2>, keeping its architecture, furniture, and lighting direction.

summary:
[reference generation] Replace the person in <Video 1> with <Subject 1> inside <Scene 1>, preserving the camera framing, body choreography, and facial timing from <Video 1> while keeping the original soundtrack from <Audio 1>.

retention_analysis:
<Subject 1> (throughout [Shot 1]): face, identity, hair, and outfit fully_preserved from <Picture 1>.
<Scene 1> (throughout [Shot 1]): room layout, materials, and lighting direction fully_preserved from <Picture 2>.

detailed_description:
[Shot 1] The camera framing, lens, and handheld motion follow <Video 1> exactly. <Subject 1> (S1) performs the same gestures and expressions as the person in <Video 1>, now standing inside <Scene 1> with matching light direction and contact shadows. Clothing and hair move with the same timing as the guide. <d>[English] Keep the words from <Audio 1>.</d>

overall_soundscape: Match <Audio 1> exactly; keep room tone and voice proximity.

non_diegetic_music: N/A
```

## 範例 C：多影片融合（雙人對話、自動配音）

`--ref v1.mp4` → `<Video 1>` + `<Audio 1>`；`--ref v2.mp4` → `<Video 2>` + `<Audio 2>`；`--audio generate`（多影片預設）。

```text
subject_definitions:
<Subject 1>: The woman speaking English in <Video 1>, keeping her face, hair, and clothing.
<Subject 2>: The woman speaking Italian in <Video 2>, keeping her face, hair, and clothing.
<Scene 1>: A 16:9 cafe interior that fits both reference clips.

summary:
[reference generation] Fuse <Subject 1> and <Subject 2> into <Scene 1> as a two-shot conversation, each keeping her own voice, language, and delivery.

retention_analysis:
<Subject 1> (throughout [Shot 1]): identity and wardrobe fully_preserved from <Video 1>.
<Subject 2> (throughout [Shot 1]): identity and wardrobe fully_preserved from <Video 2>.

detailed_description:
[Shot 1] 16:9 medium two-shot across a small cafe table, flat overcast daylight, deep focus. <Subject 1> (S1) sits camera left and says: <d>[English] I did not expect to see you here.</d> <Subject 2> (S2) sits camera right, smiles, and answers: <d>[Italian] Nemmeno io, ma il caffè è buono.</d> Both keep the head motion and hand gestures suggested by their reference clips.

overall_soundscape: Cafe room tone, cups on saucers, close table voice proximity, no overlapping speech.

non_diegetic_music: N/A
```

## 參考對照

| 傳入 | prompt 裡的標記 |
|---|---|
| `--ref a.png`、`--ref b.png` | `<Picture 1>`、`<Picture 2>`（依旗標順序） |
| `--ref clip.mp4` | `<Video 1>`，音軌自動為 `<Audio 1>` |
| `--ref guide.wav` | `<Audio 1>`（也可獨立於影片） |
| `--refmod dama` | 視覺 RefMod 映射為 `<Picture 1>` |
| `--first-frame a.png --last-frame b.png` | 不要寫 `<Picture N>`，改用 FL2VA 的轉場描述 |
| `--canvas` + `--mask` | 用「把 X 換成 Y、保持場景光線一致」的描述，不要引用 `<Picture N>` 以外的素材 |

## 語音規則（違反就生成亂語）

- 台詞逐字寫在 `<d>[語言] 台詞</d>`，語言標籤要與文字一致（`[English]`、`[Italian]`、`[Chinese]`、`[Japanese]`…）。
- 每段台詞標發言者 `(S1)`、`(S2)`；同一時間只有一個人說話。
- 不要寫「她說了一句話」讓模型自己編台詞。
- 台詞長度要對得上秒數：`--frames 73`（約 3 秒）放不進 15 秒的對白。每秒約 2–3 個英文詞較穩。
- `overall_soundscape` 要寫環境音與麥克風距離，否則語音容易乾扁或過大。

## 真實感與常見坑

- 要「手機自拍感」：flat/cool overcast daylight、deep phone focus、matte 低對比、輕微手震；避免 golden-hour 暖光、淺景深、假雀斑。
- 可加 `--lora MMH3-RealismSlider-V1.safetensors:0.5`（檔案需自行放入 `loras/`）。
- `--prompt-neg` 只在 `--cfg > 1.0` 生效；6 步蒸餾（cfg=1.0）不要期待負面提示。
- 換臉成功與否先看三件事：六段式是否完整、LoRA 是否帶 `:branch`、`<Picture N>` 編號是否對得上 `--ref` 順序。
- 長影片分鏡用 ` || ` 分隔節拍，每個節拍各自描述，不要把所有動作塞進 `[Shot 1]`。
