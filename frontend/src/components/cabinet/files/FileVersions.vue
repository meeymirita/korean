<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { formatSize } from '@/stores/images'
import { useFilesStore, type FileItem, type FileVersion } from '@/stores/files'
import { askConfirm } from '@/composables/useConfirm'
import { useToastStore } from '@/stores/toast'
import { fmtDate } from '@/lib/files/format'

/** Все версии файла: открыть для просмотра, скачать, вернуть (старая версия станет новой, ничего не пропадает). */
const props = defineProps<{ file: FileItem; viewing: number | null }>()
const emit = defineEmits<{ view: [number]; restored: [FileItem]; download: [number] }>()
const store = useFilesStore()
const toast = useToastStore()
const items = ref<FileVersion[]>([])
const current = ref(props.file.ver)
const error = ref('')

async function load() {
  try {
    const d = await store.versions(props.file.id)
    items.value = d.items
    current.value = d.file.ver
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'не удалось загрузить версии'
  }
}
onMounted(load)
defineExpose({ reload: load })

async function restore(v: FileVersion) {
  const ok = await askConfirm({ title: `Вернуть версию ${v.n}?`, text: `Её содержимое станет новой версией ${current.value + 1}. Все прежние версии, включая текущую, останутся в списке.`, ok: 'Вернуть' })
  if (!ok) return
  try {
    emit('restored', await store.restore(props.file.id, v.n))
    toast.ok(`Версия ${v.n} возвращена`)
    await load()
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не получилось вернуть версию')
  }
}
</script>

<template>
  <aside class="fv" aria-label="Версии файла">
    <h3>Версии</h3>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <ol>
      <li v-for="v in items" :key="v.n" :class="{ cur: v.n === current, on: v.n === viewing }">
        <div class="top">
          <b>Версия {{ v.n }}</b>
          <span v-if="v.n === current" class="tag">текущая</span>
          <small>{{ fmtDate(v.created) }} · {{ formatSize(v.size) }}</small>
        </div>
        <p v-if="v.note" class="note">{{ v.note }}</p>
        <div class="btns">
          <button type="button" @click="emit('view', v.n)">{{ v.n === current ? 'Открыть' : 'Посмотреть' }}</button>
          <button type="button" @click="emit('download', v.n)">Скачать</button>
          <button v-if="v.n !== current" type="button" @click="restore(v)">Вернуть</button>
        </div>
      </li>
    </ol>
  </aside>
</template>

<style scoped>
.fv { width: 320px; flex: none; overflow: auto; padding: 14px; background: #fff; border-left: 1px solid #e6e2f7; }
h3 { margin: 0 0 10px; font-size: 16px; }
ol { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
li { padding: 10px 12px; border: 1px solid #e6e2f7; border-radius: 12px; }
li.cur { border-color: #8f7cf0; }
li.on { background: #f6f3ff; }
.top { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 8px; }
.top small { flex-basis: 100%; color: #6f6a9c; }
.tag { padding: 1px 8px; border-radius: 99px; background: #efecfb; color: #5b55a0; font-size: 11px; }
.note { margin: 6px 0 0; color: #4a4f86; font-size: 13px; white-space: pre-line; overflow-wrap: anywhere; }
.btns { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.btns button { padding: 5px 12px; border: 1px solid #e6e2f7; border-radius: 10px; background: #fff; color: #5b55a0; font: inherit; font-size: 12px; cursor: pointer; }
.err { color: #b3261e; font-size: 13px; }
@media (max-width: 800px) { .fv { width: 100%; border-left: 0; border-top: 1px solid #e6e2f7; max-height: 45vh; } }
</style>
