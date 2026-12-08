// Документация (VitePress, docs-site/): каждый файл docs/ должен попасть в меню, а не в «Прочее».
// Группы заданы в docs-site/.vitepress/config.mts (GROUPS); новый файл в docs/ допиши туда.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXCLUDE } from '../docs-site/exclude.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const config = readFileSync(join(ROOT, 'docs-site/.vitepress/config.mts'), 'utf8')
const groups = config.slice(config.indexOf('const GROUPS'), config.indexOf('const walk'))
const members = [...groups.matchAll(/'((?:README|docs\/)[^']*)'/g)].map(m => m[1])

const files = (dir, out = []) => {
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) files(p, out)
    else if (f.endsWith('.md')) out.push(relative(ROOT, p).replace(/\.md$/, ''))
  }
  return out
}

test('каждый файл docs/ есть в группах меню VitePress', () => {
  const ids = files(join(ROOT, 'docs')).filter(id => !EXCLUDE.includes(id + '.md'))
  const lost = ids.filter(id => !members.some(m => (m.endsWith('/') ? id.startsWith(m) : id === m)))
  assert.deepEqual(lost, [], 'новый файл docs/ нужно положить в GROUPS (docs-site/.vitepress/config.mts)')
})

test('в группах нет файлов, которых нет в репозитории', () => {
  const ids = new Set([...files(join(ROOT, 'docs')), 'README'])
  const dead = members.filter(m => (m.endsWith('/') ? ![...ids].some(id => id.startsWith(m)) : !ids.has(m)))
  assert.deepEqual(dead, [])
})

test('адрес документации есть на странице «Сервисы», образ и порт описаны в compose и .env.example', () => {
  assert.match(readFileSync(join(ROOT, 'frontend/src/data/korean/services.ts'), 'utf8'), /id: 'docs'/)
  assert.match(readFileSync(join(ROOT, 'docker-compose.yml'), 'utf8'), /^  docs:$/m)
  assert.match(readFileSync(join(ROOT, '.env.example'), 'utf8'), /^DOCS_PORT=/m)
})

test('файлы для Claude не попадают на сайт документации и существуют в репозитории', () => {
  for (const f of EXCLUDE) assert.ok(statSync(join(ROOT, f)).isFile(), f)
  assert.ok(!members.some(m => EXCLUDE.includes(m + '.md')), 'исключённый файл не должен быть в GROUPS')
})
