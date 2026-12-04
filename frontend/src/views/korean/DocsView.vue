<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SectionHead from '@/components/korean/SectionHead.vue'
import UiSearch from '@/components/ui/UiSearch.vue'
import { errText, fetchT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'

/** «Документация»: все .md проекта в HTML, меню по группам, поиск по тексту и оглавление (только владелец; данные `GET /api/docs-site`). */
interface Heading { level: number; id: string; text: string }
interface Item { id: string; title: string; group: string; headings: Heading[] }
interface Doc extends Item { html: string }
interface Hit { id: string; title: string; group: string; snippet: string; hits: number }

const route = useRoute()
const router = useRouter()
const progress = useProgressStore()
const toast = useToastStore()

const menu = ref<{ order: string[]; docs: Item[] } | null>(null)
const doc = ref<Doc | null>(null)
const loading = ref(false)
const q = ref('')
const hits = ref<Hit[]>([])
const searching = ref(false)

const DEFAULT_DOC = 'README'
const current = computed(() => (typeof route.query.doc === 'string' && route.query.doc ? route.query.doc : DEFAULT_DOC))
const groups = computed(() => (menu.value ? menu.value.order.map(g => ({ name: g, items: menu.value!.docs.filter(d => d.group === g) })) : []))
const toc = computed(() => doc.value?.headings ?? [])
const titleOf = (id: string) => menu.value?.docs.find(d => d.id === id)?.title ?? id

async function call<T>(path: string): Promise<T> {
  let res: Response
  try {
    res = await fetchT(`/api/docs-site${path}`, { headers: { Authorization: `Bearer ${progress.bearer}` } })
  } catch (e) {
    throw new Error(errText(e))
  }
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || `ошибка ${res.status}`)
  return res.json() as Promise<T>
}

function scrollToHash() {
  const id = decodeURIComponent(route.hash.replace(/^#/, ''))
  if (!id) return window.scrollTo({ top: 0 })
  document.getElementById(id)?.scrollIntoView({ block: 'start' })
}

async function loadDoc(id: string) {
  loading.value = true
  try {
    doc.value = await call<Doc>(`/doc?id=${encodeURIComponent(id)}`)
    await nextTick()
    scrollToHash()
  } catch (e) {
    toast.error(errText(e))
  } finally {
    loading.value = false
  }
}

function go(id: string, anchor = '') {
  q.value = ''
  void router.push({ query: id === DEFAULT_DOC ? {} : { doc: id }, hash: anchor ? `#${anchor}` : '' })
}

function onBody(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest('a[data-doc]') as HTMLElement | null
  if (!a) return
  e.preventDefault()
  go(a.dataset.doc ?? DEFAULT_DOC, a.dataset.anchor ?? '')
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(q, v => {
  clearTimeout(timer)
  if (v.trim().length < 2) {
    hits.value = []
    searching.value = false
    return
  }
  searching.value = true
  timer = setTimeout(async () => {
    try {
      const r = await call<{ results: Hit[] }>(`/search?q=${encodeURIComponent(v.trim())}`)
      if (v === q.value) hits.value = r.results
    } catch (e) {
      toast.error(errText(e))
    } finally {
      searching.value = false
    }
  }, 250)
})

watch(() => [route.query.doc, route.hash], async (now, before) => {
  if (!menu.value) return
  if (now[0] === before?.[0]) {
    await nextTick()
    scrollToHash()
  } else void loadDoc(current.value)
})

onMounted(async () => {
  try {
    menu.value = await call<{ order: string[]; docs: Item[] }>('')
    await loadDoc(current.value)
  } catch (e) {
    toast.error(errText(e))
  }
})
</script>

<template>
  <div class="wrap docs">
    <SectionHead id="docs" />
    <div class="docs-grid">
      <aside class="docs-menu" aria-label="Разделы документации">
        <UiSearch v-model="q" size="sm" placeholder="Поиск по всей документации" aria-label="Поиск по документации" />
        <div v-if="q.trim().length >= 2" class="docs-hits">
          <p v-if="searching" class="docs-empty">Ищу…</p>
          <p v-else-if="!hits.length" class="docs-empty">Ничего не нашлось.</p>
          <button v-for="h in hits" :key="h.id" type="button" class="docs-hit" @click="go(h.id)">
            <b>{{ h.title }}</b>
            <small>{{ h.group }} · {{ h.hits }}</small>
            <span>{{ h.snippet }}</span>
          </button>
        </div>
        <nav v-else class="docs-groups">
          <section v-for="g in groups" :key="g.name">
            <h3>{{ g.name }}</h3>
            <button v-for="d in g.items" :key="d.id" type="button" class="docs-item" :class="{ on: d.id === current }" @click="go(d.id)">
              {{ d.title }}
            </button>
          </section>
        </nav>
      </aside>

      <article class="docs-main">
        <p v-if="loading && !doc" class="docs-empty">Загружаю…</p>
        <template v-else-if="doc">
          <p class="docs-crumb">{{ doc.group }} · <code>{{ doc.id }}</code></p>
          <details v-if="toc.length" class="docs-toc-inline">
            <summary>На странице: {{ toc.length }} {{ toc.length === 1 ? 'раздел' : 'разделов' }}</summary>
            <button v-for="h in toc" :key="h.id" type="button" :class="`l${h.level}`" @click="go(current, h.id)">{{ h.text }}</button>
          </details>
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div class="docs-body" @click="onBody" v-html="doc.html" />
        </template>
        <p v-else class="docs-empty">Выберите файл слева.</p>
      </article>

      <aside v-if="toc.length" class="docs-toc" aria-label="Оглавление">
        <h3>На странице</h3>
        <button v-for="h in toc" :key="h.id" type="button" :class="`l${h.level}`" @click="go(current, h.id)">{{ h.text }}</button>
      </aside>
    </div>
    <p v-if="menu" class="docs-foot">Всего файлов: {{ menu.docs.length }}. Страница собирается из <code>docs/</code>, <code>README.md</code> и <code>CLAUDE.md</code> командой <code>npm run sync</code>; открыть сейчас: «{{ titleOf(current) }}».</p>
  </div>
</template>

<style scoped>
.docs-grid { display: grid; grid-template-columns: 270px minmax(0, 1fr) 220px; gap: 24px; align-items: start; }
.docs-menu, .docs-toc { position: sticky; top: 16px; max-height: calc(100vh - 32px); overflow: auto; font-size: 14px; }
.docs-menu { display: grid; gap: 12px; padding-right: 4px; }
.docs-groups { display: grid; gap: 14px; }
.docs-groups h3, .docs-toc h3 { margin: 0 0 4px; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); font-weight: 700; }
.docs-item, .docs-toc button { display: block; width: 100%; text-align: left; border: 0; background: transparent; color: inherit; font: inherit; padding: 6px 10px; border-radius: 10px; cursor: pointer; line-height: 1.3; }
.docs-item:hover, .docs-toc button:hover { background: var(--gold-soft); }
.docs-item.on { background: var(--gold-soft); font-weight: 700; box-shadow: inset 3px 0 0 var(--gold); }
.docs-toc { border-left: 1px solid var(--line-soft); padding-left: 10px; }
.docs-toc button { padding: 4px 8px; color: var(--muted); font-size: 13px; }
.docs-toc button.l3 { padding-left: 20px; font-size: 12.5px; }
.docs-hits { display: grid; gap: 8px; }
.docs-hit { display: grid; gap: 2px; text-align: left; border: 1px solid var(--line-soft); background: var(--surface); border-radius: 12px; padding: 8px 10px; font: inherit; color: inherit; cursor: pointer; }
.docs-hit:hover { border-color: var(--gold); }
.docs-hit small { color: var(--muted); }
.docs-hit span { color: var(--muted); font-size: 12.5px; overflow-wrap: anywhere; }
.docs-toc-inline { margin: 0 0 14px; border: 1px solid var(--line-soft); border-radius: 12px; padding: 8px 12px; font-size: 14px; }
.docs-toc-inline summary { cursor: pointer; color: var(--muted); }
.docs-toc-inline button { display: block; text-align: left; border: 0; background: transparent; font: inherit; color: #4a3fb3; padding: 3px 0; cursor: pointer; }
.docs-toc-inline button.l3 { padding-left: 16px; font-size: 13px; }
@media (min-width: 1501px) { .docs-toc-inline { display: none; } }
.docs-empty, .docs-foot, .docs-crumb { color: var(--muted); }
.docs-crumb { margin: 0 0 6px; font-size: 13px; }
.docs-foot { margin-top: 24px; font-size: 13px; }
.docs-main { min-width: 0; background: var(--surface); border: 1px solid var(--line-soft); border-radius: 16px; padding: 22px 26px; }
.docs-body { line-height: 1.65; overflow-wrap: break-word; }
.docs-body :deep(h1) { font-size: 28px; margin: 0 0 14px; line-height: 1.2; }
.docs-body :deep(h2) { font-size: 22px; margin: 30px 0 10px; padding-top: 6px; border-top: 1px solid var(--line-soft); scroll-margin-top: 12px; }
.docs-body :deep(h3) { font-size: 18px; margin: 22px 0 8px; scroll-margin-top: 12px; }
.docs-body :deep(h4) { font-size: 15px; margin: 16px 0 6px; }
.docs-body :deep(p), .docs-body :deep(ul), .docs-body :deep(ol) { margin: 0 0 12px; }
.docs-body :deep(ul), .docs-body :deep(ol) { padding-left: 22px; }
.docs-body :deep(li) { margin: 3px 0; }
.docs-body :deep(a) { color: #4a3fb3; text-decoration: underline; text-underline-offset: 2px; }
.docs-body :deep(code) { background: rgba(120, 99, 255, .1); border-radius: 6px; padding: 1px 6px; font-size: .9em; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap: anywhere; }
.docs-body :deep(pre) { background: #f6f3fb; border: 1px solid var(--line-soft); border-radius: 12px; padding: 12px 14px; overflow: auto; margin: 0 0 14px; }
.docs-body :deep(pre code) { background: transparent; padding: 0; font-size: 13px; }
.docs-body :deep(blockquote) { margin: 0 0 12px; padding: 6px 14px; border-left: 3px solid var(--gold); background: var(--gold-soft); border-radius: 0 10px 10px 0; }
.docs-body :deep(hr) { border: 0; border-top: 1px solid var(--line-soft); margin: 22px 0; }
.docs-body :deep(.docs-table) { overflow-x: auto; margin: 0 0 14px; }
.docs-body :deep(table) { border-collapse: collapse; font-size: 14px; min-width: 100%; }
.docs-body :deep(th), .docs-body :deep(td) { border: 1px solid var(--line-soft); padding: 6px 10px; text-align: left; vertical-align: top; min-width: 90px; }
.docs-body :deep(th) { background: var(--gold-soft); }
@media (max-width: 1500px) {
  .docs-grid { grid-template-columns: 250px minmax(0, 1fr); }
  .docs-toc { display: none; }
}
@media (max-width: 760px) {
  .docs-grid { grid-template-columns: 1fr; }
  .docs-menu { position: static; max-height: 260px; }
  .docs-main { padding: 16px; }
}
</style>
