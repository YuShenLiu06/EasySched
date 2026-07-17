# Renderer（渲染进程）模块概览

> EasySched 排课系统——渲染进程开发文档
> 当前版本：**v1.0.0**（2026-07-17 发布）

---

## 1. 模块定位与进程边界

**定位**：渲染进程负责 UI 展示、用户交互、状态管理与客户端导出；**不直接读写文件**，所有持久化与排课计算经 `window.easysched.*` → IPC → 主进程。

**进程边界**：
- ✅ **管**：React 组件渲染、拖拽交互（@event-calendar 周课表 + 原生 HTML5 拖放）、zustand 状态管理、冲突卡分流渲染 + 网格背景事件标红、CSV / 图片导出（浏览器 Blob 下载）
- ❌ **不管**：文件读写、排课引擎计算、持久化存储——这些职责全部在主进程（Electron/）

**技术栈**：
- 框架：React + TypeScript + Vite（electron-vite 集成）
- 状态：zustand
- 周课表：`@event-calendar/core`（函数式 API，无内置 React 组件，需手动转发 pointerdown/click）
- 拖拽：原生 HTML5 拖放（暂存↔网格方向）
- 样式：基础 CSS（MVP 不引入 Tailwind / UI 库）
- 构建：electron-vite

---

## 2. 内部结构

```
Renderer/
├── App.tsx                    # 入口组件，根据 view 状态路由 Onboarding / MainSchedule
├── Main.tsx                   # React DOM 入口
├── Store/
│   └── Store.ts               # zustand 全局状态（数据 + 视图状态 + 操作方法）
├── Lib/
│   ├── Ipc.ts                 # IPC 客户端（含浏览器调试 mock）
│   ├── Export.ts              # CSV / 图片导出
│   ├── SlotToEvent.ts         # ScheduleSlot → event-calendar 事件；学生调色板
│   ├── StagingGroup.ts        # 暂存卡按学生分组堆叠纯函数
│   ├── StudentFilter.ts       # 学生姓名子串过滤纯函数
│   ├── ScheduleSummary.ts     # 已排课时合并展示摘要（day/weekly/dates）
│   ├── ConflictMessage.ts     # 冲突原因中文文案
│   ├── Time.ts                # 日期/时间工具（含 date_to_slot_parts）
│   └── Defaults.ts            # 默认值（课程时长 / 工作时段 / 休息时段）
├── Components/                # 可复用 UI 组件
│   ├── EventCalendarView/     # @event-calendar 周课表封装（拖拽核心）
│   ├── StagingTray/           # 暂存区抽屉（冲突卡分流 + 普通卡堆叠）
│   ├── ConflictBadge/         # 右上角冲突徽标（计数 + ‹› 导航 + 放弃）
│   ├── DeleteZone/            # 删除区（含 5s 撤销）
│   ├── DragConflictDialog/    # 拖拽硬冲突提示
│   ├── StagedDeleteDialog/    # 暂存卡批量删除数量询问
│   ├── StudentDetail/         # 学生详情弹窗（含点击卡片本节课程面板）
│   ├── StudentPicker/         # 学生姓名联想下拉
│   ├── MiniCalendar/          # 小日历（联动切日期）
│   ├── Preferences/           # 偏好设置弹窗
│   └── ConflictDialog/        # 旧版保留（DragConflictDialog 已替代其拖拽场景）
└── Views/                     # 页面级视图
    ├── Onboarding/            # 引导页（首次设置教师配置）
    ├── NewCourse/             # 新建课程弹窗（调排课引擎）
    ├── AddSingleLesson/       # 新增单节课程（直接出暂存卡，不调引擎）
    └── MainSchedule/          # 主界面（周课表 + 暂存 + 删除 + 徽标）
```

### 各目录职责

| 目录 | 职责 | 关键文件 |
|---|---|---|
| `Store/` | zustand 全局状态管理 | `Store.ts` |
| `Lib/` | 工具函数库（多为可单测纯函数） | `Ipc.ts`、`SlotToEvent.ts`、`StagingGroup.ts`、`StudentFilter.ts`、`ScheduleSummary.ts` |
| `Components/` | 可复用 UI 组件 | `EventCalendarView.tsx`（周课表）、`StagingTray.tsx`（暂存区分流堆叠）、`ConflictBadge.tsx`（徽标） |
| `Views/` | 页面级视图组件 | `Onboarding.tsx`、`NewCourse.tsx`、`AddSingleLesson.tsx`、`MainSchedule.tsx` |

---

## 3. 状态管理（zustand Store）

Store 形态见 `Renderer/Store/Store.ts`：

### 数据状态
```typescript
interface DataState {
  teacher: TeacherProfile | null          // 教师配置
  student_list: Student[]                // 学生列表
  course_list: Course[]                  // 课程列表
  slot_list: ScheduleSlot[]             // 已排课卡片（status='scheduled'）
  staged_list: ScheduleSlot[]           // 暂存区卡片（含 'staged' 与 'conflict' 两种 status）
}
```

### 视图状态
```typescript
interface ViewState {
  view: 'onboarding' | 'main'           // 当前页面
  new_course_open: boolean              // 新建课程弹窗开关
  current_week_start: string            // 当前周一日期（YYYY-MM-DD）
  selected_student_id: string | null    // 当前选中的学生 ID（详情弹窗）
  selected_slot_id: string | null       // v1.0.0：被点击的卡片 ID（详情弹窗顶部"本节课程"）
}
```

### 操作方法
```typescript
interface Actions {
  data_load: () => Promise<void>                        // 启动并发拉取所有数据
  teacher_save_and_load: (profile) => Promise<void>    // 保存教师配置并重载
  current_week_shift: (delta_weeks: number) => void    // 周切换（偏移周数）
  slot_save: (slot) => Promise<void>                   // 保存单卡片
  slot_delete: (id) => Promise<void>                   // 删除单卡片
  slot_to_staged: (id) => Promise<void>               // 已排卡片移入暂存区
  staged_to_slot: (id, patch) => Promise<void>        // v1.0.0：暂存卡移回网格落定
  staged_save_many: (slots) => Promise<void>          // 批量新增暂存卡
  staged_delete: (id) => Promise<void>                // 删除暂存卡片（含放弃冲突卡）
  set_new_course_open: (open) => void                  // 设置弹窗开关
  set_selected_student_id: (id) => void                // 设置选中学生
  set_selected_slot_id: (id) => void                   // v1.0.0：设置点击的卡片
}
```

**重要约束**（RS-2）：Store 是**非权威快照**，写入顺序必须「先 await IPC 再更新本地状态」。涉及双 IPC 的 action（如 `slot_to_staged` / `staged_to_slot`）须按顺序串行 await 再统一 `set`，避免中间态被 React 渲染：
```typescript
// staged_to_slot：先删暂存再存已排，最后一次 set 更新两份列表
await ipc.staged_delete(id)
const saved = await ipc.slot_save({ ...slot, ...patch, status: 'scheduled' })
set({ staged_list: staged_list.filter(...), slot_list: [...slot_list, saved] })
```

---

## 4. IPC 消费

渲染进程通过 `window.easysched`（经 `Electron/Preload.ts` contextBridge 暴露）调用主进程。

### 调用点表（核对自 `Store.ts` + `NewCourse.tsx` + `AddSingleLesson.tsx`）

| IPC 通道 | 调用位置 | 用途 |
|---|---|---|
| `teacher_load` | `Store.ts: data_load()` | 启动时加载教师配置 |
| `teacher_save` | `Store.ts: teacher_save_and_load()` | 保存教师配置 |
| `student_list` | `Store.ts: data_load()` | 加载学生列表 |
| `student_save` | `NewCourse.tsx: handle_save_success()` / `AddSingleLesson.tsx: handle_submit()` | 保存新学生 |
| `course_list` | `Store.ts: data_load()` | 加载课程列表 |
| `course_save` | `NewCourse.tsx: handle_save_success()` / `AddSingleLesson.tsx: handle_submit()` | 保存新课程 |
| `slot_list` | `Store.ts: data_load()` | 加载排课实例 |
| `slot_save` | `Store.ts: slot_save()` / `staged_to_slot()` | 保存单卡片（拖拽落定 / 撤销删除 / 暂存回网格） |
| `slot_save_many` | `NewCourse.tsx: handle_save_success()` | 批量保存排课结果 |
| `slot_delete` | `Store.ts: slot_delete()` / `slot_to_staged()` / `staged_to_slot()` | 删除单卡片 / 移入暂存 / 暂存回网格前置删除 |
| `staged_list` | `Store.ts: data_load()` | 加载暂存区 |
| `staged_save_many` | `Store.ts: staged_save_many()`（由 NewCourse / AddSingleLesson / `slot_to_staged` 触发） | 存入暂存区（含冲突卡入暂存） |
| `staged_delete` | `Store.ts: staged_delete()`（由 `MainSchedule` 放弃冲突 / 批量删 / 暂存回网格触发） | 删除暂存卡片 |
| `schedule_run` | `NewCourse.tsx: handle_submit()`（第 203 行） | 调用排课引擎 |
| `student_delete` / `course_delete` | （未调用） | IPC 已定义，renderer 尚未消费 |

完整接口定义见 [`Shared/Ipc.ts`](`../../Shared/Ipc.ts`)。

**类型不一致**（待确认）：`Shared/Ipc.ts` 声明 `schedule_run(): Promise<ScheduleResult>`，但 `Electron/Preload.ts:28` 实际暴露为 `Promise<unknown>`。

---

## 5. v1.0.0 新功能

### 5.1 冲突处理 UX（核心）

排课引擎（`Greedy`）排不下的时段由 `NewCourse.handle_stage` 写入 `staged_list`，卡片 `status='conflict'`。冲突卡有两条解决路径：

1. **网格原位标红 + 徽标导航**：`MainSchedule.events` 把冲突卡的尝试时段构造为 `display:'background'` 的背景事件（按 `date|start|end` 去重，每格只渲染一个），焦点冲突挂 `ec-bg-event--active` 类（加粗+脉冲）。右上角 `ConflictBadge` 提供 ‹ › 切换 + `StagingTray.scrollIntoView` 自动定位到对应红框卡 + 「放弃 / 全部放弃」按钮。
2. **拖回网格合法空位合并**：从暂存区拖冲突卡到日历空格 → `MainSchedule.on_calendar_drop` → `check_conflict`（`overlap_detect` 硬冲突）→ `staged_to_slot` 落定为 `status='scheduled'`。

**关键约束**：
- **RS-6**：`StagingTray` 必须按 `status==='conflict'` 分流，冲突卡逐张渲染（红框 + `data-conflict-id`），绝不参与普通卡的 `group_slots_by_student` 堆叠——否则红框定位、徽标 `scrollIntoView`、计数都会失效。
- **RS-7**：`MainSchedule.handle_drop_staged` / `confirm_staged_delete` 统计同学生堆叠数时用 `s.status !== 'conflict'` 过滤；批量删除永远只针对普通卡，冲突卡走「放弃」或「拖回合并」。
- **RS-8**：网格冲突标红必须用 `display:'background'` 背景事件；`EventCalendarView.render_card` 对无 `extendedProps.slot` 的事件早退返回 `{ html: '' }`，避免与同格真实卡片叠出文字重影。

### 5.2 暂存区分组堆叠（`StagingTray` + `StagingGroup`）

`StagingTray.tsx` 两类卡分流：
- **冲突卡**：`staged_slots.filter(s => s.status === 'conflict')`，逐张渲染红框；`active_conflict_id` 匹配项挂 `is-active` 高亮；列表 `<ul>` 上挂 `ref`，激活时 `scrollIntoView({ block: 'nearest' })`。
- **普通卡**：`staged_slots.filter(s => s.status !== 'conflict')` → `group_slots_by_student` 按学生堆叠，单组只展示代表卡（`slots[0]`）+ `×N` 徽标；拖拽取代表卡（`e.dataTransfer.setData('text/plain', rep.id)`），落到网格只落一张，落到删除区按数量批量删。

### 5.3 新增单节课程（`AddSingleLesson`）

工具栏「新增单节」按钮打开模态：选学生（`StudentPicker`）+ 设时长 → 直接生成一张 `status='staged'` 的暂存卡，**不走贪心排课引擎**。流程：
```
StudentPicker 选学生 → handle_submit →
ipc.student_save（仅新学生） → ipc.course_save →
staged_save_many([slot]) → data_load()（刷新姓名落盘）→ on_close
```
**与 NewCourse 的差异**：增量刷新（无 `window.location.reload`），不调用 `schedule_run`，单卡直接入暂存。

### 5.4 学生筛选（`StudentPicker` + `StudentFilter`）

- `StudentPicker.tsx`：受控姓名联想下拉，复用于 `NewCourse` / `AddSingleLesson`。输入即筛选，↑↓Enter 键盘导航，点击列表项带入已选学生（`selected_id`）；文本与已选学生姓名不一致时清空 `selected_id`（视为新建）。
- `StudentFilter.ts: filter_students_by_name`：大小写不敏感 + 去首尾空格子串匹配纯函数。空查询返回全部学生新数组（保持不可变，不返回原引用）。

### 5.5 点击课程卡片 → 学生详情

`EventCalendarView` 暴露 `on_event_click(slot)` 回调（经 pointerdown→pointerup 位移守卫 `CLICK_MOVE_THRESHOLD=5` 区分点击 / 拖拽，避免拖拽尾迹误触）。`MainSchedule` 收到后同时 `set_selected_slot_id` + `set_selected_student_id` → `StudentDetail` 弹窗顶部多出「本节课程」面板，展示该卡片对应的课程信息（总课时、已排 / 应排节数、备注）；下方仍展示该学生的所有已排课程，由 `ScheduleSummary.summarize_schedule` 合并展示（day / weekly / dates 三种行）。

---

## 6. 数据流（端到端）

### 启动
```
App.tsx → Store.data_load() →
并发 ipc.{teacher_load, student_list, course_list, slot_list, staged_list} →
set({ ... }) → view = teacher ? 'main' : 'onboarding'
```

### 新建课程（调排课引擎）
```
NewCourse 表单 → handle_submit →
ipc.schedule_run({ teacher, student, course }) →
新学生: ipc.student_save / ipc.course_save →
有排课结果: ipc.slot_save_many(scheduled) →
有冲突: ipc.staged_save_many(conflict_slots) →
window.location.reload()（待重构为增量；见 RS-5）
```

### 新增单节（不调引擎）
```
AddSingleLesson 表单 → handle_submit →
（新学生）ipc.student_save → ipc.course_save →
Store.staged_save_many([slot]) → Store.data_load() → on_close
```

### 拖拽落定（MainSchedule 调度）
```
网格→网格: @event-calendar on_event_drop → check_conflict → Store.slot_save
网格→暂存: elementFromPoint 命中 [data-staging-tray] → Store.slot_to_staged
网格→删除: elementFromPoint 命中 [data-delete-zone] → Store.slot_delete（含 5s 撤销）
暂存→网格: HTML5 onDrop → ec.date_from_point → check_conflict → Store.staged_to_slot
暂存→删除: DeleteZone on_drop_staged → 冲突卡直删 / 单卡直删 / 堆叠弹 StagedDeleteDialog
```

### 冲突解决
```
徽标放弃: ConflictBadge.on_abandon → Store.staged_delete(active_id)
徽标全部放弃: ConflictBadge.on_abandon_all → 遍历 staged_delete（串行 await）
拖回网格合并: 见"暂存→网格"路径 → status 改 'scheduled'
```

### 点击卡片 → 详情
```
EventCalendarView eventClick → 位移 < 5px → callbacks.on_event_click(slot) →
MainSchedule: set_selected_slot_id + set_selected_student_id →
StudentDetail 弹窗（顶部"本节课程" + 已排课程摘要）
```

---

## 7. 拖拽与硬冲突检测

拖拽调度集中在 `Views/MainSchedule/MainSchedule.tsx`，网格本身由 `EventCalendarView` 渲染。

### 拖拽方向
- **网格→网格 / resize**：由 `@event-calendar` 原生处理，落定经 `on_event_drop` / `on_event_resize` 回调。
- **网格→暂存区 / 网格→删除区**：`on_event_drop` 用 `document.elementFromPoint(...).closest('[data-staging-tray] | [data-delete-zone]')` 命中判定，命中即 `info.revert()` 并改走 `slot_to_staged` / `delete_slot`。
- **暂存→网格**：暂存卡用原生 HTML5 `draggable`（`StagingTray` 内 `<li draggable>`），网格容器 `onDrop` 经 `EventCalendarView.date_from_point(x,y)` 算目标时段 → 硬冲突检测 → `staged_to_slot`。

### 硬冲突检测（仅时间重叠）
```typescript
// MainSchedule.tsx: check_conflict
const reason = overlap_detect(
  { date, start, end, student_id },
  slot_list.filter(s => s.id !== target.id)
)
```
**只拦硬冲突**（时间重叠）；软约束（休息 / 工作日 / 每日一次等）不在此拦截，人工可覆盖、不报警（排课引擎侧仍用 `conflict_detect` 规避）。

**重要约束**（RS-3）：禁止在 Renderer 复制实现冲突检测逻辑；统一导入 `Shared/ScheduleLogic` 的 `overlap_detect` / `time_to_minutes` 等纯函数。

---

## 8. 导出（CSV / 图片）

导出实现在 `Lib/Export.ts`：

### CSV 导出
```typescript
csv_export(slots: ScheduleSlot[], students: Student[]): void
```
- 构建 CSV 内容（表头 + 数据行）
- 添加 BOM（`﻿`）支持 Excel 正确显示中文
- 创建 Blob 触发浏览器下载

### 图片导出
```typescript
image_export(element: HTMLElement): Promise<void>
```
- 动态导入 `html2canvas`
- 截图 DOM 元素
- 转换为 Blob 触发下载

### 调用点
- `MainSchedule.tsx: handle_csv_export()` → 工具栏「导出 CSV」按钮（按 `current_date` 锚点周筛选 `status='scheduled'` 卡片）
- `MainSchedule.tsx: handle_image_export()` → 工具栏「导出图片」按钮（截图 `.app-calendar` 元素）

---

## 9. 开发要点

### 新增视图 / 组件
1. 在 `Views/` 或 `Components/` 创建新文件夹（PascalCase）
2. 组件名用大驼峰（视为"类"）
3. 自定义 Hook 保留 `use` 前缀：`use_schedule`、`use_store`

### 新增 Store 字段
1. 编辑 `Store.ts: StoreState` 接口
2. 在 `create<StoreState>` 初始状态添加默认值
3. 若需 IPC 调用，遵守「先 await 再 set」顺序；双 IPC 须串行 await 再统一 `set`

### 新增 IPC 调用
1. **确认接口已存在**：检查 `Shared/Ipc.ts` 的 `IPC` 常量与 `EasySchedApi` 接口
2. **调用方式**：`await ipc.xxx_method(args)`（见 `Lib/Ipc.ts` 导出的 `ipc` 实例）
3. **类型安全**：`Shared/Ipc.ts` 已冻结，不得擅改；接口不足时回到主导者统一修订

---

## 10. 雷点 / 红线

| # | 红线 | 说明 |
|---|---|---|
| **RS-1** | 严禁直连 fs / ipcRenderer / Node API | 所有持久化一律经 `window.easysched.*` → IPC → 主进程 |
| **RS-2** | Store 是非权威快照，写入须「先 await IPC 再更新本地状态」 | 双 IPC action（`slot_to_staged` / `staged_to_slot`）须串行 await 再统一 set；错误顺序会导致 UI 与磁盘不一致 |
| **RS-3** | 拖拽硬冲突检测须直接复用 `Shared/ScheduleLogic.overlap_detect` | 禁止在 Renderer 复制实现 |
| **RS-4** | CSS 仅基础布局 + 必要反馈，不引入 Tailwind / UI 库 | 遵守 MVP 约束，功能优先 |
| **RS-5** | `NewCourse` 成功后用 `window.location.reload()` 全量刷新（待重构） | `NewCourse.tsx:241,282`；与 Store 增量范式不一致。`AddSingleLesson` 已做对的事（增量刷新） |
| **RS-6** | 暂存区按 `status` 分流渲染，冲突卡绝不参与普通卡堆叠 | `StagingTray.tsx` 必须先 `filter status==='conflict'` 再分组；混堆会让红框定位 / `scrollIntoView` / 徽标计数全部失效 |
| **RS-7** | 暂存卡批量删除 / 计数必须排除冲突卡 | `MainSchedule.handle_drop_staged` / `confirm_staged_delete` 用 `s.status !== 'conflict'` 过滤；冲突卡解决路径是徽标「放弃」或拖回网格「合并」 |
| **RS-8** | 网格冲突标红必须用 `display:'background'` 背景事件 | 禁止折叠成前景卡片；`render_card` 对无 `extendedProps.slot` 的事件早退返回 `{ html: '' }`，避免与同格真实卡片叠出文字重影 |

---

## 11. 依赖

### 共享契约（Shared/）
- `Types.ts`：核心类型定义（含 `ScheduleSlot.status: 'scheduled' | 'staged' | 'conflict'`）
- `Ipc.ts`：IPC 通道名与渲染端 API 形状
- `ScheduleLogic.ts`：纯函数（`overlap_detect`、`time_to_minutes`、`minutes_to_time`、`date_weekday` 等）

### 主进程桥接（Electron/）
- `Preload.ts`：通过 `contextBridge` 暴露 `window.easysched` API
- 渲染进程**不直接**引入主进程代码

### 外部依赖
- `zustand`：状态管理
- `@event-calendar/core`：周课表（函数式 API，TimeGrid + Interaction 插件）
- `html2canvas`：图片导出（动态导入）

---

## 12. 已知问题 / 待确认

| 问题 | 详情 | 优先级 |
|---|---|---|
| `window.location.reload()` 全量刷新 | `NewCourse.tsx:241,282` 保存成功后调用全量刷新，与 Store 增量范式不一致；`AddSingleLesson` 已做对的事 | 中 |
| `schedule_run` 类型不一致 | `Shared/Ipc.ts` 声明 `Promise<ScheduleResult>`，但 `Electron/Preload.ts:28` 暴露为 `Promise<unknown>` | 低 |
| `student_delete` / `course_delete` 未调用 | IPC 通道已定义，renderer 当前未消费 | 低 |

---

*本文档随 `Renderer/CLAUDE.md` 同步维护，最后更新：2026-07-17（v1.0.0）*
