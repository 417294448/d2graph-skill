<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" alt="d2graph-skill 로고" width="290">
</picture>

**코드 저장소, 문서, 말로 설명한 시스템을 한 장의 다이어그램으로 그려 오프라인에서 열리는 단일 HTML로 출력합니다.**

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | 한국어

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](#설치)
[![Renderer: D2 (WASM)](https://img.shields.io/badge/renderer-D2%20WASM-6C5CE7.svg)](https://d2lang.com)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

</div>

`d2graph-skill`은 [Agent Skills](https://agentskills.io) 표준을 따르는 이식 가능한 스킬로, [Claude Code](https://claude.com/claude-code), [OpenAI Codex](https://developers.openai.com/codex/), [Cursor](https://cursor.com), [Qoder](https://qoder.com), [TRAE](https://www.trae.ai), [DeepSeek Harness(dsh)](https://dshai.org), OpenCode, Gemini CLI, GitHub Copilot 등 코딩 에이전트와 하네스, 그리고 `SKILL.md`를 읽는 모든 코딩 에이전트에서 사용할 수 있습니다. 시스템을 어떤 언어로든 설명하거나 저장소나 문서를 지정하면, 13가지 내장 시나리오 템플릿 중 하나를 골라 **한 장**의 다이어그램을 그립니다. 결과물은 자체 완결형 오프라인 HTML 페이지이며 SVG, PNG, WebP, JPG, 애니메이션 SVG, GIF로 내보낼 수 있습니다(명령줄 셀프 테스트는 모든 보드를 ZIP 번들로도 저장할 수 있습니다).

렌더링에는 [`@d2lang/d2`](https://www.npmjs.com/package/@d2lang/d2)(WASM)를 사용하므로 네이티브 D2 CLI나 관리자 권한이 필요 없습니다. `.d2` 소스는 임시 중간 파일로 시스템 임시 디렉터리에 보관되고, 생성된 페이지는 작업 폴더의 `.d2-page/<slug>/`에 기록됩니다. 페이지에는 `.d2` 소스를 보여 주는 읽기 전용 패널이 포함되어 있어 복사하거나 내려받을 수 있으며, 페이지 내 텍스트 편집 내용도 복사/다운로드에 반영됩니다.

## 제품 소개 영상

https://github.com/user-attachments/assets/d0d8f029-2b6d-4460-913c-ab5466b22572

**[제품 소개 영상 보기](docs/media/d2graph-skill-arcade-en.mp4)** · 1분 12초 · 영어 내레이션 · 자막 · 1080p

스타일 변경, SVG / Sketch 전환, 연결선 애니메이션, 텍스트 편집, 로고와 서명 추가, 이미지와 D2 소스 내보내기를 실제 조작으로 소개합니다. 위 영상에서 바로 재생할 수 있습니다. 인라인 재생을 지원하지 않는 뷰어에서는 MP4를 다운로드해서 시청하세요.

## 목차

- [주요 기능](#주요-기능)
- [템플릿](#템플릿)
- [샘플](#샘플)
- [설치](#설치)
- [사용법](#사용법)
- [다국어 입력](#다국어-입력)
- [생성되는 페이지](#생성되는-페이지)
- [프로젝트 구조](#프로젝트-구조)
- [제한 사항](#제한-사항)
- [기여하기](#기여하기)
- [라이선스](#라이선스)
- [감사의 말](#감사의-말)

## 주요 기능

- **13가지 시나리오 템플릿**: 바로 빌드할 수 있는 `.d2` 파일이며, 머리말에 용도, 노드 수 예산, 수정 규칙이 정리되어 있습니다.
- **입력 언어 제한 없음**: 중국어, 일본어, 한국어, 영어 등 어떤 언어로든 요청하거나 자료를 제공할 수 있으며, 다이어그램 안의 글자는 요청 언어를 따릅니다. [다국어 입력](#다국어-입력)을 참고하세요.
- **한 번에 한 장**: 단일 아트보드, 단일 HTML 파일, 완전 오프라인.
- **정적·애니메이션 버전 내장**: 기본적으로 정적 버전으로 열리며 `A`로 전환, `Space` / `P`로 재생/일시정지합니다. `--animated`로 빌드하면 애니메이션 버전(선 흐름, 아이콘 이동)으로 엽니다.
- **조작 가능한 외관**: SVG / Sketch(손그림) 렌더러, 캔버스 배경 9종, 노드 테두리 스타일 9종, 선 스타일 6종, 확대/축소 3단계, 전체 화면, 페이지 내 텍스트 편집, 로고와 서명, 다이어그램 내 제목 표시 전환.
- **4개 언어 페이지 UI**: 상단 바에서 페이지 UI(버튼, 툴팁, 힌트, 도움말, 내보내기 라벨)를 English, 简体中文, 日本語, 한국어로 전환할 수 있습니다. 다이어그램 내용은 번역되지 않습니다.
- **보이는 그대로 내보내기**: SVG, PNG @1x/@2x/@3x, WebP @2x, JPG @2x. 애니메이션 모드에서는 애니메이션 SVG와 반복 GIF도 내보낼 수 있습니다(브라우저에서 프레임 단위로 합성하므로 네이티브 도구가 필요 없습니다).
- **자동 레이아웃 정리**: 마인드맵, 스윔레인, 계층 구조 행을 자동으로 정렬하고 간격을 고르게 하며 연결선을 다시 계산합니다.
- **내장 셀프 테스트**: 헤드리스 브라우저로 모든 내보내기와 모드를 검증하며, `--out` 또는 `--screenshot`을 추가하면 결과를 디스크에 저장합니다(`--out`은 각 보드의 PNG와 SVG에 더해 모든 보드를 담은 ZIP 번들도 기록합니다).

## 템플릿

| 분류 | 템플릿 |
|---|---|
| 기술 아키텍처 | 계층 구조 `layered`, 서비스 구성 `microservices`, 배포 구조 `deployment`, 데이터 파이프라인 `data-pipeline`, CI/CD `cicd` |
| 프로세스와 상호작용 | 업무 흐름도 `flowchart`, 스윔레인 `swimlane`, 시퀀스 다이어그램 `sequence`, 상태 머신 `state-machine` |
| 데이터와 구조 | ER 다이어그램 `er`, 마인드맵 `mindmap`, 조직도 `org-chart`, 로드맵 `timeline` |

템플릿 선택 방법은 [references/templates.md](references/templates.md)를 참고하세요.

## 샘플

아래 12개 카드는 내장 템플릿(및 해당 현지화 샘플 입력)에서 내보낸 것으로, 각 템플릿의 특징을 가장 잘 드러내는 16:10 영역을 잘라 담았습니다. 히어로는 템플릿에서 생성한 것이 아니라 사람이 직접 관리하는 Sketch 렌더러의 엄선된 CI/CD 샘플입니다. 日本語·简体中文·한국어 태그가 붙은 카드는 해당 언어의 샘플 입력을 사용합니다. 이미지를 클릭하면 더 큰 미리보기 PNG(1200 px로 축소)가 열리고, 다크 모드에서는 지원되는 카드가 나이트(Night) 캔버스 버전으로 바뀝니다.

<p align="center">
  <a href="docs/samples/cicd.png"><img src="docs/samples/cards/cicd.png" alt="AI 모델 릴리스 CI/CD 파이프라인 블루프린트(Sketch 렌더러)" width="860"></a><br>
  <sub><b>CI/CD 파이프라인</b> · <code>cicd</code> · Sketch</sub>
</p>

### 기술 아키텍처

<table>
  <tr>
    <td align="center"><a href="docs/samples/layered.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/layered-dark.png"><img src="docs/samples/cards/layered.png" alt="계층 구조 샘플" width="400"></picture></a><br><sub><b>계층 구조</b> · <code>layered</code></sub></td>
    <td align="center"><a href="docs/samples/microservices.png"><img src="docs/samples/cards/microservices.png" alt="마이크로서비스 아키텍처 샘플" width="400"></a><br><sub><b>마이크로서비스 아키텍처</b> · <code>microservices</code></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/deployment.png"><img src="docs/samples/cards/deployment.png" alt="배포 아키텍처 샘플" width="400"></a><br><sub><b>배포 아키텍처</b> · <code>deployment</code> · 한국어</sub></td>
    <td align="center"><a href="docs/samples/data-pipeline.png"><img src="docs/samples/cards/data-pipeline.png" alt="데이터 파이프라인 샘플" width="400"></a><br><sub><b>데이터 파이프라인</b> · <code>data-pipeline</code></sub></td>
  </tr>
</table>

### 프로세스와 상호작용

<table>
  <tr>
    <td align="center"><a href="docs/samples/flowchart.png"><img src="docs/samples/cards/flowchart.png" alt="업무 흐름도 샘플" width="400"></a><br><sub><b>업무 흐름도</b> · <code>flowchart</code> · 日本語</sub></td>
    <td align="center"><a href="docs/samples/swimlane.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/swimlane-dark.png"><img src="docs/samples/cards/swimlane.png" alt="스윔레인 샘플" width="400"></picture></a><br><sub><b>스윔레인</b> · <code>swimlane</code></sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/sequence.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/sequence-dark.png"><img src="docs/samples/cards/sequence.png" alt="시퀀스 다이어그램 샘플" width="400"></picture></a><br><sub><b>시퀀스 다이어그램</b> · <code>sequence</code></sub></td>
    <td align="center"><a href="docs/samples/state-machine.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/state-machine-dark.png"><img src="docs/samples/cards/state-machine.png" alt="상태 머신 샘플" width="400"></picture></a><br><sub><b>상태 머신</b> · <code>state-machine</code></sub></td>
  </tr>
</table>

### 데이터와 구조

<table>
  <tr>
    <td align="center"><a href="docs/samples/er.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/er-dark.png"><img src="docs/samples/cards/er.png" alt="ER 다이어그램 샘플" width="400"></picture></a><br><sub><b>ER 다이어그램</b> · <code>er</code></sub></td>
    <td align="center"><a href="docs/samples/mindmap.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/mindmap-dark.png"><img src="docs/samples/cards/mindmap.png" alt="마인드맵 샘플" width="400"></picture></a><br><sub><b>마인드맵</b> · <code>mindmap</code> · 简体中文</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="docs/samples/org-chart.png"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/samples/cards/org-chart-dark.png"><img src="docs/samples/cards/org-chart.png" alt="조직도 샘플" width="400"></picture></a><br><sub><b>조직도</b> · <code>org-chart</code></sub></td>
    <td align="center"><a href="docs/samples/timeline.png"><img src="docs/samples/cards/timeline.png" alt="로드맵 샘플" width="400"></a><br><sub><b>로드맵</b> · <code>timeline</code></sub></td>
  </tr>
</table>

## 설치

**요구 사항**: Node.js 18 이상(CI는 Node.js 18, 22, 24에서 테스트). 릴리스 zip에는 `@d2lang/d2`가 번들되어 있고(`npm install` 불필요), 셀프 테스트에는 Node.js 22 이상과 로컬 Chrome, Edge 또는 Chromium이 추가로 필요합니다.

### AI 에이전트에게 설치 맡기기

Claude Code, Codex, Cursor, TRAE 등 지원 에이전트에 다음을 붙여넣습니다:

```text
d2graph-skill을 설치해 주세요. https://raw.githubusercontent.com/417294448/d2graph-skill/main/llms.txt 를 읽고 진행해 주세요.
```

에이전트는 global / project 범위와 대상 에이전트를 먼저 확인한 뒤, `@d2lang/d2`가 번들된 자체 완결형 사본을 설치하고 `node scripts/install.mjs --doctor`로 검증합니다.

### 방법 1: 릴리스 zip 다운로드

[최신 안정 버전 GitHub Release](https://github.com/417294448/d2graph-skill/releases)에서 [`d2graph.zip`](https://github.com/417294448/d2graph-skill/releases/latest/download/d2graph.zip)을 다운로드합니다. 아카이브에는 바로 쓸 수 있는 `d2graph-skill/` 스킬 폴더가 들어 있습니다:

- **Claude.ai**: Claude.ai의 Skills 설정에서 `d2graph.zip`을 업로드합니다(최신 단계는 [Use Skills in Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude) 참고).
- **모든 코딩 에이전트**: 아래 표의 스킬 디렉터리에 아카이브를 압축 해제합니다(예: `unzip d2graph.zip -d ~/.claude/skills` → `~/.claude/skills/d2graph-skill/`).
- **릴리스 아카이브로 모든 에이전트에 한 번에 설치**(저장소 또는 압축 해제된 사본에서 실행): `node scripts/install.mjs --from-release`는 최신 아카이브를 내려받아 자체 완결형 사본을 설치하고, `--from-zip ./d2graph.zip`은 로컬 아카이브를 사용합니다. `--force`로 기존 설치를 교체합니다.

### 방법 2: 클론 후 링크

```bash
git clone https://github.com/417294448/d2graph-skill.git
cd d2graph-skill
npm install
```

`node_modules/`는 저장소에 커밋되지 않으며, `npm install`이 `@d2lang/d2`(0.4.0으로 고정)를 내려받습니다.

내장 설치 스크립트로 각 코딩 에이전트에 스킬을 설치하세요.

```bash
# 사용자 수준(모든 프로젝트)으로 지원되는 모든 에이전트에 설치
node scripts/install.mjs

# 일부 에이전트만 / 프로젝트 수준으로 설치
node scripts/install.mjs --agent codex,cursor --scope global
node scripts/install.mjs --agent all --scope project --project /path/to/your-project

# 상태 확인, 자가 진단 및 제거
node scripts/install.mjs --status
node scripts/install.mjs --doctor
node scripts/install.mjs --uninstall --agent all
```

설치 스크립트는 기본적으로 저장소를 각 에이전트의 스킬 폴더에 심볼릭 링크하며, 심볼릭 링크를 쓸 수 없으면 복사로 대체합니다. `--copy`, `--force`, `--dry-run`으로 동작을 제어할 수 있습니다. 아래 경로에 직접 복사하거나 링크해도 됩니다.

| 에이전트 / 하네스 | 프로젝트 수준 | 사용자 수준 |
|---|---|---|
| Claude Code | `.claude/skills/d2graph-skill/` | `~/.claude/skills/d2graph-skill/` |
| OpenAI Codex | `.agents/skills/d2graph-skill/` | `~/.agents/skills/d2graph-skill/` |
| Cursor | `.cursor/skills/d2graph-skill/` | `~/.cursor/skills/d2graph-skill/` |
| Qoder | `.qoder/skills/d2graph-skill/` | `~/.qoder/skills/` 또는 `~/.qoder-cn/skills/` |
| TRAE | `.trae/skills/d2graph-skill/` | `~/.trae/skills/` 또는 `~/.trae-cn/skills/` |
| DeepSeek Harness(dsh) | `.dsh/skills/d2graph-skill/` | `$DSH_HOME/skills/`(기본값 `~/.dsh/skills/`) |
| OpenCode | `.opencode/skills/d2graph-skill/` | `~/.config/opencode/skills/d2graph-skill/` |
| Gemini CLI | `.gemini/skills/d2graph-skill/` | `~/.gemini/skills/d2graph-skill/` |
| GitHub Copilot | `.github/skills/d2graph-skill/` | `~/.copilot/skills/d2graph-skill/` |
| 공유 `.agents`(기타 하네스) | `.agents/skills/d2graph-skill/` | `~/.agents/skills/d2graph-skill/` |

dsh, OpenCode, Gemini CLI, GitHub Copilot은 공유 `.agents/skills/` 디렉터리도 탐색하므로 `--agent codex` 또는 `--agent shared` 한 번의 설치로 함께 인식됩니다. 사용자 지정 디렉터리에서 `SKILL.md`를 읽는 다른 하네스는 이 폴더를 지정하거나 [AGENTS.md](AGENTS.md)를 따라 CLI 스크립트를 직접 실행하면 됩니다.

설치 후 에이전트 세션을 새로 열고 "이 프로젝트를 아키텍처 다이어그램으로 그려 줘", "로그인 흐름의 시퀀스 다이어그램을 그려 줘"처럼 자연어로 요청하세요(Codex에서는 `$d2graph-skill`로 명시적으로 호출할 수도 있습니다). 전체 워크플로는 [SKILL.md](SKILL.md), 이 저장소에서 작업하는 에이전트용 짧은 가이드는 [AGENTS.md](AGENTS.md)에 있습니다.

## 사용법

### 스킬로 사용

어떤 언어로든 코딩 에이전트와 대화하세요. 아키텍처 다이어그램, 흐름도, 시퀀스 다이어그램, ER 다이어그램, 마인드맵 등을 요청하면 스킬이 실행되어 입력을 읽고, 템플릿을 고르고, `.d2`를 임시 디렉터리에 쓰고, 작업 폴더의 `.d2-page/<slug>/`에 페이지를 빌드한 뒤 HTML 위치를 알려 줍니다.

### 명령줄

```bash
# 빌드: 단일 아트보드 .d2 -> 단일 HTML
# (기본적으로 정적 버전으로 열림. --animated를 붙이면 애니메이션 버전으로 열림.
#  --layout을 생략하면 .d2에 선언된 layout-engine을 사용하고, 없으면 elk)
node scripts/build.mjs <input.d2> <output.html>

# 셀프 테스트: 내보내기, 재생/일시정지, 정적/애니메이션, SVG / Sketch,
# 배경, 테두리, 선 스타일, GIF 합성을 검증하고 이미지를 디스크에 저장
node scripts/check.mjs <output.html> --out <images-dir> --screenshot <shot.png> --anim
```

| 옵션 | 설명 |
|---|---|
| `build.mjs --animated` | 페이지를 기본적으로 애니메이션 버전으로 열기 |
| `build.mjs --lang <code>` | 다이어그램 언어를 명시적으로 지정(자동 판별을 덮어씀. `vars.d2-config.data.lang`으로도 가능) |
| `build.mjs --layout <engine>` | 레이아웃 엔진 덮어쓰기: `elk`, `dagre`, `tala` |
| `build.mjs --pad <px>` | 캔버스 여백(기본값은 `.d2`의 `pad`, 없으면 40) |
| `build.mjs --theme <id>` / `--dark-theme <id>` | 라이트 / 다크 다이어그램의 D2 테마 id |
| `build.mjs --interval <ms>` / `--duration <ms>` | 애니메이션 타이밍(기본값: 2600 ms / 400 ms) |
| `check.mjs --out <dir>` | 아트보드 PNG, SVG, 애니메이션 SVG(`--anim`), ZIP을 지정 디렉터리에 내보내기 |
| `check.mjs --screenshot <file>` / `--board <n>` | 페이지 스크린샷 저장 / 캡처할 아트보드 지정 |
| `check.mjs --chrome <path>` | 셀프 테스트에 사용할 브라우저 실행 파일(환경 변수 `CHROME_PATH` 또는 `BROWSER_PATH`로도 지정 가능. 없으면 Chrome, Edge, Chromium을 자동 탐색) |
| `check.mjs --wait <ms>` | 페이지 내 셀프 테스트 결과를 기다리는 제한 시간(기본값 90000 ms) |

시험해 보기:

```bash
node scripts/build.mjs templates/microservices.d2 .d2-page/demo/demo.html
node scripts/build.mjs examples/i18n/hello.ko.d2 .d2-page/demo/hello-ko.html
```

빌드 결과에는 아트보드 크기, 도형과 연결 수, 기본 "너비 맞춤"(Fit width) 확대율 추정치가 표시됩니다. 45% 미만이면 다이어그램이 너무 넓어 읽기 어렵다는 뜻이므로 [references/templates.md](references/templates.md)의 "Readability tuning"을 참고해 조정하세요.

## 다국어 입력

입력과 출력 모두 언어를 제한하지 않습니다:

- **어떤 언어로 써도 됩니다.** 어시스턴트는 사용자의 언어로 답합니다.
- **다이어그램 글자는 요청 언어를 따릅니다.** 제목, 노드 라벨, 연결 라벨, 범례는 다른 언어를 요청하지 않는 한 사용자가 쓴 언어로 작성됩니다. 코드 식별자, 제품 이름, 약어는 원본 그대로 유지합니다.
- **전 구간 Unicode 지원.** `.d2` 파일은 UTF-8이며, 중국어, 일본어, 한국어, 키릴 문자, 그리스 문자 등은 페이지를 여는 컴퓨터의 시스템 글꼴로 그려집니다. 빌드 시 다이어그램 언어(`zh-CN` / `zh-TW`, `ja`, `ko`, `ru`, `ar`, `he`, `el`, `hi`, `th`; 기타 라틴 문자는 `en`, 러시아어가 아닌 키릴 문자는 `ru`)를 판별해 다이어그램 프레임과 내보낸 SVG에 적용하므로 한자가 올바른 지역 자형으로 표시됩니다. 판별이 모호한 텍스트(예: 프랑스어, 가나가 없는 일본어)는 `vars.d2-config.data.lang` 또는 `--lang`으로 명시적으로 지정하세요.
- **ASCII 출력 경로.** 작업 폴더와 파일 이름은 영어 kebab-case 슬러그를 사용하므로 어떤 파일 시스템에서도 안전합니다.
- **오른쪽에서 왼쪽으로 쓰는 문자**(아랍어, 히브리어)는 D2 레이아웃에서 재정렬되지 않으므로 라벨을 짧게 유지하세요. 자세한 내용은 [references/d2-syntax.md](references/d2-syntax.md)를 참고하세요.

여러 언어의 샘플 소스는 [`examples/i18n/`](examples/i18n/)에 있습니다.

## 생성되는 페이지

- 내보내기 범위를 표시하는 재단선이 있는 격자 캔버스. 왼쪽 위에 캔버스 크기(Canvas)와 확대율(Zoom)을 표시합니다.
- `정적` / `애니메이션`(Static / Animated) 전환(`A`)과 캔버스 배경(`B`): `미스트`(Mist), `화이트`(White), `샌드`(Sand), `민트`(Mint), `나이트`(Night), `도트`(Dots), `청사진`(Blueprint), `그라데이션`(Gradient), `투명`(Transparent). `나이트`는 시스템 다크 모드를 따르며, `투명`은 PNG와 WebP에서 배경을 채우지 않고 JPG는 항상 불투명입니다.
- 노드 테두리 스타일(`O`): `카드`(Card), `화이트 카드`(White card), `네온`(Neon), `플랫`(Flat), `외곽선`(Outline), `스택`(Stacked), `와이어프레임`(Wireframe), `청사진`(Blueprint), `드래프트`(Draft).
- 렌더러(`R`, Renderer): `SVG` 또는 `Sketch`. 빌드 시 둘 다 미리 렌더링하므로 전환이 즉시 이루어지고, 내보내기도 현재 선택을 따릅니다(Sketch 파일 이름에는 `-sketch` 접미사가 붙습니다).
- 선 스타일(`L`, Lines): `원본`(Original), `실선`(Solid), `파선`(Dashed), `점선`(Dotted), `주요 경로`(Main path), `둥근 끝`(Round). 내보내기도 따릅니다.
- 브랜딩(하단 도크 `브랜딩`, Branding): 로고(150×40 안에 맞춤)를 업로드하고 서명(20px, 중국어·일본어·한국어·영어를 지원하는 글꼴 스타일 15종, Windows 및 macOS 시스템 글꼴 사용)을 입력하며, 로고와 서명을 각각 네 모서리 중 한 곳에 배치합니다. 내보내기에 포함되며 설정은 브라우저 localStorage에 저장됩니다.
- 다이어그램 내 제목 전환(하단 도크 `제목`, Title, 또는 `T`; URL에 `?title=0`을 붙이면 숨긴 상태로 열림): 템플릿 상단의 제목 블록과 범례를 숨기고 위쪽 여백을 줄이며 페이지와 모든 내보내기에 일관되게 적용됩니다. 다이어그램 내 제목이 없는 템플릿(ER 다이어그램, 마인드맵, 상태 머신)에서는 버튼이 표시되지 않습니다.
- 텍스트 편집(`E`, Edit text, 또는 라벨 더블클릭): 노드와 연결선 텍스트를 그 자리에서 수정합니다. 변경 사항은 메모리에만 저장되어 새로 고치면 사라지며, 소스 패널의 `복사`(Copy) 또는 `.d2 다운로드`(Download .d2)에는 반영됩니다.
- 내보내기 그룹: `벡터`(Vector, SVG), `래스터`(Raster, PNG @1x/@2x/@3x, WebP @2x, JPG @2x), `애니메이션`(Animated, 애니메이션 SVG, GIF; 애니메이션 모드에서만 표시, 큰 보드는 긴 변 2400px, 약 8fps).
- 하단 도크: `재생`(Play, 애니메이션 모드에서만 표시) | `정적` / `애니메이션`(Static / Animated) | `배경`(Background), `테두리`(Border), `선`(Lines), `렌더러`(Renderer), `텍스트 편집`(Edit text), `제목`(Title), `브랜딩`(Branding)(좁은 화면에서는 하나의 `모양`(Appearance) 버튼으로 접힘) | `보기`(View) 버튼을 누르면 `너비 맞춤`(Fit width), `창 맞춤`(Fit window), `실제 크기`(Actual size), `전체 화면`(Fullscreen) 팝오버가 열립니다. `?`를 누르면 단축키 목록이 열립니다(`A` 정적/애니메이션, `B` 배경, `O` 테두리, `L` 선, `R` 렌더러, `E` 텍스트 편집, `T` 다이어그램 제목, `Z` 확대/축소, `F` 전체 화면, `P` / `Space` 재생/일시정지). 휴대폰에서는 패널이 바텀 시트(bottom sheet)로 바뀝니다.
- 하단에 `복사`(Copy)와 `.d2 다운로드`(Download .d2)를 제공하는 `D2 소스`(D2 source) 패널이 있습니다. 푸터에는 생성 시각(페이지 언어에 맞게 현지화되고 시간대 포함), D2 버전, 레이아웃 엔진, GitHub 프로젝트로 연결되는 아이콘 링크가 표시됩니다.
- 밝은 테마와 어두운 테마는 시스템을 따르며, UI 글자 색은 기본 밝은 종이와 캔버스에서 WCAG AA 대비를 기준으로 선택했습니다.

## 프로젝트 구조

```text
SKILL.md                    스킬 진입점과 워크플로(Agent Skills 표준)
AGENTS.md                   코딩 에이전트용 저장소 가이드
llms.txt                    AI 에이전트가 읽는 한 줄 설치 안내
agents/openai.yaml          Codex 선택적 UI 메타데이터
scripts/build.mjs           .d2 -> 단일 HTML
scripts/check.mjs           헤드리스 브라우저 셀프 테스트와 이미지 내보내기
scripts/samples.mjs         README 샘플 미리보기와 카드 다시 생성
scripts/install.mjs         지원되는 모든 에이전트에 설치/링크, 릴리스 zip에서 설치, --doctor 검증
scripts/package.mjs         d2graph.zip 릴리스 자산 생성(@d2lang/d2 번들)
scripts/zip.mjs             package.mjs와 install.mjs가 사용하는 의존성 없는 ZIP 리더/라이터
assets/page.template.html   페이지 템플릿
assets/logo*.svg  favicon.ico 공식 로고(라이트 / 다크) 및 페이지 파비콘
templates/                  13가지 시나리오 템플릿
references/                 템플릿 선택, 정보 추출, D2 문법, 애니메이션과 빌드 파이프라인
examples/single-arch.d2     단일 아트보드 예제
examples/i18n/              다국어 샘플 소스(en / zh-CN / ja / ko)
examples/samples/           README 카드에 쓰는 현지화된 샘플 소스(ja / zh-CN / ko)
docs/samples/               README 샘플 미리보기와 카드(지원되는 Night 버전 포함)
.github/                    이슈 / PR 템플릿, CI 워크플로, 릴리스 자산 워크플로
README.{zh-CN,ja,ko}.md     README 번역(영어판이 기준)
CHANGELOG.md  CONTRIBUTING.md  CODE_OF_CONDUCT.md  SECURITY.md  LICENSE
```

## 제한 사항

- WASM 렌더러만 사용합니다. 페이지에서 내보낼 수 있는 형식은 SVG, 애니메이션 SVG, PNG, WebP, JPG이며, GIF는 페이지 안에서 합성합니다(256색, 긴 변 2400px, 약 8fps). GIF의 크기와 선명도는 형식 제약을 받습니다. 아트보드 ZIP 번들은 명령줄 셀프 테스트(`check.mjs --out`)에서만 생성됩니다. MP4, PDF, PPTX에는 네이티브 D2 CLI가 필요합니다.
- D2 애니메이션은 아직 알파 기능이므로 `@d2lang/d2` 버전을 `package.json`에서 정확한 버전(`0.4.0`)으로 고정했습니다.
- 한국어 등 비라틴 문자는 시스템 글꼴을 사용하므로 PNG와 GIF 내보내기 결과가 컴퓨터마다 약간 다를 수 있습니다.
- 언어 판별은 휴리스틱입니다: 라틴 문자 언어는 기본 `en`, 러시아어가 아닌 키릴 문자는 `ru`, 가나가 없는 일본어는 중국어로 판별됩니다. 필요하면 `vars.d2-config.data.lang`이나 `--lang`을 지정하세요.
- 서명 글꼴 프리셋은 중국어·영어·일본어·한국어를 지원하며 다른 문자는 시스템 글꼴로 대체됩니다.
- 생성 페이지 UI는 기본 영어이며 상단 바에서 중국어 간체, 일본어, 한국어로 전환할 수 있습니다(브라우저별 저장). 전환은 페이지 UI에만 적용되고 다이어그램 내용은 바뀌지 않습니다.

## 기여하기

템플릿, 언어 지원, 버그 신고, 문서, 번역 기여를 환영합니다. 먼저 [CONTRIBUTING.md](CONTRIBUTING.md)와 [행동 강령](CODE_OF_CONDUCT.md)을 읽어 주세요. 보안 문제는 [SECURITY.md](SECURITY.md)의 절차에 따라 보고하고, 릴리스 노트는 [CHANGELOG.md](CHANGELOG.md)를 참고하세요.

## 라이선스

[MIT](LICENSE). `@d2lang/d2`와 D2는 각자의 라이선스(MPL-2.0)로 배포됩니다. 설치 후 `node_modules/@d2lang/d2/LICENSE.txt`를 참고하세요.

## 감사의 말

Terrastruct의 [D2](https://d2lang.com)를 기반으로 만들어졌습니다.
