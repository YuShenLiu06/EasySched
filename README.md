# EasySched

> 面向个人教师的本地排课桌面应用——离线可用、零 native 依赖、专注于快速完成「引导 → 新建课程 → 排课 → 冲突处理 → 拖拽 → 导出」的完整闭环。

EasySched 基于 Electron + React + TypeScript 构建，排课数据全部以 JSON 文件保存在本机（`app.getPath('userData')`），不上云、不联网，开箱即用。排课引擎采用贪心算法 + 冲突检测（纯函数实现，重点单测覆盖），冲突卡片进入暂存区后可在网格原位以红框/背景事件标亮，并支持拖回合法空位合并解决或放弃。当前版本为 **1.0.0（MVP）**，功能优先，前端仅保留基础布局与必要交互反馈。

## 功能特性（v1.0.0）

- **冲突处理 UX**：排不下的冲突卡进入暂存区（红框标亮），网格原位以背景事件标红；右上角徽标 ‹ › 可逐个导航；支持拖回合法空位合并解决，或一键放弃。
- **暂存区分流渲染**：暂存区冲突卡与普通卡分流展示，普通卡按学生分组堆叠（×N 计数）。
- **课程信息查看**：点击课程卡片即可查看课程详情与已排课程合并展示。
- **新增单节课程**：快速追加临时单节课。
- **学生筛选**：按学生过滤网格视图。
- **周课表与拖拽微调**：基于 @event-calendar 的周课表，暂存区与删除区均支持原生 HTML5 拖放。
- **贪心排课引擎**：贪心算法 + 冲突检测，纯函数实现，Vitest 单元测试覆盖。
- **CSV / 图片导出**：排课结果可导出为 CSV 或通过 html2canvas 导出图片。
- **本地 JSON 存储**：零 native 依赖，数据全部落在本地 JSON 文件。

## 技术栈

| 层 | 技术 |
|---|---|
| 外壳 | Electron（electron-vite 集成构建） |
| 渲染 | React 18 + TypeScript + Vite |
| 状态 | zustand |
| 周课表 | @event-calendar/core |
| 图片导出 | html2canvas |
| 拖拽 | 原生 HTML5 Drag and Drop API |
| 样式 | 基础 CSS（MVP 不引入 Tailwind） |
| 测试 | Vitest |
| 打包 | electron-builder |

## 环境要求

- Node.js 18 LTS 或以上（Electron 31 要求）
- npm 9+（随 Node LTS 附带）
- Windows 10 / macOS 11+（其他平台未实测）

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 启动开发（electron-vite dev，自动打开应用窗口）
npm run dev
```

## 常用命令

| 命令 | 说明 |
|---|---|
| `npm run dev` | 启动开发模式（electron-vite dev） |
| `npm run build` | 构建产物（electron-vite build） |
| `npm run preview` | 预览构建产物 |
| `npm test` | 运行 Vitest 单元测试（单次） |
| `npm run test:watch` | Vitest 监听模式 |
| `npm run typecheck` | TypeScript 类型检查（`tsc --noEmit`） |
| `npm run package` | 构建并打包当前平台安装包（electron-builder） |
| `npm run package:mac` | 构建 + 打包 macOS（dmg） |
| `npm run package:win` | 构建 + 打包 Windows（nsis） |

## 项目目录结构

```
EasySched/
├── Electron/      主进程（Main / Preload / Storage / Scheduler / Ipc）
├── Renderer/      渲染进程（Components / Views / Store / Lib）
├── Shared/        主/渲染共享类型与契约（Shared/Types.ts + IPC 通道签名）
├── Tests/         Vitest 单元测试
├── Docs/          需求文档
├── public/        打包资源
├── release/       electron-builder 打包产物（gitignore）
└── out/           electron-vite 构建输出（gitignore）
```

进程边界说明：渲染进程不直接读写文件，一律通过 IPC 走主进程；`Shared/` 中的类型与 IPC 通道签名为并行开发冻结契约。

## 打包说明

```bash
# macOS
npm run package:mac
# 产物位于 release/，扩展名 .dmg

# Windows
npm run package:win
# 产物位于 release/，NSIS 安装器，可自定义安装路径

# 当前平台
npm run package
```

产物统一输出到 `release/`，文件名格式为 `EasySched-<version>-<os>-<arch>.<ext>`。

**macOS 首次打开提示**：dmg 未做代码签名，双击打开会被 Gatekeeper 拦截。请右键点击应用图标 → 选择「打开」→ 在弹窗中再次确认「打开」即可加入白名单。

## 测试说明

排课引擎与冲突检测的核心逻辑均为纯函数，使用 Vitest 进行单元测试，覆盖率目标 ≥ 80%。

```bash
npm test          # 单次运行全部用例
npm run test:watch  # 监听模式
```

## 许可证

MIT License。Copyright © 2026 EasySched。
