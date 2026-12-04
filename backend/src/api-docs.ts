/**
 * Открытая документация API: /api/v1/docs (страница Scalar) и /api/v1/openapi.json (описание OpenAPI).
 * В описание попадают только открытые маршруты (/api/public/* и /api/health), закрытые токеном не показываются.
 * Страница работает на боевом сервере без переменной SWAGGER; Scalar грузится с cdn.jsdelivr.net (версия закреплена), нужной
 * политике CSP для этой страницы хватает своего заголовка, остальной API отдаёт строгую.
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
<script id="api-reference" data-url="/${PUBLIC_SPEC_PATH}" data-configuration='{"showDeveloperTools":"never","hideClientButton":true,"agent":{"disabled":true},"telemetry":false,"hideDownloadButton":false}'></script>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}"></script>
</body>
</html>
`

const CSP = "default-src 'self'; script-src https://cdn.jsdelivr.net 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https:; font-src 'self' data: https://cdn.jsdelivr.net https://fonts.scalar.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

type Op = { operationId?: string; tags?: string[] }
type Doc = { paths: object }

/** Оставляет в документе открытые маршруты (с пометкой @Public) из /api/public и /api/health и переписывает адреса на /api/v1. */
export function publicOnly<T extends Doc>(doc: T, publicOps: ReadonlySet<string>): T {
  const paths: Record<string, object> = {}
  for (const [url, item] of Object.entries(doc.paths as Record<string, object>)) {
    if (!(url.startsWith('/api/public/') || url === '/api/health')) continue
    const ops = Object.fromEntries(Object.entries(item).filter(([, op]) => publicOps.has((op as Op).operationId ?? '')))
    if (Object.keys(ops).length) paths[`/api/v${API_VERSION}${url.slice('/api'.length)}`] = ops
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
    .setTitle('우리말 API (открытая часть)')
    .setDescription('Открытые маршруты платформы 우리말: пройденная грамматика, предложения, правила проверки, состояние сервера.\n\n**Токен не нужен.** Пример: `curl https://korean.meeymirita.ru/api/v1/public/sentences`.\n\nАдреса с `/api/v1` и без версии (`/api`) одинаковы, в ответе есть заголовок `X-API-Version`. Закрытая часть API (прогресс, заметки, картинки) здесь не описана.')
    .setVersion(API_VERSION)
    .addServer('/')
    .build()
  const doc = publicOnly(SwaggerModule.createDocument(app, config), publicOperationIds(app))
  for (const [url, item] of Object.entries(doc.paths)) {
    const tag = url.split('/')[4] || 'api'
    for (const op of Object.values(item as object)) if (op && typeof op === 'object' && 'responses' in op) (op as Op).tags = [tag]
  }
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
