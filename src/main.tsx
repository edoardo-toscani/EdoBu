import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// The font is served by EdoBu itself (not Google), so no visitor data goes to Google
import '@fontsource/schibsted-grotesk/400.css'
import '@fontsource/schibsted-grotesk/500.css'
import '@fontsource/schibsted-grotesk/600.css'
import '@fontsource/schibsted-grotesk/700.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Makes the app installable on the phone (only on the live site, not while developing)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    // Not installable on this browser; the app still works normally
  })
}
