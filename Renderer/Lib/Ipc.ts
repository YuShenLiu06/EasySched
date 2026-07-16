import type { EasySchedApi } from '@shared/Ipc'

// 渲染进程 IPC 客户端：统一从 window.easysched 调用，禁止直接访问 fs / ipcRenderer
const api = (window as unknown as { easysched: EasySchedApi }).easysched

export const ipc = api
