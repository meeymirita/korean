<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useModalFocus } from '@/composables/useModalFocus'
import { shuffle } from '@/data/korean/tasks'
import SentenceBreakdown from '@/components/korean/SentenceBreakdown.vue'
import type { DaySentence } from '@/data/calendarMarathon'

/**
 * «Составь предложение из слов»: русское предложение дано, корейское собирается из плиток-слов (без клавиатуры).
 * Нажатие на плитку ставит её в конец, нажатие на поставленную возвращает. К верным плиткам добавлены 2 лишние из других предложений.
 * После ответа показывается разбор предложения по словам. Итог по каждому предложению уходит наружу (`result`) и сохраняется в деле; в прогресс слов не пишется (предложения не слова).
 */
const props = defineProps<{ sentences: DaySentence[]; title: string }>()
const emit = defineEmits<{ close: []; result: [ko: string, ok: boolean] }>()
const dlg = ref<HTMLElement>()
useModalFocus(dlg)

interface Tile { id: number; text: string }
const order = ref<DaySentence[]>(shuffle(props.sentences))
const idx = ref(0)
const placed = ref<Tile[]>([])
const pool = ref<Tile[]>([])
const state = ref<'play' | 'right' | 'wrong' | 'shown'>('play')
const good = ref(0)
const wrong = ref<DaySentence[]>([])
const right = ref<DaySentence[]>([])
const tries = ref(0)

const cur = computed(() => order.value[idx.value])
const finished = computed(() => idx.value >= order.value.length)
const words = (s: string) => s.split(/\s+/).filter(Boolean)

function load() {
  const s = cur.value
  if (!s) return
  const own = words(s.ko)
  const others = shuffle(props.sentences.filter(x => x.ko !== s.ko).flatMap(x => words(x.ko)).filter(w => !own.includes(w)))
  const extra = [...new Set(others)].slice(0, own.length > 2 ? 2 : 1)
  pool.value = shuffle([...own, ...extra].map((text, id) => ({ id, text })))
  placed.value = []
  state.value = 'play'
  tries.value = 0
}
load()

const put = (t: Tile) => {
  if (state.value !== 'play') return
  pool.value = pool.value.filter(x => x.id !== t.id)
  placed.value.push(t)
}
const take = (t: Tile) => {
  if (state.value !== 'play') return
  placed.value = placed.value.filter(x => x.id !== t.id)
  pool.value.push(t)
}
const answer = computed(() => placed.value.map(t => t.text).join(' '))

function check() {
  const s = cur.value
  if (!s || state.value !== 'play' || !placed.value.length) return
  tries.value++
  if (answer.value === s.ko) {
    state.value = 'right'
    if (tries.value === 1) {
      good.value++
      right.value.push(s)
    } else wrong.value.push(s)
    emit('result', s.ko, tries.value === 1)
  } else state.value = 'wrong'
}
function retry() {
  // вернуть плитки обратно и дать ещё попытку
  pool.value = shuffle([...pool.value, ...placed.value])
  placed.value = []
  state.value = 'play'
}
function giveUp() {
  const s = cur.value
  if (!s) return
  state.value = 'shown'
  wrong.value.push(s)
  emit('result', s.ko, false)
}
function next() {
  idx.value++
  if (!finished.value) load()
}
function again(list?: DaySentence[]) {
  order.value = shuffle(list ?? props.sentences)
  idx.value = 0
  good.value = 0
  wrong.value = []
  right.value = []
  load()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
  if (e.key === 'Enter' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON' && (state.value === 'right' || state.value === 'shown')) next()
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="mb-back study sky study-modal" @click.self="emit('close')">
      <div ref="dlg" class="mbd" role="dialog" aria-modal="true" :aria-label="title">
        <header>
          <b>{{ title }}</b>
          <button class="x" type="button" aria-label="Закрыть" @click="emit('close')">×</button>
        </header>

        <div v-if="!finished && cur" class="body">
          <div class="bar"><i :style="{ width: (idx / order.length) * 100 + '%' }" /></div>
          <p class="cnt">Предложение {{ idx + 1 }} из {{ order.length }} · с первого раза: {{ good }}</p>
          <p class="label">Составь по-корейски</p>
          <p class="ru">{{ cur.ru }}</p>

          <div class="line" :class="state" aria-label="Твой ответ">
            <button v-for="t in placed" :key="t.id" type="button" class="tile on ko" @click="take(t)">{{ t.text }}</button>
            <span v-if="!placed.length" class="ph">нажимай на слова ниже по порядку</span>
          </div>

          <div class="pool">
            <button v-for="t in pool" :key="t.id" type="button" class="tile ko" @click="put(t)">{{ t.text }}</button>
          </div>

          <p v-if="state === 'right'" class="fb ok">Верно. <span class="ko">{{ cur.ko }}</span></p>
          <p v-else-if="state === 'wrong'" class="fb bad">Не совсем. Убери лишнее и проверь порядок слов: в корейском глагол стоит в конце.</p>
          <p v-else-if="state === 'shown'" class="fb bad">Правильно так: <span class="ko">{{ cur.ko }}</span></p>
          <div v-if="state === 'right' || state === 'shown'" class="brk">
            <SentenceBreakdown :key="cur.ko" :sentence="cur.ko" :translation="cur.ru" />
          </div>

          <div class="acts">
            <template v-if="state === 'play'">
              <button type="button" class="go" :disabled="!placed.length" @click="check">Проверить</button>
              <button type="button" @click="giveUp">Не знаю</button>
            </template>
            <template v-else-if="state === 'wrong'">
              <button type="button" class="go" @click="retry">Ещё раз</button>
              <button type="button" @click="giveUp">Показать ответ</button>
            </template>
            <button v-else type="button" class="go" @click="next">{{ idx + 1 >= order.length ? 'Итог' : 'Дальше (Enter)' }}</button>
          </div>
        </div>

        <div v-else class="body end">
          <p class="big">{{ good }} из {{ order.length }} <small>с первого раза</small></p>
          <div v-if="right.length" class="miss good">
            <b>Верно с первого раза ({{ right.length }}):</b>
            <span v-for="s in right" :key="s.ko"><span class="ko">{{ s.ko }}</span> — {{ s.ru }}</span>
          </div>
          <div v-if="wrong.length" class="miss">
            <b>Повтори эти ({{ wrong.length }}):</b>
            <span v-for="s in wrong" :key="s.ko"><span class="ko">{{ s.ko }}</span> — {{ s.ru }}</span>
          </div>
          <div class="acts">
            <button v-if="wrong.length" type="button" @click="again(wrong)">Ещё раз только эти ({{ wrong.length }})</button>
            <button type="button" class="go" @click="emit('close')">Готово</button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mb-back { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 12px; background: rgba(60, 55, 110, .35); backdrop-filter: blur(3px); }
.mbd { width: min(1000px, calc(100vw - 24px)); height: calc(100dvh - 24px); overflow: auto; background: #fff; border-radius: 22px; box-shadow: 0 24px 60px rgba(80, 70, 150, .3); color: #2f2c52; font-weight: 600; }
header { display: flex; align-items: center; padding: 20px 28px 8px; }
header b { font-size: 20px; }
.x { margin-left: auto; width: 34px; height: 34px; border: 0; border-radius: 99px; background: #f1effa; font-size: 22px; line-height: 1; cursor: pointer; }
.body { display: grid; align-content: start; gap: 18px; padding: 10px 28px 28px; }
.bar { height: 6px; background: #eeeaf9; border-radius: 99px; overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, #8f7cf0, #d64da9); transition: width .25s; }
.cnt { margin: 0; color: #6f6a9c; font-size: 15px; }
.label { margin: 4px 0 0; color: #7863ff; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; }
.ru { margin: 0; font-size: clamp(28px, 4vw, 40px); font-weight: 700; line-height: 1.25; }
.line { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; min-height: 100px; padding: 16px; border: 2px dashed #d9d0f7; border-radius: 16px; background: #faf8ff; }
.line.right { border-style: solid; border-color: #2f7a52; background: #f0faf5; }
.line.wrong { border-style: solid; border-color: #b44634; background: #fdf1ef; }
.ph { color: #a9a5cf; font-size: 13px; font-weight: 500; }
.pool { display: flex; flex-wrap: wrap; gap: 12px; min-height: 72px; }
.tile { padding: 16px 22px; border: 1.5px solid #dcd5f8; border-radius: 16px; background: #fff; font-size: clamp(22px, 3.2vw, 30px); font-weight: 700; cursor: pointer; transition: transform .1s, border-color .1s; }
.tile:hover { border-color: #8f7cf0; transform: translateY(-1px); }
.tile.on { background: #efeaff; border-color: #8f7cf0; }
.ko { font-family: 'Noto Sans KR', sans-serif; }
.fb { margin: 0; font-size: 18px; line-height: 1.45; }
.fb.ok { color: #2f7a52; }
.fb.bad { color: #b44634; }
.acts { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; }
.acts button { padding: 16px; font-size: 17px; border: 1px solid #e8e4f7; border-radius: 14px; background: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.acts .go { color: #fff; border: 0; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
.acts button:disabled { opacity: .5; cursor: default; }
.big { margin: 0; text-align: center; font-size: 34px; font-weight: 800; }
.big small { font-size: 15px; color: #6f6a9c; font-weight: 600; }
.miss { display: grid; gap: 6px; font-size: 14px; }
.miss.good { color: #2f7a52; }
.brk { margin-top: 2px; }
.brk :deep(.bd-rule), .brk :deep(.ask-host) { display: none; }
</style>
