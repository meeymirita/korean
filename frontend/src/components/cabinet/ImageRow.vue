<script setup lang="ts">
/**
 * Строка картинки в виде «Список» библиотеки (`ImagesTab.vue`): картинка, название, описание и теги в одной строке, чтобы заполнять
 * подряд много картинок и сверять, что куда поставлено. Сохраняется само: уход из поля, пауза после тегов, уход со страницы.
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import GrammarTagPicker from '@/components/cabinet/GrammarTagPicker.vue'
import TagInput from '@/components/cabinet/TagInput.vue'
import { errText } from '@/lib/http'
import { MAX_CAPTION, MAX_DESCRIPTION, formatSize, useImagesStore, type ImageItem } from '@/stores/images'
import { useToastStore } from '@/stores/toast'

const props = defineProps<{ item: ImageItem; thumb?: string; suggestions: string[] }>()
const emit = defineEmits<{ open: [id: string] }>()

const store = useImagesStore()
const toast = useToastStore()

const caption = ref(props.item.caption)
const description = ref(props.item.description)
const tags = ref<string[]>([...props.item.tags])
const gram = ref(false)
const state = ref<'' | 'saving' | 'saved'>('')

const dirty = computed(() => caption.value.trim() !== props.item.caption || description.value.trim() !== props.item.description || tags.value.join('\n') !== props.item.tags.join('\n'))

/** Данные картинки поменялись снаружи (окно просмотра, другая вкладка): подтягиваем, если здесь нет несохранённых правок */
watch(() => [props.item.caption, props.item.description, props.item.tags.join('\n')], () => {
  if (dirty.value) return
  caption.value = props.item.caption
  description.value = props.item.description
  tags.value = [...props.item.tags]
})

let timer: ReturnType<typeof setTimeout> | undefined
async function save() {
  clearTimeout(timer)
  if (!dirty.value || state.value === 'saving') return
  state.value = 'saving'
  try {
    await store.update(props.item.id, { caption: caption.value, description: description.value, tags: tags.value })
    state.value = 'saved'
  } catch (e) {
    state.value = ''
    toast.error(`Не сохранилось: ${errText(e)}`)
  }
}
/** Теги меняются нажатиями без ухода из поля: сохраняем после короткой паузы */
function tagsChanged() {
  state.value = ''
  clearTimeout(timer)
  timer = setTimeout(() => void save(), 700)
}
onBeforeUnmount(() => {
  clearTimeout(timer)
  if (dirty.value) void store.update(props.item.id, { caption: caption.value, description: description.value, tags: tags.value }).catch(() => {})
})
</script>

<template>
  <li class="ir" :class="{ dirty }">
    <button type="button" class="ir-thumb" :aria-label="`Открыть ${item.caption || item.name}`" @click="emit('open', item.id)">
      <img v-if="thumb" :src="thumb" :alt="item.caption || item.name" loading="lazy" draggable="false" />
      <span v-else class="ir-wait">…</span>
    </button>
    <div class="ir-main">
      <input v-model="caption" class="ir-cap" :maxlength="MAX_CAPTION" placeholder="Название" :aria-label="`Название: ${item.name}`" @blur="save" />
      <textarea v-model="description" class="ir-desc" :maxlength="MAX_DESCRIPTION" rows="3" placeholder="Описание: о чём картинка" :aria-label="`Описание: ${item.name}`" @blur="save"></textarea>
      <small class="ir-file">{{ item.name }} · {{ item.width }}×{{ item.height }} · {{ formatSize(item.size) }}</small>
    </div>
    <div class="ir-tags">
      <TagInput v-model="tags" :suggestions="suggestions" label="Теги: впиши и Enter" @update:model-value="tagsChanged" />
      <div class="ir-acts">
        <button type="button" class="ir-link" :aria-expanded="gram" @click="gram = !gram">{{ gram ? 'Скрыть грамматику' : 'Выбрать грамматику' }}</button>
        <span class="ir-state" :class="{ ok: state === 'saved' && !dirty }">{{ state === 'saving' ? 'Сохраняю…' : dirty ? 'Не сохранено' : state === 'saved' ? 'Сохранено' : '' }}</span>
      </div>
      <GrammarTagPicker v-if="gram" v-model="tags" @update:model-value="tagsChanged" />
    </div>
  </li>
</template>
