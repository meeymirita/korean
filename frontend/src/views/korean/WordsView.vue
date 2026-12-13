<script setup lang="ts">
import Cat from '@/components/Cat.vue'
import Icon from '@/components/Icon.vue'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import SectionHead from '@/components/korean/SectionHead.vue'
import MarkStar from '@/components/korean/MarkStar.vue'
import WordWindows from '@/components/korean/WordWindows.vue'
import WordsSuggest from '@/components/korean/WordsSuggest.vue'
import FormsPanel from '@/components/korean/FormsPanel.vue'
import { filterConjugations, type FormsKind } from '@/data/korean/forms-filter'
import SyllableSheet from '@/components/korean/SyllableSheet.vue'
import { CATN, D, parseQuery, relatedWords, score, type Word } from '@/data/korean/words'
import { esc, hl } from '@/data/korean/render'
import { usePersisted } from '@/composables/usePersisted'
import { useWordSearches } from '@/composables/useWordSearches'
import { buildSuggest, type Suggest } from '@/lib/wordSearches'
import { useProgressStore } from '@/stores/progress'
import { useWordWindows } from '@/composables/useWordWindows'
import { EXTRA } from '@/data/korean/study'
import { TENSES, TENSE_NAMES, TENSE_ORDER } from '@/data/korean/tenses'
import InboxPanel from '@/components/korean/InboxPanel.vue'

/** Библиотека картинок (бывшая вкладка кабинета «Картинки»): грузится, только когда её открыли */
const ImagesTab = defineAsyncComponent(() => import('@/components/cabinet/ImagesTab.vue'))

const progress = useProgressStore()
/** Слова со звёздочкой: фильтр «★ Важное» показывает только их прямо в списке. */
const markedWords = computed(() => new Set(progress.data.settings.marks.filter(m => m.startsWith('w:')).map(m => m.slice(2))))
const marked = computed(() => markedWords.value.size)
/** Иконки вкладок-тем (имена из src/lib/icons.ts) */
const CAT_ICON: Record<string, string> = { Люди: 'user', природа: 'sprout', окружение: 'home', еда: 'bread', место: 'target', животные: 'cat-q', одежда: 'sparkle', событие: 'party', тело: 'heart', наречие: 'comet', эмоции: 'hearts' }
const fav = usePersisted('words_fav', false, v => typeof v === 'boolean')
const q = usePersisted('words_q', '', v => typeof v === 'string')
if (useRoute().query.q) q.value = String(useRoute().query.q) // ссылка с ?q= важнее запомненного поиска
const cat = usePersisted('words_cat', '', v => typeof v === 'string')
const picked = ref<Word | null>(null)
/** «Формы глаголов» и «Формы прилагательных» открываются прямо здесь, вместо таблицы слов, без перехода на другую страницу; поле поиска сверху ищет по формам (та же таблица, что на `/korean/forms`) */
const formsKind = usePersisted<FormsKind>('words_forms_kind', '', v => v === '' || v === 'verb' || v === 'adj')
const formsOn = computed(() => formsKind.value !== '')
const formsRows = computed(() => (formsOn.value ? filterConjugations(formsKind.value, q.value) : []))
/** Выбор темы, «Всех» или «Важного» всегда возвращает к таблице слов */
const topic = (c: string) => {
  cat.value = c
  picked.value = null
  formsKind.value = ''
}
/** Название кнопки и страницы с JSON-адресами и «Входящими» (пока рабочее) */
const API_NAME = 'API'
/** Страница «API» вместо таблицы слов: JSON-адреса для всех и «Входящие» (слова и материалы, присланные Claude по токену) только владельцу; слова вручную не добавляются */
const apiOn = usePersisted('words_inbox', false, v => typeof v === 'boolean')
/** Лист «Корневые слоги» вместо таблицы (кнопка среди тем), с печатной версией */
const sylOn = usePersisted('words_syl', false, v => typeof v === 'boolean')
/** «Картинки» вместо таблицы: библиотека картинок и ссылка на массовую загрузку, только владелец; `?view=images` открывает её сразу */
const imgOn = usePersisted('words_images', false, v => typeof v === 'boolean')
if (useRoute().query.view === 'images') imgOn.value = true
const canImages = computed(() => progress.unlocked && !progress.isGuest)
/** Слово или предложение открывается окном по центру; слово внутри окна открывает соседнее окно (`WordWindows.vue`) */
const windows = useWordWindows()
const showWord = (d: Word) => windows.open(d.n)
/** Строка открывает карточку слова целиком, а не только корейское слово и предложение; звёздочка и кнопки внутри работают сами */
const onRow = (e: MouseEvent, d: Word) => {
  if ((e.target as HTMLElement).closest('button, a, .mark-star')) return
  showWord(d)
}
/** Колонки «Настоящее / Прошедшее / Будущее» появляются, когда в `tenses.ts` есть слова */
const HAS_TENSES = Object.keys(TENSES).length > 0
const input = ref<HTMLInputElement>()


const qs = computed(() => parseQuery(q.value))
const pool = computed(() => D.filter(d => (!cat.value || d.c.includes(cat.value)) && (!fav.value || markedWords.value.has(d.k))))

const rows = computed(() => {
  if (picked.value) return [picked.value]
  if (!qs.value.length) return pool.value
  /** Слово, которое только встретилось в чужом примере, в список не идёт: «школа» не тянет за собой десять случайных слов. Нашлось бы иначе ничего, тогда показываем и такие. */
  const found = (strict: boolean) => pool.value.map(d => [score(d, qs.value, strict), d] as const).filter(x => x[0] > 0)
  const hits = found(true)
  return (hits.length ? hits : found(false))
    .sort((a, b) => b[0] - a[0] || a[1].n - b[1].n)
    .map(x => x[1])
})

/** Сначала видны первые 100 слов, остальные открываются кнопкой «Показать ещё». В разметке (и для поисковиков) остаются все слова. */
const PAGE = 100
const limit = ref(PAGE)
const more = () => (limit.value += PAGE)
watch([q, cat, fav, picked], () => (limit.value = PAGE))

const counter = computed(() => {
  if (picked.value) return 'Случайное слово'
  const shown = rows.value.length > limit.value ? `Показано ${limit.value} из ${rows.value.length}` : ''
  if (qs.value.length) return `Найдено: ${rows.value.length}` + (shown ? ` · ${shown}` : '')
  return (fav.value ? 'Важное: ' : cat.value ? `${CATN[cat.value]}: ` : 'Всего слов: ') + rows.value.length + (shown ? ` · ${shown}` : '')
})

const h = (text: string) => hl(text, picked.value ? [] : qs.value)

function clear() {
  q.value = ''
  picked.value = null
  input.value?.focus()
}
function random() {
  q.value = ''
  picked.value = D[Math.floor(Math.random() * D.length)]!
}
function onKey(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
    e.preventDefault()
    input.value?.focus()
  }
}

/* ---------- Подсказки в поиске: страница «поднимается», под полем частые и недавние запросы, пока печатаешь свои и слова ---------- */
const searches = useWordSearches()
/** историю ведёт только владелец: у гостя ничего не сохраняется (подсказки слов у него работают) */
const canRemember = computed(() => progress.unlocked && !progress.isGuest)
/** панель открыта с нажатия на поле и остаётся, пока не нажмёшь мимо или Esc (выбрал слово, а она не пропала) */
const panelOpen = ref(false)
const hiId = ref('')
const tableView = computed(() => !apiOn.value && !(imgOn.value && canImages.value) && !sylOn.value)
/** Заголовок и ссылки прячутся, пока ищешь: поле оказывается наверху, как в большом словаре */
const lifted = computed(() => tableView.value && (panelOpen.value || qs.value.length > 0))
const sections = computed(() => {
  if (!panelOpen.value || picked.value) return []
  const found = qs.value.length ? rows.value.slice(0, 8).map(d => ({ k: d.k, t: d.t })) : []
  /** однокоренные только к уверенному совпадению (слово или начало слова целиком), иначе подсказка была бы случайной */
  const top = rows.value[0]
  const near = top && qs.value.length === 1 && score(top, qs.value, true) >= 70 ? relatedWords(top).map(d => ({ k: d.k, t: d.t })) : []
  return buildSuggest(canRemember.value ? searches.items.value : [], q.value, found, near)
})
const flat = computed(() => sections.value.flatMap(s => s.items))
function pick(s: Suggest) {
  q.value = s.q
  picked.value = null
  input.value?.focus()
}
/** Нажатие на плитку: карточка слова (то же окно, что в таблице). Слова нет в словаре (убрали): просто ищем его */
const byKo = computed(() => new Map(D.map(d => [d.k, d] as const)))
function openCard(s: Suggest) {
  const d = byKo.value.get(s.k)
  if (!d) return pick(s)
  showWord(d)
}
function forget(s: Suggest) {
  searches.remove(s.q)
}
function onInputKey(e: KeyboardEvent) {
  const items = flat.value
  if (e.key === 'Escape') return ((panelOpen.value = false), void input.value?.blur())
  if (!items.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter')) return
  const at = items.findIndex(i => i.id === hiId.value)
  if (e.key === 'Enter') {
    if (at < 0) return void (panelOpen.value = false)
    e.preventDefault()
    return pick(items[at]!)
  }
  e.preventDefault()
  const next = e.key === 'ArrowDown' ? (at + 1) % items.length : (at <= 0 ? items.length - 1 : at - 1)
  hiId.value = items[next]!.id
}
watch([q, panelOpen], () => (hiId.value = ''))
/** нажали мимо поля, панели и окон слов: панель закрывается */
function closePanelOutside(e: MouseEvent) {
  if (!panelOpen.value) return
  /* путь берём из события: плитка, на которую нажали, к этому моменту уже могла исчезнуть из страницы */
  if (e.composedPath().some(n => (n as HTMLElement).matches?.('.sb, .wsg, .ww'))) return
  panelOpen.value = false
}

/** Запрос записывается, когда человек остановился на нём: не на каждой букве, и только если что-то нашлось */
let rememberTimer: ReturnType<typeof setTimeout> | undefined
function remember() {
  const text = q.value.trim()
  const top = rows.value[0]
  if (formsOn.value || !canRemember.value || !text || picked.value || !qs.value.length || !top) return
  searches.record(text, top.k, top.t.split(/[;,]/)[0]!.trim().slice(0, 60))
}
watch(q, () => {
  clearTimeout(rememberTimer)
  rememberTimer = setTimeout(remember, 1500)
})

onMounted(() => {
  searches.load()
  document.addEventListener('keydown', onKey)
  document.addEventListener('click', closePanelOutside)
})
onBeforeUnmount(() => {
  clearTimeout(rememberTimer)
  remember()
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('click', closePanelOutside)
})

</script>

<template>
  <div class="wrap words-page">
    <div class="wd-lift" :class="{ off: lifted }">
      <SectionHead id="words" :sub="progress.unlocked ? '' : `словарь корейского · ${D.length} слов`" :big="D.length" />
      <p v-if="!apiOn && !(imgOn && canImages)" class="wd-foot">
        <RouterLink to="/dict">Большой словарь: 52 тысячи слов →</RouterLink>
        <button type="button" class="wd-api inbox-btn" :aria-pressed="apiOn" title="JSON-адреса и входящие слова и материалы" @click="apiOn = true">{{ API_NAME }}</button>
      </p>
    </div>
    <section v-if="apiOn" class="api-page" :aria-label="API_NAME">
      <div class="api-actions">
        <button type="button" class="nw-add inbox-btn" :aria-pressed="apiOn" @click="apiOn = false">← К словарю</button>
        <a class="words-json" href="/words.json" target="_blank" rel="noopener" title="Весь словарь одним файлом, только чтение">словарь в JSON ↗</a>
        <a class="words-json" href="/api/public/grammar" target="_blank" rel="noopener" title="Пройденная грамматика одним файлом, только чтение">грамматика в JSON ↗</a>
        <a class="words-json" href="/api/public/sentences" target="_blank" rel="noopener" title="Все предложения с переводами одним файлом, только чтение">предложения в JSON ↗</a>
      </div>
      <InboxPanel v-if="progress.unlocked" />
    </section>
    <section v-else-if="imgOn && canImages" class="api-page" aria-label="Картинки">
      <ImagesTab>
        <template #back>
          <button type="button" class="im-back" @click="imgOn = false">← К словарю</button>
        </template>
      </ImagesTab>
    </section>
    <SyllableSheet v-else-if="sylOn" @back="sylOn = false" />
    <template v-else>
    <div class="searchbar">
      <div class="sb">
        <input
          ref="input"
          data-page-search
          v-model="q"
          type="text"
          autocomplete="off"
          placeholder="ем, есть, 먹다, мокта…"
          @input="picked = null"
          @focus="panelOpen = true"
          @click="panelOpen = true"
          @keydown="onInputKey"
        />
        <button title="Очистить" aria-label="Очистить" @click="clear">✕</button>
        <button title="Случайное слово" aria-label="Случайное слово" @click="random"><Icon name="dice" /></button>
      </div>
      <WordsSuggest v-if="sections.length && !formsOn" :sections="sections" :hi="hiId" :can-forget="canRemember" @pick="pick" @card="openCard" @forget="forget" @clear="searches.clear()" />
      <div class="meta">
        <span>{{ formsOn ? `Форм: ${formsRows.length}` : counter }}</span>
        <span>ищет по переводу, корейскому, чтению, примеру · <b>/</b> — фокус на поиск</span>
      </div>
      <div class="chips">
        <button class="chip" :class="{ on: !cat && !formsOn }" @click="topic('')"><Icon name="dict" /> Все</button>
        <button v-if="marked || fav" class="chip" :class="{ on: fav }" :aria-pressed="fav" title="Показать только слова со звёздочкой" @click="((fav = !fav), (picked = null), (formsKind = ''))"><Icon name="goldstar" /> Важное · {{ marked }}</button>
        <button v-if="progress.unlocked" type="button" class="chip" :class="{ on: formsKind === 'verb' }" :aria-pressed="formsKind === 'verb'" @click="((formsKind = 'verb'), (fav = false), (picked = null))"><Icon name="wrench" /> Формы глаголов</button>
        <button v-if="progress.unlocked" type="button" class="chip" :class="{ on: formsKind === 'adj' }" :aria-pressed="formsKind === 'adj'" @click="((formsKind = 'adj'), (fav = false), (picked = null))"><Icon name="wrench" /> Формы прилагательных</button>
        <button
          v-for="(name, c) in CATN"
          :key="c"
          class="chip"
          :class="{ on: cat === c && !formsOn }"
          @click="topic(c)"
        >
          <Icon :name="CAT_ICON[c] ?? 'star'" /> {{ name }}
        </button>
      </div>
    </div>

    <FormsPanel v-if="formsOn && progress.unlocked" :kind="formsKind" :query="q" />
    <template v-else>
    <h2 v-if="!qs.length && !fav && !picked" class="wd-topics-h">
      <RouterLink to="/korean/review" class="wd-topics-toggle" title="Повторение: выбери группу слов и повторяй только её"><span class="wd-topics-arrow" aria-hidden="true">▸</span>Закрепление по темам</RouterLink>
      <button type="button" class="wd-topics-toggle wd-syl-btn" title="Слоги-корни со словами из словаря, с печатной версией (PDF)" @click="sylOn = true"><Icon name="book" /> Корневые слоги</button>
      <button v-if="canImages" type="button" class="wd-topics-toggle wd-syl-btn" title="Библиотека картинок: загрузка, теги, описания" @click="imgOn = true"><Icon name="picture" /> Картинки</button>
    </h2>
    <div v-if="rows.length" class="tb" :class="{ 'tn-on': HAS_TENSES }">
      <div class="row h"><span>№</span><span>Корейский</span><template v-if="HAS_TENSES"><span>Настоящее</span><span>Прошедшее</span><span>Будущее</span></template><span>Чтение</span><span>Перевод</span><span>Предложение</span></div>
      <template v-for="(d, i) in rows" :key="d.n">
        <div v-show="i < limit" class="row" @click="onRow($event, d)">
          <span class="n"><MarkStar kind="w" :id="d.k" />{{ d.n }}</span>
          <span class="k"><button class="k-btn" type="button" title="Открыть слово" @click="showWord(d)" v-html="h(d.k)"></button></span>
          <template v-if="HAS_TENSES"><span v-for="(name, i) in TENSE_ORDER" :key="name" class="tn" :data-t="TENSE_NAMES[name]">{{ TENSES[d.k]?.f[i] }}</span></template>
          <span class="rd" v-html="h(d.r)"></span>
          <span class="tr"><span v-html="h(d.t)"></span><small v-if="EXTRA.has(d.k)" class="w-extra" title="Слово выше начального уровня: в игры, «Сегодня» и экзамен пока не попадает">дополнительно</small></span>
          <span class="se">
            <button class="se-btn" title="Разобрать предложение" @click="showWord(d)" v-html="h(d.s)"></button>
          </span>
        </div>
      </template>
    </div>
    <button v-if="rows.length > limit" type="button" class="words-more" @click="more">
      Показать ещё {{ Math.min(PAGE, rows.length - limit) }} <small>(осталось {{ rows.length - limit }})</small>
    </button>
    <div v-if="!rows.length" class="empty">
      <Cat :name="fav && !q ? 'read' : 'think'" />
      <template v-if="fav && !q">Звёздочек пока нет: нажми ☆ рядом со словом, и оно появится здесь.</template>
      <template v-else>Ничего не нашлось по «<span v-html="esc(q)"></span>».<br />Попробуй другое слово или русскую форму («ем» → «есть»).</template>
    </div>
    </template>
    </template>
    <WordWindows />
  </div>
</template>

<style>
/* вид страницы «Слова» (вариант 9: «Таблица, но красивая»): поле-таблетка, темы в стеклянной полосе, таблица в карточке с липкой шапкой */
.study .words-page .searchbar { padding-top: 6px; }
.study .words-page .sb { max-width: 760px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); box-shadow: var(--shadow); transition: border-color .2s, box-shadow .2s; }
.study .words-page .sb:focus-within { border-color: var(--accent); box-shadow: 0 0 0 4px rgba(214, 77, 169, .14), var(--shadow); }
.study .words-page .sb input { padding: 14px 8px 14px 26px; font-size: 17px; }
.study .words-page .sb button { border-left: 0; padding: 0 14px; font-size: 15px; color: var(--muted); }
.study .words-page .sb button:last-child { padding-right: 22px; }
.study .words-page .sb button:hover { background: rgba(143, 124, 240, .14); color: var(--pink); }
.study .words-page .meta { margin-top: 10px; padding: 0 8px; }
.study .words-page .chips { gap: 2px; margin-top: 14px; padding: 4px; border: 1px solid var(--line); border-radius: 18px; background: rgba(255, 255, 255, .6); }
.study .words-page .chips .chip { display: inline-flex; align-items: center; gap: 7px; border: 0; border-radius: 13px; background: transparent; white-space: nowrap; }
.study .words-page .chips .chip:hover { background: rgba(255, 255, 255, .85); }
.study .words-page .chips .chip.on { background: #fff; color: #b83a92; box-shadow: 0 4px 12px rgba(100, 87, 170, .15); }
.study .words-page .tb { margin-top: 18px; border: 1px solid var(--line); border-radius: 24px; background: var(--surface); box-shadow: var(--shadow); overflow: clip; }
.study .words-page .tb .row { align-items: center; padding: 11px 22px; border-bottom: 1px solid rgba(111, 105, 190, .1); cursor: pointer; }
.study .words-page .tb .row:nth-child(even):not(.h) { background: rgba(143, 124, 240, .045); }
.study .words-page .tb .row:not(.h):hover { background: rgba(214, 77, 169, .09); }
.study .words-page .tb .row.h { position: sticky; top: 64px; z-index: 2; padding-block: 13px; background: #f3edff; font-family: inherit; font-size: 11.5px; font-weight: 600; letter-spacing: .1em; cursor: default; }
.study .words-page .tb .row .k { font-size: 24px; font-weight: 600; }
.study .words-page .tb .row .tr { margin-top: 0; } /* cabinet.css даёт общему .tr отступ сверху, в таблице он сдвигал перевод вниз */
.study .words-page .tb .row .se { font-size: 14px; }
/* пока ищешь, заголовок и ссылки плавно уходят вверх, поле остаётся первым (как «hero» в большом словаре) */
.study .wd-lift { max-height: 360px; overflow: hidden; transition: max-height .45s cubic-bezier(.2, .8, .2, 1), opacity .3s ease; }
.study .wd-lift.off { max-height: 0; opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .study .wd-lift { transition: none; } }
/* корейское слово в списке нажимается и открывает окно слова (как предложение справа) */
.study .row .k .k-btn { padding: 0; font: inherit; color: inherit; text-align: left; background: none; border: 0; cursor: pointer; transition: color .15s; }
.study .row .k .k-btn:hover { color: var(--pink); }
/* пометка «дополнительно» у слов выше начального уровня (data/korean/study.ts) */
.study .row .tr .w-extra { display: inline-block; margin-left: 8px; padding: 1px 9px; border-radius: 99px; background: rgba(150, 130, 230, .14); color: var(--muted); font-size: 12px; font-weight: 600; white-space: nowrap; vertical-align: middle; }
/* кнопка и три ссылки в одну строку с ровными отступами, на узком экране переносятся */
.study .words-page .page-head .sub { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.study.sky .words-page .page-head { padding-right: 0; } /* число слов у самого края: справа резерв под кнопки сверху здесь не нужен */
.study .api-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin-top: 18px; }
.study .page-head .sub .words-json, .study .api-actions .words-json { display: inline-block; padding: 4px 14px; border-radius: 99px; background: linear-gradient(100deg, #ffe0f5, #ece5ff); color: #d64da9 !important; font-size: 14px; font-weight: 700; text-decoration: none; transition: filter .2s; }
.study .page-head .title-row .nw-add, .study .page-head .sub .nw-add, .study .api-actions .nw-add { padding: 4px 14px; opacity: 1; font-size: 14px; color: #fff !important; border: 0; border-radius: 99px; background: linear-gradient(100deg, #e86bc0, #d64da9); color: #fff !important; font: inherit; font-weight: 700; cursor: pointer; transition: filter .2s; }
.study .page-head .title-row .nw-add:hover, .study .page-head .sub .nw-add:hover, .study .api-actions .nw-add:hover { filter: brightness(1.06); }
.study .page-head .title-row .inbox-btn, .study .page-head .sub .inbox-btn { background: linear-gradient(100deg, #8f7cf0, #6c5bd6); }
.study .page-head .sub .words-json:hover, .study .api-actions .words-json:hover { filter: brightness(.97); }
/* Кнопка «Показать ещё» под списком слов */
.words-more { display: block; margin: 18px auto 6px; padding: 12px 28px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--pink); font: inherit; font-weight: 700; cursor: pointer; transition: border-color .2s, background .2s; }
.words-more small { color: var(--muted); font-weight: 500; }
.words-more:hover { border-color: var(--pink); background: #fff; }
.study .wd-topics-h { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 22px 0 10px; font-size: 18px; font-weight: 700; }
.study .wd-topics-toggle { display: inline-flex; align-items: center; gap: 8px; padding: 9px 20px; font: inherit; font-size: 15px; font-weight: 700; color: #fff; text-decoration: none; background: linear-gradient(100deg, #e86bc0, #d64da9); border: 0; border-radius: 99px; box-shadow: 0 6px 16px rgba(214, 77, 169, .3); cursor: pointer; }
.study .wd-topics-toggle:hover { filter: brightness(1.06); }
.study .wd-topics-toggle.wd-syl-btn { background: linear-gradient(100deg, #8f7cf0, #6c5bd6); box-shadow: 0 6px 16px rgba(108, 91, 214, .3); }
/* внизу страницы: ссылка на большой словарь и «API» мелким шрифтом */
.study .wd-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 18px; margin: 4px 0 14px; font-size: 12.5px; color: var(--muted); }
.study .wd-foot a, .study .wd-foot .wd-api { padding: 0; font: inherit; font-size: 12.5px; color: var(--muted); text-decoration: underline; text-underline-offset: 3px; background: none; border: 0; cursor: pointer; }
.study .wd-foot a:hover, .study .wd-foot .wd-api:hover { color: var(--ink); }
</style>
