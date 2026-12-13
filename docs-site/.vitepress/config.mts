import { defineConfig } from 'vitepress'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const CONTENT = fileURLToPath(new URL('../content', import.meta.url))

// Порядок и группы меню
const GROUPS: [string, string[]][] = [
  ['О проекте', ['README', 'docs/architecture', 'docs/home-and-theme', 'docs/ui', 'docs/docs-site']],
  ['Учёба и данные', ['docs/progress', 'docs/data', 'docs/translate-sets', 'docs/calendar-demo', 'docs/files', 'docs/korea-plan', 'docs/dict']],
  ['Игры и тренажёры', ['docs/game', 'docs/games-catalog', 'docs/bot', 'docs/trainers/']],
  ['Возможности', ['docs/chat', 'docs/voice', 'docs/music', 'docs/manhwa', 'docs/mac-app']],
  ['Сервер и выкладка', ['docs/server', 'docs/docker', 'docs/hosting', 'docs/backup', 'docs/disk-and-telegram', 'docs/telegram']],
]

const walk = (dir: string, out: string[] = []) => {
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) { if (f !== '.vitepress' && f !== 'node_modules') walk(p, out) }
    else if (f.endsWith('.md') && f !== 'index.md') out.push(relative(CONTENT, p).replace(/\.md$/, ''))
  }
  return out
}
const title = (id: string) => {
  const m = readFileSync(join(CONTENT, id + '.md'), 'utf8').match(/^#\s+(.+)$/m)
  return (m ? m[1] : id).replace(/[`*_]/g, '').trim()
}

const ids = walk(CONTENT)
const match = (id: string, x: string) => (x.endsWith('/') ? id.startsWith(x) : id === x)
const sidebar = [
  ...GROUPS.map(([text, members]) => {
    const items = members.flatMap(x => ids.filter(id => match(id, x)))
    return { text, collapsed: items.length > 8, items: items.map(id => ({ text: title(id), link: '/' + id })) }
  }),
].filter(g => g.items.length)
const used = new Set(sidebar.flatMap(g => g.items.map(i => i.link.slice(1))))
const rest = ids.filter(id => !used.has(id))
if (rest.length) sidebar.push({ text: 'Прочее', collapsed: false, items: rest.map(id => ({ text: title(id), link: '/' + id })) })

export default defineConfig({
  srcDir: 'content',
  lang: 'ru-RU',
  title: '우리말 · документация',
  description: 'Документация платформы 우리말: код, данные, игры, сервер и выкладка',
  cleanUrls: true,
  lastUpdated: false,
  ignoreDeadLinks: true,
  head: [['meta', { name: 'robots', content: 'noindex, nofollow' }], ['link', { rel: 'icon', href: 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22><text y=%2226%22 font-size=%2226%22 fill=%22%23e8789a%22>✳︎</text></svg>' }]],
  themeConfig: {
    logo: undefined,
    siteTitle: '우리말 · документация',
    nav: [
      { text: 'О проекте', link: '/README' },
      { text: 'Сайт', link: 'https://korean.meeymirita.ru' },
    ],
    sidebar,
    outline: { level: [2, 3], label: 'На этой странице' },
    docFooter: { prev: 'Назад', next: 'Дальше' },
    returnToTopLabel: 'Наверх',
    sidebarMenuLabel: 'Меню',
    darkModeSwitchLabel: 'Тема',
    lightModeSwitchTitle: 'Светлая тема',
    darkModeSwitchTitle: 'Тёмная тема',
    socialLinks: [{ icon: 'github', link: 'https://github.com/meeymirita/korean' }],
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: 'Поиск', buttonAriaLabel: 'Поиск' },
          modal: {
            noResultsText: 'Ничего не найдено',
            resetButtonTitle: 'Сбросить',
            footer: { selectText: 'выбрать', navigateText: 'листать', closeText: 'закрыть' },
          },
        },
      },
    },
  },
})
