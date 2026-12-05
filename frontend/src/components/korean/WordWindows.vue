<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import WordWindowCard from '@/components/korean/WordWindowCard.vue'
import RuleWindowCard from '@/components/korean/RuleWindowCard.vue'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { useWordWindows, type WordWin } from '@/composables/useWordWindows'
import { D } from '@/data/korean/words'
import { G } from '@/data/korean/grammar'

/**
 * Окна слов и правил по центру экрана (страница «Слова»): первое по центру, каждое новое встаёт справа от всех открытых,
 * ничего не закрывается само. ✕ закрывает только своё окно, Esc и нажатие мимо окон закрывают последнее.
 * Внизу ряд блоков по одному на окно: нажатие подвозит окно в центр.
 */
const { wins, focus, open, openRule, close, closeLast, closeAll, setTense } = useWordWindows()
const grammar = useGrammarModal()
const row = ref<HTMLElement>()

/** подпись окна для «из …»: слово или название правила */
const labelOf = (w: WordWin) => (w.kind === 'rule' ? G.find(c => c.id === w.g)?.ko.replace(/\{[a-z]\|([^}]*)\}/g, '$1').replace(/<[^>]+>/g, '') : D.find(d => d.n === w.n)?.k)

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !wins.value.length) return
  // в поле ввода («Спросить ИИ») Esc окон не закрывает; поверх окон может лежать карточка правила из окна грамматики: Esc сначала закрывает её
  const tag = (e.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || grammar.current.value) return
  closeLast()
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  document.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
  closeAll()
})

/**
 * Окно, которое видно не целиком (выглядывает из-за края): нажатие в пустое место окна плавно подвозит его в центр,
 * (нажатие на кнопку, карточку или ссылку внутри работает сразу, без переезда). Такие окна помечены классом ww-peek.
 */
const peekIds = ref<Set<number>>(new Set())
const hidden = (el: Element) => {
  const r = el.getBoundingClientRect()
  const b = row.value!.getBoundingClientRect()
  if (!r.width) return false // нет раскладки (тестовый DOM)
  return r.left < b.left + 4 || r.right > b.right - 4
}
/** окно, которое сейчас ближе всего к середине ряда: оно подсвечено внизу в ряду блоков */
const activeId = ref(0)
function updatePeek() {
  if (!row.value) return
  const next = new Set<number>()
  const mid = row.value.getBoundingClientRect().left + row.value.clientWidth / 2
  let best = Infinity
  row.value.querySelectorAll<HTMLElement>('[data-win]').forEach(el => {
    const id = Number(el.dataset.win)
    if (hidden(el)) next.add(id)
    const r = el.getBoundingClientRect()
    const d = Math.abs(r.left + r.width / 2 - mid)
    if (r.width && d < best) {
      best = d
      activeId.value = id
    }
  })
  peekIds.value = next
}
/** блок внизу: плавно подвозит окно в центр */
function goTo(id: number) {
  row.value?.querySelector<HTMLElement>(`[data-win="${id}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
}
/** подпись и подсказка блока внизу: у слова корейское слово и перевод, у правила название и смысл */
const dockOf = (w: WordWin) => {
  if (w.kind === 'rule') {
    const c = G.find(x => x.id === w.g)
    return { ko: labelOf(w) ?? w.g, title: c ? `Правило: ${c.ru}` : 'Правило' }
  }
  const d = D.find(x => x.n === w.n)
  return { ko: d?.k ?? '', title: d ? `${d.r} — ${d.t}` : '' }
}
let raf = 0
const onScroll = () => {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(updatePeek)
}
function bringIn(e: MouseEvent) {
  const el = e.currentTarget as HTMLElement
  // кнопки, ссылки и карточки работают сразу, даже в окне, которое видно не целиком: переезд только от нажатия в пустое место
  if ((e.target as HTMLElement).closest('button, a, summary, input, textarea, [role=button]') || !row.value || !hidden(el)) return
  e.preventDefault()
  e.stopPropagation()
  el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
}
watch(wins, async () => {
  await nextTick()
  updatePeek()
  setTimeout(updatePeek, 450)
}, { deep: true, flush: 'post' })

/** подпись «из …»: окно, из которого открыли это (если оно ещё открыто) */
const fromOf = (w: WordWin) => {
  const p = w.from === undefined ? undefined : wins.value.find(x => x.id === w.from)
  return p ? labelOf(p) : undefined
}

// пока окна открыты, страница под ними не прокручивается
watch(() => wins.value.length > 0, on => (document.body.style.overflow = on ? 'hidden' : ''))
// к новому (или повторно нажатому) окну ряд переезжает плавно: новое встаёт у правого края, уже открытое подвозится в центр
watch(focus, async f => {
  if (!f.id) return
  await nextTick()
  const el = row.value?.querySelector<HTMLElement>(`[data-win="${f.id}"]`)
  if (!el) return
  if (f.fresh) el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
  else if (hidden(el)) el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
})
</script>

<template>
  <Teleport to="body">
    <Transition name="ww-fade">
      <div v-if="wins.length" class="ww" @click.self="closeLast">
        <div ref="row" class="ww-row" @click.self="closeLast" @scroll.passive="onScroll">
          <TransitionGroup name="ww" tag="div" class="ww-list">
            <component
              :is="w.kind === 'rule' ? RuleWindowCard : WordWindowCard"
              v-for="(w, i) in wins"
              :key="w.id"
              :win="w"
              :from="fromOf(w)"
              :next-n="wins[i + 1]?.kind === 'word' ? wins[i + 1]!.n : undefined"
              :next-g="wins[i + 1]?.kind === 'rule' ? wins[i + 1]!.g : undefined"
              :class="{ 'ww-peek': peekIds.has(w.id) }"
              @click.capture="bringIn"
              @open="open($event.n, { after: w.id, tense: $event.tense })"
              @rule="openRule($event, { after: w.id })"
              @close="close(w.id)"
              @tense="setTense(w.id, $event)"
            />
          </TransitionGroup>
        </div>
        <nav class="ww-dock" :class="{ show: wins.length > 1 }" aria-label="Открытые окна" @click.self="closeLast">
          <div v-for="(w, i) in wins" :key="w.id" class="ww-tab" :class="{ on: w.id === activeId, rule: w.kind === 'rule' }">
            <button type="button" class="ww-tab-go" :title="dockOf(w).title" @click="goTo(w.id)">{{ dockOf(w).ko }}</button>
            <button type="button" class="ww-tab-x" aria-label="Закрыть окно" @click="close(w.id)">✕</button>
          </div>
        </nav>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
/* слой 48: ниже окна грамматики (50), чтобы «Правило →» открывалось поверх, выше поиска (45) */
.ww { position: fixed; inset: 0; z-index: 48; display: flex; flex-direction: column; background: rgba(32, 38, 92, .55); }
.ww-row { display: flex; flex: 1 1 auto; min-height: 0; align-items: center; gap: 16px; width: 100%; padding: 22px 24px 8px; overflow-x: auto; overflow-y: hidden; justify-content: flex-start; }
/* первое окно стоит по центру и не двигается, когда рядом открывают новые: новые встают справа, а ряд листается */
.ww-list > .ww-win:first-child { margin-left: max(0px, calc((100vw - min(900px, 100vw - 28px)) / 2 - 24px)); }
/* окна не сжимаются: каждое своей ширины, ряд листается вбок */
.ww-list { display: contents; }
/* ряд блоков внизу: по одному на открытое окно, нажатие подвозит окно в центр; места под него всегда оставлено, чтобы окна не прыгали */
.ww-dock { flex: 0 0 auto; display: flex; justify-content: safe center; gap: 8px; max-width: 100%; height: 52px; padding: 4px 24px 12px; overflow-x: auto; scrollbar-width: none; opacity: 0; pointer-events: none; transition: opacity .15s; }
.ww-dock::-webkit-scrollbar { display: none; }
.ww-dock.show { opacity: 1; pointer-events: auto; }
.ww-tab { flex: 0 0 auto; display: inline-flex; align-items: center; border-radius: 99px; background: rgba(255, 255, 255, .72); border: 1px solid #fff; box-shadow: 0 4px 10px -6px rgba(40, 38, 90, .6); transition: background .15s, box-shadow .15s; }
.ww-tab.rule { background: rgba(255, 241, 250, .78); }
.ww-tab.on { background: linear-gradient(100deg, #e86bc0, #d64da9); border-color: transparent; color: #fff; }
.ww-tab-go { padding: 6px 4px 6px 14px; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--ko); font-size: 15px; font-weight: 700; color: inherit; background: none; border: 0; cursor: pointer; }
.ww-tab.rule:not(.on) .ww-tab-go { color: #d64da9; }
.ww-tab-x { width: 24px; height: 24px; margin-right: 4px; padding: 0; font-size: 10px; color: inherit; opacity: .55; background: none; border: 0; border-radius: 50%; cursor: pointer; }
.ww-tab-x:hover { opacity: 1; background: rgba(0, 0, 0, .1); }
.ww-win.ww-peek { cursor: pointer; }
.ww-win.ww-peek * { cursor: pointer; }
.ww .ww-win.study { position: relative; flex: 0 0 auto; min-height: 0; width: min(900px, calc(100vw - 28px)); height: min(860px, calc(100vh - 112px)); overflow: hidden; padding: 0; 
  background: linear-gradient(160deg, #fff 0%, #fdf3fb 55%, #eef4ff 100%); border: 1px solid #fff; border-radius: 28px; box-shadow: 0 14px 32px -12px rgba(80, 70, 160, .5); contain: layout paint; }
.ww-body { height: 100%; overflow-y: auto; padding: 30px 32px 26px; scrollbar-width: thin; scrollbar-color: rgba(143, 124, 240, .45) transparent; }
/* полоса прокрутки внутри скруглённой карточки: не выходит за углы, отступ сверху и снизу */
.ww-body::-webkit-scrollbar { width: 10px; }
.ww-body::-webkit-scrollbar-track { margin: 22px 0; background: transparent; }
.ww-body::-webkit-scrollbar-thumb { background: rgba(143, 124, 240, .45); border-radius: 99px; border: 2px solid transparent; background-clip: content-box; }
.ww-row { scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, .6) transparent; }
.ww-row::-webkit-scrollbar { height: 10px; }
.ww-row::-webkit-scrollbar-track { margin: 0 24px; background: transparent; }
.ww-row::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, .6); border-radius: 99px; border: 2px solid transparent; background-clip: content-box; }
.ww-win .sm-x { position: absolute; top: 14px; right: 16px; z-index: 2; width: 32px; height: 32px; border: 0; border-radius: 50%; background: rgba(143, 124, 240, .12); color: var(--muted); font-size: 14px; cursor: pointer; transition: background .15s; }
.ww-win .sm-x:hover { background: rgba(214, 77, 169, .18); color: var(--pink); }
.ww-from { margin: 0 40px 8px 0; font-size: 12.5px; font-weight: 600; color: var(--muted); }
.ww-head { display: flex; align-items: center; gap: 14px; margin: 0 40px 14px 0; }
.ww-pic { flex: 0 0 auto; width: 72px; height: 72px; border-radius: 18px; object-fit: contain; background: #fff; border: 1px solid var(--line); }
.ww-titles { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 14px; min-width: 0; }
.ww-ko { display: flex; align-items: center; gap: 6px; font-family: var(--ko); font-size: 40px; font-weight: 700; line-height: 1.15; overflow-wrap: anywhere; }
.ww-rd { font-size: 14px; color: var(--muted); }
.ww-tr { font-size: 21px; font-weight: 600; line-height: 1.3; }
.ww-tr .w-extra { display: inline-block; margin-left: 8px; padding: 1px 9px; border-radius: 99px; background: rgba(150, 130, 230, .14); color: var(--muted); font-size: 12px; font-weight: 600; white-space: nowrap; vertical-align: middle; }
.ww-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.ww-rule-ko { display: flex; align-items: center; gap: 6px; margin: 0; font-family: var(--ko); font-size: 40px; font-weight: 700; line-height: 1.15; overflow-wrap: anywhere; }
.ww-rule-head { margin-bottom: 6px; }
.ww-win.ww-rule .gb { padding: 0; overflow: visible; }
.ww-tags span.ok { background: var(--ok-bg); color: var(--ok); }
.ww-tags span.soon { background: var(--bad-bg); color: var(--bad); }
.ww-rule-ex { margin-top: 18px; padding-top: 4px; border-top: 1px solid var(--line); }
.ww-tags span { padding: 2px 10px; border-radius: 99px; background: rgba(143, 124, 240, .12); color: #6c5bd6; font-size: 12px; font-weight: 600; }
/* формы по временам: три плитки, нажатие переключает пример ниже */
.ww-tenses { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 4px 0 16px; }
.ww-tense { display: flex; flex-direction: column; gap: 2px; padding: 9px 8px; font: inherit; text-align: center; color: var(--ink); background: rgba(255, 255, 255, .75); border: 1px solid #fff; border-radius: 14px; cursor: pointer; transition: background .15s, box-shadow .15s, transform .15s; }
.ww-tense:hover { transform: translateY(-1px); box-shadow: 0 6px 14px -8px rgba(80, 70, 160, .5); }
.ww-tense.on { background: linear-gradient(100deg, #e86bc0, #d64da9); border-color: transparent; color: #fff; box-shadow: 0 8px 18px -8px rgba(214, 77, 169, .6); }
.ww-tl { font-size: 11.5px; font-weight: 600; opacity: .8; }
.ww-tf { font-family: var(--ko); font-size: 17px; font-weight: 700; overflow-wrap: anywhere; }
.ww-sec { margin-top: 4px; }
.ww-win .bd-ko { font-size: 30px; }
.ww-win .bd-tr { font-size: 17px; }
.ww-win .bd-cards { gap: 12px; }
.ww-win .bd-card { flex: 1 1 200px; min-width: 200px; max-width: 320px; padding: 12px 16px; }
.ww-win .bd-k { font-size: 24px; }
.ww-win .bd-g { font-size: 15px; }
.ww-roots, .ww-sim { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.ww-sim .chip { cursor: pointer; font: inherit; font-size: 14px; color: var(--ink); }
.ww-root { padding: 5px 12px; border-radius: 99px; background: rgba(255, 255, 255, .8); border: 1px solid var(--line); font-size: 13.5px; }
.ww-root b { margin-right: 4px; font-family: var(--ko); font-size: 16px; color: #d64da9; }
.ww-foot { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.ww-foot .share-btn { margin: 0; text-decoration: none; }
.ww-foot .share-btn + .share-btn { margin-left: 0; }

/* появление: затемнение плавно, окна выезжают и чуть вырастают; закрытое уезжает вправо */
.ww-fade-enter-active, .ww-fade-leave-active { transition: opacity .2s ease; }
.ww-fade-enter-from, .ww-fade-leave-to { opacity: 0; }
.ww-enter-active, .ww-leave-active { transition: opacity .16s ease; }
.ww-enter-from, .ww-leave-to { opacity: 0; }
.ww-leave-active { position: relative; }
@media (max-width: 700px) {
  .ww-row { padding: 14px; gap: 12px; }
  .ww .ww-win.study { width: calc(100vw - 28px); }
  .ww-body { padding: 22px 18px 18px; }
  .ww-win .bd-card { min-width: 0; flex-basis: 150px; }
  .ww-ko { font-size: 36px; }
  .ww-pic { width: 56px; height: 56px; }
}
@media (prefers-reduced-motion: reduce) {
  .ww-fade-enter-active, .ww-fade-leave-active, .ww-enter-active, .ww-leave-active, .ww-tense { transition: none; }
}
</style>
