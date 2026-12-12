<script setup lang="ts">
import Icon from '@/components/Icon.vue'
import MarkStar from '@/components/korean/MarkStar.vue'
import AskAi from '@/components/korean/AskAi.vue'
import SentenceBreakdown from '@/components/korean/SentenceBreakdown.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { lessonByCard } from '@/data/korean/lessons'
import { trainableRule } from '@/data/korean/rule-tasks'
import { famOfCard, gameOfCard } from '@/game/families'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { firstBlock } from '@/data/korean/grammar'
import { F, blk, splitDeep } from '@/data/korean/render'
import { useShareCard } from '@/composables/useShareCard'
import { useProgressStore } from '@/stores/progress'
import { seenLabel } from '@/lib/seen'
import { CHANNEL, videoOf } from '@/data/korean/course'
import { titleOfVideo } from '@/data/korean/videoTitles'

const { current, mine, close, prev, next } = useGrammarModal()
const router = useRouter()
/** «Потренировать это правило»: серия заданий из примеров карточки; игры открыты тем, кто вошёл (владелец и гости). */
const canTrain = computed(() => progress.unlocked && !!current.value && trainableRule(current.value))
/** «Текст по правилу»: есть у карточек про частицы 은/는, 이/가, 을/를, 에, 에서, 하고. */
const textFam = computed(() => (progress.unlocked && current.value ? famOfCard(current.value.id) : undefined))
/** «Игра по правилу»: свой режим игры у карточки (-(으)ㄹ 거예요, 만). */
const ruleGame = computed(() => (progress.unlocked && current.value ? gameOfCard(current.value.id) : undefined))
/** «Пройти урок»: правило, примеры и задания по теме (есть у ближайших тем книги, `lessons.ts`); только владельцу. */
const lesson = computed(() => (progress.unlocked && current.value ? lessonByCard(current.value.id) : undefined))
function goLesson() {
  const l = lesson.value
  if (!l) return
  close()
  void router.push({ path: '/korean/lesson', query: { c: l.card } })
}
function playGame() {
  const game = ruleGame.value
  if (!game) return
  close()
  void router.push({ path: '/game/home', query: { game } })
}
function trainText() {
  const fam = textFam.value
  if (!fam) return
  close()
  void router.push({ path: '/game/home', query: { game: 'ptext', fam } })
}
function train() {
  const id = current.value?.id
  if (!id) return
  close()
  void router.push({ path: '/game/home', query: { game: 'rule', g: id } })
}
const { share, busy } = useShareCard()
const progress = useProgressStore()
/** «Читал: вчера»: время прошлого открытия этой карточки (берётся до того, как отметим нынешнее). */
const lastRead = ref<number | undefined>(undefined)
watch(
  () => current.value?.id,
  id => {
    if (!id || !progress.unlocked) return void (lastRead.value = undefined)
    lastRead.value = progress.seenAt('g', id)
    progress.markSeen('g', id)
  },
  { immediate: true },
)
/** «Пройдено» одно для всего сайта: `st: 'ok'` в данных (`grammar.ts`), личной отметки поверх нет. */
const isOk = computed(() => current.value?.st === 'ok')
/** Видео урока; если файла на сервере нет (или локально), показываем заглушку. */
const broken = ref('')
const video = computed(() => {
  if (mine.value) return undefined
  const v = current.value?.video ?? videoOf(current.value?.l)
  return v && v !== broken.value ? v : undefined
})

/** Метки цвета ({o|…}) и теги — в простой текст для карточки. */
const plain = (s: string) => s.replace(/\{[a-z]\|([^}]*)\}/g, '$1').replace(/<[^>]+>/g, '')
/** Карточка словами для «Спросить ИИ»: название, перевод, раздел и текст блоков без разметки (до 1400 знаков). */
const ASK_QUICK = ['Объясни проще', 'Дай ещё примеры', 'Чем отличается от похожего правила?', 'Как не ошибаться?']
function askContext(): string {
  const g = current.value
  if (!g) return ''
  const body = g.b
    .map(blk)
    .join('\n')
    .replace(/<\/(p|li|tr|div|h\d)>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{[a-z]\|([^}]*)\}/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
  return `Правило из карточки: ${plain(g.ko)} (${plain(g.ru)})\nРаздел: ${g.s}\n${body}`.slice(0, 1400)
}
function shareRule() {
  const g = current.value
  if (!g) return
  const formula = firstBlock(g.b, 'formula')
  const ex = firstBlock(g.b, 'ex')
  const lines = [formula ? plain(formula) : '', ...(ex ?? []).slice(0, 2).map(([k, r]) => `${plain(k)}  ${r}`)].filter(Boolean)
  void share({ kicker: g.l ? `правило · ${g.l}` : 'правило', title: plain(g.ko), sub: plain(g.ru), lines, icon: 'grammar' }, `правило-${g.id}`)
}

/* ---------- движок между описанием и видео ---------- */
const SPLIT_KEY = 'gram_split'
const SPLIT_DEFAULT = 0.46
/** доля ширины, которую занимает видео справа */
const split = ref(SPLIT_DEFAULT)
try {
  const v = Number(localStorage.getItem(SPLIT_KEY))
  if (v >= 0.2 && v <= 0.75) split.value = v
} catch {
  /* без хранилища остаётся значение по умолчанию */
}
/** Левая половина: карточка до блока «Глубже»; сам блок лежит справа (там, где раньше было фото грамматики) и открыт сразу */
const parts = computed(() => (current.value ? splitDeep(current.value.b, true) : { head: '', deep: '' }))
const gm = ref<HTMLElement>()
const dragging = ref(false)
function splitDown(e: PointerEvent) {
  if (e.button !== 0) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  dragging.value = true
}
/** ширину меняем не чаще раза за кадр: иначе на каждое движение мыши перерисовывается вся карточка и курсор залипает */
let frame = 0
let lastX = 0
function splitMove(e: PointerEvent) {
  if (!dragging.value || !gm.value) return
  // кнопку уже отпустили, а событие отпускания не пришло (вышли за окно, сменили вкладку): не тянем дальше, иначе ширина «плывёт» за курсором
  if (e.buttons === 0) return splitUp()
  lastX = e.clientX
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    if (!gm.value) return
    const r = gm.value.getBoundingClientRect()
    split.value = Math.min(0.75, Math.max(0.2, (r.right - lastX) / r.width))
  })
}
function splitUp() {
  if (!dragging.value) return
  cancelAnimationFrame(frame)
  frame = 0
  dragging.value = false
  try {
    localStorage.setItem(SPLIT_KEY, String(split.value))
  } catch {
    /* не страшно */
  }
}
function splitReset() {
  split.value = SPLIT_DEFAULT
  splitUp()
}

/* ---------- «Глубже»: нажал на пример и увидел разбор по словам ---------- */
/** Пример, который выбрали: корейский текст без «가:» / «나:» и пояснений, и его перевод. */
const picked = ref<{ ko: string; ru: string } | null>(null)
function pickExample(e: MouseEvent) {
  const row = (e.target as HTMLElement | null)?.closest<HTMLElement>('details.deep .exl > div')
  if (!row) return
  const ko = row.querySelector(':scope > b')?.textContent ?? ''
  const text = ko.split(' — ')[0]!.replace(/^[가나]:\s*/, '').replace(/\s*\[[^\]]*\]\s*$/, '').trim()
  if (!text) return
  const ru = (row.querySelector(':scope > span')?.textContent ?? '').replace(/^[АБ]:\s*/, '').trim()
  picked.value = { ko: text, ru }
}
watch(current, () => (picked.value = null))

function onKey(e: KeyboardEvent) {
  if (!current.value) return
  if (e.key === 'Escape') {
    if (picked.value) picked.value = null
    else close()
    return
  }
  if (e.key === 'ArrowLeft') prev()
  if (e.key === 'ArrowRight') next()
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
})
watch(current, g => (document.body.style.overflow = g ? 'hidden' : ''))
</script>

<template>
  <div v-if="current" class="study sky study-modal" @click.self="close">
    <div class="gp wide" role="dialog" aria-modal="true">
      <div class="gh">
        <div class="tt">
          <h2 v-html="F(current.ko)"></h2>
          <div class="rn">{{ current.ru }}</div>
          <div class="pl">
            <span class="pill">{{ current.s }}</span>
            <span v-if="current.l" class="pill l">{{ current.l }}</span>
            <span v-if="lastRead" class="pill read" title="Когда ты открывал эту карточку в прошлый раз">читал {{ seenLabel(lastRead) }}</span>
            <span class="pill" :class="isOk ? 's' : 'n'">
              {{ isOk ? 'пройдено' : 'ещё рано' }}
            </span>
            <button v-if="lesson" type="button" class="pass train" title="Правило, примеры и задания по этой теме" @click="goLesson">Пройти урок</button>
            <button v-if="canTrain" type="button" class="pass train" title="Игра из примеров этой карточки" @click="train">Потренировать это правило</button>
            <button v-if="ruleGame" type="button" class="pass train" title="Режим игры именно про это правило" @click="playGame">Игра по правилу</button>
            <button v-if="textFam" type="button" class="pass train" title="Предложения и рассказы с этой частицей: поставь её в пропуски" @click="trainText">Текст по правилу</button>
            <AskAi :key="current.id" class="gh-ask" :context="askContext" :quick="ASK_QUICK" placeholder="Спроси про это правило…" panel-to="#gm-ask-panel" />
          </div>
        </div>
        <MarkStar kind="g" :id="current.id" />
        <button title="Поделиться карточкой" aria-label="Поделиться карточкой" :disabled="busy" @click="shareRule"><Icon name="picture" /></button>
        <button title="Предыдущая" aria-label="Предыдущая" @click="prev">←</button>
        <button title="Следующая" aria-label="Следующая" @click="next">→</button>
        <button title="Закрыть" aria-label="Закрыть" @click="close">✕</button>
      </div>
      <div ref="gm" class="gm" :class="{ dragging }" :style="{ '--vw': split * 100 + '%' }">
        <div :key="current.id" class="gb rich" @click="pickExample" v-html="parts.head"></div>
        <div class="gsplit" role="separator" aria-orientation="vertical" title="Потяни, чтобы изменить ширину. Двойной щелчок возвращает как было" @pointerdown="splitDown" @pointermove="splitMove" @pointerup="splitUp" @pointercancel="splitUp" @lostpointercapture="splitUp" @dblclick="splitReset"><i></i></div>
        <aside class="gv">
          <video v-if="video" :key="video" class="gvp" :src="video" controls preload="metadata" @error="broken = video!"></video>
          <div v-else-if="broken" class="gvp stub">
            <span class="play" aria-hidden="true">▶</span>
            <b>{{ current.l ? `Видео · ${current.l}` : 'Видео' }}</b>
            <small>Не проигралось в этом браузере: смотри в Яндекс Браузере или Chrome</small>
          </div>
          <p v-if="video && titleOfVideo(video)" class="vt">{{ titleOfVideo(video) }}</p>
          <p v-if="video" class="src">Видео в формате AV1: в Яндекс Браузере, Chrome и Firefox играет, в Safari и на части iPad может не открываться.</p>
          <p v-if="current.l && !mine" class="src">Автор видеоурока: <a :href="CHANNEL" target="_blank" rel="noopener">Учитель Ян · 양쌤의 한국어 교실</a></p>
          <!-- ответ «Спросить ИИ» сразу под видео, выше длинного блока «Глубже»: иначе он открывался бы за нижним краем окна -->
          <div id="gm-ask-panel"></div>
          <div v-if="parts.deep" :key="current.id" class="gdeep rich" @click="pickExample" v-html="parts.deep"></div>
        </aside>
      </div>
      <div v-if="picked" class="gbd" role="region" aria-label="Разбор примера">
        <button type="button" class="gbd-x" title="Закрыть разбор" aria-label="Закрыть разбор" @click="picked = null">✕</button>
        <SentenceBreakdown :key="picked.ko" :sentence="picked.ko" :translation="picked.ru" />
      </div>
    </div>
  </div>
</template>

<style>
.study-modal .gp.wide { position: relative; }
.study-modal .gbd { position: absolute; left: 12px; right: 12px; bottom: 12px; z-index: 6; max-height: 58%; overflow: auto; padding: 16px 20px 18px;
  background: var(--bg, #fff); border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 -10px 40px rgba(110, 90, 190, .25); }
.study-modal .gbd-x { position: absolute; top: 10px; right: 12px; width: 32px; height: 32px; border: 0; border-radius: 99px; font: inherit; cursor: pointer;
  color: var(--ink); background: transparent; }
.study-modal .gbd-x:hover { background: var(--gold-soft); }

.study-modal .gh .ask-host { margin: 0; display: inline-flex; }
/* общее правило шапки делает кнопки квадратными 34×34: у этой подпись, ширина по тексту */
.study-modal .gh .ask-btn { width: auto; height: 24px; padding: 0 12px; font-size: 12.5px; font-weight: 400; white-space: nowrap; }
/* нажатая кнопка (панель ответа открыта): цвет задан прямо, иначе белый текст оставался на бледном фоне */
.study-modal .gh .ask-btn.on { color: #fff; background: #8f7cf0; border-color: #8f7cf0; }
</style>
