<script setup lang="ts">
import { computed } from 'vue'
import { GROUP_LISTS, groupWords, hasStats } from '@/data/reviewGroups'
import { groupStats, type GroupStat } from '@/data/review'
import { useProgressStore } from '@/stores/progress'

/** Вкладка «Статистика» в «Повторении»: по каждой группе сколько слов выучено, в работе, новых, пора повторить и точность. */
const emit = defineEmits<{ pick: [id: string] }>()
const progress = useProgressStore()

const sections = computed(() =>
  GROUP_LISTS.map(g => ({
    title: g.title,
    items: g.items.map(item => ({ ...item, stat: hasStats(item.id) ? (groupStats(progress.data, groupWords(item.id).map(w => w.k)) as GroupStat) : null })),
  })),
)
const pct = (n: number, total: number) => (total ? (n / total) * 100 : 0)
</script>

<template>
  <div class="rvs">
    <p class="rvs-sub">По каждой группе: сколько слов выучено, в работе и новых, сколько пора повторить и какая точность ответов. Нажми «Повторять», чтобы открыть группу.</p>
    <section v-for="sec in sections" :key="sec.title" class="rvs-sec">
      <h3>{{ sec.title }}</h3>
      <div class="rvs-grid">
        <article v-for="g in sec.items" :key="g.id" class="rvs-card" :data-group="g.id">
          <header>
            <b>{{ g.name }}</b>
            <span class="rvs-n">{{ g.n }}</span>
          </header>
          <template v-if="g.stat">
            <div class="rvs-bar" role="img" :aria-label="`выучено ${g.stat.known}, в работе ${g.stat.learning}, новых ${g.stat.fresh}`">
              <i class="known" :style="{ width: pct(g.stat.known, g.stat.total) + '%' }"></i>
              <i class="learning" :style="{ width: pct(g.stat.learning, g.stat.total) + '%' }"></i>
            </div>
            <ul class="rvs-list">
              <li><span><span class="dot known"></span>выучено</span><b>{{ g.stat.known }}</b></li>
              <li><span><span class="dot learning"></span>в работе</span><b>{{ g.stat.learning }}</b></li>
              <li><span><span class="dot fresh"></span>новых</span><b>{{ g.stat.fresh }}</b></li>
              <li class="due"><span>пора повторить</span><b>{{ g.stat.due }}</b></li>
              <li><span>точность</span><b>{{ g.stat.accuracy === null ? '—' : g.stat.accuracy + '%' }}</b></li>
            </ul>
          </template>
          <p v-else class="rvs-none">Предложения в очки слов не идут: статистики по ним нет.</p>
          <button type="button" class="rvs-go" @click="emit('pick', g.id)">Повторять →</button>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.rvs-sub { margin: 0 0 14px; color: var(--muted); font-size: 15px; }
.rvs-sec { margin-bottom: 20px; }
.rvs-sec h3 { margin: 0 0 10px; font-size: 15px; font-weight: 700; color: var(--muted); }
.rvs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
.rvs-card { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.rvs-card header { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.rvs-card header b { font-size: 15px; font-weight: 700; line-height: 1.25; }
.rvs-n { color: var(--muted); font-size: 13px; }
.rvs-bar { display: flex; height: 8px; overflow: hidden; border-radius: 999px; background: rgba(150, 130, 230, .14); }
.rvs-bar i { display: block; height: 100%; }
.rvs-bar .known, .dot.known { background: #3fa77a; }
.rvs-bar .learning, .dot.learning { background: #f29ac9; }
.dot.fresh { background: rgba(150, 130, 230, .35); }
.rvs-list { display: flex; flex-direction: column; gap: 3px; margin: 0; padding: 0; list-style: none; font-size: 13.5px; color: var(--muted); }
.rvs-list li { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.rvs-list li span:first-child { display: inline-flex; align-items: center; }
.rvs-list b { color: var(--ink); }
.rvs-list .due b { color: var(--bad); }
.dot { display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: 50%; }
.rvs-none { margin: 0; font-size: 13.5px; color: var(--muted); }
.rvs-go { align-self: flex-start; margin-top: auto; padding: 4px 14px; font: inherit; font-size: 13px; font-weight: 700; color: var(--ink); background: transparent; border: 1px solid var(--line); border-radius: 99px; cursor: pointer; }
.rvs-go:hover { border-color: #d64da9; }
@media (max-width: 520px) { .rvs-grid { grid-template-columns: 1fr; } }
</style>
