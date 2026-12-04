/**
 * Открытая документация API: /api/v1/docs (страница Scalar) и /api/v1/openapi.json (описание OpenAPI).
 * В описание попадают только открытые маршруты (/api/public/* и /api/health), закрытые токеном не показываются.
 * Страница работает на боевом сервере без переменной SWAGGER; Scalar грузится с cdn.jsdelivr.net (версия закреплена), нужной
 * политике CSP для этой страницы хватает своего заголовка, остальной API отдаёт строгую.
 */
import { NestExpressApplication } from '@nestjs/platform-express'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import type { NextFunction, Request, Response } from 'express'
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
<script id="api-reference" data-url="/${PUBLIC_SPEC_PATH}"></script>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}"></script>
</body>
</html>
`

const CSP = "default-src 'self'; script-src https://cdn.jsdelivr.net 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https:; font-src 'self' data: https://cdn.jsdelivr.net https://fonts.scalar.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

/** Оставляет в документе открытые маршруты и переписывает адреса на /api/v1. */
export function publicOnly<T extends { paths: Record<string, unknown> }>(doc: T): T {
  const paths: Record<string, unknown> = {}
  for (const [url, item] of Object.entries(doc.paths)) {
    if (!(url.startsWith('/api/public/') || url === '/api/public' || url === '/api/health')) continue
    paths[`/api/v${API_VERSION}${url.slice('/api'.length)}`] = item
  }
  return { ...doc, paths }
}

export function setupPublicDocs(app: NestExpressApplication) {
  const config = new DocumentBuilder()
    .setTitle('우리말 API (открытая часть)')
    .setDescription('Открытые маршруты платформы 우리말: пройденная грамматика, предложения, правила проверки, состояние сервера. Токен не нужен. Адреса с /api/v1 и без версии (/api) одинаковы.')
    .setVersion(API_VERSION)
    .addServer('/')
    .build()
  const doc = publicOnly(SwaggerModule.createDocument(app, config))
  for (const [url, item] of Object.entries(doc.paths)) {
    const tag = url.split('/')[4] || 'api'
    for (const op of Object.values(item as object)) if (op && typeof op === 'object' && 'responses' in op) (op as { tags: string[] }).tags = [tag]
  }
  app.use(`/${PUBLIC_SPEC_PATH}`, (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || req.path !== '/') return next()
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.json(doc)
  })
  app.use(`/${PUBLIC_DOCS_PATH}`, (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || req.path !== '/') return next()
    res.setHeader('Content-Security-Policy', CSP)
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.type('html').send(PAGE)
  })
}
