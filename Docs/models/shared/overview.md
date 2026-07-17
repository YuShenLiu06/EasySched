# Shared 模块开发概览

> 本文档为 Shared 共享契约层的单文件开发概览，包含类型清单、IPC 契约、排课纯函数、变更流程与雷点说明。

---

## 1. 模块定位

Shared 是**主进程与渲染进程的共享契约层**，位于进程边界的接口定义处：

- **类型定义**（`Types.ts`）：定义教师 / 学生 / 课程 / 排课实例 / 冲突等核心数据类型
- **IPC 契约**（`Ipc.ts`）：定义通道常量（`IPC`）与渲染端 API 形状（`EasySchedApi`）
- **排课纯函数**（`ScheduleLogic.ts`）：时间与冲突检测逻辑，主 / 渲染共用，无 Node 依赖

### 冻结策略

契约在**并行开发前冻结，不得擅改**。主进程与渲染进程必须基于同一份契约开发，否则类型不一致会导致运行时错误。

接口不足时，回到主导者统一修订，并同步更新：
1. `Types.ts` 类型定义
2. `Ipc.ts` 的 `IPC` 常量
3. `Ipc.ts` 的 `EasySchedApi` 形状
4. `Electron/Preload.ts` 暴露实现
5. `Electron/Ipc/Handlers.ts` handler 注册

---

## 2. 类型清单

本节列出 `Types.ts` 中各类型 / 接口的用途与主要使用方。

### 基础类型

| 类型 | 用途 | 主要使用方 |
|------|------|------------|
| `ContactType` | 联系方式类型枚举（`phone` / `wechat` / `other`） | `Student.contacts` |
| `Contact` | 单条联系方式（类型 + 值） | `Student.contacts` |
| `DateRange` | 日期范围（开始 / 结束日期） | `StudentRequirement.date_range`、`UnavailablePeriod.date_range` |
| `DayTimeSlot` | 一周内某天的时段（星期几 + 开始 / 结束时间） | （保留兼容，当前未使用） |
| `UnavailablePeriod` | 学生不可上课时间段（日期范围 + 可选时段范围） | `StudentRequirement.unavailable_periods` |

### 核心实体

| 类型 | 用途 | 主要使用方 |
|------|------|------------|
| `TeacherProfile` | 教师默认配置（工作日 / 工作时间 / 休息时间） | 首次引导填写；后续排课的默认依据 |
| `StudentRequirement` | 学生排课要求（日期范围 / 休息时间 / 总课时 / 时长 / 偏好 / 不可用时段） | `Student.requirements` |
| `Student` | 学生信息（ID / 姓名 / 联系方式 / 排课要求 / 创建时间） | 排课输入、学生列表展示 |
| `Course` | 课程 / 排课任务（ID / 学生 ID / 总课时 / 时长 / `kind` / 备注）；`kind` 缺省为 `'course'`（多节，走排课引擎），`'single'` 为单节课程（跳过引擎直接落暂存） | 排课输入、课程列表展示 |
| `ScheduleSlot` | 排课实例（ID / 课程 ID / 学生 ID / 日期 / 时段 / 状态） | 课表卡片、暂存区卡片 |
| `SlotStatus` | 排课实例状态三态（详见下表） | `ScheduleSlot.status` |

#### SlotStatus 三态语义（v1.0.0 冲突处理 UX 基础）

| 状态 | 含义 | 暂存区表现 | 网格表现 |
|---|---|---|---|
| `scheduled` | 已排定到具体日期/时段 | 不在暂存区 | 正常课程卡片 |
| `conflict` | 排课引擎无法安排的冲突项 | 红框逐张展示 + ConflictBadge 徽标可定位，不参与分组堆叠 | 对应"冲突尝试位"以背景事件整格标红 |
| `staged` | 新增单节课程或用户收回暂存的普通卡 | 按学生分组堆叠（×N 徽标） | 未出现在网格 |

> 三态转换：`conflict` →（拖到网格合法空位「合并」）→ `scheduled`；`staged` →（拖到网格）→ `scheduled`；任一状态可被「放弃」删除。

### 冲突与排餐

| 类型 | 用途 | 主要使用方 |
|------|------|------------|
| `ConflictReason` | 冲突原因枚举（`student_overlap` / `teacher_overlap` / `teacher_unavailable` / `student_out_of_range` / `student_rest` / `student_daily_limit` / `student_unavailable`） | `Conflict.reason` |
| `Conflict` | 冲突项（课程 ID / 学生 ID / 原因 / 尝试的日期与时段） | 排课结果中的冲突列表 |
| `ScheduleRequest` | 排课请求（课程 + 学生 + 教师 + 已有排课） | `schedule_run` IPC 调用参数 |
| `ScheduleResult` | 排课结果（成功排课列表 + 冲突列表） | `schedule_run` IPC 返回值 |

### 使用示例

```typescript
// 排课请求构建
const request: ScheduleRequest = {
  course: { id: 'c1', student_id: 's1', total_hours: 10, lesson_duration: 1.5, created_at: '...' },
  student: { id: 's1', name: '张三', contacts: [], requirements: { ... }, created_at: '...' },
  teacher: { workdays: [1,2,3,4,5], daily_start: '08:00', daily_end: '20:00', daily_rest: ['12:00','13:30'] },
  existing_slots: [] // 已有排课，参与冲突检测
}

// 排课结果处理
const result: ScheduleResult = await window.easysched.schedule_run(request)
if (result.conflicts.length === 0) {
  // 无冲突，保存所有排课实例
} else {
  // 有冲突，展示冲突列表，允许拖拽微调
}
```

> 完整类型定义见 [`Shared/Types.ts`](../../Shared/Types.ts)。

---

## 3. IPC 契约

本节说明 `Ipc.ts` 定义的 IPC 通道常量与渲染端 API 形状。

### IPC 通道常量表

`Ipc.ts` 导出 `IPC` 常量对象，定义所有通道名称（遵循「名词_动词」约定）：

| 通道常量 | 通道值 | 说明 | 参数类型 | 返回类型 |
|---------|--------|------|----------|----------|
| `IPC.TEACHER_LOAD` | `'teacher:load'` | 加载教师配置 | - | `Promise<TeacherProfile \| null>` |
| `IPC.TEACHER_SAVE` | `'teacher:save'` | 保存教师配置 | `TeacherProfile` | `Promise<void>` |
| `IPC.STUDENT_LIST` | `'student:list'` | 获取学生列表 | - | `Promise<Student[]>` |
| `IPC.STUDENT_SAVE` | `'student:save'` | 保存学生 | `Student` | `Promise<Student>` |
| `IPC.STUDENT_DELETE` | `'student:delete'` | 删除学生 | `string`（ID） | `Promise<void>` |
| `IPC.COURSE_LIST` | `'course:list'` | 获取课程列表 | - | `Promise<Course[]>` |
| `IPC.COURSE_SAVE` | `'course:save'` | 保存课程 | `Course` | `Promise<Course>` |
| `IPC.COURSE_DELETE` | `'course:delete'` | 删除课程 | `string`（ID） | `Promise<void>` |
| `IPC.SLOT_LIST` | `'slot:list'` | 获取排课实例列表 | - | `Promise<ScheduleSlot[]>` |
| `IPC.SLOT_SAVE` | `'slot:save'` | 保存单个排课实例 | `ScheduleSlot` | `Promise<ScheduleSlot>` |
| `IPC.SLOT_SAVE_MANY` | `'slot:save_many'` | 批量保存排课实例 | `ScheduleSlot[]` | `Promise<void>` |
| `IPC.SLOT_DELETE` | `'slot:delete'` | 删除排课实例 | `string`（ID） | `Promise<void>` |
| `IPC.STAGED_LIST` | `'staged:list'` | 获取暂存区列表 | - | `Promise<ScheduleSlot[]>` |
| `IPC.STAGED_SAVE_MANY` | `'staged:save_many'` | 批量保存暂存区 | `ScheduleSlot[]` | `Promise<void>` |
| `IPC.STAGED_DELETE` | `'staged:delete'` | 删除暂存区项 | `string`（ID） | `Promise<void>` |
| `IPC.SCHEDULE_RUN` | `'schedule:run'` | 执行排课 | `ScheduleRequest` | `Promise<ScheduleResult>` |

### EasySchedApi 形状

`Ipc.ts` 导出 `EasySchedApi` 接口，定义渲染进程通过 `window.easysched` 访问的 API 形状：

```typescript
export interface EasySchedApi {
  teacher_load(): Promise<TeacherProfile | null>
  teacher_save(profile: TeacherProfile): Promise<void>
  student_list(): Promise<Student[]>
  student_save(student: Student): Promise<Student>
  student_delete(id: string): Promise<void>
  course_list(): Promise<Course[]>
  course_save(course: Course): Promise<Course>
  course_delete(id: string): Promise<void>
  slot_list(): Promise<ScheduleSlot[]>
  slot_save(slot: ScheduleSlot): Promise<ScheduleSlot>
  slot_save_many(slots: ScheduleSlot[]): Promise<void>
  slot_delete(id: string): Promise<void>
  staged_list(): Promise<ScheduleSlot[]>
  staged_save_many(slots: ScheduleSlot[]): Promise<void>
  staged_delete(id: string): Promise<void>
  schedule_run(request: ScheduleRequest): Promise<ScheduleResult>
}
```

### Preload 如何按此暴露

`Electron/Preload.ts` 使用 `contextBridge` 按 `EasySchedApi` 形状暴露 API：

```typescript
contextBridge.exposeInMainWorld('easysched', {
  teacher_load: (): Promise<TeacherProfile | null> => ipcRenderer.invoke(IPC.TEACHER_LOAD),
  teacher_save: (profile: TeacherProfile): Promise<void> => ipcRenderer.invoke(IPC.TEACHER_SAVE, profile),
  // ... 其他方法
  schedule_run: (request: ScheduleRequest): Promise<unknown> => ipcRenderer.invoke(IPC.SCHEDULE_RUN, request)
})
```

> **注意**：`schedule_run` 的返回类型在 Preload 中声明为 `Promise<unknown>`，但 `EasySchedApi` 定义为 `Promise<ScheduleResult>`。这是**契约不一致**，需要修正为 `Promise<ScheduleResult>` 以确保类型安全。

### 主进程如何注册

`Electron/Ipc/Handlers.ts` 按 `IPC` 常量注册 handler：

```typescript
export function ipc_register(): void {
  ipcMain.handle(IPC.TEACHER_LOAD, () => Repository.teacher_load())
  ipcMain.handle(IPC.TEACHER_SAVE, (_e: IpcMainInvokeEvent, profile: TeacherProfile) =>
    Repository.teacher_save(profile)
  )
  // ... 其他 handler
  ipcMain.handle(IPC.SCHEDULE_RUN, (_e: IpcMainInvokeEvent, request: ScheduleRequest) =>
    course_schedule(request)
  )
}
```

> 完整契约定义见 [`Shared/Ipc.ts`](../../Shared/Ipc.ts)。

---

## 4. 排课纯函数

`ScheduleLogic.ts` 提供纯函数的时间与冲突检测逻辑，**主进程与渲染进程共用**。

### 为什么主 / 渲染共用

- **纯函数，无副作用**：无任何 Node / fs 依赖，仅做数据转换与逻辑判断
- **浏览器 mock 支持**：渲染进程可在浏览器调试模式直接调用（见 `Renderer/Lib/Ipc.ts` 的 `create_mock_api`）
- **单元测试友好**：可在 Vitest 中独立测试，无需 Electron 环境

### 纯函数清单

| 函数 | 职责 |
|------|------|
| `time_to_minutes(t: string): number` | 时间字符串（`"HH:MM"`）转换为分钟数（0-1439） |
| `minutes_to_time(m: number): string` | 分钟数转换为时间字符串（`"HH:MM"`） |
| `time_overlap(a_start, a_end, b_start, b_end): boolean` | 检测两个时间段是否重叠（左闭右开区间） |
| `date_weekday(date: string): number` | 获取日期对应的星期几（1=周一，...，7=周日） |
| `in_date_range(date, range): boolean` | 检测日期是否在指定范围内（含端点） |
| `in_rest_overlap(start, end, rest): boolean` | 检测课程时段与休息时段是否相交 |
| `is_unavailable(date, start, end, periods): boolean` | 检测学生某日期时段是否不可用 |
| `conflict_detect(slot, existing_slots, teacher, student): ConflictReason \| null` | **软约束 + 硬约束**冲突检测，依次检测教师/学生各类约束，返回首个命中的冲突原因；无冲突返回 `null`。供排课引擎使用 |
| `overlap_detect(slot, existing_slots): ConflictReason \| null` | **硬冲突**检测：仅判断同日时间重叠（同学生 → `student_overlap`；跨学生 → `teacher_overlap`）；无重叠返回 `null`。供人工拖拽落定判定，不受首个命中顺序影响 |

### conflict_detect 与 overlap_detect 的区别

| 维度 | `conflict_detect` | `overlap_detect` |
|---|---|---|
| 检测范围 | 软约束（休息/范围/每日上限/不可用时段）+ 硬约束（时间重叠） | 仅硬约束（同日时间重叠） |
| 返回策略 | 按固定顺序首个命中 | 不受顺序影响，存在重叠即返回 |
| 调用方 | 排课引擎（自动排课时） | 人工拖拽落定判定（拖卡到网格时） |
| 输入 | slot + existing_slots + teacher + student | slot + existing_slots（调用方应已排除 slot 自身） |

> 场景：用户将冲突卡拖到网格某格，需判定该位置是否合法。此时不能用 `conflict_detect`（会被先命中的软约束如 `student_daily_limit` 遮蔽），必须用 `overlap_detect` 仅看时间重叠。

### conflict_detect 检测顺序

`conflict_detect` 函数按以下顺序检测冲突，返回首个命中的原因：

1. **教师非工作日**：`teacher_unavailable` —— 日期不在 `teacher.workdays` 中
2. **教师非工作时间**：`teacher_unavailable` —— 时段超出 `teacher.daily_start` ~ `teacher.daily_end`
3. **教师休息时间**：`teacher_unavailable` —— 时段与 `teacher.daily_rest` 重叠
4. **学生日期范围外**：`student_out_of_range` —— 日期不在 `student.requirements.date_range` 中
5. **学生休息时间**：`student_rest` —— 时段与 `student.requirements.daily_rest` 重叠
6. **学生时间重叠**：`student_overlap` —— 与同学生已有排课时间重叠
7. **学生每日限制**：`student_daily_limit` —— 同学生同一天已排课（每天最多一次）
8. **学生不可用时段**：`student_unavailable` —— 时段在 `student.requirements.unavailable_periods` 中
9. **教师时间重叠**：`teacher_overlap` —— 与任意已有排课时间重叠（教师全局不可重叠）

无冲突时返回 `null`。

> 完整实现见 [`Shared/ScheduleLogic.ts`](../../Shared/ScheduleLogic.ts)。

---

## 5. 变更流程

当契约不足时（如新增类型 / 修改 IPC 通道），按以下流程安全修订：

### 新增类型

1. 在 `Types.ts` 中定义新类型 / 接口
2. 更新使用方代码（主 / 渲染）
3. **无需**修改 IPC 通道（除非类型涉及 IPC 参数 / 返回值）

### 新增 IPC 通道

1. 在 `Ipc.ts` 的 `IPC` 常量中添加新通道（遵循「名词_动词」）
2. 在 `Ipc.ts` 的 `EasySchedApi` 中添加对应方法签名（包含参数与返回类型）
3. 在 `Electron/Preload.ts` 中添加对应暴露（确保类型与 `EasySchedApi` 一致）
4. 在 `Electron/Ipc/Handlers.ts` 中注册 handler
5. 在 `Renderer/Lib/Ipc.ts` 的 mock 实现中添加对应 mock 逻辑（可选，用于浏览器调试）

### 修改现有类型

1. 评估影响范围（主 / 渲染哪些代码受影响）
2. 修改 `Types.ts` 类型定义
3. 更新所有使用方代码
4. 若涉及 IPC 参数 / 返回值，同步更新 `Ipc.ts`、`Preload.ts`、`Handlers.ts`
5. 运行单测确保无破坏性变更

### 修改 IPC 通道

1. 评估影响范围（渲染端调用方）
2. 修改 `Ipc.ts` 的 `IPC` 常量与 `EasySchedApi`
3. 同步修改 `Electron/Preload.ts` 暴露与 `Electron/Ipc/Handlers.ts` handler
4. 更新所有渲染端调用方（`Renderer/Store/Store.ts` 等）
5. 运行单测确保无破坏性变更

> **红线**：任何涉及 IPC 的变更，必须确保 `Ipc.ts`、`Preload.ts`、`Handlers.ts` 三处同步，否则类型不一致会导致运行时错误。

---

## 6. 雷点 / 红线

| # | 红线 | 说明 |
|---|---|---|
| **RS-1** | 契约冻结，不得擅改 | `Types.ts`、`Ipc.ts` 为并行开发前的冻结契约；接口不足时必须回到主导者统一修订，单方修改会导致主/渲染类型不一致。 |
| **RS-2** | `ScheduleLogic.ts` 须保持纯函数 | 无任何 Node/fs 依赖，主/渲染共用；可在浏览器 mock 中直接调用（见 `Renderer/Lib/Ipc.ts`）。 |
| **RS-3** | 新增 IPC 通道须同步三处 | ① `Ipc.ts` 的 `IPC` 常量 ② `Ipc.ts` 的 `EasySchedApi` ③ `Electron/Ipc/Handlers.ts` handler；Preload 也需同步暴露。 |
| **RS-4** | 遵守根 CLAUDE.md「命名规范」 | 类型/接口用大驼峰（`TeacherProfile`、`ScheduleSlot`）；IPC 常量用 `名词_动词`（`TEACHER_LOAD`、`SCHEDULE_RUN`）；函数用蛇形（`time_to_minutes`、`conflict_detect`）。 |
| **RS-5** | `EasySchedApi` 与 Preload 实现必须一致 | `Electron/Preload.ts` 暴露的函数签名（含返回类型）必须与 `Ipc.ts` 的 `EasySchedApi` 完全一致，否则渲染端类型推断失效。 |

---

## 7. 依赖

Shared 模块**被 Electron / Renderer 双向依赖**，自身不依赖业务模块：

- **被依赖方**：
  - `Electron/Ipc/Handlers.ts` —— 消费 `IPC` 常量与 `Types.ts` 类型
  - `Electron/Preload.ts` —— 消费 `IPC` 常量与 `EasySchedApi`
  - `Electron/Scheduler/Greedy.ts` —— 消费 `Types.ts` 类型（排课输入 / 输出）
  - `Electron/Storage/Repository.ts` —— 消费 `Types.ts` 类型（存储实体）
  - `Renderer/Lib/Ipc.ts` —— 消费 `EasySchedApi` 类型与 `ScheduleLogic.ts` 纯函数
  - `Renderer/Store/Store.ts` —— 消费 `Types.ts` 类型与 `ipc` 客户端

- **自身依赖**：
  - 无业务模块依赖
  - `ScheduleLogic.ts` 仅依赖 `Types.ts` 类型

---

*最后更新：2026-07-17*
