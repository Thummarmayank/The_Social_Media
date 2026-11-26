import jwt from 'jsonwebtoken'
import User from '../models/User.js'

export async function protect(req, res, next) {
  const token = req.headers.authorization?.startsWith('Bearer ') && req.headers.authorization.split(' ')[1]
  if (!token) return res.status(401).json({ message: 'Authentication required' })
  try {
    const { id } = jwt.verify(token, process.env.JWT_SECRET)
    req.user = await User.findById(id)
    if (!req.user) return res.status(401).json({ message: 'Account not found' })
    next()
  } catch { res.status(401).json({ message: 'Invalid or expired session' }) }
}

export const makeToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' })
