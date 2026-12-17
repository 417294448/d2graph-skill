# IDP V2 (`/idp`) 接口处理流程分析 (V5 架构)

`idp_v2` 采用基于图（Graph）的架构，通过配置文件动态构建处理流程。核心流程由 `app/modules/idp_v2/config/graphs/idp_full_workflow.yaml` 定义，具有高度的模块化和可扩展性。整个流程共享一个 `IDPState` 状态对象，所有节点都从该对象读取输入并将其输出写入其中，实现了数据的清晰流转。

**注意**: 在图流程开始前，存在两个预处理步骤，负责将各类输入统一为标准化的单页图片格式：
- **0-1 (可选) 文件上传**: 处理通过Base64直接提交的瞬时文件。
- **0-2 文件准备与转换**: 将所有文件（包括PDF/DOCX）处理成单页图片。

| 顺序 | 阶段 | 节点/方法 | 作用说明 | 输入 | 返回结构 | 实现方式 | 采用LLM | 使用知识库 | 提示词模板 |
|:---:| --- | --- | --- | --- | --- | --- | :---: | :---: | --- |
| 0-1 | **文件上传 (可选)** | `_handle_file_processing` | (图流程前置) 当请求包含 `imgBase64List` 时，将Base64编码的图像上传，并为每个图像获取一个 `fileUniqueCode`。 | `imgBase64List` | `fileUniqueCodes` 列表 | [`orchestrator.py`](app/modules/idp_v2/core/orchestrator.py) | | | - |
| 0-2 | **文件准备与转换** | `document_reader` | (图流程前置) 收集所有 `fileUniqueCodes`，下载文件。**PDF/DOCX等文档会被转换为单页图片，实现大文件分割**。转换后的每页图片被重新上传并获得新的`fileUniqueCode`。 | 原始 `fileUniqueCodes` | 处理后的 `files` 列表 (一页一图) | [`file_util.py`](app/modules/idp_v2/utils/file_util.py) | | | - |
| 1 | **初始化** | `load_files_and_config` | (图入口节点) 加载处理好的单页图片文件和任务配置。 | `execution_id`, `tenant_id`, `file_codes` | `files`, `config` | [`dynamic_config_loader.py`](app/modules/idp_v2/graph/nodes/initialization/dynamic_config_loader.py) | | | - |
| 2 | **初始化** | `initialize_llm` | 初始化并配置本次任务所需的LLM实例。 | `config` | `llm` | [`llm_initializer.py`](app/modules/idp_v2/graph/nodes/initialization/llm_initializer.py) | | | - |
| 3 | **预处理** | `preprocess_images` | 对图像进行增强、校正等预处理操作，提升后续识别准确率。 | `files` (原始图像) | `files` (更新图像) | [`image_preprocessor.py`](app/modules/idp_v2/graph/nodes/preprocessing/image_preprocessor.py) | | | - |
| 4 | **分类** | `document_type_identification` | 当未指定ocrCode时，识别输入图片所属的文档类型并映射到对应的ocrCode。 | `files` (图像) | `identified_ocr_code` | [`document_classifier.py`](app/modules/idp_v2/graph/nodes/classification/document_classifier.py) | ✅ | | `IDP_VISUAL_CLASSIFICATION_PROMPT` |
| 5 | **OCR** | `ocr_recognition` | 使用OCR引擎（如GCP、Baidu）从图像中提取原始文本和坐标信息。 | `files` (图像) | `raw_ocr_results`, `files` (更新`ocr_result`) | [`text_recognizer.py`](app/modules/idp_v2/graph/nodes/ocr/text_recognizer.py) | | | - |
| 6 | **预提取** | `pre_extract_information` | 利用LLM的多模态能力，对图像和OCR结果进行初步的非结构化信息提取。 | `files` (图像, `ocr_result`), `document_type` | `pre_extraction_markdown` | [`pre_extractor.py`](app/modules/idp_v2/graph/nodes/extraction/pre_extractor.py) | ✅ | | `IDP_PRE_EXTRACT_PROMPT` |
| 7 | **核心提取 (V5)** | `information_reorganizer` | **V5核心**: 创建一个提取计划 (`extraction_plan`)，决定后续应使用单模板还是多模板提取器。 | `pre_extraction_markdown`, `config` | `extraction_plan` | [`information_reorganizer.py`](app/modules/idp_v2/graph/nodes/extraction/information_reorganizer.py) | ✅ | | `IDP_REFINE_EXTRACT_PROMPT` |
| 8 | **核心提取 (V5)** | `single_template_extractor` | **(条件分支)**: 当只有一个模板时，执行高效的单模板结构化提取。 | `extraction_plan` | `struct_result` | [`single_template_extractor.py`](app/modules/idp_v2/graph/nodes/extraction/single_template_extractor.py) | ✅ | | `IDP_BASE_INFO_EXTRACT_PROMPT`, `IDP_TABLE_EXTRACT_PROMPT` |
| 9 | **核心提取 (V5)** | `multi_template_extractor` | **(条件分支)**: 当有多个模板时，基于提取计划并行化处理，进行结构化提取。 | `extraction_plan` | `intermediate_results` | [`multi_template_extractor.py`](app/modules/idp_v2/graph/nodes/extraction/multi_template_extractor.py) | ✅ | | `IDP_BASE_INFO_EXTRACT_PROMPT`, `IDP_TABLE_EXTRACT_PROMPT` |
| 10 | **核心提取 (V5)** | `result_merger` | **(多模板路径)**: 执行两阶段结果合并（模板内合并与模板间合并），统一多模板提取器的输出。 | `intermediate_results` | `struct_result` | [`result_merger.py`](app/modules/idp_v2/graph/nodes/coordination/result_merger.py) | | | - |
| 11 | **校验** | `extraction_validator` | 对结构化提取的结果进行格式和业务逻辑校验（如必填项、金额加总）。 | `struct_result` | `validation_results`, `validation_status` | [`extraction_validator.py`](app/modules/idp_v2/graph/nodes/postprocessing/extraction_validator.py) | | | - |
| 12 | **后处理 (并行分支1)** | `item_code_mapper` | 对结构化结果中的特定字段进行标准化编码映射。包含完整的子图流程。 | `struct_result` | `struct_result` (更新), `item_code_mapping` | [`item_code_mapper.py`](app/modules/idp_v2/graph/nodes/postprocessing/item_code_mapper.py) | ✅ | ✅ | `IDP_RERANKING_PROMPT`, `IDP_QUERY_EXPANSION_PROMPT`, `IDP_BATCH_CODE_MAPPING_PROMPT` |
| 13 | **后处理 (并行分支1)** | `coordinate_tracer` | **V3坐标追溯**: 采用混合模型策略，为结构化结果追溯其在原始图片中的精确坐标和置信度。 | `struct_result`, `raw_ocr_results` | `augmented_struct_result`, `post_processing_completed=True` | [`coordinate_tracer.py`](app/modules/idp_v2/graph/nodes/postprocessing/coordinate_tracer.py) | | | - |
| 14 | **后处理 (并行分支2)** | `markdown_format` | 将预提取的原始文本转换为标准的Markdown格式，供后续分析或归档。 | `pre_extraction_markdown` | `formatted_markdown`, `markdown_format_completed=True` | [`markdown_format.py`](app/modules/idp_v2/graph/nodes/postprocessing/markdown_format.py) | | | - |
| 15 | **质量检查 (并行分支3)** | `quality_check` | 评估输入图像的质量，识别模糊、反光、缺失、伪造等问题。 | `files` (图像), `pre_extraction_markdown` | `quality_results` | [`quality_checker.py`](app/modules/idp_v2/graph/nodes/quality/quality_checker.py) | ✅ | | `IDP_QUALITY_CHECK_PROMPT` |
| 16 | **风险观察 (并行分支3)** | `observe_anomaly` | 基于质量检查的结果，分析并记录潜在的风险事件。 | `quality_results` | `risk_message_list`, `observer_done=True` | [`anomaly_observer.py`](app/modules/idp_v2/graph/nodes/quality/anomaly_observer.py) | ✅ | | `IDP_OBSERVE_PROMPT` |
| 17 | **同步** | `synchronizer` | (同步点) 等待所有三个并行分支都执行完毕后，才继续后续流程。 | `post_processing_completed`, `markdown_format_completed`, `observer_done` | (路由控制) | [`synchronizer.py`](app/modules/idp_v2/graph/nodes/coordination/synchronizer.py) | | | - |
| 18 | **收尾** | `result_assembler` | 将主流程的结构化结果与并行分支的结果进行最终的合并与组装。 | `augmented_struct_result`, `quality_results`, `risk_message_list` | `final_output` | [`assembler.py`](app/modules/idp_v2/graph/nodes/postprocessing/assembler.py) | | | - |
| 19 | **收尾** | `business_callback` | 将最终处理结果通过回调接口通知业务系统。 | `final_output` | - | [`callback.py`](app/modules/idp_v2/graph/nodes/postprocessing/callback.py) | | | - |
| 20 | **收尾** | `save_execution_history` | (出口节点) 将本次执行的完整状态、日志和最终结果进行归档保存。 | 完整的 `IDPState` | - | [`finalizer.py`](app/modules/idp_v2/graph/nodes/postprocessing/finalizer.py) | | | - |


## 代码映射子图详细流程

`item_code_mapper` 节点内部的子图流程保持不变，依然是一个包含两阶段检索、智能批量处理和自动重试机制的复杂流程。

| 子图顺序 | 子图节点 | 作用说明 | 输入 | 输出 | 采用LLM | 调用知识库 (KB Invoked) | 提示词模板 |
|:---:| --- | --- | --- | --- | :---: | :---: | --- |
| 1 | `generate_initial_queries` | 生成初始查询，提取有效的医疗项目名称 | `items_to_map` | `valid_items`, `structured_queries` | | - | - |
| 2 | `initial_kb_search` | 对初始查询进行知识库检索 | `structured_queries` | `search_results` | | **动态选择**: 根据`code_mapping_targets`配置，优先使用为项目类型指定的`kb_codes` (如`_DIAG`, `_DRUG`后缀匹配)；若未指定，则查询租户下所有可用知识库。 | - |
| 3 | `rerank_search_results` | 使用LLM对检索结果进行重排序，选择最相关的候选项 | `search_results`, `full_bill_context` | `reranked_results` | ✅ | - | `RERANKING_PROMPT` |
| 4 | `triage_results` | 对重排序结果进行分流，区分高置信度和低置信度项目 | `reranked_results` | `items_for_expansion`, `initial_good_results` | | - | - |
| 5a | `expand_queries` | 对低置信度项目进行查询扩展优化 | `items_for_expansion`, `full_bill_context` | `structured_queries` | ✅ | - | `QUERY_EXPANSION_PROMPT` |
| 5b | `secondary_kb_search` | 对扩展后的查询进行二次知识库检索 | `structured_queries` | `search_results` | | **动态选择**: 逻辑同`initial_kb_search`。 | - |
| 6 | `merge_and_map` | 合并所有结果并进行最终的智能批量映射 | `initial_good_results`, `search_results`, `full_bill_context` | `final_mapping`, `failed_items_with_reason` | ✅ | - | `BATCH_CODE_MAPPING_PROMPT` |
| 7a | `prepare_for_retry` | 为失败项目准备重试流程 | `failed_items_with_reason` | `valid_items` (重试项目) | | - | - |
| 7b | `retry_query_expansion` | 基于失败原因进行特殊的查询扩展 | `failed_items_with_reason`, `full_bill_context` | `structured_queries` | ✅ | - | `RETRY_QUERY_EXPANSION_PROMPT` |
| 7c | `retry_kb_search` | 对重试查询进行知识库检索 | `structured_queries` | `search_results` | | **动态选择**: 逻辑同`initial_kb_search`。 | - |
| 7d | `retry_merge_and_map` | 对重试项目进行最终映射 | `search_results`, `full_bill_context` | `final_mapping` (更新) | ✅ | - | `BATCH_CODE_MAPPING_PROMPT` |

---

### 知识库调用机制详解

代码映射子图中的知识库调用是动态且由配置驱动的，其核心逻辑如下：

1.  **全局知识库列表**: 系统首先从配置中心（Nacos）加载一个当前租户所有可用的知识库 `kb_codes` 列表。
2.  **目标驱动的配置**: 在工作流的配置文件中，`code_mapping_targets` 参数定义了需要进行代码映射的目标。每个目标可以指定一个 `kb_codes` 列表，这些通常是知识库名称的**后缀**（例如 `_DIAG`, `_DRUG`, `_SERVICE`）。
3.  **按项分配知识库**:
    *   当子图开始执行时，它会检查每一个待映射的项目。
    *   根据该项目所属的 `code_mapping_targets` 配置，如果配置中指定了 `kb_codes` 后缀，系统会在全局知识库列表中筛选出所有以这些后缀结尾的 `kb_codes`。
    *   这个经过筛选的、高度相关的知识库列表会被附加到该项目上。
4.  **执行检索**:
    *   在 `initial_kb_search`, `secondary_kb_search` 等节点中，如果当前处理的项目附加了特定的知识库列表，则**仅查询这些指定的知识库**。
    *   如果项目**没有**附加特定的知识库列表（因为其配置中未定义 `kb_codes`），系统将**回退到查询全局列表中的所有知识库**。

通过这种机制，系统实现了精确的知识库路由，例如：当映射诊断名称时，可以仅查询诊断相关的知识库（以 `_DIAG` 结尾），而在映射药品时，则查询药品知识库（以 `_DRUG` 结尾），大大提升了检索的准确性和效率。

## 流程特点 (V5 架构)

1.  **配置驱动**：整个工作流由YAML文件定义，易于修改和扩展。
2.  **动态提取路径 (V5核心)**：引入`information_reorganizer`节点，根据文档复杂度动态选择`single_template_extractor`或`multi_template_extractor`，提高了提取的灵活性和效率。
3.  **三分支并行处理**：在`extraction_validator`之后，流程分叉为三个并行分支（后处理、Markdown格式化、质量观察），缩短了整体处理时间。
4.  **显式同步**：通过`synchronizer`节点，确保所有并行分支在进入最终的`result_assembler`之前能够正确同步，保证了数据一致性。
5.  **状态管理**：整个流程共享一个`IDPState`状态对象，所有节点都从该对象读取输入并将其输出写入其中，实现了数据的清晰流转。
6.  **模块化与可复用**：每个处理步骤都是一个独立的、可复用的节点，职责单一，便于维护和测试。

---

## LangGraph 流程图 (V5 架构)

```mermaid
graph TD
    subgraph "预处理流程 (Preprocessing Flow)"
        PRE1["0-1: (可选)文件上传<br>_handle_file_processing"] --> PRE2["0-2: 文件准备与转换<br>document_reader"]
        PRE2 --> A["1: load_files_and_config"]
    end

    subgraph "预处理与主提取流程 (Preprocessing & Main Extraction Flow)"
        A --> B[initialize_llm]
        B --> C[preprocess_images]
        C --> D[document_type_identification]
        D --> E[ocr_recognition]
        E --> F[pre_extract_information]
        F --> G[information_reorganizer]
        G --> H{should_route_to_single_template}
        H -->|single_template| I[single_template_extractor]
        H -->|multi_template| J[multi_template_extractor]
        J --> K[result_merger]
        K --> L[extraction_validator]
        I --> L
    end

    L --> M & N & O

    subgraph "并行分支1: 后处理 (Post-processing)"
        M[item_code_mapper] --> M1[coordinate_tracer]
        M1 --> P[synchronizer]
    end

    subgraph "并行分支2: Markdown格式化 (Markdown Formatting)"
        N[markdown_format] --> P
    end

    subgraph "并行分支3: 观察者 (Observer)"
        O[quality_check] --> O1[observe_anomaly]
        O1 --> P
    end

    subgraph "同步与收尾 (Synchronization & Finalization)"
        P --> Q{should_merge_branches}
        Q -->|proceed| R[result_assembler]
        Q -->|proceed_single| S[business_callback]
        Q -->|wait| Z([END])
        R --> S
        S --> T[save_execution_history]
        T --> Z
    end

    %% 样式定义
    classDef llm fill:#fff3e0,stroke:#e65100
    classDef condition fill:#e0f7fa,stroke:#00796b,stroke-width:2px
    classDef parallel fill:#f3e5f5,stroke:#4a148c

    class D,F,G,I,J,M,O,O1 llm
    class H,Q condition
    class M,M1,N,O,O1 parallel

### 流程图更新说明

**V5 架构核心变更**:
- **动态提取路径**: 引入 `information_reorganizer` (G) 和条件节点 (H)，根据模板数量动态选择 `single_template_extractor` (I) 或 `multi_template_extractor` (J)。
- **三分支并行**: 流程在 `extraction_validator` (L) 后分叉为三个并行分支，分别进行后处理、Markdown格式化和质量观察。
- **同步点**: 所有并行分支在 `synchronizer` (P) 节点汇合，确保所有任务完成后再继续。

**样式说明**:
- 🟠 **橙色填充**: 使用LLM的节点。
- 🟢 **青色填充**: 条件判断节点，用于控制流程走向。
- 🟣 **紫色填充**: 并行分支中的节点，表示这些任务同时执行。