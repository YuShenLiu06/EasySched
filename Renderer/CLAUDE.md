# 渲染进程 · 模块 CLAUDE.md

> 本文件由 `module-claude-md` skill 生成 / 维护，**禁止手写**。
> 全局统一规范见根 [`CLAUDE.md`](`../CLAUDE.md`)；本模块详情见其代码与共享契约。
> 当前版本：**v1.0.0**（2026-07-17）—— 冲突处理 UX、暂存区分组堆叠、新增单节课程、学生筛选等已落地。

---

## 1. 模块定位

渲染进程——UI、拖拽微调、状态管理、CSV / 图片导出；**不直接读写文件**，所有持久化与排课经 `window.easysched.*` → IPC → 主进程。

v1.0.0 主要职责（增量）：
- 基于 `@event-calendar/core` 的周课表 + 原生 HTML5 拖放（暂存↔网格双向）
- 排课引擎无法安排的时段生成「冲突卡」（`ScheduleSlot.status='conflict'`）→ 暂存区右上角 `ConflictBadge` 徽标导航 + 网格原位整格标红
- 暂存区两类卡分流：冲突卡逐张渲染（红框 + active 高亮）；普通卡按学生分组堆叠 `×N`
- 新增单节课程（`AddSingleLesson`）直接生成一张暂存卡；学生筛选 `StudentPicker` 复用于 NewCourse / AddSingleLesson

> 主信息源：[`Renderer/Lib/Ipc.ts`](`../Renderer/Lib/Ipc.ts`) —— 消费的下游接口边界（preload 桥）

---

## 2. 职责边界

| 管 | 不管 |
|---|---|
| UI 渲染（React 组件） | 文件读写（交主进程） |
| 拖拽交互（@event-calendar + 原生 HTML5 拖放） | 排课引擎（交主进程） |
| 状态管理（zustand Store） | 持久化存储（交主进程） |
| 冲突卡分流渲染 + 网格背景事件标红 | 直接调用 fs / ipcRenderer / Node API |
| 拖拽硬冲突检测（复用 `Shared/ScheduleLogic.overlap_detect`） | 类型定义（见 Shared/Types.ts） |
| CSV / 图片导出（浏览器 Blob 下载） | |

---

## 3. 雷点·红线（模块特有）

> 全局性约束见根 `CLAUDE.md`（「进程边界」「MVP 约束」「命名规范」等章节，无统一编号）。此处只列**本模块特有**或对本模块**特别需要强调**的约束。

| # | 红线 | 说明 |
|---|---|---|
| **RS-1** | 严禁直连 fs / ipcRenderer / Node API | 遵守根 CLAUDE.md「进程边界」：renderer 不直接读写文件；所有持久化一律经 `window.easysched.*` → IPC → 主进程（桥接见 `Electron/Preload.ts`）。 |
| **RS-2** | Store 是非权威快照，写入须「先 await IPC 再更新本地状态」 | Store 状态仅是本地缓存，写入顺序错误会导致 UI 与磁盘不一致；正确流程：`await ipc.xxx_save()` → `set({ ... })`。**双 IPC 的 action（如 `slot_to_staged` / `staged_to_slot`）须按顺序串行 await，再统一 `set`**，避免中间态被 React 渲染。 |
| **RS-3** | 拖拽冲突检测须直接复用 `Shared/ScheduleLogic` 纯函数 | 禁止在 Renderer 复制实现冲突检测逻辑；当前网格拖拽落定判硬冲突用 `overlap_detect`（见 `MainSchedule.tsx: check_conflict`）；软约束（休息 / 工作日 / 每日一次）不在此拦截。 |
| **RS-4** | CSS 仅基础布局 + 必要反馈，不引入 Tailwind / UI 库 | 遵守根 CLAUDE.md「MVP 约束」：不额外美化前端；UI 仅基础布局 + 必要交互反馈（如冲突红框、整格背景标红）。 |
| **RS-5** | `NewCourse` 成功后用 `window.location.reload()` 全量刷新（当前实现，待重构） | `NewCourse.tsx` 在两条保存路径后调用 `window.location.reload()`（第 241、282 行），与 Store 增量更新范式不一致；**待重构为状态刷新**。`AddSingleLesson.tsx` 已采用 `staged_save_many` + `data_load` 增量刷新（无 reload），可作为参照范式。 |
| **RS-6** | 暂存区必须按 `status` 分流渲染，冲突卡绝不参与普通卡分组堆叠 | `StagingTray.tsx` 先按 `status==='conflict'` 分成两组：冲突卡逐张渲染（红框 + `data-conflict-id` + active 高亮）；普通卡才走 `group_slots_by_student` 堆叠 `×N`。若混堆，红框定位 / `scrollIntoView` / 徽标计数都会失效。 |
| **RS-7** | 暂存卡批量删除与计数必须排除冲突卡 | `MainSchedule.handle_drop_staged` / `confirm_staged_delete` 统计同学生堆叠数时统一用 `s.status !== 'conflict'` 过滤；冲突卡的解决路径是「徽标放弃 / 全部放弃」或「拖回网格合并」，绝不混入 `StagedDeleteDialog` 的批量计数。 |
| **RS-8** | 网格冲突标红必须用 `display:'background'` 背景事件，禁止折叠成前景卡片 | `MainSchedule.events` 把冲突卡的尝试时段构造为 `background` 事件（按 `date|start|end` 去重，每格只一个），焦点格挂 `ec-bg-event--active` 类（加粗+脉冲）。`EventCalendarView.render_card` 对无 `extendedProps.slot` 的事件早退返回 `{ html: '' }`，避免与同格真实卡片叠出文字重影。 |

---

## 4. 关键要素

### 核心契约 / 类型
- `TeacherProfile`、`Student`、`Course`、`ScheduleSlot`（`status: 'scheduled' | 'staged' | 'conflict'`）、`Contact`（见 [`Shared/Types.ts`](`../Shared/Types.ts`)）
- `EasySchedApi` 接口形状（见 [`Shared/Ipc.ts`](`../Shared/Ipc.ts`)）

> 完整契约定义见 [`Shared/Types.ts`](`../Shared/Types.ts`) 与 [`Shared/Ipc.ts`](`../Shared/Ipc.ts`)（冻结，不得擅改）。

### 关键组件（v1.0.0）

| 组件 | 路径 | 职责 |
|---|---|---|
| `MainSchedule` | `Views/MainSchedule/MainSchedule.tsx` | 主界面：日历 + 暂存区 + 删除区 + 徽标；持有冲突焦点状态与拖拽调度 |
| `EventCalendarView` | `Components/EventCalendarView/EventCalendarView.tsx` | `@event-calendar/core` 函数式 API 封装；工作时段约束、卡片渲染、点击/拖拽/resize 转发 |
| `StagingTray` | `Components/StagingTray/StagingTray.tsx` | 暂存区：冲突卡逐张渲染 + 普通卡按学生分组堆叠 `×N` |
| `ConflictBadge` | `Components/ConflictBadge/ConflictBadge.tsx` | 右上角冲突徽标：计数 + ‹ › 导航 + 放弃 / 全部放弃 |
| `DeleteZone` | `Components/DeleteZone/DeleteZone.tsx` | 删除区（含 5s 撤销） |
| `DragConflictDialog` | `Components/DragConflictDialog/DragConflictDialog.tsx` | 拖拽落定硬冲突提示 |
| `StagedDeleteDialog` | `Components/StagedDeleteDialog/StagedDeleteDialog.tsx` | 堆叠卡批量删除数量询问 |
| `StudentDetail` | `Components/StudentDetail/StudentDetail.tsx` | 学生详情弹窗（含「点击卡片」顶部本节课程面板） |
| `StudentPicker` | `Components/StudentPicker/StudentPicker.tsx` | 学生姓名联想下拉（NewCourse / AddSingleLesson 共用） |
| `MiniCalendar` | `Components/MiniCalendar/MiniCalendar.tsx` | 小日历，点选联动日历切日期 |
| `Preferences` | `Components/Preferences/Preferences.tsx` | 偏好设置弹窗 |
| `NewCourse` | `Views/NewCourse/NewCourse.tsx` | 新建课程向导（含排课调用 + 冲突卡入暂存） |
| `AddSingleLesson` | `Views/AddSingleLesson/AddSingleLesson.tsx` | 新增单节课程：直接生成一张暂存卡（不经排课引擎） |
| `Onboarding` | `Views/Onboarding/Onboarding.tsx` | 首次启动引导（教师配置） |

### 关键 Lib（多为可单测纯函数）

| Lib | 路径 | 职责 |
|---|---|---|
| `Ipc.ts` | `Lib/Ipc.ts` | `window.easysched` 封装 + 浏览器调试 mock |
| `Export.ts` | `Lib/Export.ts` | CSV / 图片导出 |
| `SlotToEvent.ts` | `Lib/SlotToEvent.ts` | `ScheduleSlot` → event-calendar `EcEvent`；学生调色板；时长格式化 |
| `StagingGroup.ts` | `Lib/StagingGroup.ts` | 暂存卡按学生分组堆叠纯函数（`group_slots_by_student`） |
| `StudentFilter.ts` | `Lib/StudentFilter.ts` | 学生姓名子串过滤纯函数（`filter_students_by_name`） |
| `ScheduleSummary.ts` | `Lib/ScheduleSummary.ts` | 已排课时合并展示摘要（day / weekly / dates 三种行）+ 周规律识别 |
| `ConflictMessage.ts` | `Lib/ConflictMessage.ts` | 冲突原因中文文案 |
| `Time.ts` | `Lib/Time.ts` | 日期/时间工具（含 `date_to_slot_parts`） |
| `Defaults.ts` | `Lib/Defaults.ts` | 默认值（课程时长、工作时段、休息时段等） |

### 消费的下游接口
纯消费型模块，IPC 通道经 `window.easysched` 调用。下表核对自 `Renderer/Store/Store.ts` + `Views/NewCourse/NewCourse.tsx` + `Views/AddSingleLesson/AddSingleLesson.tsx`：

| IPC 通道 | 调用点 | 用途 |
|---|---|---|
| `teacher_load` | `Store.ts: data_load()` | 启动时加载教师配置 |
| `teacher_save` | `Store.ts: teacher_save_and_load()` | 保存教师配置 |
| `student_list` | `Store.ts: data_load()` | 加载学生列表 |
| `student_save` | `NewCourse.tsx: handle_save_success()` / `AddSingleLesson.tsx: handle_submit()` | 保存新学生 |
| `student_delete` | （当前未调用） | IPC 已定义，renderer 尚未消费 |
| `course_list` | `Store.ts: data_load()` | 加载课程列表 |
| `course_save` | `NewCourse.tsx: handle_save_success()` / `AddSingleLesson.tsx: handle_submit()` | 保存新课程 |
| `course_delete` | （当前未调用） | IPC 已定义，renderer 尚未消费 |
| `slot_list` | `Store.ts: data_load()` | 加载排课实例 |
| `slot_save` | `Store.ts: slot_save()` / `staged_to_slot()`（由 `MainSchedule` 拖拽落定、撤销删除调用） | 保存单卡片 |
| `slot_save_many` | `NewCourse.tsx: handle_save_success()` | 批量保存排课结果 |
| `slot_delete` | `Store.ts: slot_delete()` / `slot_to_staged()` / `staged_to_slot()` | 删除单卡片 / 移入暂存 / 暂存回网格的前置删除 |
| `staged_list` | `Store.ts: data_load()` | 加载暂存区 |
| `staged_save_many` | `Store.ts: staged_save_many()`（由 `NewCourse.handle_stage` / `AddSingleLesson.handle_submit` / `slot_to_staged` 触发） | 存入暂存区（含冲突卡入暂存） |
| `staged_delete` | `Store.ts: staged_delete()`（由 `MainSchedule.abandon_active` / `abandon_all` / `confirm_staged_delete` / 暂存卡拖入删除区 / `staged_to_slot` 触发） | 删除暂存卡片（含放弃冲突卡） |
| `schedule_run` | `NewCourse.tsx: handle_submit()`（第 203 行） | 调用排课引擎 |

### Store 视图状态 / action 新增（v1.0.0）
- `selected_slot_id: string | null`：被点击的卡片 ID，供 `StudentDetail` 顶部「本节课程」面板使用
- `set_selected_slot_id(id)`：配套 setter
- `staged_to_slot(id, patch)`：暂存卡拖回网格落定的 Store action（先 `staged_delete` 再 `slot_save`，双 IPC 串行）

### 依赖的其他模块
- **Shared**：类型契约（`Types.ts`）、IPC 通道签名（`Ipc.ts`）、纯函数（`ScheduleLogic.ts` 的 `overlap_detect`、`time_to_minutes`、`minutes_to_time`、`date_weekday` 等）
- **Electron/Preload**：经 preload 桥（`window.easysched`）间接依赖主进程

---

## 5. 文档索引

| 文档 | 路径 | 说明 |
|---|---|---|
| 渲染进程概览 | `../Docs/models/renderer/overview.md` | 组件清单 / 数据流 / v1.0.0 功能说明 |
| 需求总览 | `../Docs/排课系统.md` | 排课目标与输入要求 |
| 业务流程 | `../Docs/排课系统-流程图.md` | 启动 / 新建课程 / 冲突处理流程 |
| 共享契约 | `../Shared/Types.ts`、`../Shared/Ipc.ts` | 主 / 渲染共享类型与 IPC 通道 |
| 根规范 | `../CLAUDE.md` | 统一命名 / 进程边界 / MVP 约束 |

---

## 6. 与根规范的关系

- 遵守根 [`CLAUDE.md`](`../CLAUDE.md`) 的「命名规范」与「进程边界」「MVP 约束」。
- 本文件的 RS-x 红线是**模块特有**补充，不覆写根规范。
- 命名 / 全局约束 / 技术栈若有冲突，以根 CLAUDE.md 为准并修正本文件。

---

*最后更新：2026-07-17（v1.0.0 发布；由 module-claude-md skill 维护）*
