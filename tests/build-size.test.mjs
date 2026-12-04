// Бюджет размера сборки: логика сравнения и подсчёта (сама сборка в CI, шаг «Размер сборки»).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { codeBytes, overBudget } from '../scripts/check-build-size.mjs'

test('считаются только JS и CSS', () => {
  const dir = mkdtempSync(join(tmpdir(), 'size-'))
  try {
    writeFileSync(join(dir, 'a.js'), 'x'.repeat(100))
    writeFileSync(join(dir, 'b.css'), 'x'.repeat(50))
    writeFileSync(join(dir, 'c.png'), 'x'.repeat(999))
    assert.equal(codeBytes(dir), 150)
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('лимит: равно проходит, больше нет', () => {
  assert.equal(overBudget(100, 100), false)
  assert.equal(overBudget(101, 100), true)
})
