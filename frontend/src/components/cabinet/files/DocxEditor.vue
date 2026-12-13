<script setup lang="ts">
import { computed, markRaw, nextTick, onMounted, reactive, ref, toRaw } from 'vue'
import { allParagraphs, buildDocx, docxChanges, newParagraphAfter, openDocx, type DPara, type DocxModel } from '@/lib/files/docx'
import DocxBlocks from '@/components/cabinet/files/DocxBlocks.vue'

/** Правка текста Word: абзацы и ячейки таблиц, новые и удалённые абзацы. Всё остальное в файле остаётся как было. */
const props = defineProps<{ data: ArrayBuffer; readonly: boolean }>()
const state = reactive<{ model: DocxModel | null; error: string }>({ model: null, error: '' })
const root = ref<HTMLElement>()

onMounted(async () => {
  try {
    const m = await openDocx(props.data)
    // блоки отдаём модели уже «живыми»: список и вложенные ячейки меняются через них, и страница это видит
    markRaw(m.zip)
    state.model = reactive(m) as DocxModel
  } catch (e) {
    state.error = e instanceof Error ? e.message : 'не удалось открыть документ'
  }
})

const summary = computed(() => (state.model ? docxChanges(state.model) : { changed: 0, added: 0, removed: 0, lines: [] as string[] }))
const dirty = computed(() => summary.value.lines.length > 0)

async function add(p: DPara) {
  if (!state.model || props.readonly) return
  const np = newParagraphAfter(state.model, p)
  await nextTick()
  root.value?.querySelector<HTMLElement>(`[data-pid="${np.id}"]`)?.focus()
}
function remove(p: DPara) {
  if (props.readonly || p.locked) return
  p.removed = true
}

defineExpose({
  dirty,
  changes: () => ({ count: summary.value.lines.length, lines: summary.value.lines }),
  build: () => buildDocx(toRaw(state.model!)),
  paragraphs: () => (state.model ? allParagraphs(state.model.blocks).length : 0),
})
</script>

<template>
  <div ref="root" class="dx">
    <p v-if="state.error" class="err" role="alert">{{ state.error }}</p>
    <p v-else-if="!state.model" class="muted">Открываю документ…</p>
    <template v-else>
      <p class="hint">Правится текст абзацев и ячеек таблиц. Enter добавляет абзац ниже, Shift+Enter переносит строку. Шрифты, картинки, колонтитулы и таблицы остаются как в файле.</p>
      <DocxBlocks :blocks="state.model.blocks" :readonly="readonly" @add="add" @remove="remove" />
    </template>
  </div>
</template>

<style scoped>
.dx { max-width: 860px; margin: 0 auto; padding: 18px 20px 40px; background: #fff; border-radius: 14px; box-shadow: 0 2px 14px rgba(120, 110, 200, .12); min-height: 60vh; }
.hint, .muted { margin: 0 0 14px; color: #6f6a9c; font-size: 13px; }
.err { color: #b3261e; }
</style>
