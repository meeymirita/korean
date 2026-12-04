// Границы слоёв (dependency-cruiser): сайт и сервер не нарушают правила из .dependency-cruiser.cjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

test('нарушений границ слоёв нет', () => {
  const r = spawnSync('npm', ['run', '--silent', 'deps'], { cwd: root, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stdout + r.stderr)
})
