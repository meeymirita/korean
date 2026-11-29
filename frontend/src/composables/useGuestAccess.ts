// Открыта ли гостю текущая страница (список выбирает владелец при создании токена, data/korean/guestPages.ts). Владельцу открыто всё.
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { guestAllowed } from '@/data/korean/guestPages'
import { useProgressStore } from '@/stores/progress'

export function useGuestAccess() {
  const progress = useProgressStore()
  const route = useRoute()
  /** Гость и страница не из его списка. */
  const blocked = computed(() => progress.isGuest && !guestAllowed(progress.guestPages, route.path, route.query))
  /** Показывать ли в меню пункт раздела с таким id. */
  const menuOpen = (id: string) => !progress.isGuest || !progress.guestPages.length || progress.guestPages.includes(id)
  return { blocked, menuOpen }
}
