import { useEffect } from 'react'
import { use_store } from '@renderer/Store/Store'
import { Onboarding } from '@renderer/Views/Onboarding/Onboarding'
import { MainSchedule } from '@renderer/Views/MainSchedule/MainSchedule'

export function App() {
  const { view, data_load } = use_store()

  // 启动时加载数据
  useEffect(() => {
    data_load()
  }, [])

  // 根据视图状态渲染不同界面
  if (view === 'onboarding') {
    return <Onboarding />
  }

  if (view === 'main') {
    return <MainSchedule />
  }

  // 加载中状态
  return (
    <div className="app">
      <p>加载中...</p>
    </div>
  )
}
