<script setup lang="ts">
import SectionHead from '@/components/korean/SectionHead.vue'
import { KGU_APPENDIX, KGU_FRONT, KGU_INTRO, KGU_TABS, KGU_UNITS } from '@/data/korean/kgu'
import { useQueryParam } from '@/composables/useQueryParam'

/** Демо: оглавление учебника Korean Grammar in Use (Beginning) вкладкой «Введение»; уроки 1–24 добавим позже. */
const tab = useQueryParam('tab', 'intro', KGU_TABS.map(t => t.id))
const topics = KGU_UNITS.reduce((n, u) => n + u.items.length, 0)
</script>

<template>
  <div class="wrap">
    <SectionHead id="kgu" :big="KGU_UNITS.length" />
    <div class="tabs" role="tablist">
      <button v-for="t in KGU_TABS" :key="t.id" type="button" role="tab" class="tab" :class="{ on: tab === t.id }" :aria-selected="tab === t.id" @click="tab = t.id">{{ t.name }}</button>
    </div>

    <template v-if="tab === 'intro'">
      <p class="intro">Содержание учебника: введение, «Начнем с азов», {{ KGU_UNITS.length }} урока и приложение. Цифры справа это страницы книги. Всего {{ topics }} тем в уроках.</p>

      <section class="grp">
        <div class="list one">
          <div v-for="i in KGU_FRONT" :key="i.t" class="row"><span>{{ i.t }}</span><i>{{ i.p }}</i></div>
        </div>
      </section>

      <section v-for="g in KGU_INTRO" :key="g.id" class="grp">
        <h2>{{ g.title }}</h2>
        <div class="list one">
          <div v-for="(i, n) in g.items" :key="i.t" class="row"><em>{{ g.id === 'azov' ? String(n + 1).padStart(2, '0') : n + 1 }}</em><span>{{ i.t }}</span><i>{{ i.p }}</i></div>
        </div>
      </section>

      <h2 class="big-h">Уроки</h2>
      <div class="units">
        <section v-for="u in KGU_UNITS" :id="u.id" :key="u.id" class="unit">
          <header><small>{{ u.label }}</small><b>{{ u.title }}</b></header>
          <div class="row" v-for="(i, n) in u.items" :key="i.t"><em>{{ String(n + 1).padStart(2, '0') }}</em><span>{{ i.t }}</span><i>{{ i.p }}</i></div>
        </section>
      </div>

      <section class="grp">
        <h2>Приложение</h2>
        <div class="list one">
          <div v-for="i in KGU_APPENDIX" :key="i.t" class="row"><span>{{ i.t }}</span><i>{{ i.p }}</i></div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.tabs { display: flex; gap: 8px; margin: 14px 0 4px; flex-wrap: wrap; }
.tab { padding: 8px 18px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: inherit; font: inherit; font-weight: 600; cursor: pointer; transition: border-color .15s, background .15s; }
.tab:hover { border-color: var(--gold); }
.tab.on { background: var(--gold); border-color: var(--gold); color: #fff; }
.intro { margin: 10px 0 14px; color: var(--muted); font-size: 14.5px; line-height: 1.5; }
.grp h2, .big-h { margin: 24px 0 10px; font-size: 15px; letter-spacing: .03em; color: var(--muted); }
.list { border: 1px solid var(--line); border-radius: 16px; background: var(--surface); padding: 6px 16px; }
.list.one { max-width: 640px; }
.row { display: flex; align-items: baseline; gap: 10px; padding: 7px 0; font-size: 14.5px; line-height: 1.4; border-bottom: 1px dashed var(--line); }
.row:last-child { border-bottom: 0; }
.row span { flex: 1; min-width: 0; }
.row em { font-style: normal; font-weight: 700; font-size: 12px; color: var(--gold); min-width: 20px; }
.row i { font-style: normal; color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
.units { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(340px, 100%), 1fr)); gap: 12px; align-items: start; }
.unit { border: 1px solid var(--line); border-radius: 16px; background: var(--surface); padding: 12px 16px 6px; }
.unit header { display: flex; flex-direction: column; gap: 2px; margin-bottom: 4px; }
.unit header small { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--gold); text-transform: uppercase; }
.unit header b { font-size: 16px; }
</style>
