import { Body, Controller, Get, Param, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { memoryStorage } from 'multer'
import { InboxRead, InboxWrite, Owner } from '../auth/auth.js'
import { MAX_CAPTION, MAX_DESCRIPTION, MAX_IMAGE } from '../config.js'
import { STUDY_GRAMMAR_TAGS } from '../public/study.data.js'
import { MAX_TAGS, MAX_TAG_LEN } from '../tags.js'
import { ImagesService } from './images.service.js'
import { ApiOperation } from '@nestjs/swagger'

/** Теги из тела запроса: массив, JSON-строка массива или строка через запятую / точку с запятой / перевод строки (так удобно слать из multipart). */
export function tagList(v: unknown): unknown {
  if (v === undefined || Array.isArray(v)) return v
  if (typeof v !== 'string') return v
  const s = v.trim()
  if (s.startsWith('[')) {
    try {
      return JSON.parse(s)
    } catch {
      /* не JSON: разбираем как строку */
    }
  }
  return s ? s.split(/[,;\n]/).map(x => x.trim()).filter(Boolean) : []
}

/**
 * /api/library-pics: картинки библиотеки («Картинки» на страницах слов и грамматики, назначение `gallery`) по токену «Входящих» с записью:
 * список, теги, загрузка сразу целиком (файл, название, описание, теги) и правка подписей. Нужно, чтобы Claude из десктопного приложения заполнял
 * библиотеку сам и теги не расходились: перед загрузкой он читает `GET /tags` (теги грамматики сайта и уже стоящие у картинок).
 * Удаления и чужих файлов у этого токена нет; другие картинки сайта (заметки, обложки, «Грамматика») по этим адресам не видны.
 */
@Controller('library-pics')
export class LibraryPicsController {
  constructor(private readonly images: ImagesService) {}

  @ApiOperation({ summary: 'Картинки библиотеки: id, имя файла, название, описание, теги' })
  @Get()
  @Owner()
  @InboxRead()
  list() {
    return this.images.list('gallery')
  }

  /** Какие теги уже есть: теги пройденной грамматики (как кнопки на сайте) и теги, стоящие у картинок, с числом; правила записи тега. */
  @ApiOperation({ summary: 'Теги библиотеки: грамматика сайта и уже используемые' })
  @Get('tags')
  @Owner()
  @InboxRead()
  async tags() {
    const used = await this.usedTags()
    return {
      rules: [
        `Название до ${MAX_CAPTION} знаков, описание до ${MAX_DESCRIPTION}; длиннее сервер не принимает.`,
        `Тег: строчные буквы, цифры и дефис, без «#» и пробелов (слова через дефис), до ${MAX_TAG_LEN} знаков; не больше ${MAX_TAGS} тегов у картинки. Сервер приводит теги к этому виду сам.`,
        'Первым ставь тег грамматики из списка grammar (по нему картинка появляется на плашке «Фото» у карточки и в кнопках «Выбрать грамматику»), потом тип картинки из used (например конспект, таблица, ошибки, пример, схема, учебник, задание).',
        'Новый тег придумывай, только если подходящего нет ни в grammar, ни в used; не заводи вариант вроде «задание2» рядом с «задание». Ответ POST покажет такие теги в newTags.',
      ],
      grammar: STUDY_GRAMMAR_TAGS,
      used,
      example: { caption: 'Грамматика: 이에요 / 예요 — быть, являться', description: 'Конспект на одной странице: правило и формула, примеры, мини-диалог.', tags: ['이에요-예요', 'конспект'] },
    }
  }

  /**
   * Картинка целиком: multipart/form-data, поле file (jpeg, png, gif, webp до 50 МБ) и необязательные caption (название), description (описание),
   * tags (JSON-массив `["이에요-예요","конспект"]` или строка через запятую). Ответ: данные картинки и `newTags`: теги, которых раньше не было ни среди грамматики, ни у картинок.
   */
  @ApiOperation({ summary: 'Загрузить картинку в библиотеку сразу с названием, описанием и тегами (multipart)' })
  @Post()
  @Owner()
  @InboxWrite()
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_IMAGE, files: 1, fields: 6, fieldSize: 8192, parts: 8, headerPairs: 30 } }))
  async add(@UploadedFile() file: Express.Multer.File | undefined, @Body() body: { caption?: unknown; description?: unknown; tags?: unknown }) {
    const known = new Set([...STUDY_GRAMMAR_TAGS.map(t => t.tag), ...(await this.usedTags()).map(t => t.tag)])
    const asked = tagList(body?.tags)
    const item = await this.images.add(file, body?.caption, body?.description, 'gallery', JSON.stringify(Array.isArray(asked) ? asked : []))
    const tags = (item as { tags?: string[] }).tags ?? []
    return { ...item, newTags: tags.filter(t => !known.has(t)) }
  }

  /** Название, описание и теги: `{ caption?, description?, tags?: string[] }` (что не прислано, не меняется; теги заменяются целиком). */
  @ApiOperation({ summary: 'Название, описание и теги картинки библиотеки' })
  @Patch(':id')
  @Owner()
  @InboxWrite()
  async update(@Param('id') id: string, @Body() body: { caption?: unknown; description?: unknown; tags?: unknown }) {
    await this.images.ensureKind(id, 'gallery')
    return this.images.update(id, { caption: body?.caption, description: body?.description, tags: tagList(body?.tags) })
  }

  private async usedTags() {
    const { items } = (await this.images.list('gallery')) as { items: { tags?: string[] }[] }
    const count = new Map<string, number>()
    for (const it of items) for (const t of it.tags ?? []) count.set(t, (count.get(t) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru')).map(([tag, n]) => ({ tag, count: n }))
  }
}
