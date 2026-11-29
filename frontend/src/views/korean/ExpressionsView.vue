<script setup lang="ts">
import { computed, ref } from 'vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { usePersisted } from '@/composables/usePersisted'
import { EXPR_GROUPS, needMet, type Expr } from '@/data/korean/expressions'
import { G } from '@/data/korean/grammar'
import { D } from '@/data/korean/words'

/**
 * «Выражения» (Справочник): устойчивые сочетания вокруг одного слова.
 * Галочка «только пройденное» включена при каждом открытии страницы: сочетания, которым нужна ещё не пройденная грамматика
 * (`need` в `data/korean/expressions.ts`), скрыты и открываются сами, когда карточка получает `st: 'ok'`. Снятая галочка показывает и их, с пометкой темы.
 */
const onlyPassed = ref(true)
const q = usePersisted('expr_q', '', v => typeof v === 'string')
const passed = computed(() => new Set(G.filter(g => g.st === 'ok').map(g => g.id)))

/** Название темы для пометки «впереди»: карточка из grammar.ts или запасное имя, если такой карточки ещё нет. */
const NEED_NAME: Record<string, string> = { myeon: '-(으)면 «если»', jida: '-아/어지다 «становиться»' }
const needNames = (x: Expr) =>
  (x.need ?? [])
    .filter(id => !passed.value.has(id))
    .map(id => G.find(g => g.id === id)?.ko ?? NEED_NAME[id] ?? id)
    .join(', ')

/** Чтение слова-ядра из словаря платформы (если слово там есть). */
const readings = new Map(D.map(d => [d.k, d.r]))

/** Как строится выражение: по частице после слова-ядра (подсказка, на что смотреть). */
function pattern(core: string, x: Expr): string {
  const ko = x.ko.replace(/^이\/가 /, '')
  const i = ko.indexOf(core)
  if (i < 0) return 'сочетание'
  const rest = ko.slice(i + core.length)
  if (/^[이가]/.test(rest)) return 'слово + 이/가'
  if (/^[을를]/.test(rest)) return 'слово + 을/를 + глагол'
  if (/^에[^서]|^에$/.test(rest)) return 'слово + 에'
  return 'готовое сочетание'
}

/** Разбиение текста на куски: слово-ядро выделяется цветом в выражении и в примере. */
function parts(text: string, core: string): { t: string; hit: boolean }[] {
  const out: { t: string; hit: boolean }[] = []
  text.split(core).forEach((chunk, i) => {
    if (i) out.push({ t: core, hit: true })
    if (chunk) out.push({ t: chunk, hit: false })
  })
  return out
}

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е')
const groups = computed(() => {
  const term = norm(q.value.trim())
  return EXPR_GROUPS.map((g, i) => {
    const all = g.items.filter(x => !term || [g.ko, g.ru, x.ko, x.ru, x.ex[0], x.ex[1]].some(s => norm(s).includes(term)))
    const open = all.filter(x => needMet(x, passed.value))
    return { ...g, tone: i % 6, shown: onlyPassed.value ? open : all, open: open.length, all: all.length, reading: readings.get(g.ko) ?? '' }
  }).filter(g => g.shown.length)
})
const totalAll = EXPR_GROUPS.reduce((n, g) => n + g.items.length, 0)
const totalOpen = computed(() => EXPR_GROUPS.reduce((n, g) => n + g.items.filter(x => needMet(x, passed.value)).length, 0))
const later = computed(() => totalAll - totalOpen.value)
const pct = computed(() => Math.round((totalOpen.value / totalAll) * 100))

const openAll = ref<boolean | null>(null)
const isOpen = (i: number) => (q.value.trim() ? true : openAll.value ?? i === 0)
const jump = (ko: string) => {
  q.value = ''
  openAll.value = null
  document.getElementById(`expr-${ko}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const el = document.getElementById(`expr-${ko}`) as HTMLDetailsElement | null
  if (el) el.open = true
}
</script>

<template>
  <div class="wrap expr-page">
    <SectionHead id="expressions" />

    <div class="ex-hero">
      <div class="ex-stat"><b>{{ EXPR_GROUPS.length }}</b><span>слов-ядер</span></div>
      <div class="ex-stat"><b>{{ totalAll }}</b><span>выражений</span></div>
      <div class="ex-stat wide">
        <b>{{ totalOpen }} <small>открыто</small></b>
        <i class="ex-prog" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100" aria-label="Сколько выражений открыто"><u :style="{ width: pct + '%' }"></u></i>
        <span>{{ later }} откроются, когда будет пройдена нужная грамматика</span>
      </div>
    </div>

    <p class="ex-how">
      Здесь одно слово и его устойчивые сочетания: так учат корейский быстрее, чем отдельные слова. У каждого сочетания есть значение и пример. Розовым выделено слово-ядро, на карточке видно, по какой схеме построено выражение.
    </p>

    <div class="ex-index" aria-label="Слова-ядра">
      <button v-for="g in EXPR_GROUPS" :key="g.ko" type="button" class="ex-chip" @click="jump(g.ko)"><span class="ko">{{ g.ko }}</span><small>{{ g.ru }}</small></button>
    </div>

    <div class="ex-bar">
      <input v-model="q" class="ex-q" type="search" placeholder="Найти: слово, выражение или перевод" aria-label="Поиск по выражениям" />
      <label class="ex-chk"><input v-model="onlyPassed" type="checkbox" /> только пройденное</label>
      <button type="button" class="ex-toggle" @click="openAll = !(openAll ?? false)">{{ openAll ? 'Свернуть всё' : 'Раскрыть всё' }}</button>
    </div>

    <p v-if="!groups.length" class="ex-none">Ничего не нашлось. Попробуй другое слово.</p>
    <details v-for="(g, i) in groups" :id="`expr-${g.ko}`" :key="g.ko" class="ex-group" :class="`t${g.tone}`" :open="isOpen(i)">
      <summary>
        <span class="ex-core ko">{{ g.ko }}</span>
        <span class="ex-meta">
          <b>{{ g.ru }}</b>
          <small v-if="g.reading">чтение: {{ g.reading }}</small>
        </span>
        <span class="ex-n">{{ g.open }} из {{ g.all }}</span>
      </summary>
      <div class="ex-grid">
        <article v-for="x in g.shown" :key="x.ko" class="ex-card" :class="{ later: !needMet(x, passed) }">
          <header>
            <b class="ko"><template v-for="(p, k) in parts(x.ko, g.ko)" :key="k"><mark v-if="p.hit">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template></b>
            <small class="ex-pat">{{ pattern(g.ko, x) }}</small>
          </header>
          <p class="ex-mean">{{ x.ru }}</p>
          <div class="ex-sample">
            <p class="ko"><template v-for="(p, k) in parts(x.ex[0], g.ko)" :key="k"><mark v-if="p.hit">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template></p>
            <p class="ex-ru">{{ x.ex[1] }}</p>
          </div>
          <div v-for="m in (x.more ?? []).filter(m => m.need.every(id => passed.has(id)))" :key="m.ex[0]" class="ex-sample more">
            <p class="ko"><template v-for="(p, k) in parts(m.ex[0], g.ko)" :key="k"><mark v-if="p.hit">{{ p.t }}</mark><template v-else>{{ p.t }}</template></template></p>
            <p class="ex-ru">{{ m.ex[1] }}</p>
          </div>
          <small v-if="!needMet(x, passed)" class="ex-need" title="Откроется, когда эта тема будет пройдена">впереди: {{ needNames(x) }}</small>
        </article>
      </div>
    </details>
  </div>
</template>

<style>
.expr-page .ex-hero { display: grid; grid-template-columns: 130px 130px minmax(0, 1fr); gap: 12px; margin: 20px 0 14px; }
.expr-page .ex-stat { display: flex; flex-direction: column; justify-content: center; gap: 4px; padding: 14px 18px; border-radius: 18px; background: var(--surface); border: 1px solid var(--line); }
.expr-page .ex-stat b { font-size: 30px; line-height: 1; font-weight: 700; }
.expr-page .ex-stat b small { font-size: 14px; font-weight: 600; color: var(--muted); }
.expr-page .ex-stat > span { font-size: 13px; color: var(--muted); }
.expr-page .ex-prog { display: block; width: 100%; height: 8px; border-radius: 99px; background: rgba(150, 130, 230, .16); overflow: hidden; }
.expr-page .ex-prog u { display: block; height: 100%; background: linear-gradient(90deg, #f29ac9, #8fb8f5); border-radius: inherit; text-decoration: none; }
.expr-page .ex-how { margin: 0 0 14px; max-width: 760px; font-size: 15px; line-height: 1.55; color: var(--muted); }
.expr-page .ex-index { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
.expr-page .ex-chip { display: inline-flex; align-items: baseline; gap: 6px; padding: 6px 13px; font: inherit; color: var(--ink); background: rgba(255, 255, 255, .7); border: 1px solid var(--line); border-radius: 99px; cursor: pointer; transition: border-color .15s, transform .15s; }
.expr-page .ex-chip:hover { border-color: #d64da9; transform: translateY(-1px); }
.expr-page .ex-chip .ko { font-weight: 700; }
.expr-page .ex-chip small { font-size: 12px; color: var(--muted); }
.expr-page .ex-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin: 0 0 16px; }
.expr-page .ex-q { flex: 1 1 260px; max-width: 420px; padding: 11px 16px; font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 99px; }
.expr-page .ex-q:focus-visible { outline: 2px solid var(--accent, #8a6cf0); outline-offset: 2px; }
.expr-page .ex-chk { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: var(--ink); cursor: pointer; }
.expr-page .ex-chk input { width: 17px; height: 17px; margin: 0; accent-color: var(--gold, #8a6cf0); cursor: pointer; }
.expr-page .ex-toggle { margin-left: auto; padding: 6px 14px; font: inherit; font-size: 13px; font-weight: 600; color: var(--ink); background: transparent; border: 1px solid var(--line); border-radius: 99px; cursor: pointer; }
.expr-page .ex-none { color: var(--muted); }

.expr-page .ex-group { --c1: #f6d7ec; --c2: #e1e8ff; margin-bottom: 14px; border: 1px solid var(--line); border-radius: 22px; background: var(--surface); overflow: hidden; scroll-margin-top: 80px; }
.expr-page .ex-group.t1 { --c1: #dff0e8; --c2: #e1ecff; }
.expr-page .ex-group.t2 { --c1: #ffe8d2; --c2: #ffd9ec; }
.expr-page .ex-group.t3 { --c1: #e3dcff; --c2: #d8ecff; }
.expr-page .ex-group.t4 { --c1: #ffe0e0; --c2: #fbe8ff; }
.expr-page .ex-group.t5 { --c1: #fff1c8; --c2: #ffe0d8; }
.expr-page .ex-group summary { display: flex; align-items: center; gap: 16px; padding: 14px 20px; cursor: pointer; list-style: none; background: linear-gradient(100deg, var(--c1), var(--c2)); }
.expr-page .ex-group summary::-webkit-details-marker { display: none; }
.expr-page .ex-group summary::after { content: '+'; margin-left: 6px; color: var(--muted); font-size: 22px; line-height: 1; }
.expr-page .ex-group[open] summary::after { content: '−'; }
.expr-page .ex-core { min-width: 64px; font-size: 32px; font-weight: 700; line-height: 1; }
.expr-page .ex-meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.expr-page .ex-meta b { font-size: 16px; font-weight: 700; }
.expr-page .ex-meta small { font-size: 12.5px; color: var(--muted); }
.expr-page .ex-n { margin-left: auto; padding: 3px 11px; font-size: 12.5px; font-weight: 700; color: var(--ink); background: rgba(255, 255, 255, .7); border-radius: 99px; white-space: nowrap; }
.expr-page .ex-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px; padding: 16px 18px 18px; }
.expr-page .ex-card { display: flex; flex-direction: column; gap: 8px; padding: 13px 15px; border: 1px solid var(--line); border-left: 4px solid #d64da9; border-radius: 14px; background: rgba(255, 255, 255, .85); }
.expr-page .ex-card header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 10px; }
.expr-page .ex-card header b { font-size: 18px; line-height: 1.25; }
.expr-page .ex-card mark { padding: 0 2px; color: #d64da9; background: rgba(214, 77, 169, .1); border-radius: 4px; }
.expr-page .ex-pat { padding: 1px 8px; font-size: 11px; font-weight: 600; color: var(--muted); background: rgba(150, 130, 230, .12); border-radius: 99px; white-space: nowrap; }
.expr-page .ex-mean { margin: 0; font-size: 14.5px; font-weight: 600; }
.expr-page .ex-sample { margin-top: auto; padding: 9px 11px; border-radius: 10px; background: rgba(150, 130, 230, .08); }
.expr-page .ex-sample p { margin: 0; }
.expr-page .ex-sample.more { margin-top: 0; background: rgba(214, 77, 169, .06); }
.expr-page .ex-sample .ko { font-size: 15.5px; line-height: 1.4; }
.expr-page .ex-ru { margin-top: 3px !important; font-size: 13.5px; color: var(--muted); }
.expr-page .ex-need { align-self: flex-start; padding: 1px 9px; font-size: 11.5px; font-weight: 600; color: var(--muted); border: 1px dashed var(--line); border-radius: 99px; }
.expr-page .ex-card.later { opacity: .62; border-left-color: var(--line); }
@media (max-width: 640px) {
  .expr-page .ex-hero { grid-template-columns: 1fr 1fr; }
  .expr-page .ex-stat.wide { grid-column: 1 / -1; }
  .expr-page .ex-grid { grid-template-columns: 1fr; padding: 12px; }
  .expr-page .ex-core { font-size: 26px; min-width: 52px; }
}
</style>
