import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import KguReader from '@/components/korean/KguReader.vue'

// Панель с книгой: страницы грузятся параллельно и не затирают друг друга; переход по номеру знает, какие страницы загружены.
let fire: (nums: number[]) => void
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    els: HTMLElement[] = []
    constructor(cb: (e: Array<{ isIntersecting: boolean; target: Element }>) => void) {
      fire = nums => cb(this.els.filter(e => nums.includes(Number(e.dataset.n))).map(target => ({ isIntersecting: true, target })))
    }
    observe(e: HTMLElement) { this.els.push(e) }
    disconnect() {}
  })
  // страницы отвечают в обратном порядке: чем меньше номер, тем позже
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const n = Number(url.split('/').pop())
    return new Promise(res => setTimeout(() => res(new Response(new Blob(['x'], { type: 'image/webp' }), { status: 200 })), (50 - n) * 4))
  }))
  URL.createObjectURL = vi.fn((b: Blob) => `blob:test-${b.size}-${Math.random()}`)
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => vi.unstubAllGlobals())

describe('панель с книгой', () => {
  it('одновременно подъехавшие страницы загружаются все, ни одна не остаётся «…»', async () => {
    const w = await mountSuspended(KguReader, { props: { pages: [26, 27, 28, 29], open: true, split: 0.46, dragging: false }, attachTo: document.body })
    await flushPromises()
    fire([26, 27, 28, 29])
    await new Promise(r => setTimeout(r, 400))
    await flushPromises()
    expect(document.querySelectorAll('.kr img').length).toBe(4)
    expect(document.querySelectorAll('.kr .ph').length).toBe(0)
    w.unmount()
  })

  it('переход по номеру: незагруженная страница даёт подсказку, загруженная нет', async () => {
    const w = await mountSuspended(KguReader, { props: { pages: [26, 27], open: true, split: 0.46, dragging: false }, attachTo: document.body })
    await flushPromises()
    const input = document.querySelector<HTMLInputElement>('.kr .jump input')!
    input.value = '90'
    input.dispatchEvent(new Event('input'))
    document.querySelector('.kr .jump')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(document.querySelector('.kr .note')?.textContent).toContain('90')
    input.value = '27'
    input.dispatchEvent(new Event('input'))
    document.querySelector('.kr .jump')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(document.querySelector('.kr .note')).toBeNull()
    w.unmount()
  })
})
