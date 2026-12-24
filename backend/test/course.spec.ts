import { describe, expect, it, vi } from 'vitest'

process.env.PROGRESS_TOKEN = 'test-token'
const { CourseController } = await import('../src/video/course.controller.js')

describe('Видеокурс', () => {
  it('сохраняет порядок частей и уроков, выдаёт подписанные ссылки только на материалы курса', async () => {
    const disk = {
      configured: () => true,
      exists: async () => false,
      mkdir: vi.fn(),
      list: async (path: string) => {
        if (path.endsWith('_1')) return []
        if (path.endsWith('_2')) return ['10.1. Тест_', '3.2. Даты_', 'Постороннее'].map(name => ({ name, type: 'dir' }))
        return ['Ответы.pdf', '3.2.2 Диалоги.wma', '3.2.1 Числа.mp4', 'Задание.pdf', '../x.pdf', '.DS_Store'].map(name => ({ name, type: 'file' }))
      },
      cachedLink: vi.fn().mockResolvedValue('https://example.org/course'),
    }
    const controller = new CourseController(disk as never)
    const parts = await controller.index()
    expect(disk.mkdir).toHaveBeenCalledWith('korean_course')
    expect(parts.map(p => p.lessons.map(l => l.num))).toEqual([[], ['3.2', '10.1']])
    const files = await controller.lesson(parts[1]!.lessons[0]!.id)
    expect(files.map(f => f.name)).toEqual(['3.2.1 Числа', '3.2.2 Диалоги', 'Задание', 'Ответы'])
    const url = new URL(files[0]!.url, 'https://example.org')
    const id = url.pathname.split('/').pop()!
    const res = { setHeader: vi.fn(), redirect: vi.fn() }
    await expect(controller.file(id, '', '', res as never)).rejects.toThrow()
    await controller.file(id, url.searchParams.get('e')!, url.searchParams.get('s')!, res as never)
    expect(disk.cachedLink).toHaveBeenCalledWith('korean_course/194967_2/3.2. Даты_/3.2.1 Числа.mp4')
    expect(res.redirect).toHaveBeenCalledWith(302, 'https://example.org/course')
    for (const bad of ['194967_1/../file', 'other/1.1', '194967_2/1.1/..']) {
      await expect(controller.lesson(Buffer.from(bad).toString('base64url'))).rejects.toThrow()
    }
  })
})
