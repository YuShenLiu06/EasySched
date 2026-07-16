import { app, BrowserWindow } from 'electron'
import { join } from 'path'
import { ipc_register } from './Ipc/Handlers'

// 创建主窗口
function window_create(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'EasySched 排课系统',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // 开发环境加载 electron-vite 的 renderer dev server；生产加载打包文件
  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

void app.whenReady().then(() => {
  ipc_register()
  window_create()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) window_create()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
