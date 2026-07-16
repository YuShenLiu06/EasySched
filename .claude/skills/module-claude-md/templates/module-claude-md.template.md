# {模块中文名} · 模块 CLAUDE.md

> 本文件由 `module-claude-md` skill 生成 / 维护，**禁止手写**。
> 全局统一规范见根 [`CLAUDE.md`]({ROOT}/CLAUDE.md)；本模块详情见其代码与共享契约。

<!--
  占位符约定（生成时由 module-claude-md skill 替换）：
    {ROOT}          = 回到项目根的相对路径（顶层模块 Electron/Renderer/Shared 用 .. ；Electron/Scheduler 等二级目录用 ../.. ）
    {模块名}        = 形如 electron / renderer / shared / scheduler / storage / tests
    {主信息源路径}  = 该模块最权威的代码或契约路径，如 Shared/Types.ts、Electron/Scheduler/Greedy.ts
-->

---

## 1. 模块定位

{一句话说明该模块的职责与在进程边界中的位置。
 例：renderer 是渲染进程，负责课表 UI、拖拽微调与状态管理；不直接读写文件，所有数据经 IPC 走主进程。}

> 主信息源：[`{主信息源路径}`]({ROOT}/{主信息源路径})

---

## 2. 职责边界

| 管 | 不管 |
|---|---|
| {该模块负责的事 1} | {交给别的模块 / 进程的事 1} |
| {该模块负责的事 2} | {交给别的模块 / 进程的事 2} |

---

## 3. 雷点·红线（模块特有）

> 全局性约束见根 `CLAUDE.md`（「进程边界」「MVP 约束」「命名规范」等章节，无统一编号）。此处只列**本模块特有**或对本模块**特别需要强调**的约束。

| # | 红线 | 说明 |
|---|---|---|
| **RS-1** | {模块特有约束} | {为什么 / 违反后果} |
| **RS-2** | {模块特有约束} | {为什么 / 违反后果} |

<!-- 对全局性约束在本模块的具体化，用「遵守根 CLAUDE.md「进程边界」：…」写法，例如：
| **RS-3** | 遵守根 CLAUDE.md「进程边界」 | renderer 不得引入 fs / 直接 fetch 本地文件；所有持久化一律经 window.easysched.* → IPC → 主进程。 |
-->

---

## 4. 关键要素

### 核心契约 / 类型
- `{类型或接口名}`（见 [`Shared/Types.ts`]({ROOT}/Shared/Types.ts)）：{一句说明}
- `{类型或接口名}`（见 [`Shared/Types.ts`]({ROOT}/Shared/Types.ts)）：{一句说明}

> 完整契约定义见 [`Shared/Types.ts`]({ROOT}/Shared/Types.ts) 与 [`Shared/Ipc.ts`]({ROOT}/Shared/Ipc.ts)（冻结，不得擅改）。

### 对外接口
<!-- 纯消费型模块（无对外导出，如 renderer）：把本表改为列出「消费的下游接口」+ 使用位置 + 用途。 -->
| 接口 / IPC 通道 | 说明 |
|---|---|
| {IPC 通道或导出函数} | {用途} |

### 依赖的其他模块
- **{模块名}**：{依赖关系 / 调用方向}
<!-- 含间接依赖时注明桥接方式，如：经 preload 桥（window.easysched）/ 事件总线 / IPC。 -->

---

## 5. 文档索引

| 文档 | 路径 | 说明 |
|---|---|---|
| 需求总览 | `{ROOT}/Docs/排课系统.md` | 排课目标与输入要求 |
| 业务流程 | `{ROOT}/Docs/排课系统-流程图.md` | 启动 / 新建课程 / 冲突处理流程 |
| 共享契约 | `{ROOT}/Shared/Types.ts`、`{ROOT}/Shared/Ipc.ts` | 主 / 渲染共享类型与 IPC 通道 |
| 根规范 | `{ROOT}/CLAUDE.md` | 统一命名 / 进程边界 / MVP 约束 |

---

## 6. 与根规范的关系

- 遵守根 [`CLAUDE.md`]({ROOT}/CLAUDE.md) 的「命名规范」与「进程边界」「MVP 约束」。
- 本文件的 RS-x 红线是**模块特有**补充，不覆写根规范。
- 命名 / 全局约束 / 技术栈若有冲突，以根 CLAUDE.md 为准并修正本文件。

---

*最后更新：{YYYY-MM-DD}（由 module-claude-md skill 维护）*
