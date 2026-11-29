import { describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ReviewView from '@/views/korean/ReviewView.vue'
import { CATN } from '@/data/korean/words'
import { PAIR_SETS, SETS, pool } from '@/data/korean/trainer'

// «Повторение»: сначала список групп маленькими карточками, выбранная группа открывается с двумя режимами («Карточки» и «Соединить слова»).
const open = (g = '', m = '') => mountSuspended(ReviewView, { route: `/korean/review${g ? `?g=${g}${m ? `&m=${m}` : ''}` : ''}` })

describe('«Повторение»: выбор группы', () => {
  it('без группы виден список: все слова, темы словаря, «Грамматика» и «Предложения»; раунда ещё нет', async () => {
    const w = await open()
    expect(w.findAll('.rv-gcard').map(c => c.find('b').text())).toEqual(['Все слова', ...Object.values(CATN), ...SETS.map(s => s.title), ...PAIR_SETS.map(s => s.title)])
    expect(w.findAll('.rv-gsec h3').map(h => h.text())).toEqual(['Слова', 'Грамматика', 'Предложения'])
    expect(w.find('.rv-deck').exists()).toBe(false)
    expect(w.find('.rv-gcard[data-group="qwords"] small').text()).toContain(`${pool('qwords').length} слов`)
    w.unmount()
  })

  it('нажатие на карточку группы открывает раунд только по ней; «Все группы» возвращает список', async () => {
    localStorage.clear()
    const w = await open()
    await w.find('.rv-gcard[data-group="qwords"]').trigger('click')
    await vi.waitFor(() => expect(w.find('.rv-gname').exists()).toBe(true))
    expect(w.find('.rv-gname').text()).toBe('Вопросительные слова')
    expect(w.find('.rv-count').text()).toBe('осталось 5')
    expect(pool('qwords').map(x => x.k)).toContain(w.find('.rv-front .big').text())
    await w.find('.rv-back-btn').trigger('click')
    await vi.waitFor(() => expect(w.find('.rv-gcard').exists()).toBe(true))
    expect(w.find('.rv-deck').exists()).toBe(false)
    w.unmount()
  })

  it('набор по грамматике даёт раунд из своих слов, у предложений нет звёздочки', async () => {
    localStorage.clear()
    const q = await open('qsent')
    // предложения в очки слов не идут: раунд из десяти на закрепление
    expect(q.find('.rv-count').text()).toBe('осталось 10')
    expect(pool('qsent').map(x => x.blank)).toContain(q.find('.rv-front .big').text())
    // спереди предложение с пропуском, сзади целое
    expect(q.find('.rv-front .big').text()).toContain('___')
    expect(q.find('.rv-back .big').text()).not.toContain('___')
    expect(q.find('.rv-front .big').classes()).toContain('long')
    expect(q.find('.rv-bottom').exists()).toBe(false)
    q.unmount()

    const s = await open('sent')
    expect(s.find('.rv-count').text()).toBe('осталось 10')
    expect(s.find('.rv-bottom').exists()).toBe(false)
    s.unmount()

    const all = await open('all')
    expect(all.find('.rv-bottom').exists()).toBe(true)
    expect(all.find('.rv-front .big').classes()).not.toContain('long')
    all.unmount()
  })

  it('второй режим «Соединить слова»: две колонки со словами группы; «Карточки» возвращает карточку', async () => {
    localStorage.clear()
    const w = await open('qwords', 'match')
    expect(w.find('.rv-deck').exists()).toBe(false)
    expect(w.find('.mg').exists()).toBe(true)
    const cols = w.findAll('.mg-col')
    expect(cols.length).toBe(2)
    const left = cols[0]!.findAll('.mg-card')
    expect(left.length).toBeGreaterThanOrEqual(2)
    expect(left.length).toBe(cols[1]!.findAll('.mg-card').length)
    // галочка «показывать чтение» прячет чтение под корейским словом
    expect(w.find('.mg-col .mg-card small, .mg-col .mg-card .rd').exists()).toBe(true)
    await w.find('.rv-chk input').setValue(false)
    expect(w.find('.mg-col .mg-card small, .mg-col .mg-card .rd').exists()).toBe(false)
    await w.findAll('.rv-modes .chip')[0]!.trigger('click')
    await vi.waitFor(() => expect(w.find('.mg').exists()).toBe(false))
    expect(w.find('.rv-deck').exists()).toBe(true)
    w.unmount()
  })
})
