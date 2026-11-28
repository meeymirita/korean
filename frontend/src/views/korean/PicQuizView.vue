<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { mistakeWords } from '@/data/mistakes'
import { PIC_ROUND, picRounds, type PicRound } from '@/data/korean/pic-quiz'
import { burst, cascade, pop, shake } from '@/lib/fx'
import { newRound, useProgressStore } from '@/stores/progress'

/**
 * «Угадай по картинке»: слово и шесть картинок, нужно нажать ту, что подходит (или клавиши 1–6). После ответа показываются перевод и пример.
 * Серия из 10 слов, сначала слова с ошибками; ответ идёт в общий прогресс слова (`trainer`, режим `pics`).
 */
const progress = useProgressStore()
const round = newRound()
const weak = () => mistakeWords(progress.data, 30).map(m => m.word.k)
const rounds = ref<PicRound[]>(picRounds(PIC_ROUND, weak()))
const idx = ref(0)
/** номер нажатой картинки или -1 */
const picked = ref(-1)
const right = ref(0)
const missed = ref<PicRound[]>([])
const gridEl = ref<HTMLElement>()

const cur = computed(() => rounds.value[idx.value])
const finished = computed(() => idx.value >= rounds.value.length)
const answered = computed(() => picked.value >= 0)

function choose(i: number) {
  const r = cur.value
  if (!r || answered.value) return
  picked.value = i
  const ok = i === r.correct
  if (ok) right.value++
  else {
    missed.value = [...missed.value, r]
    shake(gridEl.value?.children[i] as HTMLElement | undefined)
  }
  progress.record({ word: r.word.k, ok, source: 'trainer', mode: 'pics', detail: { q: r.word.k, a: r.word.t, y: ok ? undefined : r.options[i]!.k, r: round } })
  if (ok) pop(gridEl.value?.children[i] as HTMLElement | undefined)
}
function next() {
  if (!answered.value) return
  picked.value = -1
  idx.value++
  if (finished.value) {
    const el = gridEl.value
    if (!missed.value.length) burst(window.innerWidth / 2, window.innerHeight / 3, 26)
    void el
  } else cascade(gridEl.value ? [gridEl.value] : [])
}
function again() {
  rounds.value = picRounds(PIC_ROUND, weak())
  idx.value = 0
  picked.value = -1
  right.value = 0
  missed.value = []
}
function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).tagName === 'INPUT') return
  if (finished.value) {
    if (e.key === 'Enter') again()
    return
  }
  if (/^[1-6]$/.test(e.key)) choose(Number(e.key) - 1)
  else if (e.key === 'Enter') next()
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
const stateOf = (i: number) => (!answered.value ? '' : i === cur.value!.correct ? 'ok' : i === picked.value ? 'bad' : 'dim')
</script>

<template>
  <div class="wrap pq">
    <SectionHead id="pics" />
    <template v-if="!finished && cur">
      <p class="pq-step">{{ idx + 1 }} из {{ rounds.length }} <span class="pq-kbd">нажми картинку или клавишу 1–6</span></p>
      <div class="pq-word" lang="ko">{{ cur.word.k }}<small>{{ cur.word.r }}</small></div>
      <div class="pq-main">
        <div ref="gridEl" class="pq-grid" role="group" aria-label="Выбери картинку к слову">
          <button v-for="(o, i) in cur.options" :key="o.k" type="button" class="pq-opt" :class="stateOf(i)" :aria-label="`Картинка ${i + 1}`" :disabled="answered" @click="choose(i)">
            <img :src="o.url" alt="" />
            <span class="pq-n">{{ i + 1 }}</span>
          </button>
        </div>
        <!-- ответ справа от картинок (на узком экране под ними) -->
        <aside v-if="answered" class="pq-res" :class="picked === cur.correct ? 'ok' : 'bad'" aria-live="polite">
          <b>{{ picked === cur.correct ? 'Верно' : 'Не то' }}</b>
          <span class="pq-ko" lang="ko">{{ cur.word.k }}</span>
          <span class="pq-ru">{{ cur.word.t }}</span>
          <small v-if="cur.word.s" lang="ko">{{ cur.word.s }}</small>
          <button type="button" class="pq-next" @click="next">{{ idx + 1 >= rounds.length ? 'Закончить' : 'Дальше' }} <kbd>Enter</kbd></button>
        </aside>
      </div>
    </template>
    <section v-else class="pq-end" aria-live="polite">
      <div class="pq-score">{{ right }} <small>из {{ rounds.length }}</small></div>
      <p>{{ missed.length ? 'Слова с ошибками вернутся в следующих сериях.' : 'Все картинки угаданы!' }}</p>
      <ul v-if="missed.length" class="pq-miss">
        <li v-for="m in missed" :key="m.word.k"><span lang="ko">{{ m.word.k }}</span> — {{ m.word.t }}</li>
      </ul>
      <button type="button" class="pq-next" @click="again">Ещё серия <kbd>Enter</kbd></button>
    </section>
  </div>
</template>

<style scoped>
.pq-step { margin: 4px 0 6px; color: var(--muted); font-size: 14px; }
.pq-kbd { margin-left: 10px; font-size: 12.5px; }
.pq-word { font-family: var(--ko); font-size: clamp(44px, 8vw, 84px); font-weight: 700; line-height: 1.05; margin: 4px 0 14px; }
.pq-word small { display: block; font-family: inherit; font-size: 16px; font-weight: 500; color: var(--muted); margin-top: 4px; }
.pq-main { display: grid; grid-template-columns: minmax(0, 720px) minmax(240px, 340px); gap: 22px; align-items: start; }
.pq-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.pq-opt { position: relative; aspect-ratio: 1; padding: 6px; border: 2px solid var(--ui-line, #e3d9ff); border-radius: 20px; background: #fff; cursor: pointer; box-shadow: 0 6px 18px rgba(100, 87, 170, .12); transition: border-color .15s, transform .15s, opacity .2s; }
.pq-opt:hover:not(:disabled) { border-color: var(--ui-accent, #7c5cff); transform: translateY(-2px); }
.pq-opt:disabled { cursor: default; }
.pq-opt img { width: 100%; height: 100%; object-fit: contain; border-radius: 14px; display: block; }
.pq-opt.ok { border-color: var(--ok, #2e9e6b); background: var(--ok-bg, #e8f7ef); }
.pq-opt.bad { border-color: #d6455d; background: #fff0f3; }
.pq-opt.dim { opacity: .45; }
.pq-n { position: absolute; left: 10px; top: 8px; min-width: 22px; padding: 1px 6px; border-radius: 8px; background: rgba(255, 255, 255, .9); font-size: 12px; font-weight: 700; color: var(--muted); }
.pq-res { position: sticky; top: 18px; display: grid; gap: 6px; padding: 16px 18px; border-radius: 18px; border: 2px solid var(--line); background: #fff; font-size: 16px; }
.pq-res > b { font-size: 18px; }
.pq-ko { font-family: var(--ko); font-size: 40px; font-weight: 700; line-height: 1.1; }
.pq-ru { font-size: 20px; font-weight: 600; }
.pq-res.ok { border-color: var(--ok, #2e9e6b); }
.pq-res.bad { border-color: #d6455d; }
.pq-res small { display: block; margin-top: 4px; color: var(--muted); font-size: 14px; }
.pq-next { display: inline-flex; align-items: center; gap: 8px; margin-top: 10px; height: 42px; padding: 0 22px; border: 0; border-radius: 999px; background: var(--ui-accent, #7c5cff); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.pq-next kbd { font: inherit; font-size: 11.5px; padding: 1px 6px; border-radius: 6px; background: rgba(255, 255, 255, .28); }
.pq-end { max-width: 520px; margin-top: 10px; }
.pq-score { font-size: 64px; font-weight: 800; line-height: 1; }
.pq-score small { font-size: 20px; font-weight: 500; color: var(--muted); }
.pq-miss { padding-left: 20px; display: grid; gap: 4px; }
@media (max-width: 900px) { .pq-main { grid-template-columns: 1fr; } .pq-res { position: static; } }
@media (max-width: 520px) { .pq-grid { gap: 8px; } .pq-opt { padding: 3px; border-radius: 14px; } }
</style>
