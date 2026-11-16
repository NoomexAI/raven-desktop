import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { QuickAccess } from './components/QuickAccess'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.hash === '#quick-access' ? <QuickAccess /> : <App />}
  </StrictMode>
)
