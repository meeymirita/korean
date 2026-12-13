<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { formatSize } from '@/stores/images'
import { KIND_LABEL, type FileItem, type FolderItem } from '@/stores/files'
import { fmtDate } from '@/lib/files/format'

/** Одна строка списка: имя открывает файл, справа переименование, перенос в папку, версии, скачивание и удаление. */
const props = defineProps<{ file: FileItem; folders: FolderItem[] }>()
const emit = defineEmits<{ open: []; rename: [string]; move: [string]; versions: []; download: []; remove: [] }>()
const renaming = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement>()

function startRename() {
  draft.value = props.file.name.replace(/\.\w+$/, '')
  renaming.value = true
  void nextTick(() => input.value?.select())
}
function done(ok: boolean) {
  if (!renaming.value) return
  renaming.value = false
  if (ok && draft.value.trim() && draft.value.trim() !== props.file.name.replace(/\.\w+$/, '')) emit('rename', draft.value.trim())
}
</script>

<template>
  <li class="fr">
    <span class="kind" :class="file.kind">{{ KIND_LABEL[file.kind] }}</span>
    <input v-if="renaming" ref="input" v-model="draft" class="rn" maxlength="120" aria-label="Новое имя файла" @keydown.enter.prevent="done(true)" @keydown.esc.prevent.stop="done(false)" @blur="done(true)" />
    <button v-else type="button" class="nm" :title="`Открыть «${file.name}»`" @click="emit('open')">
      <b>{{ file.name }}</b>
      <small>версия {{ file.ver }} · {{ formatSize(file.size) }} · {{ fmtDate(file.updated) }}</small>
    </button>
    <span class="act">
      <select v-if="folders.length || file.folder" :value="file.folder" aria-label="Папка файла" @change="emit('move', ($event.target as HTMLSelectElement).value)">
        <option value="">Без папки</option>
        <option v-for="f in folders" :key="f.id" :value="f.id">{{ f.name }}</option>
      </select>
      <button type="button" @click="startRename">Имя</button>
      <button type="button" @click="emit('versions')">Версии</button>
      <button type="button" @click="emit('download')">Скачать</button>
      <button type="button" class="del" @click="emit('remove')">Удалить</button>
    </span>
  </li>
</template>

<style scoped>
.fr { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 9px 12px; background: #fff; border: 1px solid #e6e2f7; border-radius: 14px; }
.kind { flex: none; width: 50px; padding: 4px 0; border-radius: 8px; color: #fff; font-size: 11px; font-weight: 700; text-align: center; background: #8f7cf0; }
.kind.docx { background: #3b6fd6; }
.kind.xlsx { background: #2e9d6a; }
.kind.pdf { background: #d64d4d; }
.nm { flex: 1; min-width: 160px; display: grid; gap: 1px; padding: 2px 4px; border: 0; background: none; text-align: left; font: inherit; color: #2f2c52; cursor: pointer; border-radius: 8px; }
.nm:hover b { color: #8f7cf0; }
.nm b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nm small { color: #6f6a9c; }
.rn { flex: 1; min-width: 160px; padding: 7px 10px; border: 1.5px solid #8f7cf0; border-radius: 10px; font: inherit; }
.act { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.act button, .act select { padding: 5px 11px; border: 1px solid #e6e2f7; border-radius: 10px; background: #fff; color: #5b55a0; font: inherit; font-size: 12px; cursor: pointer; }
.act .del { color: #b3261e; }
button:focus-visible, select:focus-visible { outline: 2px solid #8f7cf0; outline-offset: 1px; }
</style>
