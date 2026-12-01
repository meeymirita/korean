/**
 * Настоящие варианты TOPIK I (`/korean/exam?tab=topik`): чистые функции без сервера и файлов, чтобы их можно было проверять тестом.
 * Вариант: 30 вопросов аудирования + 40 вопросов чтения, у каждого верный ответ ①–④ и вес 2–4 балла (по 100 за блок).
 * Попытка: ответы за три прохода: аудирование на слух (`la`), то же по тексту диалогов (`lt`) и чтение (`r`); 0 = не отвечено.
 */
import { BadRequestException } from '@nestjs/common'

export const LISTEN_N = 30
export const READ_N = 40
/** Пара «верный ответ 1–4, вес вопроса». */
export type KeyItem = [number, number]
export interface ExamMeta {
  id: string
  n: number
  title: string
  /** баллы получены по типовой схеме, а не по таблице самого варианта */
  pointsEstimated: boolean
  audio: string
  audioSeconds: number
  pages: { listen: string[]; text: string[]; read: string[] }
  key: KeyItem[]
}
export interface Attempt {
  id: string
  at: number
  exam: string
  /** ответы по трём проходам: 0 не отвечено, 1–4 выбранный вариант */
  la: number[]
  lt: number[]
  r: number[]
  /** баллы: на слух, по тексту, чтение (0–100) */
  sla: number
  slt: number
  sr: number
  /** результат по вопросам: 1 верно, 0 неверно, «-» не отвечено */
  ma: string
  mt: string
  mr: string
  /** сколько секунд шла попытка */
  seconds: number
}

export const ATTEMPTS_KEEP = 200
const bad = () => new BadRequestException({ error: 'invalid topik attempt' })

/** Баллы и разбор по вопросам для одного прохода: `from` — номер первого вопроса в ключе (0 для аудирования, 30 для чтения). */
export function gradePass(key: KeyItem[], answers: number[], from: number): { score: number; mask: string } {
  let score = 0
  let mask = ''
  answers.forEach((a, i) => {
    const k = key[from + i]!
    if (a === 0) mask += '-'
    else if (a === k[0]) {
      score += k[1]
      mask += '1'
    } else mask += '0'
  })
  return { score, mask }
}

const pass = (v: unknown, n: number): number[] => {
  if (!Array.isArray(v) || v.length !== n || v.some(x => !Number.isInteger(x) || x < 0 || x > 4)) throw bad()
  return v as number[]
}

/** Проверяет присланные ответы и считает баллы по ключу. */
export function buildAttempt(meta: ExamMeta, body: unknown, now = Date.now(), id = `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`): Attempt {
  const b = (body ?? {}) as { la?: unknown; lt?: unknown; r?: unknown; seconds?: unknown }
  const la = pass(b.la, LISTEN_N)
  const lt = pass(b.lt, LISTEN_N)
  const r = pass(b.r, READ_N)
  const seconds = typeof b.seconds === 'number' && Number.isFinite(b.seconds) ? Math.min(86_400, Math.max(0, Math.round(b.seconds))) : 0
  const ga = gradePass(meta.key, la, 0)
  const gt = gradePass(meta.key, lt, 0)
  const gr = gradePass(meta.key, r, LISTEN_N)
  return { id, at: now, exam: meta.id, la, lt, r, sla: ga.score, slt: gt.score, sr: gr.score, ma: ga.mask, mt: gt.mask, mr: gr.mask, seconds }
}

/** Попытка из базы: подозрительное отбрасываем (запись могла испортиться). */
export function cleanAttempts(raw: unknown): Attempt[] {
  if (!Array.isArray(raw)) return []
  const out: Attempt[] = []
  for (const a of raw as Record<string, unknown>[]) {
    const ok = a && typeof a.id === 'string' && typeof a.exam === 'string' && typeof a.at === 'number' && typeof a.sla === 'number' && typeof a.slt === 'number' && typeof a.sr === 'number' && typeof a.ma === 'string' && typeof a.mt === 'string' && typeof a.mr === 'string'
    if (ok && Array.isArray(a.la) && Array.isArray(a.lt) && Array.isArray(a.r)) out.push(a as unknown as Attempt)
  }
  return out.slice(-ATTEMPTS_KEEP)
}

/** Файл из папки варианта: страницы и звук, другие имена не отдаём. */
export const EXAM_FILE = /^(?:audio\.mp3|[lrt]\d{2}\.webp)$/
export const EXAM_ID = /^\d{1,3}$/
