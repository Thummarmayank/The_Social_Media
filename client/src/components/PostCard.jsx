import { Heart, MessageCircle, Send, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import api from '../api'
import { useAuth } from '../state/AuthContext'
import Avatar from './Avatar'
import PostImage from './PostImage'
function timeAgo(date) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`
  return `${Math.floor(minutes / 1440)}d ago`
}
export default function PostCard({ post, onDelete, onPublish, trackInterest = false }) {
  const { user } = useAuth(); const [likes, setLikes] = useState(post.likes || []); const [comments, setComments] = useState(post.comments || []); const [comment, setComment] = useState(''); const [busy, setBusy] = useState(false); const [likePending, setLikePending] = useState(false); const [showAllComments, setShowAllComments] = useState(false); const [error, setError] = useState(''); const [status, setStatus] = useState(''); const commentInput = useRef(null); const card = useRef(null)
  useEffect(() => { setLikes(post.likes || []); setComments(post.comments || []) }, [post._id, post.likes, post.comments])
  useEffect(() => {
    if (!trackInterest || post.visibility !== 'public' || !post.keywords?.length || !card.current) return
    let timer; let visible = false; let sent = false
    const stop = () => { clearTimeout(timer); timer = undefined }
    const start = () => {
      if (!visible || document.hidden || sent || timer) return
      timer = setTimeout(() => { sent = true; api.post(`/posts/${post._id}/interest`).catch(() => {}); timer = undefined }, 45000)
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting && entry.intersectionRatio >= 0.5; visible ? start() : stop() }, { threshold: [0, 0.5] })
    const onVisibility = () => document.hidden ? stop() : start()
    observer.observe(card.current)
    document.addEventListener('visibilitychange', onVisibility)
    return () => { stop(); observer.disconnect(); document.removeEventListener('visibilitychange', onVisibility) }
  }, [post._id, post.visibility, trackInterest])
  const liked = likes.some((item) => (item._id || item).toString() === user._id)
  async function toggleLike() { if (likePending) return; const previous = likes; setLikePending(true); setLikes(liked ? likes.filter((x) => (x._id || x).toString() !== user._id) : [...likes, user._id]); try { await api.post(`/posts/${post._id}/like`) } catch { setLikes(previous); setError('Could not update this like.') } finally { setLikePending(false) } }
  async function addComment(e) { e.preventDefault(); if (!comment.trim() || busy) return; setBusy(true); setError(''); try { const { data } = await api.post(`/posts/${post._id}/comments`, { body: comment }); setComments([...comments, data]); setComment('') } catch (err) { setError(err.response?.data?.message || 'Could not post this comment.') } finally { setBusy(false) } }
  async function makePublic() { setError(''); try { const { data } = await api.patch(`/posts/${post._id}/visibility`, { visibility: 'public' }); onPublish?.(data) } catch (err) { setError(err.response?.data?.message || 'Could not make this post public.') } }
  return <article className="post-card" ref={card}><div className="post-head"><Link to={`/profile/${post.author.username}`}><Avatar user={post.author} /></Link><Link className="author" to={`/profile/${post.author.username}`}><b>{post.author.displayName || post.author.username}</b><small>@{post.author.username} · {timeAgo(post.createdAt)} · {post.visibility === 'private' ? 'Private' : 'Public'}</small></Link>{post.author._id === user._id && <div className="post-owner-actions">{post.visibility !== 'public' && <button type="button" className="post-publish-button" onClick={makePublic}>Make public</button>}<button type="button" className="icon-button quiet" aria-label="Delete post" onClick={async () => { if (confirm('Delete this post?')) { try { await api.delete(`/posts/${post._id}`); onDelete?.(post._id) } catch (err) { setError(err.response?.data?.message || 'Could not delete this post.') } } }}><Trash2 size={18} /> Delete</button></div>}</div><PostImage className="post-image" post={post} alt={post.caption || 'Shared post'} /><div className="post-actions"><button type="button" className={liked ? 'liked' : ''} onClick={toggleLike} disabled={likePending} aria-label={liked ? 'Unlike post' : 'Like post'}><Heart fill={liked ? 'currentColor' : 'none'} /> {liked ? 'Unlike' : 'Like'} {likes.length || ''}</button><button type="button" onClick={() => commentInput.current?.focus()} aria-label="Write a comment"><MessageCircle /> Comment {comments.length || ''}</button><button type="button" aria-label="Share post" onClick={async () => { const url = `${window.location.origin}/post/${post._id}`; try { if (navigator.share) await navigator.share({ title: post.visibility === 'private' ? 'Private post' : 'The Social Media post', text: post.visibility === 'private' ? 'Only connected people can open this post.' : undefined, url }); else { await navigator.clipboard.writeText(url); setStatus(post.visibility === 'private' ? 'Link copied. Only connected people can open this private post.' : 'Post link copied.') } } catch (err) { if (err.name !== 'AbortError') setError('Could not share this post.') } }}><Send /> Share</button></div>{post.caption && <p className="caption"><Link to={`/profile/${post.author.username}`}><b>{post.author.username}</b></Link> {post.caption}</p>}{post.keywords?.length > 0 && <p className="post-keywords">{post.keywords.map((word) => <span key={word}>#{word.replaceAll(' ', '')}</span>)}</p>}{comments.length > 2 && <button type="button" className="show-comments" onClick={() => setShowAllComments(!showAllComments)}>{showAllComments ? "Show fewer comments" : `View all ${comments.length} comments`}</button>}<div className="comments">{(showAllComments ? comments : comments.slice(-2)).map((item) => <p key={item._id}><b>{item.author?.username || 'Unknown user'}</b> {item.body}</p>)}</div>{error && <p className="post-error" role="alert">{error}</p>}{status && <p className="post-success" role="status">{status}</p>}<form className="comment-form" onSubmit={addComment}><input ref={commentInput} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment…" maxLength="500" aria-label="Add a comment" /><button type="submit" disabled={!comment.trim() || busy}>Post</button></form></article>
}
