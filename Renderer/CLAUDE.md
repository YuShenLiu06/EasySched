# 渲染进程 · 模块 CLAUDE.md

> 本文件由 `module-claude-md` skill 生成 / 维护，**禁止手写**。
> 全局统一规范见根 [`CLAUDE.md`](`../CLAUDE.md`)；本模块详情见其代码与共享契约。

---

## 1. 模块定位

渲染进程——UI、拖拽微调、状态管理、CSV / 图片导出；**不直接读写文件**，所有持久化与排课经 `window.easysched.*` → IPC → 主进程。

> 主信息源：[`Renderer/Lib/Ipc.ts`](`../Renderer/Lib/Ipc.ts`) —— 消费的下游接口边界（preload 桥）

---

## 2. 职责边界

| 管 | 不管 |
|---|---|
| UI 渲染（React 组件） | 文件读写（交主进程） |
| 拖拽交互（@dnd-kit/core） | 排课引擎（交主进程） |
| 状态管理（zustand Store） | 持久化存储（交主进程） |
| 实时冲突高亮（复用 Shared 纯函数） | 直接调用 fs / ipcRenderer / Node API |
| CSV / 图片导出（浏览器 Blob 下载） | 类型定义（见 Shared/Types.ts） |

---

## 3. 雷点·红线（模块特有）

> 全局性约束见根 `CLAUDE.md`（「进程边界」「MVP 约束」「命名规范」等章节，无统一编号）。此处只列**本模块特有**或对本模块**特别需要强调**的约束。

| # | 红线 | 说明 |
|---|---|---|
| **RS-1** | 严禁直连 fs / ipcRenderer / Node API | 遵守根 CLAUDE.md「进程边界」：renderer 不直接读写文件；所有持久化一律经 `window.easysched.*` → IPC → 主进程（桥接见 `Electron/Preload.ts`）。 |
| **RS-2** | Store 是非权威快照，写入须「先 await IPC 再更新本地状态」 | Store 状态仅是本地缓存，写入顺序错误会导致 UI 与磁盘不一致；正确流程：`await ipc.xxx_save()` → `set({ ... })`。 |
| **RS-3** | 拖拽冲突检测须直接复用 `Shared/ScheduleLogic` 纯函数 | 禁止在 Renderer 复制实现冲突检测逻辑；统一导入 `conflict_detect` 等纯函数（见 `WeekGrid.tsx`）。 |
| **RS-4** | CSS 仅基础布局 + 必要反馈，不引入 Tailwind / UI 库 | 遵守根 CLAUDE.md「MVP 约束」：不额外美化前端；UI 仅基础布局 + 必要交互反馈（如冲突红框）。 |
| **RS-5** | 新建课程成功后用 `window.location.reload()` 全量刷新（当前实现，待重构） | 当前 `NewCourse.tsx` 在保存成功后调用 `window.location.reload()`（第202、243行），与 Store 增量更新范式不一致；**待重构为状态刷新**。 |

---

## 4. 关键要素

### 核心契约 / 类型
- `TeacherProfile`、`Student`、`Course`、`ScheduleSlot`、`ConflictReason`（见 [`Shared/Types.ts`](`../Shared/Types.ts`)）
- `EasySchedApi` 接口形状（见 [`Shared/Ipc.ts`](`../Shared/Ipc.ts`)）

> 完整契约定义见 [`Shared/Types.ts`](`../Shared/Types.ts`) 与 [`Shared/Ipc.ts`](`../Shared/Ipc.ts`)（冻结，不得擅改）。

### 消费的下游接口
纯消费型模块，列出消费的 IPC 接口：

| IPC 通道 | 调用点 | 用途 |
|---|---|---|
| `teacher_load` | `Store.ts: data_load()` | 启动时加载教师配置 |
| `teacher_save` | `Store.ts: teacher_save_and_load()` | 保存教师配置 |
| `student_list` | `Store.ts: data_load()` | 加载学生列表 |
| `student_save` | `NewCourse.tsx: handle_save_success()` | 保存新学生 |
| `student_delete` | （待确认） | 删除学生 |
| `course_list` | `Store.ts: data_load()` | 加载课程列表 |
| `course_save` | `NewCourse.tsx: handle_save_success()` | 保存新课程 |
| `course_delete` | （待确认） | 删除课程 |
| `slot_list` | `Store.ts: data_load()` | 加载排课实例 |
| `slot_save` | `WeekGrid.tsx: handle_drag_end()` | 拖拽保存单卡片 |
| `slot_save_many` | `NewCourse.tsx: handle_save_success()` | 批量保存排课结果 |
| `slot_delete` | `Store.ts: slot_to_staged()` | 移入暂存区前删除 |
| `staged_list` | `Store.ts: data_load()` | 加载暂存区 |
| `staged_save_many` | `NewCourse.tsx: handle_stage()` | 存入暂存区 |
| `staged_delete` | `Store.ts: staged_delete()` | 删除暂存卡片 |
| `schedule_run` | `NewCourse.tsx: handle_submit()` | 调用排课引擎 |

### 依赖的其他模块
- **Shared**：类型契约（`Types.ts`）、IPC 通道签名（`Ipc.ts`）、纯函数（`ScheduleLogic.ts` 的 `conflict_detect`、`time_to_minutes` 等）
- **Electron/Preload**：经 preload 桥（`window.easysched`）间接依赖主进程

---

## 5. 文档索引

| 文档 | 路径 | 说明 |
|---|---|---|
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

*最后更新：2026-07-16（由 module-claude-md skill 维护）*
