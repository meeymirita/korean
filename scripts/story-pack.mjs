// node scripts/story-pack.mjs <папка с catalog.json> <новая папка для быстрой читалки>
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const sharp = createRequire(new URL('../backend/package.json', import.meta.url))('sharp')
const [, , src, dest] = process.argv
assert(src && dest, 'Укажите исходную и выходную папки')
const read = id => JSON.parse(readFileSync(join(src, id + '.json'), 'utf8'))
const save = (id, value) => writeFileSync(join(dest, id + '.json'), JSON.stringify(value), { flag: 'wx' })
mkdirSync(dest, { recursive: true })
for (const card of read('catalog').stories) {
  const { slug, cover, ...info } = card
  assert(/^[a-z0-9][a-z0-9-]{0,30}$/.test(slug) && cover)
  const { html } = read(slug)
  const images = [...html.matchAll(/src="data:image\/jpeg;base64,([^"]+)"/g)]
  assert(images.length && images.length === html.match(/<img /g)?.length)
  const parts = []
  const slots = []
  const converted = new Map()
  for (const [, base64] of images) {
    // Размеры сохраняются. Повторные кадры используют уже загруженный файл.
    if (!converted.has(base64)) {
      const { data, info: size } = await sharp(Buffer.from(base64, 'base64')).webp({ quality: 91 }).toBuffer({ resolveWithObject: true })
      const url = 'data:image/webp;base64,' + data.toString('base64')
      if (!slots.length) {
        slots.push('src="' + url + '"')
        continue
      }
      if (!parts.length || parts.at(-1).length === 4) parts.push([])
      const index = parts.at(-1).push(url) - 1
      converted.set(base64, 'data-part="' + parts.length + '" data-index="' + index + '" width="' + size.width + '" height="' + size.height + '"')
    }
    slots.push(converted.get(base64))
  }
  let i = 0
  const body = html.replace(/src="data:image\/jpeg;base64,[^"]+"/g, () => slots[i++])
  assert.equal(i, images.length)
  parts.forEach((pictures, j) => save(slug + '-img-' + (j + 1), { pictures }))
  save(slug + '-fast', { story: { ...info, slug, cover: '' }, html: body })
  console.log(slug, images.length, parts.length, Buffer.byteLength(body))
}
