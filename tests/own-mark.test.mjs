// Метка владельца в cookie `own`: подпись на сервере (backend/src/auth/own-mark.ts) и проверка в серверной части сайта (frontend/src/nitro/utils/ownMark.ts) должны совпадать.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ownMark, OWN_MARK_DAYS } from '../backend/src/auth/own-mark.ts'
import { isOwnMark } from '../frontend/src/nitro/utils/ownMark.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const SECRET = 'test-secret-0123456789abcdef'

describe('метка владельца own', () => {
  test('с секретом: подписанная метка проходит проверку', () => {
    const mark = ownMark(SECRET)
    assert.match(mark, /^\d{10}\.[0-9a-f]{64}$/)
    assert.equal(isOwnMark(mark, SECRET), true)
  })

  test('подделку не принимаем: «1», чужой секрет, правленая подпись и срок', () => {
    const mark = ownMark(SECRET)
    assert.equal(isOwnMark('1', SECRET), false, 'прежняя метка при секрете не годится')
    assert.equal(isOwnMark(mark, 'другой-секрет'), false)
    const [exp, sig] = mark.split('.')
    assert.equal(isOwnMark(`${Number(exp) + 1}.${sig}`, SECRET), false, 'срок правили руками')
    assert.equal(isOwnMark(`${exp}.${'0'.repeat(64)}`, SECRET), false)
    assert.equal(isOwnMark('', SECRET), false)
    assert.equal(isOwnMark(undefined, SECRET), false)
  })

  test('срок: метка живёт OWN_MARK_DAYS дней и потом истекает', () => {
    const now = Date.now()
    const mark = ownMark(SECRET, now)
    assert.equal(isOwnMark(mark, SECRET, now + (OWN_MARK_DAYS - 1) * 86400_000), true)
    assert.equal(isOwnMark(mark, SECRET, now + (OWN_MARK_DAYS + 1) * 86400_000), false)
  })

  test('без секрета остаётся прежняя метка «1»: выдаётся и принимается только она', () => {
    assert.equal(ownMark(undefined), '1')
    assert.equal(ownMark(''), '1')
    assert.equal(isOwnMark('1', undefined), true)
    assert.equal(isOwnMark('1', ''), true)
    assert.equal(isOwnMark('2', undefined), false)
    assert.equal(isOwnMark(ownMark(SECRET), undefined), false)
  })

  test('deploy.sh считает ту же подпись, что проверяет сайт', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'own-mark-'))
    try {
      writeFileSync(path.join(dir, '.env'), `A=1\nOWN_MARK_SECRET=${SECRET}\n`)
      const script = readFileSync(path.join(root, 'scripts/deploy.sh'), 'utf8')
      const fn = script.slice(script.indexOf('own_cookie() {'), script.indexOf('wait_for() {'))
      const out = execFileSync('bash', ['-c', `${fn}\nown_cookie`], { cwd: dir, encoding: 'utf8' }).trim()
      assert.equal(isOwnMark(out, SECRET), true, out)
      writeFileSync(path.join(dir, '.env'), 'A=1\nOWN_MARK_SECRET=\n')
      assert.equal(execFileSync('bash', ['-c', `${fn}\nown_cookie`], { cwd: dir, encoding: 'utf8' }).trim(), '1')
      // эталон: тот же HMAC считает и node
      const exp = out.split('.')[0]
      assert.equal(out.split('.')[1], createHmac('sha256', SECRET).update(`own.${exp}`).digest('hex'))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
