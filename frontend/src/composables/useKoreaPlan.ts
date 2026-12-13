import { computed } from 'vue'
import { G, SECS } from '@/data/korean/grammar'
import { STUDY } from '@/data/korean/study'
import { fmtKrw, forecastOf, forecastWithout, firstSemester, liveProgress, monthLabel, paces, partTime, readParams, rubOf, type PlanDoc, type PlanOverrides } from '@/lib/koreaPlan'
import { useKoreaPlanStore } from '@/stores/koreaPlan'
import { usePersisted } from './usePersisted'

/** Всё, что страница «План: Корея» считает из присланного JSON и живых данных сайта (пройденная грамматика, слова). Меняешь вводные: всё пересчитывается. */
export function useKoreaPlan() {
  const store = useKoreaPlanStore()
  const over = usePersisted<PlanOverrides>('korea_plan_over', {})
  const hasOver = computed(() => Object.keys(over.value).length > 0)
  const doc = computed(() => store.doc as PlanDoc | null)
  /** Курс ЦБ берётся у Банка России, а не из JSON; остальное как есть, пользовательские вводные сверху. */
  const p = computed(() => (doc.value ? readParams(doc.value, { rateCbr: store.rate?.rub1000, ...over.value }) : null))

  const rows = computed(() => {
    const d = doc.value
    const pp = p.value
    if (!d || !pp) return []
    return d.universities.map(u => {
      const t4 = firstSemester(u, 4)
      const t3 = firstSemester(u, 3)
      const f = forecastOf(u, pp)
      const plain = forecastWithout(u, pp)
      return { u, t4, t3, saving: t3 - t4, specific: t3 - t4 > 0, f, plain, safe: plain ?? f }
    })
  })

  const pace = computed(() => (doc.value && p.value ? paces(p.value, doc.value.progress?.books ?? [], doc.value.progress?.intakes ?? []) : []))
  const work = computed(() => (p.value ? partTime(p.value) : null))
  const live = computed(() => liveProgress(G, SECS, STUDY.length, doc.value?.progress?.now?.books_total ?? 8))

  const totals = computed(() => {
    const r = rows.value
    if (!r.length) return null
    const byTotal = [...r].sort((a, b) => a.f.total - b.f.total)
    const bySafe = [...r].sort((a, b) => a.safe.total - b.safe.total)
    const byFirst = [...r].sort((a, b) => a.t4 - b.t4)
    return { cheapestSafe: bySafe[0]!, cheapest: byTotal[0]!, priciest: byTotal[byTotal.length - 1]!, firstMin: byFirst[0]!, specific: r.filter(x => x.specific) }
  })

  /** Карточки сверху страницы (как на листе «Дашборд»). */
  const kpi = computed(() => {
    const d = doc.value
    const pp = p.value
    const t = totals.value
    if (!d || !pp || !t) return []
    const short = (n: string) => n.split(' ')[0]!
    const now = pace.value[0]
    const fast = pace.value[1]
    const stipend = d.gks?.stipend_month_krw
    return [
      { label: 'Скидка именно за TOPIK 4', value: `${t.specific.length} из ${rows.value.length}`, sub: t.specific.map(x => short(x.u.name)).join(', ') },
      { label: 'Самый дешёвый 1-й семестр', value: fmtKrw(t.firstMin.t4), sub: `${t.firstMin.u.name}, по тарифу ${t.firstMin.u.tariff_year ?? ''}` },
      { label: '4 семестра, дешевле всего', value: fmtKrw(t.cheapest.f.total), sub: `${t.cheapest.u.name} · ≈ ${Math.round(t.cheapest.f.totalRub / 1000)} тыс. ₽${t.cheapest.plain ? ` · с условием, без него ${fmtKrw(t.cheapest.plain.total)}` : ''}` },
      ...(t.cheapestSafe.u.id !== t.cheapest.u.id ? [{ label: '4 семестра, дешевле всего без условий', value: fmtKrw(t.cheapestSafe.safe.total), sub: `${t.cheapestSafe.u.name} · ≈ ${Math.round(t.cheapestSafe.safe.totalRub / 1000)} тыс. ₽` }] : []),
      { label: '4 семестра, дороже всего', value: fmtKrw(t.priciest.f.total), sub: `${t.priciest.u.name} · ≈ ${Math.round(t.priciest.f.totalRub / 1000)} тыс. ₽` },
      { label: 'Деньги на счёт для визы', value: fmtKrw(pp.visaAmount), sub: `≈ ${Math.round(rubOf(pp.visaAmount, pp.ratePlan) / 1000)} тыс. ₽; не плата, а остаток на счёте` },
      ...(stipend ? [{ label: 'GKS: на жизнь в месяц', value: fmtKrw(stipend), sub: `≈ ${Math.round((stipend * pp.ratePlan) / 1_000_000)} тыс. ₽, плюс обучение` }] : []),
      ...(now ? [{ label: 'TOPIK 4 при текущем темпе', value: monthLabel(now.topik4Result), sub: `книга за ${now.months} мес., ≈ ${now.grammarPerWeek} грамматики в неделю` }] : []),
      ...(now && fast ? [{ label: 'Ближайший набор', value: now.intake ?? 'позже', sub: `при ускоренном темпе: ${fast.intake ?? 'позже'}` }] : []),
    ]
  })

  return { store, over, hasOver, doc, p, rows, pace, work, live, totals, kpi }
}
