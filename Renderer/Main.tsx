import ReactDOM from 'react-dom/client'
import { App } from './App'
import './Styles.css'

// 字体本地化（@fontsource）：离线可用，权重对齐 MainSchedule.css 的 font-weight 用法
import '@fontsource/fraunces/500.css'
import '@fontsource/fraunces/600.css'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@fontsource/noto-sans-sc/400.css'
import '@fontsource/noto-sans-sc/500.css'
import '@fontsource/noto-serif-sc/500.css'
import '@fontsource/noto-serif-sc/600.css'

// 不使用 React.StrictMode：避免 createCalendar 在 dev 下双挂载干扰（@event-calendar 已知坑）
const root_element = document.getElementById('root') as HTMLElement

ReactDOM.createRoot(root_element).render(<App />)
