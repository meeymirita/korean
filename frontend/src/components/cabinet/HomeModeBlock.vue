<script setup lang="ts">
import Icon from '@/components/Icon.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import yuna720 from '@/assets/home/yuna-720.webp'
import MosaicWall from '@/components/home/MosaicWall.vue'
import WallText from '@/components/home/WallText.vue'
import { DEFAULT_TEXT, HOME_MODE_KEY, OFF, POSITIONS, SIZE_MAX, SIZE_MIN, TEXT_MAX, toHomeMode, type HomeMode, type WallFont, type WallPos, type WallTextStyle } from '@/composables/useHomeMode'
import { askConfirm } from '@/composables/useConfirm'
import { errText, fetchT, LONG_TIMEOUT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'

/**
 * «Настройки» → «Главная страница»: галочка «стена из картинок», загрузка любого числа картинок, предпросмотр стены
 * и обмен картинок местами нажатием (нажми одну, потом другую). Только владелец.
 */
const progress = useProgressStore()
const toast = useToastStore()
const mode = ref<HomeMode>({ ...OFF })
const busy = ref(false)
const status = ref('')
const MAX = 12 * 1024 * 1024
const headers = (json = false) => ({ Authorization: `Bearer ${progress.bearer}`, ...(json ? { 'Content-Type': 'application/json' } : {}) })

/** Предпросмотр: как стена выглядит на компьютере и на телефоне */
const VIEWS = [
  { id: 'pc', label: 'Компьютер', aspect: 16 / 9 },
  { id: 'phone', label: 'Телефон', aspect: 9 / 19.5 },
] as const
const view = ref<(typeof VIEWS)[number]['id']>('pc')
const aspect = computed(() => VIEWS.find(v => v.id === view.value)!.aspect)
/** Выбранная в предпросмотре картинка; нажатие на другую меняет их местами */
const sel = ref(-1)

/** Надпись: правится здесь же, в предпросмотре видна сразу, на сервер уходит через секунду после последнего изменения */
const t = ref<WallTextStyle>({ ...DEFAULT_TEXT })
const FONT_NAMES: { id: WallFont; label: string }[] = [
  { id: 'sans', label: 'Обычный' },
  { id: 'ko', label: 'Корейский' },
  { id: 'serif', label: 'С засечками' },
]
const POS_NAMES: Record<WallPos, string> = { tl: 'сверху слева', tc: 'сверху по центру', tr: 'сверху справа', ml: 'слева', mc: 'по центру', mr: 'справа', bl: 'снизу слева', bc: 'снизу по центру', br: 'снизу справа' }
const same = (a: WallTextStyle, b: WallTextStyle) => (Object.keys(DEFAULT_TEXT) as (keyof WallTextStyle)[]).every(k => a[k] === b[k])
const pickText = (m: HomeMode): WallTextStyle => ({ text: m.text, size: m.size, font: m.font, bold: m.bold, color: m.color, plate: m.plate, pos: m.pos })
const saved = ref(true)
let timer: ReturnType<typeof setTimeout> | undefined

async function load() {
  try {
    const res = await fetchT('/api/home-mode')
    if (!res.ok) return
    mode.value = toHomeMode(await res.json())
    if (saved.value) t.value = pickText(mode.value)
  } catch {
    /* сервер не ответил: остаётся выключенное */
  }
}
onMounted(load)
onBeforeUnmount(() => {
  clearTimeout(timer)
  if (!saved.value) void saveText()
})

async function saveText() {
  clearTimeout(timer)
  try {
    mode.value = await call('/api/home-mode', { method: 'PUT', headers: headers(true), body: JSON.stringify(t.value) })
    saved.value = true
    await refreshHome()
  } catch (e) {
    toast.error(errText(e) || 'Не удалось сохранить текст')
  }
}
watch(t, () => {
  clearTimeout(timer)
  // значения совпали с серверными (первая загрузка или возврат к сохранённому): сохранять нечего
  if (same(t.value, pickText(mode.value))) {
    saved.value = true
    return
  }
  saved.value = false
  timer = setTimeout(saveText, 1000)
}, { deep: true })

/** Главная, если она открыта в этой же вкладке, перечитывает режим */
const refreshHome = () => refreshNuxtData(HOME_MODE_KEY)

async function call(path: string, init: RequestInit, timeout?: number): Promise<HomeMode> {
  const res = await fetchT(path, init, timeout)
  if (!res.ok) throw new Error(res.status === 413 ? 'Файл слишком большой' : res.status === 400 ? 'Сервер не принял картинку' : `Ошибка ${res.status}`)
  return toHomeMode(await res.json())
}

async function setMinimal(on: boolean) {
  busy.value = true
  try {
    mode.value = await call('/api/home-mode', { method: 'PUT', headers: headers(true), body: JSON.stringify({ minimal: on }) })
    await refreshHome()
    toast.ok(on ? 'Главная: стена из картинок и кнопка «Войти»' : 'Главная вернулась к обычному виду')
  } catch (e) {
    toast.error(errText(e) || 'Не удалось сохранить')
    await load()
  } finally {
    busy.value = false
  }
}

/** Любое число файлов: уходят по одному, новые встают в конец стены */
async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  if (!files.length) return
  const ok = files.filter(f => f.type.startsWith('image/') && f.size <= MAX)
  if (ok.length < files.length) toast.error(`Пропущено файлов: ${files.length - ok.length} (нужны картинки до 12 МБ)`)
  busy.value = true
  let done = 0
  try {
    for (const f of ok) {
      status.value = `Загружаю ${done + 1} из ${ok.length}…`
      const form = new FormData()
      form.append('file', f)
      mode.value = await call('/api/home-mode/images', { method: 'POST', headers: headers(), body: form }, LONG_TIMEOUT)
      done++
    }
    if (done) toast.ok(done === 1 ? 'Картинка добавлена' : `Добавлено картинок: ${done}`)
  } catch (err) {
    toast.error(`${errText(err) || 'Не удалось загрузить'}${done ? ` (загружено ${done} из ${ok.length})` : ''}`)
  } finally {
    status.value = ''
    busy.value = false
    await refreshHome()
  }
}

/** Нажатие в предпросмотре: первая картинка выбирается, вторая меняется с ней местами, повторное нажатие снимает выбор */
async function pick(i: number) {
  if (busy.value) return
  if (sel.value < 0 || sel.value === i) {
    sel.value = sel.value === i ? -1 : i
    return
  }
  const items = [...mode.value.items]
  const a = sel.value
  ;[items[a], items[i]] = [items[i]!, items[a]!]
  sel.value = -1
  await saveOrder(items)
}

async function saveOrder(items: HomeMode['items']) {
  const before = mode.value
  mode.value = { ...before, items }
  busy.value = true
  try {
    mode.value = await call('/api/home-mode', { method: 'PUT', headers: headers(true), body: JSON.stringify({ order: items.map(x => x.id) }) })
    await refreshHome()
  } catch (e) {
    mode.value = before
    toast.error(errText(e) || 'Не удалось поменять местами')
  } finally {
    busy.value = false
  }
}

async function shuffle() {
  const items = [...mode.value.items]
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[items[i], items[j]] = [items[j]!, items[i]!]
  }
  sel.value = -1
  await saveOrder(items)
}

async function removeSelected() {
  const it = mode.value.items[sel.value]
  if (!it) return
  if (!(await askConfirm({ title: 'Убрать картинку со стены?', text: 'Она удалится с сервера. Остальные займут её место.', ok: 'Убрать', danger: true }))) return
  busy.value = true
  try {
    mode.value = await call(`/api/home-mode/images/${encodeURIComponent(it.id)}`, { method: 'DELETE', headers: headers() })
    sel.value = -1
    await refreshHome()
    toast.ok('Картинка убрана')
  } catch (e) {
    toast.error(errText(e) || 'Не удалось убрать картинку')
  } finally {
    busy.value = false
  }
}

async function clearAll() {
  if (!(await askConfirm({ title: 'Убрать все картинки?', text: `Со стены удалятся все картинки (${mode.value.items.length}). Вместо них на главной будет картинка с Юной.`, ok: 'Убрать все', danger: true }))) return
  busy.value = true
  try {
    for (const it of [...mode.value.items]) mode.value = await call(`/api/home-mode/images/${encodeURIComponent(it.id)}`, { method: 'DELETE', headers: headers() })
    sel.value = -1
    await refreshHome()
    toast.ok('Стена пуста')
  } catch (e) {
    toast.error(errText(e) || 'Не удалось убрать картинки')
    await load()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="st-block home-mode">
    <h3>Главная страница</h3>
    <p>Страница <b>/</b> может показывать только стену из твоих картинок (без зазоров, на весь экран) и сверху кнопку «Войти». Вид меняется у всех посетителей.</p>
    <label class="st-edit">
      <input type="checkbox" :checked="mode.minimal" :disabled="busy" @change="setMinimal(($event.target as HTMLInputElement).checked)" />
      <span><b>Только картинки и кнопка «Войти»</b><small>Выключено: обычная главная с заголовком, словом дня и ссылками. Включено: на всю страницу стена из картинок ниже, больше ничего.</small></span>
    </label>

    <div class="hm-bar">
      <label class="st-up"><template v-if="busy && status">{{ status }}</template><template v-else><Icon name="picture" /> Добавить картинки</template><input type="file" accept="image/*" multiple :disabled="busy" @change="upload" /></label>
      <button v-if="mode.items.length > 1" class="st-up" type="button" :disabled="busy" @click="shuffle">Перемешать</button>
      <button v-if="sel >= 0" class="st-up hm-del" type="button" :disabled="busy" @click="removeSelected">Убрать выбранную</button>
      <button v-if="mode.items.length" class="st-up" type="button" :disabled="busy" @click="clearAll">Убрать все</button>
      <RouterLink to="/" class="st-up">Открыть главную</RouterLink>
    </div>

    <div class="hm-text">
      <label for="hm-text-input"><b>Текст на стене</b><small>{{ t.text.length }} / {{ TEXT_MAX }}{{ saved ? '' : ' · сохраняю…' }}</small></label>
      <textarea id="hm-text-input" v-model="t.text" :maxlength="TEXT_MAX" rows="3" placeholder="Любой текст, например: 우리말. Пустое поле: текста нет. Новая строка делает перенос."></textarea>

      <div class="hm-opts">
        <div class="hm-opt hm-size">
          <span>Размер</span>
          <input v-model.number="t.size" type="range" :min="SIZE_MIN" :max="SIZE_MAX" step="0.5" aria-label="Размер шрифта" />
          <b>{{ t.size }}</b>
        </div>
        <div class="hm-opt">
          <span>Шрифт</span>
          <button v-for="f in FONT_NAMES" :key="f.id" type="button" class="chip" :class="{ on: t.font === f.id }" @click="t.font = f.id">{{ f.label }}</button>
        </div>
        <div class="hm-opt">
          <span>Начертание</span>
          <button type="button" class="chip" :class="{ on: !t.bold }" @click="t.bold = false">Обычный</button>
          <button type="button" class="chip" :class="{ on: t.bold }" @click="t.bold = true">Жирный</button>
        </div>
        <div class="hm-opt">
          <span>Цвет</span>
          <button type="button" class="chip" :class="{ on: t.color === 'dark' }" @click="t.color = 'dark'">Тёмный</button>
          <button type="button" class="chip" :class="{ on: t.color === 'light' }" @click="t.color = 'light'">Белый</button>
          <label class="hm-plate"><input v-model="t.plate" type="checkbox" /> плашка под текстом</label>
        </div>
        <div class="hm-opt">
          <span>Где</span>
          <div class="hm-grid" role="group" aria-label="Где стоит текст">
            <button v-for="p in POSITIONS" :key="p" type="button" :class="{ on: t.pos === p }" :aria-label="POS_NAMES[p]" :aria-pressed="t.pos === p" :title="POS_NAMES[p]" @click="t.pos = p"></button>
          </div>
          <small>{{ POS_NAMES[t.pos] }}</small>
        </div>
      </div>
    </div>

    <template v-if="mode.items.length || t.text.trim()">
      <div class="hm-views">
        <button v-for="v in VIEWS" :key="v.id" type="button" class="chip" :class="{ on: view === v.id }" @click="view = v.id">{{ v.label }}</button>
        <span v-if="mode.items.length" class="hm-count">{{ mode.items.length }} {{ mode.items.length === 1 ? 'картинка' : 'картинок' }}</span>
      </div>
      <div class="hm-preview" :class="view" :style="{ aspectRatio: String(aspect) }">
        <MosaicWall v-if="mode.items.length" :items="mode.items" :aspect="aspect" pickable light :selected="sel" @pick="pick" />
        <img v-else class="hm-yuna" :src="yuna720" alt="" />
        <WallText :t="t" />
      </div>
      <p v-if="mode.items.length" class="hm-hint">Нажми на картинку, потом на другую: они поменяются местами. Номера видны только здесь. Картинки сжимаются до 1600 px и подрезаются по краям, чтобы закрыть всё место.</p>
    </template>
    <p v-if="!mode.items.length" class="hm-hint">Пока ни одной картинки: если включить режим сейчас, на главной будет одна картинка с Юной. Добавь картинки, можно сразу много.</p>
  </div>
</template>

<style scoped>
.hm-text { margin-top: 16px; }
.hm-text > label { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 14px; }
.hm-text small { font-size: 12px; color: var(--muted); }
.hm-text textarea { width: 100%; margin-top: 6px; padding: 10px 12px; font: inherit; font-size: 14px; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 12px; resize: vertical; }
.hm-text textarea:focus { outline: none; border-color: var(--gold); }
.hm-opts { display: flex; flex-direction: column; gap: 10px; margin-top: 12px; }
.hm-opt { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hm-opt > span { width: 92px; flex: none; font-size: 13px; color: var(--muted); }
.hm-opt small { font-size: 12.5px; color: var(--muted); }
.hm-size input { flex: 1 1 160px; max-width: 280px; accent-color: #8c78da; }
.hm-size b { min-width: 32px; font-size: 13px; }
.hm-plate { display: inline-flex; align-items: center; gap: 6px; margin-left: 6px; font-size: 13px; cursor: pointer; }
.hm-plate input { accent-color: #8c78da; }
.hm-grid { display: grid; grid-template-columns: repeat(3, 26px); gap: 4px; padding: 5px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); }
.hm-grid button { height: 18px; border: 0; border-radius: 5px; background: var(--gold-soft); cursor: pointer; }
.hm-grid button:hover { background: var(--line); }
.hm-grid button.on { background: #d64da9; }
.hm-yuna { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.hm-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.hm-del { color: var(--bad, #c0392b); }
.hm-views { display: flex; align-items: center; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
.hm-count { margin-left: auto; font-size: 12.5px; color: var(--muted); }
.hm-preview { position: relative; margin-top: 10px; overflow: hidden; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); }
.hm-preview.pc { width: 100%; max-width: 720px; }
.hm-preview.phone { width: 100%; max-width: 240px; }
.hm-hint { margin: 10px 0 0; font-size: 12.5px; line-height: 1.45; color: var(--muted); }
</style>
