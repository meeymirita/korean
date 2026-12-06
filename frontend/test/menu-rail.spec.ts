import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import SideRail from '@/components/korean/SideRail.vue'
import { guestKey, menuActive, menuItem, menuTo, MENU_GROUPS } from '@/data/korean/menu'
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
    const btns = w.findAll('.rail-btn')
    expect(btns).toHaveLength(1 + MENU_GROUPS.length)
    expect(document.body.querySelector('.rail-fly')).toBeNull()

    await btns[2]!.trigger('click') // «Слова и правила»
    await nextTick()
    const fly = () => document.body.querySelector('.rail-fly')
    expect(fly()?.querySelector('h3')?.textContent).toBe('Слова и правила')
    expect(fly()!.querySelectorAll('.rail-fl').length).toBe(MENU_GROUPS[1]!.ids.length)
    expect(fly()!.querySelector('.rail-fl.cur')?.textContent).toContain('Слова') // открыта страница «Слова»
    expect(fly()!.querySelector('.rail-pin')?.textContent).toBe('Закреплено')

    await btns[2]!.trigger('click')
    await nextTick()
    expect(fly()).toBeNull()

    await btns[1]!.trigger('click')
    await nextTick()
    expect(fly()?.querySelector('h3')?.textContent).toBe('Учёба сегодня')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(fly()).toBeNull()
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
