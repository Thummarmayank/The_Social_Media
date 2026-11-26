import mongoose from 'mongoose'

export function normalizeMongoUri(value) {
  if (!value?.trim()) throw new Error('MONGODB_URI is required')

  let uri = value.trim()
  for (let i = 0; i < 2; i += 1) {
    if (["\"", "'", '`'].includes(uri[0]) && uri.at(-1) === uri[0]) uri = uri.slice(1, -1).trim()
    uri = uri.replace(/^MONGODB_URI\s*=\s*/i, '').trim()
  }

  if (!/^mongodb(?:\+srv)?:\/\//.test(uri)) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://. Paste the full Atlas URL into Render without a variable name or quotes.')
  }
  return uri
}

export async function connectDatabase() {
  await mongoose.connect(normalizeMongoUri(process.env.MONGODB_URI))
  console.log(`MongoDB connected: ${mongoose.connection.host}`)
}
