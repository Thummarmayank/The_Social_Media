import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ImagePlus } from 'lucide-react'
import api from '../api'

export default function CreatePostPage() {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [caption, setCaption] = useState('')
  const [visibility, setVisibility] = useState('private')
  const [keywords, setKeywords] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [savedMismatch, setSavedMismatch] = useState(false)
  const navigate = useNavigate()
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  function pick(event) {
    const image = event.target.files?.[0]
    if (!image) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 10 * 1024 * 1024) {
      setError('Choose a JPG, PNG, or WEBP image up to 10 MB.')
      return
    }
    setError(''); setFile(image); setPreview(URL.createObjectURL(image))
  }
  async function submit(event) {
    event.preventDefault()
    if (!file) return setError('Choose an image to share.')
    setPending(true); setError('')
    const body = new FormData()
    body.append('image', file)
    body.append('caption', caption)
    body.append('visibility', visibility)
    body.append('keywords', keywords)
    try {
      const { data } = await api.post('/posts', body)
      if (data.visibility !== visibility) {
        setSavedMismatch(true)
        setError('Your post was saved, but its visibility did not match your choice. Check it on your profile before sharing the link.')
        return
      }
      navigate(data.visibility === 'public' ? '/reels' : '/profile')
    }
    catch (err) { setError(err.response?.data?.message || 'Upload failed') }
    finally { setPending(false) }
  }
  return <section className="narrow"><div className="page-title"><div><span className="eyebrow">CREATE</span><h1>Share a moment.</h1></div></div><form className="upload-card" onSubmit={submit}><label className={`dropzone ${preview ? 'has-image' : ''}`}>{preview ? <img src={preview} alt="Upload preview" /> : <><ImagePlus size={34} /><b>Choose a photo</b><span>JPG, PNG, or WEBP · up to 10 MB</span></>}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} /></label><label>Caption<textarea value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Tell the story behind this photo…" maxLength="2200" rows="4" /></label><fieldset className="visibility-options"><legend>Who can see this post?</legend><label><input type="radio" name="visibility" value="private" checked={visibility === 'private'} onChange={() => setVisibility('private')} /><span><b>Private</b><small>Only on your profile, for your followers and people you follow.</small></span></label><label><input type="radio" name="visibility" value="public" checked={visibility === 'public'} onChange={() => setVisibility('public')} /><span><b>Public</b><small>Everyone can see it in Reels and Explore.</small></span></label></fieldset><label>Keywords<input value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="art, nature, travel" maxLength="300" /><small>Add up to 10 comma-separated keywords to help people find similar public posts.</small></label>{error && <p className="form-error" role="alert">{error}</p>}{savedMismatch && <Link className="secondary" to="/profile">Open your profile</Link>}<button type="submit" className="primary wide" disabled={pending || savedMismatch}>{pending ? 'Publishing…' : 'Publish post'}</button></form></section>
}
