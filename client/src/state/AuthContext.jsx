import { createContext, useContext, useEffect, useState } from 'react'
import api from '../api'

const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); const [loading, setLoading] = useState(true); const [sessionError, setSessionError] = useState('')
  async function refreshSession() {
    const token = localStorage.getItem('socialconnect_token')
    if (!token) { setLoading(false); return }
    setLoading(true); setSessionError('')
    try { const { data } = await api.get('/auth/me'); setUser(data) }
    catch (error) {
      if (error.response?.status === 401) { localStorage.removeItem('socialconnect_token'); setUser(null) }
      else setSessionError('Could not connect to the API. Check that the server is running.')
    } finally { setLoading(false) }
  }
  useEffect(() => { refreshSession() }, [])
  const signIn = (session) => { localStorage.setItem('socialconnect_token', session.token); setSessionError(''); setUser(session.user) }
  const signOut = () => { localStorage.removeItem('socialconnect_token'); setSessionError(''); setUser(null) }
  return <AuthContext.Provider value={{ user, setUser, loading, sessionError, refreshSession, signIn, signOut }}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
