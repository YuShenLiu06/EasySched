# EasySched 项目约束

> 本文件是 EasySched 排课系统的**强制开发规范**。所有协作者（含 AI Teammate）必须严格遵守。

## 项目简介
EasySched 是面向**个人教师**的本地排课桌面应用（Electron + React + TypeScript）。
目标：快速完成课程排班、冲突检测、自动排课，支持拖拽微调。
当前阶段：**最小可用版本（MVP）**，功能优先，不额外美化前端。

## 语言
- 所有文档、代码注释、用户可见文案、提交信息：**中文**。

## 命名规范（强制）

### 目录与文件
- 业务文件夹：大驼峰 PascalCase —— `Electron/`、`Renderer/`、`Shared/`、`Storage/`、`Scheduler/`、`Components/`、`Views/`、`WeekGrid/`、`NewCourse/`
- 源码文件：大驼峰，与导出的类/主模块同名 —— `Student.ts`、`Greedy.ts`、`WeekGrid.tsx`
- 工具链约定目录保留小写：`node_modules/`、`dist/`、`out/`、`release/`、`public/`

### 标识符
- 类、接口、类型、React 组件、枚举：大驼峰 —— `Student`、`ScheduleSlot`、`WeekGrid`、`SlotStatus`
- 函数、方法、变量、对象属性：蛇形 snake_case —— `student_create`、`course_list`、`slot_start`
- 常量：全大写蛇形 —— `MAX_LESSON_HOURS`

### 语义顺序（强制）
**名词在前，动词在后（先说内容，再说功能）**。
方法/函数命名格式：`<名词>_<动词>`：

| 含义 | 命名 |
|------|------|
| 学生创建 | `student_create` |
| 课程排课 | `course_schedule` |
| 冲突检测 | `conflict_detect` |
| 时段保存 | `slot_save` |
| 数据加载 | `data_load` |
| CSV 导出 | `csv_export` |
| 冲突解决 | `conflict_resolve` |
| 图片导出 | `image_export` |

变量示例：`student_list`、`course_count`、`teacher_profile`、`slot_start`。

### 框架约定豁免
- React 组件名用大驼峰（视为"类"）。
- React 自定义 Hook 保留 `use` 前缀：`use_schedule`、`use_store`。
- npm 包名、electron-builder 等工具配置项保留其原始约定。

## 技术栈
- 外壳：Electron（electron-vite 集成构建）
- 渲染：React + TypeScript + Vite
- 存储：JSON 文件（`app.getPath('userData')`），**零 native 依赖**
- 排课：贪心算法 + 冲突检测（纯函数，重点单测）
- 状态：zustand；日历：@event-calendar；拖拽：原生 HTML5 拖放；样式：基础 CSS（MVP 不引入 Tailwind，不美化）

## 进程边界
- 主进程（`Electron/`）：存储、排课引擎、冲突检测、IPC handler。
- 渲染进程（`Renderer/`）：UI、拖拽、状态。**不直接读写文件**，一律走 IPC。
- 共享契约：`Shared/Types.ts` + IPC 通道签名，**并行开发前冻结，不得擅改**；接口不足时回到主导者统一修订。

## MVP 约束
- 功能优先：打通 `引导 → 新建课程 → 排课 → 冲突处理 → 拖拽 → 导出 → 打包` 完整闭环。
- 不额外美化前端：UI 仅基础布局 + 必要交互反馈（如冲突红框）。
- 排课引擎与冲突检测的正确性优先；必须单元测试覆盖（Vitest，覆盖率 ≥ 80%）。

## 开发命令
- `npm install` —— 安装依赖
- `npm run dev` —— 启动开发（electron-vite dev）
- `npm run build` —— 构建
- `npm test` —— 运行 Vitest 单测
- `npm run package` —— 打包 Win/Mac 安装包（electron-builder）

## 目录结构
```
EasySched/
├── Electron/      主进程（Main/Preload/Storage/Scheduler/Ipc）
├── Renderer/      渲染进程（Components/Views/Store/Lib）
├── Shared/        主/渲染共享类型（契约）
├── Tests/         Vitest 单测
└── Docs/          需求文档
```

## 提交规范
提交信息中文，格式：`<类型>: <描述>`（feat / fix / refactor / docs / test / chore）。
