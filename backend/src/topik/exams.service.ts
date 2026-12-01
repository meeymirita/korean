/**
 * Настоящие варианты TOPIK I: файлы лежат в `DATA_DIR/topik-exams/<номер>/` (`meta.json`, страницы webp, `audio.mp3`), попытки в `meta.topik_attempts_v1`.
 * Ключ (верные ответы) наружу отдаётся только владельцу и только когда попытка закончена: `GET .../key` и ответ на `POST /api/topik/attempts`.
 */
import { Injectable, NotFoundException } from '@nestjs/common'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { TOKEN, TOPIK_EXAMS_DIR } from '../config.js'
import { Db } from '../db/db.service.js'
import { signPath } from '../music/music.util.js'
import { ATTEMPTS_KEEP, EXAM_FILE, EXAM_ID, buildAttempt, cleanAttempts, type Attempt, type ExamMeta } from './exams.js'

const KEY = 'topik_attempts_v1'

@Injectable()
export class TopikExamsService {
  constructor(private readonly db: Db) {}

  private meta(id: string): ExamMeta {
    if (!EXAM_ID.test(id)) throw new NotFoundException({ error: 'not found' })
    const f = path.join(TOPIK_EXAMS_DIR, id, 'meta.json')
    if (!existsSync(f)) throw new NotFoundException({ error: 'not found' })
    return JSON.parse(readFileSync(f, 'utf8')) as ExamMeta
  }

  /** Список вариантов без ключа; если папки нет (боевой сервер без файлов), список пуст. */
  list() {
    if (!existsSync(TOPIK_EXAMS_DIR)) return { exams: [] }
    const exams = readdirSync(TOPIK_EXAMS_DIR)
      .filter(d => EXAM_ID.test(d) && existsSync(path.join(TOPIK_EXAMS_DIR, d, 'meta.json')))
      .map(d => this.meta(d))
      .sort((a, b) => a.n - b.n)
      .map(({ key: _key, pages, ...m }) => ({ ...m, counts: { listen: pages.listen.length, text: pages.text.length, read: pages.read.length } }))
    return { exams }
  }

  /** Всё для экрана попытки: подписанные ссылки на страницы и звук, без ключа. */
  open(id: string) {
    const m = this.meta(id)
    const url = (name: string) => signPath(`/api/topik/exams/${id}/f/${name}`, TOKEN, Date.now(), 12 * 3600_000)
    const { key: _key, ...rest } = m
    return { ...rest, audio: url(m.audio), pages: { listen: m.pages.listen.map(url), text: m.pages.text.map(url), read: m.pages.read.map(url) } }
  }

  key(id: string) {
    return { key: this.meta(id).key }
  }

  /** Путь к файлу варианта; имя проверено по шаблону. */
  file(id: string, name: string): string | null {
    if (!EXAM_ID.test(id) || !EXAM_FILE.test(name)) return null
    const f = path.join(TOPIK_EXAMS_DIR, id, name)
    return existsSync(f) ? f : null
  }

  async attempts(): Promise<Attempt[]> {
    const raw = await this.db.getMeta(KEY)
    if (!raw) return []
    try {
      return cleanAttempts(JSON.parse(raw))
    } catch {
      return []
    }
  }

  async submit(body: unknown) {
    const exam = String((body as { exam?: unknown } | null)?.exam ?? '')
    const m = this.meta(exam)
    const attempt = buildAttempt(m, body)
    const all = [...(await this.attempts()), attempt].slice(-ATTEMPTS_KEEP)
    await this.db.setMeta(KEY, JSON.stringify(all))
    return { attempt, key: m.key }
  }

  async remove(id: string) {
    const all = await this.attempts()
    const next = all.filter(a => a.id !== id)
    await this.db.setMeta(KEY, JSON.stringify(next))
    return { ok: true, removed: all.length - next.length }
  }
}
