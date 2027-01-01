<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'

type Field = { page: number; id: string; question: string; answer: string }
type Study = {
  scenes: { title: string; hint: string; extra?: string[]; text: string }[]
  ending: string[]
  answers?: Record<string, string>
  finalNote?: string
}
const props = defineProps<{ page: number; fields: () => Field[]; fetchCheck: () => Promise<unknown> }>()
const emit = defineEmits<{ answer: [id: string, value: string] }>()
const hints = computed(() => [...(scene.value?.hint.split(/\s*·\s*/) ?? []), ...(scene.value?.extra ?? [])]
  .filter(Boolean).map(line => line.split(/\s+—\s+(.+)/)))
const dialog = ref<HTMLDialogElement>()
const book = ref<Study>()
const responses = ref<Field[]>([])
const index = ref(4)
const scene = computed(() => book.value?.scenes[index.value - 4])
const failed = ref(false)

const expanded = ref(false)
const active = ref(4)
const trigger = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()
const choices = computed(() => [...(book.value?.scenes.map(s => s.title) ?? []), 'Итоговые вопросы'])
function highlight(n: number) {
  active.value = Math.max(4, Math.min(choices.value.length + 3, n))
  void nextTick(() => list.value?.children[active.value - 4]?.scrollIntoView?.({ block: 'nearest' }))
}
function toggleMenu() {
  expanded.value = !expanded.value
  if (expanded.value) highlight(index.value)
}
function choose(n: number) {
  index.value = n
  expanded.value = false
  trigger.value?.focus({preventScroll:true})
}
function menuKey(e: KeyboardEvent) {
  if (e.key === 'Tab') { expanded.value = false; return }
  if (!['ArrowDown','ArrowUp','Home','End','Enter',' ','Escape'].includes(e.key)) return
  if (!expanded.value && e.key === 'Escape') return
  e.preventDefault()
  if (e.key === 'Escape') { e.stopPropagation(); expanded.value = false; return }
  if (!expanded.value) { toggleMenu(); return }
  if (e.key === 'Enter' || e.key === ' ') choose(active.value)
  else if (e.key === 'Home') highlight(4)
  else if (e.key === 'End') highlight(choices.value.length + 3)
  else highlight(active.value + (e.key === 'ArrowDown' ? 1 : -1))
}
async function open() {
  expanded.value = false
  responses.value = props.fields()
  index.value = Math.max(4, props.page)
  if (!dialog.value?.open) dialog.value?.showModal()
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
  <button class="launch" @click="open" aria-haspopup="dialog">Самопроверка</button>
  <Teleport to="body">
    <dialog ref="dialog" aria-label="Самопроверка" @click.self="dialog?.close()">
      <article @pointerdown="!($event.target as Element).closest('.picker') && (expanded = false)">
        <header>
          <div class="brand"><svg viewBox="0 0 24 24"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg></div>
          <h2>Самопроверка</h2>
          <button autofocus aria-label="Закрыть" @click="dialog?.close()"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg></button>
        </header>
        <p v-if="failed" role="alert">Не удалось загрузить подсказки. <button @click="open">Повторить</button></p>
        <template v-else-if="book">
          <nav aria-label="Выбор сцены">
            <button aria-label="Назад" :disabled="index <= 4" @click="index--"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
            <div class="picker">
              <button ref="trigger" class="trigger" role="combobox" aria-label="Выбрать сцену"
                :aria-expanded="expanded" :aria-controls="expanded ? 'scene-choices' : undefined" aria-haspopup="listbox"
                :aria-activedescendant="expanded ? 'scene-' + active : undefined"
                @click="toggleMenu" @keydown="menuKey">
                <span>{{ index }} · {{ choices[index-4] }}</span>
                <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
              </button>
              <div v-if="expanded" class="flyout">
                <div ref="list" id="scene-choices" role="listbox" aria-label="Сцены">
                  <div v-for="(title,i) in choices" :id="'scene-'+(i+4)" :key="i" role="option"
                    :aria-selected="index===i+4" :class="{active:active===i+4}"
                    @click="choose(i+4)">
                    <b>{{ String(i+4).padStart(2, '0') }}</b>
                    <span>{{ title }}</span>
                    <svg v-if="index===i+4" viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>
                  </div>
                </div>
              </div>
            </div>
            <button aria-label="Дальше" :disabled="index >= book.scenes.length + 4" @click="index++"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
          </nav>
          <section :key="index" :class="{final:!scene}">
            <div class="answers">
              <div v-for="field in responses.filter(f=>f.page===index)" :key="field.id" class="question">
                <small>Вопрос {{ field.id.slice(1).padStart(2, '0') }}</small>
                <h3>{{ field.question.replace(/^\d+\s*·\s*/, '') }}</h3>
                <textarea v-model="field.answer" aria-label="Твой ответ" placeholder="Напиши свой ответ…" rows="3" @input="emit('answer', field.id, ($event.target as HTMLTextAreaElement).value)"/>
                <details v-if="book.answers?.[field.id]" class="key">
                  <summary>Сверить ответ</summary><p>{{ book.answers[field.id] }}</p>
                </details>
              </div>
              <details v-if="scene"><summary>Перевод сцены</summary><p>{{ scene.text }}</p></details>
              <details v-else><summary>Открыть развязку</summary><p v-if="book.finalNote">{{ book.finalNote }}</p><p v-for="line in book.ending" :key="line">{{ line }}</p></details>
            </div>
            <aside v-if="scene">
              <h3><svg viewBox="0 0 24 24"><path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM10 21h4"/></svg>Подсказки</h3>
              <dl><div v-for="([word,meaning],i) in hints" :key="i"><dt lang="ko">{{ word }}</dt><dd>{{ meaning }}</dd></div></dl>
            </aside>
          </section>
        </template>
        <p v-else role="status">Загружаю подсказки…</p>
      </article>
    </dialog>
  </Teleport>
</template>

<style scoped>
* { box-sizing:border-box }
dialog { width:min(960px,94vw); max-width:none; max-height:94dvh; border:0; border-radius:26px; padding:0; margin:auto; background:#fffefa; color:#1e3437; font:16px/1.5 system-ui,sans-serif; box-shadow:0 24px 96px #0f292e38; color-scheme:light }
dialog::backdrop { background:#122930a8; backdrop-filter:blur(7px) }
article { --pad:clamp(16px,3vw,36px); max-height:92dvh; display:flex; flex-direction:column; overflow-wrap:anywhere }
button, textarea { font:inherit; color:inherit; background:white; border:1px solid #d5dfdc; border-radius:14px; cursor:pointer }
button,.brand { display:inline-grid; place-items:center; width:46px; height:46px; padding:0; flex:none }
button.launch { width:auto; height:auto; padding:7px 12px; background:var(--surface); color:inherit; border-color:var(--line) }
button:disabled { opacity:.42; cursor:default }
dialog button:enabled:hover { background:#edf6f1; border-color:#76a29b }
:focus-visible { outline:3px solid #72bbaa; outline-offset:2px }
header,nav,aside h3 { display:flex; align-items:center; gap:12px }
header { padding:24px var(--pad) 18px }
header button { margin-left:auto; border-radius:50%; background:#f3f5f2; border-color:transparent }
.brand { background:#1b625b; color:white; border-radius:15px }
svg { width:21px; height:21px; fill:none; stroke:currentColor; stroke-width:1.9; stroke-linecap:round; stroke-linejoin:round }
h2,h3,dl,dd { margin:0 }
h2 { font-size:clamp(21px,3vw,29px); letter-spacing:-.04em }
nav { padding:0 var(--pad) 22px; border-bottom:1px solid #e6ebe7 }
.picker { flex:1; min-width:0; position:relative }
.trigger { display:flex; justify-content:space-between; align-items:center; width:100%; height:48px; padding:0 16px; font-weight:600; gap:10px }
.trigger span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.trigger svg { flex:none; color:#205c56 }
.trigger[aria-expanded=true] { border-color:#46857e; background:#edf6f1 }
.trigger[aria-expanded=true] svg { transform:rotate(180deg) }
.flyout { position:absolute; z-index:5; left:0; right:0; top:calc(100% + 6px); background:#fff; padding:6px; border-radius:17px; border:1px solid #d5e0dc; box-shadow:0 12px 32px #162b3030 }
[role=listbox] { max-height:min(350px,calc(92dvh - 194px)); overflow-y:auto; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:#91aba4 transparent }
[role=option] { display:grid; grid-template-columns:34px 1fr 22px; align-items:center; gap:10px; padding:8px 12px; min-height:48px; font-weight:500; cursor:pointer; border-radius:11px; text-align:left }
[role=option] b { font-size:13px; font-weight:650; color:#526a68; text-align:center; background:#eef2f0; border-radius:9px; padding:4px 0 }
[role=option].active, [role=option]:hover { background:#f3f5ef }
[role=option][aria-selected=true] { background:#e1f1ea; color:#145751; font-weight:700 }
[role=option][aria-selected=true] b { background:#1b625b; color:white }
[role=option].active:not([aria-selected=true]) { box-shadow:inset 0 0 0 2px #76aba1 }
dialog:has(.flyout) article { min-height:min(92dvh,548px) }
section { display:grid; grid-template-columns:1.15fr 1fr; gap:var(--pad); padding:28px var(--pad) var(--pad); overflow:auto; overscroll-behavior:contain; align-items:start }
section.final { grid-template-columns:1fr }
.answers,aside { min-width:0 }
small { color:#986035; font-size:13px; font-weight:700; letter-spacing:.06em; text-transform:uppercase }
.question h3 { font-size:22px; line-height:1.35; margin:6px 0 18px; letter-spacing:-.02em }
textarea { resize:vertical; display:block; padding:15px; width:100%; cursor:text; min-height:110px }
.question + .question { margin-top:28px }
details { margin-top:14px }
summary { display:flex; justify-content:space-between; align-items:center; padding:12px 18px; font-weight:600; color:#185c55; cursor:pointer; border-radius:14px; background:#edf4f1 }
summary::-webkit-details-marker { display:none }
summary::after { content:'+'; font:22px/1 system-ui }
details[open] summary::after { content:'−' }
.key summary { background:#1c635b; color:white }
summary:hover { filter:brightness(.94) }
p { white-space:pre-line; margin:14px }
aside { background:#f5f4ec; border-radius:18px; padding:20px 24px }
aside h3 { font-size:18px; margin-bottom:8px }
aside svg { color:#986035 }
dl div { display:flex; gap:14px; justify-content:space-between; padding:10px 0 }
dl div + div { border-top:1px solid #e0e2d9 }
dt { color:#185b55; font-weight:650; word-break:keep-all; overflow-wrap:anywhere }
dd { font-size:15px; color:#48595a; text-align:right }
@media(max-width:720px) {
  section { grid-template-columns:1fr; padding-top:18px }
  header,nav { gap:8px; padding-bottom:14px }
  header { padding-top:16px }
  .brand { display:none }
  .trigger { padding:0 10px }
  .flyout { left:-54px; right:-54px }
  [role=option] { padding:9px 8px; gap:8px }
  aside { padding:16px }
}
</style>
