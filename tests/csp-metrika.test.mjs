// Политика CSP: фреймы Яндекс.Метрики (mc.yandex.com и .ru) разрешены, иначе в консоли каждой страницы нарушение,
// а при включении CSP_ENFORCE=1 счётчик бы сломался. Читаем исходник: файл Nitro-плагина без Nitro не загрузить.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const src = readFileSync(fileURLToPath(new URL('../frontend/src/nitro/plugins/csp.ts', import.meta.url)), 'utf8')

test('frame-src пускает фреймы Метрики', () => {
  const line = src.split('\n').find(l => l.includes('frame-src'))
  assert.ok(line, 'нет строки frame-src')
  for (const host of ['https://mc.yandex.ru', 'https://mc.yandex.com']) assert.ok(line.includes(host), `нет ${host}`)
})
