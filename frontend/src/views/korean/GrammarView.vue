<script setup lang="ts">
import Icon from '@/components/Icon.vue'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import SectionHead from '@/components/korean/SectionHead.vue'
import GrammarShelf from '@/components/korean/GrammarShelf.vue'
import GrammarColumns from '@/components/korean/GrammarColumns.vue'
import GrammarAsk from '@/components/korean/GrammarAsk.vue'
import GrammarTabsEditor from '@/components/korean/GrammarTabsEditor.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import { useQueryParam } from '@/composables/useQueryParam'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { G, RULES_COUNT, SECS, tabOf } from '@/data/korean/grammar'
import { bookKey, plain as plainName } from '@/lib/grammarView'
import { F } from '@/data/korean/render'
import { COURSE } from '@/data/korean/course'
import { grammarTagOf } from '@/lib/grammarTags'
import { useImagesStore } from '@/stores/images'
import { useProgressStore } from '@/stores/progress'
import { useSiteImagesStore } from '@/stores/siteImages'
import { usePersisted } from '@/composables/usePersisted'

/** Библиотека картинок (бывшая вкладка кабинета «Картинки»): грузится, только когда её открыли */
const ImagesTab = defineAsyncComponent(() => import('@/components/cabinet/ImagesTab.vue'))
const GrammarPicsWindow = defineAsyncComponent(() => import('@/components/korean/GrammarPicsWindow.vue'))

/** Вид страницы: карточки (как было), книжная полка, колонки как в Finder, диалог «Что хочешь сказать?». В адресе `?view=`, плитки остаются в разметке для поисковиков. */
const VIEWS = [
  { id: 'cards', label: 'Карточки' },
  { id: 'list', label: 'Списком, по строкам' },
  { id: 'shelf', label: 'Книжная полка' },
  { id: 'columns', label: 'Колонки, как в Finder' },
  { id: 'ask', label: '«Что хочешь сказать?»' },
] as const
const view = useQueryParam<(typeof VIEWS)[number]['id']>('view', 'cards', VIEWS.map(v => v.id))
const sec = usePersisted('grammar_sec', '', v => typeof v === 'string')
const progress = useProgressStore()
const siteImages = useSiteImagesStore()
/** «пройдено» одно для всего сайта: `st: 'ok'` в данных (`grammar.ts`) */
const isOk = (g: { id: string; st: string }) => g.st === 'ok'
/** Вкладка 0: свои карточки (без номера урока: с Лерой и сам, книга 1A); 3: то же по книге 1B; 4: по книге 2A; 1 и 2: карточки уроков видеокурса */
const PARTS = [
  { id: 0, label: '1A', sub: 'С Лерой и свои' },
  { id: 3, label: '1B', sub: 'Книга 1B · 9–16' },
  { id: 4, label: '2A', sub: 'Книга 2A' },
  { id: 1, label: 'Часть 1', sub: 'Видеокурс · уроки 1–30' },
  { id: 2, label: 'Часть 2', sub: 'Видеокурс · 13 уроков' },
] as const
/** Свои вкладки (0, 3 и 4) видны только по токену; части 1 и 2 открыты всем */
const isOwnTab = (n: number) => n === 0 || n === 3 || n === 4
const availableParts = computed(() => PARTS.filter(p => !isOwnTab(p.id) || progress.unlocked))
/** Вкладки, которые владелец скрыл в режиме редактирования (кнопка «Вкладки»). Хранится в этом браузере; читается после оживления страницы, чтобы разметка с сервера совпала. */
const HIDDEN_KEY = 'grammar_hidden_tabs'
const hiddenTabs = ref<number[]>([])
const tabsOpen = ref(false)
onMounted(() => {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    if (Array.isArray(v)) hiddenTabs.value = v.filter((n): n is number => typeof n === 'number')
  } catch { /* хранилища нет: показываем все вкладки */ }
})
function setHiddenTabs(ids: number[]) {
  hiddenTabs.value = ids
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids)) } catch { /* без запоминания */ }
}
/** Видимые вкладки: скрытые убраны, но хотя бы одна всегда остаётся */
const parts = computed(() => {
  const vis = availableParts.value.filter(p => !hiddenTabs.value.includes(p.id))
  return vis.length ? vis : availableParts.value
})
/** Карточка из книги 1B («1B 9-1 ②»): лежит во вкладке «1B», а не среди «Моих карточек» */
const isBook1B = (g: { bk?: string }) => !!g.bk?.startsWith('1B ')
/** Карточка из книги 2A («2A 1-1 ①»): своя вкладка «2A» */
const isBook2A = (g: { bk?: string }) => !!g.bk?.startsWith('2A ')
/** Вкладка карточки: 3 для книги 1B, 4 для книги 2A, иначе по уроку (`tabOf`) */
const viewTab = (g: (typeof G)[number]): 0 | 1 | 2 | 3 | 4 => (isBook1B(g) ? 3 : isBook2A(g) ? 4 : tabOf(g))
/** Иконки вкладок-тем (имена из src/lib/icons.ts) */
const SEC_ICON: Record<string, string> = {
  'Быть и отрицание': 'check', 'Частицы': 'puzzle', 'Место и направление': 'target', 'Глаголы и просьбы': 'pencil', 'Указатели и вопросы': 'question',
  'Вежливость': 'heart', 'Произношение': 'speech', 'Числительные': 'chart', 'Время': 'clock', 'Желание и предложение': 'star', 'Связки': 'arrows',
}
const part = usePersisted<0 | 1 | 2 | 3 | 4>('grammar_tab', 0, v => v === 0 || v === 1 || v === 2 || v === 3 || v === 4)
/** Открытая вкладка: без токена «Мои карточки» недоступны, показываем часть 1 */
const cur = computed<0 | 1 | 2 | 3 | 4>(() => {
  const want = isOwnTab(part.value) && !progress.unlocked ? 1 : part.value
  return parts.value.some(p => p.id === want) ? want : parts.value[0]!.id
})
/** Пройденные карточки части 1 показываются и во «Мои карточки» (там без видео, только фото) */
/** Урочные карточки, у которых есть своя карточка владельца на ту же тему: во «Мои карточки» они не дублируются (past и past_i → past_my: их содержание собрано в ней, решение владельца 2026-11-10) */
const OWN_TWIN = new Set(['past', 'past_i'])
const inTab = (g: (typeof G)[number], n: number) => viewTab(g) === n || (n === 0 && viewTab(g) === 1 && g.st === 'ok' && !OWN_TWIN.has(g.id))
const q = ref('')
/** «Картинки» вместо карточек: библиотека картинок, только владелец; `?view=images` открывает её сразу */
const imgOn = usePersisted('grammar_images', false, v => typeof v === 'boolean')
if (useRoute().query.view === 'images') imgOn.value = true
const canImages = computed(() => progress.unlocked && !progress.isGuest)
/** Картинки библиотеки с тегом грамматики карточки: на плашке «Фото» их число, по нажатию окно со всеми (владелец) */
const images = useImagesStore()
const picsByTag = computed(() => {
  const m = new Map<string, number>()
  for (const it of images.items) for (const t of it.tags) m.set(t, (m.get(t) ?? 0) + 1)
  return m
})
const picsCount = (g: (typeof G)[number]) => picsByTag.value.get(grammarTagOf(g.ko)) ?? 0
const picsCard = ref<(typeof G)[number] | null>(null)
onMounted(() => {
  if (canImages.value) void images.load().catch(() => undefined)
})
onBeforeUnmount(() => images.release())
/** Библиотека открыта (и доступна): карточки и вкладки скрыты */
const imgShown = computed(() => imgOn.value && canImages.value)
/** Галочка «пройдено» справа от вкладок: по умолчанию включена, то есть показываются только пройденные карточки (решение владельца 2026-11-20). */
const onlyDone = usePersisted('grammar_passed', true, v => typeof v === 'boolean')
/** Только то, что впереди: карточки-заглушки (`ahead`) тем, которые ещё не проходили. */
const onlyAhead = usePersisted('grammar_ahead', false, v => typeof v === 'boolean')
/** Сколько карточек видно во вкладке с учётом галочки «пройдено» (поиск и раздел не считаются). */
const partCount = (n: number) => G.filter(g => inTab(g, n) && (!onlyDone.value || onlyAhead.value || isOk(g))).length
/** Место в книге: «6-2 ③» — 1A, «1B 6-2 ③» — 1B, «2A 1-1 ①» — 2A. Порядок: сначала 1A, потом 1B; в каждой книге по единицам, урокам и пунктам. */
const BOOK_RE = /^(?:(1B|2A) )?(\d+)-(\d+) ([①②③④])$/
/** Подпись на карточке: «1A · 6-2 ③» (без указания книга 1A). */
const bookLabel = (bk: string) => { const m = BOOK_RE.exec(bk); return m ? `${m[1] ?? '1A'} · ${m[2]}-${m[3]} ${m[4]}` : bk }

const list = computed(() => {
  const w = q.value.trim().toLowerCase()
  return [...G].sort((a, b) => (bookKey(a) === bookKey(b) ? 0 : bookKey(a) < bookKey(b) ? -1 : 1)).filter(g =>
    (progress.unlocked || viewTab(g) === 1 || viewTab(g) === 2) &&
    (!sec.value || g.s === sec.value) &&
    (!onlyDone.value || onlyAhead.value || isOk(g)) &&
    (!onlyAhead.value || !!g.ahead) &&
    (!w || [g.ko, g.ru, g.d, g.s, g.l ?? ''].some(x => x.toLowerCase().includes(w))))
})
/** Карточки выбранной вкладки. В разметку попадают все вкладки (скрытые через v-show): поисковики видят все карточки, а не одну вкладку. */
const shown = computed(() => list.value.filter(g => inTab(g, cur.value)))
const { open } = useGrammarModal()
const route = useRoute()
/** /korean/grammar?g=ayo сразу открывает карточку */
onMounted(() => {
  const g = String(route.query.g ?? '')
  const card = G.find(x => x.id === g)
  if (card && (progress.unlocked || viewTab(card) === 1 || viewTab(card) === 2)) {
    part.value = viewTab(card)
    open(g, false)
  }
})
</script>

<template>
  <div class="wrap grammar-page">
    <SectionHead id="grammar" :big="RULES_COUNT" />
    <div v-if="!imgShown" class="chips">
      <button class="chip" :class="{ on: !sec }" @click="sec = ''"><Icon name="grammar" /> Все</button>
      <button v-for="s in SECS" :key="s" class="chip" :class="{ on: sec === s }" @click="sec = s"><Icon :name="SEC_ICON[s] ?? 'star'" /> {{ s }}</button>
    </div>
    <p v-if="!imgShown" class="gcourse">
      Видеоуроки части 1 (уроки 1–30) и части 2 принадлежат каналу
      <a :href="COURSE.channel" target="_blank" rel="noopener">{{ COURSE.teacher }} · {{ COURSE.name }}</a>:
      корейский с носителем языка, к каждому уроку есть материалы, их можно скачать бесплатно.
      <a :href="COURSE.telegram" target="_blank" rel="noopener">Telegram</a> ·
      <a :href="COURSE.instagram" target="_blank" rel="noopener">Instagram</a>
    </p>
    <div v-if="!imgShown" class="gsearch">
      <div class="sb">
        <input data-page-search v-model="q" type="text" autocomplete="off" placeholder="Найти правило: 은/는, прошедшее, урок 12…" />
        <button v-if="q" title="Очистить" aria-label="Очистить" @click="q = ''">✕</button>
      </div>
      <button v-if="canImages" type="button" class="gparts-pics" :aria-pressed="imgShown" title="Библиотека картинок: загрузка, теги, описания" @click="imgOn = true">Картинки</button>
      <label v-if="progress.unlocked" class="gdone"><input v-model="onlyAhead" type="checkbox" /> что впереди</label>
    </div>
    <section v-if="imgShown" class="gparts-lib" aria-label="Картинки">
      <ImagesTab>
        <template #back>
          <button type="button" class="im-back" @click="imgOn = false">← К карточкам</button>
        </template>
      </ImagesTab>
    </section>
    <template v-else>
    <p v-if="cur === 3" class="gcourse">
      Книга 서울대 한국어+ 1B охватывает разделы 9–16. Чтобы увидеть все темы, сними галочку «пройдено».
    </p>
    <p v-if="cur === 4" class="gcourse">
      Книга 서울대 한국어+ 2A: темы, которые Лера даёт по ней. Карточка появляется после материалов урока; галочка «пройдено» справа скрывает ещё не пройденное: сними её, чтобы увидеть всю книгу.
    </p>
    <p v-if="cur === 0" class="gcourse">
      Здесь правила, которые разбирали с Лерой по учебнику 서울대 한국어+, и свои карточки. Сюда же попадают пройденные карточки видеокурса (часть 1): здесь у них только фото, без видео; само видео осталось в «Части 1».
    </p>
    <div class="gparts" role="tablist">
      <button v-for="p in parts" :key="p.id" role="tab" :aria-selected="cur === p.id" class="gpart" :class="{ on: cur === p.id }" @click="part = p.id">
        <b>{{ p.label }}</b><small>{{ p.sub }} · {{ partCount(p.id) }} карточек</small>
      </button>
      <button v-if="siteImages.editMode" type="button" class="gparts-edit" title="Выбрать, какие вкладки показывать" @click="tabsOpen = true">⚙︎ Вкладки</button>
      <label class="gdone gparts-done" title="Показывать только пройденные карточки"><input v-model="onlyDone" type="checkbox" /> пройдено</label>
      <UiSelect v-model="view" size="sm" class="gview" aria-label="Вид страницы" title="Вид страницы">
        <option v-for="v in VIEWS" :key="v.id" :value="v.id">{{ v.label }}</option>
      </UiSelect>
    </div>
    <div v-if="cur === 0 || cur === 3" class="gbook" role="note">
      <div class="gbook-head">
        <span class="gbook-star" aria-hidden="true">✳︎</span>
        <div v-if="cur === 0" class="gbook-text">
          <b>Книга 서울대 한국어+ 1A пройдена</b>
          <small>Все темы книги разобраны с Лерой и закреплены</small>
        </div>
        <div v-else class="gbook-text">
          <b>Начало книги 서울대 한국어+ 1B</b>
          <small>Первый урок с Лерой · 9-1 · 병원</small>
        </div>
        <NuxtLink class="gbook-link" :to="cur === 3 ? '/korean/book-plan?book=1B' : '/korean/book-plan'">График уроков →</NuxtLink>
        <span v-if="cur === 0" class="gbook-date" aria-label="Дата: 26 декабря 2026">26.12.2026</span>
        <span v-else class="gbook-date" aria-label="Начало занятий 2 января 2027">02.01.2027</span>
      </div>
    </div>
    <p v-if="!shown.length" class="gempty">Ничего не найдено.</p>
    <GrammarShelf v-if="view === 'shelf'" :cards="shown" :no-book-label="cur === 0 ? 'Мои карточки · Книга 1A' : 'Карточки уроков'" @open="id => open(id, cur === 0 || cur === 3 || cur === 4)" />
    <ol v-else-if="view === 'list'" class="glist">
      <li v-for="(g, i) in shown" :key="g.id">
        <button type="button" class="glr" @click="open(g.id, cur === 0 || cur === 3 || cur === 4)">
          <span class="gn">{{ i + 1 }}</span>
          <span class="gk" v-html="F(g.ko)"></span>
          <span class="gt">{{ g.ru }}</span>
          <span class="pill" :class="isOk(g) ? 's' : 'n'">{{ isOk(g) ? 'пройдено' : g.ahead ? 'впереди' : 'ещё рано' }}</span>
        </button>
      </li>
    </ol>
    <GrammarColumns v-else-if="view === 'columns'" :cards="shown" @open="id => open(id, cur === 0 || cur === 3 || cur === 4)" />
    <GrammarAsk v-else-if="view === 'ask'" :cards="shown" @open="id => open(id, cur === 0 || cur === 3 || cur === 4)" />
    <div v-show="view === 'cards'" class="gg">
      <button v-for="g in list" v-show="inTab(g, cur)" :key="g.id" class="gc" @click="open(g.id, cur === 0 || cur === 3 || cur === 4)">
        <h3 v-html="F(g.ko)"></h3>
        <div class="rn">{{ g.ru }}</div>
        <div class="d">{{ g.d }}</div>
        <div class="ft">
          <span class="pill">{{ g.s }}</span>
          <!-- во «Мои карточки» подпись урока не пишется: вкладка владельца не про видеокурс -->
          <span v-if="g.l && cur !== 0 && cur !== 3 && cur !== 4" class="pill l">{{ g.l }}</span>
          <span v-if="g.bk && (cur === 0 || cur === 3 || cur === 4)" class="pill l" title="Место в учебнике 서울대 한국어+ 문법 설명: книга, единица-урок и номер пункта">Книга {{ bookLabel(g.bk) }}</span>
          <span class="pill" :class="isOk(g) ? 's' : 'n'">{{ isOk(g) ? 'пройдено' : g.ahead ? 'впереди' : 'ещё рано' }}</span>
          <span v-if="picsCount(g)" class="pill ph" role="button" tabindex="0" title="Показать все картинки с тегом этой грамматики" @click.stop="picsCard = g" @keydown.enter.stop.prevent="picsCard = g">Фото {{ picsCount(g) }}</span>
        </div>
      </button>
    </div>
    </template>
    <GrammarPicsWindow v-if="picsCard" open :title="plainName(picsCard.ko)" :ru="picsCard.ru" :tag="grammarTagOf(picsCard.ko)" @close="picsCard = null" />
    <GrammarTabsEditor :open="tabsOpen" :items="availableParts" :hidden="hiddenTabs" @update:hidden="setHiddenTabs" @close="tabsOpen = false" />
  </div>
</template>

<style scoped>
.gsearch { display: flex; align-items: center; gap: 16px; margin: 16px 0 0; flex-wrap: wrap; }
.gsearch .sb { flex: 1 1 260px; }
.gdone { display: flex; align-items: center; gap: 8px; margin-left: auto; font-size: 14px; color: var(--muted); cursor: pointer; white-space: nowrap; }
.gcourse { margin: 14px 0 0; font-size: 14px; line-height: 1.5; color: var(--muted); }
.gcourse a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.gparts { display: flex; gap: 8px; margin: 14px 0 0; flex-wrap: wrap; align-items: center; }
.gview { min-width: 0; width: 210px; }
.gparts-edit { padding: 6px 12px; font: inherit; font-size: 13px; color: var(--muted); background: var(--surface); border: 1px dashed var(--line); border-radius: 99px; cursor: pointer; }
.gparts-edit:hover { border-color: var(--gold); }
.gparts-pics { padding: 8px 16px; font: inherit; font-size: 14px; font-weight: 600; color: var(--muted); background: rgba(255, 255, 255, .75); border: 1px solid var(--line); border-radius: 99px; cursor: pointer; }
.gparts-pics:hover { border-color: var(--gold); }
.gparts-pics[aria-pressed="true"] { color: var(--ink); border-color: var(--gold); background: var(--gold-soft); }
.gpart { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); color: inherit; font: inherit; cursor: pointer; text-align: left; }
.gpart small { color: var(--muted); font-size: 12.5px; }
.gpart.on { border-color: var(--gold); background: var(--gold-soft); }
.glist { list-style: none; margin: 16px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.glr { width: 100%; display: flex; align-items: center; gap: 14px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.glr:hover { border-color: var(--gold); background: var(--gold-soft); }
.glr .gn { flex: none; min-width: 2ch; color: var(--muted); font-size: 13px; text-align: right; }
.glr .gk { flex: none; font-weight: 700; }
.glr .gt { flex: 1; min-width: 0; color: var(--muted); font-size: 14px; }
.gempty { color: var(--muted); margin: 20px 0 0; }
.gbook-head { display: flex; align-items: center; gap: 14px; }
.gbook { margin: 16px 0 0; padding: 14px 18px; border: 1px solid rgba(214, 77, 169, .25); border-radius: 18px; background: linear-gradient(100deg, rgba(255, 224, 240, .85), rgba(222, 236, 255, .85)); }
.gbook-star { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: rgba(255, 255, 255, .8); color: var(--pink, #d64da9); font-size: 20px; }
.gbook-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.gbook-text b { font-size: 16px; font-weight: 700; }
.gbook-text small { color: var(--muted); font-size: 13px; }
.gbook-link { flex: none; color: #5b7fe0; font-size: 13.5px; font-weight: 600; text-decoration: none; }
.gbook-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.gbook-date { flex: none; padding: 6px 14px; border-radius: 99px; background: rgba(255, 255, 255, .85); color: var(--pink, #d64da9); font-weight: 700; font-size: 14px; letter-spacing: .02em; }
@media (max-width: 640px) { .gbook-date { display: none; } .gbook-head { flex-wrap: wrap; } }
.pill.ph { cursor: pointer; color: #fff; background: var(--pink, #d64da9); border-color: transparent; }
.pill.ph:hover { opacity: .85; }
</style>

<style>
/* ===== «Грамматика»: Юна справа вверху (двигай здесь) ===== */
.study .grammar-page { position: relative; }
.study-shell.sky .study-main .wrap.grammar-page { background: none; backdrop-filter: none; -webkit-backdrop-filter: none; }
.study .gr-banner { --h: 400px; --right: 0px; --top: 0px;
  position: absolute; z-index: 0; top: var(--top); right: var(--right); height: var(--h); width: auto; max-width: 70%; object-fit: contain; object-position: right top;
  pointer-events: none; user-select: none; }
.study .grammar-page > :not(.gr-banner) { position: relative; z-index: 1; }
.study .grammar-page > .page-head { border-bottom-color: transparent; }
/* число правил уходит влево от лица Юны */
.study .grammar-page > .page-head { padding-right: 59%; align-items: center; }
.study .grammar-page > .page-head .big { color: var(--pink); }
.study .grammar-page .gdone { padding: 8px 14px; background: rgba(255, 255, 255, .75); border-radius: 99px; }
/* галочка «пройдено» справа от вкладок: маленькая, без плотной подложки */
.study .grammar-page .gparts-done { align-self: center; padding: 3px 10px; gap: 6px; font-size: 13px; background: rgba(255, 255, 255, .45); }
.gdone input[type='checkbox'] { appearance: none; -webkit-appearance: none; flex: none; width: 16px; height: 16px; margin: 0; border: 1.5px solid var(--accent); border-radius: 5px; background: var(--surface); cursor: pointer; display: grid; place-content: center; }
/* свой вид галочки: родной на тёмной системной теме рисуется чёрным, даже когда сайт светлый */
.gdone input[type='checkbox']:checked { background: var(--accent); }
.gdone input[type='checkbox']:checked::after { content: ''; width: 4px; height: 8px; border: solid #fff; border-width: 0 2px 2px 0; transform: translateY(-1px) rotate(45deg); }
.gdone input[type='checkbox']:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
/* чипы и текст не заходят под Юну */
.study .grammar-page > .chips, .study .grammar-page > .gcourse { max-width: 58%; }
@media (max-width: 900px) {
  .study .gr-banner { position: static; display: block; max-width: 100%; height: auto; margin: 0 0 10px auto; }
  .study .grammar-page > .chips, .study .grammar-page > .gcourse { max-width: none; }
  .study .grammar-page > .page-head { padding-right: 0; }
}
</style>
