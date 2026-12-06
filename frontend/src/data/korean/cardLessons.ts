/**
 * Уроки по темам, собранные из карточек грамматики (`grammar.ts`): правило, примеры и типичные ошибки берутся из самой карточки,
 * поэтому в них только проверенное владельцем содержимое, а новое не придумывается. Из примеров с выделенной формой `{k|…}` строятся задания
 * (вписать форму, собрать предложение, найти пары), из предупреждений `A (×) → B (○)` задания «найди ошибку», разбор примера по частям
 * делает общий разбор предложений (`analyze`). Уроки с собственным текстом лежат в `lessons.ts` (`GRAMMAR_LESSONS`) и сюда не попадают.
 */
import { G, firstBlock, type Gram, type Block } from './grammar'
import type { KguEx, KguErr, KguSpec } from './kguSpec'
import { analyze, type Segment } from './parse'
import type { GrammarLesson } from './lessons'
import type { KguTable } from './kguPractice'
import { LESSON_TABLES } from './lessonTables'

const CIRC = '①②③④⑤⑥'
const BK = /^(\d+)-(\d+)\s*([①-⑥])?/

/** Текст карточки без разметки (`{k|만}`, `{r|…}`, теги). */
export const plainText = (s: string) => s.replace(/\{[a-z]+\|([^}]*)\}/g, '$1').replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()

const KIND: Record<Segment['type'], string> = { word: 'w', verb: 'v', particle: 'p', ending: 'e', num: 'w', unknown: 'w' }

/** Разбор по частям в записи `KguEx.parse`; без разбора, если в предложении есть слово не из словаря. */
/**
 * Другие верные ответы при вписывании: там, где перевод не отличает два слова. «Тот» по-корейски 그 или 저 (оба переводятся «тот»), «мой» это 제
 * или 저의, а в вопросе вместо 이/가 так же естественно 은/는 (시험은 언제예요?).
 */
function alsoOf(card: string, target: string, ko: string): string[] | undefined {
  if (card === 'ijeo' && (target === '그' || target === '저')) return [target === '그' ? '저' : '그']
  if (card === 'ui' && target === '제') return ['저의']
  if (card === 'iga' && /\?$/.test(ko) && (target === '이' || target === '가')) return [target === '이' ? '은' : '는']
  return undefined
}

/**
 * Исправления разбора там, где общий разбор путает омонимы: предложение → часть → подпись. «살» после «서울에서» это «жить» (살다),
 * а разбор берёт «купить» (사다 + ㄹ). Подпись обязательно называет слово («от 살다»): по ней нажатие открывает нужное окно.
 */
const GLOSS_FIX: Record<string, Record<string, string>> = {
  '서울에서 살 거예요.': { 살: 'жить (форма перед 거예요, от 살다): основа уже кончается на ㄹ, поэтому просто 살 + 거예요' },
}

const hangul = (x: string) => x.replace(/[^가-힣]/g, '')

/**
 * `at`: сколько корейских букв стоит перед выделенной формой (`[…]`), чтобы подсветить именно её, а не такую же частицу в другом месте;
 * -1, если выделения нет. Если части не складываются в предложение, подсвечивается первая подходящая.
 */
function parseOf(sentence: string, at: number, target: string): string | undefined {
  const segs = analyze(sentence)
  if (!segs.length || segs.some(s => s.type === 'unknown')) return undefined
  const starts: number[] = []
  let pos = 0
  for (const s of segs) {
    starts.push(pos)
    pos += hangul(s.text).length
  }
  const aligned = pos === hangul(sentence).length
  const byText = (s: Segment) => s.text === target || (target.length > 1 && s.text.includes(target)) || (s.type !== 'word' && s.type !== 'verb' && target.includes(s.text))
  const hitIdx = at < 0 ? -1 : aligned ? segs.findIndex((_, i) => starts[i]! <= at && at < starts[i]! + hangul(segs[i]!.text).length) : segs.findIndex(byText)
  const parts = segs.map((s, i) => {
    // пояснение частицы или окончания: первое предложение, без повтора того, что уже сказано в подписи
    const first = s.type !== 'word' && s.explain ? (s.explain.split(/(?<=[.!])\s/)[0] ?? '').trim() : ''
    const ex = first.length > 110 ? first.slice(0, 110).replace(/\s\S*$/, '') + '…' : first
    const same = !ex || s.gloss.includes(ex) || ex.includes(s.gloss)
    // 개 после числа это счётное слово, а не «собака»
    const counter = s.text === '개' && s.type === 'word' ? 'штука (счётное слово для предметов)' : undefined
    const fix = GLOSS_FIX[sentence]?.[s.text] ?? counter
    const gloss = (fix ?? (same ? s.gloss : `${s.gloss}: ${ex}`)).replace(/ \| /g, ' / ').replace(/=/g, ' = ').replace(/\s+/g, ' ').trim()
    return `${i === hitIdx ? '*' : ''}${KIND[s.type]}:${s.text}=${gloss}`
  })
  return parts.join(' | ')
}

/** Пример подходит для урока: короткое одиночное предложение без пометок, с корейским текстом. */
function usable(ko: string, ru: string) {
  const k = plainText(ko)
  return /[가-힣]/.test(k) && k.length <= 34 && !/[—/(×→:;=]/.test(k) && !/[—×→]/.test(ru) && ru.length <= 90 && !/[a-z]/i.test(k)
}

/** Примеры карточки: сначала с выделенной формой (из них задания на вписывание), потом без; без повторов. */
function examplesOf(c: Gram): KguEx[] {
  const pairs = c.b.filter((b): b is ['ex', [string, string][]] => b[0] === 'ex').flatMap(b => b[1])
  const seen = new Set<string>()
  const marked: KguEx[] = []
  const plain: KguEx[] = []
  for (const [ko, ru] of pairs) {
    const k = plainText(ko)
    if (seen.has(k) || !usable(ko, ru)) continue
    seen.add(k)
    const m = /\{k\|([^}]+)\}/.exec(ko)
    if (m) {
      let first = true
      const marked1 = ko.replace(/\{k\|([^}]+)\}/g, (_, x: string) => (first ? ((first = false), `[${x}]`) : x))
      const text = plainText(marked1)
      marked.push({ ko: text, ru: plainText(ru), hint: plainText(c.ko), also: alsoOf(c.id, m[1]!, text.replace(/[[\]]/g, '')), parse: parseOf(k, hangul(text.slice(0, text.indexOf('['))).length, m[1]!) })
    } else plain.push({ ko: k, ru: plainText(ru), parse: parseOf(k, -1, '') })
  }
  // примеры без выделенной формы берутся только если выделенных мало
  return [...marked.slice(0, 6), ...plain.slice(0, Math.max(0, 5 - marked.length))]
}

/** Ошибки из предупреждений карточки: «неверное (×) → верное (○). Почему». */
function errorsOf(c: Gram): KguErr[] {
  const out: KguErr[] = []
  for (const b of c.b) {
    if (b[0] !== 'warn') continue
    const text = plainText(b[1])
    // «неверное (×) → верное (○)» (в тексте их может быть несколько) и «Неверно: … ✗ → верно: … ✓»
    const found: Array<[string, string]> = [...text.matchAll(/(?:^|[:.]\s+)([^:.()]+?)\s*\(×\)\s*→\s*([^.()]+?)\s*\(○\)/g)].map(m => [m[1]!, m[2]!])
    const alt = /Неверно:\s*([^✗]+?)\s*✗\s*→\s*верно:\s*([^✓]+?)\s*✓/.exec(text)
    if (alt) found.push([alt[1]!, alt[2]!])
    for (const [wrong, right] of found) {
      if (/[가-힣]/.test(wrong) && !/[,;]/.test(wrong + right) && wrong !== right && wrong.length < 40 && right.length < 40) out.push({ wrong, right, why: 'Типичная ошибка по этой теме (см. «Ошибки» в карточке).' })
    }
  }
  return out.slice(0, 3)
}

function specOf(c: Gram): KguSpec {
  const texts = (kinds: string[]) => c.b.filter(b => kinds.includes(b[0])).map(b => plainText(b[1] as string))
  const formula = plainText(firstBlock(c.b as Block[], 'formula') ?? `${c.ko}: ${c.ru}`)
  // пункты о самой карточке («розовым выделена…», «слова урока 3», «скажи вслух») в урок не нужны
  const own = /Розовым|Слова урока|Скажи вслух|карточк|Сравни последние|строк[аи]|Elon|TTMIK|Busuu|TopikGuide|сайт|Метки в примерах|жирный|по курсу|Конспекта|Лера|Юн[аы]|1B|2A|впереди/
  const rule = [...texts(['p']).filter(t => !own.test(t)).slice(0, 4), ...texts(['rule']).slice(0, 1), ...texts(['tip']).filter(t => !own.test(t)).slice(0, 1)].filter(Boolean)
  const own_tables: KguTable[] = c.b.filter(b => b[0] === 'tbl').map(b => ({ title: (b[1] as string[]).map(plainText).join(' · '), head: (b[1] as string[]).map(plainText), rows: (b[2] as string[][]).map(r => r.map(plainText)) }))
  return { formula, rule, ex: examplesOf(c), err: errorsOf(c), tables: [...own_tables, ...(LESSON_TABLES[c.id] ?? [])], source: `Карточка «${plainText(c.ko)}», 서울대 한국어+ 1A, ${c.bk}` }
}

const orderOf = (bk: string) => {
  const m = BK.exec(bk)!
  return Number(m[1]) * 1000 + Number(m[2]) * 100 + (CIRC.indexOf(m[3] ?? '①') + 1)
}

/**
 * Уроки по всем темам книги 1A (карточки `bk` вида «6-2 ③»), кроме тех, что написаны вручную (`skip`: id карточек).
 * Номер урока от книги: `lsn<единица><часть>-<номер>` (`lsn62-3`), он не меняется, когда в книгу добавляют темы; подходит под проверку id на сервере.
 */
export function cardLessons(skip: string[]): GrammarLesson[] {
  return G.filter(g => g.bk && BK.test(g.bk) && !skip.includes(g.id))
    .sort((a, b) => orderOf(a.bk!) - orderOf(b.bk!))
    .map(c => {
      const m = BK.exec(c.bk!)!
      return { id: `lsn${m[1]}${m[2]}-${CIRC.indexOf(m[3] ?? '①') + 1}`, card: c.id, unit: `Единица ${m[1]} · ${c.bk}`, spec: specOf(c) }
    })
}
