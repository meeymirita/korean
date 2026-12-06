<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import KguReader from '@/components/korean/KguReader.vue'
import { KGU_APPENDIX, KGU_FRONT, KGU_INTRO, KGU_SPLIT, KGU_TABS, KGU_UNITS, type KguGroup } from '@/data/korean/kgu'
import { useProgressStore } from '@/stores/progress'
import { fetchT } from '@/lib/http'
import { useQueryParam } from '@/composables/useQueryParam'
import { usePersisted } from '@/composables/usePersisted'

/** Демо: оглавление учебника Korean Grammar in Use (Beginning) вкладкой «Введение»: один список сверху вниз, каждый раздел и урок раскрывается и сворачивается. */
const tab = useQueryParam('tab', 'intro', KGU_TABS.map(t => t.id))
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

    <template v-if="tab === 'intro'">
      <div class="bar">
        <p class="intro">Содержание учебника: {{ KGU_UNITS.length }} урока, {{ topics }} тем. Цифры справа это страницы книги; у загруженных страниц есть «к странице»: книга справа прокрутится к ней.</p>
        <div class="acts">
          <button v-if="have.size" type="button" class="all" @click="bookOpen = !bookOpen">{{ bookOpen ? 'Скрыть книгу' : 'Показать книгу' }}</button>
          <button type="button" class="all" @click="toggleAll">{{ allOpen ? 'Свернуть все' : 'Развернуть все' }}</button>
        </div>
      </div>

      <div class="list">
        <section v-for="b in blocks" :id="b.id" :key="b.id" class="blk" :class="{ on: isOpen(b.id) }">
          <button type="button" class="head" :aria-expanded="isOpen(b.id)" :aria-controls="`${b.id}-body`" @click="toggle(b.id)">
            <small v-if="b.label">{{ b.label }}</small>
            <b>{{ b.title }}</b>
            <span class="cnt">{{ b.items.length }}</span>
            <i class="chev" aria-hidden="true" />
          </button>
          <div :id="`${b.id}-body`" class="fold" :aria-hidden="!isOpen(b.id)">
            <div class="inner">
              <component :is="readable(b, n) ? 'button' : 'div'" v-for="(i, n) in b.items" :key="i.t" class="row" :class="{ can: readable(b, n) }" v-bind="readable(b, n) ? { type: 'button', onClick: () => read(b, n) } : {}">
                <em v-if="b.numbered">{{ String(n + 1).padStart(2, '0') }}</em>
                <span>{{ i.t }}</span>
                <u v-if="readable(b, n)">к странице</u>
                <i>{{ i.p }}</i>
              </component>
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
.row { display: flex; align-items: baseline; gap: 10px; padding: 7px 0; font-size: 14.5px; line-height: 1.4; border-top: 1px dashed var(--line); }
.row { width: 100%; border-left: 0; border-right: 0; border-bottom: 0; background: none; color: inherit; font-family: inherit; text-align: left; }
.row.can { cursor: pointer; }
.acts { display: flex; gap: 8px; flex-wrap: wrap; }
.row.can:hover span { color: var(--gold); }
.row u { flex: none; text-decoration: none; font-size: 12px; font-weight: 600; color: var(--gold); }
.row span { flex: 1; min-width: 0; }
.row em { flex: none; min-width: 20px; font-style: normal; font-weight: 700; font-size: 12px; color: var(--gold); }
.row i { flex: none; font-style: normal; color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) { .fold, .chev { transition: none; } }
</style>
