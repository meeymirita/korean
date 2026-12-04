import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { collect, render, resolveDoc, slug, sources } from '../scripts/build-docs-site.mjs'

// Страница «Документация»: все .md проекта в HTML, внутренние ссылки, оглавление.
describe('документация: сборка HTML из .md', () => {
  test('в страницу попадают все файлы docs/, README и CLAUDE, у каждого заголовок и группа', () => {
    const { docs, order } = collect()
    assert.equal(docs.length, sources().size)
    for (const id of ['README', 'CLAUDE', 'data', 'translate-sets', 'trainers/bread-game']) assert.ok(docs.some(d => d.id === id), id)
    for (const d of docs) {
      assert.ok(d.title && d.html.length > 20, d.id)
      assert.ok(order.includes(d.group), `${d.id}: группа ${d.group}`)
    }
    assert.ok(!docs.some(d => d.group === 'Прочее'), 'новый файл docs/ нужно положить в GROUPS (scripts/build-docs-site.mjs)')
  })

  test('относительные ссылки между файлами ведут на файлы страницы', () => {
    const ids = new Set(['README', 'CLAUDE', 'data', 'trainers/bread-game', 'ideas'])
    assert.equal(resolveDoc('data.md#раздел', 'ideas', ids), 'data')
    assert.equal(resolveDoc('../README.md', 'data', ids), 'README')
    assert.equal(resolveDoc('docs/data.md', 'README', ids), 'data')
    assert.equal(resolveDoc('bread-game.md', 'trainers/README', ids), 'trainers/bread-game')
    assert.equal(resolveDoc('нет.md', 'data', ids), null)
    assert.equal(resolveDoc('https://example.com/a.md', 'data', ids), null)
    const { docs } = collect()
    const known = new Set(docs.map(d => d.id))
    for (const d of docs) for (const m of d.html.matchAll(/data-doc="([^"]+)"/g)) assert.ok(known.has(m[1]), `${d.id} → ${m[1]}`)
  })

  test('сырой HTML показывается текстом, внешние ссылки открываются в новой вкладке, заголовки получают якоря', () => {
    const { html, headings } = render('# Про <токен>\n\n## Раздел\n\nСсылка [сайт](https://example.com) и <script>x</script>.\n\n## Раздел\n', 'data', new Set(['data']))
    assert.ok(!html.includes('<script>'))
    assert.match(html, /&lt;script&gt;/)
    assert.match(html, /target="_blank" rel="noopener noreferrer"/)
    assert.deepEqual(headings.map(h => h.id), ['раздел', 'раздел-1'])
    assert.equal(slug('Как `собирается` пул'), 'как-собирается-пул')
  })
})
