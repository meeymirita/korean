import { sections } from './sections'

/**
 * Боковое меню-рейка: «Главная» и шесть групп. Нажатие или наведение на группу выдвигает панель со страницами группы.
 * В группах есть и страницы, которых раньше в меню не было (тренажёры, вкладки справочника, экзамены, документация): они открываются и по адресу.
 */
export interface MenuGroup {
  id: string
  name: string
  /** значок группы (имя из `src/lib/icons.ts`): значок главной страницы группы, не из `MENU_ICONS` (там у каждого пункта свой) */
  icon: string
  /** id страниц в порядке панели: раздел из `sections.ts` или `game` */
  ids: string[]
}

export const MENU_GROUPS: MenuGroup[] = [
  { id: 'learn', name: 'Учёба сегодня', icon: 'sun', ids: ['today', 'game', 'review', 'quick', 'mistakes', 'marks', 'trainers'] },
  { id: 'words', name: 'Слова и правила', icon: 'dict', ids: ['words', 'grammar', 'translate-sets', 'map', 'forms', 'lab', 'know', 'particles', 'pairs', 'translate', 'syllables', 'pics', 'keyboard'] },
  { id: 'ref', name: 'Справочник', icon: 'book', ids: ['cheat', 'talk', 'expressions', 'hangul', 'alphabet', 'reading', 'sentences', 'numbers'] },
  { id: 'live', name: 'Живая речь', icon: 'picture', ids: ['vlog', 'vlog-study', 'manhwa', 'clip', 'culture', 'sites'] },
  { id: 'check', name: 'Помощь и проверка', icon: 'speech', ids: ['chat', 'talks', 'exam', 'garden'] },
  { id: 'me', name: 'Я и сервис', icon: 'heart', ids: ['cabinet', 'report', 'docs', 'services'] },
]

/**
 * Страницы, которые стоят в рейке значками (те же и в том же порядке, что были в списке меню до рейки): рейка заполнена, как прежнее меню.
 * Наведение на любую из них выдвигает панель её группы (`groupOfPage`); «Справочник» открывает последнюю вкладку, его вкладки лежат в группе «Справочник».
 */
export const MENU_MAIN = ['home', 'cabinet', 'today', 'game', 'words', 'grammar', 'translate-sets', 'map', 'ref', 'review', 'chat', 'garden', 'exam', 'manhwa', 'vlog']

/** Группа, панель которой открывает страница рейки (у «Главной» её нет). */
export const groupOfPage = (id: string) => MENU_GROUPS.find(g => g.ids.includes(id) || (id === 'ref' && g.id === 'ref'))

export interface MenuItem {
  id: string
  menu: string
  sub: string
  /** нужен вход по токену (в панели рядом замок) */
  private: boolean
  /** только владелец */
  owner: boolean
}

/** Игра «Хлебушек» живёт на своём адресе `/game/home` и в `sections.ts` её нет. */
const GAME_ITEM: MenuItem = { id: 'game', menu: 'Игра на слова', sub: 'слова в игре: десятки режимов, очки и серии', private: true, owner: false }

export function menuItem(id: string): MenuItem | undefined {
  if (id === 'game') return GAME_ITEM
  const s = sections.find(x => x.id === id)
  return s && { id, menu: s.menu, sub: s.sub, private: !!s.private, owner: !!s.owner }
}

/** Режимы игры открываются как `/game/home?game=<id>` (старые адреса `/korean/<id>` перенаправляет `router.options.ts`). */
const GAME_MODES = new Set(['quick', 'particles', 'pairs', 'translate', 'syllables', 'pics', 'keyboard'])
const isRefTab = (id: string) => sections.some(s => s.id === id && s.group === 'ref')

/** Адрес страницы меню. */
export function menuTo(id: string): string {
  if (id === 'game') return '/game/home'
  if (id === 'trainers') return '/game/home?game=match'
  if (GAME_MODES.has(id)) return `/game/home?game=${id}`
  if (isRefTab(id)) return `/korean/ref/${id}`
  return `/korean/${id}`
}

/** Совпадает ли страница меню с открытым адресом (режим игры сверяется по `?game=`). */
export function menuActive(id: string, path: string, query: Record<string, unknown> = {}): boolean {
  const [p, qs] = menuTo(id).split('?')
  if (qs) return path === p && query.game === qs.split('=')[1]
  if (id === 'game') return path.startsWith('/game') && !query.game
  return path === p || path.startsWith(p + '/')
}

/** Какой странице гостевого списка (`guestPages.ts`) соответствует пункт: вкладки справочника идут вместе с разделом «Справочник». */
export const guestKey = (id: string) => (isRefTab(id) ? 'ref' : id)
