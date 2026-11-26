import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import net from 'node:net'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'

const serverDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const databaseName = `socialmedia_qa_${randomUUID().replaceAll('-', '')}`
const mongoUri = `mongodb://127.0.0.1:27017/${databaseName}`
const suffix = randomUUID().slice(0, 8)
const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/9u8AAAAASUVORK5CYII=', 'base64')

async function openPort() {
  const server = net.createServer()
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  const port = server.address().port
  await new Promise((resolve) => server.close(resolve))
  return port
}

const port = await openPort()
const base = `http://127.0.0.1:${port}/api`
const child = spawn(process.execPath, ['server.js'], {
  cwd: serverDirectory,
  env: { ...process.env, MONGODB_URI: mongoUri, PORT: String(port), JWT_SECRET: randomUUID(), CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '', NODE_ENV: 'development' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverOutput = ''
child.stdout.on('data', (chunk) => { serverOutput += chunk.toString().slice(0, 1000) })
child.stderr.on('data', (chunk) => { serverOutput += chunk.toString().slice(0, 1000) })
let ownerToken = ''
const createdPosts = []

async function request(path, { method = 'GET', token = '', body, expected = 200 } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${base}${path}`, { method, headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(5000) })
  const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null
  assert.equal(response.status, expected, `${method} ${path}: expected ${expected}, got ${response.status}: ${JSON.stringify(data)}`)
  return data
}

async function register(name) {
  return request('/auth/register', { method: 'POST', body: { username: `qa_${name}_${suffix}`, email: `qa_${name}_${suffix}@example.test`, password: `qa-password-${suffix}`, displayName: `QA ${name}` }, expected: 201 })
}

async function makePost(token, visibility) {
  const body = new FormData()
  body.append('image', new Blob([photo], { type: 'image/png' }), 'qa.png')
  body.append('caption', `${visibility} QA photo`)
  body.append('visibility', visibility)
  body.append('keywords', 'art, photo')
  const post = await request('/posts', { method: 'POST', token, body, expected: 201 })
  createdPosts.push(post._id)
  assert.equal(post.visibility, visibility)
  return post
}

try {
  let ready = false
  for (let attempt = 0; attempt < 40; attempt++) {
    if (child.exitCode !== null) throw new Error(`API stopped during startup: ${serverOutput}`)
    try { const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(500) }); if (response.ok) { ready = true; break } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  assert.ok(ready, `API did not start: ${serverOutput}`)

  const owner = await register('owner')
  const follower = await register('follower')
  const stranger = await register('stranger')
  ownerToken = owner.token
  const privatePost = await makePost(owner.token, 'private')
  const publicPost = await makePost(owner.token, 'public')
  const homeFeed = await request('/posts/feed', { token: owner.token })
  assert.deepEqual(homeFeed.map((post) => post._id), [publicPost._id])

  const strangerProfile = await request(`/users/${owner.user.username}`, { token: stranger.token })
  assert.deepEqual(strangerProfile.posts.map((post) => post._id), [publicPost._id])
  const discovery = await request('/posts/public', { token: stranger.token })
  assert.ok(discovery.some((post) => post._id === publicPost._id))
  assert.ok(!discovery.some((post) => post._id === privatePost._id))
  await request(`/posts/${privatePost._id}`, { token: stranger.token, expected: 404 })
  await request(`/posts/${privatePost._id}/image`, { token: stranger.token, expected: 404 })
  await request(`/posts/${publicPost._id}`, { token: stranger.token })

  const follow = await request(`/users/${owner.user._id}/follow`, { method: 'POST', token: follower.token })
  assert.equal(follow.requested, true)
  await request(`/posts/${privatePost._id}`, { token: follower.token, expected: 404 })
  await request(`/users/follow-requests/${follower.user._id}/accept`, { method: 'POST', token: owner.token })
  await request(`/posts/${privatePost._id}`, { token: follower.token })
  const imageResponse = await fetch(`${base}/posts/${privatePost._id}/image`, { headers: { Authorization: `Bearer ${follower.token}` } })
  assert.equal(imageResponse.status, 200)
  await request(`/posts/${privatePost._id}/comments`, { method: 'POST', token: follower.token, body: { body: 'QA comment' }, expected: 201 })
  const profileWithComment = await request(`/users/${owner.user.username}`, { token: follower.token })
  assert.equal(profileWithComment.posts.find((post) => post._id === privatePost._id).comments[0].author.username, follower.user.username)
  await request(`/posts/${publicPost._id}/like`, { method: 'POST', token: stranger.token })
  const conversation = await request('/conversations', { method: 'POST', token: follower.token, body: { userId: owner.user._id }, expected: 201 })
  await request(`/conversations/${conversation._id}/messages`, { token: follower.token })

  await request(`/users/${owner.user._id}/follow`, { method: 'POST', token: follower.token })
  await request(`/posts/${privatePost._id}`, { token: follower.token, expected: 404 })
  await request(`/conversations/${conversation._id}/messages`, { token: follower.token, expected: 403 })
  const converted = await request(`/posts/${privatePost._id}/visibility`, { method: 'PATCH', token: owner.token, body: { visibility: 'public' } })
  assert.equal(converted.visibility, 'public')
  assert.equal(converted.image, null)
  await request(`/posts/${privatePost._id}`, { token: stranger.token })
  const publicImage = await fetch(`${base}/posts/${privatePost._id}/image`, { headers: { Authorization: `Bearer ${stranger.token}` } })
  assert.equal(publicImage.status, 200)

  console.log('QA passed: post visibility, media access, discovery, sharing, follow changes, likes, comments, and chat access.')
} finally {
  if (ownerToken) for (const id of createdPosts) {
    try { await request(`/posts/${id}`, { method: 'DELETE', token: ownerToken, expected: 204 }) } catch {}
  }
  child.kill()
  if (/^socialmedia_qa_[0-9a-f]{32}$/.test(databaseName)) {
    await mongoose.connect(mongoUri)
    await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  }
}
