import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import { validShareToken, validTripId } from './features/trips/tripSharingModels'
import './styles/styles.css'
import './styles/motion.css'
import './styles/theme.css'

const landingUrl = new URL(window.location.href)
const inviteId = landingUrl.searchParams.get('trip')
const view = landingUrl.searchParams.get('view')
const edit = landingUrl.searchParams.get('edit')
if (inviteId !== null || view !== null || edit !== null) {
  const valid = inviteId && validTripId(inviteId) && ['trip','view','edit'].every(key => landingUrl.searchParams.getAll(key).length <= 1)
  const route = valid && view === null && edit === null ? `#shared/${inviteId}/legacy`
    : valid && view !== null && edit === null && validShareToken(view) ? `#shared/${inviteId}/view/${view}`
    : valid && edit !== null && view === null && validShareToken(edit) ? `#shared/${inviteId}/edit/${edit}`
    : '#invalid-trip-link'
  for (const key of ['trip','view','edit']) landingUrl.searchParams.delete(key)
  landingUrl.hash = route
  window.history.replaceState(window.history.state, '', landingUrl)
}


createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).catch(console.warn)
  })
}
