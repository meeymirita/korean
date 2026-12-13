<script setup lang="ts">
import type { DBlock, DPara } from '@/lib/files/docx'

/** Блоки документа Word: абзацы с правкой текста и таблицы (внутри ячейки снова блоки, поэтому компонент вызывает сам себя). */
defineProps<{ blocks: DBlock[]; readonly: boolean }>()
const emit = defineEmits<{ add: [DPara]; remove: [DPara] }>()

const clean = (el: EventTarget | null) => ((el as HTMLElement).innerText ?? '').replace(/\n$/, '')
const changed = (p: DPara) => !p.added && p.text !== p.orig
</script>

<template>
  <div class="blocks">
    <template v-for="b in blocks" :key="b.id">
      <div v-if="b.kind === 'p'" class="dp" :class="[b.heading ? `h${Math.min(b.heading, 3)}` : '', { list: b.list, bold: b.bold, locked: b.locked, added: b.added, changed: changed(b), removed: b.removed }]">
        <template v-if="b.removed">
          <s class="dp-t">{{ b.orig || '(пустой абзац)' }}</s>
          <button v-if="!readonly" type="button" class="dp-b" @click="b.removed = false">Вернуть</button>
        </template>
        <template v-else>
          <div
            class="dp-t"
            :data-pid="b.id"
            :contenteditable="!readonly && !b.locked ? 'plaintext-only' : 'false'"
            :tabindex="b.locked ? -1 : 0"
            :aria-label="b.locked ? 'Абзац с картинкой или полем: только чтение' : 'Абзац'"
            @input="b.text = clean($event.target)"
            @keydown.enter.exact.prevent="!readonly && !b.locked && emit('add', b)"
          >{{ b.orig }}</div>
          <span v-if="b.locked" class="dp-lock" title="В этом абзаце картинка или поле (оглавление, номер страницы): его текст не меняется, чтобы не сломать файл">только чтение</span>
          <span v-else-if="!readonly" class="dp-act">
            <button type="button" title="Новый абзац ниже (Enter)" @click="emit('add', b)">＋</button>
            <button type="button" title="Удалить абзац" @click="emit('remove', b)">✕</button>
          </span>
        </template>
      </div>
      <table v-else class="dt">
        <tbody>
          <tr v-for="(row, ri) in b.rows" :key="ri">
            <td v-for="(cell, ci) in row" :key="ci"><DocxBlocks :blocks="cell.blocks" :readonly="readonly" @add="emit('add', $event)" @remove="emit('remove', $event)" /></td>
          </tr>
        </tbody>
      </table>
    </template>
  </div>
</template>

<style scoped>
.blocks { display: grid; gap: 4px; }
.dp { position: relative; display: flex; align-items: flex-start; gap: 8px; padding: 2px 6px; border-radius: 8px; border-left: 3px solid transparent; }
.dp:hover, .dp:focus-within { background: #faf8ff; }
.dp.changed { border-left-color: #8f7cf0; background: #f6f3ff; }
.dp.added { border-left-color: #2e9d6a; background: #effaf4; }
.dp.removed { border-left-color: #c2410c; background: #fff4ee; color: #8b5a44; }
.dp-t { flex: 1; min-width: 0; padding: 3px 4px; border-radius: 6px; font-size: 15px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; outline: none; color: #2f2c52; min-height: 1.55em; }
.dp-t[contenteditable='plaintext-only']:focus { box-shadow: 0 0 0 2px rgba(143, 124, 240, .45); background: #fff; }
.h1 .dp-t { font-size: 24px; font-weight: 800; }
.h2 .dp-t { font-size: 20px; font-weight: 700; }
.h3 .dp-t { font-size: 17px; font-weight: 700; }
.bold .dp-t { font-weight: 700; }
.list .dp-t::before { content: '• '; color: #8f7cf0; }
.locked .dp-t { color: #6f6a9c; }
.dp-lock { flex: none; padding: 2px 8px; border-radius: 99px; background: #efecfb; color: #6f6a9c; font-size: 11px; }
.dp-act { flex: none; display: flex; gap: 4px; opacity: 0; transition: opacity .15s; }
.dp:hover .dp-act, .dp:focus-within .dp-act { opacity: 1; }
.dp-act button, .dp-b { width: 26px; height: 26px; border: 1px solid #e6e2f7; border-radius: 8px; background: #fff; color: #5b55a0; cursor: pointer; font: inherit; font-size: 13px; }
.dp-b { width: auto; padding: 0 10px; }
.dp-act button:focus-visible, .dp-b:focus-visible { outline: 2px solid #8f7cf0; outline-offset: 1px; }
.dt { width: 100%; border-collapse: collapse; margin: 6px 0; }
.dt td { vertical-align: top; padding: 4px; border: 1px solid #e6e2f7; }
@media (hover: none) { .dp-act { opacity: 1; } }
</style>
