import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import api from '../api'
import PostCard from '../components/PostCard'
import { useAuth } from '../state/AuthContext'

export default function PublicPostsPage() {
  const { user } = useAuth()
  const [posts, setPosts] = useState([])
  const [ownPosts, setOwnPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  async function refresh() {
    setLoading(true); setError('')
    try {
      const [publicResponse, profileResponse] = await Promise.all([
        api.get('/posts/public'),
        api.get(`/users/${user.username}`),
      ])
      setPosts(publicResponse.data)
      setOwnPosts(profileResponse.data.posts.filter((post) => post.visibility === 'public').slice(0, 2))
    }
    catch (err) { setError(err.response?.data?.message || 'Could not load public posts.') }
    finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [])
  return <section className="feed"><div className="page-title"><div><span className="eyebrow">PUBLIC POSTS</span><h1>Reels</h1></div><button className="secondary" type="button" onClick={refresh} disabled={loading}><RefreshCw size={18} /> More posts</button></div><p className="public-intro">Photos shared with everyone. After you spend about 45 seconds viewing a post, its keywords help shape your next set. <Link to="/settings">Hide keywords</Link> you do not want to see.</p>{error && <p className="form-error" role="alert">{error}</p>}{loading ? <div className="empty">Loading public posts…</div> : <><h2 className="post-section-title">Your latest public posts</h2>{ownPosts.length ? <>{ownPosts.map((post) => <PostCard key={post._id} post={post} onDelete={(id) => setOwnPosts((items) => items.filter((item) => item._id !== id))} />)}<p className="section-empty"><Link to="/profile">See all your posts</Link></p></> : <p className="section-empty">Your public posts will appear here. <Link to="/upload">Share one</Link>.</p>}<h2 className="post-section-title">Discover public posts</h2>{posts.length ? posts.map((post) => <PostCard key={post._id} post={post} trackInterest />) : <p className="section-empty">No other public posts yet.</p>}</>}</section>
}
