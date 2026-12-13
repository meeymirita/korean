<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { usePersisted } from '@/composables/usePersisted'
import { askConfirm, askTokenDo } from '@/composables/useConfirm'
import { useToastStore } from '@/stores/toast'
import { formatSize } from '@/stores/images'
import { MAX_OWN_FILE, fileKindOf, useFilesStore, type FileItem } from '@/stores/files'
import { saveAs } from '@/lib/files/format'
import FileRow from '@/components/cabinet/files/FileRow.vue'

/**
 * Вкладка «Файлы»: Word, Excel и PDF. Папки раскрываются прямо в списке; пока папка закрыта, её файлы не запрашиваются.
 * Открытый файл правится в окне с подтверждением сохранения и историей версий (`FileEditor`, грузится только при открытии).
 */
const FileEditor = defineAsyncComponent(() => import('@/components/cabinet/files/FileEditor.vue'))
const store = useFilesStore()
const toast = useToastStore()
const open = usePersisted<string[]>('files_open', [], v => Array.isArray(v) && v.every(x => typeof x === 'string'))
const editing = ref<FileItem | null>(null)
const error = ref('')
const fileInput = ref<HTMLInputElement>()
const uploadTo = ref('')
const uploading = ref(false)
const newFolder = ref(false)
const folderName = ref('')
const renamingFolder = ref('')
const folderDraft = ref('')
const versionsFor = ref<FileItem | null>(null)

onMounted(async () => {
  try {
    await store.loadRoot()
    // папки, открытые до обновления страницы, догружаем; закрытые остаются нетронутыми
    open.value = open.value.filter(id => store.folders.some(f => f.id === id))
    await Promise.all(open.value.map(id => store.loadFolder(id)))
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'не удалось загрузить файлы'
  }
})

const isOpen = (id: string) => open.value.includes(id)
async function toggle(id: string) {
  if (isOpen(id)) {
    open.value = open.value.filter(x => x !== id)
    store.forgetFolder(id)
    return
  }
  open.value = [...open.value, id]
  try {
    await store.loadFolder(id)
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не удалось открыть папку')
  }
}

function pick(folder = '') {
  uploadTo.value = folder
  fileInput.value?.click()
}
async function onFiles(e: Event) {
  const el = e.target as HTMLInputElement
  const list = Array.from(el.files ?? [])
  el.value = ''
  if (!list.length) return
  uploading.value = true
  for (const f of list) {
    if (!fileKindOf(f.name)) {
      toast.error(`${f.name}: нужны Word (docx), Excel (xlsx) или PDF`)
      continue
    }
    if (f.size > MAX_OWN_FILE) {
      toast.error(`${f.name}: больше ${formatSize(MAX_OWN_FILE)}`)
      continue
    }
    try {
      await store.upload(f, uploadTo.value)
      toast.ok(`Загружено: ${f.name}`)
      if (uploadTo.value && !isOpen(uploadTo.value)) open.value = [...open.value, uploadTo.value]
    } catch (err) {
      toast.error(`${f.name}: ${err instanceof Error ? err.message : 'не загрузился'}`)
    }
  }
  if (uploadTo.value && isOpen(uploadTo.value)) await store.loadFolder(uploadTo.value)
  uploading.value = false
}

async function createFolder() {
  const name = folderName.value.trim()
  if (!name) return
  try {
    const f = await store.addFolder(name)
    newFolder.value = false
    folderName.value = ''
    open.value = [...open.value, f.id]
    await store.loadFolder(f.id)
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не получилось создать папку')
  }
}
async function renameFolder(id: string) {
  const name = folderDraft.value.trim()
  renamingFolder.value = ''
  if (!name) return
  try {
    await store.renameFolder(id, name)
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не получилось переименовать')
  }
}
async function removeFolder(id: string, name: string) {
  const ok = await askConfirm({ title: `Удалить папку «${name}»?`, text: 'Файлы из неё не пропадут: они перейдут в корень списка.', ok: 'Удалить папку', danger: true })
  if (!ok) return
  try {
    await store.removeFolder(id)
    open.value = open.value.filter(x => x !== id)
    toast.ok('Папка удалена, файлы остались')
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не получилось удалить папку')
  }
}

async function rename(f: FileItem, name: string) {
  try {
    await store.update(f.id, { name }, f.folder)
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не получилось переименовать')
  }
}
async function move(f: FileItem, folder: string) {
  try {
    await store.update(f.id, { folder }, f.folder)
    if (folder && !isOpen(folder)) open.value = [...open.value, folder]
    if (folder) await store.loadFolder(folder)
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не получилось перенести')
  }
}
async function download(f: FileItem) {
  try {
    saveAs(await store.bytes(f.id), f.name)
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'не удалось скачать')
  }
}
async function remove(f: FileItem) {
  await askTokenDo({ title: `Удалить «${f.name}»?`, text: 'Файл и все его версии удалятся с сервера. Копии, ушедшие на Яндекс.Диск, останутся. Введите токен, чтобы подтвердить.', ok: 'Удалить файл' }, async token => {
    await store.remove(f.id, token, f.folder)
    toast.ok('Файл удалён')
  })
}
/** Окно версий: открывает редактор сразу с панелью версий. */
function showVersions(f: FileItem) {
  versionsFor.value = f
  editing.value = f
}
async function changed() {
  await store.loadRoot()
  await Promise.all(open.value.map(id => store.loadFolder(id)))
}
const usedText = computed(() => `${formatSize(store.used)} из ${formatSize(store.limit)}`)
const empty = computed(() => store.loaded && !store.items.length && !store.folders.length)
</script>

<template>
  <div class="cb-body ft">
    <header class="ft-top">
      <div>
        <h2>Файлы</h2>
        <p class="muted">Word, Excel и PDF: открываются и правятся прямо здесь. Каждое сохранение это новая версия, старые остаются. Занято {{ usedText }}.</p>
      </div>
      <div class="ft-btn">
        <button type="button" class="go" :disabled="uploading" @click="pick('')">{{ uploading ? 'Загружаю…' : '＋ Загрузить файл' }}</button>
        <button type="button" @click="(newFolder = !newFolder)">＋ Папка</button>
      </div>
      <input ref="fileInput" type="file" multiple hidden accept=".docx,.xlsx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" @change="onFiles" />
    </header>

    <form v-if="newFolder" class="ft-new" @submit.prevent="createFolder">
      <input v-model="folderName" maxlength="60" placeholder="Название папки" aria-label="Название папки" autofocus />
      <button type="submit" class="go" :disabled="!folderName.trim()">Создать</button>
      <button type="button" @click="(newFolder = false)">Отмена</button>
    </form>

    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-else-if="!store.loaded" class="muted">Загружаю список…</p>
    <p v-else-if="empty" class="muted">Пока пусто. Загрузите docx, xlsx или pdf (до {{ formatSize(MAX_OWN_FILE) }}) или создайте папку.</p>

    <section v-for="f in store.folders" :key="f.id" class="fo" :class="{ on: isOpen(f.id) }">
      <div class="fo-h">
        <button type="button" class="fo-t" :aria-expanded="isOpen(f.id)" :aria-controls="`fo-${f.id}`" @click="toggle(f.id)">
          <span class="chev" aria-hidden="true">›</span>
          <input v-if="renamingFolder === f.id" v-model="folderDraft" class="fo-rn" maxlength="60" aria-label="Новое название папки" @click.stop @keydown.enter.prevent="renameFolder(f.id)" @keydown.esc.prevent.stop="(renamingFolder = '')" @blur="renameFolder(f.id)" />
          <b v-else>{{ f.name }}</b>
          <small>{{ f.count }} {{ f.count === 1 ? 'файл' : f.count >= 2 && f.count <= 4 ? 'файла' : 'файлов' }}<template v-if="f.size"> · {{ formatSize(f.size) }}</template></small>
        </button>
        <span class="fo-a">
          <button type="button" @click="((renamingFolder = f.id), (folderDraft = f.name))">Имя</button>
          <button type="button" class="del" @click="removeFolder(f.id, f.name)">Удалить</button>
        </span>
      </div>
      <div :id="`fo-${f.id}`" class="fo-body" :class="{ show: isOpen(f.id) }">
        <div class="fo-in">
          <template v-if="isOpen(f.id)">
            <p v-if="store.busyFolder[f.id] && !store.inFolder[f.id]" class="muted">Загружаю…</p>
            <ul v-else class="list">
              <FileRow v-for="x in store.inFolder[f.id] ?? []" :key="x.id" :file="x" :folders="store.folders" @open="editing = x" @rename="rename(x, $event)" @move="move(x, $event)" @versions="showVersions(x)" @download="download(x)" @remove="remove(x)" />
              <li v-if="store.inFolder[f.id] && !store.inFolder[f.id]!.length" class="muted">В папке пока ничего нет.</li>
            </ul>
            <button type="button" class="here" @click="pick(f.id)">＋ Загрузить в эту папку</button>
          </template>
        </div>
      </div>
    </section>

    <ul v-if="store.items.length" class="list root">
      <FileRow v-for="x in store.items" :key="x.id" :file="x" :folders="store.folders" @open="editing = x" @rename="rename(x, $event)" @move="move(x, $event)" @versions="showVersions(x)" @download="download(x)" @remove="remove(x)" />
    </ul>

    <FileEditor v-if="editing" :file="editing" :open-versions="versionsFor?.id === editing.id" @close="((editing = null), (versionsFor = null))" @changed="changed" />
  </div>
</template>

<style scoped>
.ft { display: grid; gap: 12px; }
.ft-top { display: flex; align-items: flex-start; flex-wrap: wrap; justify-content: space-between; gap: 10px 16px; }
h2 { margin: 0; }
.muted { margin: 4px 0 0; color: #6f6a9c; font-size: 14px; }
.err { color: #b3261e; }
.ft-btn { display: flex; gap: 8px; flex-wrap: wrap; }
button { font: inherit; }
.ft-btn button, .ft-new button, .here, .fo-a button { padding: 9px 16px; border: 1px solid #e6e2f7; border-radius: 12px; background: #fff; color: #5b55a0; font-weight: 600; cursor: pointer; }
.go { color: #fff !important; border: 0 !important; background: linear-gradient(135deg, #8f7cf0, #d64da9) !important; }
.go:disabled { opacity: .5; cursor: default; }
.ft-new { display: flex; gap: 8px; flex-wrap: wrap; padding: 10px; background: #fff; border: 1px solid #e6e2f7; border-radius: 14px; }
.ft-new input { flex: 1; min-width: 200px; padding: 9px 12px; border: 1.5px solid #e6e2f7; border-radius: 10px; font: inherit; }
.list { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.fo { background: rgba(255, 255, 255, .7); border: 1px solid #e6e2f7; border-radius: 16px; }
.fo.on { border-color: #cfc6f7; }
.fo-h { display: flex; align-items: center; gap: 8px; padding: 4px 8px 4px 4px; }
.fo-t { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 0; background: none; text-align: left; color: #2f2c52; cursor: pointer; border-radius: 12px; }
.fo-t b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fo-t small { color: #6f6a9c; }
.chev { display: inline-block; width: 18px; color: #8f7cf0; font-size: 22px; line-height: 1; transition: transform .2s; }
.fo.on .chev { transform: rotate(90deg); }
.fo-rn { flex: 1; min-width: 120px; padding: 5px 9px; border: 1.5px solid #8f7cf0; border-radius: 9px; font: inherit; }
.fo-a { display: flex; gap: 6px; }
.fo-a button { padding: 5px 11px; font-size: 12px; }
.del { color: #b3261e !important; }
/* раскрытие плавное: высота меняется через строку сетки, содержимое при закрытой папке не отрисовывается и не запрашивается */
.fo-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .22s ease; }
.fo-body.show { grid-template-rows: 1fr; }
.fo-in { min-height: 0; overflow: hidden; padding: 0 12px; }
.fo-body.show .fo-in { padding-bottom: 12px; }
.here { margin-top: 8px; font-size: 13px; padding: 7px 14px; }
button:focus-visible { outline: 2px solid #8f7cf0; outline-offset: 1px; }
</style>
