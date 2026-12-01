<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useNewWordsStore } from '@/stores/newWords'
import { KIND_NAME, TYPE_NAME, useMaterialsStore, type MaterialBatch, type MaterialItem } from '@/stores/materials'
import { useToastStore } from '@/stores/toast'
import { useProgressStore } from '@/stores/progress'
import { errText, fetchT } from '@/lib/http'
import { askConfirm } from '@/composables/useConfirm'
import { usePersisted } from '@/composables/usePersisted'
import InboxGroups from '@/components/korean/InboxGroups.vue'
import InboxPicThumb from '@/components/korean/InboxPicThumb.vue'
import PhotoViewer from '@/components/korean/PhotoViewer.vue'
import { MAX_DESCRIPTION, useInboxPicsStore, type InboxPic, type PicStatus } from '@/stores/inboxPics'

/**
 * «Входящие» на странице «Слова»: записанные слова, присланные материалы (тетради, учебник, задания Леры) и подсказка, как их отправлять.
 * Отправлять может владелец или Claude из десктопного приложения по временному токену (10 минут, только чтение и добавление).
 */
const words = useNewWordsStore()
const mats = useMaterialsStore()
const pics = useInboxPicsStore()
const toast = useToastStore()

const tab = usePersisted('inbox_tab', 'words', v => v === 'words' || v === 'sentences' || v === 'materials' || v === 'grammar' || v === 'learning' || v === 'help' || v === 'send')
const open = ref<string | null>(null)
const BASE = computed(() => (import.meta.client ? location.origin : 'https://korean.meeymirita.ru'))

onMounted(() => {
  words.load().catch(() => {})
  mats.load().catch(e => toast.error((e as Error).message))
  mats.loadFormat().catch(() => {})
  pics.load().catch(e => toast.error((e as Error).message))
})
onBeforeUnmount(() => pics.release())

// ---- токен для Claude ----
const tok = ref<{ token: string; expires: number; write: boolean } | null>(null)
const left = ref(0)
let tick: ReturnType<typeof setInterval> | undefined
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`
function clearTok() {
  clearInterval(tick)
  tok.value = null
}
async function makeToken(write: boolean) {
  try {
    tok.value = await words.createToken(write)
    left.value = tok.value.expires - Date.now()
    clearInterval(tick)
    tick = setInterval(() => {
      left.value = (tok.value?.expires ?? 0) - Date.now()
      if (left.value <= 0) clearTok()
    }, 1000)
  } catch (e) {
    toast.error((e as Error).message)
  }
}
async function revoke() {
  try {
    await words.revokeToken()
    clearTok()
    toast.ok('Токен отозван')
  } catch (e) {
    toast.error((e as Error).message)
  }
}
onBeforeUnmount(() => clearInterval(tick))

async function copy(text: string, what = 'Скопировано') {
  try {
    await navigator.clipboard.writeText(text)
    toast.ok(what)
  } catch {
    toast.error('Не удалось скопировать: выдели текст и скопируй вручную')
  }
}

// ---- что изучено: GET /api/learning (закрыт токеном, поэтому ссылкой не открыть: читаем с токеном владельца) ----
interface Learning {
  generated: string
  grammar: { passedCount: number; passed: string[]; notYet: string[] }
  words: { learned: number; inProgress: number; learnedThisWeek: string[]; weak: { word: string; ok: number; bad: number }[] }
  activity: { streakDays: number; lastAnswer: string | null; last7Days: { ok: number; bad: number; activeDays: number; minutes: number }; last30Days: { ok: number; bad: number; activeDays: number; minutes: number }; weakModes: { source: string; mode: string; answers: number; accuracy: number }[] }
  homework?: { mistakes: { total: number; byTopic: { topic: string; count: number }[]; recent: { mine: string; right: string; why: string; topic: string }[] } }
  inbox: { newWords: number; materialsToReview: number }
}
const progress = useProgressStore()
const learning = ref<Learning | null>(null)
const learningRaw = ref('')
const learningErr = ref('')
async function loadLearning() {
  learningErr.value = ''
  try {
    const res = await fetchT('/api/learning', { headers: { Authorization: `Bearer ${progress.bearer}` } })
    if (!res.ok) throw new Error(`ошибка ${res.status}`)
    const data = (await res.json()) as Learning
    learning.value = data
    learningRaw.value = JSON.stringify(data, null, 2)
  } catch (e) {
    learningErr.value = errText(e)
  }
}
function openLearning() {
  tab.value = 'learning'
  void loadLearning()
}
onMounted(() => tab.value === 'learning' && loadLearning())

// ---- предложения: все sentence из всех пачек одним списком ----
const sentences = computed(() =>
  mats.batches.flatMap(b => b.items.flatMap((it, index) => (it.type === 'sentence' ? [{ ko: it.ko, ru: it.ru, topic: it.topic, source: b.source, created: b.created, batch: b.id, index, done: it.done === true }] : []))),
)
/** В названиях вкладок только новое: разобранное в число не входит */
const newWords = computed(() => words.items.filter(w => w.status !== 'done').length)
const newSentences = computed(() => sentences.value.filter(s => !s.done).length)
const newBatches = computed(() => mats.batches.filter(b => b.status !== 'done').length)
/** отметка «разобрано» у слова и у предложения: хранится на сервере, Claude видит её через API */
async function toggleWord(w: { id: string; status?: 'new' | 'done' }) {
  try {
    await words.setStatus(w.id, w.status === 'done' ? 'new' : 'done')
  } catch (e) {
    toast.error((e as Error).message)
  }
}
/** «Отметить всё за неделю / месяц»: по одной записи подряд, на первой ошибке останавливаемся (её покажет плашка) */
async function markWords(list: { id: string }[], done: boolean) {
  for (const w of list) await words.setStatus(w.id, done ? 'done' : 'new')
}
async function markSentences(list: { batch: string; index: number }[], done: boolean) {
  for (const s of list) await mats.setItemDone(s.batch, s.index, done)
}
async function markBatches(list: { id: string }[], done: boolean) {
  for (const b of list) await mats.setStatus(b.id, done ? 'done' : 'new')
}
async function toggleSentence(s: { batch: string; index: number; done: boolean }) {
  try {
    await mats.setItemDone(s.batch, s.index, !s.done)
  } catch (e) {
    toast.error((e as Error).message)
  }
}

// ---- грамматика: картинки с описанием (фото страниц, конспекты) ----
const picInput = ref<HTMLInputElement | null>(null)
const picFiles = ref<File[]>([])
const picDesc = ref('')
/** статус для загружаемых: «уже добавлено» для старых фото, «новая» для тех, что ещё нужно разобрать */
const picStatus = usePersisted<PicStatus>('inbox_pic_status', 'added', v => v === 'new' || v === 'added')
const picBusy = ref(false)
const picProgress = ref('')
const picDrag = ref(false)
const picView = ref<string | null>(null)
const picEdit = ref<string | null>(null)
const picEditText = ref('')
const newPics = computed(() => pics.newCount)
function takeFiles(list: FileList | File[] | null) {
  const add: File[] = []
  for (const f of Array.from(list ?? [])) {
    const bad = pics.check(f)
    if (bad) toast.error(bad)
    else add.push(f)
  }
  picFiles.value = [...picFiles.value, ...add]
}
function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  takeFiles(el.files)
  el.value = ''
}
function onDrop(e: DragEvent) {
  picDrag.value = false
  takeFiles(e.dataTransfer?.files ?? null)
}
async function sendPics() {
  if (!picFiles.value.length || picBusy.value) return
  picBusy.value = true
  const total = picFiles.value.length
  let done = 0
  try {
    while (picFiles.value.length) {
      picProgress.value = `Отправлено ${done} из ${total}`
      await pics.upload(picFiles.value[0]!, picDesc.value, picStatus.value)
      picFiles.value = picFiles.value.slice(1)
      done++
    }
    toast.ok(done === 1 ? 'Картинка отправлена' : `Отправлено картинок: ${done}`)
    picDesc.value = ''
  } catch (e) {
    toast.error(`${picFiles.value[0]?.name ?? 'Файл'}: ${(e as Error).message}${done ? ` (отправлено ${done})` : ''}`)
  } finally {
    picBusy.value = false
    picProgress.value = ''
  }
}
async function togglePic(p: InboxPic) {
  try {
    await pics.update(p.id, { status: p.status === 'added' ? 'new' : 'added' })
  } catch (e) {
    toast.error((e as Error).message)
  }
}
function editPic(p: InboxPic) {
  picEdit.value = p.id
  picEditText.value = p.description
}
async function savePic(p: InboxPic) {
  try {
    await pics.update(p.id, { description: picEditText.value })
    picEdit.value = null
  } catch (e) {
    toast.error((e as Error).message)
  }
}
async function viewPic(p: InboxPic) {
  try {
    picView.value = await pics.blobUrl(p.id, 'file')
  } catch (e) {
    toast.error((e as Error).message)
  }
}
async function removePic(p: InboxPic) {
  if (!(await askConfirm({ title: `Удалить картинку «${p.name}»?`, ok: 'Удалить', danger: true }))) return
  try {
    await pics.remove(p.id)
    toast.ok('Удалено')
  } catch (e) {
    toast.error((e as Error).message)
  }
}

// ---- материалы ----
const date = (ms: number) => new Date(ms).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const counts = (b: MaterialBatch) => {
  const c: Partial<Record<MaterialItem['type'], number>> = {}
  for (const it of b.items) c[it.type] = (c[it.type] ?? 0) + 1
  return (Object.entries(c) as [MaterialItem['type'], number][]).map(([t, n]) => `${TYPE_NAME[t]} ${n}`).join(' · ')
}
async function toggleDone(b: MaterialBatch) {
  try {
    await mats.setStatus(b.id, b.status === 'done' ? 'new' : 'done')
  } catch (e) {
    toast.error((e as Error).message)
  }
}
async function removeBatch(b: MaterialBatch) {
  if (!(await askConfirm({ title: `Удалить пачку «${b.source}»?`, ok: 'Удалить', danger: true }))) return
  try {
    await mats.remove(b.id)
    toast.ok('Удалено')
  } catch (e) {
    toast.error((e as Error).message)
  }
}
async function removeWord(id: string, ko: string) {
  if (!(await askConfirm({ title: `Удалить «${ko || 'заметку'}»?`, ok: 'Удалить', danger: true }))) return
  try {
    await words.remove(id)
  } catch (e) {
    toast.error((e as Error).message)
  }
}

// ---- как отправить: готовые запросы под каждый маршрут ----
const TOKEN_HINT = 'ТОКЕН'
const pretty = (v: unknown) => JSON.stringify(v, null, 2)
const shell = (s: string) => s.replace(/'/g, `'\\''`)
const curlGet = (path: string) => `curl -s ${BASE.value}${path} \\\n  -H "Authorization: Bearer ${TOKEN_HINT}"`
const curlPost = (path: string, body: unknown) => `curl -s -X POST ${BASE.value}${path} \\\n  -H "Authorization: Bearer ${TOKEN_HINT}" \\\n  -H "Content-Type: application/json" \\\n  -d '${shell(pretty(body))}'`
const examples = computed(() => [
  { title: 'Узнать формат (без токена)', note: 'Открытый адрес: Claude читает его первым, чтобы знать типы и лимиты.', code: `curl -s ${BASE.value}/api/materials/format` },
  { title: 'Правила проверки (без токена)', note: 'Открытый адрес: что пройдено, что писать нельзя (с примерами плохо / хорошо), условия платформы. Claude читает его до отправки и проверяет свои предложения.', code: `curl -s ${BASE.value}/api/public/rules` },
  { title: 'Проверка тетради: задание и ошибки', note: 'POST /api/materials · токен с записью. task: само задание; mistake: одна ошибка (no, mine, right, why, topic). Ошибки по темам идут в /api/learning.', code: curlPost('/api/materials', { source: 'Тетрадь, 만 «только»', kind: 'notebook', items: [{ type: 'task', title: '15 предложений на 만', body: '1. Я люблю только кимчи…', topic: '만' }, { type: 'mistake', no: 3, mine: '일요일에 저는 약속이 있어요.', right: '일요일에만 약속이 있어요.', why: 'Пропущено 만.', topic: '만' }] }) },
  { title: 'Добавить слово', note: 'POST /api/new-words · токен с записью. Слово попадает в «Новые слова».', code: curlPost('/api/new-words', { ko: '기다리다', reading: 'кидарида', ru: 'ждать', example: '친구를 기다려요.' }) },
  { title: 'Отправить картинку по грамматике', note: 'POST /api/inbox-pics · токен с записью. multipart/form-data: file (jpeg, png, gif, webp) и description (что на картинке, откуда). Статус new: картинки со статусом added уже внесены, их не трогай.', code: `curl -s -X POST ${BASE.value}/api/inbox-pics \\\n  -H "Authorization: Bearer ${TOKEN_HINT}" \\\n  -F "file=@страница.jpg" \\\n  --form-string "description=Учебник 1A стр. 30, объяснение -고"` },
  { title: 'Прочитать картинки «Грамматики»', note: 'GET /api/inbox-pics · любой токен. Список со статусом new или added; файл: GET /api/inbox-pics/<id>/file.', code: curlGet('/api/inbox-pics') },
  { title: 'Отправить материалы', note: 'POST /api/materials · токен с записью. Пачка: источник, вид и список элементов (слово, предложение, диалог, текст, грамматика, задание, заметка).', code: curlPost('/api/materials', mats.format?.example ?? { source: '…', kind: 'workbook', items: [] }) },
  { title: 'Прочитать записанные слова', note: 'GET /api/new-words · любой токен.', code: curlGet('/api/new-words') },
  { title: 'Прочитать присланные пачки', note: 'GET /api/materials · любой токен.', code: curlGet('/api/materials') },
  { title: 'Что изучено и пройдено (кратко)', note: 'GET /api/learning · любой токен. Пройденная грамматика, что ещё впереди, слова, серия дней и слабые места: Claude читает это первым, чтобы не выходить за пройденное.', code: curlGet('/api/learning') },
])
/** Готовая просьба: токен, что прочитать сначала, затем конкретная задача. */
const askFor = (say: string, confirm = false) =>
  `Вот токен для платформы 우리말: ${tok.value?.token ?? TOKEN_HINT} (действует ${tok.value?.write === false ? 10 : 60} минут).\nСначала прочитай: ${BASE.value}/api/learning (с этим токеном, что уже пройдено), ${BASE.value}/api/public/rules (правила проверки и раздел workflow: как работать по сценариям) и ${BASE.value}/api/materials/format (формат).\nПроверь свои предложения по правилам. ${confirm ? 'Сначала напиши мне в чате, что собираешься отправить, и жди моего подтверждения: отправляй только после моего «да». После «да» отправь' : 'Потом отправляй'} одним запросом POST ${BASE.value}/api/materials. В словарь и грамматику ничего не вноси.\n${say}`
/** Инструкция владельцу: что для чего просить (поле `say` — что сказать Claude после общей просьбы). */
const HELP = [
  { title: 'Слова', confirm: true, what: 'Слова, которые ты сам пишешь Claude в чате. Он сначала присылает тебе список, ты подтверждаешь, и только потом он отправляет.', say: 'Слова бери только из этого чата (то, что я сейчас напишу). Для каждого дай чтение, перевод и пример (type word: ko, reading, ru, example).', result: 'После твоего «да» слова видны во «Входящих» → «Слова». Дальше говоришь мне «добавляй»: я сверю по словарю и внесу.' },
  { title: 'Предложения', confirm: true, what: 'Предложения с переводом, которые нужны сайту (для заданий, словаря). Из чата: Claude сначала показывает список, ты подтверждаешь.', say: 'Предложения бери только из этого чата. Каждому дай перевод и тему (type sentence: ko, ru, topic).', result: 'После «да» все предложения видны во «Входящих» → «Предложения» (одним списком из всех пачек). Потом проверка нейросетями и внесение: через меня.' },
  { title: 'Страница из учебника', what: 'Ты даёшь Claude вырезку: фото или PDF страницы из учебника или тетради. Он сам разбирает её и отправляет без подтверждения (всё идёт только во «Входящие»): новые слова, тексты с вопросами, диалоги, упражнения, правила. Только то, что есть на странице.', say: 'Вот вырезка страницы из учебника (фото). Отправь новые слова (type word, которых ещё нет в словаре), тексты (type text, с вопросами и номером верного ответа с нуля), диалоги (dialog), упражнения (exercise), правила (grammar). Ничего не выдумывай.', result: 'Слова во «Входящих» → «Слова», остальное в «Материалах»: раскрой пачку и смотри. Пройти как серию можно будет, когда появится режим «От Claude».' },
  { title: 'Картинка по грамматике', what: 'Фото страницы или конспекта с коротким текстом: Claude отправляет картинку и описание во вкладку «Грамматика» (без подтверждения, это только «Входящие»). Картинки со статусом «уже добавлено» он не трогает.', say: 'Вот фото по грамматике. Отправь картинку как есть (POST /api/inbox-pics: file и description: что на фото, откуда страница, какая тема). Сначала прочитай GET /api/inbox-pics и не отправляй то, что там уже есть.', result: 'Во «Входящих» → «Грамматика» новая картинка с описанием и пометкой «новая». Потом говоришь мне «разбери грамматику»: я прочитаю картинку и дополню карточку.' },
  { title: 'Проверка тетради и ошибки', what: 'Ты выполнил задание на бумаге: Claude проверяет фото и отправляет само задание и каждую ошибку (как у тебя, как правильно, почему, тема).', say: 'Вот задание и фото моей тетради. Проверь. Отправь task (само задание, topic: тема) и каждую ошибку как mistake (no, mine, right, why, topic).', result: 'В «Материалах» ошибки красным и зелёным. В «Что изучено» слабые темы по числу ошибок: по ним потом составляются задания.' },
  { title: 'Что изучено', what: 'Чтобы Claude знал, что ты проходил, и не выходил за пройденное, когда составляет задания.', say: 'Прочитай /api/learning и составь задание только на пройденное.', result: 'Читает пройденную грамматику, что впереди, слабые слова, режимы и ошибки.' },
]
const claudeAsk = computed(
  () => `Вот токен для платформы 우리말: ${tok.value?.token ?? TOKEN_HINT} (действует ${tok.value?.write === false ? 10 : 60} минут).\nСначала прочитай, что уже пройдено: GET ${BASE.value}/api/learning (с этим токеном), правила проверки: ${BASE.value}/api/public/rules и описание формата: ${BASE.value}/api/materials/format\nПроверь свои предложения по правилам, потом отправляй.\nПотом отправь материал из этого файла одним запросом POST ${BASE.value}/api/materials (слова и предложения тоже сюда, слова попадут и в «Новые слова»). В словарь ничего не вноси.`,
)
</script>

<template>
  <section class="inbox" aria-label="Входящие">
    <div class="ib-head">
      <h2>Входящие</h2>
      <p class="ib-sub">Сюда попадают слова и материалы из тетрадей, учебника и заданий Леры: их отправляет Claude из десктопного приложения по токену. В словарь и грамматику ничего не попадает само.</p>
    </div>

    <div class="ib-tok">
      <div class="ib-tok-btns">
        <button type="button" class="ib-btn" @click="makeToken(true)">Токен для Claude: запись</button>
        <button type="button" class="ib-btn ghost" @click="makeToken(false)">Токен: только чтение</button>
        <span class="ib-note">запись живёт 60 минут (читать и добавлять, править и удалять нельзя), чтение 10</span>
      </div>
      <div v-if="tok" class="ib-tokbox">
        <b>{{ tok.write ? 'Токен с записью (60 минут)' : 'Токен на чтение (10 минут)' }} <small>действует ещё {{ mmss(left) }}</small></b>
        <code>{{ tok.token }}</code>
        <div class="ib-tok-btns">
          <button type="button" class="ib-btn" @click="copy(tok.token, 'Токен скопирован')">Скопировать токен</button>
          <button v-if="tok.write" type="button" class="ib-btn ghost" @click="copy(claudeAsk, 'Просьба для Claude скопирована')">Скопировать просьбу для Claude</button>
          <button type="button" class="ib-btn ghost" @click="revoke">Отозвать</button>
        </div>
        <p>Токен показывается один раз; новый отменяет прежний.</p>
      </div>
    </div>

    <div class="ib-tabs" role="tablist">
      <button type="button" class="chip" :class="{ on: tab === 'words' }" role="tab" :aria-selected="tab === 'words'" @click="tab = 'words'">Слова<template v-if="newWords"> · {{ newWords }}</template></button>
      <button type="button" class="chip" :class="{ on: tab === 'sentences' }" role="tab" :aria-selected="tab === 'sentences'" @click="tab = 'sentences'">Предложения<template v-if="newSentences"> · {{ newSentences }}</template></button>
      <button type="button" class="chip" :class="{ on: tab === 'materials' }" role="tab" :aria-selected="tab === 'materials'" @click="tab = 'materials'">Материалы<template v-if="newBatches"> · {{ newBatches }}</template></button>
      <button type="button" class="chip" :class="{ on: tab === 'grammar' }" role="tab" :aria-selected="tab === 'grammar'" @click="tab = 'grammar'">Грамматика<template v-if="newPics"> · {{ newPics }}</template></button>
      <button type="button" class="chip" :class="{ on: tab === 'learning' }" role="tab" :aria-selected="tab === 'learning'" @click="openLearning">Что изучено</button>
      <button type="button" class="chip" :class="{ on: tab === 'help' }" role="tab" :aria-selected="tab === 'help'" @click="tab = 'help'">Инструкция</button>
      <button type="button" class="chip" :class="{ on: tab === 'send' }" role="tab" :aria-selected="tab === 'send'" @click="tab = 'send'">Как отправить</button>
    </div>

    <!-- слова -->
    <div v-if="tab === 'words'" class="ib-list">
      <p v-if="!words.items.length" class="ib-empty">Записанных слов пока нет. Они появятся, когда Claude отправит их по токену (вкладка «Как отправить»).</p>
      <InboxGroups v-if="words.items.length" scope="words" :items="words.items" :date-of="w => w.created" :is-done="w => w.status === 'done'" :mark="markWords">
      <template #default="{ item: w }">
      <article class="ib-card" :class="{ done: w.status === 'done' }">
        <header>
          <span class="ko">{{ w.ko || 'заметка' }}</span>
          <span v-if="w.reading" class="ib-muted">{{ w.reading }}</span>
          <span v-if="w.ru">{{ w.ru }}</span>
          <span v-if="w.status === 'done'" class="ib-badge ok">разобрано</span>
          <time class="ib-muted">{{ date(w.created) }}</time>
          <button type="button" class="ib-x" aria-label="Удалить" @click="removeWord(w.id, w.ko)">✕</button>
        </header>
        <p v-if="w.example" class="ko ib-ex">{{ w.example }}</p>
        <p v-if="w.note" class="ib-pre">{{ w.note }}</p>
        <footer>
          <button type="button" class="ib-btn ghost small" @click="toggleWord(w)">{{ w.status === 'done' ? 'Вернуть в новые' : 'Отметить разобранным' }}</button>
        </footer>
      </article>
      </template>
      </InboxGroups>
    </div>

    <!-- предложения -->
    <div v-else-if="tab === 'sentences'" class="ib-list">
      <p v-if="!sentences.length" class="ib-empty">Предложений пока нет. Они появятся, когда Claude отправит их (вкладка «Инструкция» → «Предложения»).</p>
      <InboxGroups v-if="sentences.length" scope="sentences" :items="sentences" :date-of="s => s.created" :is-done="s => s.done" :mark="markSentences">
      <template #default="{ item: s }">
      <article class="ib-card ib-sent" :class="{ done: s.done }">
        <header>
          <span class="ko">{{ s.ko }}</span>
          <span v-if="s.topic" class="ib-badge">{{ s.topic }}</span>
          <span v-if="s.done" class="ib-badge ok">разобрано</span>
          <time class="ib-muted">{{ date(s.created) }}</time>
        </header>
        <p v-if="s.ru">{{ s.ru }}</p>
        <p class="ib-muted">{{ s.source }}</p>
        <footer>
          <button type="button" class="ib-btn ghost small" @click="toggleSentence(s)">{{ s.done ? 'Вернуть в новые' : 'Отметить разобранным' }}</button>
        </footer>
      </article>
      </template>
      </InboxGroups>
    </div>

    <!-- грамматика: картинки с описанием -->
    <div v-else-if="tab === 'grammar'" class="ib-list">
      <div class="ib-card ib-drop" :class="{ over: picDrag }" @dragover.prevent="picDrag = true" @dragleave="picDrag = false" @drop.prevent="onDrop">
        <header><b>Отправить картинки</b></header>
        <p class="ib-muted">Фото страниц, конспекты, объяснения: можно сразу много. Перетащи файлы сюда или выбери. Описание (что на фото, откуда) одно на всю отправку, можно без него.</p>
        <div class="ib-tok-btns">
          <button type="button" class="ib-btn ghost" :disabled="picBusy" @click="picInput?.click()">Выбрать картинки</button>
          <input ref="picInput" type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple hidden @change="onPick" />
          <span v-if="picFiles.length" class="ib-muted">Выбрано: {{ picFiles.length }}</span>
          <button v-if="picFiles.length && !picBusy" type="button" class="ib-link" @click="picFiles = []">очистить</button>
        </div>
        <textarea v-model="picDesc" class="ib-area" rows="2" :maxlength="MAX_DESCRIPTION" placeholder="Описание (необязательно): например, «Учебник 1A стр. 30, объяснение -고»" :disabled="picBusy" />
        <div class="ib-tok-btns">
          <span class="ib-muted">Статус:</span>
          <button type="button" class="chip" :class="{ on: picStatus === 'added' }" @click="picStatus = 'added'">Уже добавлено</button>
          <button type="button" class="chip" :class="{ on: picStatus === 'new' }" @click="picStatus = 'new'">Новая</button>
          <button type="button" class="ib-btn" :disabled="!picFiles.length || picBusy" @click="sendPics">{{ picBusy ? picProgress || 'Отправляю…' : 'Отправить' }}</button>
        </div>
      </div>
      <p v-if="!pics.items.length" class="ib-empty">Картинок пока нет. Загрузи свои фото выше, а Claude отправит новые по токену (вкладка «Как отправить»).</p>
      <div v-if="pics.items.length" class="ib-pics">
        <article v-for="p in pics.items" :key="p.id" class="ib-card ib-pic" :class="{ done: p.status === 'added' }">
          <button type="button" class="ib-pic-thumb" :aria-label="`Открыть картинку ${p.name}`" @click="viewPic(p)">
            <InboxPicThumb :id="p.id" :alt="p.description || p.name" />
          </button>
          <header>
            <span class="ib-badge" :class="{ ok: p.status === 'added' }">{{ p.status === 'added' ? 'уже добавлено' : 'новая' }}</span>
            <time class="ib-muted">{{ date(p.created) }}</time>
            <button type="button" class="ib-x" aria-label="Удалить" @click="removePic(p)">✕</button>
          </header>
          <template v-if="picEdit === p.id">
            <textarea v-model="picEditText" class="ib-area" rows="3" :maxlength="MAX_DESCRIPTION" />
            <footer>
              <button type="button" class="ib-btn small" @click="savePic(p)">Сохранить</button>
              <button type="button" class="ib-btn ghost small" @click="picEdit = null">Отмена</button>
            </footer>
          </template>
          <template v-else>
            <p v-if="p.description" class="ib-pre">{{ p.description }}</p>
            <p v-else class="ib-muted">без описания</p>
            <footer>
              <button type="button" class="ib-btn ghost small" @click="togglePic(p)">{{ p.status === 'added' ? 'Вернуть в новые' : 'Отметить добавленной' }}</button>
              <button type="button" class="ib-btn ghost small" @click="editPic(p)">Описание</button>
            </footer>
          </template>
        </article>
      </div>
      <PhotoViewer :src="picView" alt="Картинка по грамматике" @close="picView = null" />
    </div>

    <!-- материалы -->
    <div v-else-if="tab === 'materials'" class="ib-list">
      <p v-if="!mats.batches.length" class="ib-empty">Материалов пока нет. Они появятся, когда Claude отправит пачку (вкладка «Как отправить»).</p>
      <InboxGroups v-if="mats.batches.length" scope="materials" :items="mats.batches" :date-of="b => b.created" :is-done="b => b.status === 'done'" :mark="markBatches">
      <template #default="{ item: b }">
      <article class="ib-card" :class="{ done: b.status === 'done' }">
        <header>
          <button type="button" class="ib-title" :aria-expanded="open === b.id" @click="open = open === b.id ? null : b.id">
            <span class="ib-arrow" :class="{ open: open === b.id }" aria-hidden="true">▸</span>{{ b.source }}
          </button>
          <span class="ib-badge">{{ KIND_NAME[b.kind] ?? b.kind }}</span>
          <span v-if="b.status === 'done'" class="ib-badge ok">разобрано</span>
          <time class="ib-muted">{{ date(b.created) }}</time>
        </header>
        <p class="ib-muted">{{ counts(b) }}</p>
        <div v-if="open === b.id" class="ib-items">
          <template v-for="(it, i) in b.items" :key="i">
            <div class="ib-item">
              <span class="ib-type">{{ TYPE_NAME[it.type] }}</span>
              <template v-if="it.type === 'word'">
                <b class="ko">{{ it.ko }}</b> {{ it.reading }} — {{ it.ru }}<span v-if="it.example" class="ko ib-ex"> · {{ it.example }}</span>
              </template>
              <template v-else-if="it.type === 'sentence'">
                <span class="ko">{{ it.ko }}</span> — {{ it.ru }}<span v-if="it.topic" class="ib-muted"> ({{ it.topic }})</span>
              </template>
              <template v-else-if="it.type === 'dialog'">
                <b v-if="it.title">{{ it.title }}</b>
                <div v-for="(l, j) in it.lines" :key="j"><span class="ko">{{ l.ko }}</span> — {{ l.ru }}</div>
              </template>
              <template v-else-if="it.type === 'text'">
                <b v-if="it.title" class="ko">{{ it.title }}</b>
                <div v-for="(l, j) in it.sentences" :key="j"><span class="ko">{{ l.ko }}</span> — {{ l.ru }}</div>
                <div v-for="(q, j) in it.questions" :key="`q${j}`" class="ib-q">
                  {{ j + 1 }}. {{ q.q }}
                  <span v-for="(o, k) in q.options" :key="k" :class="{ right: k === q.answer }"> {{ k + 1 }}) {{ o }}</span>
                </div>
              </template>
              <template v-else-if="it.type === 'grammar'">
                <b>{{ it.title }}</b> {{ it.note }}
                <div v-for="(l, j) in it.examples" :key="j"><span class="ko">{{ l.ko }}</span> — {{ l.ru }}</div>
              </template>
              <template v-else-if="it.type === 'task'">
                <b>{{ it.title }}</b><span v-if="it.topic" class="ib-muted"> ({{ it.topic }})</span>
                <div v-if="it.body" class="ib-pre">{{ it.body }}</div>
              </template>
              <template v-else-if="it.type === 'mistake'">
                <span v-if="it.no" class="ib-muted">{{ it.no }}) </span><s class="ib-bad ko">{{ it.mine }}</s> → <b class="ib-good ko">{{ it.right }}</b>
                <span v-if="it.why" class="ib-muted"> · {{ it.why }}</span><span v-if="it.topic" class="ib-badge"> {{ it.topic }}</span>
              </template>
              <template v-else-if="it.type === 'exercise'">
                {{ it.prompt }}<span v-if="it.body" class="ib-pre"> {{ it.body }}</span><span v-if="it.answer" class="ib-muted"> · ответ: {{ it.answer }}</span>
              </template>
              <template v-else>{{ it.text }}</template>
            </div>
          </template>
        </div>
        <footer>
          <button type="button" class="ib-btn ghost" @click="toggleDone(b)">{{ b.status === 'done' ? 'Вернуть в новые' : 'Отметить разобранным' }}</button>
          <button type="button" class="ib-btn ghost danger" @click="removeBatch(b)">Удалить</button>
        </footer>
      </article>
      </template>
      </InboxGroups>
    </div>

    <!-- что изучено -->
    <div v-else-if="tab === 'learning'" class="ib-list">
      <p class="ib-hint">Краткая сводка, которую получает Claude по адресу <code>GET {{ BASE }}/api/learning</code> (нужен токен). Здесь она открыта под твоим входом.</p>
      <p v-if="learningErr" class="ib-empty">Не получилось загрузить: {{ learningErr }}</p>
      <template v-if="learning">
        <article class="ib-card">
          <header><b>Грамматика</b><span class="ib-badge ok">пройдено {{ learning.grammar.passedCount }}</span><span class="ib-badge">впереди {{ learning.grammar.notYet.length }}</span></header>
          <p class="ib-muted">{{ learning.grammar.passed.map(g => g.split(' — ')[0]).join(' · ') }}</p>
          <p class="ib-muted"><b>Впереди:</b> {{ learning.grammar.notYet.join('; ') }}</p>
        </article>
        <article class="ib-card">
          <header><b>Слова</b><span class="ib-badge ok">выучено {{ learning.words.learned }}</span><span class="ib-badge">в работе {{ learning.words.inProgress }}</span></header>
          <p v-if="learning.words.learnedThisWeek.length" class="ib-muted ko">За неделю: {{ learning.words.learnedThisWeek.join(' · ') }}</p>
          <p v-if="learning.words.weak.length" class="ib-muted ko">Слабые: {{ learning.words.weak.map(w => `${w.word} (${w.ok}/${w.bad})`).join(' · ') }}</p>
        </article>
        <article class="ib-card">
          <header><b>Учёба</b><span class="ib-badge">серия {{ learning.activity.streakDays }} дн.</span><time class="ib-muted">последний ответ: {{ learning.activity.lastAnswer ?? '—' }}</time></header>
          <p class="ib-muted">7 дней: верно {{ learning.activity.last7Days.ok }}, ошибок {{ learning.activity.last7Days.bad }}, дней занятий {{ learning.activity.last7Days.activeDays }}, {{ learning.activity.last7Days.minutes }} мин · 30 дней: верно {{ learning.activity.last30Days.ok }}, ошибок {{ learning.activity.last30Days.bad }}, дней {{ learning.activity.last30Days.activeDays }}, {{ learning.activity.last30Days.minutes }} мин</p>
          <p v-if="learning.activity.weakModes.length" class="ib-muted">Слабые режимы: {{ learning.activity.weakModes.map(m => `${m.mode} ${m.accuracy}%`).join(' · ') }}</p>
        </article>
        <article v-if="learning.homework?.mistakes.total" class="ib-card">
          <header><b>Ошибки из проверок тетради</b><span class="ib-badge">всего {{ learning.homework.mistakes.total }}</span></header>
          <p class="ib-muted">По темам: {{ learning.homework.mistakes.byTopic.map(t => `${t.topic} ${t.count}`).join(' · ') }}</p>
          <div v-for="(m, i) in learning.homework.mistakes.recent" :key="i" class="ib-item"><s class="ib-bad ko">{{ m.mine }}</s> → <b class="ib-good ko">{{ m.right }}</b><span v-if="m.why" class="ib-muted"> · {{ m.why }}</span></div>
        </article>
        <article class="ib-card">
          <header><b>Весь ответ (JSON)</b><button type="button" class="ib-btn ghost small" @click="copy(learningRaw, 'JSON скопирован')">Копировать</button><button type="button" class="ib-btn ghost small" @click="loadLearning">Обновить</button></header>
          <pre class="ib-code">{{ learningRaw }}</pre>
        </article>
      </template>
    </div>

    <!-- инструкция для владельца: что просить у Claude -->
    <div v-else-if="tab === 'help'" class="ib-list">
      <p class="ib-hint">
        Коротко: вверху нажми «Токен для Claude: запись», потом возьми нужную фразу ниже, нажми «Скопировать фразу» и вставь в десктопное приложение Claude (для вырезок и проверки тетради приложи фото или файл). Токен подставится сам: запись живёт 60 минут, чтение 10.
        Подробности для Claude: <a href="/api/materials/format" target="_blank" rel="noopener">формат ↗</a>, <a href="/api/public/rules" target="_blank" rel="noopener">правила проверки ↗</a>; готовые запросы по каждому маршруту: <button type="button" class="ib-link" @click="tab = 'send'">«Как отправить»</button>.
      </p>
      <article v-for="h in HELP" :key="h.title" class="ib-card">
        <header>
          <b>{{ h.title }}</b>
          <button type="button" class="ib-btn ghost small" @click="copy(askFor(h.say, h.confirm), 'Фраза для Claude скопирована')">Скопировать фразу</button>
        </header>
        <p>{{ h.what }}</p>
        <p class="ib-muted"><b>Скажи Claude:</b> {{ h.say }}</p>
        <p class="ib-muted"><b>Что будет:</b> {{ h.result }}</p>
      </article>
    </div>

    <!-- как отправить -->
    <div v-else class="ib-list">
      <p class="ib-hint">
        1. Нажми «Токен для Claude: запись». 2. Скопируй просьбу и отдай Claude вместе с файлом. 3. Claude прочитает формат и отправит всё одним запросом. Ниже готовые запросы под каждый маршрут: вместо <code>{{ TOKEN_HINT }}</code> подставь токен.
      </p>
      <article v-for="e in examples" :key="e.title" class="ib-card">
        <header>
          <b>{{ e.title }}</b>
          <button type="button" class="ib-btn ghost small" @click="copy(e.code, 'Запрос скопирован')">Копировать</button>
        </header>
        <p class="ib-muted">{{ e.note }}</p>
        <pre class="ib-code">{{ e.code }}</pre>
      </article>
      <article v-if="mats.format" class="ib-card">
        <header><b>Все маршруты</b></header>
        <ul class="ib-routes">
          <li v-for="r in mats.format.routes" :key="r.method + r.path"><code>{{ r.method }} {{ r.path }}</code> · {{ r.auth }} · {{ r.desc }}</li>
        </ul>
      </article>
    </div>
  </section>
</template>

<style scoped>
.ib-link { padding: 0; border: 0; background: transparent; color: #d64da9; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
.ib-hint a { color: #d64da9; font-weight: 700; }
.ib-bad { color: #c0392b; text-decoration-thickness: 1.5px; }
.ib-good { color: var(--ok); }
.inbox { margin-top: 18px; display: flex; flex-direction: column; gap: 16px; }
.ib-head h2 { margin: 0 0 6px; font-size: 22px; font-weight: 700; }
.ib-sub, .ib-hint { margin: 0; color: var(--muted); font-size: 14.5px; line-height: 1.5; }
.ib-tok, .ib-card { padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.ib-tok-btns { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; }
.ib-note { color: var(--muted); font-size: 13px; }
.ib-btn { padding: 8px 16px; font: inherit; font-size: 14px; font-weight: 700; color: #fff; background: linear-gradient(100deg, #e86bc0, #d64da9); border: 0; border-radius: 99px; cursor: pointer; }
.ib-btn.ghost { color: var(--ink); background: transparent; border: 1px solid var(--line); }
.ib-btn.ghost.danger { color: #c0392b; }
.ib-btn.small { padding: 4px 12px; font-size: 13px; }
.ib-btn:hover { filter: brightness(1.05); }
.ib-tokbox { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px dashed var(--line); }
.ib-tokbox small { margin-left: 6px; color: var(--muted); font-weight: 500; }
.ib-tokbox code { padding: 8px 10px; border-radius: 10px; background: rgba(150, 130, 230, .12); word-break: break-all; font-size: 13.5px; }
.ib-tokbox p { margin: 0; font-size: 13px; color: var(--muted); }
.ib-tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.ib-tabs .chip { cursor: pointer; font: inherit; font-weight: 600; color: var(--ink); }
.ib-list { display: flex; flex-direction: column; gap: 10px; }
.ib-empty { margin: 8px 0; color: var(--muted); }
.ib-card header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
.ib-card header .ko { font-size: 20px; font-weight: 700; }
.ib-card header time { margin-left: auto; font-size: 13px; }
.ib-card.done { opacity: .65; }
.ib-card p { margin: 6px 0 0; }
.ib-muted { color: var(--muted); font-size: 14px; }
.ib-ex { color: var(--muted); }
.ib-pre { white-space: pre-wrap; font-size: 14px; }
.ib-x { margin-left: 8px; border: 0; background: transparent; color: var(--muted); cursor: pointer; font-size: 15px; }
.ib-title { display: inline-flex; align-items: baseline; gap: 6px; padding: 0; border: 0; background: transparent; font: inherit; font-size: 17px; font-weight: 700; color: var(--ink); cursor: pointer; text-align: left; }
.ib-arrow { display: inline-block; transition: transform .2s; }
.ib-arrow.open { transform: rotate(90deg); }
.ib-badge { padding: 2px 10px; border-radius: 99px; background: rgba(150, 130, 230, .14); color: var(--muted); font-size: 12px; font-weight: 600; }
.ib-badge.ok { background: rgba(60, 170, 110, .16); color: var(--ok); }
.ib-items { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
.ib-item { padding: 8px 10px; border-radius: 12px; background: rgba(150, 130, 230, .07); font-size: 15px; line-height: 1.5; }
.ib-item .ko { font-family: var(--ko); }
.ib-type { margin-right: 8px; padding: 1px 8px; border-radius: 99px; background: #fff; color: var(--muted); font-size: 11px; font-weight: 700; text-transform: uppercase; }
.ib-q { margin-top: 4px; font-size: 14px; }
.ib-q .right { color: var(--ok); font-weight: 700; }
.ib-card footer { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.ib-code { margin: 8px 0 0; padding: 12px; overflow-x: auto; border-radius: 12px; background: #20265c; color: #eaedff; font-size: 13px; line-height: 1.5; white-space: pre; }
.ib-routes { margin: 8px 0 0; padding-left: 18px; font-size: 14px; line-height: 1.7; }
.ib-area { width: 100%; margin: 10px 0; padding: 8px 12px; font: inherit; font-size: 14px; color: var(--ink); background: #fff; border: 1px solid var(--line); border-radius: 12px; resize: vertical; }
.ib-drop.over { border-color: #d64da9; background: rgba(214, 77, 169, .06); }
.ib-pics { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.ib-pic { display: flex; flex-direction: column; gap: 8px; }
.ib-pic header { align-items: center; }
.ib-pic-thumb { display: block; width: 100%; aspect-ratio: 4 / 3; padding: 0; overflow: hidden; border: 1px solid var(--line); border-radius: 12px; background: rgba(150, 130, 230, .07); cursor: zoom-in; }
.ib-hint code { padding: 1px 6px; border-radius: 6px; background: rgba(150, 130, 230, .14); }
</style>
