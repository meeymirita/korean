<script setup lang="ts" generic="T">
import { computed, ref } from 'vue'
import { groupByMonthWeek } from '@/lib/inboxGroups'
import { usePersisted } from '@/composables/usePersisted'
import { useToastStore } from '@/stores/toast'

/**
 * Записи «Входящих» по месяцам и неделям: каждый месяц и неделю можно свернуть, у каждого заголовка кнопка «отметить всё».
 * По умолчанию раскрыты самый новый месяц и его самая новая неделя; остальное свёрнуто, но число новых записей видно в заголовке.
 */
const props = defineProps<{
  items: readonly T[]
  dateOf: (t: T) => number
  /** Вкладка: от неё зависят запомненные раскрытия */
  scope: string
  isDone: (t: T) => boolean
  /** Отметить (done = true) или вернуть в новые (false) переданные записи; бросает ошибку, если не вышло */
  mark: (items: T[], done: boolean) => Promise<void>
}>()

const toast = useToastStore()
const groups = computed(() => groupByMonthWeek(props.items, props.dateOf))
/** Явные решения владельца: ключ группы → раскрыта ли; чего нет, то по умолчанию (самое новое раскрыто) */
const state = usePersisted<Record<string, boolean>>(`inbox_groups_${props.scope}`, {}, v => typeof v === 'object' && v !== null)
const isOpen = (key: string, fallback: boolean) => state.value[key] ?? fallback
const toggle = (key: string, fallback: boolean) => {
  state.value = { ...state.value, [key]: !isOpen(key, fallback) }
}
const fresh = (list: T[]) => list.filter(x => !props.isDone(x)).length

const busy = ref('')
async function bulk(key: string, list: T[], word: string) {
  const todo = list.filter(x => !props.isDone(x))
  const done = todo.length > 0
  const change = done ? todo : list
  busy.value = key
  try {
    await props.mark(change, done)
    toast.ok(done ? `Отмечено разобранным за ${word}: ${change.length}` : `Возвращено в новые за ${word}: ${change.length}`)
  } catch (e) {
    toast.error((e as Error).message)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="ig">
    <section v-for="(m, mi) in groups" :key="m.key" class="ig-month" :data-month="m.key">
      <header class="ig-h">
        <button type="button" class="ig-toggle" :aria-expanded="isOpen(m.key, mi === 0)" @click="toggle(m.key, mi === 0)">
          <span class="ig-arrow" :class="{ open: isOpen(m.key, mi === 0) }" aria-hidden="true">▸</span>{{ m.label }}
        </button>
        <span class="ig-count">{{ m.items.length }}<template v-if="fresh(m.items)"> · новых {{ fresh(m.items) }}</template></span>
        <button type="button" class="ig-btn" :disabled="busy === m.key" @click="bulk(m.key, m.items, 'месяц')">{{ fresh(m.items) ? 'Отметить всё за месяц' : 'Вернуть всё за месяц в новые' }}</button>
      </header>
      <div v-if="isOpen(m.key, mi === 0)" class="ig-body">
        <section v-for="(w, wi) in m.weeks" :key="w.key" class="ig-week" :data-week="w.key">
          <header class="ig-h ig-hw">
            <button type="button" class="ig-toggle" :aria-expanded="isOpen(`${m.key}/${w.key}`, mi === 0 && wi === 0)" @click="toggle(`${m.key}/${w.key}`, mi === 0 && wi === 0)">
              <span class="ig-arrow" :class="{ open: isOpen(`${m.key}/${w.key}`, mi === 0 && wi === 0) }" aria-hidden="true">▸</span>{{ w.label }}
            </button>
            <span class="ig-count">{{ w.items.length }}<template v-if="fresh(w.items)"> · новых {{ fresh(w.items) }}</template></span>
            <button type="button" class="ig-btn" :disabled="busy === `${m.key}/${w.key}`" @click="bulk(`${m.key}/${w.key}`, w.items, 'неделю')">{{ fresh(w.items) ? 'Отметить всё за неделю' : 'Вернуть всё за неделю в новые' }}</button>
          </header>
          <div v-if="isOpen(`${m.key}/${w.key}`, mi === 0 && wi === 0)" class="ig-items">
            <slot v-for="(it, i) in w.items" :key="i" :item="it" />
          </div>
        </section>
      </div>
    </section>
  </div>
</template>

<style scoped>
.ig { display: flex; flex-direction: column; gap: 14px; }
.ig-month { display: flex; flex-direction: column; gap: 10px; }
.ig-body { display: flex; flex-direction: column; gap: 10px; padding-left: 12px; border-left: 2px solid var(--line); }
.ig-week { display: flex; flex-direction: column; gap: 8px; }
.ig-items { display: flex; flex-direction: column; gap: 10px; }
.ig-h { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 14px; background: rgba(150, 130, 230, .08); }
.ig-hw { background: transparent; padding: 4px 10px; }
.ig-toggle { display: inline-flex; align-items: baseline; gap: 6px; padding: 0; border: 0; background: transparent; font: inherit; font-size: 16px; font-weight: 700; color: var(--ink); cursor: pointer; text-align: left; }
.ig-hw .ig-toggle { font-size: 14.5px; }
.ig-arrow { display: inline-block; transition: transform .2s; }
.ig-arrow.open { transform: rotate(90deg); }
.ig-count { color: var(--muted); font-size: 13px; }
.ig-btn { margin-left: auto; padding: 4px 12px; font: inherit; font-size: 13px; font-weight: 700; color: var(--ink); background: transparent; border: 1px solid var(--line); border-radius: 99px; cursor: pointer; }
.ig-btn:disabled { opacity: .5; cursor: default; }
.ig-btn:hover:not(:disabled) { filter: brightness(.97); }
</style>
