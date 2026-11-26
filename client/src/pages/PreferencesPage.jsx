import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api'
import { useAuth } from '../state/AuthContext'

export default function PreferencesPage() {
  const { user, setUser, signOut } = useAuth()
  const [muted, setMuted] = useState((user.mutedKeywords || []).join(', '))
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)
  async function save(event) {
    event.preventDefault(); setSaving(true); setStatus('')
    try { const { data } = await api.patch('/users/me', { mutedKeywords: muted }); setUser(data); setMuted((data.mutedKeywords || []).join(', ')); setStatus('Hidden keywords saved.') }
    catch (err) { setStatus(err.response?.data?.message || 'Could not save keywords.') }
    finally { setSaving(false) }
  }
  return <section className="narrow"><div className="page-title"><div><span className="eyebrow">PREFERENCES</span><h1>Settings.</h1></div></div><div className="settings-card"><form className="keyword-form" onSubmit={save}><label>Hide posts with these keywords<input value={muted} onChange={(event) => setMuted(event.target.value)} placeholder="e.g. sports, spoilers" maxLength="300" /><small>Separate words with commas. Matching posts from others will be hidden from your feed and their profiles.</small></label>{status && <p role="status" className={status === 'Hidden keywords saved.' ? 'success' : 'form-error'}>{status}</p>}<button className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save keywords'}</button></form><hr /><div><b>Profile</b><p>Update your name, photo, and account privacy.</p></div><Link className="secondary" to="/edit-profile">Manage profile</Link><hr /><div><b>Sign out</b><p>End this session on this device.</p></div><button className="danger-text" onClick={signOut}>Log out</button></div></section>
}
