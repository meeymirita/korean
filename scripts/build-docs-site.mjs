// Страница «Документация» (/korean/docs): все .md проекта (docs/**, README.md, CLAUDE.md) превращаются в HTML и кладутся в backend/src/docs-site/docs.data.ts.
// Файл создаётся этим скриптом, руками не править; его же вызывает `npm run sync`. Сервер отдаёт документацию только владельцу (`GET /api/docs-site`).
// Relative-ссылки между файлами (`docs/data.md#раздел`, `../README.md`) превращаются в переход внутри страницы (`?doc=data#раздел`).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Marked } from 'marked'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
export const OUT = join(ROOT, 'backend/src/docs-site/docs.data.ts')

/** Группы меню: [название, id файлов или префиксы папок (с «/» на конце)]. Что не попало ни в одну, идёт в «Прочее». */
export const GROUPS = [
  ['О проекте', ['README', 'CLAUDE', 'architecture', 'home-and-theme', 'ui', 'docs-site']],
  ['Учёба и данные', ['progress', 'data', 'translate-sets', 'dict']],
  ['Игры и тренажёры', ['game', 'games-catalog', 'bot', 'trainers/']],
  ['Возможности', ['chat', 'voice', 'music', 'manhwa', 'mac-app', 'desktop-skill']],
  ['Сервер и выкладка', ['server', 'docker', 'hosting', 'backup', 'disk-and-telegram', 'telegram']],
  ['Идеи и записки', ['ideas', 'map-notes/']],
]

const mdFiles = (dir, out = []) => {
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) mdFiles(p, out)
    else if (f.endsWith('.md')) out.push(p)
  }
  return out
}

/** Все источники: id → путь. README и CLAUDE лежат в корне, остальное в docs/. */
export function sources() {
  const map = new Map()
  map.set('README', join(ROOT, 'README.md'))
  map.set('CLAUDE', join(ROOT, 'CLAUDE.md'))
  for (const p of mdFiles(join(ROOT, 'docs'))) map.set(relative(join(ROOT, 'docs'), p).replace(/\.md$/, ''), p)
  return map
}

/** Якорь из заголовка (кириллица остаётся, как на GitHub). */
export const slug = text =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** id документа по относительной ссылке из файла `from` (`../README.md`, `data.md`, `docs/data.md`); null, если это не наш md. */
export function resolveDoc(href, from, ids) {
  const path = href.split('#')[0]
  if (!path.endsWith('.md')) return null
  const base = from === 'README' || from === 'CLAUDE' ? '' : posix.dirname('docs/' + from)
  const abs = posix.normalize(posix.join(base, path))
  const id = abs === 'README.md' ? 'README' : abs === 'CLAUDE.md' ? 'CLAUDE' : abs.startsWith('docs/') ? abs.slice(5).replace(/\.md$/, '') : null
  return id && ids.has(id) ? id : null
}

export function render(md, id, ids) {
  const headings = []
  const used = new Map()
  const marked = new Marked({
    gfm: true,
    renderer: {
      // сырой HTML в тексте (`<токен>`) показываем как текст, а не как разметку
      html: ({ text }) => esc(text),
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens)
        let a = slug(text) || 'раздел'
        const n = used.get(a) ?? 0
        used.set(a, n + 1)
        if (n) a += `-${n}`
        if (depth === 2 || depth === 3) headings.push({ level: depth, id: a, text: text.replace(/<[^>]+>/g, '') })
        return `<h${depth} id="${a}">${text}</h${depth}>\n`
      },
      link({ href, tokens }) {
        const text = this.parser.parseInline(tokens)
        const doc = resolveDoc(href, id, ids)
        if (doc) {
          const anchor = href.includes('#') ? '#' + href.split('#')[1] : ''
          return `<a href="?doc=${encodeURIComponent(doc)}${anchor}" data-doc="${esc(doc)}" data-anchor="${esc(anchor.slice(1))}">${text}</a>`
        }
        if (/^https?:/.test(href)) return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`
        return `<a href="${esc(href)}">${text}</a>`
      },
      table({ header, rows }) {
        const cell = (c, tag) => `<${tag}${c.align ? ` style="text-align:${c.align}"` : ''}>${this.parser.parseInline(c.tokens)}</${tag}>`
        const head = `<tr>${header.map(c => cell(c, 'th')).join('')}</tr>`
        const body = rows.map(r => `<tr>${r.map(c => cell(c, 'td')).join('')}</tr>`).join('')
        return `<div class="docs-table"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>\n`
      },
    },
  })
  return { html: marked.parse(md), headings }
}

export function collect() {
  const src = sources()
  const ids = new Set(src.keys())
  const docs = []
  for (const [id, path] of src) {
    const md = readFileSync(path, 'utf8')
    const title = /^#\s+(.+)$/m.exec(md)?.[1]?.replace(/[`*]/g, '') ?? id
    const group = GROUPS.find(([, m]) => m.some(x => (x.endsWith('/') ? id.startsWith(x) : id === x)))?.[0] ?? 'Прочее'
    const { html, headings } = render(md, id, ids)
    docs.push({ id, title, group, html, headings })
  }
  const order = [...GROUPS.map(g => g[0]), 'Прочее']
  const rank = d => GROUPS.flatMap(([, m]) => m).findIndex(x => (x.endsWith('/') ? d.id.startsWith(x) : d.id === x))
  docs.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || (rank(a) < 0 ? 999 : rank(a)) - (rank(b) < 0 ? 999 : rank(b)) || a.id.localeCompare(b.id))
  return { docs, order: order.filter(g => docs.some(d => d.group === g)) }
}

export async function build() {
  const json = JSON.stringify(collect())
  return `// Файл создаёт scripts/build-docs-site.mjs из docs/**/*.md, README.md и CLAUDE.md, руками не править (npm run sync).
// Страница «Документация» (/korean/docs): HTML каждого файла, меню по группам, заголовки для оглавления.
export const DOCS_JSON = ${JSON.stringify(json)}
`
}
