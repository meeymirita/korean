<script setup lang="ts">
import { ref } from 'vue'
import { fmtKrw, fmtNum } from '@/lib/koreaPlan'
import type { PlanUni } from '@/lib/koreaPlan'

defineProps<{ rows: { u: PlanUni; t4: number; t3: number; saving: number; specific: boolean }[] }>()
const open = ref<string | null>(null)
const toggle = (id: string) => (open.value = open.value === id ? null : id)
const discount = (u: PlanUni) => {
  const d = u.discount_topik4
  const parts = [d?.tuition_pct ? `${Math.round(d.tuition_pct * 100)}%` : '', d?.fixed ? `−${fmtKrw(d.fixed)}` : ''].filter(Boolean)
  return parts.length ? parts.join(' ') : '—'
}
</script>

<template>
  <div class="ku">
    <div class="ku-scroll">
      <table>
        <thead>
          <tr><th>Вуз</th><th>Обучение за семестр</th><th>Взнос</th><th>TOPIK 4: скидка</th><th>1-й семестр, TOPIK 4</th><th>1-й семестр, TOPIK 3</th><th>Экономия от TOPIK 4</th><th>Гайд</th></tr>
        </thead>
        <tbody>
          <template v-for="r in rows" :key="r.u.id">
            <tr class="ku-main" :class="{ on: open === r.u.id }" tabindex="0" :aria-expanded="open === r.u.id" @click="toggle(r.u.id)" @keydown.enter.prevent="toggle(r.u.id)" @keydown.space.prevent="toggle(r.u.id)">
              <td class="nm"><b>{{ r.u.name }}<span v-if="r.u.conditional" class="cond">с условием</span></b><small>{{ [r.u.city, r.u.type].filter(Boolean).join(' · ') }}</small></td>
              <td>{{ fmtKrw(r.u.tuition_per_semester) }}</td>
              <td>{{ r.u.admission_fee ? fmtKrw(r.u.admission_fee) : '—' }}</td>
              <td>{{ discount(r.u) }}</td>
              <td class="strong">{{ fmtKrw(r.t4) }}</td>
              <td>{{ fmtKrw(r.t3) }}</td>
              <td><span class="chip" :class="r.specific ? 'yes' : 'no'">{{ r.specific ? `да, ${fmtNum(r.saving / 1000)} тыс.` : 'нет' }}</span></td>
              <td>{{ r.u.guide ?? '—' }}</td>
            </tr>
            <tr v-if="open === r.u.id" class="ku-more">
              <td colspan="8">
                <ul v-if="r.u.my_check?.length" class="chk">
                  <li v-for="(c, i) in r.u.my_check" :key="i" :class="c.ok === true ? 'y' : c.ok === false ? 'n' : 'q'"><i>{{ c.ok === true ? '✓' : c.ok === false ? '✗' : '?' }}</i>{{ c.text }}</li>
                </ul>
                <dl>
                  <div v-if="r.u.programs"><dt>IT-программы</dt><dd>{{ r.u.programs }}</dd></div>
                  <div v-if="r.u.conditions"><dt>Условия скидки</dt><dd>{{ r.u.conditions }}</dd></div>
                  <div v-if="r.u.language"><dt>Язык для поступления</dt><dd>{{ r.u.language }}</dd></div>
                  <div v-if="r.u.after_first_semester"><dt>Со 2-го семестра</dt><dd>{{ r.u.after_first_semester }}</dd></div>
                  <div v-if="r.u.visa?.amount"><dt>Виза D-2</dt><dd>{{ r.u.visa.amount }}<template v-if="r.u.visa.alternatives && r.u.visa.alternatives !== '—'">; {{ r.u.visa.alternatives }}</template></dd></div>
                  <div v-if="r.u.note"><dt>Заметка</dt><dd>{{ r.u.note }}</dd></div>
                  <div v-if="r.u.source_url"><dt>Источник</dt><dd><a :href="r.u.source_url" target="_blank" rel="noopener noreferrer" @click.stop>Открыть гайд ↗</a></dd></div>
                </dl>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
    <p class="ku-hint">Строка раскрывается нажатием: условия, язык, виза и ссылка на гайд.</p>
  </div>
</template>

<style scoped>
.ku-scroll { overflow-x: auto; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
table { width: 100%; min-width: 860px; border-collapse: collapse; font-size: 14px; }
th { padding: 10px 12px; text-align: left; font-size: 11.5px; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); background: var(--gold-soft); white-space: nowrap; }
td { padding: 10px 12px; border-top: 1px solid var(--line-soft); vertical-align: top; white-space: nowrap; }
td.nm { white-space: normal; }
.ku-more td { white-space: normal; }
.ku-main { cursor: pointer; transition: background .15s; }
.ku-main:hover, .ku-main.on { background: var(--gold-soft); }
.ku-main:focus-visible { outline: 2px solid var(--pink, #d64da9); outline-offset: -2px; }
.nm b { display: block; }
.nm small { color: var(--muted); font-size: 12px; }
.strong { font-weight: 700; color: var(--pink, #d64da9); }
.chip { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 700; white-space: nowrap; }
.chip.yes { background: var(--ok-bg); color: var(--ok); }
.chip.no { background: rgba(120, 120, 150, .12); color: var(--muted); }
.ku-more td { background: rgba(255, 255, 255, .55); }
dl { margin: 0; display: grid; gap: 8px; }
dl div { display: grid; grid-template-columns: 170px 1fr; gap: 12px; line-height: 1.45; }
dt { font-weight: 700; font-size: 13px; color: var(--muted); }
dd { margin: 0; font-size: 14px; overflow-wrap: anywhere; }
.cond { margin-left: 8px; padding: 1px 8px; border-radius: 999px; background: rgba(200, 150, 40, .16); color: #8a6414; font-size: 11.5px; font-weight: 700; vertical-align: middle; white-space: nowrap; }
.chk { margin: 0 0 10px; padding: 0; list-style: none; display: grid; gap: 5px; }
.chk li { display: flex; gap: 8px; font-size: 14px; line-height: 1.4; }
.chk i { flex: none; width: 20px; height: 20px; border-radius: 50%; text-align: center; font-style: normal; font-weight: 800; font-size: 12px; line-height: 20px; }
.chk .y i { background: var(--ok-bg); color: var(--ok); }
.chk .n i { background: var(--bad-bg); color: var(--bad); }
.chk .q i { background: rgba(200, 150, 40, .18); color: #8a6414; }
.ku-hint { margin: 8px 2px 0; font-size: 12.5px; color: var(--muted); }
@media (max-width: 640px) { dl div { grid-template-columns: 1fr; gap: 2px; } }
</style>
