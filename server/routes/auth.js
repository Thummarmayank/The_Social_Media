import express from 'express'
import User from '../models/User.js'
import asyncHandler from '../utils/asyncHandler.js'
import { makeToken, protect } from '../middleware/auth.js'
import { usernamePattern } from '../utils/username.js'

const router = express.Router()
const session = (user) => ({ token: makeToken(user._id), user: user.publicProfile(user._id) })

router.post('/register', asyncHandler(async (req, res) => {
  const username = req.body.username?.trim()
  const email = req.body.email?.trim()
  const { password, displayName } = req.body
  if (!username || !email || !password) return res.status(400).json({ message: 'Username, email, and password are required' })
  if (!usernamePattern.test(username)) return res.status(400).json({ message: 'Username must use 3–30 letters, numbers, underscores, or @ (not at the start)' })
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email address' })
  if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters' })
  if (await User.exists({ $or: [{ email: email.toLowerCase() }, { username: username.toLowerCase() }] })) return res.status(409).json({ message: 'Email or username is already in use' })
  const user = await User.create({ username, email, password, displayName: displayName || username })
  res.status(201).json(session(user))
}))
router.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body
  const user = await User.findOne({ username: username?.trim().toLowerCase() }).select('+password')
  if (!user || !(await user.comparePassword(password || ''))) return res.status(401).json({ message: 'Username or password is incorrect' })
  res.json(session(user))
}))
router.get('/me', protect, (req, res) => res.json(req.user.publicProfile(req.user._id)))
export default router
