import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useProgressStore } from '@/stores/progress'
import { LONG_TIMEOUT, errText, fetchT } from '@/lib/http'
import { swrRead, swrWrite } from '@/lib/swr'
import { cleanTag, cleanTags } from '@/lib/tags'
import { moveId } from '@/lib/moveId'

/** Картинка из корзины: deletedAt в мс. */
export interface TrashedImage extends ImageItem {
  deletedAt: number
}

export interface ImageItem {
  id: string
  name: string
  /** название */
  caption: string
  description: string
  /** теги без «#» */
  tags: string[]
  mime: string
  size: number
  width: number
  height: number
  created: number
}

/** Те же ограничения, что на сервере (backend/src/config.ts). */
export const ALLOWED = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
export type ImageKind = 'gallery' | 'note' | 'cover'
export const MAX_CAPTION = 200
export const MAX_DESCRIPTION = 1000

const fmtMb = (n: number) => (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)
export const formatSize = (n: number) => (n >= 1024 * 1024 ? `${fmtMb(n)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`)

/** Сервер ограничивает загрузки (40 в минуту): ошибка знает, сколько секунд подождать. */
export class UploadLimitError extends Error {
  constructor(readonly retryAfter: number) {
    super(uploadError(429))
  }
}

/** Человеческий текст по ответу сервера на загрузку. */
function uploadError(status: number): string {
  if (status === 413) return 'файл слишком большой или закончилось место'
  if (status === 400) return 'не получилось прочитать картинку (нужны JPEG, PNG, GIF или WebP)'
  if (status === 403) return 'картинки доступны только владельцу'
  if (status === 401) return 'нужно войти по токену'
  if (status === 429) return 'слишком много загрузок подряд, подождите минуту'
  return `ошибка сервера ${status}`
}

export const useImagesStore = defineStore('images', () => {
  const progress = useProgressStore()
  const items = ref<ImageItem[]>([])
  const used = ref(0)
  const limit = ref(500 * 1024 * 1024)
  const maxFile = ref(50 * 1024 * 1024)
  const loaded = ref(false)
  /** Все теги картинок «Картинки» с числом картинок. */
  const tagCounts = computed(() => {
    const m = new Map<string, number>()
    for (const it of items.value) for (const t of it.tags) m.set(t, (m.get(t) ?? 0) + 1)
    return m
  })
  /** blob-адреса картинок: <img> не умеет слать токен, поэтому файлы запрашиваются с заголовком и показываются через blob */
  const blobs = new Map<string, Promise<string>>()

  const headers = (json = false) => ({ Authorization: `Bearer ${progress.bearer}`, ...(json ? { 'Content-Type': 'application/json' } : {}) })

  /** Проверка файла до отправки; текст ошибки или null. */
  function check(file: { type: string; size: number; name: string }): string | null {
    if (!ALLOWED.includes(file.type)) return `${file.name}: нужны JPEG, PNG, GIF или WebP`
    if (file.size > maxFile.value) return `${file.name}: больше ${formatSize(maxFile.value)}`
    if (used.value + file.size > limit.value) return `${file.name}: не хватает места (занято ${formatSize(used.value)} из ${formatSize(limit.value)})`
    return null
  }

  type Listing = { items: ImageItem[]; used: number; limit: number; maxFile: number }
  function apply(d: Listing) {
    items.value = d.items.map(i => ({ ...i, tags: i.tags ?? [] }))
    used.value = d.used
    limit.value = d.limit
    maxFile.value = d.maxFile
    loaded.value = true
  }
  /** Список рисуется сразу из запомненного (если есть), ответ сервера приходит следом и заменяет его. */
  async function load() {
    const cached = loaded.value ? null : swrRead<Listing>('images_list', 12)
    if (cached) apply(cached)
    const res = await fetchT('/api/images', { headers: headers() })
    if (!res.ok) throw new Error(uploadError(res.status))
    const d = (await res.json()) as Listing
    apply(d)
    swrWrite('images_list', d)
  }

  /** kind: «Картинки» (gallery), вложение заметки (note) или обложка кабинета (cover): у каждого назначения свой список. */
  async function upload(file: File, caption = '', kind: ImageKind = 'gallery', tags: string[] = [], description = ''): Promise<ImageItem> {
    const form = new FormData()
    form.append('file', file)
    if (caption) form.append('caption', caption)
    if (description.trim()) form.append('description', description.trim())
    if (kind !== 'gallery') form.append('kind', kind)
    if (tags.length) form.append('tags', JSON.stringify(tags))
    let res: Response
    try {
      res = await fetchT('/api/images', { method: 'POST', headers: headers(), body: form }, LONG_TIMEOUT)
    } catch (e) {
      throw new Error(errText(e))
    }
    if (res.status === 429) throw new UploadLimitError(Number(res.headers.get('Retry-After')) || 60)
    if (!res.ok) throw new Error(uploadError(res.status))
    const item = (await res.json()) as ImageItem & { ext?: string }
    item.tags ??= []
    if (kind === 'gallery') items.value.unshift(item)
    used.value += item.size
    return item
  }

  /** Меняет название и/или описание картинки. */
  async function update(id: string, patch: { caption?: string; description?: string; tags?: string[] }) {
    const res = await fetchT(`/api/images/${id}`, { method: 'PATCH', headers: headers(true), body: JSON.stringify(patch) })
    if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
    const it = items.value.find(i => i.id === id)
    if (it) {
      if (patch.caption !== undefined) it.caption = patch.caption.trim()
      if (patch.description !== undefined) it.description = patch.description.trim()
      if (patch.tags !== undefined) it.tags = cleanTags(patch.tags)
    }
  }

  /**
   * Меняет тег у всех картинок, где он есть: `to` = новое имя (если такой тег уже есть у картинки, они сливаются), `null` = убрать тег.
   * Сервер правит по одной картинке, поэтому идём по четыре за раз; `onStep` получает «сделано из всего». Возвращает, у скольких картинок тег изменился.
   */
  async function retag(from: string, to: string | null, onStep?: (done: number, total: number) => void): Promise<number> {
    const target = to === null ? '' : cleanTag(to)
    if (to !== null && !target) throw new Error('пустое имя тега')
    const todo = items.value.filter(it => it.tags.includes(from))
    let done = 0
    for (let i = 0; i < todo.length; i += 4) {
      await Promise.all(todo.slice(i, i + 4).map(async it => {
        const tags = it.tags.flatMap(t => (t === from ? (target ? [target] : []) : [t]))
        await update(it.id, { tags })
        onStep?.(++done, todo.length)
      }))
    }
    return todo.length
  }

  /** Переставляет картинку в списке (на месте, без запроса): сервер узнаёт порядок потом, в `saveOrder`. */
  function move(id: string, overId: string, after: boolean) {
    const ids = moveId(items.value.map(i => i.id), id, overId, after)
    const byId = new Map(items.value.map(i => [i.id, i]))
    items.value = ids.map(i => byId.get(i)!)
  }

  /** Отправляет на сервер нынешний порядок «Картинок» (все картинки сверху вниз). */
  async function saveOrder() {
    const res = await fetchT('/api/images/order', { method: 'PUT', headers: headers(true), body: JSON.stringify({ ids: items.value.map(i => i.id) }) })
    if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
  }

  /** Картинка уходит в корзину на 30 дней: файлы остаются на сервере, место не освобождается до окончательного удаления. */
  async function remove(id: string) {
    const res = await fetchT(`/api/images/${id}`, { method: 'DELETE', headers: headers() })
    if (!res.ok && res.status !== 404) throw new Error(`ошибка сервера ${res.status}`)
    items.value = items.value.filter(i => i.id !== id)
    trashLoaded.value = false
  }

  /* ---------- корзина (30 дней) ---------- */
  const trash = ref<TrashedImage[]>([])
  const trashLoaded = ref(false)

  async function loadTrash() {
    const res = await fetchT('/api/images/trash', { headers: headers() })
    if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
    const d = (await res.json()) as { items: TrashedImage[] }
    trash.value = d.items.map(i => ({ ...i, tags: i.tags ?? [] }))
    trashLoaded.value = true
  }

  async function restore(id: string) {
    const res = await fetchT(`/api/images/${id}/restore`, { method: 'POST', headers: headers() })
    if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
    const back = trash.value.find(i => i.id === id)
    trash.value = trash.value.filter(i => i.id !== id)
    if (back) {
      const { deletedAt: _d, ...item } = back
      items.value = [...items.value, item].sort((a, b) => b.created - a.created)
    }
  }

  /** Стирает насовсем (файлы и копию на Диске); confirm — повторно введённый токен, его проверяет сервер. */
  async function purge(id: string, confirm: string) {
    if (!/^[\x20-\x7e]+$/.test(confirm)) throw new Error('неверный токен подтверждения')
    const res = await fetchT(`/api/images/${id}/permanent`, { method: 'DELETE', headers: { ...headers(), 'X-Confirm-Token': confirm } })
    if (res.status === 403) throw new Error('неверный токен подтверждения')
    if (res.status === 429) throw new Error('слишком много попыток, подождите несколько минут')
    if (!res.ok && res.status !== 404) throw new Error(`ошибка сервера ${res.status}`)
    const it = trash.value.find(i => i.id === id)
    if (it) used.value = Math.max(0, used.value - it.size)
    trash.value = trash.value.filter(i => i.id !== id)
    for (const kind of ['file', 'thumb']) {
      const key = `${id}/${kind}`
      void blobs.get(key)?.then(u => URL.revokeObjectURL(u))
      blobs.delete(key)
    }
  }

  /** Адрес для <img>: оригинал (file) или миниатюра (thumb). Каждый запрашивается один раз. */
  function blobUrl(id: string, kind: 'file' | 'thumb'): Promise<string> {
    const key = `${id}/${kind}`
    let p = blobs.get(key)
    if (!p) {
      p = fetchT(`/api/images/${id}/${kind}`, { headers: headers() }, LONG_TIMEOUT).then(async res => {
        if (!res.ok) throw new Error(`ошибка ${res.status}`)
        return URL.createObjectURL(await res.blob())
      })
      p.catch(() => blobs.delete(key)) // не получилось: в следующий раз попробуем снова
      blobs.set(key, p)
    }
    return p
  }

  /** Освобождает память от всех blob-адресов (при уходе со вкладки). */
  function release() {
    for (const p of blobs.values()) void p.then(u => URL.revokeObjectURL(u)).catch(() => undefined)
    blobs.clear()
  }

  return { items, tagCounts, used, limit, maxFile, loaded, trash, trashLoaded, check, load, upload, update, retag, move, saveOrder, remove, loadTrash, restore, purge, blobUrl, release }
})
