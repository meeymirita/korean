// Страницы словаря (/dict, /ru) читают с поиска: человеку и роботу не нужны ~200 подсказок «заранее скачать» все картинки и скрипты остального сайта.
// Они раздувают страницу (около 25 КБ разметки), тратят трафик и не проходят проверку HTML (ссылка с `as` обязана быть preload / modulepreload).
// Внутри сайта нужное подгружается при переходе, как и без подсказок.
import { defineNitroPlugin } from 'nitropack/runtime'

const PREFETCH = /<link rel="prefetch"[^>]*>/g
const inScope = (path: string) => /^\/(?:dict|ru)(?:[/?]|$)/.test(path)

export default defineNitroPlugin(nitroApp => {
  nitroApp.hooks.hook('render:html', (html, { event }) => {
    if (!inScope(event.path)) return
    html.head = html.head.map(h => h.replace(PREFETCH, ''))
  })
})
