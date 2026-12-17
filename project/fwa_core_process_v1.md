# FWA 核心流程说明文档 v1

## 1. 概述

FWA (欺诈、浪费和滥用) AI Assessor 是一个基于大语言模型 (LLM) 和规则引擎的自动化保险理赔评估系统。其核心思想是通过一个动态的、可组合的图（Graph）来编排一系列的评估步骤。该流程从接收理赔请求开始，通过数据标准化、智能规划、规则执行、风险聚合和图像标注等一系列步骤，最终生成一份包含可解释证据的全面风险评估报告。

整个流程基于 **LangGraph** 框架构建，将不同的业务逻辑关注点分离到不同的节点（Node）和服务（Service）中，并通过层级化的 **Jinja2 提示词模板** 来驱动 LLM 完成复杂的推理和决策任务。系统同时支持多业务类型（CLAIM / PCR）、多险种（健康险、旅行险等）和多输出语言（8 种语言）。

## 2. 核心工作流程

FWA 的核心工作流程是一个分阶段的管道，每个阶段都为下一个阶段准备必要的数据和上下文。整个流程共享一个 `FWAState` 对象，所有节点都从该对象读取输入并将其输出写入其中。

| 顺序 | 阶段 | 节点 / 服务 | 作用说明 | 输入 | 返回结构 | 实现方式 | 采用LLM | 使用知识库 | 提示词模板 Key |
|:---:| --- | --- | --- | --- | --- | --- | :---: | :---: | --- |
| 1 | **初始化** | 应用启动 (`RuleLoader`, 各 Service 自初始化) | **(应用启动时)** 通过依赖注入加载所有规则配置，初始化 `AssessorService` 及所有依赖的服务实例。 | - | 完全初始化的 `AssessorService` 单例 | [`app/core/rule_loader.py`](app/core/rule_loader.py), [`app/services/assessor_service.py`](app/services/assessor_service.py) | | | - |
| 2 | **数据标准化** | `input_processing_node`, `InputProcessingService`, `LocalizationService`, LLM | 接收评估请求，执行 OCR（如需），生成文档摘要，然后使用 LLM 将原始输入数据转换为干净、结构化的 `StandardizedInputData` 对象。 | `FWAState` (claim_data, policy_data, document_data) | `standardized_input_data`, `rationale_steps_log` | [`app/graphs/nodes/input_processing.py`](app/graphs/nodes/input_processing.py), [`app/services/internal/input_processing_service.py`](app/services/internal/input_processing_service.py) | ✅ | | `PromptKey.LOCALIZATION` |
| 3 | **评估规划** | `planning_node`, LLM | **(大脑)** 分析标准化数据和所有可用规则，创建一个最优的、有序的规则执行计划。 | `standardized_input_data`, `available_rules`（按 policy_type 过滤） | `planned_rule_ids`, `execution_dependencies`, `rationale_steps_log` | [`app/graphs/nodes/planning.py`](app/graphs/nodes/planning.py) | ✅ | | `PromptKey.PLANNER` |
| 4 | **规则执行** | `rule_execution_node`, `EvidenceService`, `KnowledgeBaseClient`, LLM | 根据计划并发执行所有规则。对每个规则，先通过 `EvidenceService` 获取 RAG 或 Web Search 证据，然后使用 LLM 进行裁决。支持依赖关系管理和并发控制（最多 10 个规则并发）。 | `planned_rule_ids`, `standardized_input_data` | `intermediate_findings`, `collected_step_sources`, `rationale_steps_log` | [`app/graphs/nodes/rule_execution.py`](app/graphs/nodes/rule_execution.py), [`app/services/evidence_service.py`](app/services/evidence_service.py) | ✅ | ✅ | `PromptKey.RULE_EXECUTION` |
| 5 | **风险聚合** | `aggregator_node`, LLM | **(综合研判，两阶段)** 阶段一：将规则发现按风险类别提炼为分类说明。阶段二：综合所有分类说明，生成最终的全局风险报告和评分。 | `intermediate_findings`, `collected_step_sources` | `final_assessment`（含 `explanations`, `risk_score`, `risk_level`, `verdict`） | [`app/graphs/nodes/aggregator.py`](app/graphs/nodes/aggregator.py) | ✅ | | `PromptKey.EXPLANATION`, `PromptKey.RISK_REPORT` |
| 6 | **图像标注** | `image_annotation_node`, `DocumentPositioningTool`, LLM | **(证据定位，新增)** 基于最终评估结果，让 LLM 规划需要标注的文档和关键词，然后使用 `DocumentPositioningTool` 在原始图像上绘制边界框，精确定位证据位置。 | `final_assessment`, `document_data` | `image_annotation_results`（含标注后的文档 base64） | [`app/graphs/nodes/image_annotation.py`](app/graphs/nodes/image_annotation.py), [`app/tools/doc_pos.py`](app/tools/doc_pos.py) | ✅ | | `PromptKey.IMAGE_ANNOTATION` |
| 7 | **响应** | `AssessorService` | 将最终评估结果返回给调用方，支持完整的 JSON 对象（异步）或通过 SSE（流式）实时返回逐步骤推理日志。同时将结果同步至 FWA Manager Platform。 | `final_assessment`, `rationale_steps_log` | HTTP 响应 / SSE 事件流 | [`app/services/assessor_service.py`](app/services/assessor_service.py) | | | - |

## 3. 评估规划 (Planning) 详细流程

评估规划是 FWA 的核心决策大脑，其逻辑由 [`PromptKey.PLANNER`](app/prompts/constants.py) 对应的模板文件（如 [`app/prompts/assets/claim/planner.md`](app/prompts/assets/claim/planner.md)）驱动。LLM 在此阶段扮演"FWA 策略师"的角色，遵循一个严谨的思维框架来构建调查计划。

| 步骤 | 动作 | 目标 |
|:---:| --- | --- |
| 1 | **解构案件 (Deconstruct the Case)** | 快速分析标准化数据和文档，识别案件的关键特征（如理赔类型、金额、核心叙述），形成对案件的初步理解。 |
| 2 | **基础规则选择 (Foundational Rule Selection - Tier 1)** | 确定性地选择所有标记为 "Tier 1" 且适用性与当前案件匹配的规则。这些规则构成了调查的强制性基础，覆盖最常见和最关键的风险。 |
| 3 | **提出风险假设 (Formulate Risk Hypotheses - Tier 2)** | 在 Tier 1 规则的基础上，像侦探一样思考，识别更微妙、复杂的特定风险，并为这些风险场景提出初步的调查假设。 |
| 4 | **上下文驱动的规则选择 (Context-Driven Rule Selection - Tier 2)** | 针对上一步提出的每个风险假设，在 "Tier 2" 规则库中进行上下文或语义搜索，找到最适合验证或推翻该假设的规则。此步骤为调查增加了深度和精度。 |
| 5 | **计划编排与优化 (Plan Orchestration and Optimization)** | 将所有选定的 Tier 1 和 Tier 2 规则合并，并按逻辑顺序（Tier 1 优先）进行排序。同时定义规则之间的依赖关系，最终形成一个高效、全面的调查计划。 |

**LLM 输出结构：** `PlannerOutput`（Pydantic 模型），包含 `planned_rule_ids`、`execution_dependencies`（依赖图）和 `rationale`（计划说明）。

## 4. 规则执行 (Rule Execution) 详细流程

规则执行是 FWA 的核心分析引擎，它根据评估计划并发执行规则。每个规则的执行都遵循一个以证据为中心的推理框架，由 [`PromptKey.RULE_EXECUTION`](app/prompts/constants.py) 对应的模板文件驱动。

| 步骤 | 动作 | 目标 |
|:---:| --- | --- |
| 1 | **证据采集 (Evidence Acquisition)** | 通过 `EvidenceService` 根据规则的 `strategy` 字段，执行知识库检索（RAG）或 Web Search，获取与当前规则相关的外部证据，作为 `StepSource` 列表输出。 |
| 2 | **制定核心问题 (Formulate a Core Question)** | 基于当前待执行规则的描述，LLM 首先构建一个需要通过知识库回答的精确问题。 |
| 3 | **筛选和提取知识 (Screen & Extract Relevant Knowledge)** | LLM 带着核心问题扫描已采集的证据上下文（RAG / Web Search），提取最直接相关的内容，忽略无关信息，优先采纳企业知识库的证据。 |
| 4 | **提取案件事实 (Extract Case Facts)** | 从标准化的案件数据中提取与核心问题相关的事实，用于后续的比较分析。 |
| 5 | **分析偏差 (Analyze Deviation)** | 将从案件中提取的事实与从知识库中提取的证据进行比较，识别并描述两者之间的偏差。 |
| 6 | **总结与引证 (Conclude, Summarize, and Cite)** | 基于偏差分析，LLM 做出最终裁决（`RISK_DETECTED` 或 `NO_RISK_DETECTED`），给出置信度分数，并生成简洁的 `rationale`。同时创建包含证据来源和内容的引文。 |

**并发控制：** 规则层使用 `asyncio.Semaphore` 限制最多 10 个规则并发执行，每次执行超时保护为 600 秒。

## 5. 风险聚合 (Aggregation) 两阶段流程

风险聚合由 `aggregator_node` 实现，分为两个独立的 LLM 调用阶段：

| 阶段 | 动作 | 输入 | LLM 输出结构 | 提示词 |
|:---:| --- | --- | --- | --- |
| 1 | **分类说明生成 (Explanation Generation)** | 所有规则执行结果 (`intermediate_findings`) | `LLMHolisticExplanationArray`（按风险类别分组的说明列表） | `PromptKey.EXPLANATION` |
| 2 | **风险报告生成 (Risk Report Generation)** | 阶段一的分类说明 | `LLMAggregatedSummary`（`risk_score`, `risk_level`, `verdict`, `rationale`） | `PromptKey.RISK_REPORT` |

聚合器同时负责将 `StepSource` 证据与对应的说明进行关联映射，确保最终报告具备完整的可解释性（XAI）。

## 6. LangGraph 流程图

```mermaid
graph TD
    subgraph "Application Startup"
        A["1. 初始化 <br> RuleLoader + AssessorService"]
    end

    subgraph "Per-Request Evaluation Flow"
        B["2. 数据标准化 <br> input_processing_node <br> InputProcessingService, LocalizationService, LLM"]
        C["3. 评估规划 <br> planning_node <br> LLM"]
        D["4. 规则执行 (并发) <br> rule_execution_node <br> EvidenceService, KnowledgeBaseClient, LLM"]
        E["5. 风险聚合 (两阶段) <br> aggregator_node <br> LLM"]
        F["6. 图像标注 <br> image_annotation_node <br> DocumentPositioningTool, LLM"]
        G["7. 响应 <br> AssessorService <br> JSON / SSE + Platform Sync"]

        B --> C --> D --> E --> F --> G
    end

    %% Style Definitions
    classDef llm fill:#fff3e0,stroke:#e65100
    classDef kb fill:#e0f2f1,stroke:#00695c,stroke-width:2px
    classDef init fill:#e3f2fd,stroke:#0d47a1
    classDef process fill:#e8f5e9,stroke:#1b5e20
    classDef new fill:#fce4ec,stroke:#880e4f

    %% Node Styling
    class A init;
    class B,C,D,E llm;
    class G process;
    class D kb;
    class F new;
```

### 图例说明

1. **蓝色 (初始化)**: 应用启动时执行一次的初始化流程。
2. **橙色 (LLM 调用)**: 与大语言模型交互进行推理或决策的关键节点。
3. **绿色边框 (知识库调用)**: 使用知识库（RAG）进行检索的节点。
4. **绿色 (响应处理)**: 标准请求处理和响应输出步骤。
5. **粉色 (新增节点)**: 图像标注节点，为当前文档版本新增的阶段。

## 7. 核心组件和概念

在深入流程之前，理解以下核心组件至关重要：

**AssessorService (`app/services/assessor_service.py`)**: 整个 FWA 评估流程的总控制器和编排器（原文档中的 `Processor`）。它接收外部请求，驱动 LangGraph 工作流，并通过 SSE 或 JSON 响应返回结果。同时负责将评估结果同步至 FWA Manager Platform。

**RuleLoader (`app/core/rule_loader.py`)**: 规则加载器。在服务初始化时，从本地 `app/config/rules/` 目录加载 JSON 格式的规则定义，支持按 `policy_type` 过滤，并缓存结果供 `planning_node` 使用。

**FWAState (`app/graphs/state.py`)**: 定义了在整个评估流程中流转的数据结构。`FWAState` 是一个 Pydantic 模型，作为图（Graph）中节点之间共享的内存，包含了从原始输入到最终结果（含图像标注）的所有数据。

**RuleDefinition (`app/schemas/internal_schemas.py`)**: 定义了单个 FWA 规则的 Pydantic 模型。每条规则包含 ID、名称、描述、风险类别 (`category`)、适用险种 (`policy_type`)、执行层级 (`tier`)、适用性条件 (`applicability`)、执行策略 (`strategy`)、知识库查询语句 (`knowledge_base_queries`) 和知识库配置 (`kb_config`) 等。

**PromptKey & 模板系统 (`app/prompts/`)**: 包含了驱动 LLM 进行思考和决策的核心指令。采用层级化查找机制：
- 优先查找 `{business_type}/{policy_type}/{template_name}.md`（最专一）
- 回退到 `{business_type}/common/{template_name}.md`（业务类型级通用）
- 最终回退到 `{business_type}/{template_name}.md`
- 通过 Jinja2 渲染，注入当前时间、输出语言、分类配置等全局上下文。

| PromptKey | 对应阶段 | 说明 |
|---|---|---|
| `LOCALIZATION` | 数据标准化 | 将原始理赔/保单数据转换为标准化结构 |
| `PLANNER` | 评估规划 | 构建规则执行计划 |
| `RULE_EXECUTION` | 规则执行 | 对单条规则进行证据推理和裁决 |
| `EXPLANATION` | 风险聚合（阶段一） | 生成按类别分组的风险说明 |
| `RISK_REPORT` | 风险聚合（阶段二） | 生成最终风险报告和评分 |
| `IMAGE_ANNOTATION` | 图像标注 | 规划文档标注参数 |

**EvidenceService (`app/services/evidence_service.py`)**: 统一的证据采集服务，根据规则的 `strategy` 字段选择采集方式：
- `knowledge_base_lookup` → 调用 `KnowledgeBaseClient` 执行 RAG 检索
- `web_search` → 调用 Gemini Web Search
- 输出为结构化的 `StepSource` 对象列表。

**TaskStateService (`app/services/task_state_service.py`)**: 任务状态持久化服务，支持内存或 Redis 后端，提供任务注册、状态更新、结果存取和并发计数等功能。

**FwaManagerPlatformClient (`app/clients/platform_client.py`)**: FWA 管理平台 HTTP 客户端，负责创建评估运行记录、同步任务状态，并在评估完成后推送最终结果。

**KnowledgeBaseClient (`app/clients/kb_client.py`)**: 知识库 HTTP API 客户端，支持 KB code 到 KB ID 的映射，可配置 top_k 和分数阈值。

**DocumentPositioningTool (`app/tools/doc_pos.py`)**: 文档定位工具，接收 LLM 输出的标注参数（文档名、关键词、指令），在原始图像上计算并绘制证据边界框，返回标注后的 base64 图像。

## 8. 知识库调用机制

系统通过向 `EvidenceService` 传递规则定义中的 `kb_config` 来动态选择要查询的知识库。

### 基于规则的知识库选择

知识库的选择是**以规则为中心**的。其具体机制如下：

1. **规则定义**: 系统中每一条 FWA 规则（`RuleDefinition`）都包含一个独立的知识库配置（`kb_config`）。
2. **配置内容**: 这个 `kb_config` 明确指定了该规则在执行时需要查询的知识库标识符（`kb_tag` 或 `kb_id`）。
3. **执行调用**: 在"规则执行"阶段，`rule_execution_node` 读取规则的 `kb_config`，将其传递给 `EvidenceService`，再由 `KnowledgeBaseClient` 执行实际检索。

**示例场景**:

- 对于检查**诊断与治疗过程是否匹配**的规则，其 `kb_config` 会指向包含国家医疗编码标准、临床指南的知识库。
- 对于**核对保单条款**的规则，其 `kb_config` 则会指向包含公司内部保单条款、保险责任范围的知识库。

### 证据类型（StepSource 来源）

| 来源类型 | 说明 |
|---|---|
| `knowledge_base_lookup` | 标准 RAG 检索结果 |
| `kb_benchmark_lookup` | 基准数据库检索结果 |
| `kb_medical_lookup` | 医疗图谱（GraphRAG）检索结果 |
| `web_search` | Gemini Web Search 结果 |
| `tool_use` | 工具执行结果 |
| `direct_model_inference` | LLM 直接推理（无外部证据） |

## 9. 多业务类型与多语言支持

### 业务类型 (Business Type)

系统支持多业务类型，提示词模板按业务类型独立维护：

| Business Type | 说明 |
|---|---|
| `CLAIM` | 保险理赔评估（健康险、旅行险等） |
| `PCR` | 个人信用报告评估 |

### 险种 (Policy Type)

在 `CLAIM` 业务类型下，支持按险种加载专属模板：

- `health`（健康险）— 有独立的 `explanation.md` 模板
- `travel`（旅行险）— 有独立的 `explanation.md` 模板
- 其他险种回退到通用模板

### 输出语言 (Output Language)

评估请求可指定 `output_language` 参数，系统在渲染 Jinja2 模板时注入语言上下文，支持以下语言：

`en-US` / `ja-JP` / `zh-CN` / `zh-TW` / `ko-KR` / `th-TH` / `vi-VN` / `id-ID`

## 10. RationaleStep — SSE 流式推理日志

系统通过 `RationaleStep` 数据结构记录每个节点的执行步骤，并在流式（SSE）模式下实时推送给调用方，实现逐步骤的可解释性展示。

```
RationaleStep
├── node_id          # 所属图节点（如 "rule_execution_node"）
├── step_order       # 全局执行序号
├── step_type        # 步骤类型（ocr_processing / data_standardization / planner_execution / rule_execution / aggregation）
├── step_name        # 步骤名称（如规则名）
├── rule_id          # 关联规则 ID（可选）
├── status           # SUCCESS / FAILED / SKIPPED / COMPLETED
├── result           # StepResult（verdict + finding + confidence）
├── source           # list[StepSource]（证据来源列表）
└── execution_metadata  # StepExecutionMetadata（duration_ms 等）
```
