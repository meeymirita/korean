<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useModalFocus } from '@/composables/useModalFocus'
import { askConfirm } from '@/composables/useConfirm'
import { useToastStore } from '@/stores/toast'
import { formatSize } from '@/stores/images'
import { KIND_LABEL, VersionConflict, useFilesStore, type FileItem } from '@/stores/files'
import { saveAs } from '@/lib/files/format'
import FileVersions from '@/components/cabinet/files/FileVersions.vue'

/**
 * Окно файла: Word, Excel или PDF. Редактор каждого вида грузится только при открытии (отдельные файлы сборки).
 * Сохранение всегда через подтверждение со списком изменений и создаёт новую версию, прежняя остаётся в «Версиях».
 */
const props = defineProps<{ file: FileItem; openVersions?: boolean }>()
const emit = defineEmits<{ close: []; changed: [] }>()
const store = useFilesStore()
const toast = useToastStore()
const Editors = {
  docx: defineAsyncComponent(() => import('@/components/cabinet/files/DocxEditor.vue')),
  xlsx: defineAsyncComponent(() => import('@/components/cabinet/files/XlsxEditor.vue')),
  pdf: defineAsyncComponent(() => import('@/components/cabinet/files/PdfEditor.vue')),
}
const dlg = ref<HTMLElement>()
useModalFocus(dlg)
const cur = ref<FileItem>({ ...props.file })
const data = ref<ArrayBuffer | null>(null)
const loadError = ref('')
/** номер версии, которую смотрят (только чтение); null: текущая, её можно править */
const viewing = ref<number | null>(null)
const showVersions = ref(!!props.openVersions)
const saving = ref(false)
/** при каждой новой загрузке содержимого редактор пересоздаётся */
const key = ref(0)
const ed = ref<{ dirty: boolean; changes: () => { count: number; lines: string[] }; build: () => Promise<Blob> } | null>(null)
const versions = ref<{ reload: () => Promise<void> } | null>(null)
const readonly = computed(() => viewing.value !== null)
const dirty = computed(() => !!ed.value?.dirty && !readonly.value)

const progress = ref<{ got: number; total: number } | null>(null)

async function load(v: number | null = null) {
  data.value = null
  progress.value = null
  loadError.value = ''
  try {
    // версию всегда называем в адресе: так браузер запоминает файл, а повторное открытие мгновенное (версии не перезаписываются)
    data.value = await store.bytes(cur.value.id, v ?? cur.value.ver, (got, total) => (progress.value = { got, total }))
    viewing.value = v === null || v === cur.value.ver ? null : v
    key.value++
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : 'не удалось открыть файл'
  }
}
onMounted(() => {
  void load()
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))

async function tryClose() {
  if (dirty.value && !(await askConfirm({ title: 'Закрыть без сохранения?', text: 'Правки в этом файле ещё не сохранены и пропадут.', ok: 'Закрыть без сохранения', cancel: 'Остаться', danger: true }))) return
  emit('close')
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented) void tryClose()
}

/** Просмотр другой версии: несохранённые правки текущей сначала подтверждаются. */
async function view(n: number) {
  if (dirty.value && !(await askConfirm({ title: 'Уйти без сохранения?', text: 'Несохранённые правки пропадут.', ok: 'Уйти', cancel: 'Остаться', danger: true }))) return
  await load(n === cur.value.ver ? null : n)
}

async function save() {
  if (!ed.value || saving.value || !dirty.value) return
  const ch = ed.value.changes()
  const shown = ch.lines.slice(0, 8).join('\n')
  const more = ch.lines.length > 8 ? `\n…и ещё ${ch.lines.length - 8}` : ''
  const ok = await askConfirm({
    title: `Сохранить изменения в «${cur.value.name}»?`,
    text: `Изменений: ${ch.count}\n${shown}${more}\n\nПрежняя версия ${cur.value.ver} останется в «Версиях», её можно вернуть.`,
    ok: 'Сохранить',
    cancel: 'Продолжить правку',
  })
  if (!ok) return
  saving.value = true
  try {
    const blob = await ed.value.build()
    const note = ch.lines.join('; ').slice(0, 500)
    const saved = await store.save(cur.value.id, blob, cur.value.ver, note, cur.value.name)
    cur.value = saved
    toast.ok(`Сохранено: версия ${saved.ver}`)
    emit('changed')
    await load()
    await versions.value?.reload()
  } catch (e) {
    toast.error(e instanceof VersionConflict || e instanceof Error ? e.message : 'не удалось сохранить')
  } finally {
    saving.value = false
  }
}

async function download(v?: number) {
  try {
    saveAs(await store.bytes(cur.value.id, v), v ? cur.value.name.replace(/(\.\w+)$/, ` (версия ${v})$1`) : cur.value.name)
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не удалось скачать')
  }
}
async function restored(f: FileItem) {
  cur.value = f
  emit('changed')
  await load()
}
</script>

<template>
  <Teleport to="body">
    <div class="fe-back" @click.self="tryClose">
      <div ref="dlg" class="fe" role="dialog" aria-modal="true" :aria-label="`Файл ${cur.name}`">
        <header>
          <span class="kind" :class="cur.kind">{{ KIND_LABEL[cur.kind] }}</span>
          <div class="ttl">
            <b>{{ cur.name }}</b>
            <small>версия {{ viewing ?? cur.ver }}{{ viewing ? ' (только просмотр)' : '' }} · {{ formatSize(cur.size) }}<template v-if="dirty"> · <em>есть несохранённые правки</em></template></small>
          </div>
          <div class="acts">
            <button v-if="!readonly" type="button" class="go" :disabled="!dirty || saving" @click="save">{{ saving ? 'Сохраняю…' : 'Сохранить' }}</button>
            <button v-else type="button" class="go" @click="view(cur.ver)">К текущей версии</button>
            <button type="button" :class="{ on: showVersions }" :aria-pressed="showVersions" @click="showVersions = !showVersions">Версии</button>
            <button type="button" @click="download(viewing ?? undefined)">Скачать</button>
            <button type="button" class="x" aria-label="Закрыть" @click="tryClose">×</button>
          </div>
        </header>
        <div class="bd">
          <main>
            <p v-if="loadError" class="err" role="alert">{{ loadError }}</p>
            <p v-else-if="!data" class="muted">Загружаю файл…<template v-if="progress"> {{ formatSize(progress.got) }}<template v-if="progress.total"> из {{ formatSize(progress.total) }}</template></template></p>
            <component :is="Editors[cur.kind]" v-else :key="key" ref="ed" :data="data" :readonly="readonly" />
          </main>
          <FileVersions v-if="showVersions" ref="versions" :file="cur" :viewing="viewing" @view="view" @download="download" @restored="restored" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.fe-back { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 10px; background: rgba(60, 55, 110, .4); backdrop-filter: blur(3px); }
.fe { display: flex; flex-direction: column; width: min(1500px, 100%); height: calc(100dvh - 20px); overflow: hidden; background: #f6f3ff; border-radius: 20px; box-shadow: 0 24px 60px rgba(80, 70, 150, .3); color: #2f2c52; outline: none; }
header { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; padding: 12px 16px; background: #fff; border-bottom: 1px solid #e6e2f7; }
.kind { padding: 4px 10px; border-radius: 8px; color: #fff; font-size: 12px; font-weight: 700; background: #8f7cf0; }
.kind.docx { background: #3b6fd6; }
.kind.xlsx { background: #2e9d6a; }
.kind.pdf { background: #d64d4d; }
.ttl { display: grid; min-width: 0; flex: 1; }
.ttl b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ttl small { color: #6f6a9c; }
.ttl em { color: #b83a92; font-style: normal; font-weight: 600; }
.acts { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.acts button { padding: 9px 16px; border: 1px solid #e6e2f7; border-radius: 12px; background: #fff; color: #5b55a0; font: inherit; font-weight: 600; cursor: pointer; }
.acts button.on { background: #efecfb; }
.acts .go { color: #fff; border: 0; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
.acts .go:disabled { opacity: .45; cursor: default; }
.acts .x { width: 36px; height: 36px; padding: 0; border-radius: 99px; font-size: 22px; line-height: 1; }
.bd { display: flex; flex: 1; min-height: 0; }
main { flex: 1; min-width: 0; overflow: auto; padding: 14px 16px 24px; }
.err { color: #b3261e; }
.muted { color: #6f6a9c; }
@media (max-width: 800px) { .bd { flex-direction: column; } header { padding: 10px; } }
</style>
