import test from 'node:test'
import assert from 'node:assert/strict'
import { usernamePattern } from '../utils/username.js'

test('registration accepts an @ inside a username', () => {
  assert.equal(usernamePattern.test('mayank@_1212'), true)
  assert.equal(usernamePattern.test('normal_user'), true)
})

test('registration rejects invalid handles', () => {
  for (const username of ['@mayank', 'a', 'name with spaces', 'name/slash']) {
    assert.equal(usernamePattern.test(username), false)
  }
})
