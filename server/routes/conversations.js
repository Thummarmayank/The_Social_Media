import express from 'express'
import Conversation from '../models/Conversation.js'
import Message from '../models/Message.js'
import User from '../models/User.js'
import { protect } from '../middleware/auth.js'
import asyncHandler from '../utils/asyncHandler.js'
import { isConnected } from '../utils/relationships.js'

const router = express.Router()
router.get('/contacts', protect, asyncHandler(async (req, res) => {
  const contactIds = [...new Set([...req.user.following.map(String), ...req.user.followers.map(String)])]
  const contacts = await User.find({ _id: { $in: contactIds } }).sort({ displayName: 1, username: 1 })
  res.json(contacts.map((user) => user.publicProfile(req.user._id)))
}))
router.get('/', protect, asyncHandler(async (req, res) => {
  const contactIds = new Set([...req.user.following.map(String), ...req.user.followers.map(String)])
  const conversations = await Conversation.find({ participants: req.user._id })
    .populate('participants', 'username displayName avatar lastSeen').populate('lastMessage').sort({ updatedAt: -1 })
  const visible = conversations.filter((conversation) => conversation.participants.some((person) => person && person._id.toString() !== req.user._id.toString() && contactIds.has(person._id.toString())))
  const data = await Promise.all(visible.map(async (conversation) => ({ ...conversation.toObject(), unreadCount: await Message.countDocuments({ conversation: conversation._id, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id }, deletedAt: null }) })))
  res.json(data)
}))
router.post('/', protect, asyncHandler(async (req, res) => {
  const other = await User.findById(req.body.userId)
  if (!other || other._id.equals(req.user._id)) return res.status(400).json({ message: 'Choose another user' })
  if (!isConnected(req.user, other)) return res.status(403).json({ message: 'You can message this account after the follow request is accepted' })
  let conversation = await Conversation.findOne({ participants: { $all: [req.user._id, other._id], $size: 2 } })
  if (!conversation) conversation = await Conversation.create({ participants: [req.user._id, other._id] })
  res.status(201).json(await conversation.populate('participants', 'username displayName avatar lastSeen'))
}))
router.post('/:id/messages', protect, asyncHandler(async (req, res) => {
  const conversation = await Conversation.findOne({ _id: req.params.id, participants: req.user._id })
  if (!conversation || !req.body.text?.trim()) return res.status(400).json({ message: 'Message cannot be empty' })
  const participants = await User.find({ _id: { $in: conversation.participants } })
  if (participants.length !== 2 || !isConnected(participants[0], participants[1])) return res.status(403).json({ message: 'Messaging is available after a follow request is accepted' })
  const message = await Message.create({ conversation: conversation._id, sender: req.user._id, text: req.body.text.trim(), readBy: [req.user._id] })
  conversation.lastMessage = message._id; await conversation.save()
  const payload = await message.populate('sender', 'username avatar')
  conversation.participants.forEach((participant) => req.app.get('io')?.to(`user:${participant}`).emit('message:new', payload))
  res.status(201).json(payload)
}))
router.get('/:id/messages', protect, asyncHandler(async (req, res) => {
  const conversation = await Conversation.findOne({ _id: req.params.id, participants: req.user._id })
  if (!conversation) return res.status(404).json({ message: 'Conversation not found' })
  const participants = await User.find({ _id: { $in: conversation.participants } })
  if (participants.length !== 2 || !isConnected(participants[0], participants[1])) return res.status(403).json({ message: 'Messaging is available after a follow request is accepted' })
  const unread = await Message.find({ conversation: conversation._id, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id }, deletedAt: null }).select('_id sender')
  if (unread.length) {
    await Message.updateMany({ _id: { $in: unread.map((message) => message._id) } }, { $addToSet: { readBy: req.user._id } })
    const io = req.app.get('io')
    unread.forEach((message) => io?.to(`user:${message.sender}`).emit('message:read', { conversationId: conversation._id.toString(), messageId: message._id.toString(), readerId: req.user._id.toString() }))
  }
  const messages = await Message.find({ conversation: conversation._id }).populate('sender', 'username avatar').sort({ createdAt: 1 })
  res.json(messages)
}))
router.patch('/:conversationId/messages/:messageId', protect, asyncHandler(async (req, res) => {
  const text = req.body.text?.trim()
  if (!text) return res.status(400).json({ message: 'Message cannot be empty' })
  const message = await Message.findOne({ _id: req.params.messageId, conversation: req.params.conversationId, sender: req.user._id, deletedAt: null })
  if (!message) return res.status(404).json({ message: 'Message is unavailable for editing' })
  message.text = text; message.editedAt = new Date(); await message.save()
  const conversation = await Conversation.findById(message.conversation)
  const payload = await message.populate('sender', 'username avatar')
  conversation?.participants.forEach((participant) => req.app.get('io')?.to(`user:${participant}`).emit('message:updated', payload))
  res.json(payload)
}))
router.delete('/:conversationId/messages/:messageId', protect, asyncHandler(async (req, res) => {
  const message = await Message.findOne({ _id: req.params.messageId, conversation: req.params.conversationId, sender: req.user._id, deletedAt: null })
  if (!message) return res.status(404).json({ message: 'Message is unavailable for deletion' })
  message.text = ''; message.deletedAt = new Date(); await message.save()
  const conversation = await Conversation.findById(message.conversation)
  const payload = await message.populate('sender', 'username avatar')
  conversation?.participants.forEach((participant) => req.app.get('io')?.to(`user:${participant}`).emit('message:updated', payload))
  res.json(payload)
}))
export default router
