<script setup lang="ts">
import { computed, ref } from 'vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { usePersisted } from '@/composables/usePersisted'
import { EXPR_GROUPS, needMet, type Expr } from '@/data/korean/expressions'
import { G } from '@/data/korean/grammar'

/**
 * «Выражения» (Справочник): устойчивые сочетания вокруг одного слова.
 * Галочка «только пройденное» включена по умолчанию при каждом открытии страницы: сочетания, которым нужна ещё не пройденная грамматика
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

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е')
const groups = computed(() => {
  const term = norm(q.value.trim())
  return EXPR_GROUPS.map(g => {
    const all = g.items.filter(x => !term || [g.ko, g.ru, x.ko, x.ru, x.ex[0], x.ex[1]].some(s => norm(s).includes(term)))
    const shown = onlyPassed.value ? all.filter(x => needMet(x, passed.value)) : all
    return { ...g, shown, hidden: all.length - all.filter(x => needMet(x, passed.value)).length }
  }).filter(g => g.shown.length)
})
const total = computed(() => groups.value.reduce((n, g) => n + g.shown.length, 0))
const later = computed(() => EXPR_GROUPS.reduce((n, g) => n + g.items.filter(x => !needMet(x, passed.value)).length, 0))
</script>

<template>
  <div class="wrap expr-page">
    <SectionHead id="expressions" />
    <div class="ex-bar">
      <input v-model="q" class="ex-q" type="search" placeholder="Найти: слово, выражение или перевод" aria-label="Поиск по выражениям" />
      <label class="ex-chk"><input v-model="onlyPassed" type="checkbox" /> только пройденное</label>
      <span class="ex-count">{{ total }} выражений<template v-if="onlyPassed && later"> · ещё {{ later }} откроются позже</template></span>
    </div>
    <p v-if="!groups.length" class="ex-none">Ничего не нашлось. Попробуй другое слово.</p>
    <details v-for="(g, i) in groups" :key="g.ko" class="ex-group" :open="i === 0 || !!q.trim()">
      <summary>
        <span class="ex-core ko">{{ g.ko }}</span>
        <span class="ex-core-ru">{{ g.ru }}</span>
        <span class="ex-n">{{ g.shown.length }}</span>
      </summary>
      <div v-for="x in g.shown" :key="x.ko" class="ex-item" :class="{ later: !needMet(x, passed) }">
        <div class="ex-head">
          <b class="ko">{{ x.ko }}</b>
          <span>{{ x.ru }}</span>
          <small v-if="!needMet(x, passed)" class="ex-need" title="Откроется, когда эта тема будет пройдена">впереди: {{ needNames(x) }}</small>
        </div>
        <p class="ex-ex"><span class="ko">{{ x.ex[0] }}</span><span class="ex-ru">{{ x.ex[1] }}</span></p>
      </div>
    </details>
  </div>
</template>

<style>
.expr-page .ex-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin: 18px 0 14px; }
.expr-page .ex-q { flex: 1 1 260px; max-width: 420px; padding: 11px 16px; font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 99px; }
.expr-page .ex-q:focus-visible { outline: 2px solid var(--accent, #8a6cf0); outline-offset: 2px; }
.expr-page .ex-chk { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: var(--ink); cursor: pointer; }
.expr-page .ex-chk input { width: 17px; height: 17px; margin: 0; accent-color: var(--gold, #8a6cf0); cursor: pointer; }
.expr-page .ex-count { font-size: 13px; color: var(--muted); }
.expr-page .ex-none { color: var(--muted); }
.expr-page .ex-group { margin-bottom: 10px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); overflow: hidden; }
.expr-page .ex-group summary { display: flex; align-items: baseline; gap: 12px; padding: 13px 18px; cursor: pointer; list-style: none; }
.expr-page .ex-group summary::-webkit-details-marker { display: none; }
.expr-page .ex-group summary::after { content: '+'; margin-left: 10px; color: var(--muted); font-size: 20px; line-height: 1; }
.expr-page .ex-group[open] summary::after { content: '−'; }
.expr-page .ex-core { font-size: 22px; font-weight: 700; }
.expr-page .ex-core-ru { font-size: 14px; color: var(--muted); }
.expr-page .ex-n { margin-left: auto; font-size: 13px; color: var(--muted); }
.expr-page .ex-item { padding: 11px 18px 12px; border-top: 1px solid var(--line); }
.expr-page .ex-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
.expr-page .ex-head b { font-size: 17px; }
.expr-page .ex-head span { font-size: 14.5px; color: var(--muted); }
.expr-page .ex-need { padding: 1px 9px; font-size: 12px; font-weight: 600; color: var(--muted); border: 1px dashed var(--line); border-radius: 99px; }
.expr-page .ex-ex { display: flex; flex-direction: column; gap: 2px; margin: 6px 0 0; }
.expr-page .ex-ex .ko { font-size: 15.5px; }
.expr-page .ex-ru { font-size: 14px; color: var(--muted); }
.expr-page .ex-item.later { opacity: .6; }
</style>
