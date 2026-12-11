<script setup lang="ts">
/**
 * Окно «Фото» карточки грамматики: слева все картинки библиотеки, у которых есть тег этой грамматики,
 * справа выбранная картинка крупно с названием, описанием и тегами. Нажатие на картинку справа открывает её на весь экран (`PhotoViewer`).
 * Картинки библиотеки видит только владелец (`stores/images.ts`).
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PhotoViewer from '@/components/korean/PhotoViewer.vue'
import { useImagesStore } from '@/stores/images'

const props = defineProps<{
  open: boolean
  /** название карточки без разметки */
  title: string
  ru?: string
  /** тег грамматики, по нему выбираются картинки библиотеки */
  tag: string
}>()
const emit = defineEmits<{ close: [] }>()

const store = useImagesStore()

interface Entry {
  key: string
  caption: string
  description: string
  tags: string[]
  id: string
}
const entries = computed<Entry[]>(() => {
  const out: Entry[] = []
  for (const it of store.items) if (it.tags.includes(props.tag)) out.push({ key: it.id, id: it.id, caption: it.caption || it.name, description: it.description, tags: it.tags })
  return out
})

const picked = ref('')
const current = computed(() => entries.value.find(e => e.key === picked.value) ?? entries.value[0] ?? null)

/** Адреса миниатюр и больших картинок подгружаются по мере надобности. */
const thumbs = ref<Record<string, string>>({})
const fulls = ref<Record<string, string>>({})
async function loadThumb(e: Entry) {
  if (thumbs.value[e.key]) return
  try {
    thumbs.value[e.key] = await store.blobUrl(e.id, 'thumb')
  } catch {
    /* останется заглушка */
  }
}
async function loadFull(e: Entry | null) {
  if (!e || fulls.value[e.key]) return
  try {
    fulls.value[e.key] = await store.blobUrl(e.id, 'file')
  } catch {
    /* останется миниатюра */
  }
}
const thumbOf = (e: Entry) => thumbs.value[e.key]
/** Справа сначала видна миниатюра, пока грузится оригинал. */
const stageSrc = computed(() => {
  const e = current.value
  if (!e) return ''
  return fulls.value[e.key] || thumbs.value[e.key] || ''
})

watch(() => [props.open, props.tag], () => {
  if (props.open) picked.value = ''
}, { immediate: true })
watch(() => [props.open, entries.value.map(e => e.key).join()], () => {
  if (!props.open) return
  entries.value.forEach(e => void loadThumb(e))
}, { immediate: true })
watch(current, e => {
  if (props.open) {
    void loadFull(e)
    // соседние картинки подгружаются заранее, чтобы листание не ждало
    const i = entries.value.findIndex(x => x.key === e?.key)
    for (const n of [entries.value[i - 1], entries.value[i + 1]]) void loadFull(n ?? null)
  }
}, { immediate: true })

const zoomSrc = ref<string | null>(null)
const move = (d: number) => {
  const i = entries.value.findIndex(e => e.key === current.value?.key)
  const next = entries.value[i + d]
  if (next) picked.value = next.key
}
function onKey(e: KeyboardEvent) {
  if (!props.open || zoomSrc.value) return
  if (e.key === 'Escape') {
    e.stopImmediatePropagation()
    emit('close')
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') move(-1)
  else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') move(1)
  else return
  e.preventDefault()
}
onMounted(() => document.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="gp-back" role="dialog" aria-modal="true" :aria-label="`Фото: ${title}`" @click.self="emit('close')">
      <div class="gp-box">
        <button type="button" class="gp-x" aria-label="Закрыть" @click="emit('close')">✕</button>
        <section class="gp-left">
          <header>
            <h2>{{ title }}</h2>
            <p v-if="ru">{{ ru }}</p>
            <small>{{ entries.length ? `Картинок: ${entries.length} · тег #${tag}` : `Картинок с тегом #${tag} пока нет` }}</small>
          </header>
          <ul class="gp-list">
            <li v-for="e in entries" :key="e.key">
              <button type="button" class="gp-thumb" :class="{ on: e.key === current?.key }" :aria-label="e.caption" :aria-pressed="e.key === current?.key" @click="picked = e.key">
                <img v-if="thumbOf(e)" :src="thumbOf(e)" :alt="e.caption" loading="lazy" draggable="false" />
                <span v-else class="gp-wait">…</span>
                <small>{{ e.caption }}</small>
              </button>
            </li>
          </ul>
        </section>
        <section class="gp-right">
          <template v-if="current">
            <div class="gp-stage">
              <img v-if="stageSrc" :src="stageSrc" :alt="current.caption" draggable="false" title="Нажми, чтобы открыть на весь экран" @click="zoomSrc = stageSrc" />
              <span v-else class="gp-wait">Загружаю…</span>
            </div>
            <div class="gp-info">
              <b>{{ current.caption }}</b>
              <p v-if="current.description">{{ current.description }}</p>
              <span v-if="current.tags.length" class="gp-tags"><i v-for="t in current.tags" :key="t" :class="{ on: t === tag }">#{{ t }}</i></span>
            </div>
          </template>
          <p v-else class="gp-none">Добавь картинке тег <b>#{{ tag }}</b> в библиотеке «Картинки», и она появится здесь.</p>
        </section>
      </div>
    </div>
  </Teleport>
  <PhotoViewer :src="zoomSrc" :alt="current?.caption" @close="zoomSrc = null" />
</template>

<style>
.gp-back { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 20px; background: rgba(24, 28, 70, .72); backdrop-filter: blur(8px); font-family: 'Archivo', 'Noto Sans KR', sans-serif; color: #20265c; }
.gp-box { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); width: min(1240px, 100%); height: min(720px, 100%); overflow: hidden; background: #fff; border-radius: 22px; box-shadow: 0 40px 90px -20px rgba(10, 14, 50, .7); }
.gp-x { position: absolute; top: 12px; right: 12px; z-index: 2; width: 34px; height: 34px; padding: 0; font: inherit; font-size: 15px; color: #20265c; background: #f1eaff; border: 0; border-radius: 50%; cursor: pointer; }
.gp-left { display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: 22px 18px 14px 22px; }
.gp-left h2 { margin: 0; font-size: 26px; line-height: 1.2; word-break: keep-all; }
.gp-left header p { margin: 4px 0 0; font-size: 14.5px; color: #6c70a8; }
.gp-left header small { display: block; margin-top: 8px; font-size: 13px; font-weight: 600; color: #8f7cf0; }
.gp-list { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); align-content: start; gap: 12px; margin: 14px 0 0; padding: 4px 6px 6px 0; overflow-y: auto; list-style: none; }
.gp-thumb { display: flex; flex-direction: column; width: 100%; padding: 0; overflow: hidden; font: inherit; color: inherit; text-align: left; background: #fff; border: 2px solid #ece7fb; border-radius: 14px; cursor: pointer; transition: border-color .2s, transform .2s; }
.gp-thumb:hover { transform: translateY(-2px); border-color: #c9bdfa; }
.gp-thumb.on { border-color: #d64da9; box-shadow: 0 8px 20px -8px rgba(214, 77, 169, .55); }
.gp-thumb img, .gp-thumb .gp-wait { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; background: #f1eaff; }
.gp-thumb small { padding: 6px 10px 8px; font-size: 12.5px; font-weight: 600; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.gp-wait { display: grid; place-items: center; color: #8f94c4; }
.gp-right { display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 0; padding: 14px; background: #f1eaff; }
.gp-stage { position: relative; flex: 1; min-height: 0; }
.gp-stage > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; border-radius: 12px; cursor: zoom-in; }
.gp-stage > .gp-wait { position: absolute; inset: 0; }
.gp-info { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; max-height: 38%; overflow-y: auto; background: #fff; border-radius: 14px; }
.gp-info b { font-size: 16px; overflow-wrap: anywhere; }
.gp-info p { margin: 0; font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
.gp-tags { display: flex; flex-wrap: wrap; gap: 5px; }
.gp-tags i { padding: 2px 10px; font-style: normal; font-size: 12.5px; font-weight: 600; color: #8a6a1f; background: rgba(168, 130, 47, .14); border-radius: 99px; }
.gp-tags i.on { color: #fff; background: #d64da9; }
.gp-none { margin: auto; max-width: 320px; text-align: center; font-size: 15px; line-height: 1.5; color: #6c70a8; }
@media (max-width: 860px) {
  .gp-back { padding: 0; }
  .gp-box { grid-template-columns: 1fr; grid-template-rows: minmax(0, 42%) minmax(0, 1fr); width: 100%; height: 100%; border-radius: 0; }
  .gp-left { padding: 16px 14px 8px; }
  .gp-left h2 { padding-right: 40px; font-size: 21px; }
}
</style>
