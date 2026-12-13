<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useModalFocus } from '@/composables/useModalFocus'
import { STUDY } from '@/data/korean/study'
import type { Word } from '@/data/korean/words'

/** Тренировка слов дня в окне: карточки, «корейский → перевод», «перевод → корейский». Результат отдаёт наружу, сама ничего не хранит. */
const props = defineProps<{ words: Word[]; known: Record<number, true>; day: string }>()
const emit = defineEmits<{ close: []; done: [r: { total: number; ok: number; right: number[]; wrong: number[] }] }>()
const dlg = ref<HTMLElement>()
useModalFocus(dlg)

type Mode = 'cards' | 'ko' | 'ru'
const MODES: { id: Mode; title: string; hint: string }[] = [
  { id: 'cards', title: 'Карточки', hint: 'переверни и отметь, знаешь ли' },
  { id: 'ko', title: '한국어 → перевод', hint: 'выбери перевод из четырёх' },
  { id: 'ru', title: 'Перевод → 한국어', hint: 'выбери слово по-корейски' },
]

const mode = ref<Mode>('cards')
const onlyNew = ref(false)
const size = ref(Math.min(20, props.words.length))
const phase = ref<'setup' | 'run' | 'end'>('setup')

const pool = computed(() => (onlyNew.value ? props.words.filter(w => !props.known[w.n]) : props.words))
const maxSize = computed(() => Math.max(1, pool.value.length))
const sizeShown = computed(() => Math.min(size.value, maxSize.value))

const queue = ref<Word[]>([])
const at = ref(0)
const flipped = ref(false)
const picked = ref<string | null>(null)
const options = ref<string[]>([])
const right = ref<number[]>([])
const wrong = ref<number[]>([])
const cur = computed(() => queue.value[at.value])

function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j]!, r[i]!]
  }
  return r
}
const shortT = (w: Word) => w.t.split(/[;,]/)[0]!.trim()
const answerOf = (w: Word) => (mode.value === 'ru' ? w.k : shortT(w))

function makeOptions(w: Word) {
  const right = answerOf(w)
  const others = new Set<string>()
  for (const x of shuffle(STUDY)) {
    if (others.size >= 3) break
    const v = answerOf(x)
    if (v !== right && x.k !== w.k && shortT(x) !== shortT(w) && !others.has(v)) others.add(v)
  }
  options.value = shuffle([right, ...others])
}
/** Верные ответы прошлых кругов («Только ошибки»): в итог идут вместе с последним кругом. */
const earlier = ref<number[]>([])
function start(list: Word[]) {
  earlier.value = list === pool.value ? [] : [...earlier.value, ...right.value]
  queue.value = shuffle(list).slice(0, list === pool.value ? sizeShown.value : list.length)
  at.value = 0
  right.value = []
  wrong.value = []
  phase.value = 'run'
  prepare()
}
function prepare() {
  flipped.value = false
  picked.value = null
  if (cur.value && mode.value !== 'cards') makeOptions(cur.value)
}
function mark(ok: boolean) {
  const w = cur.value
  if (!w) return
  ;(ok ? right : wrong).value.push(w.n)
  next()
}
function choose(o: string) {
  if (picked.value !== null || !cur.value) return
  picked.value = o
  const ok = o === answerOf(cur.value)
  ;(ok ? right : wrong).value.push(cur.value.n)
}
function next() {
  if (at.value + 1 >= queue.value.length) {
    phase.value = 'end'
    return
  }
  at.value++
  prepare()
}
const wrongWords = computed(() => wrong.value.map(n => props.words.find(w => w.n === n)).filter((w): w is Word => !!w))
const percent = computed(() => (queue.value.length ? Math.round((right.value.length / queue.value.length) * 100) : 0))
function finish() {
  const ok = [...new Set([...earlier.value, ...right.value])]
  const bad = wrong.value.filter(n => !ok.includes(n))
  emit('done', { total: ok.length + bad.length, ok: ok.length, right: ok, wrong: bad })
  emit('close')
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="tr-back" @click.self="emit('close')">
      <div ref="dlg" class="tr" role="dialog" aria-modal="true" aria-label="Тренировка слов">
        <header>
          <b>Тренировка слов</b>
          <span>{{ day }}</span>
          <button class="x" type="button" aria-label="Закрыть" @click="emit('close')">×</button>
        </header>

        <div v-if="phase === 'setup'" class="body">
          <div class="modes">
            <label v-for="m in MODES" :key="m.id" :class="{ on: mode === m.id }">
              <input v-model="mode" type="radio" :value="m.id" />
              <b>{{ m.title }}</b>
              <small>{{ m.hint }}</small>
            </label>
          </div>
          <label class="row"><input v-model="onlyNew" type="checkbox" /> только слова, которые ещё не выучены ({{ words.filter(w => !known[w.n]).length }})</label>
          <label class="row col">
            Сколько слов: <b>{{ sizeShown }}</b>
            <input v-model.number="size" type="range" min="1" :max="maxSize" />
          </label>
          <button class="go" type="button" :disabled="!pool.length" @click="start(pool)">Начать</button>
        </div>

        <div v-else-if="phase === 'run' && cur" class="body">
          <div class="bar"><i :style="{ width: `${(at / queue.length) * 100}%` }" /></div>
          <p class="cnt">{{ at + 1 }} из {{ queue.length }} · верно {{ right.length }}</p>

          <template v-if="mode === 'cards'">
            <button class="card" type="button" @click="flipped = !flipped">
              <span class="ko">{{ cur.k }}</span>
              <template v-if="flipped">
                <span class="r">{{ cur.r }}</span>
                <span class="t">{{ cur.t }}</span>
                <span v-if="cur.s" class="s">{{ cur.s }}</span>
              </template>
              <small v-else>нажми, чтобы перевернуть</small>
            </button>
            <div class="two">
              <button type="button" class="no" @click="mark(false)">Ещё раз</button>
              <button type="button" class="yes" @click="mark(true)">Знаю</button>
            </div>
          </template>

          <template v-else>
            <div class="q">{{ mode === 'ko' ? cur.k : shortT(cur) }}</div>
            <div class="opts">
              <button
                v-for="o in options"
                :key="o"
                type="button"
                :class="{ good: picked !== null && o === answerOf(cur), bad: picked === o && o !== answerOf(cur) }"
                :disabled="picked !== null"
                @click="choose(o)"
              >
                {{ o }}
              </button>
            </div>
            <div v-if="picked !== null" class="after">
              <span>{{ cur.k }} · {{ cur.r }} · {{ cur.t }}</span>
              <button class="go" type="button" @click="next">{{ at + 1 >= queue.length ? 'Результат' : 'Дальше' }}</button>
            </div>
          </template>
        </div>

        <div v-else class="body">
          <p class="big">{{ right.length }} из {{ queue.length }} <small>({{ percent }}%)</small></p>
          <div v-if="wrongWords.length" class="miss">
            <b>Повторить:</b>
            <span v-for="w in wrongWords" :key="w.n">{{ w.k }} — {{ w.t }}</span>
          </div>
          <div class="two">
            <button v-if="wrongWords.length" type="button" class="no" @click="start(wrongWords)">Только ошибки</button>
            <button type="button" class="yes" @click="finish">Сохранить и закрыть</button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.tr-back { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 16px; background: rgba(60, 55, 110, .35); backdrop-filter: blur(3px); }
.tr { width: min(520px, 100%); max-height: calc(100dvh - 32px); overflow: auto; background: #fff; border-radius: 22px; box-shadow: 0 24px 60px rgba(80, 70, 150, .3); }
header { display: flex; align-items: center; gap: 10px; padding: 16px 18px 6px; }
header b { font-size: 17px; }
header span { color: #6f6a9c; font-size: 13px; }
.x { margin-left: auto; width: 34px; height: 34px; border: 0; border-radius: 99px; background: #f1effa; font-size: 22px; line-height: 1; cursor: pointer; }
.body { display: grid; gap: 14px; padding: 12px 18px 20px; }
.modes { display: grid; gap: 8px; }
.modes label { display: grid; gap: 2px; padding: 10px 14px; border: 1.5px solid #e6e2f7; border-radius: 14px; cursor: pointer; }
.modes label.on { border-color: #d64da9; background: #fff4fa; }
.modes input { position: absolute; opacity: 0; pointer-events: none; }
.modes label:focus-within { outline: 2px solid #8f7cf0; outline-offset: 2px; }
.modes small { color: #6f6a9c; }
.row { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.row.col { flex-direction: column; align-items: stretch; }
.go, .yes, .no { padding: 12px 18px; border: 0; border-radius: 14px; font: inherit; font-weight: 700; cursor: pointer; }
.go, .yes { color: #fff; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
.no { color: #5b55a0; background: #efecfb; }
.go:disabled { opacity: .5; cursor: default; }
.bar { height: 6px; background: #eeeaf9; border-radius: 99px; overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, #8f7cf0, #d64da9); transition: width .25s; }
.cnt { margin: 0; color: #6f6a9c; font-size: 13px; }
.card { display: grid; gap: 8px; place-items: center; min-height: 190px; padding: 22px; border: 1.5px solid #e6e2f7; border-radius: 20px; background: #fbfaff; font: inherit; cursor: pointer; text-align: center; }
.card .ko { font-family: 'Noto Sans KR', sans-serif; font-size: 40px; font-weight: 700; }
.card .r { color: #6f6a9c; }
.card .t { font-size: 20px; font-weight: 700; }
.card .s { font-family: 'Noto Sans KR', sans-serif; color: #5b55a0; font-size: 14px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.q { padding: 22px; text-align: center; font-family: 'Noto Sans KR', sans-serif; font-size: 30px; font-weight: 700; background: #fbfaff; border-radius: 18px; }
.opts { display: grid; gap: 8px; }
.opts button { padding: 12px 14px; border: 1.5px solid #e6e2f7; border-radius: 14px; background: #fff; font: inherit; font-size: 16px; cursor: pointer; text-align: left; }
.opts button:not(:disabled):hover { border-color: #8f7cf0; }
.opts .good { border-color: #3d8b5f; background: #eaf7f0; }
.opts .bad { border-color: #d6455d; background: #fdecef; }
.after { display: grid; gap: 10px; }
.after span { color: #5b55a0; font-size: 14px; }
.big { margin: 0; font-size: 34px; font-weight: 800; text-align: center; }
.big small { font-size: 16px; color: #6f6a9c; font-weight: 600; }
.miss { display: grid; gap: 4px; max-height: 200px; overflow: auto; font-size: 14px; }
.miss span { color: #5b55a0; }
</style>
