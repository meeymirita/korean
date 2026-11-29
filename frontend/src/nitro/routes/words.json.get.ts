// Публичный словарь для сверки на дубли (его читает приложение Claude): файл лежит в серверных ресурсах Nitro, а не в public/,
// потому что статические файлы отдаются мимо middleware, а выгрузки должны считаться (nitro/middleware/scrape-guard.ts).
// Файл собирает scripts/build-words-json.mjs.
import { defineEventHandler, setResponseHeader } from 'h3'
import { useStorage } from 'nitropack/runtime'

export default defineEventHandler(async event => {
  const raw = await useStorage('assets:words').getItemRaw('words.json')
  setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8')
  setResponseHeader(event, 'Cache-Control', 'public, max-age=900')
  return raw
})
