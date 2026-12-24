import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import SideRail from '@/components/korean/SideRail.vue'
import { guestKey, kidActive, menuActive, menuItem, menuKidsFlat, menuTo, MENU_GROUPS, MENU_KIDS, MENU_MAIN, pageActive } from '@/data/korean/menu'
import { MENU_ICONS, sections } from '@/data/korean/sections'
import { ICONS } from '@/lib/icons'

// Боковое меню-рейка: группы страниц, адреса и выезжающая панель.
describe('меню-рейка: данные', () => {
  it('каждая страница группы существует, нигде не повторяется, у неё есть значок и адрес', () => {
    const all = MENU_GROUPS.flatMap(g => g.ids)
    expect(new Set(all).size, 'страница в двух группах').toBe(all.length)
    for (const id of all) {
      expect(menuItem(id), `нет страницы «${id}»`).toBeTruthy()
      expect(ICONS[MENU_ICONS[id] ?? ''], `нет значка у «${id}»`).toBeTruthy()
      expect(menuTo(id), id).toMatch(/^\/(korean|game)\//)
    }
    for (const g of MENU_GROUPS) expect(ICONS[g.icon], `нет значка группы ${g.id}`).toBeTruthy()
  })

  it('все разделы сайта есть в какой-то группе, кроме «Главной» и самого «Справочника» (его вкладки есть)', () => {
    const inGroups = new Set(MENU_GROUPS.flatMap(g => g.ids))
    const rest = sections.map(s => s.id).filter(id => !inGroups.has(id))
    expect(rest.sort()).toEqual(['home', 'ref'])
    expect(inGroups.has('game')).toBe(true)
  })

  it('переход к историям открывает полку, а в деле остаётся активной Манхва', () => {
    expect(menuKidsFlat('manhwa').map(k => k.to)).toEqual(['/korean/manhwa', '/korean/manhwa?tab=stories'])
    expect(menuActive('story', '/korean/manhwa', { tab: 'stories' })).toBe(true)
    expect(menuActive('manhwa', '/korean/manhwa', { tab: 'stories' })).toBe(false)
    expect(pageActive('manhwa', '/korean/story', { id: 'demo' })).toBe(true)
  })

  it('курс доступен в рейке и в мобильной группе живой речи', () => {
    expect(MENU_MAIN).toContain('course')
    expect(MENU_GROUPS.find(g => g.id === 'live')?.ids).toContain('course')
    expect(menuItem('course')?.owner).toBe(true)
    for (const id of MENU_MAIN) expect(menuItem(id), id).toBeTruthy()
  })

  it('подстраницы: только у страниц, где они есть («Карта», «Слова», «Сегодня» без панели), у каждой строки адрес и значок', () => {
    for (const id of ['map', 'words', 'today', 'translate-sets', 'garden', 'home']) expect(MENU_KIDS[id], id).toBeUndefined()
    for (const id of Object.keys(MENU_KIDS)) {
      expect(MENU_MAIN, `${id} не в рейке`).toContain(id)
      const kids = menuKidsFlat(id)
      expect(kids.length, id).toBeGreaterThan(0)
      for (const k of kids) {
        expect(ICONS[k.icon], `нет значка ${k.icon} у ${k.id}`).toBeTruthy()
        expect(k.to, k.id).toMatch(/^\/(korean|game)\//)
      }
    }
    // «Игра на слова» показывает режимы: у каждого свой адрес ?game=
    const modes = menuKidsFlat('game')
    expect(modes.length).toBeGreaterThan(30)
    expect(modes.every(m => m.to.startsWith('/game/home?game='))).toBe(true)
  })

  it('каждая страница сайта достижима: стоит в рейке или лежит в подстраницах какой-то страницы', () => {
    const tos = new Set(Object.keys(MENU_KIDS).flatMap(id => menuKidsFlat(id).map(k => k.to)))
    expect(sections.map(s => s.id).filter(id => !MENU_MAIN.includes(id) && !tos.has(menuTo(id)))).toEqual([])
  })

  it('значок страницы подсвечен и на её подстранице; строка вкладки открыта по ?tab=', () => {
    expect(pageActive('game', '/game/home', { game: 'word' })).toBe(true)
    expect(pageActive('ref', '/korean/ref/hangul')).toBe(true)
    expect(pageActive('cabinet', '/korean/report')).toBe(true)
    expect(pageActive('map', '/korean/words')).toBe(false)
    expect(kidActive('/korean/exam?tab=big', '/korean/exam', { tab: 'big' })).toBe(true)
    expect(kidActive('/korean/exam?tab=big', '/korean/exam', { tab: 'units' })).toBe(false)
    expect(kidActive('/korean/cabinet', '/korean/cabinet', {})).toBe(true)
    expect(kidActive('/korean/cabinet', '/korean/cabinet', { tab: 'week' })).toBe(false)
    expect(kidActive('/game/home?game=match', '/game/home', { game: 'match', mode: 'type' })).toBe(false)
  })

  it('адреса: режимы игры в ?game=, вкладки справочника в /ref/, остальное /korean/<id>', () => {
    expect(menuTo('game')).toBe('/game/home')
    expect(menuTo('trainers')).toBe('/game/home?game=match')
    expect(menuTo('particles')).toBe('/game/home?game=particles')
    expect(menuTo('cheat')).toBe('/korean/ref/cheat')
    expect(menuTo('words')).toBe('/korean/words')
    expect(guestKey('cheat')).toBe('ref')
    expect(guestKey('words')).toBe('words')
  })

  it('какая страница открыта: режим игры по ?game=, вкладка справочника по /ref/', () => {
    expect(menuActive('words', '/korean/words')).toBe(true)
    expect(menuActive('words', '/korean/words-x')).toBe(false)
    expect(menuActive('cheat', '/korean/ref/cheat')).toBe(true)
    expect(menuActive('talk', '/korean/ref/cheat')).toBe(false)
    expect(menuActive('particles', '/game/home', { game: 'particles' })).toBe(true)
    expect(menuActive('particles', '/game/home', { game: 'pairs' })).toBe(false)
    expect(menuActive('game', '/game/home', {})).toBe(true)
    expect(menuActive('game', '/game/home', { game: 'pairs' })).toBe(false)
  })
})

describe('меню-рейка: компонент', () => {
  it('рейка из «Главной» и групп; нажатие открывает панель, повторное закрывает, Esc закрывает; ничего не открывается само', async () => {
    const w = await mountSuspended(SideRail, { props: { wide: false, focus: false }, route: '/korean/words' })
    const btns = w.findAll('.rail-groups button.rail-btn')
    expect(btns).toHaveLength(MENU_GROUPS.length)
    expect(document.body.querySelector('.rail-fly')).toBeNull()

    await btns[1]!.trigger('click') // «Слова и правила»
    await nextTick()
    const fly = () => document.body.querySelector('.rail-fly')
    expect(fly()?.querySelector('h3')?.textContent).toBe('Слова и правила')
    expect(fly()!.querySelectorAll('.rail-fl').length).toBe(MENU_GROUPS[1]!.ids.length)
    expect(fly()!.querySelector('.rail-fl.cur')?.textContent).toContain('Слова') // открыта страница «Слова»
    expect(fly()!.querySelector('.rail-pin')?.textContent).toBe('Закреплено')

    await btns[1]!.trigger('click')
    await nextTick()
    expect(fly()).toBeNull()

    await btns[0]!.trigger('click')
    await nextTick()
    expect(fly()?.querySelector('h3')?.textContent).toBe('Учёба сегодня')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(fly()).toBeNull()
    w.unmount()
  })

  it('значки страниц в порядке прежнего меню; наведение на «Игру» выдвигает панель с режимами, у «Карты» панели нет, уход мыши закрывает', async () => {
    const w = await mountSuspended(SideRail, { props: { wide: false, focus: false }, route: '/korean/words' })
    const links = w.findAll('.rail-pages .rail-btn')
    expect(links.map(l => l.attributes('href'))).toEqual(MENU_MAIN.map(menuTo))
    expect(links.find(l => l.classes('on'))?.attributes('href')).toBe('/korean/words')
    await links[MENU_MAIN.indexOf('game')]!.trigger('mouseenter')
    await new Promise(r => setTimeout(r, 250))
    expect(document.body.querySelector('.rail-fly h3')?.textContent).toBe('Игра на слова')
    expect(document.body.querySelectorAll('.rail-fly .rail-fl').length).toBe(menuKidsFlat('game').length)
    await links[MENU_MAIN.indexOf('map')]!.trigger('mouseenter')
    await new Promise(r => setTimeout(r, 700))
    expect(document.body.querySelector('.rail-fly')).toBeNull()
    await links[MENU_MAIN.indexOf('map')]!.trigger('mouseenter')
    await new Promise(r => setTimeout(r, 250))
    expect(document.body.querySelector('.rail-fly')).toBeNull()
    await links[MENU_MAIN.indexOf('exam')]!.trigger('mouseenter')
    await new Promise(r => setTimeout(r, 250))
    expect(document.body.querySelector('.rail-fly h3')?.textContent).toBe('Экзамены')
    await w.find('.rail').trigger('mouseleave')
    await new Promise(r => setTimeout(r, 500))
    expect(document.body.querySelector('.rail-fly')).toBeNull()
    w.unmount()
  })

  it('кнопки «Подписи» и «Спрятать меню» отдают выбор наружу', async () => {
    const w = await mountSuspended(SideRail, { props: { wide: false, focus: false }, route: '/korean/words' })
    const fb = w.findAll('.rail-fb')
    await fb[0]!.trigger('click')
    expect(w.emitted('wide')![0]).toEqual([true])
    await fb[1]!.trigger('click')
    expect(w.emitted('focus')![0]).toEqual([true])
    w.unmount()
  })
})
