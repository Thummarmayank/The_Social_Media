import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Post from '../models/Post.js'
import { canViewPost } from '../utils/relationships.js'
import { isMuted, mixPublicPosts } from '../utils/discovery.js'
import presentPost from '../utils/presentPost.js'

const account = (name) => new User({ _id: new mongoose.Types.ObjectId(), username: name, email: `${name}@example.com`, password: 'password123', isPrivate: true })

test('post visibility is checked independently of account privacy', () => {
  const author = account('author')
  const stranger = account('stranger')
  const publicPost = new Post({ author: author._id, image: 'https://example.com/photo', visibility: 'public' })
  const privatePost = new Post({ author: author._id, image: 'private:photo', visibility: 'private' })
  assert.equal(canViewPost(stranger, publicPost, author), true)
  assert.equal(canViewPost(stranger, privatePost, author), false)
  const olderPost = new Post({ author: author._id, image: 'https://example.com/older-photo' })
  assert.equal(canViewPost(stranger, olderPost, author), false)
  author.following.push(stranger._id)
  assert.equal(canViewPost(stranger, privatePost, author), true)
  author.following.pull(stranger._id)
  author.followers.push(stranger._id)
  assert.equal(canViewPost(stranger, privatePost, author), true)
  author.followers.pull(stranger._id)
  author.isPrivate = false
  assert.equal(canViewPost(stranger, olderPost, author), true)
  assert.equal(canViewPost(stranger, privatePost, author), false)
})

test('private post responses do not expose the storage URL', () => {
  const post = new Post({ author: account('photoowner')._id, image: 'private:secret-file', imagePublicId: 'local-private:secret-file', visibility: 'private' })
  const data = presentPost(post)
  assert.equal(data.image, null)
  assert.equal(data.privateImage, true)
  assert.equal(data.imagePublicId, undefined)
  const newlyPublic = new Post({ author: account('converted')._id, image: 'private:secret-file', imagePublicId: 'local-private:secret-file', visibility: 'public' })
  const publicData = presentPost(newlyPublic)
  assert.equal(publicData.visibility, 'public')
  assert.equal(publicData.image, null)
  assert.equal(publicData.privateImage, true)
  assert.equal(presentPost(new Post({ author: account('older')._id, image: 'legacy-url' }), true).visibility, 'private')
})

test('public discovery mixes seven matching and three other posts and respects muted words', () => {
  const posts = [...Array.from({ length: 8 }, (_, index) => ({ _id: `match-${index}`, keywords: ['art'], caption: '' })), ...Array.from({ length: 5 }, (_, index) => ({ _id: `other-${index}`, keywords: ['travel'], caption: '' }))]
  const mixed = mixPublicPosts(posts, ['art'], [])
  assert.equal(mixed.length, 10)
  assert.equal(mixed.filter((post) => post.keywords.includes('art')).length, 7)
  assert.equal(mixed.filter((post) => post.keywords.includes('travel')).length, 3)
  assert.equal(mixPublicPosts(posts, ['art'], ['art']).every((post) => post.keywords.includes('travel')), true)
})

test('muted keywords match whole words and phrases', () => {
  assert.equal(isMuted({ caption: 'I love art today', keywords: [] }, ['art']), true)
  assert.equal(isMuted({ caption: 'The earth is beautiful', keywords: [] }, ['art']), false)
  assert.equal(isMuted({ caption: 'A night sky photo', keywords: [] }, ['night sky']), true)
})
