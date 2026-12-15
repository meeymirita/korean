/**
 * Заметки владельца под графиком уроков (`/korean/book-plan`): по одному текстовому полю на книгу (1A–4B): отмены, болезни, что и как прошло.
 * Лежат на сервере (`meta.book_notes_v1`), чтобы были на всех устройствах. Сервер хранит текст как есть, без разметки (сайт выводит его как текст).
 */
import { BadRequestException, Injectable } from '@nestjs/common'
import { Db } from '../db/db.service.js'

export const BOOK_IDS = ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B'] as const
export type BookId = (typeof BOOK_IDS)[number]
/** Самый длинный текст заметки: хватает на полгода записей, не раздувает базу. */
export const NOTE_MAX = 8000

export interface BookNote {
  text: string
  /** когда сохранено, мс */
  at: number
}
export type BookNotes = Partial<Record<BookId, BookNote>>

const KEY = 'book_notes_v1'
const bad = (error: string) => new BadRequestException({ error })

export const isBook = (v: unknown): v is BookId => typeof v === 'string' && (BOOK_IDS as readonly string[]).includes(v)

/** Проверяет текст заметки: строка, не длиннее `NOTE_MAX`, без нулевых символов. */
export function cleanText(v: unknown): string {
  if (typeof v !== 'string') throw bad('text must be a string')
  if (v.length > NOTE_MAX) throw bad('text too long')
  return v.replace(/\u0000/g, '')
}

/** Читает сохранённое: мусор и чужие ключи отбрасываются. */
export function parseNotes(raw: string | null | undefined): BookNotes {
  if (!raw) return {}
  try {
    const o = JSON.parse(raw) as Record<string, unknown>
    const out: BookNotes = {}
    for (const id of BOOK_IDS) {
      const n = o[id] as { text?: unknown; at?: unknown } | undefined
      if (n && typeof n.text === 'string' && typeof n.at === 'number') out[id] = { text: n.text.slice(0, NOTE_MAX), at: n.at }
    }
    return out
  } catch {
    return {}
  }
}

@Injectable()
export class BookNotesService {
  constructor(private readonly db: Db) {}

  async get(): Promise<BookNotes> {
    return parseNotes(await this.db.getMeta(KEY))
  }

  /** Сохраняет заметку книги; пустой текст убирает её. Возвращает все заметки. */
  async set(book: string, body: unknown): Promise<BookNotes> {
    if (!isBook(book)) throw bad('unknown book')
    const text = cleanText((body as { text?: unknown } | null)?.text)
    const notes = await this.get()
    if (text.trim()) notes[book] = { text, at: Date.now() }
    else delete notes[book]
    await this.db.setMeta(KEY, JSON.stringify(notes))
    return notes
  }
}
