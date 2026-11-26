import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import User from '../models/User.js'
import { canViewPosts, isConnected } from '../utils/relationships.js'

test('private posts are visible only to the owner and accepted followers', () => {
  const owner = new User({ _id: new mongoose.Types.ObjectId(), username: 'owner', email: 'owner@example.com', password: 'password123', isPrivate: true })
  const viewer = new User({ _id: new mongoose.Types.ObjectId(), username: 'viewer', email: 'viewer@example.com', password: 'password123' })
  assert.equal(canViewPosts(owner, owner), true)
  assert.equal(canViewPosts(viewer, owner), false)
  owner.followRequests.push(viewer._id)
  assert.equal(canViewPosts(viewer, owner), false)
  owner.followers.push(viewer._id)
  assert.equal(canViewPosts(viewer, owner), true)
  owner.followers.pull(viewer._id)
  owner.following.push(viewer._id)
  assert.equal(canViewPosts(viewer, owner), true)
})

test('public profiles do not expose private account details', () => {
  const owner = new User({ _id: new mongoose.Types.ObjectId(), username: 'owner', email: 'owner@example.com', password: 'password123', isPrivate: true })
  const viewerId = new mongoose.Types.ObjectId()
  owner.followRequests.push(viewerId)
  const profile = owner.publicProfile(viewerId)
  assert.equal(profile.hasRequested, true)
  assert.equal(profile.canViewPosts, false)
  assert.equal(profile.email, undefined)
  assert.equal(profile.password, undefined)
  assert.equal(profile.followRequests, undefined)
  assert.equal(profile.followers, undefined)
  assert.equal(profile.following, undefined)
  assert.equal(owner.publicProfile(owner._id).email, 'owner@example.com')
})

test('either accepted follow direction permits messaging', () => {
  const first = new User({ _id: new mongoose.Types.ObjectId(), username: 'first', email: 'first@example.com', password: 'password123' })
  const second = new User({ _id: new mongoose.Types.ObjectId(), username: 'second', email: 'second@example.com', password: 'password123' })
  assert.equal(isConnected(first, second), false)
  first.following.push(second._id)
  assert.equal(isConnected(first, second), true)
  assert.equal(isConnected(second, first), true)
})
