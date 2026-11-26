import express from 'express'
import { randomUUID } from 'crypto'
import { writeFile, readFile, unlink } from 'fs/promises'
import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import streamifier from 'streamifier'
import Post from '../models/Post.js'
import cloudinary from '../config/cloudinary.js'
import { protect } from '../middleware/auth.js'
import upload from '../middleware/upload.js'
import asyncHandler from '../utils/asyncHandler.js'
import User from '../models/User.js'
import { canViewPost } from '../utils/relationships.js'
import { isMuted, mixPublicPosts, parseKeywords } from '../utils/discovery.js'
import presentPost from '../utils/presentPost.js'

const router = express.Router()
const uploadDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'uploads')
const privateUploadDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'uploads-private')
const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const withAuthor = (query) => query.populate('author', 'username avatar displayName').populate('comments.author', 'username avatar')
const publicPostQuery = async () => {
  const publicAuthors = await User.find({ isPrivate: false }).select('_id')
  return { $or: [
    { visibility: 'public' },
    { visibility: { $exists: false }, author: { $in: publicAuthors.map((user) => user._id) } },
  ] }
}
router.get('/feed', protect, asyncHandler(async (req, res) => {
  const ids = [req.user._id, ...req.user.following]
  const posts = await withAuthor(Post.find({ author: { $in: ids }, ...await publicPostQuery() }).sort({ createdAt: -1 }).limit(150))
  res.json(posts.filter((post) => post.author && !isMuted(post, req.user.mutedKeywords)).slice(0, 50).map(presentPost))
}))
router.get('/explore', protect, asyncHandler(async (req, res) => {
  const posts = await withAuthor(Post.find(await publicPostQuery()).sort({ createdAt: -1 }).limit(120))
  res.json(posts.filter((post) => post.author && !isMuted(post, req.user.mutedKeywords)).slice(0, 60).map(presentPost))
}))
router.get('/public', protect, asyncHandler(async (req, res) => {
  const posts = await withAuthor(Post.find(await publicPostQuery()).sort({ createdAt: -1 }).limit(300))
  res.json(mixPublicPosts(posts.filter((post) => post.author && !post.author._id.equals(req.user._id)), req.user.interestKeywords, req.user.mutedKeywords).map(presentPost))
}))
router.post('/', protect, upload.single('image'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a JPG, PNG, or WEBP image up to 10 MB' })
  if (!['public', 'private'].includes(req.body.visibility)) return res.status(400).json({ message: 'Choose public or private visibility' })
  const privatePost = req.body.visibility === 'private'
  const keywords = parseKeywords(req.body.keywords)
  let image, imagePublicId, imageFormat
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream({ folder: 'socialconnect/posts', resource_type: 'image', type: privatePost ? 'authenticated' : 'upload' }, (error, value) => error ? reject(error) : resolve(value))
      streamifier.createReadStream(req.file.buffer).pipe(uploadStream)
    })
    image = result.secure_url
    imagePublicId = privatePost ? `private:${result.public_id}` : result.public_id
    imageFormat = result.format
  } else {
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ message: 'Image storage is not configured' })
    const filename = `${randomUUID()}.${extensions[req.file.mimetype]}`
    await writeFile(resolve(privatePost ? privateUploadDirectory : uploadDirectory, filename), req.file.buffer)
    image = privatePost ? `private:${filename}` : `${req.protocol}://${req.get('host')}/uploads/${filename}`
    imagePublicId = `${privatePost ? 'local-private' : 'local'}:${filename}`
    imageFormat = extensions[req.file.mimetype]
  }
  let post
  try { post = await Post.create({ author: req.user._id, image, imagePublicId, imageFormat, caption: req.body.caption || '', visibility: req.body.visibility, keywords }) }
  catch (error) {
    if (imagePublicId?.startsWith('local:')) await unlink(resolve(uploadDirectory, imagePublicId.slice(6))).catch(() => {})
    if (imagePublicId?.startsWith('local-private:')) await unlink(resolve(privateUploadDirectory, imagePublicId.slice(14))).catch(() => {})
    if (imagePublicId?.startsWith('private:')) await cloudinary.uploader.destroy(imagePublicId.slice(8), { type: 'authenticated' }).catch(() => {})
    if (imagePublicId && !imagePublicId.includes(':')) await cloudinary.uploader.destroy(imagePublicId).catch(() => {})
    throw error
  }
  res.status(201).json(presentPost(await withAuthor(Post.findById(post._id))))
}))
router.get('/:id', protect, asyncHandler(async (req, res) => {
  const accessPost = await Post.findById(req.params.id).populate('author', 'isPrivate followers following')
  if (!accessPost?.author || !canViewPost(req.user, accessPost, accessPost.author)) return res.status(404).json({ message: 'Post not found' })
  const post = await withAuthor(Post.findById(accessPost._id))
  res.json(presentPost(post, !post.visibility && accessPost.author.isPrivate))
}))
router.get('/:id/image', protect, asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id).populate('author', 'isPrivate followers following')
  if (!post?.author || !canViewPost(req.user, post, post.author)) return res.status(404).json({ message: 'Image not found' })
  res.set('Cache-Control', 'private, no-store')
  if (post.imagePublicId?.startsWith('local-private:')) {
    const filename = post.imagePublicId.slice(14)
    if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(filename)) return res.status(404).json({ message: 'Image not found' })
    res.type(filename.endsWith('.png') ? 'png' : filename.endsWith('.webp') ? 'webp' : 'jpg')
    return res.send(await readFile(resolve(privateUploadDirectory, filename)))
  }
  if (post.imagePublicId?.startsWith('private:')) {
    const publicId = post.imagePublicId.slice(8)
    const url = cloudinary.url(publicId, { resource_type: 'image', type: 'authenticated', sign_url: true, secure: true, format: post.imageFormat })
    const response = await fetch(url)
    if (!response.ok) return res.status(502).json({ message: 'Image storage unavailable' })
    res.type(response.headers.get('content-type') || 'image/jpeg')
    return res.send(Buffer.from(await response.arrayBuffer()))
  }
  if (post.imagePublicId?.startsWith('local:')) {
    const filename = post.imagePublicId.slice(6)
    if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(filename)) return res.status(404).json({ message: 'Image not found' })
    res.type(filename.endsWith('.png') ? 'png' : filename.endsWith('.webp') ? 'webp' : 'jpg')
    return res.send(await readFile(resolve(uploadDirectory, filename)))
  }
  if (post.imagePublicId && /^https:\/\//.test(post.image)) {
    const response = await fetch(post.image)
    if (!response.ok) return res.status(502).json({ message: 'Image storage unavailable' })
    res.type(response.headers.get('content-type') || 'image/jpeg')
    return res.send(Buffer.from(await response.arrayBuffer()))
  }
  res.status(404).json({ message: 'Image not found' })
}))
router.post('/:id/like', protect, asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id).populate('author', 'isPrivate followers following')
  if (!post?.author) return res.status(404).json({ message: 'Post not found' })
  if (!canViewPost(req.user, post, post.author)) return res.status(403).json({ message: 'This post is private' })
  const liked = post.likes.some((id) => id.equals(req.user._id))
  liked ? post.likes.pull(req.user._id) : post.likes.push(req.user._id)
  await post.save()
  if (!liked && post.visibility === 'public' && post.keywords.length) {
    await User.updateOne({ _id: req.user._id }, { $addToSet: { interestKeywords: { $each: post.keywords } } })
  }
  res.json({ liked: !liked, count: post.likes.length })
}))
router.post('/:id/interest', protect, asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id).select('visibility keywords')
  if (!post || post.visibility !== 'public') return res.status(404).json({ message: 'Public post not found' })
  if (post.keywords.length) await User.updateOne({ _id: req.user._id }, { $addToSet: { interestKeywords: { $each: post.keywords } } })
  res.json({ saved: true })
}))
router.patch('/:id/visibility', protect, asyncHandler(async (req, res) => {
  if (req.body.visibility !== 'public') return res.status(400).json({ message: 'Choose public visibility' })
  const post = await Post.findOne({ _id: req.params.id, author: req.user._id })
  if (!post) return res.status(404).json({ message: 'Post not found' })
  post.visibility = 'public'
  await post.save()
  res.json(presentPost(await withAuthor(Post.findById(post._id))))
}))
router.post('/:id/comments', protect, asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id).populate('author', 'isPrivate followers following')
  if (!post?.author) return res.status(404).json({ message: 'Post not found' })
  if (!canViewPost(req.user, post, post.author)) return res.status(403).json({ message: 'This post is private' })
  if (!req.body.body?.trim()) return res.status(400).json({ message: 'Comment cannot be empty' })
  post.comments.push({ author: req.user._id, body: req.body.body.trim() }); await post.save()
  const populated = await withAuthor(Post.findById(post._id)); res.status(201).json(populated.comments.at(-1))
}))
router.delete('/:id', protect, asyncHandler(async (req, res) => {
  const post = await Post.findOne({ _id: req.params.id, author: req.user._id })
  if (!post) return res.status(404).json({ message: 'Post not found' })
  if (post.imagePublicId?.startsWith('local:')) {
    const filename = post.imagePublicId.slice(6)
    if (/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(filename)) await unlink(resolve(uploadDirectory, filename)).catch(() => {})
  } else if (post.imagePublicId?.startsWith('local-private:')) {
    const filename = post.imagePublicId.slice(14)
    if (/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(filename)) await unlink(resolve(privateUploadDirectory, filename)).catch(() => {})
  } else if (post.imagePublicId?.startsWith('private:')) await cloudinary.uploader.destroy(post.imagePublicId.slice(8), { type: 'authenticated' }).catch(() => {})
  else if (post.imagePublicId) await cloudinary.uploader.destroy(post.imagePublicId).catch(() => {})
  await post.deleteOne(); res.status(204).end()
}))
export default router
