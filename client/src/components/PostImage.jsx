import { useEffect, useState } from 'react'
import api from '../api'

export default function PostImage({ post, ...props }) {
  const [source, setSource] = useState(post.privateImage ? '' : post.image)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    setFailed(false)
    if (!post.privateImage) { setSource(post.image); return }
    let active = true; let objectUrl
    setSource('')
    api.get(`/posts/${post._id}/image`, { responseType: 'blob' }).then(({ data }) => {
      objectUrl = URL.createObjectURL(data)
      if (active) setSource(objectUrl)
      else URL.revokeObjectURL(objectUrl)
    }).catch(() => { if (active) { setSource(''); setFailed(true) } })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [post._id, post.image, post.privateImage, retry])
  return source ? <img {...props} src={source} onError={() => { setSource(''); setFailed(true) }} /> : <div className={`${props.className || ''} image-placeholder`}>{failed ? <>Photo unavailable <button type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button></> : 'Loading photo…'}</div>
}
