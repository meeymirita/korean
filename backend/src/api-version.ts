/**
 * Версии API. Основной адрес с версией: /api/v1/... (то же, что /api/...: старые адреса остаются и работают без изменений).
 * Приставка /v1 снимается до роутера и лимитов, поэтому все проверки по пути (/api/dict/, /api/public/...) работают одинаково.
 * Появится несовместимое изменение: новая версия получит свой контроллер или модуль, а /v1 останется как есть.
 */
import type { NextFunction, Request, Response } from 'express'

export const API_VERSION = '1'
const PREFIX = `/api/v${API_VERSION}`
/** Адреса документации /api/v1: их отдаёт api-docs.ts, снимать приставку с них нельзя. */
const DOC_PATHS = new Set([`${PREFIX}/docs`, `${PREFIX}/docs/full`, `${PREFIX}/openapi.json`])

/** `/api/v1/x?a=1` → `/api/x?a=1`; адреса без версии и адреса документации возвращаются как есть. */
export function stripVersion(url: string): string {
  const path = url.split('?')[0] ?? ''
  if (DOC_PATHS.has(path) || DOC_PATHS.has(path.replace(/\/$/, ''))) return url
  if (url === PREFIX || url.startsWith(`${PREFIX}/`) || url.startsWith(`${PREFIX}?`)) return '/api' + url.slice(PREFIX.length)
  return url
}

export function apiVersion(req: Request, res: Response, next: NextFunction) {
  if (req.url.startsWith('/api')) {
    res.setHeader('X-API-Version', API_VERSION)
    req.url = stripVersion(req.url)
    req.originalUrl = stripVersion(req.originalUrl)
  }
  next()
}
