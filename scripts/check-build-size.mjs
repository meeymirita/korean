// Бюджет размера сборки сайта: сумма JS и CSS в frontend/.output/public/_nuxt не больше лимита из scripts/build-size-budget.json.
// Ловит случайный тяжёлый пакет. Запуск после `npm run build`: node scripts/check-build-size.mjs. Лимит поднимай осознанно, в том же коммите.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function overBudget(total, limit) {
  return total > limit
}

export function codeBytes(dir) {
  let sum = 0
  for (const name of readdirSync(dir)) if (/\.(js|css)$/.test(name)) sum += statSync(`${dir}/${name}`).size
  return sum
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = fileURLToPath(new URL('../frontend/.output/public/_nuxt', import.meta.url))
  const { maxCodeBytes } = JSON.parse(readFileSync(new URL('./build-size-budget.json', import.meta.url), 'utf8'))
  const total = codeBytes(dir)
  const mb = n => (n / 1e6).toFixed(2)
  if (overBudget(total, maxCodeBytes)) {
    console.error(`Сборка тяжелее бюджета: JS и CSS ${mb(total)} МБ при лимите ${mb(maxCodeBytes)} МБ. Найди, что выросло (npx nuxi analyze), либо подними лимит в scripts/build-size-budget.json.`)
    process.exit(1)
  }
  console.log(`Размер JS и CSS ${mb(total)} МБ, лимит ${mb(maxCodeBytes)} МБ: в порядке`)
}
