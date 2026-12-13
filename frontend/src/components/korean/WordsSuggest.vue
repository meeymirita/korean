<script setup lang="ts">
import type { Suggest, SuggestSection } from '@/lib/wordSearches'

/** Подсказки под полем поиска «Слов»: частые и недавние запросы, пока поле пустое; совпадения, пока печатаешь (вид как у «Недавно искал» в большом словаре). */
defineProps<{ sections: SuggestSection[]; hi: string; canForget: boolean }>()
const emit = defineEmits<{ pick: [s: Suggest]; card: [s: Suggest]; forget: [s: Suggest]; clear: [] }>()
</script>

<template>
  <div class="wsg" role="listbox" aria-label="Подсказки поиска" @mousedown.prevent>
    <section v-for="(sec, si) in sections" :key="sec.title" class="wsg-sec">
      <div class="wsg-head">
        <span>{{ sec.title }}</span>
        <button v-if="si === sections.length - 1 && canForget && sec.items.some(i => i.own)" type="button" class="wsg-clear" @click="emit('clear')">очистить историю</button>
      </div>
      <div class="wsg-list">
        <div v-for="s in sec.items" :key="s.id" class="wsg-card" :class="{ hi: hi === s.id }" role="option" :aria-selected="hi === s.id">
          <button type="button" class="wsg-main" title="Открыть карточку слова" @click="emit('card', s)">
            <b lang="ko">{{ s.k }}</b>
            <span><template v-if="s.q !== s.k && s.own">«{{ s.q }}» · </template>{{ s.ru }}</span>
          </button>
          <small v-if="s.n && s.n > 1" class="wsg-n" :title="`Искал ${s.n} раз`">×{{ s.n }}</small>
          <div class="wsg-acts">
            <button type="button" @click="emit('card', s)">Карточка</button>
            <button type="button" title="Показать это слово в списке ниже" @click="emit('pick', s)">В словаре</button>
          </div>
          <button v-if="s.own && canForget" type="button" class="wsg-x" :aria-label="`Убрать «${s.q}» из истории`" title="Убрать из истории" @click="emit('forget', s)">✕</button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.wsg { margin-top: 12px; padding: 14px 16px 16px; border: 1px solid var(--line); border-radius: 22px; background: rgba(255, 255, 255, .72); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: var(--shadow); animation: wsg-rise .3s ease both; }
.wsg-sec + .wsg-sec { margin-top: 14px; }
.wsg-head { display: flex; align-items: center; justify-content: space-between; margin: 0 6px 8px; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--gold); }
.wsg-clear { padding: 0; border: 0; background: none; font: inherit; font-size: 12px; letter-spacing: 0; text-transform: none; color: var(--gold); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.wsg-list { display: flex; flex-wrap: wrap; gap: 8px; }
.wsg-card { position: relative; display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; min-width: 184px; max-width: 280px; border: 1px solid var(--line); border-radius: 16px; background: rgba(255, 255, 255, .7); transition: transform .15s, background .15s, box-shadow .15s, border-color .15s; }
.wsg-card:hover, .wsg-card.hi { transform: translateY(-2px); background: #fff; box-shadow: 0 8px 20px rgba(70, 55, 140, .16); }
.wsg-card.hi { border-color: var(--accent); }
.wsg-main { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; flex: 1; min-width: 0; padding: 8px 14px 10px; border: 0; background: none; text-align: left; font: inherit; color: var(--ink); cursor: pointer; }
.wsg-main b { font-size: 18px; font-weight: 700; }
.wsg-main span { max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--muted); }
.wsg-acts { position: absolute; z-index: 2; left: 6px; right: 6px; bottom: 4px; display: none; gap: 4px; padding: 0; background: #fff; white-space: nowrap; }
.wsg-card:hover .wsg-acts, .wsg-card:focus-within .wsg-acts, .wsg-card.hi .wsg-acts { display: flex; }
.wsg-acts button { flex: 1; padding: 3px 6px; border: 0; border-radius: 9px; background: rgba(143, 124, 240, .14); color: var(--gold); font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; transition: background .15s, color .15s; }
.wsg-acts button:hover { background: var(--gold); color: #fff; }
.wsg-acts button:last-child { background: rgba(214, 77, 169, .12); color: var(--pink); }
.wsg-acts button:last-child:hover { background: var(--pink); color: #fff; }
/* на телефоне и планшете наведения нет: кнопки выбора стоят под словом сразу */
@media (hover: none) { .wsg-acts { position: static; display: flex; flex-basis: 100%; margin: 0 8px 8px; } }
.wsg-n { align-self: flex-start; margin: 7px 0 0; padding: 1px 7px; border-radius: 99px; background: rgba(143, 124, 240, .16); color: var(--gold); font-size: 11px; font-weight: 700; }
.wsg-x { align-self: flex-start; margin: 5px 6px 0 0; padding: 2px 5px; border: 0; border-radius: 50%; background: none; color: var(--muted); font-size: 11px; line-height: 1; cursor: pointer; opacity: 0; transition: opacity .15s; }
.wsg-card:hover .wsg-x, .wsg-card.hi .wsg-x, .wsg-x:focus-visible { opacity: 1; }
.wsg-x:hover { color: var(--pink); }
@media (hover: none) { .wsg-x { opacity: .7; } }
@keyframes wsg-rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .wsg { animation: none; } .wsg-card { transition: none; } }
</style>
