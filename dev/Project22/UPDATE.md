# 功能補強清單（含實作狀態）

> 狀態：2026-11-29。第 1、3（部分）、4、5、6、7、9、10 項已實作並通過測試；圖層（Layers）、bitmap text、aseprite 匯出、shade／tint 工具尚未提供。
>
> 已新增工具（共 22 個）：`import_image`、`analyze_image`、`extract_palette`、`import_sprite_sheet`、`edit_region`、`recolor`、`palette_ramp`、`diff_frames`、`lint`、`delete_frame`、`move_frame`、`set_frame_duration`、`set_frame_tag`、`align_frames`、`set_pivot`、`set_palette_lock`、`save_project`、`load_project`、`duplicate_canvas`、`rename_canvas`、`delete_canvas`、`list_history`、`undo_to`。
>
> 既有工具擴充：`draw_pixels`／`draw_shape` 支援 `symmetry`；`draw_shape` 新增 `ellipse`／`polygon`／`gradient`／`dither`；`view_image` 支援 `region`／`grid`／`underlay_path`／`scale`；`get_info` 加入 bbox、色彩統計、frame tags；`export_animation` 新增 `atlas` 與 `ping_pong`。

用過一輪後，我覺得這個 MCP 的核心其實已經很完整：`draw_pixels` 的 ASCII／batch、`draw_shape` 的 line／rect／circle／flood_fill、`transform_canvas` 的 outline／replace_color／apply_palette／crop／copy_paste、`get_pixels`、`view_image` 的 onion skin、`render_contact_sheet`、frames／clone／shift_rect、GIF／sheet 匯出、undo／redo，這些都幫了大忙。

如果只能再加幾個功能，我會優先把以下幾個排在前面：

## 1. 參考圖匯入與分析（最有感）
這次為了看懂 `preview_sheet.png`，我在 MCP 外面用 Node + pngjs 自己寫了尺寸、主色統計、連通區域 bounding box、32×32 降採樣。這些其實應該內建：

- `import_image(path, { max_size, palette_size, remove_bg, dither })`
  把參考圖載入成可編輯畫布，或直接 pixelize 成像素畫草稿。
- `analyze_image(path)`
  回傳 `{ width, height, palette: [{hex,count}], regions: [{x,y,w,h}], ascii: {legend,rows} }`。
- `extract_palette(path, k)`
  取前 k 色，直接丟給 `create_canvas` 的 palette。
- `view_image({ underlay: { path, opacity, offset } })`
  把參考圖墊在下面對照描圖，對我這種「看著參考圖畫」的情境幫助很大。

## 2. 圖層（Layers）
現在所有東西都壓在同一張畫布，畫臉、頭髮、劍、火焰時只能靠繪製順序；改一個地方就要整張重畫。

- `add_layer`／`select_layer`／`set_layer_visibility`／`reorder_layer`／`merge_layer`／`export_layer`
- 每個圖層獨立 undo、獨立匯出，對複雜角色與動畫幫助很大。

## 3. 選取區＋對稱繪圖
`shift_rect` 和 `copy_paste` 已經有，但缺「選取後連續操作」：

- `select_rect`／`select_by_color`（magic wand）→ `move`／`flip`／`scale`／`rotate`／`fill`／`clear`
- `symmetry: "h" | "v" | "both"` 加在 `draw_pixels`／`draw_shape` 上：畫臉只畫一半，自動鏡像，省一半時間。

## 4. 區域檢視＋品質檢查
`get_pixels` 已經能讀回區域，這點很好；但還缺：

- `view_image` 加 `region: {x,y,w,h}`、`scale`、`grid: true`
  想放大看 16×16 的臉或劍柄時，不用整張重新匯出。
- `get_info` 增加 `boundingBox`、`colorCount`、`colorsUsed`、每幀 bbox、透明像素數。
- `diff_frames(a,b)`／`diff_canvas`
  回傳變動像素數、bbox、差異圖；檢查待機動畫有沒有不該動的地方。
- `lint`
  調色盤溢出、孤立像素、對稱誤差、幀間漂移、透明破洞。

## 5. 調色盤鎖定與 ramp
`create_canvas` 的 palette 和 `apply_palette` 已經有，但還缺：

- `palette_lock: true`：畫圖時自動 snap 到最近調色盤色，確保 limited palette。
- `ramp(base, steps)`：由主色生成暗／中／亮階，維持色相一致。
- `swap_palette`／`recolor_by_key`：紅袍→黑袍、白天→夜晚，不用重畫。

## 6. 動畫／遊戲管線
- `set_pivot`／`get_pivot`（腳底中心、重心）＋匯出 JSON metadata（frame rects、durations、pivots、tags）。
- `align_frames`：依 bbox 對齊，避免動畫抖動。
- `export_animation` 增加 `aseprite`、`atlas`（JSON）、`ping_pong`／`hold` 模式。
- `delete_frame`／`move_frame`／frame tags（idle／walk／attack）。

## 7. 專案保存／載入＋畫布管理
畫布只在記憶體，重啟就沒了，而且上限 16 張：

- `save_project`／`load_project`（JSON + RLE，保留 layers／frames／palette／metadata）
- `duplicate_canvas`／`rename_canvas`／`delete_canvas`

## 8. 繪圖輔助
- `dither`（Bayer／checker／noise）、`gradient`（linear／radial + dither）
- `shade`／`tint`（依 palette ramp 加暗／加亮）
- `polygon`／`ellipse`（目前只有 line／rect／circle）
- `text`（bitmap font，用於預覽圖標籤、簽名）

## 9. 交易與具名 undo
- `transaction([...ops])`：把 draw + outline + transform 合成一個 undo checkpoint。
- `checkpoint(label)`／`undo_to(label)`／`list_history`：回到「劍鞘畫好後」這種狀態。

## 10. 匯入 sprite sheet／自動切格
- `import_sprite_sheet(path, { grid, frame_size })`：把現有 sheet 切回 frames。
- 這對「使用者給一張參考圖，我直接改」很重要。

---

**如果只能做 3 個，我會選：**

1. `import_image` + `analyze_image` + `extract_palette`（解決「看懂參考圖」）
2. Layers + selection + symmetry（解決「改局部不用重畫」）
3. `view_image` region／grid + `get_info` bbox／color stats + `diff`（解決「檢查細節與動畫漂移」）

這三個補上後，我畫圖的迭代速度和精準度應該會有明顯提升。