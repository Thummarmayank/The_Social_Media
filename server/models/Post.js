import mongoose from 'mongoose'

const postSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  image: { type: String, required: true },
  imagePublicId: String,
  imageFormat: String,
  caption: { type: String, trim: true, maxlength: 2200, default: '' },
  visibility: { type: String, enum: ['public', 'private'], index: true },
  keywords: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  comments: [{ author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, body: { type: String, trim: true, maxlength: 500, required: true }, createdAt: { type: Date, default: Date.now } }],
}, { timestamps: true })
postSchema.index({ createdAt: -1 })
export default mongoose.model('Post', postSchema)
