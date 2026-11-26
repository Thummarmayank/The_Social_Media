export function isConnected(first, second) {
  const secondId = second._id.toString()
  const firstId = first._id.toString()
  return first.following.some((id) => id.toString() === secondId)
    || second.following.some((id) => id.toString() === firstId)
}

export function canViewPosts(viewer, profile) {
  return viewer._id.equals(profile._id) || !profile.isPrivate
    || profile.followers.some((id) => id.equals(viewer._id))
    || profile.following.some((id) => id.equals(viewer._id))
}

export function canViewPost(viewer, post, author) {
  if (viewer._id.equals(author._id)) return true
  if (post.visibility === 'public') return true
  if (post.visibility === 'private') {
    return author.followers.some((id) => id.equals(viewer._id))
      || author.following.some((id) => id.equals(viewer._id))
  }
  return canViewPosts(viewer, author)
}
