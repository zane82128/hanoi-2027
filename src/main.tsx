import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { tripLink } from './features/trips/trips'
import './styles/styles.css'
import './styles/motion.css'
import './styles/theme.css'

const landingUrl = new URL(window.location.href)
const inviteId = landingUrl.searchParams.get('trip')
if (inviteId !== null) {
  landingUrl.searchParams.delete('trip')
  landingUrl.hash = /^[A-Za-z0-9]{20}$/.test(inviteId) ? tripLink(inviteId) : '#invalid-trip-link'
  window.history.replaceState(window.history.state, '', landingUrl)
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).catch(console.warn)
  })
}
