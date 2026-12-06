<script setup lang="ts">
import { computed, ref } from 'vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { useQueryParam } from '@/composables/useQueryParam'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { G } from '@/data/korean/grammar'
import { usePersisted } from '@/composables/usePersisted'
import { DEPS, STYLE_RULES, STYLES, treeLevels, WHY } from '@/data/korean/lab'
import {
  build, MATE_PARTICLES, MATES, MAX_CLAUSES, newClause, normalize, objectChoices, OBJ_PARTICLES, particleLabel, PERSONS, PLACE_PARTICLES, placeChoices, randomSpec,
  START, SUBJ_PARTICLES, TENSES, tensesFor, TIMES, VERBS, verbOf, type Clause, type Spec,
} from '@/data/korean/labSentence'

const TABS = ['build', 'tree', 'why', 'style'] as const
const tab = useQueryParam<(typeof TABS)[number]>('tab', 'build', TABS)
const TAB_LABEL: Record<(typeof TABS)[number], string> = { build: 'Конструктор', tree: 'Дерево тем', why: 'Почему так', style: 'Два стиля' }

/* Дерево тем */
const { open } = useGrammarModal()
const levels = treeLevels()
const card = (id: string) => G.find(g => g.id === id)
const LEVEL_NAME = ['Основа: с этого начинаем', 'Второй уровень', 'Третий уровень', 'Четвёртый уровень', 'Пятый уровень']

/* Конструктор: состояние живёт в sessionStorage, любое изменение проходит через normalize (лишнее убирается, обязательное подставляется) */
const spec = usePersisted<Spec>('lab_spec', normalize(START), x => !!x && Array.isArray((x as Spec).clauses) && (x as Spec).clauses.length > 0)
const built = computed(() => build(spec.value))
const allowedTenses = computed(() => tensesFor(spec.value.time))
const canMate = computed(() => verbOf(spec.value.clauses[0]!.verb).mate === true)
const mates = computed(() => MATES.filter(p => p.k !== spec.value.subj))
const val = (e: Event) => (e.target as HTMLSelectElement).value
const orNull = (x: string) => x || null
function change(patch: Partial<Spec>) {
  spec.value = normalize({ ...spec.value, ...patch })
}
function changeClause(i: number, patch: Partial<Clause>) {
  change({ clauses: spec.value.clauses.map((c, j) => (j === i ? { ...c, ...patch } : c)) })
}
/** новый глагол: место и дополнение остаются, если ему подходят, а частица места становится той, что нужна глаголу */
function setVerb(i: number, k: string) {
  const old = spec.value.clauses[i]!
  change({ clauses: spec.value.clauses.map((c, j) => (j === i ? newClause(k, { obj: old.obj, objP: old.objP, place: old.place }) : c)) })
}
function addClause() {
  if (spec.value.clauses.length >= MAX_CLAUSES) return
  change({ clauses: [...spec.value.clauses, newClause('먹다')] })
}
function removeClause(i: number) {
  change({ clauses: spec.value.clauses.filter((_, j) => j !== i) })
}
const shuffle = () => (spec.value = randomSpec())
const reset = () => (spec.value = normalize(START))
const ROLE_NAME: Record<string, string> = { time: 'когда', subj: 'кто', mate: 'с кем', place: 'где / куда', obj: 'что', verb: 'действие' }
</script>

<template>
  <div class="wrap">
    <SectionHead id="lab" />
    <div class="chips">
      <button v-for="t in TABS" :key="t" type="button" class="chip" :class="{ on: tab === t }" @click="tab = t">{{ TAB_LABEL[t] }}</button>
    </div>

    <section v-if="tab === 'build'" class="lab-pane">
      <p class="intro">Собирай предложение по частям, как в корейском: время, кто, с кем, потом одно или несколько действий. Сайт сам ставит частицы по 받침, строит формы глагола, переводит и объясняет каждый шаг. Слова и частицы только пройденные.</p>
      <div class="result">
        <div class="sentence" aria-live="polite">
          <span v-for="(p, i) in built.parts" :key="i" class="part" :class="'r-' + p.role" :title="ROLE_NAME[p.role]"><b>{{ p.ko }}</b><small>{{ p.gl }}</small></span><span class="dot">.</span>
        </div>
        <div v-if="built.ru" class="ru">{{ built.ru }}</div>
        <ul v-if="built.warnings.length" class="warn"><li v-for="w in built.warnings" :key="w">⚠ {{ w }}</li></ul>
        <p v-else class="fine">Смысл сходится: у каждого слова подходящая частица.</p>
        <div class="legend"><span v-for="(n, r) in ROLE_NAME" :key="r" class="lg" :class="'r-' + r">{{ n }}</span></div>
        <div class="acts">
          <button type="button" class="chip" @click="shuffle">Случайное предложение</button>
          <button type="button" class="chip" @click="reset">Сначала</button>
        </div>
        <ol class="steps">
          <li v-for="st in built.steps" :key="st.text">{{ st.text }}<button v-if="st.card" type="button" class="link" @click="open(st.card)">карточка →</button></li>
        </ol>
        <p class="note">Перевод строится по тем же данным; «я» без рода (пил(а)). Конструктор подбирает слова, которые сочетаются, а частицу места ты можешь поставить и неверно: он покажет, почему так нельзя.</p>
      </div>

      <div class="slots">
        <div class="slot">
          <label>Когда</label>
          <select :value="spec.time ?? ''" @change="change({ time: orNull(val($event)) })">
            <option value="">без времени</option>
            <option v-for="t in TIMES" :key="t.k" :value="t.k">{{ t.k }}{{ t.e ? '에' : '' }} · {{ t.ru }}</option>
          </select>
          <small>오늘, 어제, 내일, 지금 без 에; 아침, 저녁, 주말 с 에. 어제 только прошедшее, 내일 не прошедшее.</small>
        </div>
        <div class="slot">
          <label>Кто</label>
          <select :value="spec.subj ?? ''" @change="change({ subj: orNull(val($event)) })">
            <option value="">без подлежащего</option>
            <option v-for="p in PERSONS" :key="p.k" :value="p.k">{{ p.k }} · {{ p.ru }}</option>
          </select>
          <select v-if="spec.subj" :value="spec.subjP" @change="change({ subjP: val($event) as Spec['subjP'] })">
            <option v-for="p in SUBJ_PARTICLES" :key="p.id" :value="p.id">{{ particleLabel(p) }}</option>
          </select>
          <small v-else>В корейском «я» часто пропускают: по смыслу это обычно «я».</small>
        </div>
        <div v-if="canMate" class="slot">
          <label>С кем</label>
          <select :value="spec.mate ?? ''" @change="change({ mate: orNull(val($event)) })">
            <option value="">ни с кем</option>
            <option v-for="p in mates" :key="p.k" :value="p.k">{{ p.k }} · {{ p.ru }}</option>
          </select>
          <select v-if="spec.mate" :value="spec.mateP" @change="change({ mateP: val($event) as Spec['mateP'] })">
            <option v-for="p in MATE_PARTICLES" :key="p.id" :value="p.id">{{ particleLabel(p) }}</option>
          </select>
        </div>
        <div class="slot">
          <label>Время глагола (у последнего)</label>
          <div class="chips tight">
            <button v-for="t in TENSES" :key="t.id" type="button" class="chip" :class="{ on: spec.tense === t.id }" :disabled="!allowedTenses.includes(t.id)" @click="change({ tense: t.id })">{{ t.label }}</button>
            <button type="button" class="chip" :class="{ on: spec.neg }" @click="change({ neg: !spec.neg })">Не…</button>
          </div>
        </div>
      </div>

      <div class="clauses">
        <div v-for="(c, i) in spec.clauses" :key="i" class="slot clause">
          <label>Действие {{ i + 1 }}<template v-if="i < spec.clauses.length - 1"> · дальше через -고</template>
            <button v-if="spec.clauses.length > 1" type="button" class="x" aria-label="Убрать действие" @click="removeClause(i)">✕</button>
          </label>
          <select :value="c.verb" @change="setVerb(i, val($event))">
            <option v-for="x in VERBS" :key="x.k" :value="x.k">{{ x.k }}</option>
          </select>
          <template v-if="verbOf(c.verb).place">
            <select :value="c.place ?? ''" @change="changeClause(i, { place: orNull(val($event)) })">
              <option v-if="!verbOf(c.verb).placeReq" value="">без места</option>
              <option v-for="p in placeChoices(c.verb)" :key="p.k" :value="p.k">{{ p.k }} · {{ p.ru }}</option>
            </select>
            <select v-if="c.place" :value="c.placeP" :class="{ bad: c.placeP !== verbOf(c.verb).place }" @change="changeClause(i, { placeP: val($event) as Clause['placeP'] })">
              <option v-for="p in PLACE_PARTICLES" :key="p.id" :value="p.id">{{ particleLabel(p) }}</option>
            </select>
          </template>
          <template v-if="verbOf(c.verb).objs.length">
            <select :value="c.obj ?? ''" @change="changeClause(i, { obj: orNull(val($event)) })">
              <option v-if="!verbOf(c.verb).objReq" value="">без дополнения</option>
              <option v-for="o in objectChoices(c.verb)" :key="o.k" :value="o.k">{{ o.k }} · {{ o.ru }}</option>
            </select>
            <select v-if="c.obj" :value="c.objP" @change="changeClause(i, { objP: val($event) as Clause['objP'] })">
              <option v-for="p in OBJ_PARTICLES" :key="p.id" :value="p.id">{{ particleLabel(p) }}</option>
            </select>
          </template>
        </div>
      </div>
      <button v-if="spec.clauses.length < MAX_CLAUSES" type="button" class="chip add" @click="addClause">+ ещё действие (-고: «и», «потом»)</button>
    </section>

    <section v-else-if="tab === 'tree'" class="lab-pane">
      <p class="intro">Какие темы на каких держатся: чтобы понять карточку, полезно знать те, что под её названием. Розовым отмечены пройденные темы. Нажми на карточку, чтобы открыть объяснение.</p>
      <div v-for="(ids, l) in levels" :key="l" class="level">
        <h3>{{ LEVEL_NAME[l] ?? 'Дальше' }}</h3>
        <div class="tree-row">
          <button v-for="id in ids" :key="id" type="button" class="tnode" :class="{ ok: card(id)?.st === 'ok' }" @click="open(id)">
            <b>{{ card(id)?.ko }}</b>
            <span class="tru">{{ card(id)?.ru }}</span>
            <span v-if="DEPS[id]?.length" class="tdep">опирается на: {{ DEPS[id]!.map(d => card(d)?.ko).join(', ') }}</span>
          </button>
        </div>
      </div>
    </section>

    <section v-else-if="tab === 'why'" class="lab-pane">
      <p class="intro">Не только «как», но и «почему»: короткая логика за правилом помогает запомнить его без зубрёжки.</p>
      <div class="why-list">
        <article v-for="w in WHY" :key="w.id" class="why">
          <h3>{{ w.q }}</h3>
          <p>{{ w.a }}</p>
          <button type="button" class="chip" @click="open(w.id)">Открыть карточку: {{ card(w.id)?.ko }}</button>
        </article>
      </div>
    </section>

    <section v-else class="lab-pane">
      <p class="intro">Одни и те же фразы в вежливом стиле (해요체) и в разговорном (반말) рядом: видно, что именно меняется.</p>
      <ul class="rules"><li v-for="r in STYLE_RULES" :key="r">{{ r }}</li></ul>
      <div class="styles">
        <div class="shead"><span>Вежливо</span><span>Разговорно</span></div>
        <div v-for="p in STYLES" :key="p.pol" class="srow">
          <div class="pair">
            <div class="ko pol">{{ p.pol }}</div>
            <div class="ko cas">{{ p.cas }}</div>
          </div>
          <div class="sru">{{ p.ru }} <span class="snote">· {{ p.note }}</span></div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.intro { margin: 14px 0 0; color: var(--muted); font-size: 14.5px; line-height: 1.5; }
.lab-pane { margin-top: 6px; }
.tight { margin-top: 8px; }
.slots { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 12px; margin-top: 16px; }
.clauses { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 12px; margin-top: 12px; }
.slot { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.slot label { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.slot small { font-size: 12px; line-height: 1.4; color: var(--muted); }
.slot select { width: 100%; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: transparent; color: var(--ink); font: inherit; font-size: 14px; }
.slot select.bad { border-color: #b3425f; background: rgba(179, 66, 95, .07); }
.x { flex: none; width: 24px; height: 24px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface); color: inherit; font-size: 11px; cursor: pointer; }
.x:hover { border-color: var(--gold); }
.chip:disabled { opacity: .4; cursor: not-allowed; }
.add { margin-top: 12px; }
.result { margin-top: 16px; padding: 20px 22px; border: 1px solid var(--line); border-radius: 18px; background: var(--gold-soft); }
.sentence { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px 8px; font-family: var(--ko); }
.part { display: inline-flex; flex-direction: column; align-items: center; padding: 4px 10px 5px; border-radius: 12px; line-height: 1.2; }
.part b { font-size: 26px; font-weight: 700; word-break: keep-all; }
.part small { margin-top: 1px; font-family: inherit; font-size: 11.5px; color: var(--muted); font-weight: 500; }
.dot { font-size: 26px; font-weight: 700; }
.r-time { background: rgba(110, 170, 230, .2); }
.r-subj { background: rgba(240, 130, 170, .22); }
.r-mate { background: rgba(160, 130, 220, .22); }
.r-place { background: rgba(110, 190, 140, .24); }
.r-obj { background: rgba(235, 190, 80, .28); }
.r-verb { background: rgba(120, 120, 140, .16); }
.ru { margin-top: 10px; font-size: 17px; font-weight: 600; }
.warn { margin: 10px 0 0; padding: 0; list-style: none; font-size: 14px; color: #b3425f; display: flex; flex-direction: column; gap: 4px; }
.fine { margin: 8px 0 0; font-size: 13px; color: var(--muted); }
.legend { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.lg { padding: 2px 9px; border-radius: 10px; font-size: 12px; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.steps { margin: 14px 0 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; font-size: 14.5px; line-height: 1.45; }
.link { margin-left: 8px; padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.link:hover { text-decoration: underline; }
.level h3 { margin: 22px 0 8px; font-size: 14px; letter-spacing: .03em; color: var(--muted); }
.tree-row { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 10px; }
.tnode { display: flex; flex-direction: column; gap: 3px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface);
  color: inherit; font: inherit; text-align: left; cursor: pointer; transition: transform .15s, border-color .15s; }
.tnode:hover { transform: translateY(-2px); border-color: var(--gold); }
.tnode.ok { border-color: var(--pink); background: var(--gold-soft); }
.tnode b { font-family: var(--ko); font-size: 16px; }
.tru { font-size: 12.5px; color: var(--muted); }
.tdep { margin-top: 4px; font-size: 11.5px; color: var(--muted); }
.why-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 12px; margin-top: 16px; }
.why { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 16px 18px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.why h3 { margin: 0; font-size: 16px; line-height: 1.3; }
.why p { margin: 0; font-size: 14px; line-height: 1.55; }
.rules { margin: 14px 0 0; padding-left: 20px; font-size: 14px; line-height: 1.55; display: flex; flex-direction: column; gap: 4px; }
.styles { margin-top: 16px; display: flex; flex-direction: column; gap: 8px; }
.shead, .srow .pair { display: grid; grid-template-columns: 1fr 1fr; }
.shead span { padding: 0 4px 2px; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.srow { border: 1px solid var(--line); border-radius: 14px; background: var(--surface); overflow: hidden; }
.srow .ko { padding: 10px 14px; font-family: var(--ko); font-size: 18px; font-weight: 600; }
.srow .cas { background: var(--gold-soft); }
.srow .sru { padding: 6px 14px 9px; font-size: 13px; color: var(--muted); border-top: 1px solid var(--line-soft); }
.snote { opacity: .85; }
@media (max-width: 560px) { .shead, .srow .pair { grid-template-columns: 1fr; } .shead span:last-child { display: none; } }
.note { margin: 12px 0 0; font-size: 12.5px; color: var(--muted); }
</style>
