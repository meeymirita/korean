// node scripts/story-reader.mjs <korean_stories> <отдельная папка для загрузки>
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve, sep } from 'node:path'

const sharp = createRequire(new URL('../backend/package.json', import.meta.url))('sharp')
const [, , src, dest] = process.argv
assert(src && dest && !(resolve(dest) + sep).startsWith(resolve(src) + sep), 'Нужна отдельная папка')
const out = join(dest, 'reader')
const images = join(out, 'images')
mkdirSync(images, { recursive: true })
const read = id => JSON.parse(readFileSync(join(src, id + '.json'), 'utf8'))
function save(id, value) {
  const file = join(out, id + '.json')
  const json = JSON.stringify(value)
  if (!existsSync(file)) writeFileSync(file, json, { flag: 'wx' })
  assert(readFileSync(file, 'utf8') === json, 'Для изменённой книги нужна новая папка')
}

async function extract(url) {
  const match = /^data:image\/(jpeg|webp|png);base64,([A-Za-z0-9+/=]+)$/.exec(url)
  assert(match, 'Неизвестный формат рисунка')
  const bytes = Buffer.from(match[2], 'base64')
  assert(bytes.length <= 12 * 1024 * 1024, 'Картинка больше лимита кэша')
  const name = createHash('sha256').update(bytes).digest('hex') + '.' + (match[1] === 'jpeg' ? 'jpg' : match[1])
  const file = join(images, name)
  const { width, height, format } = await sharp(bytes).metadata()
  assert(format === match[1] && width && height)
  await sharp(bytes).stats()
  if (!existsSync(file)) writeFileSync(file, bytes, { flag: 'wx' })
  assert(readFileSync(file).equals(bytes), 'Не совпали байты рисунка')
  return { name, width, height }
}

const catalog = read('catalog')
const seen = new Set()
for (const card of catalog.stories) {
  const { slug, cover, ...info } = card
  assert(/^[a-z0-9][a-z0-9-]{0,30}$/.test(slug) && !seen.has(slug))
  seen.add(slug)
  try {
    const fast = existsSync(join(src, slug + '-fast.json'))
    const { html } = read(fast ? slug + '-fast' : slug)
    const parts = new Map()
    let body = ''
    let at = 0
    let count = 0
    for (const [i, section] of [...html.matchAll(/<section\b[^>]*\bid="p(\d+)"/gi)].entries()) {
      assert(Number(section[1]) === i + 1, 'Нарушен порядок страниц')
    }
    assert(html.match(/<section\b[^>]*\bid="p\d+"/gi)?.length === card.pages, 'Проверь число страниц')
    for (const tag of html.matchAll(/<img\b[^>]*>/gi)) {
      const part = /data-part="(\d+)"/.exec(tag[0])?.[1]
      const index = /data-index="(\d+)"/.exec(tag[0])?.[1]
      if (part && !parts.has(part)) parts.set(part, read(slug + '-img-' + part).pictures)
      const url = part ? parts.get(part)[Number(index)] : /\bsrc="([^"]+)"/.exec(tag[0])?.[1]
      const { name, width, height } = await extract(url)
      const clean = tag[0].replace(/\s(?:src|width|height|data-part|data-index)="[^"]*"/gi, '')
      body += html.slice(at, tag.index) + clean.replace(/\s*\/?>$/, ' data-file="' + name + '" width="' + width + '" height="' + height + '">')
      at = tag.index + tag[0].length
      count++
    }
    body += html.slice(at)
    assert(count && !body.includes('data:image/'), 'Проверь встроенные рисунки')
    const thumb = await extract(cover)
    save(slug + '-fast', { story: { slug, ...info, cover: '' }, html: body })
    card.cover = thumb.name
    console.log(slug, count, Buffer.byteLength(html), '→', Buffer.byteLength(body))
  } catch (error) {
    console.error(slug, 'оставлена прежняя версия', error.message.slice(0, 180))
    process.exitCode = 1
  }
}
save('catalog', catalog)
