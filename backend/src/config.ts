/** Настройки сервера: файл backend/.env, переменные окружения и константы. */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Читает backend/.env: строки вида КЛЮЧ=значение, # — комментарий. Уже заданные переменные не трогает. */
function loadEnv(file: string) {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 1) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1)
    if (!(key in process.env)) process.env[key] = value
  }
}

/** backend/dist/config.js → backend/ */
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
loadEnv(path.join(ROOT, '.env'))

export const PORT = Number(process.env.PORT || 3001)
/** Токен владельца: полный доступ. Гостевые токены создаются из кабинета и лежат в базе (хэшами). */
export const TOKEN = process.env.PROGRESS_TOKEN || ''
export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data')

export const BACKUPS = path.join(DATA_DIR, 'backups')
export const UPLOADS = path.join(DATA_DIR, 'uploads')
export const THUMBS = path.join(DATA_DIR, 'thumbs')
export const DOCS = path.join(DATA_DIR, 'docs')
export const PUBLIC_DIR = path.join(DATA_DIR, 'public')
/** Подменённые картинки сайта (режим редактирования) */
export const SITE_DIR = path.join(DATA_DIR, 'site')
export const MAX_SITE_IMAGE = 12 * 1024 * 1024
export const MAX_SITE_IMAGES = 300

export const KEEP_BACKUPS = 30
/** Тела запросов (JSON): заметки до 200 × 5000 символов на кириллице занимают около 2 МБ. */
export const MAX_JSON = '4mb'

export const MAX_GUESTS = 30
export const MAX_GUEST_HOURS = 720
/** Просроченную запись гостя держим сутки: чтобы показать «срок вышел», а не «неверный токен». */
export const EXPIRED_KEEP = 24 * 3600 * 1000

export const MAX_NOTES = 200
export const MAX_NOTE_TITLE = 100
export const MAX_NOTE_TEXT = 5000

/** Картинки: до 50 МБ каждая, всего до 1 ГБ. */
export const MAX_IMAGE = 50 * 1024 * 1024
/** IMAGES_QUOTA_MB нужна только тестам, чтобы не заливать полгигабайта. */
export const MAX_IMAGES_TOTAL = Number(process.env.IMAGES_QUOTA_MB || 1024) * 1024 * 1024
/** Файлы кабинета (Word, Excel, PDF): каждая версия лежит в `FILES_DIR/<id>/<номер>.<ext>`, на Диске ещё и в `korean_files` (старые версии там не стираются). */
export const FILES_DIR = path.join(DATA_DIR, 'files')
/** Один файл до 20 МБ, всего (со всеми версиями) до 1 ГБ; FILES_QUOTA_MB нужна тестам. */
export const MAX_OWN_FILE = 20 * 1024 * 1024
export const MAX_FILES_TOTAL = Number(process.env.FILES_QUOTA_MB || 1024) * 1024 * 1024
/** Версий на файл на сервере: первая (исходная) и последние; лишние старые стираются только с сервера, копии на Диске остаются. */
export const MAX_FILE_VERSIONS = 50
/** Музыка: без Яндекс.Диска песни лежат здесь; временные файлы загрузки и скачивания по ссылке во второй папке. */
export const MUSIC_DIR = path.join(DATA_DIR, 'music')
export const MUSIC_TMP = path.join(DATA_DIR, 'music-tmp')
/** Видео влогов, если Яндекс.Диск не настроен (локально): `<имя>.mp4`. На Диске они лежат в korean_video как `vlog-<имя>.mp4`. */
export const VLOG_DIR = path.join(DATA_DIR, 'vlog')
/** Страницы купленного учебника Korean Grammar in Use для страницы `/korean/kgu`: `<номер страницы книги>.webp`, только владельцу, в git их нет. */
export const KGU_DIR = path.join(DATA_DIR, 'kgu')
/** Одна песня: до 350 МБ (решение владельца 2026-11-14: сборники весят до 330 МБ; то же число в Caddy и на сайте). */
export const MAX_TRACK_MB = 350
export const MAX_TRACK = MAX_TRACK_MB * 1024 * 1024
export const MAX_CAPTION = 200
export const MAX_DESCRIPTION = 1000
/** Картинок в одной заметке. */
export const MAX_NOTE_IMAGES = 10

export const MAX_EVENTS = 2000

/** Записи календаря: до 2000, в каждой до 20 файлов (PDF, Word, картинки) по 25 МБ, всего до 1 ГБ. */
export const MAX_PLANS = 2000
export const MAX_PLAN_TITLE = 100
export const MAX_PLAN_TEXT = 5000
export const MAX_PLAN_FILES = 20
export const MAX_DOC = 25 * 1024 * 1024
export const MAX_DOCS_TOTAL = Number(process.env.DOCS_QUOTA_MB || 1024) * 1024 * 1024

/** Сохранённые наборы «Сегодня»: до 500, снимок не больше 200 тысяч знаков. */
export const MAX_SETS = 500
export const MAX_SET_DATA = 200_000

/** Публичная визитка: картинка для превью ссылки (1200×630) не тяжелее 1 МБ. */
export const MAX_OG = 1024 * 1024

/** Помощник-чат (OpenRouter): ключ только в backend/.env, на сайт он не попадает. Без ключа чат отвечает «не настроен». */
export const CHAT_KEY = process.env.OPENROUTER_API_KEY || ''
/** Модель: бесплатные у OpenRouter оканчиваются на «:free» (список на openrouter.ai/models). */
export const CHAT_MODEL = process.env.CHAT_MODEL || 'openrouter/free'
export const CHAT_BASE = (process.env.CHAT_BASE || 'https://openrouter.ai/api/v1').replace(/\/+$/, '')
/** Сколько вопросов в сутки (по UTC) пускать наружу: у бесплатного тарифа 50 запросов в день и 20 в минуту, лишнее не тратим. */
export const CHAT_DAILY_LIMIT = Number(process.env.CHAT_DAILY_LIMIT || 40)
export const CHAT_MAX_TEXT = 2000
/** Вопросы «Спросить ИИ» из окон разбора считаются отдельно от чата, чтобы не съедать его лимит. */
export const CHAT_EXPLAIN_LIMIT = Number(process.env.CHAT_EXPLAIN_LIMIT || 40)
/** Сколько знаков разбора с экрана можно приложить к вопросу. */
export const CHAT_MAX_CONTEXT = 1500
export const CHAT_MAX_HISTORY = 12
/** Сколько сообщений хранится в одном чате (дальше предлагается начать новый). */
export const CHAT_MAX_SAVED = 300

/** Голосовой собеседник (OpenAI Realtime): ключ только в .env сервера, в браузер уходит временный ключ. Без ключа окно пишет «не подключён». */
export const VOICE_KEY = process.env.OPENAI_API_KEY || ''
/** Модель: модель gpt-realtime-2.1-mini (выбор владельца, 2026-11-16); цену проверять на странице OpenAI (docs/voice.md). */
export const VOICE_MODEL = process.env.VOICE_MODEL || 'gpt-realtime-2.1-mini'
export const VOICE_VOICE = process.env.VOICE_VOICE || 'marin'
export const VOICE_BASE = (process.env.VOICE_BASE || 'https://api.openai.com/v1').replace(/\/+$/, '')
/** Минут разговора в сутки (решение владельца 2026-11-16: 10) и предел одного разговора. */
export const VOICE_DAILY_MINUTES = Number(process.env.VOICE_DAILY_MINUTES || 20)
export const VOICE_MAX_SESSION_MIN = Number(process.env.VOICE_MAX_SESSION_MIN || 10)
/** Примерная цена минуты, $: только для подсказки на экране, настоящий расход смотреть в кабинете OpenAI. */
export const VOICE_COST_PER_MIN = Number(process.env.VOICE_COST_PER_MIN || 0.05)
/** Часовой пояс, по которому считается «сутки» лимита. */
export const VOICE_TZ = process.env.VOICE_TZ || 'Asia/Novosibirsk'
export const VOICE_MAX_TEXT = 4000
export const VOICE_MAX_MESSAGES = 600
