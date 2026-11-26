export default function presentPost(post, legacyPrivate = false) {
  const data = post.toObject()
  if (!data.visibility) data.visibility = legacyPrivate ? 'private' : 'public'
  if (data.visibility === 'private' || legacyPrivate || data.imagePublicId?.startsWith('private:') || data.imagePublicId?.startsWith('local-private:')) { data.image = null; data.privateImage = true }
  delete data.imagePublicId
  return data
}
