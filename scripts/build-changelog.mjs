// CHANGELOG.md в корне репозитория (его показывает GitLab и GitHub) из «Истории» сайта: те же записи, что на странице /history.
// Пишет файл целиком, руками не править. Запуск: node scripts/build-changelog.mjs (или `npm run sync`); тест tests/changelog.test.mjs следит, что файл не отстал.
import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { close, load } from '../tests/_load.mjs'

export const OUT = fileURLToPath(new URL('../CHANGELOG.md', import.meta.url))

/** Дата ГГГГ-ММ-ДД словами: «11 декабря 2026». */
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
export function dateRu(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

export async function build() {
  const { HISTORY } = await load('/src/data/history.ts')
  const out = [
    '# История изменений 우리말',
    '',
    'Что и когда появилось на платформе, человеческим языком. Новое сверху. Тот же список открыт на сайте: [korean.meeymirita.ru/history](https://korean.meeymirita.ru/history).',
    '',
    '> Файл создаёт `scripts/build-changelog.mjs` из `frontend/src/data/history.ts` (`npm run sync`), руками не править: новая запись добавляется в историю сайта.',
    '',
  ]
  let day = ''
  for (const e of HISTORY) {
    if (e.date !== day) {
      day = e.date
      out.push(`## ${dateRu(day)}`, '')
    }
    out.push(`### ${e.title}`, '', e.summary, '')
    for (const it of e.items) out.push(`- ${it}`)
    if (e.items.length) out.push('')
  }
  return out.join('\n').replace(/\n+$/, '\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(OUT, await build())
  close()
  console.log('записано:', OUT)
}
