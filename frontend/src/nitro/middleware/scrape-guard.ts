// Защита страниц словаря (/dict, /ru) от массового сбора: см. lib/scrapeGuard.ts и docs/hosting.md, «Защита от парсинга».
// Работает до кэша Nitro и после учёта заходов (dict-visit.ts: имена файлов идут по алфавиту), поэтому видны и страницы из кэша.
// Люди открывают страницы словаря по ссылкам внутри сайта без запроса к серверу, а роботы-сборщики каждый раз просят страницу целиком: их и считаем.
import { defineEventHandler, getRequestHeader, getRequestIP, getRequestURL, parseCookies, setResponseHeader, setResponseStatus, type H3Event } from 'h3'
import { promises as dns } from 'node:dns'
import { useRuntimeConfig } from '#imports'
import { isOwnMark } from '../utils/ownMark'
import { BulkLimit, CLAIMED_BOT, ScrapeGuard, TRAP_PATH, botHost, decoyPath } from '../../lib/scrapeGuard'

const guard = new ScrapeGuard()
/** Выгрузок /words.json в час с одного адреса. */
const bulk = new BulkLimit(10, 60 * 60_000)
const DAY = 24 * 60 * 60_000
const verified = new Map<string, { ok: boolean; at: number }>()
let words: { at: number; dict: string[]; ru: string[] } | null = null
let loading: Promise<void> | null = null

/** Сообщает API о срабатывании защиты (журнал событий и оповещение, backend/src/dict/dict.guard.service.ts). Ошибки молча игнорируются: страница от них не зависит. */
function report(event: H3Event, kind: 'decoy' | 'trap' | 'block' | 'bulk', ip: string, path: string) {
  const base = useRuntimeConfig(event).apiBase as string
  void fetch(`${base}/api/dict/guard`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind, ip, path, ua: getRequestHeader(event, 'user-agent') ?? '' }),
    signal: AbortSignal.timeout(2_000),
  }).catch(() => undefined)
}

const skip = (path: string) => path.endsWith('_payload.json') || /\.(png|jpe?g|webp|svg|ico|css|js|map|txt|xml|json)$/i.test(path)
const inScope = (path: string) => path === '/dict' || path.startsWith('/dict/') || path === '/ru' || path.startsWith('/ru/')

/** Настоящий ли это поисковый робот: обратный DNS адреса указывает на домен поисковика, а прямой DNS этого имени возвращает тот же адрес. */
async function isRealBot(ip: string): Promise<boolean> {
  const hit = verified.get(ip)
  if (hit && Date.now() - hit.at < DAY) return hit.ok
  let ok = false
  try {
    const hosts = await Promise.race([dns.reverse(ip), new Promise<string[]>((_, no) => setTimeout(() => no(new Error('timeout')), 1500))])
    for (const host of hosts) {
      if (!botHost(host)) continue
      const back = await dns.lookup(host, { all: true })
      if (back.some(a => a.address === ip)) ok = true
    }
  } catch {
    ok = false
  }
  if (verified.size > 5000) verified.clear()
  verified.set(ip, { ok, at: Date.now() })
  return ok
}

/** Адреса слов для подмены берём из карты сайта API (кэш на 6 часов; пока не загрузилась, подмену заменяет отказ). */
async function loadWords(event: H3Event) {
  if (words && Date.now() - words.at < 6 * 60 * 60_000) return
  loading ??= (async () => {
    try {
      const base = useRuntimeConfig(event).apiBase as string
      const res = await fetch(`${base}/api/dict/sitemap`, { signal: AbortSignal.timeout(5000) })
      const urls = ((await res.json()) as { loc: string }[]).map(u => u.loc.replace(/^https?:\/\/[^/]+/, ''))
      const dict = urls.filter(l => l.startsWith('/dict/') && !l.startsWith('/dict/podborki') && !l.startsWith('/dict/a/') && l !== TRAP_PATH)
      const ru = urls.filter(l => l.startsWith('/ru/'))
      words = { at: Date.now(), dict, ru }
    } catch {
      /* карты нет: подмена невозможна, остаётся отказ */
    } finally {
      loading = null
    }
  })()
  await loading
}

const safe = (p: string) => { try { return decodeURIComponent(p) } catch { return p } }

const refusal = (event: H3Event) => {
  setResponseStatus(event, 429)
  setResponseHeader(event, 'Retry-After', 60)
  setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  return '<!doctype html><meta charset="utf-8"><title>우리말</title><p>Извините, что-то пошло не так. Попробуйте позже.</p>'
}

export default defineEventHandler(async (event: H3Event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return
  const { pathname } = getRequestURL(event)
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
  // весь словарь одним файлом: открыт по решению владельца (сверка слов приложением Claude), но повторные выгрузки с одного адреса ограничены
  if (pathname === '/words.json') {
    if (isOwnMark(parseCookies(event).own) || bulk.check(ip)) return
    report(event, 'bulk', ip, pathname)
    return refusal(event)
  }
  if (!inScope(pathname) || skip(pathname)) return

  const ua = getRequestHeader(event, 'user-agent')
  const cookies = parseCookies(event)
  // владелец (метка own после входа по токену, подписанная при заданном `OWN_MARK_SECRET`) и подлинные поисковые роботы не ограничиваются
  let human = isOwnMark(cookies.own)
  if (!human && ua && CLAIMED_BOT.test(ua)) human = await isRealBot(ip)

  if (pathname === TRAP_PATH && !human) guard.trap(ip)
  const verdict = pathname === TRAP_PATH && !human ? 'decoy' : guard.check(ip, ua, { human, marked: cookies.kv === '1' })
  if (verdict === 'ok') return

  // отказ и подмена выглядят как обычные ответы, без пояснений, чем именно выдал себя посетитель
  setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  const trapped = pathname === TRAP_PATH && !human
  report(event, trapped ? 'trap' : verdict === 'block' ? 'block' : 'decoy', ip, pathname)
  const refuse = () => refusal(event)
  if (verdict === 'block') return refuse()

  await loadWords(event)
  const section = pathname.startsWith('/ru') ? 'ru' : 'dict'
  const list = words?.[section] ?? []
  // подмена только слов (/dict/<слово>, /ru/<слово>); указатели и подборки отдаются как есть
  const path = safe(pathname)
  if (path.split('/').length < 3 || pathname.startsWith('/dict/podborki') || pathname === '/dict/a' || pathname.startsWith('/dict/a/')) return
  const fake = decoyPath(path, ip, list.map(safe))
  if (!fake) return refuse()
  const url = encodeURI(fake)
  event.context.scrapeDecoy = true
  event.node.req.url = url
  ;(event as unknown as { _path: string })._path = url
})
