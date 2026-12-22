<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="d2graph-skill ロゴ" width="290">
</picture>

**コードリポジトリ、ドキュメント、口頭での説明から 1 枚の図を描き、オフラインで開ける単一 HTML として出力します。**

[English](README.md) | [简体中文](README.zh-CN.md) | 日本語 | [한국어](README.ko.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](#インストール)
[![Renderer: D2 (WASM)](https://img.shields.io/badge/renderer-D2%20WASM-6C5CE7.svg)](https://d2lang.com)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

</div>

`d2graph-skill` は、[Agent Skills](https://agentskills.io) 標準に準拠した移植可能なスキルで、[Claude Code](https://claude.com/claude-code)、[OpenAI Codex](https://developers.openai.com/codex/)、[Cursor](https://cursor.com)、[Qoder](https://qoder.com)、[TRAE](https://www.trae.ai)、[DeepSeek Harness（dsh）](https://dshai.org)、OpenCode、Gemini CLI、GitHub Copilot などのコーディングエージェントおよびハーネスで使えます（`SKILL.md` を読み込むエージェントならどれでも動作します）。システムを任意の言語で説明するか、リポジトリやドキュメントを指定すると、13 種類の組み込みシナリオテンプレートから選んで**1 枚**の図を描きます。成果物は自己完結型のオフライン HTML ページで、SVG、PNG、WebP、JPG、アニメーション SVG、GIF を書き出せます（コマンドラインのセルフテストでは全ボードを ZIP バンドルとしても保存できます）。

レンダリングには [`@d2lang/d2`](https://www.npmjs.com/package/@d2lang/d2)（WASM）を使用し、ネイティブの D2 CLI も管理者権限も不要です。`.d2` ソースは一時的にシステムの一時ディレクトリへ置かれ、生成ページは作業フォルダの `.d2-page/<slug>/` に書き出されます。ページには `.d2` ソースを表示する読み取り専用パネルが組み込まれ、コピーやダウンロードができます。ページ内で編集したテキストもそれらに反映されます。

## 製品紹介動画

https://github.com/user-attachments/assets/d0d8f029-2b6d-4460-913c-ab5466b22572

**[製品紹介動画を見る](docs/media/d2graph-skill-arcade-en.mp4)** · 1 分 12 秒 · 英語ナレーション · 字幕付き · 1080p

スタイル変更、SVG / Sketch の切り替え、接続線のアニメーション、テキスト編集、ロゴと署名の追加、画像と D2 ソースの書き出しを実際の操作で紹介します。上の動画でそのまま再生できます。インライン再生に対応していないビューアーでは、MP4 をダウンロードしてご覧ください。

## 目次

- [特長](#特長)
- [テンプレート](#テンプレート)
- [サンプル](#サンプル)
- [インストール](#インストール)
- [使い方](#使い方)
- [多言語入力](#多言語入力)
- [生成されるページ](#生成されるページ)
- [プロジェクト構成](#プロジェクト構成)
- [制限事項](#制限事項)
- [コントリビューション](#コントリビューション)
- [ライセンス](#ライセンス)
- [謝辞](#謝辞)

## 特長

- **13 種類のシナリオテンプレート**：そのままビルドできる `.d2` ファイルで、先頭に用途、ノード数の目安、書き換えルールが記載されています。
- **入力言語を問いません**：中国語、日本語、韓国語、英語などで依頼や資料を渡せます。図中の文字は依頼の言語に従います。[多言語入力](#多言語入力)を参照してください。
- **1 回に 1 枚**：単一アートボード、単一 HTML、完全オフライン。
- **静止版とアニメーション版を内蔵**：既定では静止版で開き、`A` で切り替え、`Space` / `P` で再生 / 一時停止します。`--animated` を付けてビルドするとアニメーション版（線の流れ、アイコンの移動）で開きます。
- **操作できる見た目**：SVG / Sketch（手描き風）レンダラー、キャンバス背景 9 種類、ノード枠スタイル 9 種類、線スタイル 6 種類、ズーム 3 段階、全画面、ページ内テキスト編集、ロゴと署名、図内タイトルの表示切り替え。
- **4 言語のページ UI**：トップバーでページ UI（ボタン、ツールチップ、ヒント、ヘルプ、書き出しラベル）を English / 简体中文 / 日本語 / 한국어 に切り替えられます。図の内容は翻訳されません。
- **見たままを書き出し**：SVG、PNG @1x/@2x/@3x、WebP @2x、JPG @2x。アニメーションモードではアニメーション SVG とループ GIF も書き出せます（ブラウザ内でフレームごとに合成するためネイティブツールは不要）。
- **自動レイアウト調整**：マインドマップ、スイムレーン、レイヤー構成の行を自動で揃え、等間隔に配置し、接続線を引き直します。
- **内蔵セルフテスト**：ヘッドレスブラウザですべての書き出しとモードを検証します。`--out` や `--screenshot` を付けると結果をディスクに保存できます（`--out` は各ボードの PNG と SVG に加え、全ボードをまとめた ZIP バンドルも書き出します）。

## テンプレート

| カテゴリ | テンプレート |
|---|---|
| 技術アーキテクチャ | レイヤー構成 `layered`、サービス構成 `microservices`、デプロイ構成 `deployment`、データパイプライン `data-pipeline`、CI/CD `cicd` |
| プロセスと対話 | 業務フロー図 `flowchart`、スイムレーン図 `swimlane`、シーケンス図 `sequence`、状態遷移図 `state-machine` |
| データと構造 | ER 図 `er`、マインドマップ `mindmap`、組織図 `org-chart`、ロードマップ `timeline` |

テンプレートの選び方は [references/templates.md](references/templates.md) を参照してください。

## サンプル

下の 12 枚のカードは組み込みテンプレート（および対応するローカライズ済みサンプル入力）から書き出したもので、各テンプレートの特徴を最もよく表す 16:10 の領域を切り出しています。ヒーローはテンプレートからの生成ではなく、人の手で保っている Sketch レンダラーの厳選 CI/CD サンプルです。日本語・简体中文・한국어 のタグが付いたカードは、その言語のサンプル入力を使っています。画像をクリックすると、より大きなプレビュー PNG（1200 px に縮小）が開き、ダークモードでは対応するカードがナイト（Night）キャンバス版に切り替わります。

<p align="center">
  <a href="docs/samples/cicd.png"><img src="docs/samples/cards/cicd.png" alt="AI モデルリリース CI/CD パイプラインのブループリント（Sketch レンダラー）" width="860"></a><br>
  <sub><b>CI/CD パイプライン</b> · <code>cicd</code> · Sketch</sub>
</p>

### 技術アーキテクチャ

<table>
  <tr>
    <td align="center"><a href="docs/samples/layered.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/layered-dark.png"><img src="docs/samples/cards/layered.png" alt="レイヤー構成のサンプル" width="400"></picture></a><br><sub><b>レイヤー構成</b> · <code>layered</code></sub></td>
    <td align="center"><a href="docs/samples/microservices.png"><img src="docs/samples/cards/microservices.png" alt="サービス構成のサンプル" width="400"></a><br><sub><b>サービス構成</b> · <code>microservices</code></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/deployment.png"><img src="docs/samples/cards/deployment.png" alt="デプロイ構成のサンプル" width="400"></a><br><sub><b>デプロイ構成</b> · <code>deployment</code> · 한국어</sub></td>
    <td align="center"><a href="docs/samples/data-pipeline.png"><img src="docs/samples/cards/data-pipeline.png" alt="データパイプラインのサンプル" width="400"></a><br><sub><b>データパイプライン</b> · <code>data-pipeline</code></sub></td>
  </tr>
</table>

### プロセスと対話

<table>
  <tr>
    <td align="center"><a href="docs/samples/flowchart.png"><img src="docs/samples/cards/flowchart.png" alt="業務フロー図のサンプル" width="400"></a><br><sub><b>業務フロー図</b> · <code>flowchart</code> · 日本語</sub></td>
    <td align="center"><a href="docs/samples/swimlane.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/swimlane-dark.png"><img src="docs/samples/cards/swimlane.png" alt="スイムレーン図のサンプル" width="400"></picture></a><br><sub><b>スイムレーン図</b> · <code>swimlane</code></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/sequence.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/sequence-dark.png"><img src="docs/samples/cards/sequence.png" alt="シーケンス図のサンプル" width="400"></picture></a><br><sub><b>シーケンス図</b> · <code>sequence</code></sub></td>
    <td align="center"><a href="docs/samples/state-machine.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/state-machine-dark.png"><img src="docs/samples/cards/state-machine.png" alt="状態遷移図のサンプル" width="400"></picture></a><br><sub><b>状態遷移図</b> · <code>state-machine</code></sub></td>
  </tr>
</table>

### データと構造

<table>
  <tr>
    <td align="center"><a href="docs/samples/er.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/er-dark.png"><img src="docs/samples/cards/er.png" alt="ER 図のサンプル" width="400"></picture></a><br><sub><b>ER 図</b> · <code>er</code></sub></td>
    <td align="center"><a href="docs/samples/mindmap.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/mindmap-dark.png"><img src="docs/samples/cards/mindmap.png" alt="マインドマップのサンプル" width="400"></picture></a><br><sub><b>マインドマップ</b> · <code>mindmap</code> · 简体中文</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/org-chart.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/org-chart-dark.png"><img src="docs/samples/cards/org-chart.png" alt="組織図のサンプル" width="400"></picture></a><br><sub><b>組織図</b> · <code>org-chart</code></sub></td>
    <td align="center"><a href="docs/samples/timeline.png"><img src="docs/samples/cards/timeline.png" alt="ロードマップのサンプル" width="400"></a><br><sub><b>ロードマップ</b> · <code>timeline</code></sub></td>
  </tr>
</table>

## インストール

**必要なもの**：Node.js 18 以上（CI は Node.js 18、22、24 でテスト）。リリース zip には `@d2lang/d2` が同梱済み（`npm install` 不要）で、セルフテストにはさらに Node.js 22 以上と、ローカルの Chrome、Edge、Chromium が必要です。

### AI エージェントにインストールを任せる

Claude Code、Codex、Cursor、TRAE などの対応エージェントに次を貼り付けます：

```text
d2graph-skill をインストールしてください。手順は https://raw.githubusercontent.com/417294448/d2graph-skill/main/llms.txt を読んでください。
```

エージェントは global / project のスコープと対象エージェントを確認し、`@d2lang/d2` 同梱の自己完結コピーをインストールした後、`node scripts/install.mjs --doctor` で検証します。

### 方法 1：リリース zip をダウンロード

[最新安定版の GitHub Release](https://github.com/417294448/d2graph-skill/releases) から [`d2graph.zip`](https://github.com/417294448/d2graph-skill/releases/latest/download/d2graph.zip) をダウンロードします。アーカイブにはすぐ使える `d2graph-skill/` スキルフォルダが入っています：

- **Claude.ai**：Claude.ai の Skills 設定から `d2graph.zip` をアップロードします（最新の手順は [Use Skills in Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude) を参照してください）。
- **任意のコーディングエージェント**：下の表のスキルフォルダへアーカイブを展開します（例：`unzip d2graph.zip -d ~/.claude/skills` で `~/.claude/skills/d2graph-skill/` が作成されます）。
- **リリースアーカイブから全エージェントへ一括インストール**（リポジトリまたは展開済みコピー内で実行）：`node scripts/install.mjs --from-release` で最新の zip をダウンロードして自己完結コピーをインストールし、`--from-zip ./d2graph.zip` でローカルアーカイブを使えます。`--force` で既存のインストールを置き換えられます。

### 方法 2：クローンしてリンク

```bash
git clone https://github.com/417294448/d2graph-skill.git
cd d2graph-skill
npm install
```

`node_modules/` はコミットされておらず、`npm install` で `@d2lang/d2`（0.4.0 に固定）を取得します。

付属のインストーラーで各コーディングエージェントにスキルをインストールします。

```bash
# ユーザーレベル（全プロジェクト）で対応エージェントすべてにインストール
node scripts/install.mjs

# 一部のエージェントだけ / プロジェクトレベルでインストール
node scripts/install.mjs --agent codex,cursor --scope global
node scripts/install.mjs --agent all --scope project --project /path/to/your-project

# 状態の確認・自己診断・アンインストール
node scripts/install.mjs --status
node scripts/install.mjs --doctor
node scripts/install.mjs --uninstall --agent all
```

インストーラーは既定でリポジトリを各エージェントのスキルフォルダへシンボリックリンクし、使えない環境ではコピーにフォールバックします。`--copy`、`--force`、`--dry-run` で挙動を制御できます。下表のパスへ手動でコピーまたはリンクしても構いません。

| エージェント / ハーネス | プロジェクトレベル | ユーザーレベル |
|---|---|---|
| Claude Code | `.claude/skills/d2graph-skill/` | `~/.claude/skills/d2graph-skill/` |
| OpenAI Codex | `.agents/skills/d2graph-skill/` | `~/.agents/skills/d2graph-skill/` |
| Cursor | `.cursor/skills/d2graph-skill/` | `~/.cursor/skills/d2graph-skill/` |
| Qoder | `.qoder/skills/d2graph-skill/` | `~/.qoder/skills/` または `~/.qoder-cn/skills/` |
| TRAE | `.trae/skills/d2graph-skill/` | `~/.trae/skills/` または `~/.trae-cn/skills/` |
| DeepSeek Harness（dsh） | `.dsh/skills/d2graph-skill/` | `$DSH_HOME/skills/`（既定：`~/.dsh/skills/`） |
| OpenCode | `.opencode/skills/d2graph-skill/` | `~/.config/opencode/skills/d2graph-skill/` |
| Gemini CLI | `.gemini/skills/d2graph-skill/` | `~/.gemini/skills/d2graph-skill/` |
| GitHub Copilot | `.github/skills/d2graph-skill/` | `~/.copilot/skills/d2graph-skill/` |
| 共有 `.agents`（その他のハーネス） | `.agents/skills/d2graph-skill/` | `~/.agents/skills/d2graph-skill/` |

dsh、OpenCode、Gemini CLI、GitHub Copilot は共有の `.agents/skills/` も探索するため、`--agent codex` または `--agent shared` の 1 回のインストールでまとめて認識されます。独自ディレクトリから `SKILL.md` を読むその他のハーネスはこのフォルダを指定するか、[AGENTS.md](AGENTS.md) に従って CLI スクリプトを直接実行してください。

インストール後にエージェントのセッションを新しく開き、「このプロジェクトをアーキテクチャ図にして」「ログインフローのシーケンス図を描いて」のように自然言語で依頼します（Codex では `$d2graph-skill` で明示的に呼び出すこともできます）。ワークフローの全体は [SKILL.md](SKILL.md)、このリポジトリで作業するエージェント向けの短いガイドは [AGENTS.md](AGENTS.md) にあります。

## 使い方

### スキルとして使う

コーディングエージェントと任意の言語で会話します。アーキテクチャ図、フローチャート、シーケンス図、ER 図、マインドマップなどを求めるとスキルが起動し、入力の読み取り、テンプレートの選択、`.d2` の一時ディレクトリへの書き出し、作業フォルダの `.d2-page/<slug>/` へのページのビルド、HTML の場所の案内までを行います。

### コマンドライン

```bash
# ビルド：単一アートボードの .d2 → 単一 HTML
# （既定では静止版で開く。--animated を付けるとアニメーション版で開く。
#  --layout を省略すると .d2 に宣言された layout-engine を使用、なければ elk）
node scripts/build.mjs <input.d2> <output.html>

# セルフテスト：書き出し、再生/一時停止、静止/アニメーション、SVG / Sketch、
# 背景、枠、線スタイル、GIF 合成を検証し、画像をディスクに保存
node scripts/check.mjs <output.html> --out <images-dir> --screenshot <shot.png> --anim
```

| オプション | 説明 |
|---|---|
| `build.mjs --animated` | ページを既定でアニメーション版で開く |
| `build.mjs --lang <code>` | 図の言語を明示的に指定（自動判定を上書き。`vars.d2-config.data.lang` でも指定可能） |
| `build.mjs --layout <engine>` | レイアウトエンジンを上書き：`elk`、`dagre`、`tala` |
| `build.mjs --pad <px>` | キャンバスの余白（既定は `.d2` の `pad`、なければ 40） |
| `build.mjs --theme <id>` / `--dark-theme <id>` | ライト / ダーク図の D2 テーマ id |
| `build.mjs --interval <ms>` / `--duration <ms>` | アニメーションのタイミング（既定：2600 ms / 400 ms） |
| `check.mjs --out <dir>` | アートボードの PNG、SVG、アニメーション SVG（`--anim`）、ZIP を指定ディレクトリへ書き出す |
| `check.mjs --screenshot <file>` / `--board <n>` | ページのスクリーンショットを保存 / キャプチャするアートボードを指定 |
| `check.mjs --chrome <path>` | セルフテストで使うブラウザの実行ファイル（環境変数 `CHROME_PATH` または `BROWSER_PATH` でも指定可能。省略時は Chrome、Edge、Chromium を自動検出） |
| `check.mjs --wait <ms>` | ページ内セルフテスト結果を待つタイムアウト（既定 90000 ms） |

試してみる：

```bash
node scripts/build.mjs templates/microservices.d2 .d2-page/demo/demo.html
node scripts/build.mjs examples/i18n/hello.ja.d2 .d2-page/demo/hello-ja.html
```

ビルド結果にはアートボードのサイズ、図形と接続の数、既定の「幅に合わせる」（Fit width）ズームの推定値が表示されます。45% を下回ると図が横に広すぎて読みにくいため、[references/templates.md](references/templates.md) の "Readability tuning" を参照して調整してください。

## 多言語入力

入力側も出力側も言語を限定しません：

- **どの言語で書いても構いません。** アシスタントはあなたの言語で返答します。
- **図中の文字は依頼の言語に従います。** タイトル、ノードラベル、接続ラベル、凡例は、別の指定がない限り依頼に使った言語で書かれます。コードの識別子、製品名、略語はソースの表記のままです。
- **随所で Unicode に対応。** `.d2` は UTF-8 で、中国語、日本語、韓国語、キリル文字、ギリシャ文字などはページを開くマシンのシステムフォントで描画されます。ビルド時に図の言語（`zh-CN` / `zh-TW`、`ja`、`ko`、`ru`、`ar`、`he`、`el`、`hi`、`th`。その他のラテン文字は `en`、ロシア語以外のキリル文字は `ru`）を判定し、図のフレームと書き出し SVG に適用するため、漢字は適切な地域の字形になります。判定が曖昧なテキスト（フランス語や仮名のない日本語など）は、`vars.d2-config.data.lang` または `--lang` で明示的に指定できます。
- **ASCII の出力パス。** 作業フォルダとファイル名には英語の kebab-case スラッグを使うため、どのファイルシステムでも安全です。
- **右から左へ書く文字**（アラビア語、ヘブライ語）は D2 のレイアウトで並べ替えられません。ラベルは短くしてください。詳細は [references/d2-syntax.md](references/d2-syntax.md) を参照してください。

各言語のサンプルソースは [`examples/i18n/`](examples/i18n/) にあります。

## 生成されるページ

- 書き出し範囲を示すトリムマーク付きのグリッドキャンバス。左上にキャンバスサイズ（Canvas）とズーム率（Zoom）を表示。
- `静的` / `アニメーション`（Static / Animated）の切り替え（`A`）とキャンバス背景（`B`）：`ミスト`（Mist）、`ホワイト`（White）、`サンド`（Sand）、`ミント`（Mint）、`ナイト`（Night）、`ドット`（Dots）、`ブループリント`（Blueprint）、`グラデーション`（Gradient）、`透明`（Transparent）。`ナイト` はシステムのダークモードに従い、`透明` は PNG と WebP で塗りつぶさず、JPG は常に不透明です。
- ノード枠スタイル（`O`）：`カード`（Card）、`ホワイトカード`（White card）、`ネオン`（Neon）、`フラット`（Flat）、`アウトライン`（Outline）、`スタック`（Stacked）、`ワイヤーフレーム`（Wireframe）、`ブループリント`（Blueprint）、`ドラフト`（Draft）。
- レンダラー（`R`、Renderer）：`SVG` または `Sketch`。ビルド時に両方を事前レンダリングするため切り替えは即座に行われ、書き出しも現在の選択に従います（Sketch ファイル名には `-sketch` が付きます）。
- 線スタイル（`L`、Lines）：`オリジナル`（Original）、`実線`（Solid）、`破線`（Dashed）、`点線`（Dotted）、`メインパス`（Main path）、`丸端`（Round）。書き出しも従います。
- ブランディング（下部ドックの `ブランディング`、Branding）：ロゴ（150×40 に収まるよう縮小）と署名（20px、15 種類のフォントスタイル、中国語・日本語・韓国語・英語に対応し、Windows と macOS のシステムフォントを使用）をアップロード／入力し、ロゴと署名をそれぞれ四隅のいずれかに配置します。書き出しにも含まれ、設定はブラウザの localStorage に保存されます。
- 図内タイトルの切り替え（下部ドックの `タイトル`、Title、または `T`。URL に `?title=0` を付けると非表示で開く）：テンプレート上部のタイトルブロックと凡例を隠し、上部の余白を詰めます。ページとすべての書き出しで一致します。図内タイトルのないテンプレート（ER 図、マインドマップ、状態遷移図）ではボタンが表示されません。
- テキスト編集（`E`、Edit text、またはラベルのダブルクリック）：ノードと接続のテキストをその場で編集できます。変更はメモリ上のみで再読み込みすると失われますが、ソースパネルの `コピー`（Copy）や `.d2 をダウンロード`（Download .d2）には反映されます。
- 書き出しグループ：`ベクター`（Vector、SVG）、`ラスター`（Raster、PNG @1x/@2x/@3x、WebP @2x、JPG @2x）、`アニメーション`（Animated、アニメーション SVG、GIF。アニメーションモードのみ表示、大きなボードは長辺 2400px、約 8fps）。
- 下部のドック：`再生`（Play、アニメーションモードのみ）｜`静的` / `アニメーション`（Static / Animated）｜`背景`（Background）、`枠線`（Border）、`線`（Lines）、`レンダラー`（Renderer）、`テキスト編集`（Edit text）、`タイトル`（Title）、`ブランディング`（Branding）（狭い画面では 1 つの `外観`（Appearance）ボタンにまとまります）｜`表示`（View）ボタン。開くと `幅に合わせる`（Fit width）、`ウィンドウに合わせる`（Fit window）、`実寸`（Actual size）、`フルスクリーン`（Fullscreen）を選べるポップオーバーになります。`?` でショートカット一覧を表示します（`A` 静的/アニメーション、`B` 背景、`O` 枠線、`L` 線、`R` レンダラー、`E` テキスト編集、`T` 図内タイトル、`Z` ズーム、`F` フルスクリーン、`P` / `Space` 再生/一時停止）。スマートフォンではパネルがボトムシート（bottom sheet）になります。
- 下部に `D2 ソース`（D2 source）パネルがあり、`コピー`（Copy）と `.d2 をダウンロード`（Download .d2）を備えています。フッターには生成日時（ページの言語に合わせてローカライズされ、タイムゾーン付き）、D2 バージョン、レイアウトエンジン、GitHub プロジェクトへのアイコンリンクを表示します。
- ライト / ダークテーマはシステムに従い、UI の文字色は既定の明るい紙面とキャンバス上の WCAG AA コントラストを基準に選んでいます。

## プロジェクト構成

```text
SKILL.md                    スキルのエントリポイントとワークフロー（Agent Skills 標準）
AGENTS.md                   コーディングエージェント向けのリポジトリガイド
llms.txt                    AI エージェントが読むワンコマンドインストール手順
agents/openai.yaml          Codex の任意 UI メタデータ
scripts/build.mjs           .d2 -> 単一 HTML
scripts/check.mjs           ヘッドレスブラウザによるセルフテストと画像書き出し
scripts/samples.mjs         README サンプルのプレビューとカードを再生成
scripts/install.mjs         対応エージェントへのインストール、リリース zip からのインストール、--doctor による検証
scripts/package.mjs         d2graph.zip リリースアセットを生成（@d2lang/d2 を同梱）
scripts/zip.mjs             package.mjs と install.mjs が使う依存なしの ZIP リーダー/ライター
assets/page.template.html   ページテンプレート
assets/logo*.svg  favicon.ico 公式ロゴ（ライト / ダーク）とページアイコン
templates/                  13 種類のシナリオテンプレート
references/                 テンプレート選択、情報抽出、D2 構文、アニメーションとビルドパイプライン
examples/single-arch.d2     単一アートボードの例
examples/i18n/              多言語サンプルソース（en / zh-CN / ja / ko）
examples/samples/           README カード用のローカライズ済みサンプルソース（ja / zh-CN / ko）
docs/samples/               README サンプルのプレビューとカード（対応する Night 版を含む）
.github/                    issue / PR テンプレート、CI ワークフロー、リリースアセットのワークフロー
README.{zh-CN,ja,ko}.md     README の翻訳（英語版が基準）
CHANGELOG.md  CONTRIBUTING.md  CODE_OF_CONDUCT.md  SECURITY.md  LICENSE
```

## 制限事項

- WASM レンダラーのみを使用します。ページから書き出せる形式は SVG、アニメーション SVG、PNG、WebP、JPG で、GIF はページ内で合成します（256 色、長辺 2400px、約 8fps）。GIF のサイズと鮮明さは形式の制約を受けます。アートボードの ZIP バンドルはコマンドラインのセルフテスト（`check.mjs --out`）でのみ書き出されます。MP4、PDF、PPTX にはネイティブ D2 CLI が必要です。
- D2 のアニメーションはまだアルファ機能のため、`@d2lang/d2` のバージョンは `package.json` で厳密なバージョン（`0.4.0`）に固定しています。
- 日本語など非ラテン文字はシステムフォントを使用するため、PNG や GIF の書き出しはマシンによってわずかに異なる場合があります。
- 言語判定はヒューリスティックです：ラテン文字の言語は既定で `en`、ロシア語以外のキリル文字は `ru`、仮名のない日本語は中国語と判定されます。必要に応じて `vars.d2-config.data.lang` か `--lang` で指定してください。
- 署名フォントのプリセットは中国語・英語・日本語・韓国語に対応し、その他の文字はシステムフォントにフォールバックします。
- 生成ページの UI は既定で英語で、トップバーで簡体字中国語・日本語・韓国語に切り替えられます（ブラウザごとに保存）。切り替えはページ UI のみで、図の内容は変わりません。

## コントリビューション

テンプレート、言語対応、バグ報告、ドキュメント、翻訳のコントリビューションを歓迎します。まず [CONTRIBUTING.md](CONTRIBUTING.md) と[行動規範](CODE_OF_CONDUCT.md)をお読みください。セキュリティ問題は [SECURITY.md](SECURITY.md) の手順で報告し、リリースノートは [CHANGELOG.md](CHANGELOG.md) を参照してください。

## ライセンス

[MIT](LICENSE)。`@d2lang/d2` と D2 はそれぞれ独自のライセンス（MPL-2.0）で配布されています。インストール後に `node_modules/@d2lang/d2/LICENSE.txt` を参照してください。

## 謝辞

Terrastruct の [D2](https://d2lang.com) を基に構築されています。
