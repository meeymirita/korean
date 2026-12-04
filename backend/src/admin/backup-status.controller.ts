import { Controller, Get, HttpCode, Post } from '@nestjs/common'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Owner } from '../auth/auth.js'
import { DATA_DIR } from '../config.js'
import { YaDiskService } from '../yadisk/yadisk.service.js'
import { BackupArchiveService, STEPS } from './backup-archive.service.js'
import { ApiOperation } from '@nestjs/swagger'

/** GET /api/backup/status: итог последнего запуска scripts/backup.sh (он пишет DATA/backup-status.json). Только владельцу: кабинет показывает, свежая ли копия. */
@Owner()
@Controller('backup')
export class BackupStatusController {
  constructor(
    private readonly archive: BackupArchiveService,
    private readonly disk: YaDiskService,
  ) {}

  /** POST /api/backup/run: собрать полный архив, зашифровать и отправить на почту; идёт в фоне, ход виден в status. */
  @ApiOperation({ summary: 'Собрать архив и отправить на почту (в фоне)' })
  @Post('run')
  @HttpCode(202)
  async run() {
    const problems = await this.archive.problems()
    if (problems.length) return { started: false, message: problems[0] }
    return { started: this.archive.start(), message: '' }
  }

  /** POST /api/backup/test: короткая проверка почты (письмо), без архива. */
  @ApiOperation({ summary: 'Проверка почты для копий' })
  @Post('test')
  @HttpCode(200)
  test() {
    return this.archive.test()
  }

  /** POST /api/backup/media-sync: залить на Диск все картинки и файлы, которых там ещё нет (первый перенос). */
  @ApiOperation({ summary: 'Залить на Диск недостающие картинки и файлы' })
  @Post('media-sync')
  @HttpCode(200)
  async mediaSync() {
    if (!this.disk.configured()) return { ok: false, message: 'Диск не подключён (YADISK_TOKEN)' }
    return { ok: true, ...(await this.disk.syncMedia()) }
  }

  @ApiOperation({ summary: 'Состояние копий' })
  @Get('status')
  async status() {
    return { ...this.script(), archive: { steps: STEPS, job: this.archive.job, last: this.archive.last(), targets: await this.archive.targets(), problems: await this.archive.problems() } }
  }

  /** Итог ночного скрипта scripts/backup.sh (если он когда-либо запускался). */
  private script() {
    try {
      const s = JSON.parse(readFileSync(path.join(DATA_DIR, 'backup-status.json'), 'utf8')) as { ok?: unknown; time?: unknown; sizeKb?: unknown; offsite?: unknown; message?: unknown }
      return {
        configured: true,
        ok: s.ok === true,
        time: Number(s.time) || 0,
        sizeKb: Number(s.sizeKb) || 0,
        offsite: s.offsite === true,
        message: typeof s.message === 'string' ? s.message.slice(0, 300) : '',
      }
    } catch {
      return { configured: false }
    }
  }
}
