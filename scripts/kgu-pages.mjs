// Загрузка страниц учебника Korean Grammar in Use на сайт (страница /korean/kgu): режет PDF и шлёт каждую страницу на сервер.
// Использование: TOKEN=<токен владельца> BASE=http://localhost:3011 node scripts/kgu-pages.mjs <файл.pdf> <с> <по>
// <с> и <по> это номера страниц КНИГИ (как в оглавлении); страница PDF на единицу больше (PDF_OFFSET). Картинки в git не попадают: их хранит сервер.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const [pdf, from, to] = process.argv.slice(2)
const TOKEN = process.env.TOKEN
const BASE = process.env.BASE || 'http://localhost:3011'
const PDF_OFFSET = 1
if (!pdf || !from || !to || !TOKEN) {
  console.error('нужно: TOKEN=… node scripts/kgu-pages.mjs <файл.pdf> <с> <по>')
  process.exit(1)
}
const a = Number(from)
const b = Number(to)
if (!(a >= 1 && b >= a && b - a < 400)) {
  console.error('неверный диапазон страниц')
  process.exit(1)
}

const dir = mkdtempSync(path.join(tmpdir(), 'kgu-'))
try {
  execFileSync('pdftoppm', ['-f', String(a + PDF_OFFSET), '-l', String(b + PDF_OFFSET), '-r', '130', '-jpeg', '-jpegopt', 'quality=88', pdf, path.join(dir, 'p')])
  const files = readdirSync(dir).filter(f => f.endsWith('.jpg')).sort()
  let sent = 0
  for (const [i, f] of files.entries()) {
    const page = a + i
    const form = new FormData()
    form.append('file', new Blob([readFileSync(path.join(dir, f))], { type: 'image/jpeg' }), `${page}.jpg`)
    const res = await fetch(`${BASE}/api/kgu/pages/${page}`, { method: 'PUT', headers: { Authorization: `Bearer ${TOKEN}` }, body: form })
    if (!res.ok) throw new Error(`страница ${page}: ответ ${res.status}`)
    sent++
  }
  console.log(`загружено страниц: ${sent} (книга ${a}–${b})`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
