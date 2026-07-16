# 用 ScheduleLab 替换 EasySched 前端（保留后端 + 复用 Store）

> 迁移续作计划。换机后读本文件即可继续，不必重新摸索。
> 源实验：`Experiments/ScheduleLab/`（submodule，**只读复制源，禁止修改**）。

---

## 0. 当前进度（截至中断时）

### ✅ 已完成
- **T1 依赖基建**：
  - `package.json`：加 `@event-calendar/core@4.7.1`、`patch-package`(devDep)、`postinstall` 脚本；移除 `@dnd-kit/core`。
  - 复制补丁 `Experiments/ScheduleLab/patches/@event-calendar+core+4.7.1.patch` → 项目根 `patches/`。
  - `npm install` 已成功（exit 0），`postinstall` 已应用补丁，`package-lock.json` 已更新。
- **T2 核心组件（部分）**：
  - `Renderer/Lib/Time.ts`（`date_to_slot_parts`，ScheduleLab 特有）
  - `Renderer/Lib/SlotToEvent.ts`（`EcEvent`/`student_color` 动态调色板/`format_duration`/`slot_to_event`/`slots_to_events`，类型从 `@shared/Types`）
  - `Renderer/Components/EventCalendarView/ec.d.ts`（库无 .d.ts 兜底）
  - 样式：`Experiments/ScheduleLab/src/styles.css` → `Renderer/Views/MainSchedule/MainSchedule.css`；`ConflictDialog.css` → `Components/ConflictDialog/ConflictDialog.css`
- **清理**：删除 `Components/WeekGrid/`、`Components/CourseCard/`（dnd-kit 那套）、旧 `MiniCalendar.css`、旧 `StagingTray.css`。

### ⬜ 待完成（构建当前不可用，优先做这些）
- **T2 剩余**：把 `Experiments/ScheduleLab/src/EventCalendarView.tsx` 复制到 `Components/EventCalendarView/EventCalendarView.tsx`，改 2 处 import：`time_to_minutes` → `@shared/ScheduleLogic`，`ScheduleSlot` → `@shared/Types`。其余（pointerdown 委托/动态 slotHeight/dragConstraint）**原样保留**。
- **T3 子组件**：复制适配 `MiniCalendar.tsx`/`StagingTray.tsx`/`DeleteZone.tsx` 到对应 `Components/` 目录，改 import：`./Types` → `@shared/Types` + `@renderer/Lib/Time`（date_to_slot_parts）；`STUDENT_COLORS[id] ?? '#2C5F8D'` → `student_color(id)`（from `@renderer/Lib/SlotToEvent`）。`ConflictDialog.tsx` 不依赖 Types，直接复制。
- **T4 主界面重写**（**当前 `MainSchedule.tsx` 还是旧版，引用已删的 WeekGrid，必须重写**）：见下文「核心改造」。
- **T4 入口**：`Main.tsx` 去掉 `<StrictMode>`；`index.html` 合并 Google Fonts `<link>` + 放宽 CSP（见「样式与字体」）。
- **验证**：`npm run typecheck` / `npm test` / `npm run build` / `npm run dev` 真实鼠标手测。

### 🔴 续作第一步
重写 `Renderer/Views/MainSchedule/MainSchedule.tsx`（当前它 import 已删除的 `WeekGrid`，是构建失败的根因）。重写时参照 `Experiments/ScheduleLab/src/App.tsx` 的全部交互逻辑，数据源换 Store、回写换 Store action、冲突检测换 `conflict_detect`（详见下文）。

---

## 1. Context（为什么做）

主项目前端核心痛点是**周课表拖拽**：`@dnd-kit/core` 手搓吸附/约束**两轮重写均失败**（见 `Docs/交接-周课表拖拽迁移.md`）。在 `Experiments/ScheduleLab/` 用 `@event-calendar/core` 重做了整套交互并已用真实浏览器验证通过。本次把它迁移回主项目作为新主界面，保留现有引导/新建课程/学生详情/导出/Store/IPC。

## 2. 已确认决策
1. **范围 = 方案 A**：ScheduleLab 作为新主界面（MainSchedule），保留 Onboarding/NewCourse/StudentDetail/导出/Store/Ipc，通过 header 按钮接入。
2. **数据对接 = 复用 zustand Store**：从 Store 取数据、调 Store action。
3. **冲突检测 = 主项目 `conflict_detect`**：落定时复用 `Shared/ScheduleLogic.ts`。

## 3. 不可触碰的冻结边界
- `Electron/**`、`Shared/**`（Types/Ipc/ScheduleLogic/CLAUDE.md）、`Experiments/ScheduleLab/**`、`electron-builder.yml` —— 全不动。
- 可改：仅 `Renderer/**` + 根 `package.json` + `Renderer/index.html`。
- `electron.vite.config.ts` 与 `Electron/Main.ts` **无需改动**（renderer root 本就是 `Renderer/`）。

---

## 4. 文件迁移清单

| 源（Experiments/ScheduleLab/src/）| 目标（Renderer/）| 处理 |
|---|---|---|
| `EventCalendarView.tsx` | `Components/EventCalendarView/EventCalendarView.tsx` | 复制；2 处 import 改源（见 T2 剩余）|
| `ec.d.ts` | `Components/EventCalendarView/ec.d.ts` | ✅ 已复制 |
| `SlotToEvent.ts` | `Lib/SlotToEvent.ts` | ✅ 已重写（动态调色板）|
| `MiniCalendar.tsx` | `Components/MiniCalendar/MiniCalendar.tsx` | 覆盖；改 import |
| `StagingTray.tsx` | `Components/StagingTray/StagingTray.tsx` | 覆盖；改 import + student_color |
| `DeleteZone.tsx` | `Components/DeleteZone/DeleteZone.tsx` | 新增；改 import + student_color |
| `ConflictDialog.tsx` | `Components/ConflictDialog/ConflictDialog.tsx` | 覆盖（不依赖 Types，直接复制）|
| `styles.css` | `Views/MainSchedule/MainSchedule.css` | ✅ 已复制（新主界面独立样式，保留模块仍用旧 `Styles.css`）|

不复制：`Types.ts`（用 `@shared/Types`+`@renderer/Lib/Time`）、`Conflict.ts`（用 `conflict_detect`，`conflict_message` 文案函数迁到 MainSchedule 或 ConflictDialog）、`MockData.ts`（数据来自 Store）、`main.tsx`（参考去 StrictMode）。

删除：`WeekGrid/`、`CourseCard/`（✅ 已删）。

保留不动：`Onboarding/`、`NewCourse/`、`StudentDetail/`、`Store/Store.ts`、`Lib/Ipc.ts`、`Lib/Export.ts`、`App.tsx`、`Styles.css`。

---

## 5. 核心改造：MainSchedule.tsx（ScheduleLab App → Store 对接）

### 数据来源（mock → Store）
```ts
const {
  teacher, student_list, slot_list, staged_list,
  set_new_course_open, set_selected_student_id,
  slot_save, slot_delete, slot_to_staged, staged_delete, staged_to_slot
} = use_store()
const work_start = teacher?.daily_start ?? '08:00'   // 替代硬编码
const work_end   = teacher?.daily_end   ?? '20:00'
const events = slots_to_events(slot_list, student_list)  // slot_list 已是已排（staged 不在内）
```

### 回写映射（setState → Store action，已含「先 IPC 再 set」）
| ScheduleLab 函数 | 新行为 |
|---|---|
| `apply_change(id,start,end)` | `slot_save({...slot, date, start, end})`（status 保持 scheduled）|
| `move_slot_to_staged(id)` | `slot_to_staged(id)` |
| `delete_slot(id)` | `slot_delete(id)`；撤销态保留本地 `deleted_slot`+timer，撤销时 `slot_save` 回写 |
| `on_calendar_drop`（暂存→网格）| `staged_to_slot(id, {date, start, end})` |
| StagingTray 卡片 × | `staged_delete(id)` |

### 冲突检测升级（slot_overlap → conflict_detect）
```ts
import { conflict_detect } from '@shared/ScheduleLogic'
const student = student_list.find(s => s.id === slot.student_id)
if (!teacher || !student) { /* 兜底放行 */ }
const reason = conflict_detect(
  { date, start, end, student_id: slot.student_id },
  slot_list.filter(s => s.id !== slot.id), teacher, student
)
if (reason) { info.revert(); set_conflict_msg(conflict_message(...)); return }
```
`on_event_drop`/`on_event_resize`/`on_calendar_drop` 三处落定点都用。`conflict_message` 从 `Conflict.ts` 迁来，冲突原因用 `reason` 拼中文。

### mini-calendar 联动
保留本地 `current_date` state（最小改动），mini-cal 点选 → `set_current_date`，EventCalendarView `initial_date` 传 `current_date`。导出 CSV 时从 `current_date` 算所在周 scheduled slots。

### header 按钮
`新建课程`→`set_new_course_open(true)`；`导出 CSV`→`csv_export(当前周 slots, student_list)`；`导出图片`→`image_export(week_grid_ref.current)`；`设置`→复用 Onboarding 表单改 teacher。

### 点击卡片 → 学生详情
EventCalendarView 加 `eventClick` 回调 → `set_selected_student_id(slot.student_id)` → 复用 `StudentDetail`。

---

## 6. 入口改动
- **`Main.tsx`**：去掉 `<StrictMode>`（createCalendar dev 双挂载，ScheduleLab CLAUDE.md 坑 6）；仍 import `./Styles.css`。
- **`index.html`**：合并 ScheduleLab 的 Google Fonts `<link>`（Fraunces/IBM Plex/Noto Sans SC）；放宽 CSP 允许 `fonts.googleapis.com`/`fonts.gstatic.com`（当前 `default-src 'self'` 会拦）。开发可见，离线失效，打包前用 `@fontsource` 本地化。

---

## 7. 必须保留的技术坑（删了就坏，来自 ScheduleLab CLAUDE.md）
1. **Svelte5 pointerdown 委托兜底**（capture 阶段转发 `pointerdown`→`article.ec-event.__pointerdown`）— 拖拽失效。
2. **动态 slotHeight + ResizeObserver**（按容器高度算 `slot_px`，写 `--slot-px`）— 网格铺满。
3. **`dragConstraint` 函数**（卡片须完全落工作时段内，越界返回 false 弹回）— 工作时段从 `teacher.daily_start/end` 传入，禁止硬编码。
4. **patch-package 补丁**随仓库（✅ 已复制）。
5. **去掉 StrictMode**。
6. **`ec.d.ts`** 必须带上且被 tsconfig include（✅ 已复制）。
7. `createCalendar` 只在 `[work_start, work_end]` 变化时重建；events/日期走 `setOption` 增量。
8. 双向拖拽两套机制不可混用：网格内 PointerEvent（库）；暂存→网格 HTML5 draggable（原生）。

---

## 8. Teammates 并行拆分（可选加速）
- **T2**：EventCalendarView.tsx（改 2 import）+ Lib 已就绪
- **T3**：MiniCalendar/StagingTray/DeleteZone/ConflictDialog（机械改 import）
- **T4**：MainSchedule 重写（核心，需全局视野）+ Main.tsx + index.html
依赖：T4 需 T2/T3 组件 API（与 ScheduleLab 原版 props 一致）。可 T2/T3 并行，T4 最后。

---

## 9. 验证
1. `npm install`（✅ 已完成）
2. `npm run typecheck` — 全绿（重点：`@shared/Types` 替换副本无冲突；`ec.d.ts` 被识别）
3. `npm test` — 单测全绿（确认未碰 Shared/Electron）
4. `npm run dev` — 真实 Electron 窗口
5. **真实鼠标手测拖拽**（关键！CDP/playwright 的 `drag` 只派发 MouseEvent，`@event-calendar` 只认 PointerEvent，自动化测不到）：拖拽改时段/resize/越界弹回/网格↔暂存/删除区撤销/冲突弹回/mini-cal 切周/header 按钮/重启持久化
6. `npm run build` — 产物落 `out/renderer/`

## 10. 风险与回滚
所有改动在 `Renderer/` + 根 `package.json`，git 可整体 revert；`Experiments/` 与后端未动。旧前端在 git 历史可恢复（本次 commit 前的状态）。

## 11. 交付后建议（非本次）
- `@fontsource` 本地化字体 + 收紧 CSP
- NewCourse 保存后 `window.location.reload()` → `data_load()`（Renderer CLAUDE.md RS-5）
- 学生/课程管理 UI；日历 prev/next 与 mini-cal 双向联动
