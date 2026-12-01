import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useProgressStore } from '@/stores/progress'
import { ALLOWED, MAX_DESCRIPTION } from '@/stores/images'
import { LONG_TIMEOUT, errText, fetchT } from '@/lib/http'

/** Статус картинки «Грамматики»: new — прислана и ещё не разобрана, added — уже внесена на сайт. */
export type PicStatus = 'new' | 'added'

export interface InboxPic {
  id: string
  name: string
  description: string
  status: PicStatus
  mime: string
  size: number
  width: number
  height: number
  created: number
}

export { MAX_DESCRIPTION }

/** Картинки во «Входящих» → «Грамматика»: фото страниц и конспектов с описанием (только владелец; Claude шлёт их по токену, `POST /api/inbox-pics`). */
export const useInboxPicsStore = defineStore('inboxPics', () => {
  const progress = useProgressStore()
  const items = ref<InboxPic[]>([])
  const loaded = ref(false)
  /** blob-адреса: <img> не умеет слать токен, файлы запрашиваются с заголовком */
  const blobs = new Map<string, Promise<string>>()
  const headers = (json = false) => ({ Authorization: `Bearer ${progress.bearer}`, ...(json ? { 'Content-Type': 'application/json' } : {}) })
  const fail = async (res: Response) => {
    if (res.status === 413) return new Error('файл слишком большой или закончилось место')
    if (res.status === 400) return new Error('не получилось прочитать картинку (нужны JPEG, PNG, GIF или WebP)')
    if (res.status === 429) return new Error('слишком много загрузок подряд, подождите минуту')
    return new Error(`ошибка сервера ${res.status}`)
  }

  /** Число новых (не разобранных): идёт в название вкладки. */
  const newCount = computed(() => items.value.filter(p => p.status === 'new').length)

  async function load() {
    const res = await fetchT('/api/inbox-pics', { headers: headers() })
    if (!res.ok) throw await fail(res)
    const d = (await res.json()) as { items: InboxPic[] }
    items.value = Array.isArray(d.items) ? d.items : []
    loaded.value = true
  }

  /** Проверка файла до отправки: текст ошибки или null. */
  function check(file: { type: string; size: number; name: string }): string | null {
    if (!ALLOWED.includes(file.type)) return `${file.name}: нужны JPEG, PNG, GIF или WebP`
    return null
  }

  async function upload(file: File, description: string, status: PicStatus): Promise<InboxPic> {
    const form = new FormData()
    form.append('file', file)
    if (description.trim()) form.append('description', description.trim())
    form.append('status', status)
    let res: Response
    try {
      res = await fetchT('/api/inbox-pics', { method: 'POST', headers: headers(), body: form }, LONG_TIMEOUT)
    } catch (e) {
      throw new Error(errText(e))
    }
    if (!res.ok) throw await fail(res)
    const pic = (await res.json()) as InboxPic
    items.value.unshift(pic)
    return pic
  }

  async function update(id: string, patch: { description?: string; status?: PicStatus }) {
    const res = await fetchT(`/api/inbox-pics/${id}`, { method: 'PATCH', headers: headers(true), body: JSON.stringify(patch) })
    if (!res.ok) throw await fail(res)
    const p = items.value.find(i => i.id === id)
    if (p) {
      if (patch.description !== undefined) p.description = patch.description.trim()
      if (patch.status) p.status = patch.status
    }
  }

  async function remove(id: string) {
    const res = await fetchT(`/api/inbox-pics/${id}`, { method: 'DELETE', headers: headers() })
    if (!res.ok && res.status !== 404) throw await fail(res)
    items.value = items.value.filter(i => i.id !== id)
    for (const kind of ['file', 'thumb']) {
      void blobs.get(`${id}/${kind}`)?.then(u => URL.revokeObjectURL(u))
      blobs.delete(`${id}/${kind}`)
    }
  }

  /** Адрес для <img>: оригинал (file) или миниатюра (thumb), каждый запрашивается один раз. */
  function blobUrl(id: string, kind: 'file' | 'thumb'): Promise<string> {
    const key = `${id}/${kind}`
    let p = blobs.get(key)
    if (!p) {
      p = fetchT(`/api/inbox-pics/${id}/${kind}`, { headers: headers() }, LONG_TIMEOUT).then(async res => {
        if (!res.ok) throw new Error(`ошибка ${res.status}`)
        return URL.createObjectURL(await res.blob())
      })
      p.catch(() => blobs.delete(key))
      blobs.set(key, p)
    }
    return p
  }

  function release() {
    for (const p of blobs.values()) void p.then(u => URL.revokeObjectURL(u)).catch(() => undefined)
    blobs.clear()
  }

  return { items, loaded, newCount, load, check, upload, update, remove, blobUrl, release }
})
