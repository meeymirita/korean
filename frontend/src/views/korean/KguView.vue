<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import KguReader from '@/components/korean/KguReader.vue'
import KguPractice from '@/components/korean/KguPractice.vue'
import { KGU_APPENDIX, KGU_FRONT, KGU_INTRO, KGU_SPLIT, KGU_TABS, KGU_TOPICS, KGU_TOPIC_BY_ID, KGU_UNITS, kguTopicId, type KguGroup } from '@/data/korean/kgu'
import { KGU_LESSONS } from '@/data/korean/kguPractice'
import { useKguStore } from '@/stores/kgu'
import { useProgressStore } from '@/stores/progress'
import { fetchT } from '@/lib/http'
import { useQueryParam } from '@/composables/useQueryParam'
import { usePersisted } from '@/composables/usePersisted'

/** Демо: оглавление учебника Korean Grammar in Use (Beginning) вкладкой «Введение»: один список сверху вниз, каждый раздел и урок раскрывается и сворачивается. */
const tab = useQueryParam('tab', 'intro', KGU_TABS.map(t => t.id))
/** тема, которую закрепляем: `?t=u15-1` (пусто: показано содержание) */
const topicId = useQueryParam('t', '', ['', ...KGU_TOPICS.map(t => t.id)])
const topic = computed(() => (topicId.value ? KGU_TOPIC_BY_ID[topicId.value] ?? null : null))
const kgu = useKguStore()
const open = usePersisted<string[]>('kgu_open', [], v => Array.isArray(v) && v.every(x => typeof x === 'string'))

const blocks = computed<Array<KguGroup & { numbered: boolean }>>(() => [
  { id: 'front', title: 'Начало книги', items: KGU_FRONT, numbered: false },
  ...KGU_INTRO.map(g => ({ ...g, numbered: g.id === 'azov' })),
  ...KGU_UNITS.map(g => ({ ...g, numbered: true })),
  { id: 'app', title: 'Приложение', items: KGU_APPENDIX, numbered: false },
])
const progress = useProgressStore()
/** какие страницы книги уже загружены на сервер (`/api/kgu/pages`): в панели справа идут они, тема открывается, если загружена её страница */
const have = ref<Set<number>>(new Set())
const pages = computed(() => [...have.value].sort((x, y) => x - y))
/** панель с книгой: null пока не решили (на широком экране откроется сама, на узком закрыта), дальше помнит выбор до закрытия вкладки */
const book = usePersisted<boolean | null>('kgu_book', null, v => v === null || typeof v === 'boolean')
const bookOpen = computed({ get: () => book.value === true && have.value.size > 0, set: v => (book.value = v) })
const SPLIT_KEY = 'kgu_split'
const split = ref(KGU_SPLIT.def)
const dragging = ref(false)
const reader = ref<InstanceType<typeof KguReader> | null>(null)
onMounted(async () => {
  void kgu.load()
  try {
    const v = Number(localStorage.getItem(SPLIT_KEY))
    if (v >= KGU_SPLIT.min && v <= KGU_SPLIT.max) split.value = v
  } catch {
    /* без хранилища остаётся значение по умолчанию */
  }
  try {
    const res = await fetchT('/api/kgu/pages', { headers: { Authorization: `Bearer ${progress.bearer}` } })
    if (res.ok) have.value = new Set(((await res.json()) as { pages: number[] }).pages)
  } catch {
    /* без сервера страницы просто не открываются */
  }
  if (book.value === null) book.value = window.innerWidth >= 1100
})
watch(dragging, d => {
  if (d) return
  try {
    localStorage.setItem(SPLIT_KEY, String(split.value))
  } catch {
    /* не страшно */
  }
})
const readable = (b: KguGroup, i: number) => have.value.has(b.items[i]!.p)
function read(b: KguGroup, i: number) {
  const it = b.items[i]!
  void reader.value?.goTo(it.p, it.t)
}
/** закрепление есть у тем введения, «Начнем с азов» и уроков (не у предисловия и приложения) */
const practicable = (b: KguGroup) => b.id !== 'front' && b.id !== 'app'
const hasLesson = (b: KguGroup, i: number) => kguTopicId(b, i) in KGU_LESSONS
const learn = (b: KguGroup, i: number) => {
  topicId.value = kguTopicId(b, i)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
function openBook() {
  if (topic.value) void reader.value?.goTo(topic.value.page, topic.value.title)
}
const titleOf = (id: string) => KGU_TOPIC_BY_ID[id]?.title ?? id
const dateOf = (at: number) => new Date(at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const totalTopics = KGU_TOPICS.length
const lessonCount = Object.keys(KGU_LESSONS).length
const topics = KGU_UNITS.reduce((n, u) => n + u.items.length, 0)

const isOpen = (id: string) => open.value.includes(id)
const toggle = (id: string) => (open.value = isOpen(id) ? open.value.filter(x => x !== id) : [...open.value, id])
const allOpen = computed(() => open.value.length >= blocks.value.length)
const toggleAll = () => (open.value = allOpen.value ? [] : blocks.value.map(b => b.id))
</script>

<template>
  <div class="wrap" :class="{ side: bookOpen, drag: dragging }" :style="{ '--kgu-w': split * 100 + 'vw' }">
    <SectionHead id="kgu" :big="KGU_UNITS.length" />
    <div class="tabs" role="tablist">
      <button v-for="t in KGU_TABS" :key="t.id" type="button" role="tab" class="tab" :class="{ on: tab === t.id }" :aria-selected="tab === t.id" @click="tab = t.id">{{ t.name }}</button>
    </div>

    <KguPractice v-if="topic" :key="topic.id" :topic="topic" :lesson="KGU_LESSONS[topic.id] ?? null" :has-page="have.has(topic.page)" @back="topicId = ''" @book="openBook" />

    <template v-else-if="tab === 'intro'">
      <div class="bar">
        <p class="intro">Содержание учебника: {{ KGU_UNITS.length }} урока, {{ topics }} тем. Цифры справа это страницы книги; у загруженных страниц есть «к странице»: книга справа прокрутится к ней. «Закрепить» открывает правило и задания по теме (задания есть у {{ lessonCount }} из {{ totalTopics }} тем, остальные добавляются), галочка отмечает пройденную тему.</p>
        <div class="acts">
          <button v-if="have.size" type="button" class="all" @click="bookOpen = !bookOpen">{{ bookOpen ? 'Скрыть книгу' : 'Показать книгу' }}</button>
          <button type="button" class="all" @click="toggleAll">{{ allOpen ? 'Свернуть все' : 'Развернуть все' }}</button>
        </div>
      </div>

      <div class="list">
        <section id="history" class="blk" :class="{ on: isOpen('history') }">
          <button type="button" class="head" :aria-expanded="isOpen('history')" aria-controls="history-body" @click="toggle('history')">
            <b>История закрепления</b>
            <span class="cnt">пройдено {{ kgu.count }} из {{ totalTopics }}</span>
            <i class="chev" aria-hidden="true" />
          </button>
          <div id="history-body" class="fold" :aria-hidden="!isOpen('history')">
            <div class="inner">
              <p v-if="kgu.error" class="err">Не получилось загрузить историю: {{ kgu.error }}</p>
              <p v-else-if="!kgu.recent.length" class="empty">Пока пусто: нажми «закрепить» у любой темы и пройди задания.</p>
              <div v-for="h in kgu.recent.slice(0, 40)" :key="h.at" class="row hist">
                <em>{{ dateOf(h.at) }}</em>
                <span><a href="#" @click.prevent="topicId = h.id">{{ titleOf(h.id) }}</a></span>
                <i :class="{ good: h.right / h.total >= 0.8 }">{{ h.right }}/{{ h.total }}</i>
              </div>
            </div>
          </div>
        </section>

        <section v-for="b in blocks" :id="b.id" :key="b.id" class="blk" :class="{ on: isOpen(b.id) }">
          <button type="button" class="head" :aria-expanded="isOpen(b.id)" :aria-controls="`${b.id}-body`" @click="toggle(b.id)">
            <small v-if="b.label">{{ b.label }}</small>
            <b>{{ b.title }}</b>
            <span class="cnt">{{ b.items.length }}</span>
            <i class="chev" aria-hidden="true" />
          </button>
          <div :id="`${b.id}-body`" class="fold" :aria-hidden="!isOpen(b.id)">
            <div class="inner">
              <div v-for="(i, n) in b.items" :key="i.t" class="row" :class="{ fin: practicable(b) && kgu.isDone(kguTopicId(b, n)) }">
                <em v-if="b.numbered">{{ String(n + 1).padStart(2, '0') }}</em>
                <span>{{ i.t }}</span>
                <button v-if="readable(b, n)" type="button" class="lnk" @click="read(b, n)">к странице</button>
                <button v-if="practicable(b)" type="button" class="lnk strong" :class="{ soon: !hasLesson(b, n) }" :title="hasLesson(b, n) ? 'Правило и задания по теме' : 'Задания по теме ещё готовятся'" @click="learn(b, n)">закрепить</button>
                <button v-if="practicable(b)" type="button" class="chk" :class="{ on: kgu.isDone(kguTopicId(b, n)) }" :aria-pressed="kgu.isDone(kguTopicId(b, n))" :title="kgu.isDone(kguTopicId(b, n)) ? 'Пройдено (нажми, чтобы снять)' : 'Отметить пройденной'" @click="kgu.toggle(kguTopicId(b, n))">✓</button>
                <i>{{ i.p }}</i>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>
    <KguReader ref="reader" v-model:open="bookOpen" v-model:split="split" v-model:dragging="dragging" :pages="pages" />
  </div>
</template>

<style scoped>
/* панель чтения справа: страница сдвигается влево, список и панель не накладываются (на узком экране панель поверх) */
.study-shell .study-main .wrap { transition: padding-top .3s ease, padding-right .3s ease; }
@media (min-width: 1100px) { .study-shell .study-main .wrap.side { padding-right: calc(var(--kgu-w) + 16px); } }
.study-shell .study-main .wrap.drag { transition: none; }
.tabs { display: flex; gap: 8px; margin: 14px 0 4px; flex-wrap: wrap; }
.tab { padding: 8px 18px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: inherit; font: inherit; font-weight: 600; cursor: pointer; transition: border-color .15s, background .15s; }
.tab:hover { border-color: var(--gold); }
.tab.on { background: var(--gold); border-color: var(--gold); color: #fff; }
.bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 10px 0 14px; max-width: 760px; }
.intro { margin: 0; color: var(--muted); font-size: 14.5px; line-height: 1.5; }
.all { padding: 6px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: inherit; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; transition: border-color .15s; }
.all:hover { border-color: var(--gold); }
.list { display: flex; flex-direction: column; gap: 8px; max-width: 760px; }
.blk { border: 1px solid var(--line); border-radius: 16px; background: var(--surface); transition: border-color .15s; }
.blk.on, .blk:hover { border-color: var(--gold); }
.head { display: flex; align-items: baseline; gap: 10px; width: 100%; padding: 13px 16px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.head small { flex: none; min-width: 56px; font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--gold); text-transform: uppercase; }
.head b { flex: 1; min-width: 0; font-size: 15.5px; line-height: 1.35; }
.cnt { flex: none; padding: 1px 9px; border-radius: 999px; background: var(--bg-soft, rgba(125, 100, 200, .1)); color: var(--muted); font-size: 12px; font-weight: 600; }
.chev { flex: none; align-self: center; width: 8px; height: 8px; margin: 0 4px 3px 2px; border: solid var(--muted); border-width: 0 2px 2px 0; transform: rotate(45deg); transition: transform .25s; }
.on .chev { transform: rotate(-135deg); margin-bottom: -2px; }
.fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .28s ease; }
.on .fold { grid-template-rows: 1fr; }
.inner { min-height: 0; overflow: hidden; padding: 0 16px; }
.on .inner { padding-bottom: 8px; }
.row { display: flex; align-items: baseline; gap: 10px; padding: 7px 0; font-size: 14.5px; line-height: 1.4; border-top: 1px dashed var(--line); flex-wrap: wrap; }
.acts { display: flex; gap: 8px; flex-wrap: wrap; }
.row span { flex: 1; min-width: 160px; }
.row.fin span { color: var(--muted); }
.row em { flex: none; min-width: 20px; font-style: normal; font-weight: 700; font-size: 12px; color: var(--gold); }
.row i { flex: none; font-style: normal; color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; min-width: 28px; text-align: right; }
.row i.good { color: #2f8a57; font-weight: 700; }
.lnk { flex: none; padding: 2px 10px; border: 1px solid var(--line); border-radius: 999px; background: none; color: var(--muted); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; transition: border-color .15s, color .15s; }
.lnk:hover { border-color: var(--gold); color: var(--gold); }
.lnk.strong { color: var(--gold); border-color: var(--gold); }
.lnk.soon { opacity: .6; }
.chk { flex: none; width: 24px; height: 24px; padding: 0; border: 1.5px solid var(--line); border-radius: 8px; background: none; color: transparent; font-size: 14px; font-weight: 800; line-height: 1; cursor: pointer; transition: background .15s, border-color .15s, color .15s; }
.chk:hover { border-color: #3fa66b; }
.chk.on { background: #3fa66b; border-color: #3fa66b; color: #fff; }
.hist a { color: inherit; text-decoration: none; }
.hist a:hover { color: var(--gold); }
.hist em { min-width: 92px; font-weight: 600; color: var(--muted); }
.empty, .err { margin: 8px 0; font-size: 13.5px; color: var(--muted); }
.err { color: #b3425f; }
@media (prefers-reduced-motion: reduce) { .fold, .chev { transition: none; } }
</style>
