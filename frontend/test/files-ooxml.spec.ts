import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { allParagraphs, buildDocx, docxChanges, newParagraphAfter, openDocx, paragraphText, setParagraphText } from '@/lib/files/docx'
import { buildXlsx, colIndex, colName, openXlsx, serialToText, setCell, textToSerial, xlsxChanges } from '@/lib/files/xlsx'
import { makeDocx, makeXlsx } from './helpers/office-fixtures'

const reopenText = async (blob: Blob) => {
  const m = await openDocx(await blob.arrayBuffer())
  return allParagraphs(m.blocks).map(p => p.text)
}

describe('Word: правка текста на месте', () => {
  it('читает абзацы и таблицу по порядку, закрывает абзац с картинкой', async () => {
    const m = await openDocx(await makeDocx())
    const ps = allParagraphs(m.blocks)
    expect(ps.map(p => p.text)).toEqual(['Урок 12: 은/는', 'Жирное начало, курсив в конце.', '저는 학생이에요.', 'Строка с табом\tи после', 'Подпись под картинкой', 'Слово', 'Перевод', '사과', 'яблоко', 'Последний абзац.'])
    expect(ps[0]).toMatchObject({ heading: 1 })
    expect(ps[2]).toMatchObject({ list: true })
    expect(ps[4]!.locked).toBe(true)
    expect(m.blocks.filter(b => b.kind === 'tbl')).toHaveLength(1)
  })

  it('без правок файл собирается с тем же текстом', async () => {
    const m = await openDocx(await makeDocx())
    expect(docxChanges(m)).toMatchObject({ changed: 0, added: 0, removed: 0 })
    const again = await reopenText(await buildDocx(m))
    expect(again).toEqual(allParagraphs((await openDocx(await makeDocx())).blocks).map(p => p.text))
  })

  it('меняется только правленый кусок: оформление соседних прогонов и стиль заголовка остаются', async () => {
    const m = await openDocx(await makeDocx())
    const ps = allParagraphs(m.blocks)
    ps[1]!.text = 'Жирное начало, курсив изменён.'
    ps[0]!.text = 'Урок 13: 이/가'
    const xml = (await (await JSZip.loadAsync(await (await buildDocx(m)).arrayBuffer())).file('word/document.xml')!.async('string'))
    expect(xml).toContain('Урок 13: 이/가')
    expect(xml).toContain('Heading1')
    expect(xml).toMatch(/<w:b\/>[^]*?Жирное начало, [^]*?<w:i\/>[^]*?курсив изменён\./)
    expect(xml).not.toContain('курсив в конце')
    expect(docxChanges(m)).toMatchObject({ changed: 2 })
  })

  it('правка в середине абзаца с табом и сохранение таба', async () => {
    const m = await openDocx(await makeDocx())
    const p = allParagraphs(m.blocks)[3]!
    p.text = 'Строка с новым табом\tи после'
    const out = await reopenText(await buildDocx(m))
    expect(out[3]).toBe('Строка с новым табом\tи после')
  })

  it('абзац с картинкой не меняется, даже если текст подменить в модели', async () => {
    const m = await openDocx(await makeDocx())
    const p = allParagraphs(m.blocks)[4]!
    p.text = 'взлом'
    const out = await (await JSZip.loadAsync(await (await buildDocx(m)).arrayBuffer())).file('word/document.xml')!.async('string')
    expect(out).toContain('Подпись под картинкой')
    expect(out).toContain('<w:drawing>')
  })

  it('новый абзац и удаление абзаца; в ячейке последний абзац только очищается', async () => {
    const m = await openDocx(await makeDocx())
    const ps = allParagraphs(m.blocks)
    const added = newParagraphAfter(m, ps[2]!)
    added.text = 'Новый пример'
    ps[9]!.removed = true
    ps[7]!.removed = true // единственный абзац ячейки
    const ch = docxChanges(m)
    expect(ch).toMatchObject({ added: 1, removed: 2 })
    const out = await reopenText(await buildDocx(m))
    expect(out).toContain('Новый пример')
    expect(out).not.toContain('Последний абзац.')
    expect(out.indexOf('Новый пример')).toBe(3)
    expect(out).toContain('') // пустая ячейка осталась: таблица цела
    const check = await openDocx(await (await buildDocx(await openDocx(await makeDocx()))).arrayBuffer())
    expect(check.blocks.some(b => b.kind === 'tbl')).toBe(true)
  })

  it('setParagraphText на пустом абзаце создаёт прогон', async () => {
    const m = await openDocx(await makeDocx())
    const p = newParagraphAfter(m, allParagraphs(m.blocks)[0]!)
    setParagraphText(m.doc, p.xml, 'Привет')
    expect(paragraphText(p.xml)).toBe('Привет')
  })
})

describe('Excel: правка ячеек на месте', () => {
  it('читает листы, общие строки, число, дату по формату, булево и формулу', async () => {
    const m = await openXlsx(await makeXlsx())
    expect(m.sheets.map(s => s.name)).toEqual(['Слова', 'Заметки'])
    const s = m.sheets[0]!
    expect(s.cells.get('A2')).toMatchObject({ text: '사과', kind: 'text' })
    expect(s.cells.get('C2')).toMatchObject({ text: '3', kind: 'number' })
    expect(s.cells.get('D2')).toMatchObject({ text: '2026-12-13', kind: 'date' })
    expect(s.cells.get('E2')).toMatchObject({ text: 'TRUE', kind: 'bool' })
    expect(s.cells.get('C3')).toMatchObject({ text: '5', raw: '=C1+C2', formula: true })
    expect(s.rows).toBeGreaterThanOrEqual(25)
  })

  it('числа, текст, формула и очистка кладутся в свою ячейку; оформление ячейки не теряется', async () => {
    const m = await openXlsx(await makeXlsx())
    const s = m.sheets[0]!
    expect(setCell(m, s, 'C2', '10,5')).toBeNull()
    expect(setCell(m, s, 'B2', 'груша')).toBeNull()
    expect(setCell(m, s, 'D2', '2027-01-09')).toBeNull()
    expect(setCell(m, s, 'F5', '007')).toBeNull() // с нулём впереди это текст
    expect(setCell(m, s, 'A1', '')).toBeNull()
    expect(setCell(m, s, 'C3', '=C1+C2+1')).toBeNull()
    expect(setCell(m, s, 'D2', 'не дата')).toMatch(/нужна дата/)
    const blob = await buildXlsx(m)
    const zip = await JSZip.loadAsync(await blob.arrayBuffer())
    const xml = await zip.file('xl/worksheets/sheet1.xml')!.async('string')
    expect(xml).toMatch(/<c r="C2"[^>]*><v>10.5<\/v>/)
    expect(xml).toMatch(/<c r="B2" t="inlineStr"><is><t[^>]*>груша<\/t><\/is>/)
    expect(xml).toMatch(/<c r="D2" s="1"><v>(\d+)<\/v>/)
    expect(xml).toMatch(/<c r="F5" t="inlineStr">/)
    expect(xml).toMatch(/<c r="C3"[^>]*><f>C1\+C2\+1<\/f><\/c>/)
    expect(xml).not.toContain('spans="1:5"><c r="A1"><v>0')
    expect(xml).toContain('<dimension ref="A1:F5"/>')
    // цепочка расчёта убрана вместе со ссылками на неё, пересчёт при открытии включён
    expect(zip.file('xl/calcChain.xml')).toBeNull()
    expect(await zip.file('[Content_Types].xml')!.async('string')).not.toContain('calcChain')
    expect(await zip.file('xl/_rels/workbook.xml.rels')!.async('string')).not.toContain('calcChain')
    expect(await zip.file('xl/workbook.xml')!.async('string')).toContain('fullCalcOnLoad="1"')
    // заново открывается и значения на месте
    const back = await openXlsx(await blob.arrayBuffer())
    const b = back.sheets[0]!
    expect(b.cells.get('C2')!.text).toBe('10.5')
    expect(b.cells.get('B2')!.text).toBe('груша')
    expect(b.cells.get('D2')!.text).toBe('2027-01-09')
    expect(b.cells.get('F5')!.text).toBe('007')
    expect(b.cells.get('A1')).toBeUndefined()
    expect(b.cells.get('C3')!.raw).toBe('=C1+C2+1')
  })

  it('список изменений: «было → стало», возврат прежнего значения снимает правку', async () => {
    const m = await openXlsx(await makeXlsx())
    const s = m.sheets[0]!
    setCell(m, s, 'B2', 'груша')
    setCell(m, s, 'C2', '4')
    expect(xlsxChanges(m)).toMatchObject({ count: 2 })
    expect(xlsxChanges(m).lines[0]).toBe('Слова!B2: «яблоко» → «груша»')
    setCell(m, s, 'B2', 'яблоко')
    expect(xlsxChanges(m).count).toBe(1)
  })

  it('без правок книга собирается без изменения листов; лист без данных принимает ячейку', async () => {
    const m = await openXlsx(await makeXlsx())
    expect(setCell(m, m.sheets[1]!, 'B3', 'заметка')).toBeNull()
    const zip = await JSZip.loadAsync(await (await buildXlsx(m)).arrayBuffer())
    expect(await zip.file('xl/worksheets/sheet1.xml')!.async('string')).toContain('spans="1:5"') // первый лист не трогали
    expect(await zip.file('xl/worksheets/sheet2.xml')!.async('string')).toContain('заметка')
    expect(zip.file('xl/calcChain.xml')).not.toBeNull() // формул не касались
  })

  it('буквы столбцов и даты', () => {
    expect([colName(1), colName(26), colName(27), colName(52)]).toEqual(['A', 'Z', 'AA', 'AZ'])
    expect(colIndex('AZ')).toBe(52)
    expect(serialToText(46369)).toBe('2026-12-13')
    expect(textToSerial('2026-12-13')).toBe(46369)
    expect(textToSerial('2026-12-13 12:00')).toBe(46369.5)
    expect(textToSerial('abc')).toBeNull()
  })
})

describe('PDF: пометки поверх страницы', () => {
  it('выделение и текст попадают на нужную страницу, страниц столько же, файл открывается заново', async () => {
    const { PDFDocument } = await import('pdf-lib')
    const { buildPdf, pdfChanges } = await import('@/lib/files/pdf')
    const { makePdf } = await import('./helpers/office-fixtures')
    const src = await makePdf()
    const px = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), c => c.charCodeAt(0))
    const notes = [
      { id: 1, page: 0, kind: 'mark' as const, x: 60, y: 70, w: 200, h: 20, text: '', size: 14 },
      { id: 2, page: 1, kind: 'text' as const, x: 80, y: 120, w: 0, h: 0, text: 'Проверить 은/는', size: 14 },
    ]
    expect(pdfChanges(notes).lines).toEqual(['Выделение на стр. 1', 'Пометка на стр. 2: «Проверить 은/는»'])
    const blob = await buildPdf(src, notes, async () => ({ png: px, w: 80, h: 20 }))
    const out = await PDFDocument.load(await blob.arrayBuffer())
    expect(out.getPageCount()).toBe(2)
    expect(blob.size).toBeGreaterThan(src.byteLength)
    // без пометок страницы остаются теми же
    const same = await PDFDocument.load(await (await buildPdf(src, [], async () => ({ png: px, w: 1, h: 1 }))).arrayBuffer())
    expect(same.getPageCount()).toBe(2)
  })
})

describe('описание правки для окна подтверждения', () => {
  it('показывает именно изменённый кусок, а не начало абзаца', async () => {
    const { describeChange } = await import('@/lib/files/ooxml')
    expect(describeChange('Жирное начало, курсив в конце.', 'Жирное начало, курсив в конце. (правка)')).toContain('добавлено «(правка)»')
    expect(describeChange('Привет, мир', 'Привет')).toContain('удалено «, мир»')
    expect(describeChange('яблоко', 'груша')).toBe('«яблоко»: «яблоко» → «груша»')
  })
})
