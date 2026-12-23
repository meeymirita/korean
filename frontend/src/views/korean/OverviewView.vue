<script setup lang="ts">
import Cat from '@/components/Cat.vue'
import Icon from '@/components/Icon.vue'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import DashboardHome from '@/components/korean/DashboardHome.vue'
import SearchResults from '@/components/SearchResults.vue'
import { useSiteSearch } from '@/composables/useSiteSearch'
import { useProgressStore } from '@/stores/progress'
import { lastVisited } from '@/composables/useLastVisited'

const progress = useProgressStore()

const route = useRoute()
const q = ref(String(route.query.q ?? ''))
const input = ref<HTMLInputElement>()
const site = useSiteSearch(q)
const { result, run, stop } = site

function onKey(e: KeyboardEvent) {
  if (e.key === '/' && (e.target as HTMLElement).tagName !== 'INPUT') {
    e.preventDefault()
    input.value?.focus()
  }
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  input.value?.focus()
  watch(q, run, { immediate: true })
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  stop()
})
</script>

<template>
  <div class="wrap ov">
    <div class="top">
      <header class="greet">
        <div>
          <h1>Привет! 안녕 <Icon name="sparkle" /></h1>
          <p>{{ progress.unlocked && progress.data.profile.name ? progress.data.profile.name + ', сегодня' : 'Сегодня' }} ты ближе к своей цели, чем вчера.</p>
        </div>
        <div class="greet-r">
          <ClientOnly><RouterLink v-if="lastVisited" :to="lastVisited.path" class="chip">↩ {{ lastVisited.title }}</RouterLink></ClientOnly>
          <span v-if="progress.unlocked" class="streak"><Icon name="fire" /> <b v-count="progress.studyDays">{{ progress.studyDays }}</b> дн. занятий</span>
        </div>
      </header>

      <div class="ov-search">
        <div class="sb">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="10" cy="10" r="7" /><path d="M15 15l6 6" />
          </svg>
          <input ref="input" data-page-search v-model="q" type="text" autocomplete="off" placeholder="Поиск по всему сайту" aria-label="Поиск по всему сайту" aria-keyshortcuts="/" />
          <kbd v-if="!q" title="Фокус на поиск">/</kbd>
          <button v-else title="Очистить" aria-label="Очистить" @click="((q = ''), input?.focus())">✕</button>
        </div>
        <div v-if="result" class="meta" role="status">Найдено: {{ result.total }}</div>
      </div>
    </div>

    <template v-if="result">
      <div v-if="!result.total" class="empty">
        <Cat name="think" />
        Ничего не нашлось. Попробуй другое слово или русскую форму («ем» → «есть»).
      </div>

      <SearchResults :search="site" :q="q" mode="link" />
    </template>

    <DashboardHome v-else />
  </div>
</template>

<style scoped>
.ov { --ink: #242345; --muted: #565975; --shadow: 0 10px 28px #54376c0d; color: var(--ink); container-type: inline-size; }
.top { display: grid; grid-template-columns: 1fr 1.2fr; align-items: center; gap: 18px; margin: 4px 5px 22px; }
.top > * { min-width: 0; }
.study.sky .top .greet { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding-right: 0; overflow-wrap: anywhere; }
.greet h1 { font-size: clamp(26px, 3vw, 39px); margin: 0 0 6px; letter-spacing: -.04em; }
.study.sky .top .ov-search { margin: 0; }
.sb { align-items: center; padding: 0 16px; gap: 10px; }
.sb:focus-within { outline: 2px solid #9487da; }
.sb input { font-size: 16px; padding: 15px 0; width: 0; }
.sb button { border: none; padding: 10px; border-radius: 50%; }
.sb kbd { border: 1px solid #dedcec; padding: 2px 8px; border-radius: 7px; color: var(--muted); }
@container (max-width: 850px) { .top { grid-template-columns: 1fr; } }
@container (max-width: 350px) { .sb kbd { display: none; } }
.greet p { margin: 0; color: var(--muted); font-size: 14px; }
.greet-r { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; justify-content: flex-end; }
.streak { font-size: 13px; padding: 8px 12px; border-radius: 16px; background: var(--surface); white-space: nowrap; }
.streak b { font-size: 18px; }
.ov .chip { text-decoration: none; color: inherit; }
</style>
