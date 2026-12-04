/**
 * Документация API: /api/v1/docs (страница Scalar) и /api/v1/openapi.json (описание OpenAPI).
 * В описании все маршруты (решение владельца 2026-12-04): у открытых (@Public) `security: []`, у остальных нужен токен (bearer),
 * его можно вставить на странице и пробовать запросы. Сама страница открыта всем, вызвать закрытый маршрут без токена нельзя.
 * Scalar грузится с cdn.jsdelivr.net (версия закреплена), нужной политике CSP для этой страницы хватает своего заголовка,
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

const PAGE = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>우리말 API</title>
</head>
<body>
<script id="api-reference" data-url="/${PUBLIC_SPEC_PATH}" data-configuration='{"showDeveloperTools":"never","hideClientButton":true,"agent":{"disabled":true},"telemetry":false,"hideDownloadButton":false,"authentication":{"preferredSecurityScheme":"bearer"}}'></script>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}"></script>
</body>
</html>
`

const CSP = "default-src 'self'; script-src https://cdn.jsdelivr.net 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https:; font-src 'self' data: https://cdn.jsdelivr.net https://fonts.scalar.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

type Op = { operationId?: string; tags?: string[]; security?: object[] }
type Doc = { paths: object }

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

/** operationId (`Контроллер_метод`) всех обработчиков с @Public(): так в описание не попадают маршруты владельца в тех же адресах. */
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

export function setupPublicDocs(app: NestExpressApplication) {
  const config = new DocumentBuilder()
    .setTitle('우리말 API')
    .setDescription('Сервер платформы 우리말: прогресс, заметки, картинки, слова, материалы, наборы перевода, правила проверки, состояние сервера.\n\n**Открытые маршруты** (без замка) работают без токена. Пример: `curl https://korean.meeymirita.ru/api/v1/public/sentences`.\n\n**Остальные** закрыты токеном владельца, гостя или временным токеном для Claude из панели «Входящие»: вставьте его в поле Authentication (bearer), и запросы со страницы пойдут от вашего имени. Без токена закрытый маршрут ответит 401.\n\nАдреса с `/api/v1` и без версии (`/api`) одинаковы, в ответе есть заголовок `X-API-Version`.')
    .setVersion(API_VERSION)
    .addServer('/')
    .addBearerAuth({ type: 'http', scheme: 'bearer', description: 'токен владельца или гостя (при защите кодом из письма — токен сеанса), или временный токен для Claude' })
    .addSecurityRequirements('bearer')
    .build()
  const doc = versioned(SwaggerModule.createDocument(app, config), publicOperationIds(app))
  app.use(`/${PUBLIC_SPEC_PATH}`, (req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path !== '/') return next()
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.json(doc)
  })
  app.use(`/${PUBLIC_DOCS_PATH}`, (req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path !== '/') return next()
    res.setHeader('Content-Security-Policy', CSP)
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.type('html').send(PAGE)
  })
}
