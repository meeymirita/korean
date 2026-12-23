<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { visit } from '@/composables/useLastVisited'
import '@/assets/home/fonts.css'
import '@/assets/sky.css'
import AuthGate from '@/components/AuthGate.vue'
import GuestBlocked from '@/components/korean/GuestBlocked.vue'
import { useGuestAccess } from '@/composables/useGuestAccess'
import SearchHost from '@/components/SearchHost.vue'
import { openSearch } from '@/composables/useSearchWindow'
import Breadcrumbs from '@/components/korean/Breadcrumbs.vue'
import GrammarModal from '@/components/korean/GrammarModal.vue'
import NotificationsBell from '@/components/korean/NotificationsBell.vue'
import SideRail from '@/components/korean/SideRail.vue'
import MusicButton from '@/components/music/MusicButton.vue'
import VoiceButton from '@/components/voice/VoiceButton.vue'
import { comboFromEvent } from '@/lib/shortcuts'
import { useProgressStore } from '@/stores/progress'
import { useShortcutsStore } from '@/stores/shortcuts'

const progress = useProgressStore()
const { blocked: guestBlocked } = useGuestAccess()
const route = useRoute()
const router = useRouter()
const shortcuts = useShortcutsStore()
watch(() => route.path, visit, { immediate: true })
watch(() => route.fullPath, () => (peek.value = false))

/** Режим «только задание»: боковое меню спрятано, страница на всю ширину. Выбор помнится на устройстве; клавиша F переключает. */
/** Страница без бокового меню, на всю ширину (отчёт или отдельное дело): назад ведёт кнопка на самой странице. */
const readingStory = computed(() => route.path === '/korean/story')
const bare = computed(() => readingStory.value || route.path === '/korean/report')
const FOCUS_KEY = 'focus_mode'
const focus = ref(false)
try {
  focus.value = localStorage.getItem(FOCUS_KEY) === '1'
} catch {
  /* без запоминания */
}
/** Рейка с подписями (кнопка ⇥ в меню): выбор помнится на устройстве. */
const WIDE_KEY = 'menu_wide'
const wide = ref(false)
try {
  wide.value = localStorage.getItem(WIDE_KEY) === '1'
} catch {
  /* без запоминания */
}
function setWide(v: boolean) {
  wide.value = v
  try {
    localStorage.setItem(WIDE_KEY, v ? '1' : '0')
  } catch {
    /* без запоминания */
  }
}
/** Меню спрятано: при наведении на «☰ Меню» оно выезжает поверх страницы и прячется, когда курсор уходит (пока открыта панель группы, остаётся). */
const peek = ref(false)
const flyOpen = ref(false)
let peekTimer: ReturnType<typeof setTimeout> | undefined
function peekOpen() {
  clearTimeout(peekTimer)
  if (focus.value) peek.value = true
}
function peekClose(delay = 250) {
  clearTimeout(peekTimer)
  peekTimer = setTimeout(() => {
    if (!flyOpen.value) peek.value = false
  }, delay)
}
function onFly(open: boolean) {
  flyOpen.value = open
  if (!open && focus.value) peekClose(600)
}
function setFocus(v: boolean) {
  peek.value = false
  focus.value = v
  try {
    localStorage.setItem(FOCUS_KEY, v ? '1' : '0')
  } catch {
    /* без запоминания */
  }
}
function onKey(e: KeyboardEvent) {
  // свои сочетания пунктов меню и вкладок кабинета (⌘/Ctrl + клавиша); во время записи в «Настройках» не срабатывают
  const combo = comboFromEvent(e)
  if (combo) {
    const to = shortcuts.capturing ? null : shortcuts.targetFor(combo)
    if (to) {
      e.preventDefault()
      void router.push(to)
    }
    return
  }
  const el = e.target as HTMLElement | null
  if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey) return
  if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return
  if (document.querySelector('[role="dialog"]')) return
  setFocus(!focus.value)
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  clearTimeout(peekTimer)
})
</script>

<template>
  <div class="study study-shell sky" :class="{ focus, peek, bare, wide }">
    <aside v-if="!bare" class="study-side" @mouseenter="peekOpen" @mouseleave="peekClose()">
      <RouterLink to="/" class="brand brand-row brand-home" title="На главную страницу">
        <span class="brand-mark">✳︎</span>
        <div>
          <p class="ko side-title">우리말</p>
          <div class="course">서울대 한국어+ 1A</div>
        </div>
      </RouterLink>
      <SideRail :wide="wide" :focus="focus" @wide="setWide" @focus="setFocus" @fly="onFly" />
    </aside>
    <button v-if="focus && !bare" class="side-show" title="Наведи, чтобы открыть меню; нажми, чтобы закрепить (клавиша F)" aria-label="Показать меню" @mouseenter="peekOpen" @mouseleave="peekClose()" @focus="peekOpen" @click="setFocus(false)">☰ Меню</button>
    <main class="study-main">
      <Breadcrumbs v-if="!readingStory" />
      <AuthGate v-if="route.meta.private && !progress.unlocked" />
      <GuestBlocked v-else-if="guestBlocked" />
      <NuxtPage v-else />
    </main>
    <div v-if="!readingStory" class="topbar-fixed">
      <ClientOnly><VoiceButton /></ClientOnly>
      <ClientOnly><MusicButton /></ClientOnly>
      <NotificationsBell v-if="progress.unlocked" />
      <!-- на главной раздела своё поле поиска: кнопку не дублируем (⌘K и «/» работают везде) -->
      <button v-if="route.path !== '/korean/home'" class="sw-btn" title="Поиск по платформе (Ctrl/⌘ + K или «/»)" @click="openSearch()">
        <span class="ic">⌕</span><span class="t">Поиск</span><kbd>⌘K</kbd>
      </button>
    </div>
    <SearchHost />
    <GrammarModal />
  </div>
</template>
