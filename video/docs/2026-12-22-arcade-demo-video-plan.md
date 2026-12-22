# d2graph-skill Arcade 演示视频 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** 用脚本化流水线生成两支 Arcade 产品演示风格的 1080p 宣传视频（英文旁白 + 英文字幕 / 中文旁白 + 中文字幕），替换 README 中的旧视频。

**Architecture：** `storyboard.json` 是唯一数据源（章节、操作步骤、镜头、双语文案）。流水线：`voice.py` 逐句 TTS → `timeline.py` 按旁白实际时长排时间表 → `record.py` 用 Playwright 按时间表真实操作页面并以 2× 像素密度抓帧、记录动作日志 → `sound.py` 生成底乐 / 音效并混音 → `compose.py` 合成镜头、光标、窗口框、标注、字幕并编码为 MP4 + SRT。`build.py` 串起全部步骤，`check.py` 做验收度量。

**Tech Stack：** Python 3.12、Playwright (Python, Chromium) + CDP、edge-tts 7.4、numpy 2.4、Pillow 11.3、ffmpeg 8.1、faster-whisper（离线 `base` 模型）、标准库 `unittest`（本机无 pytest，不新装依赖）。

**Spec：** `video/docs/2026-12-22-arcade-demo-video-design.md`

## Global Constraints

- 所有制作文件位于 `video/`；不得写入 `scripts/`、`docs/`（`docs/media` 的最终产物除外），因为 `scripts/package.mjs` 会打包这两个目录。
- 输出：1920×1080，30 fps，H.264 + AAC；单支目标 ≤ 10 MB。
- 源帧：Playwright 视口 1600×900，`deviceScaleFactor: 2`（源帧 3200×1800）；镜头缩放范围 1.0–2.0×。
- 页面：`video/source/output.html`（复制自 `catholic-org-chart/output.html`），界面语言保持 `en`；两版画面使用同一页面。
- 配音：英文 `en-US-AndrewMultilingualNeural`，中文 `zh-CN-YunyangNeural`；起始 `rate="-4%"`、`pitch="-2Hz"`。TTS 文本中品牌名写作 `D-two graph skill`（英）/ `D2 Graph Skill`（中）；字幕统一显示 `d2graph-skill`。
- 人声后处理后响度约 -16 LUFS，真峰值 ≤ -1 dBTP；旁白期间底乐侧链压低 8–10 dB，且比人声低至少 12 dB。
- 字幕：底部居中、半透明深色圆角底板、白字；英文 Segoe UI Semibold（`C:\Windows\Fonts\seguisb.ttf`）约 40 px、每行 ≤ 42 字符；中文微软雅黑 Bold（`C:\Windows\Fonts\msyhbd.ttc`）约 42 px、每行 ≤ 18 字；最多 2 行；比旁白提前 ≤ 0.1 s 出现。
- 品牌紫 `#6D5EF6`；窗口圆角 16 px；全景时窗口约占画面宽度 86%。
- 改字示例：`Advisory support` → `Advisory & synod support`；签名 `Made with d2graph-skill`，logo 用 `assets/logo.svg`，二者都放右下（`br`）。
- 章节间状态：演示完即复原；只有文本编辑与品牌保留到片尾（spec §5.8）。
- Git：用户要求只在明确同意后提交。各任务**不提交**；Task 9 完成并经用户目检后，才在 `main` 上做一次本地提交，不推送。
- 测试：`cd video && python -m unittest discover -s tests -v`。

## Review Focus

1. **中英旁白时长差异**：中文句子通常比英文短或长很多。每种语言的章节时长必须各自由该语言的旁白决定，动作不能落在另一种语言的时间点上。→ Task 3 测试 `test_steps_follow_language_line_times`。
2. **字幕过长**：润色后的文案超过行宽时，必须自动折行且最多 2 行；超过 2 行时构建应失败并报出是哪一句，而不是溢出画面。→ Task 1 测试 `test_wrap_rejects_three_lines`、`test_validate_reports_overlong_line`。
3. **选择器失效 / 元素不可见**：页面结构变了或面板没打开时，录制要立即失败并报出章节 id 和选择器，不能静默录出一段什么都没发生的画面。→ Task 4 测试 `test_missing_selector_fails_with_chapter_id`。
4. **TTS 网络失败或返回空音频**：edge-tts 偶发失败时要重试 3 次，仍失败就报出是哪一句；不能产出 0 秒的句子，导致时间轴错位。→ Task 2 测试 `test_synth_retries_then_raises`、`test_empty_audio_rejected`。
5. **镜头越界**：推近目标靠近页面边缘时，镜头裁切框不得超出源帧范围，避免露出黑边。→ Task 5 测试 `test_camera_clamped_to_frame`。

---

## 文件结构

```
video/
  docs/                         spec 与本计划
  source/output.html            源页面副本
  source/logo.svg               复制自 assets/logo.svg
  storyboard.json               章节 / 步骤 / 镜头 / 双语文案
  vlib/__init__.py
  vlib/storyboard.py            加载、校验、字幕折行
  vlib/voice.py                 TTS + 人声后处理
  vlib/timeline.py              按语言排时间表
  vlib/record.py                Playwright 录制 + 动作日志
  vlib/camera.py                缓动、镜头、光标轨迹
  vlib/render.py                单帧合成（舞台、窗口、光标、标注、角标、字幕、片头尾）
  vlib/sound.py                 底乐、音效、混音
  vlib/srt.py                   SRT 写出
  compose.py                    逐帧渲染 → ffmpeg 编码
  build.py                      一条命令出两版：python video/build.py [--lang en|zh|all] [--from STAGE]
  check.py                      验收度量
  README.md                     使用说明
  tests/                        unittest
  .cache/<lang>/...             中间产物（gitignore）
  out/                          成片（gitignore；Task 9 复制到 docs/media）
```

缓存目录约定（每种语言）：`video/.cache/<lang>/voice/*.wav`、`voice.json`、`timeline.json`、`frames/*.jpg`、`frames.json`、`actions.json`、`audio/mix.wav`。

---

### Task 1: 脚手架、storyboard 与校验

**Files：**
- Create: `video/source/output.html`（复制）、`video/source/logo.svg`（复制）、`video/storyboard.json`、`video/vlib/__init__.py`、`video/vlib/storyboard.py`、`video/tests/test_storyboard.py`、`video/README.md`（先写一节“如何改文案”，Task 8 补全）
- Modify: `.gitignore`（追加 `video/.cache/` 与 `video/out/`）

**Interfaces：**
- Produces：
  - `storyboard.json` 结构：
    ```json
    {"chapters": [{
      "id": "renderer",
      "badge": {"en": "Renderer", "zh": "渲染"},
      "callout": {"en": "SVG ↔ Sketch", "zh": "SVG ↔ 手绘"},
      "lines": [{"en": {"text": "...", "tts": "..."}, "zh": {"text": "...", "tts": "..."}}],
      "steps": [{"line": 0, "delay": 0.4, "do": "click", "selector": "#look-renderer"},
                {"line": 0, "delay": 1.2, "do": "camera", "selector": "#look-panel", "scale": 1.8},
                {"line": 1, "delay": 0.3, "do": "click", "selector": "#opt-renderer [data-value=sketch]"},
                {"line": -1, "delay": 0.0, "do": "restore", "selector": "#opt-renderer [data-value=svg]"}]
    }]}
    ```
    `do` ∈ `move | click | type | key | upload | camera | wait | restore`。`line: -1` 表示章节末尾（旁白结束后）。`camera` 的 `selector` 为 `"full"` 时拉回全景。`type` 带 `text`；`key` 带 `key`；`upload` 带 `file`（相对 `video/`）。`tts` 缺省时等于 `text`。
  - `load_storyboard(path: str) -> dict`
  - `validate(sb: dict) -> list[str]`：返回错误列表（空表示通过）。
  - `wrap(text: str, lang: str) -> list[str]`：按行宽折行（中文按字符 18，英文按单词 42），超过 2 行时抛 `ValueError`，消息包含原文。

- [ ] **Step 1: 复制源文件并改 `.gitignore`**

`cp catholic-org-chart/output.html video/source/output.html`；`cp assets/logo.svg video/source/logo.svg`；在 `.gitignore` 的 “Local build output” 段后追加 `video/.cache/`、`video/out/`。

- [ ] **Step 2: 写 `storyboard.json`**

12 个章节，id 依次为 `intro, page, canvas, renderer, styling, motion, edit, branding, focus, export, source, outro`；文案逐字取自 spec §5.7 表格。中文 `tts` 中把 `d2graph-skill` 换成 `D2 Graph Skill`，英文 `tts` 中换成 `D-two graph skill`；英文 “SVG / PNG / D2” 保持原样。步骤按 spec §5.7“画面操作”列与 §5.8 的复原规则编写，选择器取自页面：

| 用途 | 选择器 |
|---|---|
| 背景 / 边框 / 线型 / 渲染器面板 | `#look-bg`、`#look-border`、`#look-line`、`#look-renderer` |
| 背景 Night（索引 4）/ 默认 Mist（0） | `#opt-bg [data-value="4"]` / `#opt-bg [data-value="0"]` |
| 边框 Neon（2）、线型 Main path（4） | `#opt-border [data-value="2"]`、`#opt-line [data-value="4"]` |
| 恢复样式默认 | `#look-reset` |
| 渲染器 | `#opt-renderer [data-value="sketch"]` / `[data-value="svg"]` |
| 静态 / 动画、播放 | `#mode-seg [data-value="animated"]` / `[data-value="static"]`、`#play` |
| 编辑文字 | `#edit`，然后点击图中文本 “Advisory support” |
| 品牌 | `#brand-btn`、`#brand-file`（upload `source/logo.svg`）、`#brand-sign`、`#brand-logo-pos [data-value="br"]` |
| 标题 / 视图 | `#title-btn`、`#view`、`#view-panel [data-value="fit"]` / `[data-value="fill"]` |
| 导出 | `.exp[data-act="png2"]`、`.exp[data-act="svg"]`、`.exp[data-act="anim"]` |
| 源码 | `#source-details summary`、`#download-source` |

（`data-value` 是否为索引、编辑后如何提交，在 Task 4 Step 1 用真实页面核实；若不一致以页面为准，并同步修正本表对应的 storyboard 条目。）

- [ ] **Step 3: 写失败测试 `video/tests/test_storyboard.py`**

```python
class StoryboardTest(unittest.TestCase):
    def test_real_storyboard_is_valid(self):
        sb = load_storyboard(ROOT / "storyboard.json")
        self.assertEqual(validate(sb), [])
        self.assertEqual([c["id"] for c in sb["chapters"]][0], "intro")
        self.assertEqual(len(sb["chapters"]), 12)
    def test_brand_spoken_correctly(self):
        sb = load_storyboard(ROOT / "storyboard.json")
        tts = " ".join(l[g]["tts"] for c in sb["chapters"] for l in c["lines"] for g in ("en", "zh"))
        self.assertNotIn("d2graph", tts.lower())
    def test_wrap_zh_18_chars(self):
        self.assertTrue(all(len(x) <= 18 for x in wrap("十三套模板，一个离线页面，为你的编程助手而生。", "zh")))
    def test_wrap_en_42_chars(self):
        self.assertTrue(all(len(x) <= 42 for x in wrap("Restyle every card and every connection, and watch it update live.", "en")))
    def test_wrap_rejects_three_lines(self):
        with self.assertRaises(ValueError): wrap("字" * 60, "zh")
    def test_validate_reports_overlong_line(self):
        sb = {"chapters": [{"id": "x", "badge": {"en": "X", "zh": "X"}, "callout": {"en": "", "zh": ""},
              "lines": [{"en": {"text": "word " * 30}, "zh": {"text": "好"}}], "steps": []}]}
        self.assertTrue(any("x" in e and "en" in e for e in validate(sb)))
    def test_validate_rejects_step_line_out_of_range(self):
        ...  # steps[].line 超出 lines 范围（且不等于 -1）时报错，消息含章节 id
```

- [ ] **Step 4: 运行，确认失败**（`ModuleNotFoundError: vlib.storyboard`）

- [ ] **Step 5: 实现 `vlib/storyboard.py`**：`validate` 检查必填键、`do` 取值、`line` 范围、`wrap` 是否抛错（把异常转成带 `chapter id` + 语言的错误字符串）。

- [ ] **Step 6: 运行测试，全部通过**

---

### Task 2: 配音（TTS + 后处理）

**Files：** Create `video/vlib/voice.py`、`video/tests/test_voice.py`

**Interfaces：**
- Consumes：Task 1 的 `load_storyboard`。
- Produces：
  - `VOICES = {"en": "en-US-AndrewMultilingualNeural", "zh": "zh-CN-YunjianNeural"}`；`RATE = "-4%"`；`PITCH = "-2Hz"`
  - `synth(text: str, voice: str, out_mp3: Path, tries: int = 3, _comm=edge_tts.Communicate) -> Path`：失败重试，3 次仍失败抛 `RuntimeError`，消息含原文；输出文件 < 1 KB 视为空音频并抛错。
  - `postprocess(src: Path, dst_wav: Path) -> float`：ffmpeg 处理并返回秒数。滤镜链：`silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,highpass=f=70,equalizer=f=120:t=q:w=1:g=2,equalizer=f=250:t=q:w=1.2:g=-2.5,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120,loudnorm=I=-16:TP=-1.5:LRA=7`，输出 48 kHz 单声道 wav。
  - `build_voice(sb: dict, lang: str, cache: Path) -> list[dict]`：写 `cache/voice/<chapter>-<n>.wav` 与 `cache/voice.json`，元素为 `{"chapter": str, "index": int, "text": str, "file": str, "duration": float}`。已存在且文本哈希未变的句子跳过合成（缓存键存在 `voice.json` 的 `hash` 字段）。

- [ ] **Step 1: 写失败测试**：`test_synth_retries_then_raises`（假 `_comm` 每次抛 `Exception`，断言调用 3 次后 `RuntimeError` 且消息含原文）；`test_empty_audio_rejected`（假 `_comm` 写出 0 字节文件 → `RuntimeError`）；`test_build_voice_skips_cached`（预置 `voice.json` + wav、hash 一致时，`synth` 不被调用，用 `unittest.mock.patch`）。
- [ ] **Step 2: 运行，确认失败**
- [ ] **Step 3: 实现 `vlib/voice.py`**（`edge_tts.Communicate(text, voice, rate=RATE, pitch=PITCH).save(path)`，用 `asyncio.run`）
- [ ] **Step 4: 运行测试，通过**
- [ ] **Step 5: 真实合成验证**：`cd video && python -c "from vlib.voice import *; from vlib.storyboard import *; build_voice(load_storyboard('storyboard.json'),'en',Path('.cache/en'))"`（中文同理）。预期：24 段左右 wav；`ffmpeg -i <wav> -af ebur128 -f null -` 显示 I ≈ -16 LUFS；用 faster-whisper（`HF_HUB_OFFLINE=1`，`base`）转写 intro 与 outro，英文识别出 “D2 graph”/“D-two graph”，中文识别出 “D2”。读音不对时调整 `tts` 文本，而不是改字幕。

---

### Task 3: 时间表

**Files：** Create `video/vlib/timeline.py`、`video/tests/test_timeline.py`

**Interfaces：**
- Consumes：storyboard dict、`voice.json` 列表。
- Produces：
  - 常量：`LEAD_IN = 0.5`（章节开始到首句）、`GAP = 0.35`（句间）、`TAIL = 0.9`（末句到章末，含复原动作时间）、`INTRO_MIN = 4.0`、`OUTRO_MIN = 6.0`。
  - `build_timeline(sb: dict, voice: list[dict], lang: str) -> dict`，调用方把结果以 JSON 写入 `timeline.json`：
    ```json
    {"total": 96.2,
     "chapters": [{"id": "intro", "start": 0.0, "end": 4.6, "badge": "...", "callout": "..."}],
     "lines": [{"chapter": "intro", "index": 0, "start": 0.5, "end": 2.1, "text": "...", "file": "..."}],
     "steps": [{"t": 0.9, "chapter": "renderer", "do": "click", "selector": "..."}]}
    ```
    `steps[].t = 对应句子 start + delay`；`line == -1` 时 `t = 末句 end + delay`。章节时长 = max(LEAD_IN + 各句时长 + 句间 GAP + TAIL, 章节最小值)。`badge`/`callout` 取 `lang` 对应的字符串。

- [ ] **Step 1: 写失败测试**：`test_chapters_contiguous`（相邻章节 `end == start`）；`test_intro_outro_minimums`；`test_steps_follow_language_line_times`（同一 storyboard，英文句 2 s、中文句 3 s，两份时间表中同一 step 的 `t` 分别等于各自句子 start + delay）；`test_end_of_chapter_step`（`line: -1` 的 step 落在末句 end 之后、章末之前）；`test_lines_do_not_overlap`。
- [ ] **Step 2: 运行，确认失败**
- [ ] **Step 3: 实现**
- [ ] **Step 4: 运行测试，通过**

---

### Task 4: 录制（Playwright + 动作日志）

**Files：** Create `video/vlib/record.py`、`video/tests/test_record.py`

**Interfaces：**
- Consumes：`timeline.json`。
- Produces：
  - `record(timeline: dict, page_path: Path, out: Path, slow: float = 1.0) -> None`，写出：
    - `out/frames/<n>.jpg`（3200×1800，JPEG q92）与 `out/frames.json`：`[{"t": float, "file": str}]`（t 已换算为成片时间）；
    - `out/actions.json`：`[{"t": float, "do": str, "chapter": str, "point": [x, y] | null, "box": [x, y, w, h] | null, "scale": float | null}]`，坐标为 1600×900 CSS 像素；`camera` 步骤记录目标元素的 box（`"full"` 时 box 为 null）。
  - `resolve(page, step: dict) -> tuple[box, point]`：找不到或不可见时抛 `RecordError(f"{chapter}: {selector}")`。
- 抓帧做法（选定）：CDP `Page.startScreencast`（`format=jpeg, quality=92, maxWidth=3200, maxHeight=1800, everyNthFrame=1`），每帧回调里立即 `Page.screencastFrameAck`，用 `metadata.timestamp` 减起点得到时间。`slow > 1` 时：`Animation.setPlaybackRate(1/slow)`，所有步骤时间乘 `slow`，帧时间除以 `slow`。
- 鼠标：`click`/`move` 先用 `page.mouse.move(x, y, steps=N)` 移到元素中心（N 按距离计，保证 hover 态与后期光标一致），再 `mouse.down/up`。页面打开时 `accept_downloads=True`，下载文件丢弃。
- 文字编辑（第 6 章）：进入编辑模式后点击 “Advisory support” 文本节点，全选后输入新文本并提交（提交方式以 Step 1 核实结果为准）。

- [ ] **Step 1: 核实页面交互**：写一次性探查脚本（不入库），在真实页面上确认：`#opt-bg/#opt-border/#opt-line` 子项的 `data-value` 是否为索引；编辑文字的提交方式（Enter / 失焦）；`#brand-file` 能否 `set_input_files`；`#title-btn` 在本页可见（它带 `hidden` 属性，确认运行时会显示）。把不一致处修正到 `storyboard.json`。
- [ ] **Step 2: 写失败测试**：`test_missing_selector_fails_with_chapter_id`（在一个只有 `<button id=a>` 的 data: URL 页面上 resolve `{"chapter": "canvas", "selector": "#nope"}` → `RecordError`，消息含 `canvas` 与 `#nope`）；`test_resolve_returns_center_point`（`#a` 的 point 等于 box 中心）；`test_frames_json_monotonic`（对一个 1 秒、含一次 click 的最小时间表录制，`frames.json` 时间单调递增，`actions.json` 有 1 条 click）。
- [ ] **Step 3: 运行，确认失败**
- [ ] **Step 4: 实现 `vlib/record.py`**
- [ ] **Step 5: 运行测试，通过**
- [ ] **Step 6: 真实录制验证**：对英文时间表 `record(..., slow=1.0)`。预期：无异常；统计 `motion` 区间（每个 click 后 1 s 内）相邻帧间隔，计算有效帧率。若任一区间有效帧率 < 24 fps，改用 `slow=2.5` 重录并再次统计，把达标的 `slow` 值写成 `build.py` 默认值。抽查第 3、5、7、9 章各 1 帧，确认状态正确（Sketch、动画、品牌、导出区）。

---

### Task 5: 镜头与光标运动

**Files：** Create `video/vlib/camera.py`、`video/tests/test_camera.py`

**Interfaces：**
- Consumes：`actions.json`。
- Produces（坐标均为 1600×900 CSS 像素）：
  - `ease_in_out(u: float) -> float`（三次 smoothstep，u 截断到 [0, 1]）。
  - `camera_keys(actions: list[dict]) -> list[dict]`：由 `camera` 动作生成 `{"t", "cx", "cy", "scale"}`；box 目标的 scale 取动作里的 `scale`，缺省时取 `min(2.0, 0.6 * 1600 / box_w, 0.6 * 900 / box_h)`，并截断到 [1.0, 2.0]；`"full"` → 中心 (800, 450)、scale 1.0。起始帧为全景。
  - `camera_at(t: float, keys: list[dict], move: float = 0.8) -> tuple[float, float, float]`：在每个 key 的 t 处开始用 `ease_in_out` 过渡 `move` 秒；结果裁切框 `(1600/scale) × (900/scale)` 被夹在 `[0, 1600] × [0, 900]` 内。
  - `cursor_at(t: float, actions: list[dict]) -> tuple[float, float, float]`：返回 `(x, y, press)`；两个有 point 的动作之间用二次贝塞尔曲线移动（控制点为中点向上偏移距离的 12%），在目标动作前 0.55 s 开始移动、到达时刻等于动作 t；`press` 在 click 的 t 到 t+0.35 s 内从 1 衰减到 0，其余为 0。片头前光标位于 (1300, 760)。

- [ ] **Step 1: 写失败测试**：`test_ease_endpoints`（0→0、1→1、0.5→0.5）；`test_camera_starts_full`；`test_camera_clamped_to_frame`（目标 box 在 (1580, 880, 20, 20)，scale 2.0 时裁切框右下不超出 (1600, 900)）；`test_camera_scale_bounds`（很大的 box → 1.0，很小 → 2.0）；`test_cursor_arrives_on_time`（`cursor_at(click.t)` 等于 click 的 point）；`test_press_decays`。
- [ ] **Step 2: 运行，确认失败**
- [ ] **Step 3: 实现**
- [ ] **Step 4: 运行测试，通过**

---

### Task 6: 单帧合成与 SRT

**Files：** Create `video/vlib/render.py`、`video/vlib/srt.py`、`video/tests/test_render.py`

**Interfaces：**
- Consumes：Task 1 `wrap`、Task 5 `camera_at` / `cursor_at`、`timeline.json`、`frames.json`。
- Produces：
  - `write_srt(lines: list[dict], lang: str, path: Path) -> None`：序号从 1 开始，时间 `HH:MM:SS,mmm`，开始时间 = `max(0, start - 0.1)`，文本用 `wrap` 折行。
  - `Renderer(timeline: dict, frames: list[dict], actions: list[dict], lang: str, cache: Path)`，方法 `frame(t: float) -> PIL.Image.Image`（1920×1080 RGB）。图层自下而上：
    1. 背景：深色渐变（`#0B0B1A` → `#1A1440`）加两团缓慢漂移的品牌紫柔光（预渲染一次，按 t 平移）。
    2. 窗口：全景宽 1652 px（86%），按 16:9 + 36 px 顶栏；顶栏三个圆点与文字 `output.html`；圆角 16 px，阴影模糊 40 px、不透明度 45%。
    3. 页面画面：取 `frames` 中 t 之前最近的一帧，按 `camera_at` 裁切（源帧坐标 = CSS 坐标 × 2）并缩放到窗口内容区（LANCZOS）。
    4. 光标：矢量箭头（白填充、1.5 px 深色描边、柔和阴影），高约 28 px × `(0.85 + 0.15 * scale)`；坐标经同一镜头变换映射到窗口；`press > 0` 时画品牌紫光圈（半径 12→34 px、不透明度随 press 衰减），箭头缩小 8%。
    5. 标注：章节 `callout` 非空时，在章节第一个 click 后 0.3 s 出现，淡入 + 上移 12 px（0.35 s），章末前 0.4 s 淡出；位置在当前点击点右上方 24 px，越界时翻到左侧或下方；圆角胶囊、品牌紫底、白字。
    6. 章节角标：左上 (48, 40)，`NN / 10` + 章节名（intro / outro 不显示），切章时从左滑入 0.4 s。
    7. 字幕：按 Global Constraints 的样式与行宽，底边距 64 px；只在对应句的显示时间内绘制。若当前点击点映射到画面后落在字幕底板区域内，`camera_at` 返回的中心向下偏移，使目标上移到字幕区之上（在 `Renderer` 内对 cy 做修正，偏移量取重叠高度 / scale）。
    8. 片头（intro 章节）：前 1.6 s 只有背景 + `source/logo.svg`（预先用 Playwright 把 SVG 渲染成 PNG 缓存）与字标 “d2graph-skill”（Segoe UI Semibold 84 px）淡入并轻微放大；1.6–3.2 s 窗口从下方 120 px 处升入就位（ease_in_out）。
    9. 片尾（outro 章节）：首句结束后窗口淡出、缩小到 0.92，片尾卡淡入：主标题（en “Clarity, delivered.” / zh “清晰，即刻呈现。”，72 px）、`d2graph-skill`（品牌紫）、`github.com/417294448/d2graph-skill`、副标题（en “13 templates · One offline HTML · Built for your coding agent” / zh “13 套模板 · 一个离线 HTML · 为你的编程助手而生”）。
- [ ] **Step 1: 写失败测试**：`test_srt_format`（两句 → 序号、`00:00:00,400 --> 00:00:02,100` 格式、空行分隔）；`test_srt_lead_clamped_at_zero`；`test_frame_size_and_mode`（用 2 张纯色假源帧与最小时间表，`frame(1.0)` 为 1920×1080 RGB）；`test_subtitle_drawn_only_during_line`（同一位置像素在句内与句外不同）；`test_picks_latest_frame_before_t`。
- [ ] **Step 2: 运行，确认失败**
- [ ] **Step 3: 实现 `srt.py` 与 `render.py`**
- [ ] **Step 4: 运行测试，通过**
- [ ] **Step 5: 目检**：用 Task 4 录到的英文素材，渲染 t = 2、10、25、45、80 s 与 outro 中点的 PNG 到 `video/.cache/en/peek/`，用 Read 查看：推近帧 UI 文字锐利、光标与按钮对齐、字幕不压住目标、片头片尾排版正常。

---

### Task 7: 底乐、音效与混音

**Files：** Create `video/vlib/sound.py`、`video/tests/test_sound.py`

**Interfaces：**
- Consumes：`timeline.json`、`actions.json`、`voice/*.wav`。
- Produces：
  - `make_bgm(duration: float, path: Path, sr: int = 48000) -> None`：numpy 合成立体声：每 4 拍换和弦的柔和 pad（Am–F–C–G，锯齿波叠加后低通、慢速起音）+ 100 BPM 的柔和低频脉冲；片头 0–3.2 s 有一次滤波上扬（cutoff 扫频），最后 3 s 淡出。峰值归一到 -6 dBFS。
  - `make_sfx(kind: str, path: Path, sr: int = 48000) -> None`，`kind` ∈ `click`（2.2 kHz 正弦 + 指数衰减 40 ms）、`whoosh`（白噪声经带通扫频 400 Hz→4 kHz，0.6 s，起止淡入淡出）、`hit`（55 Hz 正弦 + 噪声瞬态，0.9 s 衰减）。
  - `voice_track(timeline: dict, path: Path) -> None`：按 `lines[].start` 把每句 wav 放到时间轴上，总长 = `timeline.total`。
  - `mix(timeline: dict, actions: list[dict], cache: Path, out_wav: Path) -> None`：ffmpeg 混音：底乐经 `sidechaincompress=threshold=0.02:ratio=8:attack=20:release=350`（侧链为人声）；音效按事件放置——每个 click 放 `click`（-14 dB）、每次切章放 `whoosh`（-12 dB，在章节 start 前 0.25 s）、intro 1.6 s 放 `hit`（-8 dB）；底乐基础电平 -20 dB；人声 0 dB；最后 `loudnorm=I=-16:TP=-1.0`。
- [ ] **Step 1: 写失败测试**：`test_bgm_duration_and_peak`（10 s → 长度误差 < 1 帧，峰值 ≤ -6 dBFS + 0.1）；`test_sfx_kinds`（三种都生成且非静音，未知 kind 抛 `ValueError`）；`test_voice_track_places_lines`（两句假 wav 放在 0.5 s、3.0 s，对应位置能量 > 阈值、空隙处 ≈ 0）。
- [ ] **Step 2: 运行，确认失败**
- [ ] **Step 3: 实现**
- [ ] **Step 4: 运行测试，通过**
- [ ] **Step 5: 度量验证**：对英文时间表生成 `mix.wav`；`ffmpeg -i mix.wav -af ebur128=peak=true -f null -` → I 在 -17～-15 LUFS、True peak ≤ -1.0 dBTP。用 `astats` 比较某句旁白区间的混音能量与同区间底乐单轨（已 duck）能量，差值 ≥ 12 dB。

---

### Task 8: 编码、构建入口、验收脚本

**Files：** Create `video/compose.py`、`video/build.py`、`video/check.py`；Modify `video/README.md`

**Interfaces：**
- Consumes：以上全部。
- Produces：
  - `compose.py`：`compose(lang: str, cache: Path, out_mp4: Path, out_srt: Path) -> None`。逐帧（30 fps，`n / 30`）调用 `Renderer.frame`，把 rgb24 原始字节写入 ffmpeg stdin：`-f rawvideo -pix_fmt rgb24 -s 1920x1080 -r 30 -i - -i mix.wav -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -profile:v high -c:a aac -b:a 160k -movflags +faststart -shortest`。若成片 > 10 MB，按比例提高 CRF 重编码一次（最多到 24），并打印最终大小。同时写 SRT。
  - `build.py`：`python video/build.py [--lang en|zh|all] [--from voice|timeline|record|sound|compose] [--slow S]`，顺序执行 voice → timeline → record → sound → compose，输出 `video/out/d2graph-skill-arcade-<lang>.mp4` 与 `.srt`；`--from` 跳过之前已缓存的阶段。最后生成 `video/out/contact-<lang>.jpg`（每 6 s 一帧，4 列拼图）。
  - `check.py`：`python video/check.py video/out/d2graph-skill-arcade-<lang>.mp4`，逐项打印 PASS/FAIL：
    1. 分辨率 1920×1080、30 fps、有音轨；
    2. 体积 ≤ 10 MB；
    3. 响度 I ∈ [-17, -15] LUFS，true peak ≤ -1.0 dBTP（ebur128）；
    4. 旁白区间内无 > 0.9 s 的静音（silencedetect -35 dB，只看 `timeline.json` 的句子区间并集，章节转场处允许 ≤ 1.2 s）；
    5. faster-whisper `base`（`HF_HUB_OFFLINE=1`）转写与 storyboard 文案的词级相似度 ≥ 0.85（`difflib.SequenceMatcher`，中文按字符），且英文转写不含 “two graph”；
    6. SRT 条数 = 句子数，且每条开始时间与对应句 start 的差 ≤ 0.1 s。
- [ ] **Step 1: 实现 `compose.py`、`build.py`、`check.py`**（这三者是编排与度量，没有可单测的独立逻辑；验证靠 Step 2–4 的真实运行）
- [ ] **Step 2: 全量构建**：`python video/build.py --lang all`，预期产出两支 MP4、两份 SRT、两张 contact sheet，无异常。
- [ ] **Step 3: 验收**：对两支视频运行 `check.py`，全部 PASS。FAIL 时回到对应阶段调整（读音 → storyboard `tts`；空白 → `GAP/TAIL`；响度 → `mix`；体积 → CRF），重新 `--from` 构建。
- [ ] **Step 4: 目检**：Read 两张 contact sheet，并抽查推近最深的 3 帧（从 `actions.json` 找 scale 最大的 camera 时刻导出单帧），确认清晰、字幕正确、无黑边。
- [ ] **Step 5: 补全 `video/README.md`**：依赖、一条命令构建、如何改文案 / 换声音 / 替换底乐（把授权音乐放到 `video/.cache/<lang>/audio/bgm.wav` 并 `--from sound`，或在 README 写明的覆盖路径）、`check.py` 用法。
- [ ] **Step 6: 跑全部单测**：`cd video && python -m unittest discover -s tests -v`，全部通过。

---

### Task 9: 接入仓库并交付目检

**Files：**
- Create: `docs/media/d2graph-skill-arcade-en.mp4`、`docs/media/d2graph-skill-arcade-zh.mp4`、同名 `.srt`、`docs/media/product-tour-zh.jpg`
- Modify: `docs/media/product-tour.jpg`（重新生成）、`README.md:25-27`、`README.zh-CN.md:25-27`、`README.ja.md:25-27`、`README.ko.md:25-27`、`CHANGELOG.md`
- Delete: `docs/media/` 下的旧版 2:12 英文宣传片

**Interfaces：** Consumes `video/out/*`。

- [ ] **Step 1: 复制成片与 SRT 到 `docs/media/`；海报**：从各版 renderer 章节推近完成后的时刻截帧，`ffmpeg -ss <t> -i <mp4> -frames:v 1 -q:v 3`，英文版覆盖 `product-tour.jpg`，中文版写 `product-tour-zh.jpg`。
- [ ] **Step 2: 改 README**：四份 README 第 25–27 行保持原有结构，只换链接、时长（取实际时长，格式沿用各文件原写法，如 `1 min 36 sec` / `1 分 36 秒` / `1분 36초`）和描述：
  - `README.md`：`English narration · subtitles · 1080p`，链接英文版；
  - `README.zh-CN.md`：海报 `product-tour-zh.jpg`、链接中文版、`中文配音 · 中文字幕 · 1080p`；
  - `README.ja.md`：英文版、`英語ナレーション · 字幕付き · 1080p`；
  - `README.ko.md`：英文版、`영어 내레이션 · 자막 · 1080p`。
- [ ] **Step 3: 删除旧视频**，并确认仓库文档内已无旧版宣传片文件名引用。
- [ ] **Step 4: CHANGELOG**：按文件现有格式，在顶部未发布段落加一条 docs 记录（中英视频、Arcade 风格、字幕、制作脚本位于 `video/`）。
- [ ] **Step 5: 打包检查**：`node scripts/package.mjs --out "$TEMP/d2v/check.zip"`，确认输出的文件列表里没有 `video/`，且 zip 体积相比之前没有异常增长（新旧视频体积差在预期内）。
- [ ] **Step 6: 交付目检（停在这里）**：向用户汇报两支视频路径、实际时长 / 体积、`check.py` 结果、两张 contact sheet，请用户播放试听。**用户确认前不提交。**
- [ ] **Step 7: 用户确认后提交**：
  ```bash
  git add .gitignore video/ docs/media/ README.md README.zh-CN.md README.ja.md README.ko.md CHANGELOG.md
  git rm docs/media/<旧版宣传片>.mp4
  git commit -m "docs: 新增 Arcade 风格中英文产品演示视频及制作脚本

  Co-Authored-By: Claude <noreply@anthropic.com>"
  ```
  不推送。
