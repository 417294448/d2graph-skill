# 产品演示视频制作

本目录用脚本生成 README 中的 Arcade 风格产品演示视频（英文 / 中文），不属于 skill 本身，`scripts/package.mjs` 不会打包它。

## 依赖

- Python 3.12，以及 `pip install edge-tts playwright numpy pillow faster-whisper`
- Playwright Chromium：`python -m playwright install chromium`
- `ffmpeg` / `ffprobe` 在 PATH 中
- faster-whisper 的离线 `base` 模型（验收脚本使用，`HF_HUB_OFFLINE=1`）

## 一条命令构建

```powershell
cd video
python build.py                 # 两版全流程：voice → timeline → record → sound → compose
python build.py --lang en       # 只做英文版（zh / all）
python build.py --lang zh --from sound    # 从某个阶段继续：voice | timeline | record | sound | compose
python build.py --force-record  # 忽略已缓存的录制，重新录屏
```

产物在 `video/out/`：

- `d2graph-skill-arcade-en.mp4` / `-zh.mp4`：1920×1080、30 fps、H.264 + AAC
- 同名 `.srt` 字幕
- `contact-en.jpg` / `contact-zh.jpg`：每 6 秒一帧的 4 列拼图

中间产物统一在 `video/.cache/`（已 gitignore）：`<lang>/voice/`、`voice.json`、`timeline.json`、`frames/`、`frames.json`、`actions.json`、`record.meta.json`、`audio/mix.wav`。录制阶段默认 `slow=10`（放慢页面动画换有效帧率），如果 `record.meta.json` 与当前时间表一致会直接复用缓存。

## 改文案

所有章节、操作步骤、镜头与双语文案都在 `storyboard.json`：

- `lines[].<lang>.text`：字幕文本（每句一条字幕，英文每行 ≤ 42 字符、中文每行 ≤ 18 字，最多两行）。
- `lines[].<lang>.tts`：可选，给 TTS 的读法（例如把 `d2graph-skill` 写成 `D-two graph skill`）；缺省时等于 `text`。
- `steps[]`：`line` 为触发句序号（`-1` 表示章节末尾），`delay` 为相对该句开始的秒数，`do` 取 `move | click | type | key | upload | camera | wait | restore | scroll`。

改完先跑校验：`cd video && python -m unittest discover -s tests -v`。修改文案或时长后，`record.meta.json` 会失效，重新 `python build.py` 会自动重录。

## 换声音 / 替换底乐

- **换声音或语速**：改 `vlib/voice.py` 的 `VOICES`（英文 / 中文的两个 voice）、`RATE`、`PITCH`。`voice.json` 里的缓存哈希包含这些参数与后处理滤镜，`--from voice` 会自动重合成受影响的句子。
- **换底乐**：把授权音乐转成 48 kHz 立体声 wav 放到 `video/.cache/<lang>/audio/bgm.wav`，然后 `python build.py --lang <lang> --from sound`；混音会自动侧链压低（约 8–10 dB）。删除该文件后重跑同一命令会重新生成程序化底乐。
- **改音效 / 混音参数**：`vlib/sound.py` 中的 `make_bgm`、`make_sfx`、`mix`（点击 -14 dB、转场 whoosh -12 dB、片头 hit -8 dB、底乐 -20 dB、人声 0 dB，最后 `loudnorm=I=-16:TP=-2.0`）。改完删除 `video/.cache/<lang>/audio/` 下对应 wav 再 `--from sound`。

## 验收

```powershell
cd video
python check.py out/d2graph-skill-arcade-en.mp4
python check.py out/d2graph-skill-arcade-zh.mp4
```

逐项输出 PASS / FAIL：分辨率 / 帧率 / 音轨、体积 ≤ 10 MB、综合响度 -17～-15 LUFS 与真峰值 ≤ -1.0 dBTP、旁白区间内无 > 0.9 s 静音、faster-whisper 转写与文案相似度 ≥ 0.85（英文不得听成 “two graph”）、SRT 条数与时间对齐。

## 测试

```powershell
cd video
python -m unittest discover -s tests -v
```
