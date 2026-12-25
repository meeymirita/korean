<script setup lang="ts">
import { nextTick, ref } from 'vue'

interface Scene { title: string; text: string; hint: string }
interface Book { scenes: Scene[]; ending: string[] }

const props = defineProps<{
  title: string
  series: string
  page: number
  pages: number
  fetchBook: () => Promise<unknown>
  picture: (page: number) => string
}>()
const dialog = ref<HTMLDialogElement>()
const article = ref<HTMLElement>()
const book = ref<Book>()
const failed = ref(false)
const here = () => Math.min(props.pages - 1, Math.max(4, props.page))

function valid(data: unknown): data is Book {
  const b = data as Partial<Book> | null
  return Array.isArray(b?.scenes) && b.scenes.length === props.pages - 4
    && b.scenes.every(s => s && typeof s.title === 'string' && typeof s.text === 'string' && typeof s.hint === 'string')
    && Array.isArray(b.ending) && b.ending.length > 0 && b.ending.every(p => typeof p === 'string')
}

function go(n: number) {
  const wrap = article.value
  if (!wrap) return
  const scene = wrap.querySelector<HTMLElement>('[data-page="' + n + '"]')
  wrap.scrollTop = scene?.offsetTop ?? 0
}

async function open() {
  if (!dialog.value?.open) dialog.value?.showModal()
  failed.value = false
  if (!book.value) {
    try {
      const data = await props.fetchBook()
      if (!valid(data)) throw new Error()
      book.value = data
    } catch {
      failed.value = true
      return
    }
  }
  await nextTick()
  go(props.page < 4 ? 0 : here())
}
function close() {
  article.value?.querySelectorAll('details').forEach(el => { el.open = false })
}
</script>

<template>
  <button class="read-ru" aria-haspopup="dialog" @click="open">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>
    </svg>
    Читать на русском
  </button>
  <Teleport to="body">
    <dialog ref="dialog" aria-labelledby="ru-title" @close="close" @click.self="dialog?.close()">
      <header>
        <div><small>{{ series }} · На русском</small><h2 id="ru-title">{{ title }}</h2></div>
        <button aria-label="Закрыть русскую версию" autofocus @click="dialog?.close()">×</button>
      </header>
      <div v-if="failed" role="alert">Не удалось открыть русский текст. <button @click="open">Повторить</button></div>
      <div v-else-if="!book" role="status">Загружаю историю…</div>
      <template v-else>
        <nav aria-label="Русская версия">
          <button @click="go(0)">С начала</button>
          <button v-if="page >= 4" @click="go(here())">К стр. {{ here() }}</button>
          <button @click="go(pages)">К финалу ↓</button>
        </nav>
        <article ref="article" tabindex="0" aria-label="Текст истории">
          <section v-for="(scene, i) in book.scenes" :key="i" :data-page="i + 4">
            <img v-if="picture(i + 4)" :src="picture(i + 4)" alt="" loading="lazy" />
            <small>Стр. {{ i + 4 }}</small>
            <h3>{{ scene.title }}</h3>
            <p>{{ scene.text }}</p>
            <details class="words">
              <summary>Слова и выражения</summary>
              <ul><li v-for="(word, j) in scene.hint.split(' · ')" :key="j">{{ word }}</li></ul>
            </details>
          </section>
          <details class="ending" :data-page="pages">
            <summary>Открыть развязку</summary>
            <p v-for="(line, i) in book.ending" :key="i">{{ line }}</p>
          </details>
          <button class="back" @click="dialog?.close()">Вернуться к корейскому тексту</button>
        </article>
      </template>
    </dialog>
  </Teleport>
</template>

<style scoped>
button, summary { cursor: pointer; font: inherit; }
button { border: 0; border-radius: 14px; padding: 8px 13px; color: #275b54; background: #e6f3ee; }
button:hover { filter: brightness(.95); }
.read-ru { display: inline-flex; align-items: center; gap: 7px; color: white; background: #23635c; vertical-align: middle; font-weight: 600; }
dialog { width: min(94vw, 710px); max-width: none; max-height: 91dvh; margin: auto; padding: 0; border: 0; border-radius: 24px; color: #223b38; background: #fffdf8; box-shadow: 0 20px 85px #071a2350; overflow: hidden; --pad: clamp(16px, 5vw, 42px); }
dialog[open] { display: flex; flex-direction: column; }
dialog::backdrop { background: rgb(15 29 43 / 60%); backdrop-filter: blur(5px); }
header, nav { display: flex; align-items: center; gap: 8px; padding: 16px var(--pad); }
header { background: #153f3d; color: #fffdf8; justify-content: space-between; }
header button { flex: none; width: 38px; height: 38px; padding: 0; font-size: 26px; border-radius: 50%; }
small { color: #32695f; font: 600 13px/1.5 system-ui; }
header small { color: #bbe3d8; }
h2, h3 { margin: 3px 0 0; font: bold clamp(21px, 4vw, 28px)/1.16 Georgia, serif; }
nav { flex-wrap: wrap; font-size: 14px; padding-block: 10px; border-bottom: 1px solid #e1e6df; }
nav button { padding: 6px 10px; }
nav button:last-child { margin-left: auto; background: transparent; padding-inline: 0; }
article { position: relative; overflow: auto; overscroll-behavior: contain; padding: 0 var(--pad) 28px; }
section { padding: 24px 0; border-bottom: 1px solid #e1e6df; }
img { display: block; width: 100%; aspect-ratio: 2; object-fit: contain; border-radius: 16px; margin-bottom: 16px; }
p { font: 400 clamp(18px, 3vw, 21px)/1.62 Georgia, serif; margin: 12px 0; }
summary { color: #276258; font-weight: 600; }
.words { font-size: 15px; line-height: 1.65; }
ul { padding-left: 20px; }
.ending, dialog > div { padding: 20px; }
.ending { margin: 24px 0; background: #e7f2eb; border-radius: 16px; }
.back { width: 100%; }
@media (max-width: 430px) { nav { gap: 4px; font-size: 13px; } nav button { padding: 6px; } }
</style>
