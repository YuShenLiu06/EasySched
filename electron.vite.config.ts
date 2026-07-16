import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// EasySched 构建配置：主进程/预加载/渲染三入口，业务目录大驼峰
export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'Electron/Main.ts') },
        output: { entryFileNames: '[name].js' }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'Electron/Preload.ts') },
        output: { entryFileNames: '[name].js' }
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'Renderer'),
    server: {
      port: 5700, // 固定端口，便于浏览器打开 http://localhost:5700 调试 UI
      strictPort: true // 端口被占时报错而非换端口，确保地址固定
    },
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'Renderer/index.html') }
      }
    },
    resolve: {
      alias: {
        '@renderer': resolve(__dirname, 'Renderer'),
        '@shared': resolve(__dirname, 'Shared')
      }
    },
    plugins: [react()]
  }
})
