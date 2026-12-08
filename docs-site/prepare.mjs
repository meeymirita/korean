// Собирает content/ для VitePress из README.md и docs/**/*.md (кроме файлов для Claude, см. exclude.mjs) (раскладка репозитория сохраняется,
// поэтому относительные ссылки между файлами работают как есть). Источник правды остаётся в репозитории,
// content/ создаётся заново при каждом запуске и в git не попадает.
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { EXCLUDE } from './exclude.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
const OUT = join(HERE, 'content')

rmSync(join(OUT, 'docs'), { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
cpSync(join(ROOT, 'README.md'), join(OUT, 'README.md'))
cpSync(join(ROOT, 'docs'), join(OUT, 'docs'), { recursive: true })
for (const f of EXCLUDE) rmSync(join(OUT, f), { force: true })
const HTML_OK = new Set(['details', 'summary', 'br', 'img', 'a', 'kbd', 'sub', 'sup', 'b', 'i', 'em', 'strong', 'p', 'div', 'span', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'hr', 'code', 'pre', 'picture', 'source'])
/** Угловые скобки в тексте (`<id>`, `<токен>`) вне кода превращаем в символы, иначе Vue ждёт закрывающий тег. */
const escapeAngles = md => {
  let fence = false
  return md.split('\n').map(line => {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return line }
    if (fence) return line
    return line.split(/(`[^`]*`)/).map((part, i) => i % 2 ? part : part.replace(/<(\/?)([^\s<>\/=]+)/g, (m, sl, name) => HTML_OK.has(name.toLowerCase()) ? m : '&lt;' + sl + name)).join('')
  }).join('\n')
}
// В документах бывают `{{ }}` и угловые скобки в тексте: Vue принял бы их за свой код, поэтому весь текст под v-pre
const wrap = dir => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) wrap(p)
    else if (f.endsWith('.md')) writeFileSync(p, '::: v-pre\n\n' + escapeAngles(readFileSync(p, 'utf8')).replace(/\s+$/, '') + '\n\n:::\n')
  }
}
wrap(join(OUT, 'docs'))
wrap0(join(OUT, 'README.md'))
function wrap0(p) { writeFileSync(p, '::: v-pre\n\n' + escapeAngles(readFileSync(p, 'utf8')).replace(/\s+$/, '') + '\n\n:::\n') }
// Страница-ссылка на репозиторий не нужна; главную пишем сами и не копируем из README
writeFileSync(join(OUT, 'index.md'), readFileSync(join(HERE, 'home.md'), 'utf8'))
console.log('content/ готов')
