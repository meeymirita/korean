import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import { useProgressStore } from '@/stores/progress'
import { LONG_TIMEOUT, errText, fetchBytes, fetchT } from '@/lib/http'

/** Сколько ждать, пока файл дочитается целиком (мс): дольше окно сообщает об ошибке, а не висит. */
const BYTES_TIMEOUT = 90_000

export type FileKind = 'docx' | 'xlsx' | 'pdf'
export interface FileItem {
  id: string
  name: string
  kind: FileKind
  ver: number
  size: number
  created: number
  updated: number
  /** id папки; пусто: файл в корне */
  folder: string
}
export interface FolderItem {
  id: string
  name: string
  count: number
  size: number
  created: number
}
export interface FileVersion {
  n: number
  size: number
  created: number
  note: string
}

/** Те же ограничения, что на сервере (backend/src/config.ts). */
export const MAX_OWN_FILE = 20 * 1024 * 1024
export const FILE_EXT: Record<string, FileKind> = { docx: 'docx', xlsx: 'xlsx', pdf: 'pdf' }
export const KIND_LABEL: Record<FileKind, string> = { docx: 'Word', xlsx: 'Excel', pdf: 'PDF' }

/** Файл успели изменить в другом окне: сохранение отклонено, ничего не затёрто. */
export class VersionConflict extends Error {
  constructor() {
    super('Файл изменили в другом окне или вкладке. Закройте и откройте его заново, чтобы не затереть чужую правку.')
  }
}

const fail = (status: number, what = 'запрос') => {
  if (status === 413) return 'файл слишком большой или закончилось место'
  if (status === 400) return 'сервер не принял файл (нужны docx, xlsx или pdf без макросов)'
  if (status === 401) return 'нужно войти по токену'
  if (status === 403) return 'файлы доступны только владельцу'
  if (status === 404) return 'не найдено'
  if (status === 429) return 'слишком много запросов подряд, подождите минуту'
  return `${what}: ошибка сервера ${status}`
}

export function fileKindOf(name: string): FileKind | null {
  const ext = name.toLowerCase().split('.').pop() ?? ''
  return FILE_EXT[ext] ?? null
}

/** Файлы кабинета (Word, Excel, PDF): корень со списком папок грузится сразу, содержимое папки только когда её открыли. */
export const useFilesStore = defineStore('files', () => {
  const progress = useProgressStore()
  const folders = ref<FolderItem[]>([])
  const items = ref<FileItem[]>([])
  /** файлы открытых папок: ключ есть, только если папку открывали */
  const inFolder = reactive<Record<string, FileItem[]>>({})
  const busyFolder = reactive<Record<string, boolean>>({})
  const used = ref(0)
  const limit = ref(1024 * 1024 * 1024)
  const loaded = ref(false)

  const headers = (json = false) => ({ Authorization: `Bearer ${progress.bearer}`, ...(json ? { 'Content-Type': 'application/json' } : {}) })
  async function json<T>(path: string, init: RequestInit = {}, ms?: number): Promise<T> {
    let res: Response
    try {
      res = await fetchT(path, init, ms)
    } catch (e) {
      throw new Error(errText(e))
    }
    if (!res.ok) throw new Error(fail(res.status))
    return (await res.json()) as T
  }

  async function loadRoot() {
    const d = await json<{ folders: FolderItem[]; items: FileItem[]; used: number; limit: number }>('/api/files', { headers: headers() })
    folders.value = d.folders
    items.value = d.items
    used.value = d.used
    limit.value = d.limit
    loaded.value = true
  }

  /** Файлы папки: запрос уходит только при открытии (и после изменений в ней). */
  async function loadFolder(id: string) {
    busyFolder[id] = true
    try {
      const d = await json<{ items: FileItem[] }>(`/api/files?folder=${encodeURIComponent(id)}`, { headers: headers() })
      inFolder[id] = d.items
    } finally {
      busyFolder[id] = false
    }
  }
  /** Папку закрыли: список файлов из памяти убираем, при следующем открытии он загрузится заново. */
  function forgetFolder(id: string) {
    delete inFolder[id]
  }

  async function addFolder(name: string) {
    const f = await json<FolderItem>('/api/files/folders', { method: 'POST', headers: headers(true), body: JSON.stringify({ name }) })
    folders.value = [...folders.value, f].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    return f
  }
  async function renameFolder(id: string, name: string) {
    const r = await json<{ name: string }>(`/api/files/folders/${id}`, { method: 'PATCH', headers: headers(true), body: JSON.stringify({ name }) })
    const f = folders.value.find(x => x.id === id)
    if (f) f.name = r.name
  }
  async function removeFolder(id: string) {
    await json(`/api/files/folders/${id}`, { method: 'DELETE', headers: headers() })
    forgetFolder(id)
    await loadRoot()
  }

  async function upload(file: File, folder = ''): Promise<FileItem> {
    const form = new FormData()
    form.append('file', file)
    if (folder) form.append('folder', folder)
    const f = await json<FileItem>('/api/files', { method: 'POST', headers: headers(), body: form }, LONG_TIMEOUT)
    await refresh(folder)
    return f
  }
  /** Обновляет корень и (если открыта) папку. */
  async function refresh(folder = '') {
    await loadRoot()
    if (folder && folder in inFolder) await loadFolder(folder)
  }

  async function update(id: string, patch: { name?: string; folder?: string }, from = '') {
    await json(`/api/files/${id}`, { method: 'PATCH', headers: headers(true), body: JSON.stringify(patch) })
    await refresh(from)
    if (patch.folder && patch.folder in inFolder) await loadFolder(patch.folder)
  }

  /** Удаление файла со всеми версиями с сервера: токен вводят повторно (проверяет сервер). */
  async function remove(id: string, token: string, from = '') {
    if (!/^[\x20-\x7e]+$/.test(token)) throw new Error('неверный токен подтверждения')
    let res: Response
    try {
      res = await fetchT(`/api/files/${id}`, { method: 'DELETE', headers: { ...headers(), 'X-Confirm-Token': token } })
    } catch (e) {
      throw new Error(errText(e))
    }
    if (res.status === 403) throw new Error('неверный токен подтверждения')
    if (res.status === 429) throw new Error('слишком много попыток, подождите несколько минут')
    if (!res.ok && res.status !== 404) throw new Error(fail(res.status))
    await refresh(from)
  }

  /** Содержимое файла (текущая или указанная версия) байтами. */
  async function bytes(id: string, v?: number, onProgress?: (got: number, total: number) => void): Promise<ArrayBuffer> {
    let r: { status: number; bytes: ArrayBuffer }
    try {
      r = await fetchBytes(`/api/files/${id}/file${v ? `?v=${v}` : ''}`, { headers: headers() }, BYTES_TIMEOUT, onProgress)
    } catch (e) {
      throw new Error(errText(e))
    }
    if (r.status < 200 || r.status >= 300) throw new Error(fail(r.status))
    return r.bytes
  }

  async function versions(id: string) {
    return json<{ file: FileItem; items: FileVersion[] }>(`/api/files/${id}/versions`, { headers: headers() })
  }

  /** Сохраняет правку новой версией поверх `base`; если версия за это время изменилась, бросает VersionConflict. */
  async function save(id: string, blob: Blob, base: number, note: string, name: string): Promise<FileItem> {
    const form = new FormData()
    form.append('file', blob, name)
    form.append('base', String(base))
    form.append('note', note)
    let res: Response
    try {
      res = await fetchT(`/api/files/${id}`, { method: 'PUT', headers: headers(), body: form }, LONG_TIMEOUT)
    } catch (e) {
      throw new Error(errText(e))
    }
    if (res.status === 409) throw new VersionConflict()
    if (!res.ok) throw new Error(fail(res.status, 'сохранение'))
    return (await res.json()) as FileItem
  }

  async function restore(id: string, n: number): Promise<FileItem> {
    return json<FileItem>(`/api/files/${id}/restore`, { method: 'POST', headers: headers(true), body: JSON.stringify({ n }) })
  }

  return { folders, items, inFolder, busyFolder, used, limit, loaded, loadRoot, loadFolder, forgetFolder, addFolder, renameFolder, removeFolder, upload, refresh, update, remove, bytes, versions, save, restore }
})
