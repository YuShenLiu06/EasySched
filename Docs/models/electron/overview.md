# Electron（主进程）开发概览

> EasySched 主进程层模块开发文档。详见 [`Electron/CLAUDE.md`](../../Electron/CLAUDE.md)。

---

## 1. 模块定位与进程边界

EasySched 采用 Electron 架构，主进程（`Electron/`）与渲染进程（`Renderer/`）分离：

| 维度 | 主进程（Electron） | 渲染进程（Renderer） |
|---|---|---|
| **职责** | 存储、排课引擎、冲突检测、IPC handler | UI、拖拽、状态 |
| **文件访问** | ✅ 唯一可读写本地文件 | ❌ 禁止直接访问，必须经 IPC |
| **调用方向** | Renderer → Preload → IPC → 主进程 | 单向消费，不得反向调用 |
| **关键技术** | electron（ipcMain）、fs.promises、贪心算法 | React、zustand、@dnd-kit |

---

## 2. 内部结构

```
Electron/
├── Main.ts           # 主进程入口：窗口创建、IPC 注册
├── Preload.ts        # Preload 脚本：contextBridge 桥接，暴露 window.easysched
├── Storage/          # 存储层（JSON 文件，零 native 依赖）
│   ├── Db.ts         # 文件读写基础层（data_load / data_save）
│   └── Repository.ts # 各实体 CRUD 操作
├── Scheduler/        # 排课引擎（纯函数，可单测）
│   └── Greedy.ts     # 贪心排课算法（course_schedule）
└── Ipc/              # IPC handler 注册
    └── Handlers.ts   # 按 Shared/Ipc.ts 常量注册全部 handler
```

### 各子模块职责

| 子模块 | 职责 | 关键文件 |
|---|---|---|
| **Main** | 创建主窗口、注册 IPC、加载渲染页面 | `Main.ts` |
| **Preload** | 安全桥接：暴露 `window.easysched` API | `Preload.ts` |
| **Storage** | JSON 文件 CRUD，管理 5 类数据文件 | `Db.ts`、`Repository.ts` |
| **Scheduler** | 贪心排课 + 冲突检测 | `Greedy.ts` |
| **Ipc** | 注册全部 IPC handler（11 个通道） | `Handlers.ts` |

---

## 3. 数据流与持久化

### 存储位置

- **目录**：`app.getPath('userData')`（Electron 用户数据目录）
- **文件**：5 个 JSON 文件

| 文件名 | 常量 | 内容类型 |
|---|---|---|
| `teacher.json` | `TEACHER_FILE` | `TeacherProfile`（单个对象） |
| `students.json` | `STUDENTS_FILE` | `Student[]`（数组） |
| `courses.json` | `COURSES_FILE` | `Course[]`（数组） |
| `slots.json` | `SLOTS_FILE` | `ScheduleSlot[]`（已排实例） |
| `staged.json` | `STAGED_FILE` | `ScheduleSlot[]`（暂存区） |

### Repository 模式

存储层实现 Repository 模式，提供标准 CRUD 接口：

```typescript
// 以 student 为例
student_list(): Promise<Student[]>              // 查全部
student_save(student: Student): Promise<Student> // 保存（新增或更新，无 id 自动生成）
student_delete(id: string): Promise<void>       // 删除
```

### 数据流

```
Renderer UI
    ↓ (window.easysched.student_save())
Preload 桥接
    ↓ (ipcRenderer.invoke(IPC.STUDENT_SAVE))
IPC Handler (Ipc/Handlers.ts)
    ↓ (Repository.student_save())
Repository (Storage/Repository.ts)
    ↓ (data_save(STUDENTS_FILE))
JSON 文件 (userData/students.json)
```

---

## 4. 排课引擎要点

### 贪心算法思路

1. **计算需排次数**：`required_slots = Math.ceil(total_hours / lesson_duration)`
2. **生成候选时段**：遍历日期范围，在教师工作时间内生成候选（1 小时步进）
3. **排序候选**：学生偏好开始时间优先，然后按日期+时间升序
4. **逐个安排**：对每个候选调用 `conflict_detect`，无冲突则占用并继续
5. **记录冲突**：无法安排时记录 `Conflict`（N 节排不下 → N 个 conflict）

### 冲突检测

核心函数 [`Shared/ScheduleLogic.ts`](../../Shared/ScheduleLogic.ts)：`conflict_detect`

依次执行 9 个检测步骤（产出 7 种 `ConflictReason`，优先级从高到低）：

1. 教师非工作日 → `teacher_unavailable`
2. 教师非工作时间 → `teacher_unavailable`
3. 教师休息时间 → `teacher_unavailable`
4. 学生日期范围外 → `student_out_of_range`
5. 学生休息时间 → `student_rest`
6. 同学生时间重叠 → `student_overlap`
7. 同学生同一天已排课 → `student_daily_limit`
8. 学生该时段不可上课 → `student_unavailable`
9. 教师全局时间重叠（任意学生） → `teacher_overlap`

### 纯函数与单测

- **纯函数**：`Greedy.ts` 无 Electron/fs 依赖，可移植测试
- **单测覆盖**：`Tests/Scheduler/Greedy.test.ts` 覆盖 15+ 场景
- **辅助函数**：`Shared/ScheduleLogic.ts` 提供时间/日期/冲突检测工具函数

---

## 5. 对外 IPC 接口表

| IPC 通道常量 | 方法名 | 参数 | 返回值 | 说明 |
|---|---|---|---|---|
| `IPC.TEACHER_LOAD` | `teacher_load()` | - | `Promise<TeacherProfile \| null>` | 加载教师配置 |
| `IPC.TEACHER_SAVE` | `teacher_save()` | `profile: TeacherProfile` | `Promise<void>` | 保存教师配置 |
| `IPC.STUDENT_LIST` | `student_list()` | - | `Promise<Student[]>` | 获取学生列表 |
| `IPC.STUDENT_SAVE` | `student_save()` | `student: Student` | `Promise<Student>` | 保存学生（无 id 自动生成） |
| `IPC.STUDENT_DELETE` | `student_delete()` | `id: string` | `Promise<void>` | 删除学生 |
| `IPC.COURSE_LIST` | `course_list()` | - | `Promise<Course[]>` | 获取课程列表 |
| `IPC.COURSE_SAVE` | `course_save()` | `course: Course` | `Promise<Course>` | 保存课程（无 id 自动生成） |
| `IPC.COURSE_DELETE` | `course_delete()` | `id: string` | `Promise<void>` | 删除课程 |
| `IPC.SLOT_LIST` | `slot_list()` | - | `Promise<ScheduleSlot[]>` | 获取排课实例列表 |
| `IPC.SLOT_SAVE` | `slot_save()` | `slot: ScheduleSlot` | `Promise<ScheduleSlot>` | 保存单个排课实例 |
| `IPC.SLOT_SAVE_MANY` | `slot_save_many()` | `slots: ScheduleSlot[]` | `Promise<void>` | 批量保存排课实例 |
| `IPC.SLOT_DELETE` | `slot_delete()` | `id: string` | `Promise<void>` | 删除排课实例 |
| `IPC.STAGED_LIST` | `staged_list()` | - | `Promise<ScheduleSlot[]>` | 获取暂存区列表 |
| `IPC.STAGED_SAVE_MANY` | `staged_save_many()` | `slots: ScheduleSlot[]` | `Promise<void>` | 批量保存暂存区 |
| `IPC.STAGED_DELETE` | `staged_delete()` | `id: string` | `Promise<void>` | 删除暂存区实例 |
| `IPC.SCHEDULE_RUN` | `schedule_run()` | `request: ScheduleRequest` | `Promise<ScheduleResult>` | 运行排课引擎 |

> 完整常量定义见 [`Shared/Ipc.ts`](../../Shared/Ipc.ts)。

---

## 6. 开发要点

### 如何新增 IPC 通道

1. 在 [`Shared/Ipc.ts`](../../Shared/Ipc.ts) 添加常量（遵循 `名词_动词` 约定）
2. 在 `Shared/Ipc.ts` 的 `EasySchedApi` 接口添加方法签名
3. 在 [`Electron/Preload.ts`](../../Electron/Preload.ts) 添加 preload 桥接
4. 在 [`Electron/Ipc/Handlers.ts`](../../Electron/Ipc/Handlers.ts) 注册 handler
5. 如需存储，在 [`Electron/Storage/Repository.ts`](../../Electron/Storage/Repository.ts) 添加 Repository 函数

### 如何新增存储实体

1. 在 [`Shared/Types.ts`](../../Shared/Types.ts) 定义类型
2. 在 [`Electron/Storage/Db.ts`](../../Electron/Storage/Db.ts) 添加文件名常量
3. 在 [`Electron/Storage/Repository.ts`](../../Electron/Storage/Repository.ts) 实现 CRUD 函数（参考 `student_save` 模式）
4. 按上述 IPC 流程注册通道

### 如何扩展排课规则

1. **修改冲突检测**：编辑 [`Shared/ScheduleLogic.ts`](../../Shared/ScheduleLogic.ts) 的 `conflict_detect` 函数
2. **新增 ConflictReason**：在 [`Shared/Types.ts`](../../Shared/Types.ts) 扩展 `ConflictReason` 类型
3. **补充单测**：在 `Tests/Scheduler/ScheduleLogic.test.ts` 添加测试用例
4. **调整贪心策略**：编辑 [`Electron/Scheduler/Greedy.ts`](../../Electron/Scheduler/Greedy.ts) 的 `course_schedule` 函数

---

## 7. 雷点 / 红线

### 主进程特有约束（RS-x）

| 编号 | 红线 | 说明 |
|---|---|---|
| RS-1 | 排课引擎必须保持纯函数 | 不得引入 fs/electron 依赖，确保可单测、可移植 |
| RS-2 | 排课引擎与冲突检测必须有单元测试 | Vitest，覆盖率 ≥ 80% |
| RS-3 | 存储层零 native 依赖 | 只用 Node.js 原生 `fs.promises` + JSON |
| RS-4 | IPC handler 必须按 Shared/Ipc.ts 常量注册 | 通道名不得擅改 |
| RS-5 | 渲染进程不得绕过 IPC 直接读写文件 | 所有持久化一律经 window.easysched |
| RS-6 | Repository 函数必须使用扩展运算符创建新对象 | 禁止 mutation |

### 根规范约束（遵守即可）

- 命名规范：目录 PascalCase，函数 snake_case，语义「名词_动词」
- 进程边界：主进程唯一可读写文件
- MVP 约束：功能优先，不额外美化前端

详见 [`Electron/CLAUDE.md`](../../Electron/CLAUDE.md) 与根 [`CLAUDE.md`](../../CLAUDE.md)。

---

## 8. 依赖

### 共享契约（Shared）

- [`Shared/Types.ts`](../../Shared/Types.ts) - 所有类型定义（**冻结，不得擅改**）
- [`Shared/Ipc.ts`](../../Shared/Ipc.ts) - IPC 通道常量与渲染端 API 形状
- [`Shared/ScheduleLogic.ts`](../../Shared/ScheduleLogic.ts) - 时间/冲突检测纯函数

### 渲染进程依赖（经 preload 桥接）

渲染进程通过 `window.easysched` 调用主进程能力：

```typescript
// Renderer 代码示例
const students = await window.easysched.student_list()
await window.easysched.student_save(newStudent)
const result = await window.easysched.schedule_run(request)
```

### 外部依赖（package.json）

- `electron` - Electron 框架
- `electron-vite` - 集成构建工具

无其他 native 依赖。

---

*最后更新：2026-07-16*
