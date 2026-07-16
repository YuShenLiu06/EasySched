import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import './Styles.css'

const root_element = document.getElementById('root') as HTMLElement

ReactDOM.createRoot(root_element).render(
  <StrictMode>
    <App />
  </StrictMode>
)
