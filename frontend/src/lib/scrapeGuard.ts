// Защита страниц большого словаря (/dict, /ru) от массового сбора (парсинга). Чистая логика без h3 и Nitro, чтобы её можно было проверить тестом:
// серверная часть сайта (nitro/middleware/scrape-guard.ts) вызывает `check` на каждый запрос такой страницы и делает то, что вернулось.
// Решения: пустить (`ok`), подсунуть чужое слово (`decoy`: страница отвечает 200, но это другое слово, как «случайные страницы» у защищённых сайтов),
// отказать без подробностей (`block`: 429). Поисковые роботы (проверенные по обратному DNS) и сам владелец (cookie `own=1`) не ограничиваются.
// Подробности и пороги: docs/hosting.md, «Защита от парсинга».

export type Verdict = 'ok' | 'decoy' | 'block'

export interface GuardOptions {
  /** Страниц в минуту с одного адреса, после которых отвечаем подменой (человек за минуту открывает от силы 20–30, а переходы внутри сайта сервера не касаются). */
  decoyPerMin: number
  /** Страниц в минуту, после которых отказываем совсем. */
  blockPerMin: number
  /** Страниц без метки браузера (cookie `kv`, её ставит скрипт сайта) за окно, после которых считаем адрес роботом без JavaScript. */
  noMarkPages: number
  /** Сколько миллисекунд держится подмена после срабатывания. */
  decoyMs: number
  /** Подмена после захода в ловушку: дольше. */
  trapMs: number
  /** Сколько адресов помнить (защита самой памяти). */
  maxTracked: number
}

export const DEFAULTS: GuardOptions = {
  decoyPerMin: 45,
  blockPerMin: 120,
  noMarkPages: 12,
  decoyMs: 30 * 60_000,
  trapMs: 24 * 60 * 60_000,
  maxTracked: 20_000,
}

/** Адрес-ловушка: ссылка на него скрыта от людей (DictShell.vue) и запрещена в robots.txt, поэтому его открывает только сборщик, идущий по всем ссылкам. */
export const TRAP_PATH = '/dict/full-list'

/** User-Agent программ для скачивания и сбора, а также пустой: настоящий браузер и поисковик представляются иначе. */
const TOOL_UA = /(?:^|[\s/;(])(?:curl|wget|libcurl|python-requests|python-urllib|aiohttp|httpx|httpclient|go-http-client|okhttp|java|jakarta|apache-httpclient|scrapy|node-fetch|axios|got|undici|php|perl|ruby|libwww|mechanize|colly|headlesschrome|phantomjs|selenium|puppeteer|playwright|postmanruntime|insomnia|httrack|webcopier|offline explorer|bot-?scraper|crawler4j|spider)(?:[\s/;)]|$)/i

export const isToolUa = (ua: string | undefined | null) => {
  const s = (ua ?? '').trim()
  return s.length < 12 || TOOL_UA.test(s)
}

/** Роботы, которые называют себя поисковыми: подлинность проверяется обратным DNS (`botHost`). */
export const CLAIMED_BOT = /\b(?:googlebot|google-inspectiontool|yandex(?:bot|images|metrika|direct|mobilebot|accessibilitybot)|bingbot|msnbot|mail\.ru_bot|duckduckbot|applebot)\b/i

/** Домены, на которые обязан указывать адрес настоящего поискового робота. */
const BOT_HOSTS = /\.(?:googlebot\.com|google\.com|yandex\.(?:ru|net|com)|search\.msn\.com|mail\.ru|duckduckgo\.com|applebot\.apple\.com)\.?$/i
export const botHost = (host: string) => BOT_HOSTS.test(host)

interface State {
  start: number
  n: number
  /** Страниц за окно без метки браузера. */
  noMark: number
  noMarkStart: number
  decoyUntil: number
  last: number
}

export class ScrapeGuard {
  private readonly state = new Map<string, State>()
  constructor(private readonly opt: GuardOptions = DEFAULTS, private readonly now: () => number = Date.now) {}

  private get(ip: string, t: number): State {
    let s = this.state.get(ip)
    if (!s) {
      if (this.state.size >= this.opt.maxTracked) this.sweep(t, true)
      s = { start: t, n: 0, noMark: 0, noMarkStart: t, decoyUntil: 0, last: t }
      this.state.set(ip, s)
    }
    return s
  }

  /** Убирает давно молчавшие адреса; `force` при переполнении оставляет только те, что сейчас на подмене. */
  sweep(t = this.now(), force = false) {
    for (const [k, s] of this.state) {
      if (s.decoyUntil > t) continue
      if (force || t - s.last > 10 * 60_000) this.state.delete(k)
    }
    if (this.state.size >= this.opt.maxTracked) this.state.clear()
  }

  /** Заход в ловушку: адрес на сутки получает подмену. */
  trap(ip: string) {
    const t = this.now()
    const s = this.get(ip, t)
    s.decoyUntil = t + this.opt.trapMs
    s.last = t
  }

  /**
   * Решение по запросу страницы.
   * @param human метка владельца или проверенного поискового робота: пускаем без счёта
   * @param marked в запросе есть cookie `kv` (её ставит JavaScript сайта после загрузки страницы)
   */
  check(ip: string, ua: string | undefined, opts: { human?: boolean; marked?: boolean } = {}): Verdict {
    if (opts.human) return 'ok'
    const t = this.now()
    const s = this.get(ip, t)
    s.last = t
    if (t - s.start >= 60_000) {
      s.start = t
      s.n = 0
    }
    s.n++
    if (s.n > this.opt.blockPerMin) return 'block'
    if (isToolUa(ua)) this.mark(s, t, this.opt.decoyMs)
    if (s.n > this.opt.decoyPerMin) this.mark(s, t, this.opt.decoyMs)
    if (!opts.marked) {
      if (t - s.noMarkStart > 10 * 60_000) {
        s.noMarkStart = t
        s.noMark = 0
      }
      if (++s.noMark >= this.opt.noMarkPages) this.mark(s, t, this.opt.decoyMs)
    } else {
      s.noMark = 0
    }
    return s.decoyUntil > t ? 'decoy' : 'ok'
  }

  private mark(s: State, t: number, ms: number) {
    s.decoyUntil = Math.max(s.decoyUntil, t + ms)
  }
}

/** Счётчик выгрузок за окно с одного адреса (для больших открытых файлов вроде /words.json): `check` возвращает false, когда выгрузок стало больше лимита. */
export class BulkLimit {
  private readonly hits = new Map<string, { start: number; n: number }>()
  constructor(private readonly limit: number, private readonly windowMs: number, private readonly now: () => number = Date.now) {}
  check(ip: string): boolean {
    const t = this.now()
    let h = this.hits.get(ip)
    if (!h || t - h.start >= this.windowMs) {
      if (this.hits.size > 5000) this.hits.clear()
      h = { start: t, n: 0 }
      this.hits.set(ip, h)
    }
    return ++h.n <= this.limit
  }
}

/** Простой хеш строки (FNV-1a): из него выбирается слово для подмены, одно и то же для одного адреса и страницы, чтобы повторный запрос не выдавал подмену разными ответами. */
export const hash = (s: string) => {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/** Какое слово подсунуть вместо `path` (`/dict/<слово>`) из списка адресов слов `locs`. Свою же страницу не возвращает. */
export const decoyPath = (path: string, ip: string, locs: readonly string[]): string | null => {
  if (!locs.length) return null
  let i = hash(ip + '|' + path) % locs.length
  if (locs[i] === path) i = (i + 1) % locs.length
  return locs[i] === path ? null : locs[i]!
}
