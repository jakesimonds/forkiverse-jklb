import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './lib/AuthContext'
import { SettingsProvider } from './lib/SettingsContext'
import { ToastProvider } from './lib/ToastContext'
import { processOAuthCallbackBeforeRender } from './lib/auth'

// Process OAuth callback BEFORE React mounts — avoids StrictMode double-fire issues.
// If we're on /oauth/callback?code=...&state=..., exchange the code for a token
// and save the session to localStorage. Then React can just read it normally.
const preAuthResult = await processOAuthCallbackBeforeRender();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider preAuthSession={preAuthResult}>
      <SettingsProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </SettingsProvider>
    </AuthProvider>
  </StrictMode>,
)
