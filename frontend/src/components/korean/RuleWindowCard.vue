<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Icon from '@/components/Icon.vue'
import MarkStar from '@/components/korean/MarkStar.vue'
import AskAi from '@/components/korean/AskAi.vue'
import SentenceBreakdown from '@/components/korean/SentenceBreakdown.vue'
import { G, firstBlock } from '@/data/korean/grammar'
import { F, blk, blocksHtml } from '@/data/korean/render'
import { useShareCard } from '@/composables/useShareCard'
import type { WordWin } from '@/composables/useWordWindows'

/**
 * Окно правила: карточка грамматики (частица, окончание, связка) рядом со словами, без видео и фото.
 * Нажатие на пример внутри «Глубже» показывает его разбор под правилом; слова и правила в этом разборе открывают окна дальше.
 */
const props = defineProps<{
  win: WordWin
  /** слово или правило, из которого открыли это окно (подпись «из …») */
  from?: string
  /** что открыто справа: подсвечивается в разборе примера */
  nextN?: number
  nextG?: string
}>()
const emit = defineEmits<{ open: [word: { n: number; tense?: number }]; rule: [g: string]; close: [] }>()

const card = computed(() => G.find(c => c.id === props.win.g))
const isOk = computed(() => card.value?.st === 'ok')
const plain = (s: string) => s.replace(/\{[a-z]\|([^}]*)\}/g, '$1').replace(/<[^>]+>/g, '')
const html = computed(() => (card.value ? blocksHtml(card.value.b) : ''))

/** Пример, на который нажали: корейский текст без «가:» / «나:» и пояснений, и его перевод. */
const picked = ref<{ ko: string; ru: string } | null>(null)
watch(() => props.win.g, () => (picked.value = null))
function pickExample(e: MouseEvent) {
  const row = (e.target as HTMLElement | null)?.closest<HTMLElement>('details.deep .exl > div')
  if (!row) return
  const ko = row.querySelector(':scope > b')?.textContent ?? ''
  const text = ko.split(' — ')[0]!.replace(/^[가나]:\s*/, '').replace(/\s*\[[^\]]*\]\s*$/, '').trim()
  if (!text) return
  const ru = (row.querySelector(':scope > span')?.textContent ?? '').replace(/^[АБ]:\s*/, '').trim()
  picked.value = { ko: text, ru }
}

const ASK_QUICK = ['Объясни проще', 'Дай ещё примеры', 'Чем отличается от похожего правила?', 'Как не ошибаться?']
function askContext(): string {
  const c = card.value
  if (!c) return ''
  const body = c.b
    .map(blk)
    .join('\n')
    .replace(/<\/(p|li|tr|div|h\d)>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{[a-z]\|([^}]*)\}/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
  return `Правило из карточки: ${plain(c.ko)} (${plain(c.ru)})\nРаздел: ${c.s}\n${body}`.slice(0, 1400)
}

const { share, busy: sharing } = useShareCard()
function shareRule() {
  const c = card.value
  if (!c) return
  const formula = firstBlock(c.b, 'formula')
  const ex = firstBlock(c.b, 'ex')
  const lines = [formula ? plain(formula) : '', ...(ex ?? []).slice(0, 2).map(([k, r]) => `${plain(k)}  ${r}`)].filter(Boolean)
  void share({ kicker: c.l ? `правило · ${c.l}` : 'правило', title: plain(c.ko), sub: plain(c.ru), lines, icon: 'grammar' }, `правило-${c.id}`)
}
</script>

<template>
  <article v-if="card" class="ww-win ww-rule study sky" role="dialog" :aria-label="`Правило ${plain(card.ko)}`" :data-win="win.id">
    <button class="sm-x" type="button" aria-label="Закрыть окно" @click="emit('close')">✕</button>
    <div class="ww-body">
      <div v-if="from" class="ww-from">из «{{ from }}»</div>
      <header class="ww-head ww-rule-head">
        <div class="ww-titles">
          <h2 class="ww-rule-ko"><MarkStar kind="g" :id="card.id" /><span v-html="F(card.ko)"></span></h2>
          <div class="ww-tr">{{ card.ru }}</div>
          <div class="ww-tags">
            <span>{{ card.s }}</span>
            <span v-if="card.l">{{ card.l }}</span>
            <span :class="isOk ? 'ok' : 'soon'">{{ isOk ? 'пройдено' : 'ещё рано' }}</span>
          </div>
        </div>
      </header>
      <div :key="card.id" class="gb rich ww-rule-body" @click="pickExample" v-html="html"></div>
      <section v-if="picked" class="ww-sec ww-rule-ex">
        <div class="bd-title">Разбор примера</div>
        <SentenceBreakdown :key="picked.ko" :sentence="picked.ko" :translation="picked.ru" pickable :active-n="nextN" :active-g="nextG" @pick="emit('open', $event)" @rule="emit('rule', $event)" />
      </section>
      <AskAi :key="card.id" :context="askContext" :quick="ASK_QUICK" placeholder="Спроси про это правило…" />
      <footer class="ww-foot">
        <button class="share-btn" type="button" :disabled="sharing" @click="shareRule"><Icon name="picture" /> Поделиться правилом</button>
      </footer>
    </div>
  </article>
</template>
