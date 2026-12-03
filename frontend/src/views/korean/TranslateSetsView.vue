<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { useQueryParam } from '@/composables/useQueryParam'
import { askConfirm } from '@/composables/useConfirm'
import { usePersisted } from '@/composables/usePersisted'
import { errText } from '@/lib/http'
import { useNewWordsStore } from '@/stores/newWords'
import { useToastStore } from '@/stores/toast'
import { useTranslationSetsStore, type TrSentence, type TrSet } from '@/stores/translationSets'

const store = useTranslationSetsStore()
const toast = useToastStore()

const TABS = ['pick', 'sets', 'stats', 'help'] as const
const tab = useQueryParam<(typeof TABS)[number]>('tab', 'pick', TABS)
const TAB_NAME = { pick: 'Выбор предложений', sets: 'Мои наборы', stats: 'Статистика', help: 'Как это работает' } as const

/** Уровни по числу корейских слов в предложении. */
const LEVELS = [
  { n: 1, name: 'Уровень 1', sub: '4–8 слов' },
  { n: 2, name: 'Уровень 2', sub: '9–14 слов' },
  { n: 3, name: 'Уровень 3', sub: '15–20 слов' },
  { n: 4, name: 'Уровень 4', sub: 'больше 20' },
]

const gid = usePersisted('trs_g', '')
const level = usePersisted('trs_l', 1)
/** Корзина переживает обновление: id → то, что нужно показать (русский текст, грамматика, уровень). */
const basket = usePersisted<Record<string, { ru: string; g: string; l: number }>>('trs_basket', {})
const basketOpen = ref(false)
const list = ref<TrSentence[]>([])
const loading = ref(false)
const busy = ref(false)
const showTaken = ref(true)

const gram = computed(() => store.grammars.find(g => g.id === gid.value))
/** Подмешанные темы без самых базовых (они есть почти в каждом предложении). */
const BASE = ['iyo', 'eun', 'iga', 'ayo', 'eul']
const extras = (s: TrSentence) => s.extra.filter(x => !BASE.includes(x))
const gName = (id: string) => store.grammars.find(g => g.id === id)?.ko ?? id
const chosen = computed(() => Object.entries(basket.value).map(([id, v]) => ({ id, ...v })))
/** Не взятые идут первыми, взятые ниже (с пометкой, но выбрать их можно снова). */
const shown = computed(() => (showTaken.value ? [...list.value] : list.value.filter(s => !s.taken)).sort((a, b) => Number(!!a.taken) - Number(!!b.taken)))

/** Страницы списка: двадцать предложений на страницу, чтобы не листать до самого низа. */
const PAGE = 20
const page = ref(1)
const pages = computed(() => Math.max(1, Math.ceil(shown.value.length / PAGE)))
const pageItems = computed(() => shown.value.slice((page.value - 1) * PAGE, page.value * PAGE))
/** Номера кнопок: первая, последняя и по одной рядом с текущей, между ними «…». */
const pageNums = computed<(number | '…')[]>(() => {
  const n = pages.value
  const keep = [...new Set([1, page.value - 1, page.value, page.value + 1, n].filter(x => x >= 1 && x <= n))].sort((a, b) => a - b)
  return keep.flatMap((x, i) => (i && x - keep[i - 1]! > 1 ? ['…' as const, x] : [x]))
})
watch(pages, n => {
  if (page.value > n) page.value = n
})
watch([gid, level, showTaken], () => (page.value = 1))

const RANDOM_N = 15
/** Случайный набор: 15 свободных предложений выбранной грамматики и уровня (меньше, если их меньше) вместо прежней корзины. */
function randomSet() {
  const free = list.value.filter(s => !s.taken)
  for (let i = free.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[free[i], free[j]] = [free[j]!, free[i]!]
  }
  const pick = free.slice(0, RANDOM_N)
  if (!pick.length) return toast.error('Свободных предложений здесь нет')
  basket.value = Object.fromEntries(pick.map(s => [s.id, { ru: s.ru, g: gid.value, l: level.value }]))
  basketOpen.value = true
  toast.ok(`Случайный набор: ${pick.length} предложений, корзина заменена`)
}

async function loadList() {
  if (!gid.value) return (list.value = [])
  loading.value = true
  try {
    list.value = await store.sentences(gid.value, level.value)
  } catch (e) {
    toast.error(errText(e))
  } finally {
    loading.value = false
  }
}
function pickGrammar(id: string) {
  gid.value = id
  // на первом уровне может быть пусто (у грамматики только длинные предложения): берём первый непустой
  const g = store.grammars.find(x => x.id === id)
  if (g && !g.levels[level.value]?.n) level.value = [1, 2, 3, 4].find(l => g.levels[l]?.n) ?? 1
  void loadList()
}
function pickLevel(l: number) {
  level.value = l
  void loadList()
}
function toggle(s: TrSentence) {
  if (basket.value[s.id]) {
    const { [s.id]: _x, ...rest } = basket.value
    basket.value = rest
  } else basket.value = { ...basket.value, [s.id]: { ru: s.ru, g: gid.value, l: level.value } }
}
const clearBasket = () => (basket.value = {})
function selectAll() {
  const add: typeof basket.value = {}
  for (const s of shown.value) if (!s.taken) add[s.id] = { ru: s.ru, g: gid.value, l: level.value }
  basket.value = { ...basket.value, ...add }
}

async function take() {
  if (!chosen.value.length || busy.value) return
  busy.value = true
  try {
    const set = await store.create(chosen.value.map(c => c.id), Object.fromEntries(chosen.value.map(c => [c.id, c.g])))
    basket.value = {}
    basketOpen.value = false
    toast.ok(`Набор ${set.id} взят в работу: ${set.items.length} предложений`)
    await Promise.all([store.loadSets(), store.loadGrammars(), loadList()])
    open.value = set
    tab.value = 'sets'
  } catch (e) {
    toast.error(errText(e))
  } finally {
    busy.value = false
  }
}

/* ---------- наборы ---------- */
const open = ref<TrSet | null>(null)
const date = (t: number) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
async function openSet(id: string) {
  if (ask.value && ask.value.setId !== id) closeAsk()
  try {
    open.value = await store.get(id)
  } catch (e) {
    toast.error(errText(e))
  }
}
const numbered = (s: TrSet) => s.items.map(i => `${i.no}. ${i.ru}`).join('\n')
async function copy(s: TrSet) {
  try {
    await navigator.clipboard.writeText(`Набор ${s.id}\n${numbered(s)}`)
    toast.ok('Список скопирован')
  } catch {
    toast.error('Не получилось скопировать')
  }
}
const esc = (t: string) => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
function print(s: TrSet) {
  const w = window.open('', '_blank')
  if (!w) return toast.error('Браузер заблокировал окно печати')
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Набор ${s.id}</title><style>body{font:18px/1.7 sans-serif;max-width:720px;margin:30px auto}li{margin:10px 0 28px}</style><h2>Набор ${s.id} · ${date(s.created)}</h2><ol>${s.items.map(i => `<li>${esc(i.ru)}</li>`).join('')}</ol>`)
  w.document.close()
  w.print()
}
async function removeSet(s: { id: string }) {
  if (!(await askConfirm({ title: `Удалить набор ${s.id}?`, text: 'Вместе с ошибками из проверки. Предложения снова станут «не взятыми».', ok: 'Удалить', danger: true }))) return
  try {
    await store.remove(s.id)
    if (open.value?.id === s.id) open.value = null
    await Promise.all([store.loadGrammars(), loadList()])
    toast.ok('Набор удалён')
  } catch (e) {
    toast.error(errText(e))
  }
}
const mistakeOf = (s: TrSet, id: string) => s.mistakes.find(m => m.sentenceId === id)
const STATUS = { work: 'в работе', done: 'ждёт проверки', checked: 'проверено' } as const

/** «Выполнено»: набор написан в тетради и ждёт проверки; можно вернуть в работу, пока Claude не проверил. */
async function mark(s: TrSet, status: 'work' | 'done') {
  try {
    open.value = await store.setStatus(s.id, status)
    toast.ok(status === 'done' ? 'Набор выполнен: ждёт проверки' : 'Набор снова в работе')
  } catch (e) {
    toast.error(errText(e))
  }
}
/** В списке сначала ждущие проверки, потом в работе, потом проверенные */
const orderedSets = computed(() => [...store.sets].sort((a, b) => ({ done: 0, work: 1, checked: 2 })[a.status] - ({ done: 0, work: 1, checked: 2 })[b.status]))
const words = useNewWordsStore()
/** «Для Claude»: токен записи на 60 минут и готовая просьба проверить именно этот набор по фото тетради. Показывается на странице (токен и просьбу можно скопировать по отдельности), в буфер просьба кладётся сразу. */
const ask = ref<{ setId: string; token: string; expires: number; text: string } | null>(null)
const left = ref(0)
let tick: ReturnType<typeof setInterval> | undefined
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`
function closeAsk() {
  clearInterval(tick)
  ask.value = null
}
const claudeRequest = (id: string, token: string, base: string) =>
  [
    `Вот токен для платформы 우리말: ${token} (запись, действует 60 минут).`,
    `Проверь набор перевода ${id} по фото тетради, которое приложено.`,
    `1. Прочитай ${base}/api/public/rules (сценарий translation-set) и ключ набора: GET ${base}/api/translation-sets/${id}/key с заголовком Authorization: Bearer <токен>. В ключе русские предложения, корейские ответы и id предложений.`,
    '2. Сверь фото построчно по номерам. Если почерк непонятен, сначала спроси.',
    '3. В чате дай короткую сводку и таблицу ошибок: № | как написано | как верно | почему.',
    `4. Отправь результат именно в этот набор одним запросом: POST ${base}/api/translation-sets/${id}/review с телом {"score": сколько верно, "mistakes": [{"sentenceId": "id из ключа", "mine": "как написано в тетради", "why": "почему"}]}. right и topic можно не писать: сайт подставит их из ключа.`,
    '5. Больше ничего не отправляй, токен нигде не сохраняй. В конце одной строкой: номер набора и сколько верно из скольких.',
  ].join('\n')
async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.ok(what)
  } catch {
    toast.error('Не получилось скопировать: выдели текст в поле и скопируй вручную')
  }
}
async function forClaude(s: TrSet) {
  try {
    const t = await words.createToken(true)
    ask.value = { setId: s.id, token: t.token, expires: t.expires, text: claudeRequest(s.id, t.token, location.origin) }
    left.value = t.expires - Date.now()
    clearInterval(tick)
    tick = setInterval(() => {
      left.value = (ask.value?.expires ?? 0) - Date.now()
      if (left.value <= 0) closeAsk()
    }, 1000)
    await copyText(ask.value.text, 'Просьба для Claude скопирована')
  } catch (e) {
    toast.error(errText(e))
  }
}
async function revokeAsk() {
  try {
    await words.revokeToken()
    closeAsk()
    toast.ok('Токен отозван')
  } catch (e) {
    toast.error(errText(e))
  }
}
onBeforeUnmount(() => clearInterval(tick))

/* ---------- статистика и подсказка ---------- */
const statOf = (g: string, l: number) => store.stats.find(s => s.grammar === g && s.level === l)
/** Мало ошибок: не меньше 5 сделанных и не больше 20% с ошибкой. */
const easy = (g: string, l: number) => {
  const s = statOf(g, l)
  return !!s && s.done >= 5 && s.bad / s.done <= 0.2
}
const nextHint = computed(() => (gid.value && level.value < 4 && easy(gid.value, level.value) && gram.value?.levels[level.value + 1]?.n ? level.value + 1 : 0))
const statRows = computed(() =>
  store.grammars
    .map(g => ({ g, cells: [1, 2, 3, 4].map(l => ({ l, ...(statOf(g.id, l) ?? { done: 0, bad: 0 }), hint: easy(g.id, l) && l < 4 })) }))
    .filter(r => r.cells.some(c => c.done)),
)

onMounted(async () => {
  try {
    await Promise.all([store.loadGrammars(), store.loadSets(), store.loadStats()])
    if (!gid.value) gid.value = store.grammars.find(g => Object.values(g.levels).some(l => l.n))?.id ?? ''
    await loadList()
  } catch (e) {
    toast.error(errText(e))
  }
})
</script>

<template>
  <div class="wrap trs">
    <SectionHead id="translate-sets" />
    <div class="trs-tabs" role="tablist">
      <button v-for="t in TABS" :key="t" type="button" role="tab" :aria-selected="tab === t" class="trs-tab" :class="{ on: tab === t }" @click="tab = t; if (t === 'stats') void store.loadStats()">
        {{ TAB_NAME[t] }}<small v-if="t === 'sets' && store.sets.length">{{ store.sets.length }}</small>
      </button>
      <button v-if="tab === 'pick'" type="button" class="chip trs-rand" :disabled="!gram || loading" title="Выбрать случайно 15 свободных предложений этой грамматики и уровня" @click="randomSet">Случайный набор из {{ RANDOM_N }}</button>
    </div>

    <!-- ВЫБОР -->
    <div v-show="tab === 'pick'" class="trs-pick">
      <aside class="trs-gl">
        <h3>Пройденные грамматики</h3>
        <button v-for="g in store.grammars" :key="g.id" type="button" class="trs-g" :class="{ on: gid === g.id }" :disabled="!Object.values(g.levels).some(l => l.n)" @click="pickGrammar(g.id)">
          <span class="ko">{{ g.ko }}</span>
          <small>{{ g.ru }}</small>
          <i class="trs-n">{{ Object.values(g.levels).reduce((a, l) => a + l.n, 0) || '—' }}</i>
        </button>
      </aside>

      <section class="trs-main">
        <template v-if="gram">
          <h2 class="trs-h"><span class="ko">{{ gram.ko }}</span> <small>{{ gram.ru }}</small></h2>
          <div class="trs-levels">
            <button v-for="l in LEVELS" :key="l.n" type="button" class="trs-lv" :class="{ on: level === l.n }" :disabled="!gram.levels[l.n]?.n" @click="pickLevel(l.n)">
              <b>{{ l.name }}</b><small>{{ l.sub }} · {{ gram.levels[l.n]?.n ?? 0 }}<template v-if="gram.levels[l.n]?.taken"> · взято {{ gram.levels[l.n]?.taken }}</template></small>
            </button>
          </div>
          <p v-if="nextHint" class="trs-hint">На этом уровне у тебя мало ошибок: попробуй <button type="button" class="trs-link" @click="pickLevel(nextHint)">уровень {{ nextHint }}</button>.</p>
          <div class="trs-bar">
            <button type="button" class="chip" @click="selectAll">Отметить все не взятые</button>
            <label><input v-model="showTaken" type="checkbox" /> показывать уже взятые</label>
          </div>
          <p v-if="loading" class="trs-empty">Загружаю…</p>
          <p v-else-if="!shown.length" class="trs-empty">Здесь пока пусто.</p>
          <nav v-if="pages > 1 && !loading" class="trs-pager" aria-label="Страницы">
            <button type="button" class="chip" :disabled="page === 1" @click="page--">‹</button>
            <template v-for="(n, i) in pageNums" :key="i">
              <span v-if="n === '…'">…</span>
              <button v-else type="button" class="chip" :class="{ on: n === page }" @click="page = n">{{ n }}</button>
            </template>
            <button type="button" class="chip" :disabled="page === pages" @click="page++">›</button>
            <small>{{ shown.length }} предл.</small>
          </nav>
          <ul v-if="!loading && shown.length" class="trs-list">
            <li v-for="s in pageItems" :key="s.id" :class="{ taken: s.taken, on: basket[s.id] }">
              <label>
                <input type="checkbox" :checked="!!basket[s.id]" @change="toggle(s)" />
                <span class="trs-ru">{{ s.ru }}</span>
                <small class="trs-meta">{{ s.words }} сл.<template v-if="extras(s).length"> · + {{ extras(s).map(gName).join(', ') }}</template></small>
                <em v-if="s.test" class="trs-tag" title="Тестовое предложение, склеено из настоящих">тест</em>
                <em v-if="s.taken" class="trs-tag taken">в наборе {{ s.taken.set }} · №{{ s.taken.no }}</em>
              </label>
            </li>
          </ul>
          <nav v-if="pages > 1 && !loading" class="trs-pager" aria-label="Страницы">
            <button type="button" class="chip" :disabled="page === 1" @click="page--">‹</button>
            <template v-for="(n, i) in pageNums" :key="i">
              <span v-if="n === '…'">…</span>
              <button v-else type="button" class="chip" :class="{ on: n === page }" @click="page = n">{{ n }}</button>
            </template>
            <button type="button" class="chip" :disabled="page === pages" @click="page++">›</button>
          </nav>
        </template>
        <p v-else class="trs-empty">Выбери грамматику слева.</p>
      </section>
    </div>

    <!-- НАБОРЫ -->
    <div v-show="tab === 'sets'" class="trs-sets">
      <aside class="trs-gl">
        <h3>Наборы</h3>
        <p v-if="!store.sets.length" class="trs-empty">Наборов пока нет.</p>
        <button v-for="s in orderedSets" :key="s.id" type="button" class="trs-g" :class="{ on: open?.id === s.id }" @click="openSet(s.id)">
          <span>Набор {{ s.id }}</span>
          <small>{{ date(s.created) }} · {{ s.count }} предл. · {{ STATUS[s.status] }}<template v-if="s.score !== null"> · {{ s.score }}/{{ s.count }}</template></small>
        </button>
      </aside>
      <section class="trs-main">
        <template v-if="open">
          <h2 class="trs-h">Набор {{ open.id }} <span class="trs-state" :class="open.status">{{ STATUS[open.status] }}</span></h2>
          <div class="trs-bar">
            <button v-if="open.status === 'work'" type="button" class="chip trs-done" @click="mark(open, 'done')">Выполнено</button>
            <button v-if="open.status !== 'checked'" type="button" class="chip trs-ask" @click="forClaude(open)">Для Claude</button>
            <button v-if="open.status === 'done'" type="button" class="chip" @click="mark(open, 'work')">Вернуть в работу</button>
            <button type="button" class="chip" @click="copy(open)">Скопировать</button>
            <button type="button" class="chip" @click="print(open)">Печать</button>
            <button type="button" class="chip trs-del" @click="removeSet(open)">Удалить</button>
          </div>
          <section v-if="ask && ask.setId === open.id" class="trs-ask-box">
            <header>
              <b>Просьба для Claude, набор {{ open.id }}</b>
              <span class="trs-left">токен действует ещё {{ mmss(left) }}</span>
            </header>
            <label class="trs-tok">
              <span>Токен</span>
              <input :value="ask.token" readonly @focus="($event.target as HTMLInputElement).select()" />
              <button type="button" class="chip" @click="copyText(ask.token, 'Токен скопирован')">Скопировать токен</button>
            </label>
            <textarea :value="ask.text" readonly rows="9" @focus="($event.target as HTMLTextAreaElement).select()"></textarea>
            <div class="trs-bar">
              <button type="button" class="chip trs-ask" @click="copyText(ask.text, 'Просьба скопирована')">Скопировать просьбу</button>
              <button type="button" class="chip trs-del" @click="revokeAsk">Отозвать токен</button>
              <button type="button" class="chip" @click="closeAsk">Закрыть</button>
              <button type="button" class="trs-link" @click="tab = 'help'">Как это работает</button>
            </div>
            <p class="trs-sub">Вставь просьбу в десктопное приложение Claude и приложи фото тетради. Токен никому больше не показывай: с ним можно писать на сайт. «Отозвать токен» отключает его сразу.</p>
          </section>
          <p v-if="open.status === 'work'" class="trs-sub">Напечатай набор, переведи в тетради и сфотографируй. Когда напишешь, нажми «Выполнено», потом «Для Claude»: просьба с токеном и номером набора <b>{{ open.id }}</b> скопируется, вставь её в десктопное приложение вместе с фото. Claude проверит и запишет ошибки именно сюда.</p>
          <p v-else-if="open.status === 'done'" class="trs-sub">Набор выполнен и ждёт проверки. Нажми «Для Claude», вставь просьбу в десктопное приложение и приложи фото тетради: результат придёт в набор <b>{{ open.id }}</b>.</p>
          <p v-else class="trs-sub">Верно {{ open.score }} из {{ open.items.length }}, ошибок в разборе: {{ open.mistakes.length }}.</p>
          <ol class="trs-items">
            <li v-for="i in open.items" :key="i.id" :class="{ bad: mistakeOf(open, i.id) }">
              <div class="trs-ru">{{ i.ru }} <small class="trs-meta">{{ gName(i.g) }} · ур. {{ i.l }}</small></div>
              <template v-if="mistakeOf(open, i.id)">
                <div class="trs-m"><span>Моё:</span> {{ mistakeOf(open, i.id)!.mine || '—' }}</div>
                <div class="trs-m ok"><span>Верно:</span> <span class="ko">{{ mistakeOf(open, i.id)!.right }}</span></div>
                <div v-if="mistakeOf(open, i.id)!.why" class="trs-m"><span>Почему:</span> {{ mistakeOf(open, i.id)!.why }}</div>
              </template>
              <div v-else-if="open.status === 'checked'" class="trs-m ok"><span>Верно</span> <span class="ko">{{ i.ko }}</span></div>
            </li>
          </ol>
        </template>
        <p v-else class="trs-empty">Выбери набор слева.</p>
      </section>
    </div>

    <!-- СТАТИСТИКА -->
    <div v-show="tab === 'stats'" class="trs-stats">
      <p v-if="!statRows.length" class="trs-empty">Статистика появится после первой проверки набора.</p>
      <table v-else class="trs-tbl">
        <thead><tr><th>Грамматика</th><th v-for="l in LEVELS" :key="l.n">{{ l.name }}</th></tr></thead>
        <tbody>
          <tr v-for="r in statRows" :key="r.g.id">
            <td class="ko">{{ r.g.ko }}</td>
            <td v-for="c in r.cells" :key="c.l">
              <template v-if="c.done">{{ c.done }} сделано, <b :class="{ z: !c.bad }">{{ c.bad }}</b> с ошибкой<em v-if="c.hint" class="trs-up"> → дальше</em></template>
              <template v-else>—</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- КАК ЭТО РАБОТАЕТ -->
    <div v-show="tab === 'help'" class="trs-help">
      <h2>Как проходит набор</h2>
      <ol>
        <li><b>Выбор.</b> Во вкладке «Выбор предложений» отметь русские предложения (можно из разных грамматик и уровней) и нажми «Взять в работу». Появится набор с номером из 8 знаков, например <code>ff0efa6b</code>.</li>
        <li><b>Печать и тетрадь.</b> Во вкладке «Мои наборы» открой набор, нажми «Печать», напиши перевод по-корейски в тетради и сфотографируй страницу.</li>
        <li><b>«Выполнено».</b> Когда всё написано, нажми «Выполнено»: набор встанет выше в списке со статусом «ждёт проверки». Если отметил по ошибке, нажми «Вернуть в работу».</li>
        <li><b>«Для Claude».</b> Нажми эту кнопку: сайт подготовит просьбу и покажет её на странице. Скопируй просьбу и вставь в десктопное приложение Claude, приложи фото тетради.</li>
        <li><b>Проверка.</b> Claude сверит фото с ответами и отправит результат на сайт. Набор станет «проверено»: появятся оценка, твои ошибки, верный ответ и объяснение.</li>
      </ol>

      <h2>Что делает кнопка «Для Claude»</h2>
      <ul>
        <li>Создаёт <b>токен</b>: временный пропуск, с которым Claude может читать ответы набора и записать проверку. Он живёт 60 минут, потом перестаёт работать сам.</li>
        <li>Собирает <b>просьбу</b>: текст, где есть токен, номер набора и пошаговая инструкция для Claude (где взять ключ с ответами, как сверить фото, куда отправить результат).</li>
        <li>Кладёт просьбу в буфер обмена и показывает её на странице: отдельно поле с токеном и кнопка «Скопировать токен», ниже вся просьба и кнопка «Скопировать просьбу».</li>
      </ul>

      <h2>Что такое токен и как с ним обращаться</h2>
      <ul>
        <li>Токен нужен Claude, чтобы сайт узнал его и разрешил работать с наборами. Без токена Claude ничего не увидит.</li>
        <li>Отдавай токен только Claude (вставь просьбу в его чат). Никому больше не показывай: с ним можно записывать данные на сайт.</li>
        <li>Токен можно сразу отключить кнопкой «Отозвать токен». Если токен просто истёк, нажми «Для Claude» ещё раз: будет новый.</li>
        <li>Токен даёт Claude право читать наборы и записывать проверку и материалы, но не удалять и не править твои данные.</li>
      </ul>

      <h2>Куда приходит результат</h2>
      <ul>
        <li><b>В тот же набор:</b> оценка «верно N из M», твои ошибки (как написано, как верно, почему) и корейский ответ у верных предложений. Результат всегда попадает в набор с номером из просьбы.</li>
        <li><b>Во вкладку «Статистика»:</b> по грамматике и уровню видно, сколько сделано и сколько с ошибкой. Мало ошибок: сайт подсказывает перейти на следующий уровень.</li>
        <li><b>В общую сводку обучения:</b> ошибки набора учитываются Claude, когда он составляет задания.</li>
        <li>Проверенный набор больше не меняется. Хочешь переделать: удали набор и возьми предложения заново.</li>
      </ul>

      <h2>Если что-то не получается</h2>
      <ul>
        <li><b>Claude пишет, что токен недействителен или ошибка 401:</b> токен истёк. Нажми «Для Claude» ещё раз и отдай новую просьбу.</li>
        <li><b>Claude не видит набор:</b> проверь, что в просьбе тот же номер, что у набора на странице, и что набор не удалён.</li>
        <li><b>Почерк на фото непонятен:</b> Claude спросит, что написано. Ответь ему в чате, результат всё равно придёт в набор.</li>
        <li><b>Кнопок «Выполнено» и «Для Claude» нет:</b> набор уже проверен, они нужны только до проверки.</li>
        <li><b>Не скопировалось:</b> выдели текст в поле просьбы (по нажатию он выделяется весь) и скопируй вручную.</li>
      </ul>
    </div>

    <!-- КОРЗИНА -->
    <Teleport to="body">
    <div v-if="tab === 'pick' && chosen.length" class="trs-basket">
      <div v-if="basketOpen" class="trs-bl">
        <div v-for="c in chosen" :key="c.id" class="trs-bi"><span>{{ c.ru }} <small>{{ gName(c.g) }} · ур. {{ c.l }}</small></span><button type="button" aria-label="Убрать" @click="toggle({ id: c.id, ru: c.ru } as TrSentence)">×</button></div>
      </div>
      <div class="trs-bb">
        <button type="button" class="trs-link" @click="basketOpen = !basketOpen">Выбрано: <b>{{ chosen.length }}</b> {{ basketOpen ? '▾' : '▴' }}</button>
        <button type="button" class="chip" @click="clearBasket">Очистить</button>
        <button type="button" class="trs-go" :disabled="busy" @click="take">Взять в работу</button>
      </div>
    </div>
    </Teleport>
  </div>
</template>

<style scoped>
.trs { padding-bottom: 90px; }
.trs-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 6px 0 16px; }
.trs-tab { padding: 9px 16px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: inherit; font: inherit; cursor: pointer; }
.trs-tab.on { border-color: var(--gold); background: var(--gold-soft); }
.trs-tab small { margin-left: 6px; opacity: .65; }
.trs-pick, .trs-sets { display: grid; grid-template-columns: 290px minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 820px) { .trs-pick, .trs-sets { grid-template-columns: 1fr; } }
.trs-gl { display: flex; flex-direction: column; gap: 6px; max-height: 70vh; overflow: auto; }
.trs-gl h3 { margin: 0 0 4px; font-size: 16px; }
.trs-g { position: relative; display: flex; flex-direction: column; gap: 2px; padding: 9px 44px 9px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.trs-g small { color: var(--muted); font-size: 12px; }
.trs-g.on { border-color: var(--gold); background: var(--gold-soft); }
.trs-g:disabled { opacity: .45; cursor: default; }
.trs-n { position: absolute; right: 12px; top: 10px; font-style: normal; font-size: 12px; color: var(--muted); }
.trs-h { margin: 0 0 10px; font-size: 22px; }
.trs-h small { font-size: 14px; font-family: inherit; font-weight: 500; color: var(--muted); }
.trs-levels { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
@media (max-width: 560px) { .trs-levels { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.trs-lv { display: flex; flex-direction: column; gap: 2px; padding: 9px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.trs-lv small { color: var(--muted); font-size: 12px; }
.trs-lv.on { border-color: var(--gold); background: var(--gold-soft); }
.trs-lv:disabled { opacity: .4; cursor: default; }
.trs-hint { margin: 0 0 10px; padding: 8px 12px; border-radius: 10px; background: var(--ok-bg); color: var(--ok); font-size: 14px; }
.trs-link { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
.trs-rand { margin-left: auto; padding: 7px 14px; border: 1px solid var(--line-soft); border-radius: 999px; background: #fff; color: inherit; font: inherit; font-size: 14px; cursor: pointer; }
.trs-rand:disabled { opacity: .5; cursor: default; }
.trs-pager { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 10px 0; }
.trs-pager .chip { min-width: 36px; padding: 6px 10px; border: 1px solid var(--line-soft); border-radius: 999px; background: #fff; color: inherit; font: inherit; font-size: 14px; cursor: pointer; }
.trs-pager .chip.on { background: var(--pink-soft, #fde4ee); border-color: var(--pink, #e9a3bf); }
.trs-pager .chip:disabled { opacity: .4; cursor: default; }
.trs-pager small { margin-left: 8px; color: var(--muted); }
.trs-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 0 0 10px; font-size: 14px; }
.trs-empty, .trs-sub { color: var(--muted); }
.trs-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.trs-list li label { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; padding: 9px 12px; border: 1px solid var(--line-soft); border-radius: 12px; background: var(--surface); cursor: pointer; }
.trs-list li.on label { border-color: var(--gold); background: var(--gold-soft); }
.trs-list li.taken label { opacity: .6; }
.trs-ru { flex: 1 1 320px; min-width: 0; }
.trs-meta { color: var(--muted); font-size: 12px; }
.trs-tag { font-style: normal; font-size: 11px; padding: 1px 8px; border-radius: 999px; background: rgba(120, 99, 255, .12); color: #4a3fb3; }
.trs-tag.taken { background: var(--gold-soft); color: inherit; }
.trs-state { margin-left: 8px; font-size: 12px; padding: 3px 10px; border-radius: 999px; background: rgba(120, 99, 255, .12); color: #4a3fb3; font-family: inherit; }
.trs-state.checked { background: var(--ok-bg); color: var(--ok); }
.trs-state.done { background: var(--gold-soft); color: inherit; }
.trs-done { border-color: var(--ok); color: var(--ok); font-weight: 700; }
.trs-ask { border-color: var(--gold); font-weight: 700; }
.trs-del { color: var(--bad); }
.trs-ask-box { margin: 0 0 14px; padding: 12px 14px; border: 1px solid var(--gold); border-radius: 14px; background: var(--gold-soft); display: grid; gap: 10px; }
.trs-ask-box header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; }
.trs-left { color: var(--muted); font-size: 13px; }
.trs-tok { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 14px; }
.trs-tok input { flex: 1 1 260px; min-width: 0; padding: 7px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); font-family: var(--mono, monospace); font-size: 13px; }
.trs-ask-box textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); font: 13px/1.5 var(--mono, monospace); resize: vertical; }
.trs-help { max-width: 820px; font-size: 15px; line-height: 1.6; }
.trs-help h2 { margin: 22px 0 8px; font-size: 18px; }
.trs-help h2:first-child { margin-top: 0; }
.trs-help ol, .trs-help ul { margin: 0; padding-left: 22px; display: grid; gap: 8px; }
.trs-help code { padding: 1px 6px; border-radius: 6px; background: rgba(43, 42, 39, .06); }
.trs-items { margin: 0; padding-left: 26px; display: grid; gap: 10px; }
.trs-items li { padding: 6px 4px; }
.trs-items li.bad { padding: 10px 12px; border-radius: 12px; background: var(--bad-bg); }
.trs-m { margin-top: 4px; font-size: 14px; }
.trs-m > span:first-child { color: var(--muted); margin-right: 4px; }
.trs-m.ok { color: var(--ok); }
.trs-tbl { width: 100%; border-collapse: collapse; font-size: 14px; }
.trs-tbl th, .trs-tbl td { padding: 8px 10px; border-bottom: 1px solid var(--line-soft); text-align: left; }
.trs-tbl b { color: var(--bad); }
.trs-tbl b.z { color: var(--ok); }
.trs-up { font-style: normal; color: var(--ok); }
.trs-basket { --gold: #7863ff; --gold-soft: rgba(143, 124, 240, .12); --muted: #6c70a8; --line-soft: rgba(111, 105, 190, .13); --ink: #20265c; position: fixed; color: var(--ink); font-family: inherit; left: 50%; bottom: 14px; z-index: 40; width: min(760px, calc(100vw - 24px)); transform: translateX(-50%); border: 1px solid var(--gold); border-radius: 18px; background: rgba(255, 255, 255, .94); box-shadow: 0 20px 50px -24px rgba(40, 38, 90, .5); backdrop-filter: blur(8px); }
.trs-bl { max-height: 38vh; overflow: auto; padding: 10px 14px 0; }
.trs-bi { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; border-bottom: 1px solid var(--line-soft); font-size: 14px; }
.trs-bi small { color: var(--muted); }
.trs-bi button { border: 0; background: none; font-size: 18px; cursor: pointer; color: var(--muted); }
.trs-bb { display: flex; align-items: center; gap: 12px; padding: 10px 14px; }
.trs-bb .chip { padding: 7px 14px; border: 1px solid var(--line-soft); border-radius: 999px; background: #fff; color: inherit; font: inherit; font-size: 14px; cursor: pointer; }
.trs-bb .trs-go { margin-left: auto; padding: 9px 18px; border: 0; border-radius: 999px; background: var(--gold); color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
.trs-bb .trs-go:disabled { opacity: .5; }
</style>
