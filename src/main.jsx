import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { ErrorBoundary } from './components/shared/ErrorBoundary.jsx'
import './styles/global.css'
import './styles/components.css'
import './styles/modern.css'
import './styles/home.css'
import './styles/stats.css'
import './styles/year.css'
import './styles/ai.css'
import { applyTheme, getSavedTheme } from './utils/theme.js'
import { startAnalytics } from './utils/analytics.js'

// Sync the browser/system bar colour (theme-color) with the saved or system theme on every load.
applyTheme(getSavedTheme())
startAnalytics()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>
)
