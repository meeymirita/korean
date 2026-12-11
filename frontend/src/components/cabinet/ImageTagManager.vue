<script setup lang="ts">
/**
 * Окно «Теги картинок»: все теги библиотеки одним списком (кнопка «Теги» над списком в `ImagesTab.vue`): сколько картинок у каждого, переименовать
 * (если такой тег уже есть, они сольются), убрать у всех картинок, показать только картинки с этим тегом. Нужно, когда тег поставлен не тот и сразу многим.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { askConfirm, confirmState } from '@/composables/useConfirm'
import { errText } from '@/lib/http'
import { MAX_TAG_LEN, cleanTag } from '@/lib/tags'
import { useImagesStore } from '@/stores/images'
import { useToastStore } from '@/stores/toast'

defineProps<{ active: string }>()
const emit = defineEmits<{ show: [tag: string]; close: [] }>()

const store = useImagesStore()
const toast = useToastStore()
const find = ref('')
/** какой тег сейчас переименовывается и новое имя */
const editing = ref('')
const draft = ref('')
const busy = ref('')
const step = ref('')

/** Esc закрывает окно (если поверх него не открыто окно подтверждения) */
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !confirmState.open && !editing.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const rows = computed(() => {
  const q = cleanTag(find.value)
  return [...store.tagCounts].filter(([t]) => !q || t.includes(q)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'))
})
const images = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'картинка' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'картинки' : 'картинок'}`

function startEdit(t: string) {
  editing.value = t
  draft.value = t
}
async function run(tag: string, to: string | null) {
  busy.value = tag
  step.value = ''
  try {
    const n = await store.retag(tag, to, (d, all) => { step.value = `${d} из ${all}` })
    toast.ok(to === null ? `Тег #${tag} убран у ${images(n)}` : `Тег #${tag} → #${cleanTag(to)}: ${images(n)}`)
  } catch (e) {
    toast.error(`Не получилось: ${errText(e)}`)
  } finally {
    busy.value = ''
    step.value = ''
    editing.value = ''
  }
}
async function rename(tag: string) {
  const to = cleanTag(draft.value)
  if (!to || to === tag) {
    editing.value = ''
    return
  }
  const n = store.tagCounts.get(tag) ?? 0
  const merge = store.tagCounts.has(to)
  const ok = await askConfirm({
    title: `Переименовать #${tag} в #${to}?`,
    text: merge ? `Тег #${to} уже есть: у ${images(n)} два тега сольются в один.` : `Изменится у ${images(n)}.`,
    ok: 'Переименовать',
  })
  if (ok) await run(tag, to)
}
async function drop(tag: string) {
  const n = store.tagCounts.get(tag) ?? 0
  const ok = await askConfirm({ title: `Убрать тег #${tag} у всех картинок?`, text: `Он исчезнет у ${images(n)}. Сами картинки останутся.`, ok: 'Убрать у всех', danger: true })
  if (ok) await run(tag, null)
}
</script>

<template>
  <Teleport to="body">
    <div class="study itm-root">
      <div class="itm-view" @click.self="emit('close')">
        <section class="itm" role="dialog" aria-modal="true" aria-label="Все теги картинок">
    <header class="itm-head">
      <b>Теги картинок</b>
      <small>{{ store.tagCounts.size }} шт., сверху самые частые</small>
      <input v-model="find" class="itm-find" placeholder="Найти тег" aria-label="Найти тег" />
      <button type="button" class="itm-close" aria-label="Закрыть список тегов" @click="emit('close')">✕</button>
    </header>
    <p v-if="!rows.length" class="itm-empty">{{ store.tagCounts.size ? 'Такого тега нет.' : 'Тегов у картинок пока нет.' }}</p>
    <ul v-else class="itm-list">
      <li v-for="[tag, n] in rows" :key="tag" class="itm-row" :class="{ on: active === tag }">
        <template v-if="editing === tag">
          <input v-model="draft" class="itm-edit" :maxlength="MAX_TAG_LEN + 1" :aria-label="`Новое имя для ${tag}`" autofocus @keydown.enter.prevent="rename(tag)" @keydown.esc="editing = ''" />
          <button type="button" class="itm-b main" :disabled="!!busy" @click="rename(tag)">Сохранить</button>
          <button type="button" class="itm-b" :disabled="!!busy" @click="editing = ''">Отмена</button>
        </template>
        <template v-else>
          <span class="itm-name">#{{ tag }}</span>
          <span class="itm-n">{{ images(n) }}</span>
          <span v-if="busy === tag" class="itm-step">Сохраняю… {{ step }}</span>
          <span v-else class="itm-acts">
            <button type="button" class="itm-b" :disabled="!!busy" @click="emit('show', tag)">{{ active === tag ? 'Показаны' : 'Показать' }}</button>
            <button type="button" class="itm-b" :disabled="!!busy" @click="startEdit(tag)">Переименовать</button>
            <button type="button" class="itm-b danger" :disabled="!!busy" @click="drop(tag)">Убрать у всех</button>
          </span>
        </template>
      </li>
    </ul>
        </section>
      </div>
    </div>
  </Teleport>
</template>
