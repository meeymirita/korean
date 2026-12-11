<script setup lang="ts">
/**
 * Окно просмотра картинки из библиотеки (`ImagesTab.vue`): картинка слева целиком, справа название, описание, теги и действия.
 * Изменения сохраняются сами (уход из поля, переход к другой картинке, закрытие). Нажатие на картинку открывает её крупно:
 * ползунок справа, кнопки «−», «+», щипок на тачпаде (Ctrl + колесо) и клавиши `+`, `−`, `0` меняют размер, «По размеру экрана» возвращает вписанный вид.
 * Увеличенную картинку двигают: тянуть мышью, пальцем или нажатием на тачпаде (`dragPointer`) либо двумя пальцами по тачпаду (обычная прокрутка).
 * Листает по списку `items` (в библиотеке это показанные сейчас картинки, с учётом поиска и фильтров).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import GrammarTagPicker from '@/components/cabinet/GrammarTagPicker.vue'
import TagInput from '@/components/cabinet/TagInput.vue'
import { askConfirm } from '@/composables/useConfirm'
import { useAllTags } from '@/composables/useAllTags'
import { dragPointer } from '@/lib/dragdrop'
import { errText } from '@/lib/http'
import { MAX_CAPTION, MAX_DESCRIPTION, formatSize, useImagesStore, type ImageItem } from '@/stores/images'
import { useToastStore } from '@/stores/toast'

const props = defineProps<{
  /** id открытой картинки, `null` = окно закрыто */
  modelValue: string | null
  /** по каким картинкам листать */
  items: ImageItem[]
}>()
const emit = defineEmits<{
  'update:modelValue': [id: string | null]
  /** картинка ушла в корзину */
  removed: [id: string]
}>()

const store = useImagesStore()
const toast = useToastStore()
const suggest = useAllTags(true)

const current = computed(() => store.items.find(i => i.id === props.modelValue) ?? null)
const index = computed(() => props.items.findIndex(i => i.id === props.modelValue))
const full = ref('')
const caption = ref('')
const description = ref('')
const tags = ref<string[]>([])
const gram = ref(false)
const state = ref<'' | 'saving' | 'saved'>('')
/** Картинка открыта на весь экран (нажатие по картинке) */
const zoom = ref(false)
/** Масштаб увеличенной картинки: 1 = помещается в экран целиком, дальше крутим колесом или кнопками, лишнее прокручивается */
const scale = ref(1)
const nat = ref({ w: 0, h: 0 })
const vp = ref({ w: 0, h: 0 })
const MIN_SCALE = 0.25
const MAX_SCALE = 8
const zoomW = computed(() => {
  const { w, h } = nat.value
  if (!w || !h) return 0
  const fit = Math.min((vp.value.w - 40) / w, (vp.value.h - 40) / h)
  return Math.round(w * fit * scale.value)
})
const zoomPct = computed(() => (nat.value.w ? Math.round((zoomW.value / nat.value.w) * 100) : 100))
function setNat(e: Event) {
  const i = e.target as HTMLImageElement
  nat.value = { w: i.naturalWidth, h: i.naturalHeight }
}
function openZoom() {
  scale.value = 1
  vp.value = { w: window.innerWidth, h: window.innerHeight }
  zoom.value = true
}
const zoomEl = ref<HTMLElement | null>(null)
/** картинка больше окна: её можно двигать */
const zoomBig = computed(() => {
  const { w, h } = nat.value
  return !!w && scale.value > 1.001 && (zoomW.value > vp.value.w - 40 || zoomW.value * (h / w) > vp.value.h - 40)
})
/** меняет масштаб, оставляя на месте ту точку картинки, что сейчас в середине окна (доля от размера прокручиваемого поля) */
async function setScale(v: number) {
  const el = zoomEl.value
  const fx = el ? (el.scrollLeft + el.clientWidth / 2) / (el.scrollWidth || 1) : 0.5
  const fy = el ? (el.scrollTop + el.clientHeight / 2) / (el.scrollHeight || 1) : 0.5
  scale.value = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v))
  await nextTick()
  if (el) {
    el.scrollLeft = fx * el.scrollWidth - el.clientWidth / 2
    el.scrollTop = fy * el.scrollHeight - el.clientHeight / 2
  }
}
const zoomBy = (k: number) => void setScale(scale.value * k)
/** щипок на тачпаде приходит как колесо с Ctrl: меняем размер картинки; обычное колесо и два пальца двигают её (прокрутка) */
function onZoomWheel(e: WheelEvent) {
  if (!e.ctrlKey) return
  e.preventDefault()
  zoomBy(Math.exp(-e.deltaY * 0.01))
}
/** тянуть картинку: нажали, повели: окно прокручивается следом; после протяжки нажатие на фон не закрывает картинку */
let stopDrag = () => {}
let dragged = false
let from = { x: 0, y: 0, l: 0, t: 0 }
watch(zoomEl, el => {
  stopDrag()
  if (!el) return
  stopDrag = dragPointer({
    trigger: el,
    onPress: (x, y) => { from = { x, y, l: el.scrollLeft, t: el.scrollTop }; dragged = false },
    onMove: (x, y) => { el.scrollLeft = from.l - (x - from.x); el.scrollTop = from.t - (y - from.y) },
    onEnd: (_x, _y, _vx, _vy, moved) => { dragged = moved },
  })
})
function onZoomClick(e: MouseEvent) {
  if (dragged) { dragged = false; return }
  if ((e.target as HTMLElement).tagName !== 'IMG') zoom.value = false
}

const dirty = computed(() => {
  const it = current.value
  return !!it && (caption.value.trim() !== it.caption || description.value.trim() !== it.description || tags.value.join('\n') !== it.tags.join('\n'))
})

async function save() {
  const it = current.value
  if (!it || !dirty.value) return
  state.value = 'saving'
  try {
    await store.update(it.id, { caption: caption.value, description: description.value, tags: tags.value })
    state.value = 'saved'
  } catch (e) {
    state.value = ''
    toast.error(`Не сохранилось: ${errText(e)}`)
  }
}

/** Перейти к картинке (или закрыть, `null`): правки прежней сохраняются, ничего не теряется */
async function show(id: string | null) {
  await save()
  emit('update:modelValue', id)
}

/** Открылась другая картинка (кликом по карточке, стрелкой или снаружи): поля и сама картинка подгружаются заново */
watch(() => props.modelValue, async id => {
  zoom.value = false
  full.value = ''
  state.value = ''
  gram.value = false
  nat.value = { w: 0, h: 0 }
  const it = store.items.find(i => i.id === id)
  caption.value = it?.caption ?? ''
  description.value = it?.description ?? ''
  tags.value = [...(it?.tags ?? [])]
  if (!it) return
  try {
    const url = await store.blobUrl(it.id, 'file')
    if (props.modelValue === it.id) full.value = url
  } catch {
    toast.error('Не получилось открыть картинку')
  }
  // соседние картинки подгружаются заранее, чтобы листание не ждало
  for (const n of [props.items[index.value - 1], props.items[index.value + 1]]) if (n) void store.blobUrl(n.id, 'file').catch(() => undefined)
}, { immediate: true })

const step = (d: number) => {
  const next = props.items[index.value + d]
  if (next) void show(next.id)
}

async function remove() {
  const it = current.value
  if (!it) return
  if (!(await askConfirm({ title: `Убрать картинку «${it.caption || it.name}» в корзину?`, text: 'Она будет лежать в корзине 30 дней, её можно вернуть. Файл на Диске не удаляется.', ok: 'В корзину', danger: true }))) return
  try {
    const next = props.items[index.value + 1] ?? props.items[index.value - 1]
    await store.remove(it.id)
    toast.ok('Картинка в корзине')
    emit('removed', it.id)
    emit('update:modelValue', next?.id ?? null)
  } catch (e) {
    toast.error(errText(e))
  }
}

function download() {
  const it = current.value
  if (!it || !full.value) return
  const a = document.createElement('a')
  a.href = full.value
  a.download = it.name
  a.click()
}

function onKey(e: KeyboardEvent) {
  if (!props.modelValue) return
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)
  if (e.key === 'Escape') {
    e.stopImmediatePropagation()
    if (zoom.value) zoom.value = false
    else void show(null)
  } else if (zoom.value) {
    // в увеличении: + и − меняют размер, 0 возвращает по размеру экрана
    if (e.key === '+' || e.key === '=') zoomBy(1.25)
    else if (e.key === '-') zoomBy(1 / 1.25)
    else if (e.key === '0') void setScale(1)
  } else if (!typing && e.key === 'ArrowLeft') step(-1)
  else if (!typing && e.key === 'ArrowRight') step(1)
}
onMounted(() => document.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey, true)
  stopDrag()
})
</script>

<template>
  <Teleport to="body">
      <!-- `.study` нужен стилям тегов и общих полей; контейнер сам ничего не рисует -->
      <div class="study iv-root">
      <div v-if="current" class="iv-view" role="dialog" aria-modal="true" :aria-label="current.caption || current.name" @click.self="show(null)">
        <div class="iv-box">
          <div class="iv-stage">
            <img v-if="full" :src="full" :alt="current.caption || current.name" draggable="false" title="Нажми, чтобы увеличить" @load="setNat" @click="openZoom" />
            <span v-else class="iv-wait">Загружаю…</span>
            <button type="button" class="iv-nav prev" aria-label="Предыдущая" :disabled="index <= 0" @click="step(-1)">←</button>
            <button type="button" class="iv-nav next" aria-label="Следующая" :disabled="index >= items.length - 1" @click="step(1)">→</button>
            <span class="iv-count">{{ index + 1 }} из {{ items.length }}</span>
          </div>

          <aside class="iv-side">
            <button type="button" class="iv-x" aria-label="Закрыть" @click="show(null)">✕</button>
            <label class="iv-f">
              <span>Название</span>
              <input v-model="caption" :maxlength="MAX_CAPTION" placeholder="Без названия" @blur="save" />
            </label>
            <label class="iv-f">
              <span>Описание</span>
              <textarea v-model="description" :maxlength="MAX_DESCRIPTION" rows="4" placeholder="О чём картинка" @blur="save"></textarea>
            </label>
            <div class="iv-f">
              <span>Теги</span>
              <TagInput v-model="tags" :suggestions="suggest" label="Впиши тег и Enter" @update:model-value="state = ''" />
              <button type="button" class="iv-link" :aria-expanded="gram" @click="gram = !gram">{{ gram ? 'Скрыть грамматику' : 'Выбрать грамматику' }}</button>
              <GrammarTagPicker v-if="gram" v-model="tags" @update:model-value="state = ''" />
            </div>
            <div class="iv-acts">
              <span class="iv-state" :class="{ ok: state === 'saved' && !dirty }">{{ state === 'saving' ? 'Сохраняю…' : dirty ? 'Не сохранено' : state === 'saved' ? 'Сохранено' : '' }}</span>
              <button type="button" class="iv-btn main" :disabled="!dirty || state === 'saving'" @click="save">Сохранить</button>
              <button type="button" class="iv-btn" :disabled="!full" @click="download">Скачать</button>
              <button type="button" class="iv-btn danger" @click="remove">В корзину</button>
            </div>
            <small class="iv-file">{{ current.name }} · {{ current.width }}×{{ current.height }} · {{ formatSize(current.size) }}</small>
          </aside>
        </div>
      </div>
      <div v-if="current && zoom && full" ref="zoomEl" class="iv-zoom" :class="{ big: zoomBig }" role="dialog" aria-modal="true" aria-label="Картинка крупно" @wheel="onZoomWheel" @click="onZoomClick">
        <div class="iv-zoom-in">
          <img :src="full" :alt="current.caption || current.name" draggable="false" :style="{ width: zoomW + 'px' }" />
        </div>
        <button type="button" class="iv-x" aria-label="Закрыть" @click.stop="zoom = false">✕</button>
        <div class="iv-tools" @click.stop>
          <button type="button" aria-label="Уменьшить" :disabled="scale <= MIN_SCALE" @click="zoomBy(1 / 1.25)">−</button>
          <span>{{ zoomPct }}%</span>
          <button type="button" aria-label="Увеличить" :disabled="scale >= MAX_SCALE" @click="zoomBy(1.25)">+</button>
          <button type="button" class="fit" :disabled="scale === 1" @click="setScale(1)">По размеру экрана</button>
        </div>
        <div class="iv-slide" role="group" aria-label="Размер картинки" @click.stop>
          <button type="button" aria-label="Увеличить" :disabled="scale >= MAX_SCALE" @click="zoomBy(1.25)">+</button>
          <span class="iv-rail"><input type="range" :min="Math.round(MIN_SCALE * 100)" :max="MAX_SCALE * 100" step="5" :value="Math.round(scale * 100)" aria-label="Размер картинки" @input="setScale(Number(($event.target as HTMLInputElement).value) / 100)" /></span>
          <button type="button" aria-label="Уменьшить" :disabled="scale <= MIN_SCALE" @click="zoomBy(1 / 1.25)">−</button>
        </div>
      </div>
      </div>
    </Teleport>
</template>

<style>
.iv-wait { display: grid; place-items: center; width: 100%; height: 100%; color: #8f94c4; }
/* окно: картинка целиком слева, поля справа, прокрутки у самого окна нет */
.iv-view { position: fixed; inset: 0; z-index: 300; display: grid; place-items: center; padding: 20px; background: rgba(24, 28, 70, .72); backdrop-filter: blur(8px); font-family: 'Archivo', 'Noto Sans KR', sans-serif; }
.iv-box { display: grid; grid-template-columns: minmax(0, 1fr) 510px; width: min(1320px, 100%); height: min(720px, 100%); overflow: hidden; background: #fff; border-radius: 22px; box-shadow: 0 40px 90px -20px rgba(10, 14, 50, .7); color: #20265c; }
.iv-stage { position: relative; display: grid; place-items: center; min-width: 0; min-height: 0; padding: 14px; background: #f1eaff; }
/* картинка закреплена внутри рамки: высокая не выходит за окно, широкая не вылезает вбок */
.iv-stage > img { position: absolute; inset: 14px; width: calc(100% - 28px); height: calc(100% - 28px); object-fit: contain; border-radius: 10px; cursor: zoom-in; }
.study.iv-root { display: contents; min-height: 0; }
.iv-zoom { position: fixed; inset: 0; z-index: 310; overflow: auto; overscroll-behavior: contain; touch-action: none; background: rgba(12, 14, 40, .92); cursor: zoom-out; }
.iv-zoom.big { cursor: grab; }
.iv-zoom.big:active { cursor: grabbing; }
.iv-zoom-in > img { user-select: none; }
/* ползунок размера справа: сверху «+», снизу «−» */
.iv-slide { position: fixed; top: 50%; right: 18px; z-index: 2; display: grid; justify-items: center; gap: 8px; padding: 10px 6px; transform: translateY(-50%); background: rgba(255, 255, 255, .92); border-radius: 99px; box-shadow: 0 8px 24px rgba(12, 14, 40, .4); }
.iv-root .iv-slide button { width: 30px; height: 30px; padding: 0; font: inherit; font-size: 18px; line-height: 1; color: #20265c; background: #f1eaff; border: 0; border-radius: 50%; cursor: pointer; }
.iv-root .iv-slide button:disabled { opacity: .4; cursor: default; }
.iv-rail { display: block; width: 28px; height: 170px; }
.iv-rail input { width: 170px; height: 28px; margin: 0; transform-origin: 0 0; transform: translate(0, 170px) rotate(-90deg); accent-color: #8f7cf0; cursor: pointer; }
.iv-zoom-in { display: flex; box-sizing: border-box; min-width: 100%; min-height: 100%; padding: 20px; }
.iv-zoom-in > img { flex: none; max-width: none; height: auto; margin: auto; border-radius: 8px; cursor: default; }
.iv-root .iv-zoom > .iv-x { position: fixed; }
.iv-tools { position: fixed; left: 50%; bottom: 18px; z-index: 2; display: flex; align-items: center; gap: 6px; padding: 6px 10px; transform: translateX(-50%); font-family: 'Archivo', 'Noto Sans KR', sans-serif; font-size: 14px; font-weight: 600; color: #20265c; background: rgba(255, 255, 255, .95); border-radius: 99px; box-shadow: 0 8px 22px rgba(0, 0, 0, .35); cursor: default; }
.iv-tools span { min-width: 48px; text-align: center; }
.iv-root .iv-tools button { min-width: 34px; height: 34px; padding: 0 10px; font: inherit; font-size: 18px; color: #20265c; background: #f1eaff; border: 0; border-radius: 99px; cursor: pointer; }
.iv-root .iv-tools button.fit { font-size: 13px; }
.iv-root .iv-tools button:disabled { opacity: .4; cursor: default; }
.iv-root .iv-zoom .iv-x { color: #fff; background: rgba(255, 255, 255, .18); }
.iv-root .iv-nav { position: absolute; top: 50%; width: 38px; height: 38px; margin-top: -19px; font: inherit; font-size: 20px; color: #20265c; background: rgba(255, 255, 255, .92); border: 0; border-radius: 50%; box-shadow: 0 6px 16px rgba(32, 38, 92, .25); cursor: pointer; }
.iv-root .iv-nav.prev { left: 14px; }
.iv-root .iv-nav.next { right: 14px; }
.iv-root .iv-nav:disabled { opacity: .35; cursor: default; }
.iv-count { position: absolute; left: 16px; bottom: 14px; padding: 4px 12px; font-size: 13px; font-weight: 600; background: rgba(255, 255, 255, .92); border-radius: 99px; }
.iv-side { position: relative; display: flex; flex-direction: column; gap: 12px; min-height: 0; padding: 18px 18px 14px; overflow-y: auto; border-left: 1px solid #ece7fb; }
.iv-root .iv-x { position: absolute; top: 12px; right: 12px; width: 34px; height: 34px; padding: 0; font-size: 15px; color: #20265c; background: #f1eaff; border: 0; border-radius: 50%; cursor: pointer; }
.iv-f { display: flex; flex-direction: column; gap: 6px; }
.iv-f > span { font-size: 13px; font-weight: 700; letter-spacing: .02em; color: #6c70a8; }
.iv-side input, .iv-side textarea { width: 100%; box-sizing: border-box; padding: 10px 14px; font: inherit; font-size: 15px; color: #20265c; background: #fff; border: 1px solid rgba(111, 105, 190, .25); border-radius: 12px; outline: none; resize: vertical; }
.iv-side input:focus, .iv-side textarea:focus { border-color: #8f7cf0; }
.study .iv-side .tg-in .tg-box { padding: 8px 12px; background: #fff; border: 1px solid rgba(111, 105, 190, .25); border-radius: 12px; }
.study .iv-side .tg-in .tg-box input { flex: 1; width: auto; min-width: 120px; padding: 4px 0; font-size: 15px; border: 0; border-radius: 0; }
.iv-root .iv-link { align-self: flex-start; padding: 5px 12px; font: inherit; font-size: 13.5px; font-weight: 600; color: #8f7cf0; background: rgba(143, 124, 240, .12); border: 0; border-radius: 99px; cursor: pointer; }
.iv-root .iv-link:hover { color: #fff; background: #8f7cf0; }
.iv-acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: auto; padding-top: 6px; }
.iv-state { flex: 1 0 100%; min-height: 18px; font-size: 13px; color: #b44634; }
.iv-state.ok { color: #2f7a52; }
.iv-root .iv-btn { padding: 9px 16px; font: inherit; font-size: 14px; font-weight: 600; color: #20265c; background: #fff; border: 1.5px solid rgba(111, 105, 190, .3); border-radius: 99px; cursor: pointer; }
.iv-root .iv-btn:hover:not(:disabled) { border-color: #8f7cf0; }
.iv-root .iv-btn:disabled { opacity: .5; cursor: default; }
.iv-root .iv-btn.main { color: #fff; background: linear-gradient(100deg, #e86bc0, #d64da9); border-color: transparent; }
.iv-root .iv-btn.danger { color: #b44634; }
.iv-file { font-size: 12.5px; color: #6c70a8; overflow-wrap: anywhere; }
@media (max-width: 860px) {
  .iv-view { padding: 0; }
  .iv-box { grid-template-columns: 1fr; grid-template-rows: minmax(0, 46%) minmax(0, 1fr); width: 100%; height: 100%; border-radius: 0; }
  .iv-side { border-left: 0; border-top: 1px solid #ece7fb; }
}
</style>
