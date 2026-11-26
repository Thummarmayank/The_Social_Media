import express from 'express'
import User from '../models/User.js'
import Post from '../models/Post.js'
import { protect } from '../middleware/auth.js'
import asyncHandler from '../utils/asyncHandler.js'
import { canViewPost, canViewPosts } from '../utils/relationships.js'
import { isMuted, parseKeywords } from '../utils/discovery.js'
import presentPost from '../utils/presentPost.js'

const router = express.Router()
router.get('/search', protect, asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 50)
  if (!q) return res.json([])
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const users = await User.find({ username: { $regex: escaped, $options: 'i' } }).limit(20)
  res.json(users.map((user) => user.publicProfile(req.user._id)))
}))
router.get('/:username', protect, asyncHandler(async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase() })
  if (!user) return res.status(404).json({ message: 'User not found' })
  const allowed = canViewPosts(req.user, user)
  const allPosts = await Post.find({ author: user._id }).sort({ createdAt: -1 }).populate('author', 'username avatar displayName').populate('comments.author', 'username avatar')
  const posts = allPosts.filter((post) => canViewPost(req.user, post, user) && (user._id.equals(req.user._id) || !isMuted(post, req.user.mutedKeywords)))
  res.json({ user: user.publicProfile(req.user._id), posts: posts.map((post) => presentPost(post, !post.visibility && user.isPrivate)), canViewPosts: allowed || posts.length > 0 })
}))
router.get('/:username/:list(followers|following)', protect, asyncHandler(async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase() })
  if (!user) return res.status(404).json({ message: 'User not found' })
  if (!canViewPosts(req.user, user)) return res.status(403).json({ message: 'Follow this private account to view its connections' })
  const users = await User.find({ _id: { $in: user[req.params.list] } }).sort({ username: 1 })
  res.json({ title: `${user.displayName || user.username}'s ${req.params.list}`, users: users.map((item) => item.publicProfile(req.user._id)) })
}))
router.get('/me/follow-requests', protect, asyncHandler(async (req, res) => {
  const users = await User.find({ _id: { $in: req.user.followRequests } }).sort({ username: 1 })
  res.json(users.map((user) => user.publicProfile(req.user._id)))
}))
router.patch('/me', protect, asyncHandler(async (req, res) => {
  for (const key of ['displayName', 'bio', 'avatar']) {
    if (typeof req.body[key] === 'string') req.user[key] = req.body[key]
  }
  if (typeof req.body.isPrivate === 'boolean' && req.body.isPrivate !== req.user.isPrivate) {
    await Post.updateMany({ author: req.user._id, visibility: { $exists: false } }, { $set: { visibility: req.user.isPrivate ? 'private' : 'public' } })
    req.user.isPrivate = req.body.isPrivate
  }
  if (req.body.mutedKeywords !== undefined) req.user.mutedKeywords = parseKeywords(req.body.mutedKeywords)
  await req.user.save()
  res.json(req.user.publicProfile(req.user._id))
}))
router.post('/:id/follow', protect, asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id)
  if (!target) return res.status(404).json({ message: 'User not found' })
  if (target._id.equals(req.user._id)) return res.status(400).json({ message: 'You cannot follow yourself' })
  const alreadyFollowing = req.user.following.some((id) => id.equals(target._id))
  const alreadyRequested = target.followRequests.some((id) => id.equals(req.user._id))
  if (alreadyFollowing) {
    req.user.following.pull(target._id); target.followers.pull(req.user._id)
  } else if (alreadyRequested) {
    target.followRequests.pull(req.user._id)
  } else if (target.isPrivate) {
    target.followRequests.push(req.user._id)
  } else { req.user.following.push(target._id); target.followers.push(req.user._id) }
  await Promise.all([req.user.save(), target.save()])
  res.json({ following: !alreadyFollowing && !alreadyRequested && !target.isPrivate, requested: !alreadyFollowing && !alreadyRequested && target.isPrivate, followers: target.followers.length, followingCount: target.following.length })
}))
router.post('/follow-requests/:id/accept', protect, asyncHandler(async (req, res) => {
  const requester = await User.findById(req.params.id)
  if (!requester || !req.user.followRequests.some((id) => id.equals(req.params.id))) return res.status(404).json({ message: 'Follow request not found' })
  req.user.followRequests.pull(requester._id)
  if (!requester.following.some((id) => id.equals(req.user._id))) requester.following.push(req.user._id)
  if (!req.user.followers.some((id) => id.equals(requester._id))) req.user.followers.push(requester._id)
  await Promise.all([requester.save(), req.user.save()])
  res.json({ accepted: true })
}))
router.post('/follow-requests/:id/decline', protect, asyncHandler(async (req, res) => {
  if (!req.user.followRequests.some((id) => id.equals(req.params.id))) return res.status(404).json({ message: 'Follow request not found' })
  req.user.followRequests.pull(req.params.id)
  await req.user.save()
  res.json({ declined: true })
}))
export default router
