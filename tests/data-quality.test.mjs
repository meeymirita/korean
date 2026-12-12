import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../scripts/check-data-quality.mjs', import.meta.url))

describe('качество данных (npm run data:check)', () => {
  test('слова, переводы и пул предложений проходят проверку', () => {
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr || r.stdout)
    assert.match(r.stdout, /Качество данных в порядке/)
  })
})
