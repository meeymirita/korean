<script setup lang="ts">
import { computed, ref } from 'vue'

type Field = { page: number; id: string; question: string; answer: string }
type Study = {
  scenes: { title: string; hint: string; extra?: string[]; text: string }[]
  ending: string[]
  answers?: Record<string, string>
  finalNote?: string
}
const props = defineProps<{ page: number; fields: () => Field[]; fetchCheck: () => Promise<unknown> }>()
const dialog = ref<HTMLDialogElement>()
const book = ref<Study>()
const responses = ref<Field[]>([])
const index = ref(4)
const scene = computed(() => book.value?.scenes[index.value - 4])
const failed = ref(false)

async function open() {
  responses.value = props.fields()
  index.value = Math.max(4, props.page)
  dialog.value?.showModal()
  dialog.value?.querySelectorAll('details').forEach(el => { el.open = false })
  if (book.value) return
  failed.value = false
  try {
    const data = await props.fetchCheck() as Study
    if (!Array.isArray(data.scenes) || !Array.isArray(data.ending)) throw new Error()
    book.value = data
  } catch {
    failed.value = true
  }
}
</script>

<template>
  <button aria-haspopup="dialog" @click="open">Самопроверка</button>
  <Teleport to="body">
    <dialog ref="dialog" aria-label="Самопроверка" @click.self="dialog?.close()">
      <article>
        <header><strong>Самопроверка</strong><button autofocus @click="dialog?.close()">Закрыть</button></header>
        <p v-if="failed" role="alert">Не удалось загрузить подсказки. <button @click="open">Повторить</button></p>
        <template v-else-if="book">
          <select v-model="index" aria-label="Выбрать сцену">
            <option v-for="(item, i) in book.scenes" :key="i" :value="i + 4">{{ i + 4 }} · {{ item.title }}</option>
            <option :value="book.scenes.length + 4">Итоговые вопросы</option>
          </select>
          <section :key="index">
            <div v-for="field in responses.filter(f => f.page === index)" :key="field.id">
              <h3>{{ field.question }}</h3>
              <p>Твой ответ — {{ field.answer.trim() || 'пока пусто' }}</p>
              <details v-if="book.answers?.[field.id]">
                <summary>Сверить ответ</summary>{{ book.answers[field.id] }}
              </details>
            </div>
            <template v-if="scene">
              <h3>Подсказки</h3>
              <p>{{ scene.hint }}</p>
              <ul><li v-for="hint in scene.extra" :key="hint">{{ hint }}</li></ul>
              <details><summary>Свериться с переводом</summary><p>{{ scene.text }}</p></details>
            </template>
            <details v-else>
              <summary>Открыть развязку</summary>
              <p v-if="book.finalNote">{{ book.finalNote }}</p>
              <p v-for="line in book.ending" :key="line">{{ line }}</p>
            </details>
          </section>
        </template>
        <p v-else role="status">Загружаю подсказки…</p>
      </article>
    </dialog>
  </Teleport>
</template>

<style scoped>
button, select { font: inherit; color: inherit; padding: 7px 12px; border: 1px solid var(--line); background: var(--surface); border-radius: 14px; cursor: pointer; }
dialog { width: min(94vw, 620px); max-height: 85dvh; margin: auto; padding: 0; border: 0; border-radius: 20px; color: #193444; background: white; }
dialog::backdrop { background: #10232fc2; }
article { padding: 20px; overflow-wrap: anywhere; line-height: 1.6; }
header { display: flex; justify-content: space-between; align-items: center; }
article button, select { background: #edf5f2; border-color: #cee3da; }
select { width: 100%; margin-top: 16px; }
h3 { font-size: 17px; margin: 18px 0 6px; }
p { white-space: pre-line; margin: 6px 0 12px; }
summary { color: #136b61; cursor: pointer; font-weight: 600; }
details { padding: 12px; background: #edf5f2; border-radius: 12px; }
</style>

