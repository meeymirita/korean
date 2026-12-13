<script setup lang="ts">
import { computed } from 'vue'
import KpBars from '@/components/korea-plan/KpBars.vue'
import { fmtKrw, fmtNum, fmtShort, monthLabel } from '@/lib/koreaPlan'
import type { Forecast, Pace, PlanDoc, PlanUni } from '@/lib/koreaPlan'

type Row = { u: PlanUni; f: Forecast; specific: boolean }
const props = defineProps<{ doc: PlanDoc; rows: Row[]; pace: Pace[]; live: { passed: number; queue: number; words: number } }>()

const now = computed(() => props.doc.progress?.now)
const cheapest = computed(() => [...props.rows].sort((a, b) => a.f.total - b.f.total).slice(0, 5).map(r => ({
  label: r.u.name,
  parts: [{ value: r.f.semester1, color: '#d64da9', title: '1-й семестр' }, { value: r.f.semesters2_4, color: '#9aa6e8', title: 'семестры 2–4' }],
  text: `${fmtShort(r.f.total)} · ${Math.round(r.f.totalRub / 1000)} тыс. ₽`,
})))
const withDiscount = computed(() => props.rows.filter(r => r.specific).length)
</script>

<template>
  <section class="kb-sec">
    <h2>Учёба сейчас</h2>
    <div class="kb-live">
      <div class="kb-card"><small>Грамматик пройдено</small><b>{{ live.passed }}</b><span>впереди по книгам ещё {{ live.queue }}</span></div>
      <div class="kb-card"><small>Слов в словаре</small><b>{{ fmtNum(live.words) }}</b></div>
      <div v-if="now?.books_total" class="kb-card"><small>Книг закончено</small><b>{{ now.books_done }} из {{ now.books_total }}</b><span>{{ Math.round(((now.books_done ?? 0) / now.books_total) * 100) }}% пути до TOPIK 4</span></div>
    </div>

    <div class="kb-two">
      <div class="kb-box">
        <h3>Пять самых дешёвых на 4 семестра</h3>
        <KpBars stack :rows="cheapest" :fmt="fmtKrw" />
        <p>Скидку именно за TOPIK 4 дают {{ withDiscount }} вузов из {{ rows.length }}.</p>
      </div>
      <div class="kb-box">
        <h3>Когда будет TOPIK 4</h3>
        <dl>
          <div v-for="p in pace" :key="p.id">
            <dt>{{ p.name }} <small>книга за {{ p.months }} мес.</small></dt>
            <dd><b>{{ monthLabel(p.topik4Result) }}</b><small>набор: {{ p.intake ?? 'позже' }}</small></dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>

<style scoped>
h2 { margin: 24px 0 12px; font-size: 18px; }
h3 { margin: 0 0 10px; font-size: 15px; }
.kb-live { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 14px; }
.kb-card { display: grid; gap: 4px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow); }
.kb-card small { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--muted); text-transform: uppercase; }
.kb-card b { font-size: 26px; color: var(--pink, #d64da9); }
.kb-card span { font-size: 13px; color: var(--muted); }
.kb-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px; }
.kb-box { padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.kb-box p { margin: 10px 0 0; font-size: 13px; color: var(--muted); }
dl { margin: 0; display: grid; gap: 10px; }
dl div { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
dt { font-size: 14px; }
dt small, dd small { color: var(--muted); font-size: 12.5px; }
dd { margin: 0; display: grid; text-align: right; }
dd b { font-size: 16px; }
</style>
