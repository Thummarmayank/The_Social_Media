import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../api'
import PostCard from '../components/PostCard'

export default function PostPage() {
  const { id } = useParams()
  const [post, setPost] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setPost(null); setError('')
    api.get(`/posts/${id}`).then(({ data }) => { if (active) setPost(data) })
      .catch((err) => { if (active) setError(err.response?.data?.message || 'Could not load this post.') })
    return () => { active = false }
  }, [id])
  return <section className="feed"><div className="page-title"><div><span className="eyebrow">POST</span><h1>Shared moment.</h1></div><Link className="secondary" to="/reels">Public posts</Link></div>{error ? <div className="empty">{error} <Link to="/reels">Browse public posts</Link></div> : post ? <PostCard post={post} onDelete={() => { setPost(null); setError('Post deleted.') }} onPublish={setPost} /> : <div className="empty">Loading post…</div>}</section>
}
