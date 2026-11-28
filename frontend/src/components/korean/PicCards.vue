<script setup lang="ts">
import { computed, ref } from 'vue'
import UiSearch from '@/components/ui/UiSearch.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import { CATN, D } from '@/data/korean/words'
import { norm } from '@/data/korean/render'
import { picThumb } from '@/data/korean/word-pics'

/**
 * Вкладка «Картинки» на странице повторения: все слова, у которых есть картинка. Лицо карточки рисунок, нажатие переворачивает на слово, чтение, перевод и пример.
 * Поиск по слову, чтению и переводу, фильтр по теме словаря. Ничего не сохраняет и в прогресс не идёт.
 */
const flipped = ref<Set<string>>(new Set())
const q = ref('')
const cat = ref('')

const all = D.filter(w => picThumb(w.k)).map(w => ({ w, pic: picThumb(w.k) }))
const shown = computed(() => {
  const s = norm(q.value.trim())
  return all.filter(c => (!cat.value || c.w.c.includes(cat.value)) && (!s || c.w.k.includes(s) || c.w.fr.includes(s) || c.w.ft.includes(s)))
})
const isOpen = (k: string) => flipped.value.has(k)
const toggle = (k: string) => {
  const n = new Set(flipped.value)
  if (!n.delete(k)) n.add(k)
  flipped.value = n
}
const allOpen = computed(() => shown.value.length > 0 && shown.value.every(c => isOpen(c.w.k)))
const flipAll = () => (flipped.value = allOpen.value ? new Set() : new Set(shown.value.map(c => c.w.k)))
</script>

<template>
  <section class="wp" aria-label="Картинки к словам">
    <header class="wp-head">
      <UiSearch v-model="q" class="wp-q" placeholder="Найти слово, чтение или перевод" aria-label="Поиск по картинкам" autocomplete="off" />
      <UiSelect v-model="cat" aria-label="Тема слов">
        <option value="">Все темы</option>
        <option v-for="(name, c) in CATN" :key="c" :value="c">{{ name }}</option>
      </UiSelect>
      <span class="wp-n">{{ shown.length }} из {{ all.length }}</span>
      <button type="button" class="wp-all" :disabled="!shown.length" @click="flipAll">{{ allOpen ? 'Скрыть все слова' : 'Показать все слова' }}</button>
    </header>
    <p class="wp-hint">Угадай слово по картинке и нажми на карточку, чтобы проверить.</p>
    <div class="wp-grid">
      <button v-for="c in shown" :key="c.w.k" type="button" class="wp-card" :class="{ open: isOpen(c.w.k) }" :aria-pressed="isOpen(c.w.k)" :aria-label="isOpen(c.w.k) ? `${c.w.k}: ${c.w.t}` : 'Карточка с картинкой, нажми, чтобы увидеть слово'" @click="toggle(c.w.k)">
        <span class="wp-face wp-front" :aria-hidden="isOpen(c.w.k)">
          <img :src="c.pic" alt="" loading="lazy" width="256" height="256" />
        </span>
        <span class="wp-face wp-back" :aria-hidden="!isOpen(c.w.k)">
          <b lang="ko">{{ c.w.k }}</b>
          <i>{{ c.w.r }}</i>
          <strong>{{ c.w.t }}</strong>
          <em lang="ko">{{ c.w.s }}</em>
        </span>
      </button>
    </div>
    <p v-if="!shown.length" class="wp-hint">Ничего не нашлось.</p>
  </section>
</template>

<style scoped>
.wp-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin: 4px 0 8px; }
.wp-q { flex: 1 1 240px; max-width: 360px; }
.wp-n { color: var(--muted); font-size: 14px; }
.wp-all { height: 34px; padding: 0 16px; border: 1.5px solid var(--ui-line, #e3d9ff); border-radius: 999px; background: #fff; color: var(--ui-ink, #2a2340); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.wp-all:hover:not(:disabled) { border-color: var(--ui-accent, #7c5cff); }
.wp-all:disabled { opacity: .5; cursor: default; }
.wp-hint { margin: 0 0 12px; color: var(--muted); font-size: 14px; }
.wp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; }
.wp-card { position: relative; display: grid; aspect-ratio: 1 / 1; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; perspective: 900px; }
.wp-face { grid-area: 1 / 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 8px; text-align: center; border-radius: 22px; background: #fff; border: 1px solid var(--ui-line, #e3d9ff); box-shadow: 0 8px 22px rgba(100, 87, 170, .14); backface-visibility: hidden; -webkit-backface-visibility: hidden; transition: transform .6s cubic-bezier(.2, .75, .25, 1); overflow: hidden; }
.wp-front { background: linear-gradient(160deg, #fff, #f6f0ff); }
.wp-front img { width: 100%; height: 100%; object-fit: contain; border-radius: 16px; }
.wp-back { transform: rotateY(180deg); padding: 14px; background: linear-gradient(160deg, #fff4fa, #eef3ff); }
.wp-card.open .wp-front { transform: rotateY(-180deg); }
.wp-card.open .wp-back { transform: rotateY(0); }
.wp-back b { font-size: 36px; font-weight: 800; line-height: 1.1; overflow-wrap: anywhere; }
.wp-back i { font-style: normal; color: var(--muted); font-size: 14px; }
.wp-back strong { font-size: 19px; }
.wp-back em { font-style: normal; color: var(--muted); font-size: 13px; line-height: 1.35; }
.wp-card:focus-visible { outline: 2px solid var(--ui-accent, #7c5cff); outline-offset: 4px; border-radius: 22px; }
@media (prefers-reduced-motion: reduce) { .wp-face { transition: none; } }
</style>
