'use client'

// ============================================================
// KULTURA — El muro de un grupo en «Sala» (fase 8.5 G4, bandera SALA_GRUPOS)
// Lo mismo que `GroupFeed` (primera página del servidor, tiempo real, G0d:
// la publicación que llega se pide a la API, que no la da si hay un bloqueo
// con su autor) con las piezas de «Sala»:
//
// - `h2` «Publicaciones» y un `SalaForm` con `SalaTextarea` de etiqueta
//   visible «Escribe en el grupo» y contador (1000). Vacío no se envía: el
//   campo dice por qué. «Publicar» conserva su texto mientras carga (B20).
//   Lo publicado sale arriba en cuanto la API devuelve su id, sin esperar al
//   tiempo real; se anuncia «Publicado».
// - Las publicaciones, en un `ol role="list"` de `article` con el autor
//   enlazado a su perfil y `time datetime`.
// - Borrar con `SalaConfirmDialog`. Al borrar, el foco va a la publicación
//   siguiente (o a la anterior, o al `h2` si no queda ninguna) (B12).
// - Tiempo real de `INSERT` y `DELETE` (B13). Las de otros no entran solas:
//   esperan tras «Ver N publicaciones nuevas» ([Q10]), que las pone arriba y
//   lleva el foco a la primera. Las borradas desaparecen; si tenían el foco,
//   pasa a la siguiente.
// - «Ver anteriores» con cursor (`GET /api/groups/[id]/posts?before=`, B14),
//   el foco a la primera de las nuevas y el número anunciado.
//
// Solo se carga con `next/dynamic` (`SalaGroupFeedLazy`).
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { useEffect, useId, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Avatar } from '@/components/ui/Avatar'
import { SalaButton } from '@/components/sala/SalaButton'
import { SalaConfirmDialog } from '@/components/sala/SalaConfirmDialog'
import { SalaForm } from '@/components/sala/SalaForm'
import { SalaLink } from '@/components/sala/SalaLink'
import { SalaTextarea } from '@/components/sala/SalaTextarea'
import { ReportButton } from '@/components/social/ReportButton'
import {
  createGroupPost,
  deleteGroupPost,
  fetchGroupPost,
  fetchOlderGroupPosts,
  type GroupPostWithAuthor,
} from '@/lib/groups/client'
import { createClient } from '@/lib/supabase/client'

type Post = GroupPostWithAuthor

/** El tope del formulario (`GROUP_POST_MAX` del contrato). */
const POST_MAX = 1000

export interface SalaGroupFeedProps {
  groupId: string
  currentUserId: string
  /** Primera página, leída en el servidor (sin las de autores con bloqueo). */
  initialPosts: Post[]
  /** Cursor de «Ver anteriores»; null si no hay más. */
  initialCursor: string | null
  /** El dueño puede borrar las de otros (F-11). */
  isOwner?: boolean
}

/** Papelera (adorno del botón de borrar). */
function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="3" rx="1.5" />
      <rect x="9" y="2" width="6" height="3" rx="1.5" />
      <path d="M5.5 9h13l-1.1 11.1A2 2 0 0 1 15.4 22H8.6a2 2 0 0 1-2-1.9z" />
    </svg>
  )
}

function relativeDate(iso: string, locale: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const mins = Math.floor(diff / 60_000)
  if (mins < 60) return rtf.format(-mins, 'minute')
  const hours = Math.floor(mins / 60)
  if (hours < 24) return rtf.format(-hours, 'hour')
  return rtf.format(-Math.floor(hours / 24), 'day')
}

export function SalaGroupFeed({ groupId, currentUserId, initialPosts, initialCursor, isOwner = false }: SalaGroupFeedProps) {
  const t = useTranslations('groups')
  const tm = useTranslations('moderation')
  const tc = useTranslations('common')
  const td = useTranslations('diary')
  const ts = useTranslations('settings')
  const locale = useLocale()
  const uid = useId()
  const headingId = `${uid}-wall`

  const [posts, setPosts] = useState<Post[]>(initialPosts)
  const [pending, setPending] = useState<Post[]>([])
  const [cursor, setCursor] = useState<string | null>(initialCursor)
  const [text, setText] = useState('')
  const [textError, setTextError] = useState('')
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState('')
  const [announce, setAnnounce] = useState('')
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderError, setOlderError] = useState('')
  const [confirmPost, setConfirmPost] = useState<Post | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const afterDeleteRef = useRef<HTMLElement | null>(null)
  const postsNow = useRef(posts)
  postsNow.current = posts

  const articleOf = (id: string) => listRef.current?.querySelector<HTMLElement>(`[data-sala-post="${CSS.escape(id)}"]`) ?? null

  /** A dónde va el foco si `id` deja de estar: la siguiente, la anterior o el `h2`. */
  function focusTargetWithout(id: string): HTMLElement | null {
    const list = postsNow.current
    const index = list.findIndex((p) => p.id === id)
    const neighbour = list[index + 1] ?? list[index - 1]
    return (neighbour && articleOf(neighbour.id)) || headingRef.current
  }

  useEffect(() => {
    if (!focusId) return
    articleOf(focusId)?.focus()
    setFocusId(null)
  }, [focusId, posts])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`group:${groupId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_posts', filter: `group_id=eq.${groupId}` },
        async (payload) => {
          const id = (payload.new as { id?: string }).id
          if (!id || postsNow.current.some((p) => p.id === id)) return
          let full: Post
          try {
            full = await fetchGroupPost(groupId, id)
          } catch {
            // Bloqueo con el autor, ya borrada o fallo: no se enseña.
            return
          }
          // Las tuyas (desde otra pestaña) entran solas; las de otros esperan al botón.
          if (full.user_id === currentUserId) {
            setPosts((prev) => (prev.some((p) => p.id === full.id) ? prev : [full, ...prev]))
          } else {
            setPending((prev) => (prev.some((p) => p.id === full.id) ? prev : [full, ...prev]))
          }
        }
      )
      // B13. Sin filtro: con la identidad de réplica por defecto, un DELETE
      // solo trae el id (no el grupo). Si no está en el muro, no hace nada.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'group_posts' }, (payload) => {
        const id = (payload.old as { id?: string }).id
        if (!id) return
        setPending((prev) => prev.filter((p) => p.id !== id))
        if (!postsNow.current.some((p) => p.id === id)) return
        const article = articleOf(id)
        if (article && article.contains(document.activeElement)) focusTargetWithout(id)?.focus()
        setPosts((prev) => prev.filter((p) => p.id !== id))
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un canal por grupo y persona
  }, [groupId, currentUserId])

  async function handlePost(e: React.FormEvent) {
    e.preventDefault()
    if (posting) return
    const content = text.trim()
    if (!content) {
      setTextError(t('sala.postEmpty'))
      return
    }
    setPosting(true)
    setPostError('')
    setAnnounce('')
    try {
      const { id } = await createGroupPost(groupId, content)
      setText('')
      setAnnounce(t('sala.posted'))
      try {
        const full = await fetchGroupPost(groupId, id)
        setPosts((prev) => (prev.some((p) => p.id === full.id) ? prev : [full, ...prev]))
      } catch {
        // Publicada: si no se puede pedir ahora, la trae el tiempo real.
      }
    } catch {
      setPostError(t('sala.wallError'))
    } finally {
      setPosting(false)
    }
  }

  function showPending() {
    const fresh = pending.filter((p) => !posts.some((q) => q.id === p.id))
    setPending([])
    if (fresh.length === 0) {
      headingRef.current?.focus()
      return
    }
    setPosts((prev) => [...fresh, ...prev])
    setFocusId(fresh[0].id)
  }

  async function loadOlder() {
    if (!cursor || loadingOlder) return
    setLoadingOlder(true)
    setOlderError('')
    setAnnounce('')
    try {
      const page = await fetchOlderGroupPosts(groupId, cursor)
      const fresh = page.posts.filter((p) => !postsNow.current.some((q) => q.id === p.id))
      setPosts((prev) => [...prev, ...fresh])
      setCursor(page.nextCursor)
      setAnnounce(t('sala.olderLoaded', { count: fresh.length }))
      if (fresh.length > 0) setFocusId(fresh[0].id)
      else if (!page.nextCursor) headingRef.current?.focus()
    } catch {
      setOlderError(t('sala.olderError'))
    } finally {
      setLoadingOlder(false)
    }
  }

  async function confirmDelete() {
    if (!confirmPost) return
    const id = confirmPost.id
    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteGroupPost(groupId, id)
    } catch {
      setDeleteError(tm('deletePostError'))
      setDeleting(false)
      return
    }
    // El botón que abrió el diálogo se va con la publicación: el diálogo
    // devuelve el foco aquí (B12).
    afterDeleteRef.current = focusTargetWithout(id)
    setPosts((prev) => prev.filter((p) => p.id !== id))
    setDeleting(false)
    setConfirmOpen(false)
    setAnnounce(t('sala.postDeleted'))
  }

  const confirmIsMine = confirmPost?.user_id === currentUserId
  const confirmAuthor = confirmPost?.users?.username ?? ''

  return (
    <section data-sala-group-wall="" aria-labelledby={headingId} className="flex flex-col gap-6">
      <h2
        ref={headingRef}
        id={headingId}
        tabIndex={-1}
        className="sala-type-data outline-none [overflow-wrap:anywhere] sala-focused:sala-focus"
      >
        {t('sala.wallTitle')}
      </h2>

      <SalaForm onSubmit={handlePost} errorSummary={(count) => ts('sala.formErrors', { count })} className="flex flex-col gap-3">
        <SalaTextarea
          label={t('sala.postLabel')}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (textError && e.target.value.trim()) setTextError('')
          }}
          maxLength={POST_MAX}
          rows={3}
          counter={(count, max) => td('chars', { count, max })}
          error={textError || undefined}
        />
        <div className="flex justify-end">
          <SalaButton type="submit" loading={posting} loadingLabel={t('sala.publishing')}>
            {t('publish')}
          </SalaButton>
        </div>
        <p role="alert" className="sala-type-small text-sala-danger">
          {postError}
        </p>
      </SalaForm>

      <p role="status" className="sr-only" data-sala-wall-status="">
        {announce}
      </p>

      {pending.length > 0 ? (
        <div>
          <SalaButton variant="secondary" onClick={showPending}>
            {t('sala.newPosts', { count: pending.length })}
          </SalaButton>
        </div>
      ) : null}

      {posts.length === 0 ? (
        <p className="sala-type-text text-sala-ink-secondary">{t('beFirst')}</p>
      ) : (
        <ol ref={listRef} role="list" aria-labelledby={headingId} className="flex flex-col gap-3">
          {posts.map((post) => {
            const isMine = post.user_id === currentUserId
            const author = post.users?.username ?? ''
            const bylineId = `${uid}-by-${post.id}`
            return (
              <li key={post.id}>
                <article
                  data-sala-post={post.id}
                  tabIndex={-1}
                  aria-labelledby={bylineId}
                  className="flex flex-col gap-3 bg-sala-panel p-4 outline-none sala-focused:sala-focus"
                >
                  <div className="flex items-center gap-3">
                    {post.users ? (
                      <span aria-hidden="true" className="shrink-0">
                        <Avatar initials={post.users.avatar_initials} color={post.users.avatar_color} size="sm" />
                      </span>
                    ) : null}
                    <p id={bylineId} className="min-w-0 flex-1 sala-type-text [overflow-wrap:anywhere]">
                      {author ? (
                        <>
                          <SalaLink href={`/profile/${encodeURIComponent(author)}`} className="font-semibold">
                            @{author}
                          </SalaLink>{' '}
                        </>
                      ) : null}
                      <time dateTime={post.created_at} suppressHydrationWarning className="sala-type-small text-sala-ink-secondary">
                        {relativeDate(post.created_at, locale)}
                      </time>
                    </p>
                  </div>
                  <p className="whitespace-pre-wrap sala-type-text [overflow-wrap:anywhere]">{post.content}</p>
                  {/* Siempre hay una: la tuya se borra; la de otro se denuncia (y el dueño la borra). */}
                  <div className="flex flex-wrap gap-2" data-sala-post-actions="">
                      {(isMine || isOwner) && (
                        <SalaButton
                          variant="quiet"
                          icon={<TrashIcon />}
                          aria-label={isMine ? tm('deletePost') : tm('deleteOthersPost', { username: author })}
                          aria-haspopup="dialog"
                          onClick={() => {
                            setDeleteError(null)
                            afterDeleteRef.current = null
                            setConfirmPost(post)
                            setConfirmOpen(true)
                          }}
                        >
                          {tm('delete')}
                        </SalaButton>
                      )}
                      {!isMine && (
                        <ReportButton
                          targetType="group_post"
                          targetId={post.id}
                          contextLabel={author}
                          skin="sala"
                          closeLabel={tc('close')}
                        />
                      )}
                  </div>
                </article>
              </li>
            )
          })}
        </ol>
      )}

      {cursor ? (
        <div className="flex flex-col items-start gap-2">
          <SalaButton variant="secondary" loading={loadingOlder} loadingLabel={tc('loading')} onClick={() => void loadOlder()}>
            {t('sala.olderPosts')}
          </SalaButton>
          <p role="alert" className="sala-type-small text-sala-danger">
            {olderError}
          </p>
        </div>
      ) : null}

      <SalaConfirmDialog
        open={confirmOpen}
        title={confirmIsMine ? tm('deletePostConfirmTitle') : tm('deleteOthersPostConfirmTitle', { username: confirmAuthor })}
        message={confirmIsMine ? tm('deletePostConfirmBody') : tm('deleteOthersPostConfirmBody')}
        confirmLabel={tm('delete')}
        cancelLabel={tm('cancel')}
        danger
        loading={deleting}
        loadingLabel={tc('loading')}
        error={deleteError}
        finalFocusRef={afterDeleteRef}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          setConfirmOpen(false)
          setDeleteError(null)
        }}
      />
    </section>
  )
}
