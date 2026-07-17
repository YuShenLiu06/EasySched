# Electron（主进程）· 模块 CLAUDE.md

> 本文件由 `module-claude-md` skill 生成 / 维护，**禁止手写**。
> 全局统一规范见根 [`CLAUDE.md`](../CLAUDE.md)；本模块详情见其代码与共享契约。

<!--
  占位符约定（生成时由 module-claude-md skill 替换）：
    {ROOT}          = ..（回到项目根的相对路径）
    {模块名}        = electron
    {主信息源路径}  = Electron/Scheduler/Greedy.ts（排课引擎核心）
-->

---

## 1. 模块定位

EasySched 主进程层：负责存储（JSON 文件）、排课引擎（贪心算法）、冲突检测（纯函数）、IPC handler（主/渲染桥接）。**唯一**可读写本地文件的进程边界，渲染进程不得绕过 IPC 直连存储。

> 主信息源：[`Electron/Scheduler/Greedy.ts`](Scheduler/Greedy.ts)（排课引擎）、[`Electron/Ipc/Handlers.ts`](Ipc/Handlers.ts)（IPC 注册）

---

## 2. 职责边界

| 管 | 不管 |
|---|---|
| JSON 文件读写（`app.getPath('userData')`，零 native 依赖） | UI 渲染、拖拽交互（交给 Renderer） |
| 排课引擎与冲突检测（贪心算法，纯函数） | 用户输入校验（Renderer 前置校验，主进程兜底） |
| IPC handler 注册与响应（按 `Shared/Ipc.ts` 契约） | 直接暴露 Node/Electron API（仅通过 preload 桥接） |
| 教师配置、学生、课程、排课实例的 CRUD | 网络请求、远程服务调用（本地应用无此需求） |

---

## 3. 雷点·红线（模块特有）

> 全局性约束见根 `CLAUDE.md`（「进程边界」「MVP 约束」「命名规范」等章节，无统一编号）。此处只列**本模块特有**或对本模块**特别需要强调**的约束。

| # | 红线 | 说明 |
|---|---|---|
| **RS-1** | 排课引擎必须保持纯函数，不得引入 fs/electron 等运行时依赖 | 纯函数可单测、可移植，核心逻辑须独立于 Electron 环境 |
| **RS-2** | 排课引擎与冲突检测必须有单元测试覆盖（Vitest，覆盖率 ≥ 80%） | 正确性优先，贪心算法的边界条件多，必须单测覆盖 |
| **RS-3** | 存储层零 native 依赖，只用 Node.js 原生 `fs.promises` + `JSON.stringify/parse` | 跨平台打包时避免 native 模块编译失败 |
| **RS-4** | IPC handler 必须按 `Shared/Ipc.ts` 常量注册，通道名不得擅改 | 渲染进程通过同名常量调用，改动会导致通信失败 |
| **RS-5** | 遵守根 CLAUDE.md「进程边界」：渲染进程不得引入 fs / 直接 fetch 本地文件；所有持久化一律经 `window.easysched.*` → IPC → 主进程 | 违反会破坏进程隔离，导致安全风险与架构混乱 |
| **RS-6** | Repository 函数必须使用扩展运算符（`{ ...student, id: randomUUID() }`）创建新对象，禁止 mutation | 保持不可变性，避免副作用污染调用方数据 |

---

## 4. 关键要素

### 核心契约 / 类型
- `TeacherProfile`（见 [`Shared/Types.ts`](../Shared/Types.ts)）：教师工作日、每日起止时间、休息时段
- `Student`（见 [`Shared/Types.ts`](../Shared/Types.ts)）：学生姓名、联系方式、排课要求（日期范围、休息时间、总课时、每次时长、偏好开始时间、不可用时段）
- `Course`（见 [`Shared/Types.ts`](../Shared/Types.ts)）：排课任务，关联学生、总课时、每次时长
- `ScheduleSlot`（见 [`Shared/Types.ts`](../Shared/Types.ts)）：排课实例（状态：scheduled/conflict/staged）
- `ConflictReason`（见 [`Shared/Types.ts`](../Shared/Types.ts)）：冲突原因枚举（7 种：student_overlap/teacher_overlap/teacher_unavailable/student_out_of_range/student_rest/student_daily_limit/student_unavailable）
- `ScheduleRequest`（见 [`Shared/Types.ts`](../Shared/Types.ts)）：排课请求（课程 + 学生 + 教师 + 已有排课）
- `ScheduleResult`（见 [`Shared/Types.ts`](../Shared/Types.ts)）：排课结果（已排列表 + 冲突列表）

> 完整契约定义见 [`Shared/Types.ts`](../Shared/Types.ts) 与 [`Shared/Ipc.ts`](../Shared/Ipc.ts)（**冻结，不得擅改**）。

### 排课引擎行为（v1.0.0 关键变更）
- **偏好开始时间为硬要求**：`StudentRequirement.preferred_start_hours` 指定后，[`Scheduler/Greedy.ts`](Scheduler/Greedy.ts) 的 `generate_candidates` 只生成这些开始时间的候选；排不下即记 `Conflict`，**不静默挪到其他整点**。未指定则沿用每小时一个候选。
- **冲突尝试位按轮次轮转**：N 节排不下时，第 i 节（i 从 0 起）的 `Conflict.attempted_date` / `attempted_start` 取自 `conflicting_candidates[i % n]`（n = 本轮冲突候选总数）。多节排不下时尝试位会**分布到不同日期**，避免全部塌缩到最后一个候选（如偏好时段整段被占时，便于用户在网格中定位问题）。
- **归因优先 `student_daily_limit`**：若本轮存在任一候选命中 `student_daily_limit`，整轮归因为 `student_daily_limit`（最能解释结构性"为何排不下"）；否则用最后一个冲突候选的实际原因，兜底 `teacher_overlap`。
- **`overlap_detect` 仅用于人工拖拽**：[`Shared/ScheduleLogic.ts`](../Shared/ScheduleLogic.ts) 另有 `overlap_detect`（仅时间重叠、忽略软约束），供渲染端拖拽落定判定；排课算法一律走 `conflict_detect`（9 步、首个命中）。
- **`ScheduleSlot.status` 三态**：`scheduled`（已排定）/ `conflict`（冲突标记）/ `staged`（暂存区，含拖拽待落定），定义见 [`Shared/Types.ts`](../Shared/Types.ts)。

### 对外接口
| 接口 / IPC 通道 | 说明 |
|---|---|
| `IPC.TEACHER_LOAD` / `teacher_load()` | 加载教师配置 |
| `IPC.TEACHER_SAVE` / `teacher_save()` | 保存教师配置 |
| `IPC.STUDENT_LIST` / `student_list()` | 获取学生列表 |
| `IPC.STUDENT_SAVE` / `student_save()` | 保存学生（新增或更新） |
| `IPC.STUDENT_DELETE` / `student_delete()` | 删除学生 |
| `IPC.COURSE_LIST` / `course_list()` | 获取课程列表 |
| `IPC.COURSE_SAVE` / `course_save()` | 保存课程（新增或更新） |
| `IPC.COURSE_DELETE` / `course_delete()` | 删除课程 |
| `IPC.SLOT_LIST` / `slot_list()` | 获取排课实例列表 |
| `IPC.SLOT_SAVE` / `slot_save()` | 保存单个排课实例 |
| `IPC.SLOT_SAVE_MANY` / `slot_save_many()` | 批量保存排课实例 |
| `IPC.SLOT_DELETE` / `slot_delete()` | 删除排课实例 |
| `IPC.STAGED_LIST` / `staged_list()` | 获取暂存区排课实例 |
| `IPC.STAGED_SAVE_MANY` / `staged_save_many()` | 批量保存暂存区排课实例 |
| `IPC.STAGED_DELETE` / `staged_delete()` | 删除暂存区排课实例 |
| `IPC.SCHEDULE_RUN` / `schedule_run()` | 运行排课引擎（贪心算法） |

> 完整 IPC 常量见 [`Shared/Ipc.ts`](../Shared/Ipc.ts)；渲染端通过 `window.easysched`（preload 桥接）调用。

### 依赖的其他模块
- **Shared**：类型契约（`Types.ts`）、IPC 通道（`Ipc.ts`）、时间与冲突检测逻辑（`ScheduleLogic.ts`）——主/渲染共享，**冻结**
- **Renderer**：通过 preload 桥接（`window.easysched`）消费主进程能力，方向单向（Renderer → 主进程）

---

## 5. 文档索引

| 文档 | 路径 | 说明 |
|---|---|---|
| 需求总览 | [`../Docs/排课系统.md`](../Docs/排课系统.md) | 排课目标与输入要求 |
| 业务流程 | [`../Docs/排课系统-流程图.md`](../Docs/排课系统-流程图.md) | 启动 / 新建课程 / 冲突处理流程 |
| 模块概览 | [`../Docs/models/electron/overview.md`](../Docs/models/electron/overview.md) | 本模块开发概览（结构 / 数据流 / IPC 接口表 / 开发要点） |
| 共享契约 | [`../Shared/Types.ts`](../Shared/Types.ts)、[`../Shared/Ipc.ts`](../Shared/Ipc.ts) | 主 / 渲染共享类型与 IPC 通道 |
| 根规范 | [`../CLAUDE.md`](../CLAUDE.md) | 统一命名 / 进程边界 / MVP 约束 |

---

## 6. 与根规范的关系

- 遵守根 [`CLAUDE.md`](../CLAUDE.md) 的「命名规范」与「进程边界」「MVP 约束」。
- 本文件的 RS-x 红线是**模块特有**补充，不覆写根规范。
- 命名 / 全局约束 / 技术栈若有冲突，以根 CLAUDE.md 为准并修正本文件。

---

*最后更新：2026-07-17（v1.0.0；由 module-claude-md skill 维护）*
