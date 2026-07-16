# Renderer（渲染进程）模块概览

> EasySched 排课系统——渲染进程开发文档

---

## 1. 模块定位与进程边界

**定位**：渲染进程负责 UI 展示、用户交互、状态管理与客户端导出；**不直接读写文件**，所有持久化与排课计算经 `window.easysched.*` → IPC → 主进程。

**进程边界**：
- ✅ **管**：React 组件渲染、拖拽交互（@dnd-kit/core）、zustand 状态管理、实时冲突高亮、CSV / 图片导出（浏览器 Blob 下载）
- ❌ **不管**：文件读写、排课引擎计算、持久化存储——这些职责全部在主进程（Electron/）

**技术栈**：
- 框架：React + TypeScript + Vite（electron-vite 集成）
- 状态：zustand
- 拖拽：@dnd-kit/core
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
│   └── Export.ts              # CSV / 图片导出工具
├── Components/                # UI 组件
│   ├── WeekGrid/              # 周视图网格（拖拽核心）
│   ├── CourseCard/            # 课程卡片
│   ├── MiniCalendar/          # 小日历
│   ├── ConflictDialog/        # 冲突对话框
│   ├── StagingTray/           # 暂存区抽屉
│   └── StudentDetail/         # 学生详情弹窗
└── Views/                     # 页面级视图
    ├── Onboarding/            # 引导页（首次设置教师配置）
    ├── NewCourse/             # 新建课程弹窗
    └── MainSchedule/          # 主界面（周视图 + 工具栏）
```

### 各目录职责

| 目录 | 职责 | 关键文件 |
|---|---|---|
| `Store/` | zustand 全局状态管理 | `Store.ts` |
| `Lib/` | 工具函数库 | `Ipc.ts`（IPC 客户端）、`Export.ts`（导出） |
| `Components/` | 可复用 UI 组件 | `WeekGrid.tsx`（拖拽核心） |
| `Views/` | 页面级视图组件 | `Onboarding.tsx`、`NewCourse.tsx`、`MainSchedule.tsx` |

---

## 3. 状态管理（zustand Store）

Store 形态见 `Renderer/Store/Store.ts`：

### 数据状态
```typescript
interface DataState {
  teacher: TeacherProfile | null          // 教师配置
  student_list: Student[]                // 学生列表
  course_list: Course[]                  // 课程列表
  slot_list: ScheduleSlot[]             // 已排课卡片
  staged_list: ScheduleSlot[]           // 暂存区卡片
}
```

### 视图状态
```typescript
interface ViewState {
  view: 'onboarding' | 'main'           // 当前页面
  new_course_open: boolean              // 新建课程弹窗开关
  current_week_start: string            // 当前周一日期（YYYY-MM-DD）
  selected_student_id: string | null    // 当前选中的学生 ID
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
  slot_to_staged: (id) => Promise<void>               // 卡片移入暂存区
  staged_delete: (id) => Promise<void>                // 删除暂存卡片
  set_new_course_open: (open) => void                  // 设置弹窗开关
  set_selected_student_id: (id) => void                // 设置选中学生
}
```

**重要约束**（RS-2）：Store 是**非权威快照**，写入顺序必须「先 await IPC 再更新本地状态」：
```typescript
// 正确
slot_save: async (slot) => {
  const saved = await ipc.slot_save(slot)  // 先 IPC
  set({ slot_list: [...slot_list, saved] }) // 再更新本地
}
```

---

## 4. IPC 消费

渲染进程通过 `window.easysched`（经 `Electron/Preload.ts` contextBridge 暴露）调用主进程。

### 调用点表

| IPC 通道 | 调用位置 | 用途 |
|---|---|---|
| `teacher_load` | `Store.ts: data_load()` | 启动时加载教师配置 |
| `teacher_save` | `Store.ts: teacher_save_and_load()` | 保存教师配置 |
| `student_list` | `Store.ts: data_load()` | 加载学生列表 |
| `student_save` | `NewCourse.tsx: handle_save_success()` | 保存新学生 |
| `course_list` | `Store.ts: data_load()` | 加载课程列表 |
| `course_save` | `NewCourse.tsx: handle_save_success()` | 保存新课程 |
| `slot_list` | `Store.ts: data_load()` | 加载排课实例 |
| `slot_save` | `WeekGrid.tsx: handle_drag_end()` | 拖拽保存单卡片 |
| `slot_save_many` | `NewCourse.tsx: handle_save_success()` | 批量保存排课结果 |
| `slot_delete` | `Store.ts: slot_to_staged()` | 移入暂存区前删除 |
| `staged_list` | `Store.ts: data_load()` | 加载暂存区 |
| `staged_save_many` | `NewCourse.tsx: handle_stage()` | 存入暂存区 |
| `staged_delete` | `Store.ts: staged_delete()` | 删除暂存卡片 |
| `schedule_run` | `NewCourse.tsx: handle_submit()` | 调用排课引擎 |

完整接口定义见 [`Shared/Ipc.ts`](`../../Shared/Ipc.ts`)。

**类型不一致**（待确认）：`Shared/Ipc.ts` 声明 `schedule_run(): Promise<ScheduleResult>`，但 `Electron/Preload.ts:28` 实际暴露为 `Promise<unknown>`。

---

## 5. 拖拽与实时冲突高亮

拖拽实现在 `Components/WeekGrid/WeekGrid.tsx`：

### 拖拽流程
1. **开始拖拽**（`handle_drag_start`）：记录被拖拽卡片
2. **拖拽移动**（`handle_drag_move`）：遍历所有时间格，调用 `conflict_detect` 检测冲突，高亮红色格子
3. **拖拽结束**（`handle_drag_end`）：
   - 解析目标格子 ID（`cell-{date}-{time}`）
   - 计算新时间（保持原时长）
   - 调用 `conflict_detect` 最终检测
   - 无冲突则 `await slot_save()`

### 实时冲突高亮（复用 Shared 纯函数）
```typescript
// WeekGrid.tsx 第 145-172 行
const handle_drag_move = () => {
  // 遍历所有格子，调用 conflict_detect
  for (const date of week_dates) {
    for (const { time } of time_rows) {
      const test_slot = { date, start: time, end: add_hours(time, 1), student_id }
      const conflict = conflict_detect(test_slot, slot_list, teacher, student)
      if (conflict) conflicts.add(`cell-${date}-${time}`)
    }
  }
  set_conflict_cells(conflicts) // 高亮红色
}
```

**重要约束**（RS-3）：禁止在 Renderer 复制实现冲突检测逻辑；必须直接复用 `Shared/ScheduleLogic` 纯函数。

---

## 6. 导出（CSV / 图片）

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
- `MainSchedule.tsx: handle_csv_export()` → 工具栏「导出 CSV」按钮
- `MainSchedule.tsx: handle_image_export()` → 工具栏「导出图片」按钮

---

## 7. 开发要点

### 新增视图 / 组件
1. 在 `Views/` 或 `Components/` 创建新文件夹（PascalCase）
2. 组件名用大驼峰（视为"类"）
3. 自定义 Hook 保留 `use` 前缀：`use_schedule`、`use_store`

### 新增 Store 字段
1. 编辑 `Store.ts: StoreState` 接口
2. 在 `create<StoreState>` 初始状态添加默认值
3. 若需 IPC 调用，遵守「先 await 再 set」顺序

### 新增 IPC 调用
1. **确认接口已存在**：检查 `Shared/Ipc.ts` 的 `IPC` 常量与 `EasySchedApi` 接口
2. **调用方式**：`await ipc.xxx_method(args)`（见 `Lib/Ipc.ts` 导出的 `ipc` 实例）
3. **类型安全**：`Shared/Ipc.ts` 已冻结，不得擅改；接口不足时回到主导者统一修订

---

## 8. 雷点 / 红线

| # | 红线 | 说明 |
|---|---|---|
| **RS-1** | 严禁直连 fs / ipcRenderer / Node API | 所有持久化一律经 `window.easysched.*` → IPC → 主进程 |
| **RS-2** | Store 是非权威快照，写入须「先 await IPC 再更新本地状态」 | 错误顺序会导致 UI 与磁盘不一致 |
| **RS-3** | 拖拽冲突检测须直接复用 `Shared/ScheduleLogic` 纯函数 | 禁止在 Renderer 复制实现 |
| **RS-4** | CSS 仅基础布局 + 必要反馈，不引入 Tailwind / UI 库 | 遵守 MVP 约束，功能优先 |
| **RS-5** | 新建课程成功后用 `window.location.reload()` 全量刷新（待重构） | 当前 `NewCourse.tsx:202,243` 与 Store 增量更新范式不一致 |

---

## 9. 依赖

### 共享契约（Shared/）
- `Types.ts`：核心类型定义
- `Ipc.ts`：IPC 通道名与渲染端 API 形状
- `ScheduleLogic.ts`：纯函数（`conflict_detect`、`time_to_minutes` 等）

### 主进程桥接（Electron/）
- `Preload.ts`：通过 `contextBridge` 暴露 `window.easysched` API
- 渲染进程**不直接**引入主进程代码

### 外部依赖
- `zustand`：状态管理
- `@dnd-kit/core`：拖拽
- `html2canvas`：图片导出（动态导入）

---

## 10. 已知问题 / 待确认

| 问题 | 详情 | 优先级 |
|---|---|---|
| `window.location.reload()` 全量刷新 | `NewCourse.tsx` 在保存成功后调用全量刷新（第202、243行），与 Store 增量更新范式不一致 | 中 |
| `schedule_run` 类型不一致 | `Shared/Ipc.ts` 声明 `Promise<ScheduleResult>`，但 `Electron/Preload.ts:28` 暴露为 `Promise<unknown>` | 低 |
| `student_delete` / `course_delete` 调用点 | IPC 通道已定义，但当前代码未找到调用点 | 低 |

---

*本文档随 `Renderer/CLAUDE.md` 同步维护，最后更新：2026-07-16*
