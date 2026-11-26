import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true, lowercase: true, minlength: 3, maxlength: 30 },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true, minlength: 8, select: false },
  displayName: { type: String, trim: true, maxlength: 60 },
  bio: { type: String, trim: true, maxlength: 160, default: '' },
  avatar: { type: String, default: '' },
  isPrivate: { type: Boolean, default: true },
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  followRequests: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  mutedKeywords: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
  interestKeywords: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
  lastSeen: { type: Date, default: Date.now },
}, { timestamps: true })

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next()
  this.password = await bcrypt.hash(this.password, 12)
  next()
})
userSchema.methods.comparePassword = function comparePassword(candidate) { return bcrypt.compare(candidate, this.password) }
userSchema.methods.publicProfile = function publicProfile(viewerId) {
  const data = this.toObject()
  delete data.password
  const isSelf = viewerId && this._id.toString() === viewerId.toString()
  data.isFollowing = viewerId ? this.followers.some((id) => id.toString() === viewerId.toString()) : false
  data.hasRequested = viewerId ? this.followRequests.some((id) => id.toString() === viewerId.toString()) : false
  data.followsYou = viewerId ? this.following.some((id) => id.toString() === viewerId.toString()) : false
  data.canViewPosts = Boolean(isSelf || !this.isPrivate || data.isFollowing || data.followsYou)
  data.canMessage = Boolean(data.isFollowing || data.followsYou)
  data.followerCount = this.followers.length
  data.followingCount = this.following.length
  data.followRequestCount = isSelf ? this.followRequests.length : 0
  if (!isSelf) delete data.email
  delete data.lastSeen
  if (!isSelf) delete data.mutedKeywords
  delete data.interestKeywords
  delete data.followers
  delete data.following
  delete data.followRequests
  return data
}
export default mongoose.model('User', userSchema)
