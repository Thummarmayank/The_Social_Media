import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './state/AuthContext'
import AuthPage from './pages/AuthPage'
import AppLayout from './components/AppLayout'
import { FeedPage, ExplorePage, ProfilePage, ConnectionsPage, EditProfilePage, NotificationsPage } from './pages/Pages'
import MessagesPage from './pages/MessagesPage'
import PublicPostsPage from './pages/PublicPostsPage'
import CreatePostPage from './pages/CreatePostPage'
import PreferencesPage from './pages/PreferencesPage'
import PostPage from './pages/PostPage'

function Protected() { const { loading, user, sessionError, refreshSession } = useAuth(); if (loading) return <div className="screen-center">Loading The Social Media…</div>; if (sessionError && !user) return <div className="screen-center connection-error"><p>{sessionError}</p><button type="button" className="primary" onClick={refreshSession}>Try again</button></div>; return user ? <AppLayout /> : <Navigate to="/login" replace /> }
function Public({ mode }) { const { loading, user } = useAuth(); if (loading) return <div className="screen-center">Loading The Social Media…</div>; return user ? <Navigate to="/" replace /> : <AuthPage mode={mode} /> }
export default function App() { return <Routes><Route path="/login" element={<Public mode="login" />} /><Route path="/register" element={<Public mode="register" />} /><Route element={<Protected />}><Route path="/" element={<FeedPage />} /><Route path="/explore" element={<ExplorePage />} /><Route path="/reels" element={<PublicPostsPage />} /><Route path="/post/:id" element={<PostPage />} /><Route path="/upload" element={<CreatePostPage />} /><Route path="/profile/:username/:list" element={<ConnectionsPage />} /><Route path="/profile/:username" element={<ProfilePage />} /><Route path="/profile" element={<ProfilePage />} /><Route path="/edit-profile" element={<EditProfilePage />} /><Route path="/messages" element={<MessagesPage />} /><Route path="/notifications" element={<NotificationsPage />} /><Route path="/settings" element={<PreferencesPage />} /></Route><Route path="*" element={<Navigate to="/" replace />} /></Routes> }
