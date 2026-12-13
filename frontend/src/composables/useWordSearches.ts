import { ref } from 'vue'
import { addSearch, cleanSearches, removeSearch, type SearchEntry } from '@/lib/wordSearches'

/** Запросы страницы «Слова» хранятся в этом браузере (на сервер не уходят), логика в `lib/wordSearches.ts`. */
const KEY = 'words_searches_v1'

export function useWordSearches() {
  const items = ref<SearchEntry[]>([])

  /** только в браузере (onMounted) */
  function load() {
    try {
      items.value = cleanSearches(JSON.parse(localStorage.getItem(KEY) || '[]'))
    } catch { /* без памяти браузера всё работает, просто без истории */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items.value)) } catch { /* не страшно */ }
  }
  /** Читаем память заново перед записью: запрос мог появиться в другой вкладке. */
  function record(q: string, k: string, ru: string) {
    load()
    items.value = addSearch(items.value, q, k, ru, Date.now())
    save()
  }
  function remove(q: string) {
    load()
    items.value = removeSearch(items.value, q)
    save()
  }
  function clear() {
    items.value = []
    try { localStorage.removeItem(KEY) } catch { /* не страшно */ }
  }
  return { items, load, record, remove, clear }
}
