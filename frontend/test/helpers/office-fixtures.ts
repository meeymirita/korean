/** Настоящие по строению docx, xlsx и pdf для проверок: те же файлы открываются в Word, Excel и просмотрщиках PDF. */
import JSZip from 'jszip'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const CT = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`

/** Документ: заголовок, абзац из двух прогонов с разным оформлением, список, ссылка, абзац с картинкой-пометкой, таблица 2×2. */
export async function makeDocx(): Promise<ArrayBuffer> {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', `${CT}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)
  zip.file('_rels/.rels', `${CT}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
  zip.file('word/document.xml', `${CT}<w:document ${W_NS}><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Урок 12: 은/는</w:t></w:r></w:p>
<w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Жирное начало, </w:t></w:r><w:r><w:rPr><w:i/></w:rPr><w:t>курсив в конце.</w:t></w:r></w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>저는 학생이에요.</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Строка с </w:t></w:r><w:r><w:t>табом</w:t></w:r><w:r><w:tab/><w:t>и после</w:t></w:r></w:p>
<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"/></w:drawing></w:r><w:r><w:t>Подпись под картинкой</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Слово</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Перевод</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>사과</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>яблоко</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
<w:p><w:r><w:t>Последний абзац.</w:t></w:r></w:p>
<w:sectPr/></w:body></w:document>`)
  return zip.generateAsync({ type: 'arraybuffer' })
}

/** Книга: лист «Слова» (текст, числа, дата, формула, булево) и пустой «Заметки». Есть calcChain, общие строки и стиль даты. */
export async function makeXlsx(): Promise<ArrayBuffer> {
  const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
  const zip = new JSZip()
  zip.file('[Content_Types].xml', `${CT}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/></Types>`)
  zip.file('_rels/.rels', `${CT}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
  zip.file('xl/workbook.xml', `${CT}<workbook ${S} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Слова" sheetId="1" r:id="rId1"/><sheet name="Заметки" sheetId="2" r:id="rId2"/></sheets></workbook>`)
  zip.file('xl/_rels/workbook.xml.rels', `${CT}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/calcChain" Target="calcChain.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)
  zip.file('xl/sharedStrings.xml', `${CT}<sst ${S} count="4" uniqueCount="4"><si><t>Слово</t></si><si><t>Перевод</t></si><si><t>사과</t></si><si><t>яблоко</t></si></sst>`)
  zip.file('xl/styles.xml', `${CT}<styleSheet ${S}><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`)
  zip.file('xl/worksheets/sheet1.xml', `${CT}<worksheet ${S}><dimension ref="A1:E3"/><sheetData>
<row r="1" spans="1:5"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1"><v>2</v></c></row>
<row r="2" spans="1:5"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>3</v></c><c r="D2" s="1"><v>46369</v></c><c r="E2" t="b"><v>1</v></c></row>
<row r="3"><c r="C3"><f>C1+C2</f><v>5</v></c></row>
</sheetData></worksheet>`)
  zip.file('xl/worksheets/sheet2.xml', `${CT}<worksheet ${S}><sheetData/></worksheet>`)
  zip.file('xl/calcChain.xml', `${CT}<calcChain ${S}><c r="C3" i="1"/></calcChain>`)
  return zip.generateAsync({ type: 'arraybuffer' })
}

/** PDF из двух страниц (A4) с текстом: проверка пометок поверх страницы. */
export async function makePdf(): Promise<ArrayBuffer> {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (const n of [1, 2]) {
    const page = pdf.addPage([595, 842])
    page.drawText(`Test PDF, page ${n}`, { x: 60, y: 760, size: 22, font, color: rgb(0.1, 0.1, 0.3) })
    page.drawText('The quick brown fox jumps over the lazy dog.', { x: 60, y: 720, size: 14, font })
  }
  const bytes = await pdf.save()
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
