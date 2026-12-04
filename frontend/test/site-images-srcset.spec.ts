import { describe, expect, it } from 'vitest'
import { syncSrcset } from '../src/lib/siteImagesDom'

function fakeImg(srcset?: string) {
  const attrs = new Map<string, string>(srcset ? [['srcset', srcset]] : [])
  return {
    dataset: {} as DOMStringMap,
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    removeAttribute: (k: string) => void attrs.delete(k),
    attrs,
  }
}

describe('замена картинки и srcset', () => {
  it('замена владельца снимает srcset, снятие замены возвращает', () => {
    const img = fakeImg('a-720.webp 720w, a.webp 1372w')
    syncSrcset(img, true)
    expect(img.attrs.has('srcset')).toBe(false)
    syncSrcset(img, true)
    expect(img.attrs.has('srcset')).toBe(false)
    syncSrcset(img, false)
    expect(img.attrs.get('srcset')).toBe('a-720.webp 720w, a.webp 1372w')
    expect(img.dataset.siSrcset).toBeUndefined()
  })

  it('у картинки без srcset ничего не меняется', () => {
    const img = fakeImg()
    syncSrcset(img, true)
    syncSrcset(img, false)
    expect(img.attrs.size).toBe(0)
  })
})
