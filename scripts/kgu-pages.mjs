// Страницы учебника Korean Grammar in Use для сайта (страница /korean/kgu): режет PDF на картинки по номерам страниц КНИГИ (как в оглавлении).
// Страница PDF на единицу больше (PDF_OFFSET): первая страница PDF это обложка. Картинки в git не попадают.
//
// 1) Папка для Яндекс.Диска (положить в корень Диска как korean_kgu, файлы 1.webp, 2.webp…):
//    OUT=~/Downloads/korean_kgu node scripts/kgu-pages.mjs <файл.pdf> [с] [по]
// 2) Сразу на сервер (локально или боевой):
//    TOKEN=<токен владельца> BASE=http://localhost:3011 node scripts/kgu-pages.mjs <файл.pdf> [с] [по]
// Без [с] и [по] режутся все страницы книги. Кусками по 30 страниц, чтобы не грузить ноутбук.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'

const [pdf, from, to] = process.argv.slice(2)
const TOKEN = process.env.TOKEN
const BASE = process.env.BASE || 'http://localhost:3011'
const OUT = process.env.OUT ? process.env.OUT.replace(/^~(?=\/)/, homedir()) : ''
const PDF_OFFSET = 1
const CHUNK = 30
const WIDTH = 1100
if (!pdf || (!TOKEN && !OUT)) {
  console.error('нужно: OUT=<папка> node scripts/kgu-pages.mjs <файл.pdf> [с] [по]  или  TOKEN=… node scripts/kgu-pages.mjs <файл.pdf> [с] [по]')
  process.exit(1)
}

const info = execFileSync('pdfinfo', [pdf], { encoding: 'utf8' })
const total = Number(/Pages:\s+(\d+)/.exec(info)?.[1])
const a = from ? Number(from) : 1
const b = to ? Number(to) : total - PDF_OFFSET
if (!(a >= 1 && b >= a && b + PDF_OFFSET <= total)) {
  console.error(`неверный диапазон страниц (в книге 1–${total - PDF_OFFSET})`)
  process.exit(1)
}

// sharp лежит в backend: сервер так же сжимает загрузку (ширина 1100, webp)
const sharp = OUT ? createRequire(new URL('../backend/package.json', import.meta.url))('sharp') : null
if (OUT) mkdirSync(OUT, { recursive: true })

let sent = 0
for (let start = a; start <= b; start += CHUNK) {
  const end = Math.min(b, start + CHUNK - 1)
  const dir = mkdtempSync(path.join(tmpdir(), 'kgu-'))
  try {
    execFileSync('pdftoppm', ['-f', String(start + PDF_OFFSET), '-l', String(end + PDF_OFFSET), '-r', '130', '-jpeg', '-jpegopt', 'quality=88', pdf, path.join(dir, 'p')])
    const files = readdirSync(dir).filter(f => f.endsWith('.jpg')).sort()
    for (const [i, f] of files.entries()) {
      const page = start + i
      const jpg = readFileSync(path.join(dir, f))
      if (OUT) {
        writeFileSync(path.join(OUT, `${page}.webp`), await sharp(jpg).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer())
      } else {
        const form = new FormData()
        form.append('file', new Blob([jpg], { type: 'image/jpeg' }), `${page}.jpg`)
        const res = await fetch(`${BASE}/api/kgu/pages/${page}`, { method: 'PUT', headers: { Authorization: `Bearer ${TOKEN}` }, body: form })
        if (!res.ok) throw new Error(`страница ${page}: ответ ${res.status}`)
      }
      sent++
    }
    console.log(`страницы ${start}–${end} готовы`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
console.log(`${OUT ? 'сохранено в ' + OUT : 'загружено на ' + BASE}: ${sent} страниц (книга ${a}–${b})`)
