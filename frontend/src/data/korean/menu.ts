import { GAME_GROUPS, GAME_MIX, type GameCard } from '../games'
import { MENU_ICONS, sections } from './sections'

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
  { id: 'words', name: 'Слова и правила', icon: 'dict', ids: ['words', 'grammar', 'translate-sets', 'map', 'forms', 'kgu', 'lesson', 'book-plan', 'lab', 'know', 'particles', 'pairs', 'translate', 'syllables', 'pics', 'keyboard'] },
  { id: 'ref', name: 'Справочник', icon: 'book', ids: ['cheat', 'talk', 'expressions', 'hangul', 'alphabet', 'reading', 'sentences', 'numbers'] },
  { id: 'live', name: 'Живая речь', icon: 'picture', ids: ['course', 'vlog', 'vlog-study', 'manhwa', 'story', 'clip', 'culture', 'sites'] },
  { id: 'check', name: 'Помощь и проверка', icon: 'speech', ids: ['chat', 'talks', 'exam', 'garden'] },
  { id: 'me', name: 'Я и сервис', icon: 'heart', ids: ['cabinet', 'report', 'services', 'korea-plan'] },
]

/**
 * Страницы, которые стоят в рейке значками (те же и в том же порядке, что были в списке меню до рейки): рейка заполнена, как прежнее меню.
 * Наведение на значок выдвигает панель **этой страницы** с её подстраницами (`menuKids`); у страницы без подстраниц («Карта», «Слова») панели нет.
 * Группы (`MENU_GROUPS`) остались для касания (телефон, iPad): там наведения нет, и в рейке «Главная» и шесть групп.
 */
export const MENU_MAIN = ['home', 'cabinet', 'today', 'game', 'words', 'grammar', 'translate-sets', 'map', 'ref', 'review', 'chat', 'garden', 'exam', 'course', 'manhwa', 'vlog']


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
  if (id === 'story') return '/korean/manhwa?tab=stories'
  if (id === 'game') return '/game/home'
  if (id === 'trainers') return '/game/home?game=match'
  if (GAME_MODES.has(id)) return `/game/home?game=${id}`
  if (isRefTab(id)) return `/korean/ref/${id}`
  return `/korean/${id}`
}

/** Совпадает ли страница меню с открытым адресом (режим игры сверяется по `?game=`). */
export function menuActive(id: string, path: string, query: Record<string, unknown> = {}): boolean {
  if (id === 'story') return path === '/korean/story' || (path === '/korean/manhwa' && query.tab === 'stories')
  if (id === 'manhwa') return path === '/korean/manhwa' && query.tab !== 'stories'
  const [p, qs] = menuTo(id).split('?')
  if (qs) return path === p && query.game === qs.split('=')[1]
  if (id === 'game') return path.startsWith('/game') && !query.game
  return path === p || path.startsWith(p + '/')
}

/** Какой странице гостевого списка (`guestPages.ts`) соответствует пункт: вкладки справочника идут вместе с разделом «Справочник». */
export const guestKey = (id: string) => (isRefTab(id) ? 'ref' : id)

/** Строка панели: подстраница, режим игры или вкладка страницы. */
export interface MenuKid {
  id: string
  name: string
  sub: string
  to: string
  /** имя значка из `src/lib/icons.ts` */
  icon: string
  /** нужен вход по токену (рядом замок) */
  private: boolean
  /** только владелец: гостю не показывается */
  owner: boolean
  /** ключ списка страниц гостя (`guestPages.ts`) */
  key: string
  /** id раздела, если это страница из `sections.ts`: счётчик и горячая клавиша */
  section?: string
}
export interface MenuKidSection {
  title?: string
  items: MenuKid[]
}

const kidOfPage = (id: string): MenuKid | undefined => {
  const it = menuItem(id)
  return it && { id, name: it.menu, sub: it.sub, to: menuTo(id), icon: MENU_ICONS[id] ?? 'star', private: it.private, owner: it.owner, key: guestKey(id), section: id }
}
const kidOfGame = (g: GameCard): MenuKid => ({ id: g.id, name: g.name, sub: g.desc, to: g.to, icon: g.icon, private: true, owner: false, key: 'game' })
const tab = (page: string, id: string, name: string, icon: string, sub: string, to: string, owner = false): MenuKid => ({ id: `${page}:${id}`, name, sub, to, icon, private: true, owner, key: page })

/** Вкладки кабинета (`?tab=`, как в `CabinetView.vue`). Отчёт, сервисы и документация это отдельные страницы. */
const CABINET_TABS: MenuKid[] = [
  tab('cabinet', 'overview', 'Обзор', 'home', 'прогресс, цель дня и серия', '/korean/cabinet'),
  tab('cabinet', 'repeat', 'Повторить', 'arrows', 'слова, которые пора повторить', '/korean/cabinet?tab=repeat'),
  tab('cabinet', 'week', 'Неделя', 'calendar', 'цели и итоги недели', '/korean/cabinet?tab=week'),
  tab('cabinet', 'notes', 'Заметки', 'notebook', 'твои заметки и картинки к ним', '/korean/cabinet?tab=notes'),
  tab('cabinet', 'notifications', 'Уведомления', 'bell', 'письма и напоминания', '/korean/cabinet?tab=notifications', true),
  tab('cabinet', 'telegram', 'Telegram', 'mail', 'уведомления в группу', '/korean/cabinet?tab=telegram', true),
  tab('cabinet', 'settings', 'Настройки', 'wrench', 'профиль, цель, копии и сброс', '/korean/cabinet?tab=settings'),
]
/** Вкладки экзаменов (`?tab=`, как `TABS` в `ExamView.vue`). */
const EXAM_TABS: MenuKid[] = [
  tab('exam', 'blitz', 'Блиц дня', 'stopwatch', '5 минут каждый день', '/korean/exam?tab=blitz'),
  tab('exam', 'units', 'Экзамен единицы', 'board', 'по одной единице книги', '/korean/exam?tab=units'),
  tab('exam', 'big', 'Большой экзамен', 'trophy', 'всё пройденное', '/korean/exam?tab=big'),
  tab('exam', 'topik', 'Пробник TOPIK I', 'chart', 'прогноз баллов', '/korean/exam?tab=topik'),
]

const pages = (ids: string[]): MenuKid[] => ids.map(kidOfPage).filter((k): k is MenuKid => !!k)

/**
 * Подстраницы страниц рейки. Нет записи: у страницы нет подстраниц и панель не показывается.
 * Страница, которой нет в рейке («Формы», «Мастерская», «Вырезка»…), лежит под страницей, к которой относится по смыслу, иначе до неё не добраться.
 */
export const MENU_KIDS: Record<string, () => MenuKidSection[]> = {
  game: () => [
    { title: 'Быстрый старт', items: GAME_MIX.map(kidOfGame) },
    ...GAME_GROUPS.map(g => ({ title: g.title, items: g.games.map(kidOfGame) })),
  ],
  ref: () => [{ items: pages(['cheat', 'talk', 'expressions', 'hangul', 'alphabet', 'reading', 'sentences', 'numbers']) }],
  cabinet: () => [{ items: [...CABINET_TABS.slice(0, 3), ...pages(['report']), ...CABINET_TABS.slice(3), ...pages(['services', 'korea-plan'])] }],
  exam: () => [{ items: EXAM_TABS }],
  review: () => [{ items: pages(['mistakes', 'marks']) }],
  grammar: () => [{ items: pages(['forms', 'kgu', 'lesson', 'book-plan', 'lab', 'know']) }],
  chat: () => [{ items: pages(['talks']) }],
  manhwa: () => [{ items: pages(['manhwa', 'story']) }],
  vlog: () => [{ items: pages(['vlog-study', 'clip', 'culture', 'sites']) }],
}

/** Все подстраницы одной страницы подряд (для подсветки значка, когда открыта одна из них). */
export const menuKidsFlat = (id: string): MenuKid[] => (MENU_KIDS[id]?.() ?? []).flatMap(s => s.items)

/** Строки панели группы (касание): страницы группы как подстраницы. */
export const groupKids = (g: MenuGroup): MenuKid[] => pages(g.ids)

/** Открыт ли адрес строки: совпадает путь и параметры `game`, `mode`, `tab` (отсутствующий параметр равен пустому). */
export function kidActive(to: string, path: string, query: Record<string, unknown> = {}): boolean {
  const [p, qs = ''] = to.split('?')
  const want = new URLSearchParams(qs)
  if (path !== p) return false
  return ['game', 'mode', 'tab'].every(k => (want.get(k) ?? '') === (typeof query[k] === 'string' ? (query[k] as string) : ''))
}

/** Значок рейки подсвечен, когда открыта сама страница или одна из её подстраниц (режим игры, вкладка, «Отчёт»). */
export function pageActive(id: string, path: string, query: Record<string, unknown> = {}): boolean {
  if (id === 'manhwa' && path === '/korean/story') return true
  if (id === 'game') return path.startsWith('/game')
  return menuActive(id, path, query) || menuKidsFlat(id).some(k => kidActive(k.to, path, query))
}
