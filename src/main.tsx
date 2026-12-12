import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { readLogin } from './sharedItinerary'

const login = readLogin()
createRoot(document.getElementById('root')!).render(<StrictMode><App login={login} /></StrictMode>)
