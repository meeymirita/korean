<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useModalFocus } from '@/composables/useModalFocus'
import { NEW_NOTE, pickSession, type SessionCard } from '@/data/review'
import { TRANSLATIONS } from '@/data/korean/translations'
import { picUrl } from '@/data/korean/word-pics'
import type { Word } from '@/data/korean/words'
import { KNOWN_STREAK, newRound, useProgressStore } from '@/stores/progress'

/**
 * Карточки «Помню / Трудно / Не помню» для слов марафона. Та же механика, что в «Повторении» (`ReviewView.vue`): сначала слова, которые пора
 * повторить или с ошибками, потом новые и остальные; не вспомнившаяся карточка возвращается через три; первый ответ по слову пишется
 * в настоящий прогресс и сдвигает расписание повторов платформы.
 */
const props = defineProps<{ words: Word[]; title: string; rev?: boolean }>()
const emit = defineEmits<{ close: []; result: [word: string, ok: boolean] }>()
const dlg = ref<HTMLElement>()
useModalFocus(dlg)

const progress = useProgressStore()
const queue = ref<SessionCard[]>([])
const total = ref(0)
const open = ref(false)
const reverse = ref(!!props.rev)
const firstTry = ref(0)
const missed = ref<Word[]>([])
let answered = new Set<string>()
let round = ''
const BACK_AFTER = 3

const card = computed(() => queue.value[0])
const finished = computed(() => total.value > 0 && !queue.value.length)
const idOf = (c: SessionCard) => `${c.word.n}:${c.word.k}`
const left = computed(() => new Set(queue.value.map(idOf)).size)
const done = computed(() => total.value - left.value)
const KIND = { due: 'пора повторить', new: 'новое слово', extra: 'закрепление' } as const
const streakOf = (c: SessionCard) => progress.data.words[c.key ?? '']?.streak ?? 0
const exampleRu = (s: string) => TRANSLATIONS[s] ?? ''
const pic = computed(() => (card.value ? picUrl(card.value.word.k) : ''))

function start(list: Word[] = props.words) {
  // «знаю на самом деле» (hold) в марафоне не прячет слова: копия прогресса без этой пометки, сам прогресс не меняется
  const words = Object.fromEntries(Object.entries(progress.data.words).map(([k, w]) => [k, w.hold ? { ...w, hold: 0 } : w]))
  const q = pickSession(list, { ...progress.data, words }, { size: list.length, newLeft: list.length })
  queue.value = q
  total.value = q.length
  firstTry.value = 0
  missed.value = []
  answered = new Set()
  round = newRound()
  open.value = false
}

/** Ответ после переворота. В прогресс идёт только первый ответ по карточке за раунд: вернувшаяся карточка очков не меняет. */
function answer(ok: boolean, hard = false) {
  const c = card.value
  if (!c || !open.value) return
  const id = idOf(c)
  if (!answered.has(id)) {
    answered.add(id)
    if (ok) firstTry.value++
    else missed.value.push(c.word)
    emit('result', c.word.k, ok)
    progress.record({
      word: c.key,
      ok,
      hard: ok && hard,
      source: 'review',
      mode: reverse.value ? 'cards-rev' : 'cards',
      detail: { q: reverse.value ? c.word.t : c.word.k, a: reverse.value ? c.word.k : c.word.t, y: ok ? (hard ? 'трудно' : undefined) : 'не помню', n: c.kind === 'new' ? NEW_NOTE : undefined, r: round },
    })
  }
  const rest = queue.value.slice(1)
  if (!ok) rest.splice(Math.min(BACK_AFTER, rest.length), 0, c)
  queue.value = rest
  open.value = false
}

function onKey(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ((e.key === ' ' || e.key === 'Enter') && tag === 'BUTTON') || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Escape') return emit('close')
  if (finished.value) return
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault()
    open.value = !open.value
  }
  if (e.key === '1') answer(true)
  if (e.key === '2') answer(false)
  if (e.key === '3') answer(true, true)
}
onMounted(() => {
  start()
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="mc-back" @click.self="emit('close')">
      <div ref="dlg" class="mc" role="dialog" aria-modal="true" :aria-label="title">
        <header>
          <b>{{ title }}</b>
          <label class="rev"><input v-model="reverse" type="checkbox" /> русский → корейский</label>
          <button class="x" type="button" aria-label="Закрыть" @click="emit('close')">×</button>
        </header>

        <div v-if="!total" class="empty">В этом наборе нет слов для повторения: все слова убраны из повторения.</div>

        <div v-else-if="!finished && card" class="body">
          <div class="bar"><i :style="{ width: (done / total) * 100 + '%' }" /></div>
          <p class="cnt">
            Осталось {{ left }} из {{ total }} · <em :class="card.kind">{{ KIND[card.kind] }}</em>
            <span v-if="streakOf(card)">· верных подряд: {{ streakOf(card) }} из {{ KNOWN_STREAK }}</span>
          </p>
          <button type="button" class="face" :class="{ on: open }" @click="open = !open">
            <img v-if="pic" :src="pic" alt="" class="pic" />
            <span class="front" :class="{ ko: !reverse }">{{ reverse ? card.word.t : card.word.k }}</span>
            <template v-if="open">
              <span v-if="reverse" class="front ko small">{{ card.word.k }}</span>
              <span v-if="card.word.r" class="r">{{ card.word.r }}</span>
              <span v-if="!reverse" class="t">{{ card.word.t }}</span>
              <span v-if="card.word.s" class="s">{{ card.word.s }}</span>
              <span v-if="card.word.s && exampleRu(card.word.s)" class="sr">{{ exampleRu(card.word.s) }}</span>
            </template>
            <small v-else>вспомни перевод, потом нажми, чтобы проверить (Пробел)</small>
          </button>
          <div v-if="open" class="three">
            <button type="button" class="no" @click="answer(false)">Не помню <kbd>2</kbd></button>
            <button type="button" class="hard" @click="answer(true, true)">Трудно <kbd>3</kbd></button>
            <button type="button" class="yes" @click="answer(true)">Помню <kbd>1</kbd></button>
          </div>
          <p v-else class="hint">Честно вспоминай до переворота: именно усилие вспомнить запоминает слово.</p>
        </div>

        <div v-else class="body end">
          <p class="big">{{ firstTry }} из {{ total }} <small>с первого раза</small></p>
          <p class="hint">Результаты уже записаны в твой прогресс, следующий повтор поставлен по расписанию платформы.</p>
          <div v-if="missed.length" class="miss">
            <b>Не вспомнились:</b>
            <span v-for="w in missed" :key="w.n">{{ w.k }} — {{ w.t }}</span>
          </div>
          <div class="three">
            <button v-if="missed.length" type="button" class="hard" @click="start(missed)">Ещё раз только эти ({{ missed.length }})</button>
            <button type="button" class="yes" @click="emit('close')">Готово</button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mc-back { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 12px; background: rgba(60, 55, 110, .35); backdrop-filter: blur(3px); }
.mc { display: flex; flex-direction: column; width: min(1000px, calc(100vw - 24px)); height: calc(100dvh - 24px); overflow: auto; background: #fff; border-radius: 22px; box-shadow: 0 24px 60px rgba(80, 70, 150, .3); color: #2f2c52; font-weight: 600; }
header { display: flex; align-items: center; gap: 10px; padding: 20px 28px 8px; }
header b { font-size: 20px; }
.rev { margin-left: auto; display: flex; align-items: center; gap: 5px; font-size: 12.5px; color: #6f6a9c; }
.x { width: 34px; height: 34px; border: 0; border-radius: 99px; background: #f1effa; font-size: 22px; line-height: 1; cursor: pointer; }
.body { flex: 1; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; gap: 14px; padding: 10px 28px 26px; }
.empty { padding: 30px 18px; color: #6f6a9c; }
.bar { height: 6px; background: #eeeaf9; border-radius: 99px; overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, #8f7cf0, #d64da9); transition: width .25s; }
.cnt { margin: 0; color: #6f6a9c; font-size: 15px; }
.cnt em { font-style: normal; color: #d64da9; }
.cnt em.new { color: #3d8b5f; }
.face { display: grid; gap: 12px; place-items: center; align-content: center; min-height: 300px; padding: 28px; border: 1.5px solid #e6e2f7; border-radius: 22px; background: #fbfaff; font: inherit; cursor: pointer; text-align: center; }
.face.on { background: #fff; }
.pic { width: 150px; height: 150px; object-fit: contain; border-radius: 14px; }
.front { font-size: clamp(40px, 7vw, 68px); font-weight: 700; }
.front.ko, .ko { font-family: 'Noto Sans KR', sans-serif; }
.front.small { font-size: 30px; color: #5b55a0; }
.r { color: #6f6a9c; font-size: 20px; }
.t { font-size: clamp(26px, 4vw, 38px); font-weight: 700; }
.s { font-family: 'Noto Sans KR', sans-serif; color: #5b55a0; font-size: 22px; }
.sr { color: #6f6a9c; font-size: 17px; font-weight: 500; }
.face small { color: #6f6a9c; }
.three { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; }
.three button { padding: 18px 10px; font-size: 17px; border: 0; border-radius: 14px; font: inherit; font-weight: 700; cursor: pointer; }
.three kbd { margin-left: 4px; padding: 0 5px; font-size: 11px; background: rgba(255, 255, 255, .6); border-radius: 5px; }
.yes { color: #fff; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
.hard { color: #7a5200; background: #fbeccb; }
.no { color: #a32a46; background: #fde6ea; }
.hint { margin: 0; color: #6f6a9c; font-size: 13px; font-weight: 500; line-height: 1.45; }
.big { margin: 0; text-align: center; font-size: 34px; font-weight: 800; }
.big small { font-size: 15px; color: #6f6a9c; font-weight: 600; }
.miss { display: grid; gap: 4px; max-height: 220px; overflow: auto; font-size: 14px; }
.miss span { color: #5b55a0; }
</style>
