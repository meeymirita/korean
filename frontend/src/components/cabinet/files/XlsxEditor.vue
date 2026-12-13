<script setup lang="ts">
import { computed, markRaw, nextTick, onMounted, reactive, ref, toRaw } from 'vue'
import { MAX_ROWS, buildXlsx, colName, openXlsx, refOf, setCell, xlsxChanges, type XSheet, type XlsxModel } from '@/lib/files/xlsx'
import { useToastStore } from '@/stores/toast'

/** Правка таблицы Excel: двойной щелчок или Enter по ячейке, Enter сохраняет ячейку, Esc отменяет. Формулы пишутся со знаком «=». */
const props = defineProps<{ data: ArrayBuffer; readonly: boolean }>()
const toast = useToastStore()
const state = reactive<{ model: XlsxModel | null; error: string }>({ model: null, error: '' })
const sheetNo = ref(0)
const shown = ref(100)
const sel = ref('A1')
const editing = ref('')
const draft = ref('')
const grid = ref<HTMLElement>()

onMounted(async () => {
  try {
    const m = await openXlsx(props.data)
    markRaw(m.zip)
    state.model = reactive(m) as XlsxModel
  } catch (e) {
    state.error = e instanceof Error ? e.message : 'не удалось открыть таблицу'
  }
})

const sheet = computed<XSheet | null>(() => state.model?.sheets[sheetNo.value] ?? null)
const rows = computed(() => Math.min(shown.value, sheet.value?.rows ?? 0))
const cols = computed(() => sheet.value?.cols ?? 0)
const summary = computed(() => (state.model ? xlsxChanges(state.model) : { count: 0, lines: [] as string[] }))
const dirty = computed(() => summary.value.count > 0)
const cell = (r: number, c: number) => sheet.value?.cells.get(refOf(r, c))
const selCell = computed(() => sheet.value?.cells.get(sel.value))
const edited = (ref: string) => !!sheet.value?.edits.has(ref)

function select(ref: string) {
  if (editing.value && editing.value !== ref) commit()
  sel.value = ref
}
function startEdit(ref: string, initial?: string) {
  if (props.readonly) return
  const c = sheet.value?.cells.get(ref)
  if (c?.locked) return void toast.info('Общую формулу нельзя править без поломки соседних ячеек')
  sel.value = ref
  editing.value = ref
  draft.value = initial ?? c?.raw ?? ''
  void nextTick(() => grid.value?.querySelector<HTMLInputElement>('input.ce')?.focus())
}
function commit() {
  const ref = editing.value
  if (!ref || !state.model || !sheet.value) return
  editing.value = ''
  const err = setCell(state.model, sheet.value, ref, draft.value)
  if (err) toast.error(err)
}
function cancel() {
  editing.value = ''
  void nextTick(() => grid.value?.focus())
}
function move(dr: number, dc: number) {
  const m = /^([A-Z]+)(\d+)$/.exec(sel.value)!
  const c = [...m[1]!].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0)
  const r = Number(m[2])
  const nr = Math.min(Math.max(1, r + dr), rows.value)
  const nc = Math.min(Math.max(1, c + dc), cols.value)
  sel.value = refOf(nr, nc)
  void nextTick(() => grid.value?.querySelector(`[data-ref="${sel.value}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
}
function onKey(e: KeyboardEvent) {
  if (editing.value || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'ArrowDown') (e.preventDefault(), move(1, 0))
  else if (e.key === 'ArrowUp') (e.preventDefault(), move(-1, 0))
  else if (e.key === 'ArrowLeft') (e.preventDefault(), move(0, -1))
  else if (e.key === 'ArrowRight' || e.key === 'Tab') (e.preventDefault(), move(0, e.shiftKey ? -1 : 1))
  else if (e.key === 'Enter' || e.key === 'F2') (e.preventDefault(), startEdit(sel.value))
  else if (e.key === 'Delete' || e.key === 'Backspace') (e.preventDefault(), !props.readonly && state.model && sheet.value && setCell(state.model, sheet.value, sel.value, ''))
  else if (e.key.length === 1) (e.preventDefault(), startEdit(sel.value, e.key))
}
function onEditKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    commit()
    move(1, 0)
    void nextTick(() => grid.value?.focus())
  } else if (e.key === 'Escape') {
    e.preventDefault()
    cancel()
  } else if (e.key === 'Tab') {
    e.preventDefault()
    commit()
    move(0, e.shiftKey ? -1 : 1)
    void nextTick(() => grid.value?.focus())
  }
}

defineExpose({
  dirty,
  changes: () => ({ count: summary.value.count, lines: summary.value.lines }),
  build: () => {
    if (editing.value) commit()
    return buildXlsx(toRaw(state.model!))
  },
})
</script>

<template>
  <div class="xe">
    <p v-if="state.error" class="err" role="alert">{{ state.error }}</p>
    <p v-else-if="!state.model" class="muted">Открываю таблицу…</p>
    <template v-else-if="sheet">
      <div class="xe-sheets" role="tablist">
        <button v-for="(s, i) in state.model.sheets" :key="s.path" type="button" role="tab" :aria-selected="i === sheetNo" :class="{ on: i === sheetNo }" @click="(commit(), (sheetNo = i), (shown = 100), (sel = 'A1'))">{{ s.name }}</button>
      </div>
      <div class="xe-bar">
        <b class="xe-ref">{{ sel }}</b>
        <span class="xe-raw" :class="{ f: selCell?.formula }">{{ selCell?.raw || '' }}</span>
        <span v-if="selCell?.formula && selCell.text" class="xe-val">значение: {{ selCell.text }}</span>
      </div>
      <p class="hint">Двойной щелчок или Enter: править ячейку. Стрелки и Tab ходят по таблице, Delete очищает. Формулы, форматы и оформление ячеек остаются; Excel пересчитает формулы при открытии.</p>
      <div ref="grid" class="xe-grid" tabindex="0" role="grid" aria-label="Таблица" @keydown="onKey">
        <table>
          <thead>
            <tr>
              <th class="rn"></th>
              <th v-for="c in cols" :key="c">{{ colName(c) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r">
              <th class="rn">{{ r }}</th>
              <td
                v-for="c in cols"
                :key="c"
                :data-ref="refOf(r, c)"
                :class="{ sel: sel === refOf(r, c), num: cell(r, c)?.kind === 'number' || cell(r, c)?.kind === 'date', ed: edited(refOf(r, c)), f: cell(r, c)?.formula, lk: cell(r, c)?.locked }"
                role="gridcell"
                @click="select(refOf(r, c))"
                @dblclick="startEdit(refOf(r, c))"
              >
                <input v-if="editing === refOf(r, c)" v-model="draft" class="ce" aria-label="Значение ячейки" @keydown="onEditKey" @blur="commit" />
                <template v-else>{{ cell(r, c)?.text || (cell(r, c)?.formula ? cell(r, c)?.raw : '') }}</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <button v-if="sheet.rows > rows" type="button" class="more" @click="shown += 100">Показать ещё строки ({{ rows }} из {{ sheet.rows }})</button>
      <p v-if="sheet.truncated" class="hint">Лист больше, чем показывается ({{ MAX_ROWS }} строк и 52 столбца). Остальное в файле остаётся как есть.</p>
    </template>
  </div>
</template>

<style scoped>
.xe { max-width: 1400px; margin: 0 auto; }
.hint, .muted { margin: 8px 0; color: #6f6a9c; font-size: 13px; }
.err { color: #b3261e; }
.xe-sheets { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
.xe-sheets button { padding: 6px 14px; border: 1px solid #e6e2f7; border-radius: 10px; background: #fff; color: #5b55a0; font: inherit; font-size: 13px; cursor: pointer; }
.xe-sheets button.on { color: #fff; border-color: transparent; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
.xe-bar { display: flex; align-items: center; gap: 12px; padding: 6px 10px; background: #fff; border: 1px solid #e6e2f7; border-radius: 10px; font-size: 13px; min-height: 34px; }
.xe-ref { min-width: 40px; color: #8f7cf0; }
.xe-raw { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #2f2c52; }
.xe-raw.f { font-family: ui-monospace, Menlo, monospace; color: #b83a92; }
.xe-val { color: #6f6a9c; }
.xe-grid { max-height: 62vh; overflow: auto; background: #fff; border: 1px solid #e6e2f7; border-radius: 10px; outline: none; }
.xe-grid:focus-visible { box-shadow: 0 0 0 2px rgba(143, 124, 240, .5); }
table { border-collapse: separate; border-spacing: 0; font-size: 13px; }
th { position: sticky; top: 0; z-index: 2; padding: 4px 10px; background: #f4f1ff; color: #6f6a9c; font-weight: 600; border-bottom: 1px solid #e6e2f7; border-right: 1px solid #ece9f8; }
th.rn { position: sticky; left: 0; z-index: 3; min-width: 38px; text-align: center; }
td { min-width: 96px; max-width: 320px; height: 26px; padding: 2px 8px; border-bottom: 1px solid #f0edfa; border-right: 1px solid #f0edfa; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: cell; color: #2f2c52; }
td.num { text-align: right; }
td.f { color: #b83a92; }
td.lk { background: #faf7ff; cursor: not-allowed; }
td.ed { background: #f6f3ff; box-shadow: inset 3px 0 0 #8f7cf0; }
td.sel { outline: 2px solid #8f7cf0; outline-offset: -2px; background: #fbfaff; }
.ce { width: 100%; min-width: 120px; padding: 0 2px; border: 0; background: transparent; font: inherit; color: inherit; outline: none; }
.more { margin-top: 8px; padding: 8px 14px; border: 1px solid #e6e2f7; border-radius: 10px; background: #fff; color: #5b55a0; font: inherit; cursor: pointer; }
</style>
