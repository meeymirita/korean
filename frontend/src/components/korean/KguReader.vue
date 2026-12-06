<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useProgressStore } from '@/stores/progress'
import { LONG_TIMEOUT, errText, fetchT } from '@/lib/http'

/** Окно чтения темы учебника: страницы книги `from…to` одна под другой (картинки с сервера, только владельцу). */
const props = defineProps<{ title: string; from: number; to: number }>()
const emit = defineEmits<{ close: [] }>()

const progress = useProgressStore()
const urls = ref<Record<number, string>>({})
const failed = ref<Record<number, string>>({})
const body = ref<HTMLElement | null>(null)

/** blob-адреса: <img> не умеет слать токен, страницы запрашиваются с заголовком */
async function load() {
  for (let n = props.from; n <= props.to; n++) {
    if (urls.value[n] || failed.value[n]) continue
    try {
      const res = await fetchT(`/api/kgu/pages/${n}`, { headers: { Authorization: `Bearer ${progress.bearer}` } }, LONG_TIMEOUT)
      if (!res.ok) throw new Error(res.status === 404 ? 'страница ещё не загружена' : `ошибка ${res.status}`)
      urls.value = { ...urls.value, [n]: URL.createObjectURL(await res.blob()) }
    } catch (e) {
      failed.value = { ...failed.value, [n]: errText(e) }
    }
  }
}

const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  void load()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  for (const u of Object.values(urls.value)) URL.revokeObjectURL(u)
})
watch(() => [props.from, props.to], () => {
  body.value?.scrollTo({ top: 0 })
  void load()
})
const pages = () => Array.from({ length: props.to - props.from + 1 }, (_, i) => props.from + i)
</script>

<template>
  <Teleport to="body">
    <div class="kr" role="dialog" aria-modal="true" :aria-label="title" @click.self="emit('close')">
      <div class="box">
        <header>
          <div>
            <small>{{ from === to ? `страница ${from}` : `страницы ${from}–${to}` }}</small>
            <b>{{ title }}</b>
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
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.kr { position: fixed; inset: 0; z-index: 55; display: flex; align-items: center; justify-content: center; padding: 18px; background: rgba(40, 30, 70, .45); backdrop-filter: blur(4px); }
.box { display: flex; flex-direction: column; width: min(900px, 100%); max-height: 100%; border-radius: 20px; background: var(--surface, #fff); box-shadow: 0 20px 60px rgba(40, 30, 70, .35); overflow: hidden; }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--line); }
header div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
header small { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--gold); text-transform: uppercase; }
header b { font-size: 16px; line-height: 1.35; }
.x { flex: none; width: 34px; height: 34px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface); color: inherit; font: inherit; cursor: pointer; }
.x:hover { border-color: var(--gold); }
.body { overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 18px; background: rgba(125, 100, 200, .06); }
figure { margin: 0; }
figure img { display: block; width: 100%; height: auto; border-radius: 10px; box-shadow: 0 2px 14px rgba(40, 30, 70, .15); background: #fff; }
figcaption { margin-top: 6px; text-align: center; font-size: 12px; color: var(--muted); }
.ph { display: grid; place-items: center; aspect-ratio: 0.76; border-radius: 10px; border: 1px dashed var(--line); color: var(--muted); font-size: 14px; }
.ph.err { color: #b3425f; }
</style>
