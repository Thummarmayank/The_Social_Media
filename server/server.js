import dotenv from 'dotenv'
import http from 'http'
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'
import { mkdir } from 'fs/promises'
import express from 'express'
import cors from 'cors'
import { Server } from 'socket.io'
import jwt from 'jsonwebtoken'
import { connectDatabase } from './config/db.js'
import User from './models/User.js'
import authRoutes from './routes/auth.js'
import userRoutes from './routes/users.js'
import postRoutes from './routes/posts.js'
import conversationRoutes from './routes/conversations.js'

const serverDirectory = dirname(fileURLToPath(import.meta.url))
const uploadDirectory = resolve(serverDirectory, 'uploads')
const privateUploadDirectory = resolve(serverDirectory, 'uploads-private')
dotenv.config({ path: resolve(serverDirectory, '.env') })
if (process.env.NODE_ENV !== 'production') await mkdir(uploadDirectory, { recursive: true })
if (process.env.NODE_ENV !== 'production') await mkdir(privateUploadDirectory, { recursive: true })

const app = express(); const server = http.createServer(app)
const configuredOrigins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((origin) => origin.trim())
const isAllowedOrigin = (origin) => {
  if (!origin || configuredOrigins.includes(origin)) return true
  return process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
}
const corsOptions = { origin: (origin, done) => done(null, isAllowedOrigin(origin)), methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }
const io = new Server(server, { cors: corsOptions })
app.set('io', io)
app.use(cors(corsOptions)); app.use(express.json())
app.use('/uploads', express.static(uploadDirectory))
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }))
app.use('/api/auth', authRoutes); app.use('/api/users', userRoutes); app.use('/api/posts', postRoutes); app.use('/api/conversations', conversationRoutes)
app.use((err, _req, res, _next) => {
  console.error(err)
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Image must be 10 MB or smaller' })
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid ID' })
  if (err.name === 'MulterError' || err.name === 'ValidationError') return res.status(400).json({ message: err.message })
  if (err.code === 11000) return res.status(409).json({ message: 'This value is already in use' })
  res.status(err.status || 500).json({ message: err.message || 'Something went wrong' })
})

const onlineUsers = new Map()
io.use(async (socket, next) => {
  try { const { id } = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET); socket.user = await User.findById(id); if (!socket.user) throw Error(); next() } catch { next(new Error('Unauthorized')) }
})
io.on('connection', (socket) => {
  const id = socket.user._id.toString(); onlineUsers.set(id, socket.id); socket.join(`user:${id}`)
  socket.on('disconnect', async () => { if (onlineUsers.get(id) === socket.id) { onlineUsers.delete(id); await User.findByIdAndUpdate(id, { lastSeen: new Date() }) } })
})

const port = Number(process.env.PORT) || 5000
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error(`Port ${port} is already in use. Stop the existing API server before starting another.`)
  else console.error(error)
  process.exit(1)
})
connectDatabase().then(() => server.listen(port, () => console.log(`API running on port ${port}`))).catch((error) => { console.error(error); process.exit(1) })
