<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import Avatar from '@/components/Avatar.vue'
import Icon from '@/components/Icon.vue'
import { useGuestAccess } from '@/composables/useGuestAccess'
import { RULES_COUNT } from '@/data/korean/grammar'
import { groupKids, guestKey, kidActive, menuItem, menuTo, MENU_GROUPS, MENU_KIDS, MENU_MAIN, pageActive, type MenuKid, type MenuKidSection } from '@/data/korean/menu'
import { MENU_ICONS } from '@/data/korean/sections'
import { D } from '@/data/korean/words'
import { useProgressStore } from '@/stores/progress'
import { useShortcutsStore } from '@/stores/shortcuts'

/**
 * Боковое меню-рейка: значки страниц. Наведение на значок выдвигает рядом панель с подстраницами этой страницы (`MENU_KIDS`; у страницы без подстраниц
 * панели нет), кнопка «Закрепить» держит её (закрывает Esc, нажатие мимо или переход на страницу). При касании вместо этого «Главная» и шесть групп.
 * `wide`: рейка с подписями. `focus`: меню спрятано (клавиша F), тогда оно выезжает по наведению на «Меню» и держится, пока открыта панель.
 */
const props = defineProps<{ wide: boolean; focus: boolean }>()
const emit = defineEmits<{ wide: [v: boolean]; focus: [v: boolean]; fly: [open: boolean] }>()

const route = useRoute()
const progress = useProgressStore()
const shortcuts = useShortcutsStore()
const { menuOpen } = useGuestAccess()
const counts: Record<string, number> = { words: D.length, grammar: RULES_COUNT }

/** Строка панели видна этому посетителю: личные строки владельца гостю не показываются, гостю с ограниченным списком только его страницы. */
const kidVisible = (k: MenuKid) => !(k.owner && progress.isGuest) && menuOpen(k.key)
const visible = (id: string) => {
  const it = menuItem(id)
  return !!it && !(it.owner && progress.isGuest) && menuOpen(guestKey(id))
}
const visibleSections = (secs: MenuKidSection[]) => secs.map(s => ({ ...s, items: s.items.filter(kidVisible) })).filter(s => s.items.length)
/** Группы для касания: «Главная» и шесть групп, в каждой страницы, видимые посетителю. */
const groups = computed(() => MENU_GROUPS.map(g => ({ ...g, sections: visibleSections([{ items: groupKids(g) }]) })).filter(g => g.sections.length))
const activeGroup = computed(() => groups.value.find(g => g.sections.some(s => s.items.some(i => kidActive(i.to, route.path, route.query))))?.id)
const homeActive = computed(() => route.path === '/korean/home')
/** Значки рейки: прежние пункты меню; `kids` подстраницы (пусто: панели нет). */
const pages = computed(() =>
  MENU_MAIN.filter(visible).map(id => {
    const it = menuItem(id)!
    const kids = visibleSections(MENU_KIDS[id]?.() ?? [])
    return { ...it, kids, active: pageActive(id, route.path, route.query) }
  }),
)

const nav = ref<HTMLElement>()
const openId = ref<string | null>(null)
const pinned = ref(false)
const pos = ref({ left: 0, top: 0, maxH: 600, mobile: false })
/** Открытая панель: страница рейки (`p:<id>`) или группа (касание). */
const fly = computed(() => {
  const id = openId.value
  if (!id) return null
  if (id.startsWith('p:')) {
    const p = pages.value.find(x => x.id === id.slice(2))
    return p?.kids.length ? { name: p.menu, sections: p.kids } : null
  }
  const g = groups.value.find(x => x.id === id)
  return g ? { name: g.name, sections: g.sections } : null
})
let timer: ReturnType<typeof setTimeout> | undefined

/** Панель встаёт справа от меню (на телефоне под полосой меню во всю ширину). */
function place() {
  const a = nav.value?.closest('.study-side')
  if (!a) return
  const r = a.getBoundingClientRect()
  const mobile = window.innerWidth <= 860
  pos.value = mobile
    ? { left: 10, top: Math.round(r.bottom + 8), maxH: Math.round(window.innerHeight - r.bottom - 18), mobile }
    : { left: Math.round(r.right + 10), top: Math.round(r.top), maxH: Math.round(window.innerHeight - r.top - 18), mobile }
}
function openGroup(id: string, pin: boolean) {
  clearTimeout(timer)
  place()
  openId.value = id
  pinned.value = pin
}
function close() {
  clearTimeout(timer)
  openId.value = null
  pinned.value = false
}
const later = (ms: number) => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (!pinned.value) close()
  }, ms)
}
/** Наведение открывает панель с небольшой задержкой, чтобы она не вспыхивала, когда мышь просто проезжает мимо. */
function hover(id: string) {
  if (pinned.value || openId.value === id) return clearTimeout(timer)
  clearTimeout(timer)
  timer = setTimeout(() => openGroup(id, false), 110)
}
/** Мышь вернулась на меню или панель: закрытие, которое было назначено, отменяется. */
const hold = () => clearTimeout(timer)
function togglePin() {
  if (pinned.value) close()
  else pinned.value = true
}
function click(id: string) {
  if (pinned.value && openId.value === id) close()
  else openGroup(id, true)
}

watch(() => route.fullPath, close)
watch(() => props.wide, close)
function onDoc(e: MouseEvent) {
  const t = e.target as HTMLElement | null
  if (pinned.value && !t?.closest('.rail-fly, .rail-btn')) close()
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openId.value) close()
}
watch(openId, v => {
  emit('fly', v !== null)
  if (!import.meta.client) return
  if (v) {
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
  } else {
    document.removeEventListener('mousedown', onDoc)
    document.removeEventListener('keydown', onKey)
  }
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  document.removeEventListener('mousedown', onDoc)
  document.removeEventListener('keydown', onKey)
})
</script>

<template>
  <nav ref="nav" class="rail" aria-label="Разделы" @mouseleave="later(350)">
    <!-- мышь: все страницы значками, наведение выдвигает панель их группы -->
    <div class="rail-pages">
      <RouterLink
        v-for="p in pages"
        :key="p.id"
        :to="menuTo(p.id)"
        class="rail-btn"
        :class="{ on: p.active }"
        :title="wide ? undefined : p.menu"
        @mouseenter="p.kids.length ? hover('p:' + p.id) : later(150)"
      >
        <Icon :name="MENU_ICONS[p.id] ?? 'star'" />
        <span class="rail-t">{{ p.menu }}</span>
        <kbd v-if="shortcuts.labelOf('nav:' + p.id)" class="kb rail-kb">{{ shortcuts.labelOf('nav:' + p.id) }}</kbd>
        <span v-if="p.private && !progress.unlocked" class="rail-lock" title="Откроется после входа по токену"><Icon name="lock" /></span>
        <span v-else-if="counts[p.id]" class="rail-ct rail-ctn">{{ counts[p.id] }}</span>
      </RouterLink>
    </div>
    <!-- касание (телефон, iPad) и узкое окно: наведения нет, поэтому «Главная» и шесть групп, нажатие открывает панель -->
    <div class="rail-groups">
      <RouterLink to="/korean/home" class="rail-btn" :class="{ on: homeActive }" :title="wide ? undefined : 'Главная'">
        <Icon :name="MENU_ICONS.home!" />
        <span class="rail-t">Главная</span>
      </RouterLink>
      <hr class="rail-sep" />
      <button
        v-for="g in groups"
        :key="g.id"
        type="button"
        class="rail-btn"
        :class="{ on: activeGroup === g.id, open: openId === g.id }"
        :title="wide ? undefined : g.name"
        :aria-expanded="openId === g.id"
        @click="click(g.id)"
      >
        <Icon :name="g.icon" />
        <span class="rail-t">{{ g.name }}</span>
        <span class="rail-ch" aria-hidden="true">›</span>
      </button>
    </div>
  </nav>

  <RouterLink v-if="progress.unlocked" to="/korean/cabinet" class="rail-me" :title="`${progress.data.profile.name || 'Мой кабинет'} · уровень ${progress.info.level}`">
    <span class="rail-ring" :style="{ '--p': progress.info.pct + '%' }"><Avatar :avatar="progress.data.profile.avatar" :size="30" /></span>
    <span class="rail-who">
      <b>{{ progress.data.profile.name || 'Мой кабинет' }}</b>
      <small>Уровень {{ progress.info.level }} · {{ progress.info.title }}</small>
      <small><Icon name="fire" /> {{ progress.studyDays }} дн. · <Icon name="target" /> {{ Math.min(progress.todayOk, progress.goal) }} / {{ progress.goal }}</small>
    </span>
  </RouterLink>
  <RouterLink v-else to="/korean/cabinet" class="rail-me" title="Войти по токену: откроются задания, тренажёры, игра и кабинет">
    <span class="rail-ring"><Icon name="lock" /></span>
    <span class="rail-who"><b>Войти по токену</b><small>откроются задания, тренажёры, игра и кабинет</small></span>
  </RouterLink>
  <div class="rail-foot">
    <button type="button" class="rail-fb" :title="wide ? 'Свернуть до значков' : 'Показать подписи'" :aria-label="wide ? 'Свернуть меню до значков' : 'Показать подписи в меню'" @click="emit('wide', !wide)">
      <span aria-hidden="true">{{ wide ? '⇤' : '⇥' }}</span><span class="rail-t">{{ wide ? 'Свернуть' : 'Подписи' }}</span>
    </button>
    <button v-if="focus" type="button" class="rail-fb" title="Вернуть меню на место (клавиша F)" aria-label="Закрепить меню" @click="emit('focus', false)"><span aria-hidden="true">▣</span><span class="rail-t">Закрепить</span></button>
    <button v-else type="button" class="rail-fb" title="Спрятать меню совсем (клавиша F)" aria-label="Спрятать меню" @click="emit('focus', true)"><span aria-hidden="true">✕</span><span class="rail-t">Спрятать</span></button>
  </div>

  <Teleport to="body">
    <Transition name="rail-fly">
      <div v-if="fly" class="rail-fly" :class="{ mobile: pos.mobile }" :style="{ left: pos.left + 'px', top: pos.top + 'px', maxHeight: pos.maxH + 'px' }" role="menu" :aria-label="fly.name" @mouseenter="hold" @mouseleave="later(350)">
        <div class="rail-fh">
          <h3>{{ fly.name }}</h3>
          <button type="button" class="rail-pin" :class="{ on: pinned }" @click="togglePin">{{ pinned ? 'Закреплено' : 'Закрепить' }}</button>
        </div>
        <template v-for="(sec, si) in fly.sections" :key="si">
          <h4 v-if="sec.title" class="rail-sh">{{ sec.title }}</h4>
          <RouterLink v-for="i in sec.items" :key="i.id" :to="i.to" class="rail-fl" :class="{ cur: kidActive(i.to, route.path, route.query) }" role="menuitem">
            <Icon :name="i.icon" />
            <span class="rail-fn"><b>{{ i.name }}</b><small>{{ i.sub }}</small></span>
            <kbd v-if="i.section && shortcuts.labelOf('nav:' + i.section)" class="kb">{{ shortcuts.labelOf('nav:' + i.section) }}</kbd>
            <span v-if="i.private && !progress.unlocked" class="rail-lock" title="Откроется после входа по токену"><Icon name="lock" /></span>
            <span v-else-if="i.section && counts[i.section]" class="rail-ct">{{ counts[i.section] }}</span>
          </RouterLink>
        </template>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
.rail { display: flex; flex-direction: column; }
.rail-pages, .rail-groups { display: flex; flex-direction: column; gap: 2px; }
.rail-groups { display: none; gap: 5px; }
.rail-pages .rail-btn { padding-top: 7px; padding-bottom: 7px; }
.study-shell:not(.wide) .rail-pages .rail-btn { padding: 7px 0; }
.rail-ctn { margin-left: auto; margin-right: 10px; }
.rail-kb { margin-left: auto; margin-right: 10px; }
.rail-kb + .rail-ctn, .rail-kb + .rail-lock { margin-left: 0; }
.rail-pages .rail-lock { margin-left: auto; margin-right: 12px; }
.rail-btn { position: relative; display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 0 10px 13px; border: 0; border-radius: 16px; background: transparent; color: var(--muted); font: inherit; font-weight: 500; text-align: left; white-space: nowrap; cursor: pointer; transition: background .15s, color .15s; }
.rail-btn .ic-img { width: 26px; height: 26px; flex: none; }
.rail-btn:hover, .rail-btn.open { background: rgba(255, 255, 255, .92); color: var(--ink); }
.rail-btn.on, .rail-btn.router-link-active { background: linear-gradient(100deg, #ffe0f5, #ece5ff); color: var(--pink); box-shadow: 0 10px 22px -16px #8f7cf0; }
.rail-t { overflow: hidden; text-overflow: ellipsis; }
.rail-pages .rail-t { white-space: normal; line-height: 1.15; }
.rail-ch { margin-left: auto; margin-right: 12px; color: #8f7cf0; font-size: 18px; line-height: 1; }
.rail-sep { width: 100%; height: 1px; margin: 4px 0; border: 0; background: rgba(143, 124, 240, .22); }
/* узкая рейка: подписи спрятаны, название видно в подсказке `title` */
.study-shell:not(.wide) .rail-t, .study-shell:not(.wide) .rail-ch, .study-shell:not(.wide) .rail-who, .study-shell:not(.wide) .rail-kb, .study-shell:not(.wide) .rail-ctn { display: none; }
/* узкая рейка: замок маленьким значком в углу значка страницы */
.study-shell:not(.wide) .rail-pages .rail-lock { position: absolute; right: 8px; bottom: 5px; margin: 0; }
.study-shell:not(.wide) .rail-pages .rail-lock .ic-img { width: 13px; height: 13px; }
.study-shell:not(.wide) .rail-btn { justify-content: center; padding: 10px 0; }

.rail-me { display: flex; align-items: center; gap: 10px; margin-top: auto; padding: 8px; border: 1px solid #fff; border-radius: 18px; background: rgba(255, 255, 255, .8); color: var(--ink); text-decoration: none; transition: border-color .2s; }
.rail-me:hover { border-color: var(--accent); }
.rail-ring { flex: none; display: grid; place-items: center; width: 42px; height: 42px; border-radius: 50%; background: conic-gradient(#e86bc0 var(--p, 0%), #e4defa 0); }
.rail-ring > * { border-radius: 50%; background: #fff; }
.rail-who { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 13px; line-height: 1.25; }
.rail-who b { font-size: 14px; }
.rail-who small { font-size: 11.5px; color: var(--muted); }
.study-shell:not(.wide) .rail-me { justify-content: center; padding: 6px 0; }
.rail-foot { display: flex; gap: 4px; margin-top: 10px; }
.rail-fb { display: flex; flex: 1; align-items: center; justify-content: center; gap: 8px; min-width: 0; padding: 8px 6px; border: 1px solid var(--line); border-radius: 14px; background: transparent; color: var(--muted); font: inherit; font-size: 13px; font-weight: 500; white-space: nowrap; cursor: pointer; }
.rail-fb:hover { color: var(--pink); border-color: var(--pink); }

/* выезжающая панель группы: поверх страницы, ниже окон слов (48), грамматики (50) и поиска (45) */
.rail-fly { position: fixed; z-index: 41; width: 340px; overflow-y: auto; padding: 16px 12px; border: 1px solid #fff; border-radius: 26px; background: rgba(250, 247, 255, .97); box-shadow: 0 24px 60px rgba(60, 50, 130, .28); scrollbar-width: thin; }
.rail-fly.mobile { width: auto; right: 10px; }
.rail-fh { display: flex; align-items: center; justify-content: space-between; padding: 0 8px 8px; }
.rail-fh h3 { margin: 0; font-size: 18px; }
.rail-pin { padding: 5px 12px; border: 0; border-radius: 99px; background: #efeafc; color: #6c5bd6; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.rail-pin.on { background: linear-gradient(100deg, #e86bc0, #8f7cf0); color: #fff; }
.rail-sh { margin: 10px 8px 3px; font-size: 11px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.rail-sh:first-of-type { margin-top: 4px; }
.rail-fl { display: flex; align-items: flex-start; gap: 12px; padding: 9px 10px; border-radius: 16px; color: var(--ink); text-decoration: none; }
.rail-fl:hover, .rail-fl:focus-visible { background: #fff; outline: none; }
.rail-fl.cur { background: linear-gradient(100deg, #ffe0f5, #ece5ff); }
.rail-fl .ic-img { width: 26px; height: 26px; flex: none; margin-top: 1px; }
.rail-fn { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.rail-fn b { font-weight: 500; }
.rail-fn small { color: var(--muted); font-size: 12px; line-height: 1.3; }
.rail-ct { align-self: center; padding: 1px 8px; border-radius: 99px; background: #e86bc0; color: #fff; font-size: 11px; font-weight: 600; }
.rail-lock { align-self: center; opacity: .6; }
.rail-fl .kb { align-self: center; }
.rail-fly-enter-active, .rail-fly-leave-active { transition: opacity .18s, transform .18s; }
.rail-fly-enter-from, .rail-fly-leave-to { opacity: 0; transform: translateX(-8px); }

@media (hover: none), (max-width: 860px) {
  .rail-pages { display: none; }
  .rail-groups { display: flex; }
}
@media (max-width: 860px) {
  .rail { flex-direction: row; overflow-x: auto; scrollbar-width: none; }
  .rail-groups { flex-direction: row; gap: 4px; }
  .rail-btn { width: auto; flex: none; padding: 8px 10px; }
  .rail-sep, .rail-t, .rail-ch { display: none; }
  .rail-me, .rail-foot { display: none; }
}
@media (prefers-reduced-motion: reduce) { .rail-fly-enter-active, .rail-fly-leave-active { transition: none; } }
</style>
