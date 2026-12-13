<script setup lang="ts">
import { computed } from 'vue'
import KpBars from '@/components/korea-plan/KpBars.vue'
import { fmtKrw, fmtNum, fmtRub, fmtShort, rubOf } from '@/lib/koreaPlan'
import type { Forecast, PlanDoc, PlanParams, PlanUni, partTime } from '@/lib/koreaPlan'

type Row = { u: PlanUni; t4: number; t3: number; f: Forecast; plain: Forecast | null }
const props = defineProps<{ doc: PlanDoc; p: PlanParams; rows: Row[]; work: ReturnType<typeof partTime> }>()

const firstRows = computed(() => [...props.rows].sort((a, b) => a.t4 - b.t4).map(r => ({
  label: r.u.name,
  parts: [{ value: r.t3, color: '#9aa6e8', title: 'TOPIK 3' }, { value: r.t4, color: '#d64da9', title: 'TOPIK 4' }],
  text: fmtShort(r.t4),
})))
const totalRows = computed(() => [...props.rows].sort((a, b) => a.f.total - b.f.total).map(r => ({
  label: r.u.name + (r.u.conditional ? ' *' : ''),
  parts: [{ value: r.f.semester1, color: '#d64da9', title: '1-й семестр' }, { value: r.f.semesters2_4, color: '#9aa6e8', title: 'Семестры 2–4' }],
  text: `${fmtShort(r.f.total)} · ${Math.round(r.f.totalRub / 1000)} тыс. ₽`,
})))
const conditional = computed(() => props.rows.filter(r => r.plain))
const sorted = computed(() => [...props.rows].sort((a, b) => a.f.total - b.f.total))
const min = computed(() => sorted.value[0]?.f)
const max = computed(() => sorted.value[sorted.value.length - 1]?.f)
const dorms = computed(() => props.doc.dormitories ?? [])
const gks = computed(() => props.doc.gks)
</script>

<template>
  <section id="kp-money" class="kp-sec">
    <h2>Первый семестр: TOPIK 3 против TOPIK 4</h2>
    <KpBars :rows="firstRows" :marker="{ value: p.firstLimit, label: 'лимит первого платежа' }" :legend="[{ color: '#9aa6e8', label: 'с TOPIK 3' }, { color: '#d64da9', label: 'с TOPIK 4' }]" :fmt="fmtKrw" />

    <h2>Все 4 семестра при старте осенью {{ p.startYear }}</h2>
    <KpBars stack :rows="totalRows" :legend="[{ color: '#d64da9', label: '1-й семестр' }, { color: '#9aa6e8', label: 'семестры 2–4' }]" :fmt="fmtKrw" />

    <ul v-if="conditional.length" class="kp-cond">
      <li v-for="r in conditional" :key="r.u.id"><b>{{ r.u.name }} *</b>: {{ fmtKrw(r.f.total) }} только если скидка по условиям достанется; без неё {{ fmtKrw(r.plain!.total) }} (≈ {{ fmtRub(r.plain!.totalRub) }}).</li>
    </ul>

    <div class="kp-scroll">
      <table>
        <thead>
          <tr><th>Вуз</th><th>Год тарифа</th><th>1-й семестр</th><th>Семестры 2–4</th><th>Итого 4 семестра</th><th>Итого, ₽</th><th>Низкий рост</th><th>Высокий рост</th><th>1-й платёж в лимите?</th><th>Без скидки с условием</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.u.id">
            <td><b>{{ r.u.name }}</b><span v-if="r.u.conditional" class="cond">с условием</span></td><td>{{ r.u.tariff_year ?? '—' }}</td><td>{{ fmtKrw(r.f.semester1) }}</td><td>{{ fmtKrw(r.f.semesters2_4) }}</td>
            <td class="strong">{{ fmtKrw(r.f.total) }}</td><td>{{ fmtRub(r.f.totalRub) }}</td><td>{{ fmtKrw(r.f.totalLow) }}</td><td>{{ fmtKrw(r.f.totalHigh) }}</td>
            <td><span class="chip" :class="r.f.withinLimit ? 'yes' : 'no'">{{ r.f.withinLimit ? 'да' : 'нет' }}</span></td>
            <td>{{ r.plain ? `${fmtKrw(r.plain.total)} · ${fmtRub(r.plain.totalRub)}` : '—' }}</td>
          </tr>
        </tbody>
        <tfoot v-if="min && max">
          <tr><th>Минимум</th><td /><td>{{ fmtKrw(Math.min(...rows.map(r => r.f.semester1))) }}</td><td>{{ fmtKrw(Math.min(...rows.map(r => r.f.semesters2_4))) }}</td><td>{{ fmtKrw(min.total) }}</td><td>{{ fmtRub(min.totalRub) }}</td><td /><td /><td /><td /></tr>
          <tr><th>Максимум</th><td /><td>{{ fmtKrw(Math.max(...rows.map(r => r.f.semester1))) }}</td><td>{{ fmtKrw(Math.max(...rows.map(r => r.f.semesters2_4))) }}</td><td>{{ fmtKrw(max.total) }}</td><td>{{ fmtRub(max.totalRub) }}</td><td /><td /><td /><td /></tr>
        </tfoot>
      </table>
    </div>
    <p class="kp-note">Семестры: 1-й осенью года старта, 2-й и 3-й по ценам следующего года, 4-й тоже. Рост {{ Math.round(p.growthBase * 1000) / 10 }}% в год, округление вверх до ₩{{ fmtNum(p.roundStep) }}; тарифы вузов пока 2026 года.</p>

    <h2 id="kp-visa">Виза и деньги</h2>
    <div class="kp-two">
      <div class="kp-box">
        <h3>Сумма на счёте для визы D-2</h3>
        <b class="big">{{ fmtKrw(p.visaAmount) }}</b>
        <span>≈ {{ fmtRub(rubOf(p.visaAmount, p.rateCbr)) }} по курсу ЦБ, {{ fmtRub(rubOf(p.visaAmount, p.ratePlan)) }} по курсу для плана</span>
        <p v-if="doc.visa?.note">{{ doc.visa.note }}</p>
      </div>
      <div class="kp-box">
        <h3>Подработка в месяц до налогов</h3>
        <div class="kp-work">
          <div><small>с TOPIK 4, {{ work.withTopik4.hours }} ч в неделю</small><b>{{ fmtKrw(work.withTopik4.krw) }}</b><span>≈ {{ fmtRub(work.withTopik4.rub) }}</span></div>
          <div><small>без TOPIK 4, {{ work.without.hours }} ч в неделю</small><b>{{ fmtKrw(work.without.krw) }}</b><span>≈ {{ fmtRub(work.without.rub) }}</span></div>
          <div><small>разница</small><b>{{ fmtKrw(work.difference.krw) }}</b><span>≈ {{ fmtRub(work.difference.rub) }}</span></div>
        </div>
        <p>По минимальной ставке {{ fmtKrw(p.minWage) }} в час. Расчёт, не обещание.</p>
      </div>
    </div>

    <div v-if="dorms.length" class="kp-scroll">
      <table>
        <thead><tr><th>Общежитие</th><th>От</th><th>До</th><th>Что входит</th></tr></thead>
        <tbody>
          <tr v-for="d in dorms" :key="d.name"><td><b>{{ d.name }}</b></td><td>{{ fmtKrw(d.from) }}</td><td>{{ d.to === d.from ? '—' : fmtKrw(d.to) }}</td><td>{{ d.includes }}</td></tr>
        </tbody>
      </table>
    </div>

    <template v-if="gks">
      <h2 id="kp-gks">GKS: стипендия правительства Кореи</h2>
      <div class="kp-two">
        <div v-if="gks.items?.length" class="kp-box">
          <h3>Цифры</h3>
          <dl>
            <div v-for="i in gks.items" :key="i.label"><dt>{{ i.label }}</dt><dd><b>{{ typeof i.value === 'number' && i.value >= 10000 ? fmtKrw(i.value) : i.value }}</b><small v-if="i.comment">{{ i.comment }}</small></dd></div>
          </dl>
        </div>
        <div v-if="gks.language_points?.length" class="kp-box">
          <h3>Баллы за язык</h3>
          <dl>
            <div v-for="l in gks.language_points" :key="l.level"><dt>{{ l.level }}</dt><dd><b>{{ Math.round(l.share * 100) }}%</b><small v-if="l.comment">{{ l.comment }}</small></dd></div>
          </dl>
        </div>
      </div>
      <ul v-if="gks.notes?.length" class="kp-list"><li v-for="(n, i) in gks.notes" :key="i">{{ n }}</li></ul>
    </template>
  </section>
</template>

<style scoped>
h2 { margin: 26px 0 12px; font-size: 18px; }
h3 { margin: 0 0 8px; font-size: 15px; }
.kp-scroll { margin-top: 16px; overflow-x: auto; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
table { width: 100%; min-width: 760px; border-collapse: collapse; font-size: 14px; }
th { padding: 10px 12px; text-align: left; font-size: 11.5px; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); background: var(--gold-soft); white-space: nowrap; }
td { padding: 9px 12px; border-top: 1px solid var(--line-soft); vertical-align: top; white-space: nowrap; }
tfoot th, tfoot td { border-top: 1px solid var(--line); font-weight: 700; }
.strong { font-weight: 700; color: var(--pink, #d64da9); }
.chip { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 700; }
.chip.yes { background: var(--ok-bg); color: var(--ok); }
.chip.no { background: var(--bad-bg); color: var(--bad); }
.cond { margin-left: 8px; padding: 1px 8px; border-radius: 999px; background: rgba(200, 150, 40, .16); color: #8a6414; font-size: 11.5px; font-weight: 700; white-space: nowrap; }
.kp-cond { margin: 10px 2px 0; padding-left: 20px; display: grid; gap: 4px; font-size: 13.5px; line-height: 1.45; }
.kp-note { margin: 8px 2px 0; font-size: 12.5px; color: var(--muted); line-height: 1.45; }
.kp-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
.kp-box { display: grid; gap: 6px; align-content: start; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.kp-box p { margin: 4px 0 0; font-size: 13.5px; line-height: 1.45; color: var(--muted); }
.big { font-size: 28px; color: var(--pink, #d64da9); }
.kp-work { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.kp-work div { display: grid; gap: 2px; }
.kp-work small { font-size: 12px; color: var(--muted); }
.kp-work b { font-size: 18px; }
.kp-work span { font-size: 13px; color: var(--muted); }
dl { margin: 0; display: grid; gap: 7px; }
dl div { display: grid; grid-template-columns: minmax(140px, 220px) 1fr; gap: 10px; font-size: 14px; line-height: 1.4; }
dt { color: var(--muted); }
dd { margin: 0; }
dd small { display: block; color: var(--muted); font-size: 12.5px; line-height: 1.4; }
.kp-list { margin: 12px 0 0; padding-left: 20px; display: grid; gap: 6px; font-size: 14px; line-height: 1.45; }
@media (max-width: 560px) { dl div { grid-template-columns: 1fr; gap: 1px; } }
</style>
