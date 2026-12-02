// ============================================================
// KULTURA — Cliente de /api/chat (saneamiento 6 y 7)
// Devuelven `data` o lanzan `ApiError` (con `code`, `message` y `status`).
// ============================================================

import { apiFetch } from '@/lib/api/client'

export interface ChatProfile {
  id: string
  username: string
  avatar_color: string
  avatar_initials: string
}

export interface ConversationSummary {
  id: string
  lastMessageAt: string | null
  otherUser: ChatProfile | null
  lastMessage: { content: string; isMine: boolean } | null
  unread: boolean
}

export interface ChatMessage {
  id: string
  content: string
  sender_id: string | null
  created_at: string
  users?: { username: string; avatar_color: string; avatar_initials: string } | null
}

export interface MessagesPage {
  messages: ChatMessage[]
  hasMore: boolean
  currentUserId: string
}

const conv = (id: string) => `/api/chat/${encodeURIComponent(id)}`

export function fetchConversations(): Promise<ConversationSummary[]> {
  return apiFetch('/api/chat')
}

export function fetchUnreadCount(): Promise<{ count: number }> {
  return apiFetch('/api/chat/unread')
}

export function openConversation(targetUserId: string): Promise<{ conversationId: string }> {
  return apiFetch('/api/chat', { method: 'POST', json: { targetUserId } })
}

export function fetchMessages(conversationId: string, before?: string, beforeId?: string): Promise<MessagesPage> {
  const params = new URLSearchParams()
  if (before) params.set('before', before)
  if (before && beforeId) params.set('beforeId', beforeId)
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiFetch(`${conv(conversationId)}${qs}`)
}

/** Los que llegaron después de `(after, afterId)`, en orden cronológico (fase 8.5 C6). */
export function fetchNewerMessages(conversationId: string, after: string, afterId: string): Promise<MessagesPage> {
  const params = new URLSearchParams({ after, afterId })
  return apiFetch(`${conv(conversationId)}?${params.toString()}`)
}

/** Marca la conversación como leída (saneamiento 9.2). */
export function markChatRead(conversationId: string): Promise<null> {
  return apiFetch(`${conv(conversationId)}/read`, { method: 'POST' })
}

export function sendChatMessage(conversationId: string, content: string): Promise<ChatMessage> {
  return apiFetch(conv(conversationId), { method: 'POST', json: { content } })
}
