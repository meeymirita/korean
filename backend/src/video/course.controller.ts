import { BadGatewayException, Controller, ForbiddenException, Get, Header, NotFoundException, Param, Query, Res } from '@nestjs/common'
import type { Response } from 'express'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { Owner, Public } from '../auth/auth.js'
import { DATA_DIR, TOKEN } from '../config.js'
import { signPath, verifySigned } from '../music/music.util.js'
import { DISK_DIRS, YaDiskService } from '../yadisk/yadisk.service.js'

const local = path.join(DATA_DIR, 'course')
const parts = ['194967_1', '194967_2']
const order = new Intl.Collator('ru', { numeric: true })
const safe = (name: string) => !!name && !name.startsWith('.') && !/[/\\\0]/.test(name)
const code = (name: string) => Buffer.from(name).toString('base64url')
const label = (name: string) => name.normalize().replace(/_+$/u, '').replace(/_+| {2,}/g, ' · ').trim()
const number = (name: string) => name.match(/^\d+\.\d+/)?.[0]
const filePath = (id: string) => '/api/course/file/' + id

function material(dir: string, name: string) {
  const ext = path.extname(name)
  const id = code(dir + '/' + name)
  return { name: label(name.slice(0, -ext.length)), type: ext.slice(1).toLowerCase(), url: signPath(filePath(id), TOKEN) }
}

@Controller('course')
export class CourseController {
  constructor(private readonly disk: YaDiskService) {}

  private async list(dir: string) {
    if (this.disk.configured()) return this.disk.list(DISK_DIRS.course + '/' + dir)
    const folder = path.join(local, dir)
    if (!existsSync(folder)) return []
    return (await readdir(folder, { withFileTypes: true })).filter(d => d.isFile() || d.isDirectory()).map(d => ({ name: d.name, type: d.isDirectory() ? 'dir' : 'file' }))
  }

  @Owner()
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async index() {
    if (this.disk.configured() && !(await this.disk.exists(DISK_DIRS.course))) await this.disk.mkdir(DISK_DIRS.course)
    return Promise.all(parts.map(async (part, i) => {
      const entries = await this.list(part)
      const lessons = entries.filter(d => d.type === 'dir' && safe(d.name) && number(d.name))
        .sort((a, b) => order.compare(a.name, b.name))
        .map(({ name }) => ({ id: code(part + '/' + name), num: number(name), title: label(name.replace(/^\d+\.\d+\.?\s*/, '')) }))
      const docs = entries.filter(d => d.type === 'file' && safe(d.name) && /\.docx$/i.test(d.name)).map(d => material(part, d.name))
      return { part: i + 1, lessons, docs }
    }))
  }

  @Owner()
  @Get('lesson/:id')
  @Header('Cache-Control', 'private, no-store')
  async lesson(@Param('id') id: string) {
    const dir = Buffer.from(id, 'base64url').toString()
    const [part, name, ...rest] = dir.split('/')
    if (!part || !parts.includes(part) || !name || !safe(name) || !number(name) || rest.length) throw new NotFoundException()
    const entries = await this.list(dir)
    const rank = (s: string) => /ответ/i.test(s) ? 2 : /^\d/.test(s) ? 0 : 1
    return entries.filter(d => d.type === 'file' && safe(d.name) && /\.(mp4|mp3|wma|pdf|docx)$/i.test(d.name))
      .sort((a, b) => rank(a.name) - rank(b.name) || order.compare(a.name, b.name))
      .map(d => material(dir, d.name))
  }

  @Public()
  @Get('file/:id')
  async file(@Param('id') id: string, @Query('e') e: string, @Query('s') s: string, @Res() res: Response) {
    if (!verifySigned(filePath(id), e, s, TOKEN)) throw new ForbiddenException()
    const key = Buffer.from(id, 'base64url').toString()
    const remote = this.disk.configured()
    const source = remote ? await this.disk.cachedLink(DISK_DIRS.course + '/' + key) : path.join(local, key)
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (/\.wma$/i.test(key)) {
      // Браузеры не читают WMA. Передаём MP3 потоком без сохранения копии.
      const proc = spawn('ffmpeg', ['-nostdin', '-loglevel', 'error', '-i', source, '-vn', '-f', 'mp3', 'pipe:1'], { stdio: ['ignore', 'pipe', 'ignore'] })
      res.type('audio/mpeg')
      res.once('close', () => proc.kill())
      proc.on('error', () => res.destroy())
      proc.stdout.pipe(res)
      return
    }
    if (!remote) return void res.sendFile(source, { acceptRanges: true })
    if (!/\.pdf$/i.test(key)) return void res.redirect(302, source)
    const pdf = await fetch(source, { signal: AbortSignal.timeout(60000) })
    if (!pdf.ok) throw new BadGatewayException()
    res.type('application/pdf').send(Buffer.from(await pdf.arrayBuffer()))
  }
}
