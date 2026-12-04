/**
 * Документация API (Scalar):
 * - /api/v1/docs и /api/v1/openapi.json: открытая часть (/api/public/* и /api/health), токен не нужен, страницей можно делиться;
 * - /api/v1/docs/full: полная документация (все маршруты). Сама страница не секретна, но описание она берёт из /api/spec,
 *   а тот отвечает только владельцу (`ApiSpecController`, @Owner): страница читает токен или сеанс из localStorage сайта
 *   (вход токеном или кодом из Telegram), без входа показывает подсказку войти. Решение владельца 2026-12-04: закрытые и
 *   админские адреса не должны быть видны посетителям.
 * У открытых (@Public) операций `security: []`, у остальных нужен токен (bearer): на полной странице он уже подставлен.
 * Scalar грузится с cdn.jsdelivr.net (версия закреплена), нужной политике CSP для этих страниц хватает своего заголовка,
 * остальной API отдаёт строгую.
 */
import { NestExpressApplication } from '@nestjs/platform-express'
import { ModulesContainer } from '@nestjs/core'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import type { NextFunction, Request, Response } from 'express'
import { PUBLIC } from './auth/auth.js'
import { API_VERSION } from './api-version.js'

const SCALAR_VERSION = '1.86.2'
export const PUBLIC_DOCS_PATH = `api/v${API_VERSION}/docs`
export const PUBLIC_SPEC_PATH = `api/v${API_VERSION}/openapi.json`

const SCALAR_OPTIONS = '"showDeveloperTools":"never","hideClientButton":true,"agent":{"disabled":true},"telemetry":false,"hideDownloadButton":false'

const PAGE = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>우리말 API</title>
</head>
<body>
<script id="api-reference" data-url="/${PUBLIC_SPEC_PATH}" data-configuration='{${SCALAR_OPTIONS}}'></script>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}"></script>
</body>
</html>
`

/** Полная документация: токен берётся из localStorage сайта (ключи `progress_token` и `progress_session`, как у `stores/progress.ts`). */
const FULL_PAGE = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>우리말 API (полная)</title>
</head>
<body>
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}"></script>
<script>
(function () {
  var app = document.getElementById('app')
  var t = localStorage.getItem('progress_token') || ''
  var s = localStorage.getItem('progress_session') || ''
  var bearer = t === 'ses' ? 'ses:' + s : s ? t + ' ' + s : t
  function say(m) {
    app.innerHTML = '<div style="font:16px system-ui;max-width:560px;margin:15vh auto;padding:0 20px"><h2>우리말 API</h2><p>' + m + '</p><p><a href="/korean/home">Войти на сайте</a>, потом открыть эту страницу снова.</p></div>'
  }
  if (!t) return say('Полная документация открывается после входа на сайт (токеном или кодом из Telegram).')
  fetch('/api/spec', { headers: { Authorization: 'Bearer ' + bearer } })
    .then(function (r) { if (r.ok) return r.json(); throw r.status })
    .then(function (spec) {
      Scalar.createApiReference('#app', { content: spec, ${SCALAR_OPTIONS}, authentication: { preferredSecurityScheme: 'bearer', securitySchemes: { bearer: { token: bearer } } } })
    })
    .catch(function (e) { say(e === 401 || e === 403 ? 'Токен не подошёл или сеанс закончился.' : 'Не удалось загрузить описание (' + e + ').') })
})()
</script>
</body>
</html>
`

const CSP = "default-src 'self'; script-src https://cdn.jsdelivr.net 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https:; font-src 'self' data: https://cdn.jsdelivr.net https://fonts.scalar.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

type Op = { operationId?: string; tags?: string[]; security?: object[] }
type Doc = { paths: object }

/** Полное описание для владельца: его отдаёт `GET /api/spec` (только владельцу). */
let fullSpec: object | null = null
export const getFullSpec = () => fullSpec

/**
 * Переписывает адреса документа на /api/v1, группирует маршруты по разделу адреса (/api/notes/... → notes, без @ApiTags в каждом
 * контроллере) и снимает требование токена (`security: []`) у открытых операций (@Public).
 */
export function versioned<T extends Doc>(doc: T, publicOps: ReadonlySet<string>): T {
  const paths: Record<string, object> = {}
  for (const [url, item] of Object.entries(doc.paths as Record<string, Record<string, unknown>>)) {
    const section = url.split('/')[2] || 'api'
    const ops = Object.fromEntries(
      Object.entries(item).map(([key, raw]) => {
        if (!raw || typeof raw !== 'object' || !('responses' in raw)) return [key, raw]
        const op = raw as Op
        return [key, { ...op, tags: [section], ...(publicOps.has(op.operationId ?? '') ? { security: [] } : {}) }]
      }),
    )
    paths[`/api/v${API_VERSION}${url.slice('/api'.length)}`] = ops
  }
  return { ...doc, paths }
}

/** Оставляет открытую часть: /api/v1/public/* и /api/v1/health, и только операции с `security: []` (@Public); группа по имени после public. */
export function publicSubset<T extends Doc>(doc: T): T {
  const base = `/api/v${API_VERSION}`
  const paths: Record<string, object> = {}
  for (const [url, item] of Object.entries(doc.paths as Record<string, Record<string, unknown>>)) {
    if (!(url.startsWith(`${base}/public/`) || url === `${base}/health`)) continue
    const tag = url.split('/')[4] || 'health'
    const ops = Object.fromEntries(
      Object.entries(item)
        .filter(([, op]) => op && typeof op === 'object' && Array.isArray((op as Op).security) && !(op as Op).security!.length)
        .map(([key, op]) => [key, { ...(op as Op), tags: [tag] }]),
    )
    if (Object.keys(ops).length) paths[url] = ops
  }
  return { ...doc, paths }
}

/** operationId (`Контроллер_метод`) всех обработчиков с @Public(): так в открытое описание не попадают маршруты владельца в тех же адресах. */
export function publicOperationIds(app: NestExpressApplication): Set<string> {
  const ids = new Set<string>()
  for (const mod of app.get(ModulesContainer).values()) for (const w of mod.controllers.values()) {
    const proto = w.metatype?.prototype as Record<string, unknown> | undefined
    if (!proto || !w.metatype) continue
    for (const key of Object.getOwnPropertyNames(proto)) {
      const fn = proto[key]
      if (key !== 'constructor' && typeof fn === 'function' && Reflect.getMetadata(PUBLIC, fn)) ids.add(`${w.metatype.name}_${key}`)
    }
  }
  return ids
}

const FULL_DESCRIPTION =
  'Сервер платформы 우리말: прогресс, заметки, картинки, слова, материалы, наборы перевода, правила проверки, состояние сервера.\n\n**Открытые маршруты** (без замка) работают без токена. Пример: `curl https://korean.meeymirita.ru/api/v1/public/sentences`.\n\n**Остальные** закрыты токеном владельца, гостя или временным токеном для Claude из панели «Входящие»: на этой странице токен уже подставлен в Authentication (bearer), запросы идут от вашего имени. Без токена закрытый маршрут ответит 401.\n\nАдреса с `/api/v1` и без версии (`/api`) одинаковы, в ответе есть заголовок `X-API-Version`.'
const PUBLIC_DESCRIPTION =
  'Открытые маршруты платформы 우리말: пройденная грамматика, предложения, правила проверки, состояние сервера.\n\n**Токен не нужен.** Пример: `curl https://korean.meeymirita.ru/api/v1/public/sentences`.\n\nАдреса с `/api/v1` и без версии (`/api`) одинаковы, в ответе есть заголовок `X-API-Version`. Закрытая часть API (прогресс, заметки, картинки) здесь не описана, она есть в полной документации для владельца.'

const get = (path: string, handler: (res: Response) => void) => (req: Request, res: Response, next: NextFunction) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path !== path) return next()
  handler(res)
}

export function setupApiDocs(app: NestExpressApplication) {
  const bearer = { type: 'http' as const, scheme: 'bearer', description: 'токен владельца или гостя (при защите кодом из письма — токен сеанса), или временный токен для Claude' }
  const publicOps = publicOperationIds(app)
  const full = new DocumentBuilder().setTitle('우리말 API').setDescription(FULL_DESCRIPTION).setVersion(API_VERSION).addServer('/').addBearerAuth(bearer).addSecurityRequirements('bearer').build()
  fullSpec = versioned(SwaggerModule.createDocument(app, full), publicOps)
  const open = new DocumentBuilder().setTitle('우리말 API (открытая часть)').setDescription(PUBLIC_DESCRIPTION).setVersion(API_VERSION).addServer('/').build()
  const openDoc = publicSubset(versioned(SwaggerModule.createDocument(app, open), publicOps))
  app.use(`/${PUBLIC_SPEC_PATH}`, get('/', res => {
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.json(openDoc)
  }))
  app.use(`/${PUBLIC_DOCS_PATH}`, (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    if (req.path !== '/' && req.path !== '/full') return next()
    res.setHeader('Content-Security-Policy', CSP)
    res.setHeader('Cache-Control', req.path === '/' ? 'public, max-age=300' : 'no-store')
    res.type('html').send(req.path === '/' ? PAGE : FULL_PAGE)
  })
}
