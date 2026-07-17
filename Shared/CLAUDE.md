# Shared · 共享契约层 · 模块 CLAUDE.md

> 本文件由 `module-claude-md` skill 生成 / 维护，**禁止手写**。
> 全局统一规范见根 [`CLAUDE.md`](../CLAUDE.md)；本模块详情见其代码与共享契约。

---

## 1. 模块定位

主进程与渲染进程的**共享契约层**——类型定义（`Types.ts`）、IPC 通道常量与渲染端 API 形状（`Ipc.ts`）、排课纯函数（`ScheduleLogic.ts`）；**并行开发前冻结，不得擅改**，接口不足时回到主导者统一修订。

> 主信息源：[`Types.ts`](./Types.ts)、[`Ipc.ts`](./Ipc.ts)、[`ScheduleLogic.ts`](./ScheduleLogic.ts)

---

## 2. 职责边界

| 管 | 不管 |
|---|---|
| 定义主/渲染共享的类型契约（教师 / 学生 / 课程 / 排课实例 / 冲突等） | 不负责数据存储（Storage 模块） |
| 定义 IPC 通道常量（`IPC`）与渲染端 API 形状（`EasySchedApi`） | 不负责 handler 注册（Electron/Ipc） |
| 提供纯函数的时间与冲突检测逻辑（`ScheduleLogic.ts`） | 不负责排课算法实现（Electron/Scheduler/Greedy） |
| 确保主/渲染进程类型一致性 | 不涉及 UI 状态管理（Renderer/Store） |

---

## 3. 雷点·红线（模块特有）

> 全局性约束见根 `CLAUDE.md`（「进程边界」「MVP 约束」「命名规范」等章节，无统一编号）。此处只列**本模块特有**或对本模块**特别需要强调**的约束。

| # | 红线 | 说明 |
|---|---|---|
| **RS-1** | 契约冻结，不得擅改 | `Types.ts`、`Ipc.ts` 为并行开发前的冻结契约；接口不足时必须回到主导者统一修订，单方修改会导致主/渲染类型不一致。 |
| **RS-2** | `ScheduleLogic.ts` 须保持纯函数 | 无任何 Node/fs 依赖，主/渲染共用；可在浏览器 mock 中直接调用（见 `Renderer/Lib/Ipc.ts`）。 |
| **RS-3** | 新增 IPC 通道须同步三处 | ① `Ipc.ts` 的 `IPC` 常量表 ② `Ipc.ts` 的 `EasySchedApi` 形状 ③ `Electron/Ipc/Handlers.ts` 注册 handler。缺一不可。 |
| **RS-4** | 遵守根 CLAUDE.md「命名规范」 | 类型/接口用大驼峰（`TeacherProfile`、`ScheduleSlot`）；IPC 常量用 `名词_动词`（`TEACHER_LOAD`、`SCHEDULE_RUN`）；函数用蛇形（`time_to_minutes`、`conflict_detect`）。 |
| **RS-5** | `EasySchedApi` 与 Preload 实现必须一致 | `Electron/Preload.ts` 暴露的函数签名（含返回类型）必须与 `Ipc.ts` 的 `EasySchedApi` 完全一致，否则渲染端类型推断失效。 |

---

## 4. 关键要素

### 核心契约 / 类型
- `TeacherProfile`（见 [`Types.ts`](./Types.ts)）：教师默认配置（工作日 / 工作时间 / 休息时间）
- `Student`（见 [`Types.ts`](./Types.ts)）：学生信息与排课要求（日期范围 / 总课时 / 时长 / 偏好 / 不可用时段）
- `Course`（见 [`Types.ts`](./Types.ts)）：一次排课任务（学生 ID / 总课时 / 时长）
- `ScheduleSlot`（见 [`Types.ts`](./Types.ts)）：排课实例（课程 ID / 学生 ID / 日期 / 时段 / 状态）
- `Conflict`（见 [`Types.ts`](./Types.ts)）：冲突项（课程 ID / 学生 ID / 冲突原因 / 尝试的日期与时段）
- `ScheduleRequest`（见 [`Types.ts`](./Types.ts)）：排课请求（课程 + 学生 + 教师 + 已有排课）
- `ScheduleResult`（见 [`Types.ts`](./Types.ts)）：排课结果（成功排课列表 + 冲突列表）
- `SlotStatus`（见 [`Types.ts`](./Types.ts)）：排课实例状态枚举（三态，详见下表）
- `ConflictReason`（见 [`Types.ts`](./Types.ts)）：冲突原因枚举（`student_overlap` / `teacher_overlap` / `teacher_unavailable` / `student_out_of_range` / `student_rest` / `student_daily_limit` / `student_unavailable`）

#### SlotStatus 三态语义（v1.0.0 冲突处理 UX 基础）

| 状态 | 含义 | 暂存区表现 | 网格表现 |
|---|---|---|---|
| `scheduled` | 已排定到具体日期/时段 | 不在暂存区 | 正常课程卡片 |
| `conflict` | 排课引擎无法安排的冲突项 | 红框逐张展示 + ConflictBadge 徽标可定位，不参与分组堆叠 | 对应"冲突尝试位"以背景事件整格标红 |
| `staged` | 新增单节课程或用户收回暂存的普通卡 | 按学生分组堆叠（×N 徽标） | 未出现在网格 |

> 三态转换：`conflict` →（拖到网格合法空位「合并」）→ `scheduled`；`staged` →（拖到网格）→ `scheduled`；任一状态可被「放弃」删除。

### 排课纯函数清单（`ScheduleLogic.ts`）

| 函数 | 职责 | 用途 |
|---|---|---|
| `time_to_minutes(t)` | 时间字符串 `"HH:MM"` → 分钟数（0-1439） | 主/渲染共用工具 |
| `minutes_to_time(m)` | 分钟数 → 时间字符串 `"HH:MM"` | 主/渲染共用工具 |
| `time_overlap(a_start, a_end, b_start, b_end)` | 两个时段是否重叠（左闭右开区间） | 冲突检测基础 |
| `date_weekday(date)` | 日期 → 星期几（1=周一 ... 7=周日） | 教师工作日判定 |
| `in_date_range(date, range)` | 日期是否在范围内（含端点） | 学生日期范围判定 |
| `in_rest_overlap(start, end, rest)` | 课程时段是否与休息时段相交 | 教师/学生休息判定 |
| `is_unavailable(date, start, end, periods)` | 学生某日期时段是否不可用 | 学生不可用时段判定 |
| `conflict_detect(slot, existing_slots, teacher, student)` | **软约束 + 硬约束**冲突检测，依次检测教师/学生各类约束，返回首个命中原因；无冲突返回 `null` | 排课引擎使用 |
| `overlap_detect(slot, existing_slots)` | **硬冲突**检测：仅判断同日时间重叠（同学生 → `student_overlap`；跨学生 → `teacher_overlap`）；无重叠返回 `null` | 人工拖拽落定判定用（不受首个命中顺序影响） |

> `conflict_detect` 与 `overlap_detect` 关键区别：前者含软约束（休息/范围/每日上限等）按固定顺序首个命中；后者只看时间重叠，供拖拽落定判定时使用，避免被先命中的软约束遮蔽。

> 完整契约定义见 [`Types.ts`](./Types.ts) 与 [`Ipc.ts`](./Ipc.ts)（冻结，不得擅改）。

### 对外接口
| 接口 / IPC 通道 | 说明 |
|---|---|
| `IPC.TEACHER_LOAD` / `teacher_load` | 加载教师配置 |
| `IPC.TEACHER_SAVE` / `teacher_save` | 保存教师配置 |
| `IPC.STUDENT_LIST` / `student_list` | 获取学生列表 |
| `IPC.STUDENT_SAVE` / `student_save` | 保存学生 |
| `IPC.STUDENT_DELETE` / `student_delete` | 删除学生 |
| `IPC.COURSE_LIST` / `course_list` | 获取课程列表 |
| `IPC.COURSE_SAVE` / `course_save` | 保存课程 |
| `IPC.COURSE_DELETE` / `course_delete` | 删除课程 |
| `IPC.SLOT_LIST` / `slot_list` | 获取排课实例列表 |
| `IPC.SLOT_SAVE` / `slot_save` | 保存单个排课实例 |
| `IPC.SLOT_SAVE_MANY` / `slot_save_many` | 批量保存排课实例 |
| `IPC.SLOT_DELETE` / `slot_delete` | 删除排课实例 |
| `IPC.STAGED_LIST` / `staged_list` | 获取暂存区列表 |
| `IPC.STAGED_SAVE_MANY` / `staged_save_many` | 批量保存暂存区 |
| `IPC.STAGED_DELETE` / `staged_delete` | 删除暂存区项 |
| `IPC.SCHEDULE_RUN` / `schedule_run` | 执行排课（请求 → 结果） |

### 依赖的其他模块
- **Electron/Ipc/Handlers.ts**：消费 `IPC` 常量注册 handler；消费 `Types.ts` 类型定义
- **Electron/Preload.ts**：消费 `IPC` 常量与 `EasySchedApi` 形状，通过 contextBridge 暴露给渲染进程
- **Renderer/Lib/Ipc.ts**：消费 `EasySchedApi` 类型，提供浏览器 mock 实现
- **Renderer/Store/Store.ts**：通过 `ipc` 客户端调用 API，消费 `Types.ts` 类型

---

## 5. 文档索引

| 文档 | 路径 | 说明 |
|---|---|---|
| 需求总览 | `../Docs/排课系统.md` | 排课目标与输入要求 |
| 业务流程 | `../Docs/排课系统-流程图.md` | 启动 / 新建课程 / 冲突处理流程 |
| 共享契约开发概览 | `../Docs/models/shared/overview.md` | 类型清单 / IPC 契约 / 排课纯函数 / 变更流程 |
| 根规范 | `../CLAUDE.md` | 统一命名 / 进程边界 / MVP 约束 |

---

## 6. 与根规范的关系

- 遵守根 [`CLAUDE.md`](../CLAUDE.md) 的「命名规范」与「进程边界」「MVP 约束」。
- 本文件的 RS-x 红线是**模块特有**补充，不覆写根规范。
- 命名 / 全局约束 / 技术栈若有冲突，以根 CLAUDE.md 为准并修正本文件。

---

*最后更新：2026-07-17（由 module-claude-md skill 维护）*
