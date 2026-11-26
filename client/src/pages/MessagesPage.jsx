import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowLeft, CheckCheck, MessageSquarePlus, Pencil, Search, Send, Trash2, X } from 'lucide-react'
import { io } from 'socket.io-client'
import api from '../api'
import { useAuth } from '../state/AuthContext'
import Avatar from '../components/Avatar'

const errorText = (error, fallback) => error.response?.data?.message || fallback
const senderId = (message) => message.sender?._id || message.sender

export default function MessagesPage() {
  const { user } = useAuth()
  const location = useLocation()
  const incomingConversation = location.state?.conversation
  const [conversations, setConversations] = useState([])
  const [contacts, setContacts] = useState([])
  const [selectedId, setSelectedId] = useState(incomingConversation?._id || null)
  const [messages, setMessages] = useState([])
  const [inboxLoading, setInboxLoading] = useState(true)
  const [inboxRetry, setInboxRetry] = useState(0)
  const [threadLoading, setThreadLoading] = useState(false)
  const [contactsLoading, setContactsLoading] = useState(false)
  const [showContacts, setShowContacts] = useState(false)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  const [error, setError] = useState('')
  const [inboxError, setInboxError] = useState('')
  const [sending, setSending] = useState(false)
  const selectedIdRef = useRef(selectedId)
  const requestIdRef = useRef(0)
  const sendingRef = useRef(false)
  const stackRef = useRef(null)

  const selected = useMemo(() => conversations.find((item) => item._id === selectedId) || null, [conversations, selectedId])
  const partner = selected?.participants?.find((person) => person._id !== user._id)
  const matches = contacts.filter((contact) => `${contact.displayName || ''} ${contact.username}`.toLowerCase().includes(query.trim().toLowerCase()))

  function chooseConversation(id) {
    selectedIdRef.current = id
    setSelectedId(id)
    setError('')
    setEditingId(null)
    setShowContacts(false)
    setDraft('')
  }

  useEffect(() => {
    let active = true
    setInboxLoading(true)
    setInboxError('')
    api.get('/conversations').then(({ data }) => {
      if (!active) return
      setConversations(data)
      if (selectedIdRef.current && !data.some((item) => item._id === selectedIdRef.current)) chooseConversation(null)
    }).catch((err) => { if (active) { setConversations([]); setInboxError(errorText(err, 'Could not load your conversations. Please try again.')) } })
      .finally(() => { if (active) setInboxLoading(false) })
    return () => { active = false }
  }, [user._id, inboxRetry])

  useEffect(() => {
    if (!selectedId) { setMessages([]); return }
    const requestId = ++requestIdRef.current
    setThreadLoading(true)
    setError('')
    api.get(`/conversations/${selectedId}/messages`).then(({ data }) => {
      if (requestId !== requestIdRef.current) return
      setMessages(data)
      setConversations((items) => items.map((item) => item._id === selectedId ? { ...item, unreadCount: 0 } : item))
    }).catch((err) => { if (requestId === requestIdRef.current) { if (err.response?.status === 403 || err.response?.status === 404) chooseConversation(null); setError(errorText(err, 'Could not load this conversation.')) } })
      .finally(() => { if (requestId === requestIdRef.current) setThreadLoading(false) })
    return () => { requestIdRef.current++ }
  }, [selectedId])

  useEffect(() => {
    const socket = io((import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, ''), {
      auth: { token: localStorage.getItem('socialconnect_token') },
    })
    socket.on('message:new', (message) => {
      const currentId = selectedIdRef.current
      const own = senderId(message) === user._id
      if (message.conversation === currentId) {
        setMessages((items) => items.some((item) => item._id === message._id) ? items : [...items, message])
        if (!own) api.get(`/conversations/${currentId}/messages`).then(({ data }) => {
          if (selectedIdRef.current === currentId) setMessages(data)
        }).catch(() => {})
      }
      setConversations((items) => {
        const conversation = items.find((item) => item._id === message.conversation)
        if (!conversation) return items
        return [{ ...conversation, lastMessage: message, unreadCount: own || currentId === message.conversation ? 0 : (conversation.unreadCount || 0) + 1 }, ...items.filter((item) => item._id !== message.conversation)]
      })
    })
    socket.on('message:updated', (message) => {
      setMessages((items) => items.map((item) => item._id === message._id ? message : item))
      setConversations((items) => items.map((item) => item.lastMessage?._id === message._id ? { ...item, lastMessage: message } : item))
    })
    socket.on('message:read', ({ messageId, readerId }) => {
      setMessages((items) => items.map((item) => item._id === messageId ? { ...item, readBy: [...new Set([...(item.readBy || []).map(String), readerId])] } : item))
    })
    return () => socket.disconnect()
  }, [user._id])

  useEffect(() => {
    if (stackRef.current) stackRef.current.scrollTop = stackRef.current.scrollHeight
  }, [messages.length, selectedId])

  async function openContacts() {
    if (showContacts) { setShowContacts(false); return }
    setShowContacts(true)
    setContactsLoading(true)
    try {
      const { data } = await api.get('/conversations/contacts')
      setContacts(data)
    } catch (err) { setError(errorText(err, 'Could not load your connections.')) }
    finally { setContactsLoading(false) }
  }

  async function startConversation(contact) {
    setError('')
    try {
      const { data } = await api.post('/conversations', { userId: contact._id })
      setConversations((items) => items.some((item) => item._id === data._id) ? items : [data, ...items])
      chooseConversation(data._id)
      setQuery('')
    } catch (err) { setError(errorText(err, 'Could not open this conversation.')) }
  }

  async function sendMessage() {
    const text = draft.trim()
    if (!text || !selectedId || sendingRef.current) return
    sendingRef.current = true
    setSending(true)
    setDraft('')
    setError('')
    try {
      const { data } = await api.post(`/conversations/${selectedId}/messages`, { text })
      if (selectedIdRef.current === selectedId) setMessages((items) => items.some((item) => item._id === data._id) ? items : [...items, data])
      setConversations((items) => items.map((item) => item._id === selectedId ? { ...item, lastMessage: data, unreadCount: 0 } : item))
    } catch (err) {
      setDraft((current) => current || text)
      setError(errorText(err, 'Could not send this message.'))
    } finally { sendingRef.current = false; setSending(false) }
  }

  async function saveEdit(messageId) {
    if (!editText.trim()) return
    try {
      const { data } = await api.patch(`/conversations/${selectedId}/messages/${messageId}`, { text: editText.trim() })
      setMessages((items) => items.map((item) => item._id === messageId ? data : item))
      setEditingId(null)
    } catch (err) { setError(errorText(err, 'Could not edit this message.')) }
  }

  async function deleteMessage(messageId) {
    if (!window.confirm('Delete this message for everyone?')) return
    try {
      const { data } = await api.delete(`/conversations/${selectedId}/messages/${messageId}`)
      setMessages((items) => items.map((item) => item._id === messageId ? data : item))
    } catch (err) { setError(errorText(err, 'Could not delete this message.')) }
  }

  return <section className={`messages-page ${selectedId ? 'show-thread' : ''}`}>
    <aside className="conversation-list">
      <div className="list-heading"><div><h2>Messages</h2><small>{conversations.length} conversations</small></div><button type="button" className="icon-button new-message" onClick={openContacts} aria-label="New message">{showContacts ? <X size={19} /> : <MessageSquarePlus size={19} />}</button></div>
      {showContacts && <div className="contact-picker"><div className="contact-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search connections" aria-label="Search connections" /></div>{contactsLoading ? <p>Loading connections…</p> : matches.length ? matches.map((contact) => <button type="button" key={contact._id} className="contact" onClick={() => startConversation(contact)}><Avatar user={contact} /><span><b>{contact.displayName || contact.username}</b><small>@{contact.username}</small></span><Send size={15} /></button>) : <p>No accepted connections yet.</p>}</div>}
      {inboxLoading ? <p className="inbox-note">Loading conversations…</p> : conversations.length ? conversations.map((conversation) => {
        const other = conversation.participants?.find((person) => person._id !== user._id)
        const preview = conversation.lastMessage?.deletedAt ? 'This message was deleted' : conversation.lastMessage?.text || 'Start a conversation'
        return <button type="button" key={conversation._id} className={selectedId === conversation._id ? 'conversation active' : 'conversation'} onClick={() => chooseConversation(conversation._id)}><Avatar user={other} /><span><b>{other?.displayName || other?.username || 'Unavailable user'}</b><small>{preview}</small></span>{conversation.unreadCount > 0 && <i className="unread-count">{conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}</i>}</button>
      }) : <div className="inbox-note">{inboxError ? <><p>{inboxError}</p><button type="button" className="secondary" onClick={() => setInboxRetry((value) => value + 1)}>Try again</button></> : <p>No conversations yet. Choose the new message button to start one.</p>}</div>}
    </aside>
    <div className="thread">
      {error && <p className="thread-error" role="alert">{error}</p>}
      {selected ? <>
        <header><button type="button" className="icon-button thread-back" onClick={() => chooseConversation(null)} aria-label="Back to conversations"><ArrowLeft size={20} /></button><Avatar user={partner} /><div><b>{partner?.displayName || partner?.username || 'Unavailable user'}</b><small>@{partner?.username || 'unknown'}</small></div></header>
        <div className="message-stack" ref={stackRef}>{threadLoading ? <p className="inbox-note">Loading messages…</p> : messages.length ? messages.map((message) => {
          const own = senderId(message) === user._id
          const seen = own && (message.readBy || []).some((id) => String(id._id || id) !== user._id)
          return <div key={message._id} className={own ? 'bubble own' : 'bubble'}>
            {message.deletedAt ? <i className="deleted-message">This message was deleted</i> : editingId === message._id ? <form className="edit-message" onSubmit={(event) => { event.preventDefault(); saveEdit(message._id) }}><input autoFocus value={editText} onChange={(event) => setEditText(event.target.value)} maxLength="1500" aria-label="Edit message" /><button type="button" onClick={() => setEditingId(null)}>Cancel</button><button type="submit" disabled={!editText.trim()}>Save</button></form> : <><span>{message.text}</span>{own && <div className="message-actions"><button type="button" onClick={() => { setEditingId(message._id); setEditText(message.text) }} aria-label="Edit message"><Pencil size={13} /></button><button type="button" onClick={() => deleteMessage(message._id)} aria-label="Delete message"><Trash2 size={13} /></button></div>}</>}
            <div className="message-meta"><small>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{message.editedAt && ' · edited'}</small>{own && !message.deletedAt && <span className="message-status">{seen ? <><CheckCheck size={13} /> Seen</> : 'Sent'}</span>}</div>
          </div>
        }) : <div className="thread-empty"><Send size={22} /><b>Start the conversation</b><p>Say hello to {partner?.displayName || partner?.username}.</p></div>}</div>
        <div className="message-form"><input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage() } }} placeholder="Write a message…" aria-label="Write a message" maxLength="1500" /><button type="button" className="primary" onClick={sendMessage} aria-label="Send" disabled={!draft.trim() || sending}><Send size={18} /></button></div>
      </> : <div className="thread-empty"><MessageSquarePlus size={26} /><b>Your messages</b><p>Choose a conversation or start one with a connected user.</p></div>}
    </div>
  </section>
}
