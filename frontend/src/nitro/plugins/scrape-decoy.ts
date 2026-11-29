// Подменённым ответам словаря (nitro/middleware/scrape-guard.ts) нельзя дать индексироваться: Nuxt и кэш Nitro ставят свой X-Robots-Tag,
// поэтому заголовок переписывается перед самым ответом, в том числе у страниц из кэша.
import { setResponseHeader } from 'h3'
import { defineNitroPlugin } from 'nitropack/runtime'

export default defineNitroPlugin(nitro => {
  nitro.hooks.hook('beforeResponse', event => {
    if (!event.context.scrapeDecoy) return
    setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
  })
})
