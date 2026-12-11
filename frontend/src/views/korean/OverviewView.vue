<script setup lang="ts">
import Cat from '@/components/Cat.vue'
import Icon from '@/components/Icon.vue'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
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
/** Страница, с которой пришли (история переходов внутри сайта); при открытии в новой вкладке её нет. Читается после загрузки: на сервере истории нет. */
const router = useRouter()
const backTo = ref('')
onMounted(() => {
  const b = (router.options.history.state as { back?: unknown }).back
  if (typeof b === 'string' && b.startsWith('/') && b !== route.fullPath) backTo.value = b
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
        <input ref="input" data-page-search v-model="q" type="text" autocomplete="off" placeholder="Слово, правило, фраза, буква… по всему сайту" />
        <button title="Очистить" aria-label="Очистить" @click="((q = ''), input?.focus())">✕</button>
      </div>
      <div class="meta">
        <span v-if="result">Найдено: {{ result.total }}</span>
        <span v-else>ищет в словаре, грамматике, справочнике, примерах и буквах</span>
        <span><b>/</b> — фокус на поиск</span>
      </div>
    </div>

    <div class="back-row">
      <RouterLink v-if="backTo" class="back-link" :to="backTo">
        <b>←</b>
        <span><em>Назад</em><small>к прошлой странице</small></span>
      </RouterLink>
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
.study.sky .greet { padding-right: 0; } /* справа сверху осталась одна кнопка-колокольчик выше этой строки: отступ под поиск не нужен, плашки идут к самому краю */
.greet { display: flex; justify-content: space-between; align-items: center; gap: 14px; margin: 8px 4px 6px; }
.greet h1 { font-size: 25px; margin: 0 0 6px; }
.greet p { margin: 0; color: var(--muted); font-size: 14px; }
.greet-r { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; justify-content: flex-end; }
.streak { font-size: 13px; padding: 8px 12px; border-radius: 16px; background: var(--surface); white-space: nowrap; }
.streak b { font-size: 18px; }
.ov .chip { text-decoration: none; color: inherit; }
/* строка «← Назад» над блоками: место держится и без ссылки, чтобы блоки не прыгали при загрузке; плашка-карточка с тенью (вариант 10, выбор владельца) */
.back-row { min-height: 46px; margin: 14px 4px 10px; }
.back-link { display: inline-flex; align-items: center; gap: 8px; padding: 6px 18px 6px 8px; font-size: 13.5px; font-weight: 600; color: #20265c; text-decoration: none; background: #fff; border-radius: 16px; box-shadow: 0 8px 22px rgba(111, 105, 190, .18); transition: box-shadow .15s, transform .15s; }
.back-link b { display: grid; place-items: center; width: 34px; height: 34px; font-weight: 700; color: #8f7cf0; background: #f1eaff; border-radius: 11px; }
.back-link span { display: grid; line-height: 1.2; }
.back-link em { font-style: normal; font-weight: 700; }
.back-link small { font-size: 11.5px; font-weight: 500; color: #6c70a8; }
.back-link:hover { box-shadow: 0 10px 26px rgba(111, 105, 190, .3); transform: translateX(-2px); }
</style>
