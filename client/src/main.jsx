import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './state/AuthContext'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './styles.css'
import './responsive.css'
import './final.css'
import './message-responsive.css'
import './public-posts.css'

createRoot(document.getElementById('root')).render(<ErrorBoundary><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></ErrorBoundary>)
