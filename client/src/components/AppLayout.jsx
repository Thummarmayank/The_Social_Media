import { NavLink, Outlet } from 'react-router-dom'
import { Bell, Compass, Film, House, ImagePlus, LogOut, MessageCircle, Moon, Search, Settings, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../state/AuthContext'
import Avatar from './Avatar'
const links = [[House, 'Home', '/'], [Compass, 'Explore', '/explore'], [Film, 'Reels', '/reels'], [ImagePlus, 'Create', '/upload'], [MessageCircle, 'Messages', '/messages'], [Bell, 'Requests', '/notifications']]
export default function AppLayout() {
  const { user, signOut } = useAuth(); const [dark, setDark] = useState(localStorage.getItem('sc_theme') === 'dark')
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('sc_theme', dark ? 'dark' : 'light') }, [dark])
  return <div className="app-shell"><aside className="sidebar"><NavLink className="brand" to="/"><span>✦</span> The Social Media</NavLink><nav>{links.map(([Icon, label, to]) => <NavLink key={to} className="nav-link" to={to} end={to === '/'}><Icon size={21} /><span>{label}</span></NavLink>)}</nav><div className="sidebar-bottom"><button className="nav-link" onClick={() => setDark(!dark)}><Moon size={21} /><span>{dark ? 'Light mode' : 'Dark mode'}</span></button><NavLink className="nav-link" to="/settings"><Settings size={21} /><span>Settings</span></NavLink><NavLink className="account" to="/profile"><Avatar user={user} /><span><b>{user.displayName || user.username}</b><small>@{user.username}</small></span></NavLink><button className="nav-link danger" onClick={signOut}><LogOut size={21} /><span>Log out</span></button></div></aside><header className="mobile-header"><b className="brand">✦ The Social Media</b><NavLink to="/explore"><Search /></NavLink></header><main className="content"><Outlet /></main><nav className="mobile-nav">{links.map(([Icon, label, to]) => <NavLink key={to} to={to} end={to === '/'} aria-label={label}><Icon /></NavLink>)}<NavLink to="/profile"><UserRound /></NavLink></nav></div>
}
