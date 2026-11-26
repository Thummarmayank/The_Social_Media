export function parseKeywords(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(',')
  return [...new Set(values.map((word) => String(word).trim().toLowerCase()).filter((word) => /^[\p{L}\p{N}_ -]{1,30}$/u.test(word)))].slice(0, 10)
}

export function isMuted(post, mutedKeywords = []) {
  const caption = String(post.caption || '').toLowerCase()
  const keywords = new Set((post.keywords || []).map((word) => word.toLowerCase()))
  return mutedKeywords.some((word) => {
    const term = word.toLowerCase()
    if (keywords.has(term)) return true
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'u').test(caption)
  })
}

function shuffle(items) {
  const shuffled = [...items]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]]
  }
  return shuffled
}

export function mixPublicPosts(posts, interests = [], mutedKeywords = []) {
  const visible = posts.filter((post) => !isMuted(post, mutedKeywords))
  const interestSet = new Set(interests)
  const matching = shuffle(visible.filter((post) => post.keywords?.some((word) => interestSet.has(word))))
  const other = shuffle(visible.filter((post) => !post.keywords?.some((word) => interestSet.has(word))))
  const chosen = [...matching.slice(0, 7), ...other.slice(0, 3)]
  const chosenIds = new Set(chosen.map((post) => String(post._id)))
  const remaining = shuffle([...matching.slice(7), ...other.slice(3)])
  return shuffle([...chosen, ...remaining.filter((post) => !chosenIds.has(String(post._id))).slice(0, 10 - chosen.length)])
}
