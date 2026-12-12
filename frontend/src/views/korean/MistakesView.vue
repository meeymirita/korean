<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import SectionHead from '@/components/korean/SectionHead.vue'
import TaskSession from '@/components/korean/TaskSession.vue'
import { mistakeDiary, mistakeTasks, mistakeWords } from '@/data/mistakes'
import type { Task } from '@/data/korean/tasks'
import { KNOWN_STREAK, useProgressStore } from '@/stores/progress'

const progress = useProgressStore()
const rows = computed(() => mistakeWords(progress.data))
/** «По темам»: правила и режимы, где за 30 дней больше всего ошибок, с примерами. */
const diary = computed(() => mistakeDiary(progress.data.log))
const SHOW = 40
const all = ref(false)
const shown = computed(() => (all.value ? rows.value : rows.value.slice(0, SHOW)))

/** Тренировка: набор собирается по кнопке и не меняется, пока не нажмёшь «ещё раз», чтобы список не прыгал во время ответов. */
const tasks = ref<Task[] | null>(null)
const train = () => (tasks.value = mistakeTasks(progress.data))
const pct = (r: number) => Math.round(r * 100)
</script>

<template>
  <div class="wrap">
    <SectionHead id="mistakes" :big="rows.length" />

    <section v-if="diary.length" class="mk-diary" aria-label="Ошибки по темам">
      <h2 class="mk-h">По темам за 30 дней</h2>
      <p class="mk-sub">Что чаще путаешь: правила и режимы, где было больше всего ошибок.</p>
      <article v-for="r in diary" :key="r.id" class="mk-topic">
        <header>
          <b>{{ r.label }}</b>
          <span class="mk-cnt">{{ r.bad }} ошибок из {{ r.total }} · {{ r.share }}%</span>
          <RouterLink :to="r.link" class="mk-go">Потренировать →</RouterLink>
        </header>
        <ul>
          <li v-for="(x, i) in r.examples" :key="i" class="ko">{{ x.q }}<template v-if="x.a"> — <b>{{ x.a }}</b></template><small v-if="x.y"> (ответ: {{ x.y }})</small></li>
        </ul>
      </article>
    </section>

    <template v-if="rows.length">
      <div class="pg-btns">
        <button type="button" @click="train">{{ tasks ? 'Другой набор' : 'Потренировать эти слова' }}</button>
        <RouterLink to="/korean/cabinet?tab=repeat" class="qk-home">Повторение по расписанию</RouterLink>
      </div>
      <TaskSession v-if="tasks" :tasks="tasks" source="review" mode="mistakes" again-label="Ещё набор" @again="train" />

      <div class="tb mk-tb">
        <div class="row h"><span>Слово</span><span>Чтение</span><span>Перевод</span><span>Верно / неверно</span></div>
        <div v-for="m in shown" :key="m.word.n" class="row">
          <span class="k ko">{{ m.word.k }}<small v-if="m.learned" class="mk-ok" :title="`Сейчас выучено: ${KNOWN_STREAK} верных ответов подряд`"> ✓</small></span>
          <span class="rd">{{ m.word.r }}</span>
          <span class="tr">{{ m.word.t }}</span>
          <span class="mk-n">{{ m.stat.ok }} / <b>{{ m.stat.bad }}</b> <small>({{ pct(m.rate) }}% ошибок)</small></span>
        </div>
      </div>
      <button v-if="!all && rows.length > SHOW" class="chip" @click="all = true">Показать все {{ rows.length }}</button>
    </template>
    <p v-else class="cb-empty">Ошибок пока нет. Ошибёшься в слове в игре, тренажёре или «Сегодня», и оно появится здесь.</p>
  </div>
</template>

<style>
.study .mk-diary { margin: 0 0 22px; }
.study .mk-h { margin: 0 0 4px; padding: 0; border: 0; font-size: 18px; }
.study .mk-sub { margin: 0 0 12px; font-size: 14px; color: var(--muted); }
.study .mk-topic { margin: 0 0 10px; padding: 12px 16px; background: rgba(255, 255, 255, .7); border: 1px solid #fff; border-radius: 16px; }
.study .mk-topic header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; }
.study .mk-cnt { font-size: 13px; color: var(--muted); }
.study .mk-go { margin-left: auto; font-size: 14px; font-weight: 600; color: var(--accent); text-decoration: none; }
.study .mk-topic ul { margin: 6px 0 0; padding-left: 18px; font-size: 14px; }
.study .mk-topic small { color: var(--muted); }
</style>
