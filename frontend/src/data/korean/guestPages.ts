// Страницы, которые владелец может открыть по гостевому токену (кабинет → Настройки → Гостевой доступ, `GuestAccess.vue`).
// Список строится из разделов сайта (`sections.ts`) без личных страниц владельца (`owner`) и без вкладок справочника: они идут вместе с разделом «Справочник». Страницы вне бокового меню (`group: 'extra'`: тренажёры, культура и другие) в списке есть: они тоже открываются по адресу.
// Пустой список у токена значит «открыто всё». Открытые всем страницы (главная раздела, словарь, история) в список не входят и открыты всегда.
import { sections } from './sections'

export interface GuestPage {
  id: string
  title: string
  hint: string
}

/** Игра «Хлебушек» открывается отдельным адресом `/game/home`, в разделах её нет. */
export const GAME_PAGE: GuestPage = { id: 'game', title: 'Игра на слова', hint: 'игра «Хлебушек»' }

/** Все страницы, которые можно отметить галочкой, в порядке меню. */
export const GUEST_PAGES: GuestPage[] = sections
  .filter(s => !s.owner && s.group !== 'ref' && s.id !== 'home')
  .flatMap(s => (s.id === 'today' ? [{ id: s.id, title: s.menu, hint: s.sub }, GAME_PAGE] : [{ id: s.id, title: s.menu, hint: s.sub }]))

/** Готовые наборы для кнопок над списком. */
export const GUEST_PRESETS: { name: string; ids: string[] }[] = [
  { name: 'Всё', ids: GUEST_PAGES.map(p => p.id) },
  { name: 'Справочник и грамматика', ids: ['ref', 'grammar', 'words', 'map', 'culture'] },
  { name: 'Игры и тренажёры', ids: ['game', 'trainers', 'quick', 'particles', 'pairs', 'translate', 'syllables', 'pics', 'keyboard', 'forms'] },
  { name: 'Ничего', ids: [] },
].map(p => ({ ...p, ids: p.ids.filter(id => GUEST_PAGES.some(g => g.id === id)) }))

const GAME_SECTIONS = new Set(['quick', 'particles', 'pairs', 'translate', 'syllables', 'pics', 'keyboard', 'forms'])

/**
 * Какой странице списка соответствует адрес; `null`: это открытая всем страница (не раздел сайта), её гостевой список не ограничивает.
 * `/korean/<раздел>`, `/korean/ref/<вкладка>` → `ref`, `/game/home?game=<режим>` → раздел режима или `game`.
 */
export function guestPageId(path: string, query: Record<string, unknown> = {}): string | null {
  const m = /^\/korean\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/.exec(path)
  if (m) {
    const id = m[1]!
    if (id === 'home') return null
    if (sections.some(s => s.id === id && s.group === 'ref')) return 'ref'
    return id
  }
  if (path === '/game' || path.startsWith('/game/')) {
    const g = typeof query.game === 'string' ? query.game : ''
    if (g === 'match') return 'trainers'
    return GAME_SECTIONS.has(g) ? g : 'game'
  }
  return null
}

/** Можно ли гостю открыть адрес. Пустой список открытых страниц: можно всё. */
export function guestAllowed(pages: readonly string[], path: string, query: Record<string, unknown> = {}): boolean {
  if (!pages.length) return true
  const id = guestPageId(path, query)
  return id === null || pages.includes(id)
}
