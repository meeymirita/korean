<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useProgressStore } from '@/stores/progress'
import { LONG_TIMEOUT, errText, fetchT } from '@/lib/http'

/** Панель справа: страницы книги выбранной темы одна под другой (картинки с сервера, только владельцу). Список слева остаётся доступен: нажатие на другую тему меняет страницы. */
export interface KguPage {
  title: string
  from: number
  to: number
}
const props = defineProps<{ page: KguPage | null }>()
const emit = defineEmits<{ close: [] }>()

const progress = useProgressStore()
/** последняя показанная тема: при закрытии панель уезжает с прежним содержимым, а не пустой */
const shown = ref<KguPage | null>(props.page)
const urls = ref<Record<number, string>>({})
const failed = ref<Record<number, string>>({})
const body = ref<HTMLElement | null>(null)

/** blob-адреса: <img> не умеет слать токен, страницы запрашиваются с заголовком */
async function load(p: KguPage) {
  for (let n = p.from; n <= p.to; n++) {
    if (urls.value[n]) continue
    try {
      const res = await fetchT(`/api/kgu/pages/${n}`, { headers: { Authorization: `Bearer ${progress.bearer}` } }, LONG_TIMEOUT)
      if (!res.ok) throw new Error(res.status === 404 ? 'страница ещё не загружена' : `ошибка ${res.status}`)
      urls.value = { ...urls.value, [n]: URL.createObjectURL(await res.blob()) }
      const { [n]: _gone, ...rest } = failed.value
      failed.value = rest
    } catch (e) {
      failed.value = { ...failed.value, [n]: errText(e) }
    }
  }
}

watch(() => props.page, async p => {
  if (!p) return
  shown.value = p
  failed.value = {}
  await nextTick()
  body.value?.scrollTo({ top: 0 })
  void load(p)
}, { immediate: true })

const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && props.page) emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  for (const u of Object.values(urls.value)) URL.revokeObjectURL(u)
})
const pages = () => (shown.value ? Array.from({ length: shown.value.to - shown.value.from + 1 }, (_, i) => shown.value!.from + i) : [])
</script>

<template>
  <Teleport to="body">
    <Transition name="kr">
      <aside v-if="page && shown" class="kr" role="complementary" :aria-label="shown.title">
        <header>
          <div>
            <small>{{ shown.from === shown.to ? `страница ${shown.from}` : `страницы ${shown.from}–${shown.to}` }}</small>
            <b>{{ shown.title }}</b>
          </div>
          <button type="button" class="x" aria-label="Закрыть" @click="emit('close')">✕</button>
        </header>
        <div ref="body" class="body">
          <figure v-for="n in pages()" :key="n">
            <img v-if="urls[n]" :src="urls[n]" :alt="`Страница ${n} учебника`" />
            <div v-else-if="failed[n]" class="ph err">Страница {{ n }}: {{ failed[n] }}</div>
            <div v-else class="ph">Страница {{ n }} загружается…</div>
            <figcaption>{{ n }}</figcaption>
          </figure>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<style scoped>
.kr { position: fixed; top: 0; right: 0; bottom: 0; z-index: 55; display: flex; flex-direction: column; width: var(--kgu-w, min(46vw, 720px)); min-width: min(100vw, 420px); background: var(--surface, #fff); border-left: 1px solid var(--line); box-shadow: -12px 0 40px rgba(40, 30, 70, .22); }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--line); }
header div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
header small { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--gold); text-transform: uppercase; }
header b { font-size: 16px; line-height: 1.35; }
.x { flex: none; width: 34px; height: 34px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface); color: inherit; font: inherit; cursor: pointer; }
.x:hover { border-color: var(--gold); }
.body { flex: 1; min-height: 0; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 18px; background: rgba(125, 100, 200, .06); }
figure { margin: 0; }
figure img { display: block; width: 100%; height: auto; border-radius: 10px; box-shadow: 0 2px 14px rgba(40, 30, 70, .15); background: #fff; }
figcaption { margin-top: 6px; text-align: center; font-size: 12px; color: var(--muted); }
.ph { display: grid; place-items: center; aspect-ratio: 0.76; border-radius: 10px; border: 1px dashed var(--line); color: var(--muted); font-size: 14px; }
.ph.err { color: #b3425f; }
.kr-enter-active, .kr-leave-active { transition: transform .3s ease, opacity .3s ease; }
.kr-enter-from, .kr-leave-to { transform: translateX(40px); opacity: 0; }
@media (prefers-reduced-motion: reduce) { .kr-enter-active, .kr-leave-active { transition: none; } }
</style>
