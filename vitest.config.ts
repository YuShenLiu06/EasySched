import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

// 单测配置：聚焦排课引擎/冲突检测等纯逻辑，Node 环境
export default defineConfig({
  test: {
    environment: 'node',
    include: ['Tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['Electron/Scheduler/**/*.ts'],
      reporter: ['text', 'html']
    }
  },
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'Shared'),
      '@electron': resolve(__dirname, 'Electron')
    }
  }
})
