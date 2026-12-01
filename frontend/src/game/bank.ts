// Банк предложений для режимов с одним пропуском («тоже», «только», 에 / 에서, будущее, вопросительные и счётные слова).
// Предложения берутся из общего пула сайта (`ptextPool`: переводы, рассказы, диалоги, длинные предложения; только пройденное),
// целевая часть находится разбором `analyze`, а не вручную: новое предложение попадает в режимы само.
// У каждого пропуска должен быть один верный ответ, поэтому отбор строгий: сомнительные предложения пропускаются.
import { analyze } from '@/data/korean/parse'
import { futureForm } from '@/data/korean/conjugation'
import { ptextPool, type PtextSentence } from './ptext-pool'
import { VERBS } from './modes'
import { rnd, shuffle } from './util'

/** Одно задание «вставь пропущенное»: предложение с пропуском, перевод, верный ответ и неверные (3 штуки, каждый раз заново). */
export interface BankItem {
  id: string
  pre: string
  post: string
  ru: string
  right: string
  /** Три неверных варианта (случайные при каждом вызове). */
  wrong: () => string[]
  /** Пояснение под ответом. */
  why: string
}

const jong = (ch: string) => {
  const c = ch.charCodeAt(0) - 0xac00
  return c < 0 || c > 11171 ? -1 : c % 28
}
/** Частицы, которые подходят по 받침 (с) и не подходят (без): так неверный вариант точно неверен. */
const WITH = ['이', '은', '을']
const WITHOUT = ['가', '는', '를']
const plainOf = (before: string) => (jong(before[before.length - 1] ?? '') > 0 ? WITH : WITHOUT)
const otherOf = (before: string) => (jong(before[before.length - 1] ?? '') > 0 ? WITHOUT : WITH)

/** Движение и «находиться»: после них 에 (не 에서). */
const GO = new Set(['가다', '오다', '돌아가다', '돌아오다', '들어가다', '올라가다', '내려오다', '찾아가다', '찾아오다', '다니다'])
const BE = new Set(['있다', '없다'])
/** Глаголы, при которых годятся и 에, и 에서 (살다, 앉다…): такие предложения не берём, у пропуска было бы два верных ответа. */
/** Сюда же слова, где 에서 значит «от, из» (가깝다, 내리다): для них объяснение «где действие» было бы неверным. */
const BOTH_AT = new Set(['살다', '앉다', '머물다', '묵다', '서다', '가깝다', '멀다', '내리다', '떠나다'])
/** Леммы глаголов предложения. */
const lemmasOf = (ko: string) => analyze(ko).filter(s => s.type === 'verb' && s.lemma).map(s => s.lemma!)
/** Позиции сегментов в строке (по порядку, как в `ptextPool`). */
function placed(ko: string) {
  let cur = 0
  return analyze(ko).map(s => {
    const at = ko.indexOf(s.text, cur)
    if (at >= 0) cur = at + s.text.length
    return { s, at }
  })
}

const cache: Record<string, BankItem[]> = {}
const memo = (key: string, make: () => BankItem[]) => (cache[key] ??= make())

/** Единственная частица с таким текстом и группой правила (иначе пропуск неоднозначен). */
function only(x: PtextSentence, text: string, g?: string) {
  const hit = x.marks.filter(m => m.text === text && (g === undefined || m.g === g))
  return hit.length === 1 ? hit[0]! : null
}

/** Склейка «에/에서 + 도/만»: если перед частицей стоит 에 или 에서 вплотную, пропуск включает и её. */
function withPlace(x: PtextSentence, at: number) {
  const prev = x.marks.find(p => p.at + p.text.length === at && (p.text === '에' || p.text === '에서'))
  return prev ? { start: prev.at, lead: prev.text } : { start: at, lead: '' }
}

/** «Тоже» (도, 에도, 에서도). */
export function bankToo(): BankItem[] {
  return memo('too', () => {
    const out: BankItem[] = []
    for (const x of ptextPool()) {
      const m = only(x, '도', 'too_do')
      if (!m || !/тоже|также/i.test(x.ru)) continue
      const { start, lead } = withPlace(x, m.at)
      const pre = x.ko.slice(0, start)
      const post = x.ko.slice(m.at + 1)
      if (!pre.trim() || /\s$/.test(pre)) continue
      const right = lead + '도'
      const before = pre
      const wrong = () => {
        if (lead === '에') return shuffle(['도', '에', '에서도'])
        if (lead === '에서') return shuffle(['도', '에서', '에도'])
        const p = rnd(plainOf(before))
        return shuffle([p + '도', p, rnd(otherOf(before))])
      }
      const why = lead ? `С 에 и 에서 частица 도 добавляется: ${lead}도.` : '도 заменяет 은/는, 이/가, 을/를: вместе с ними её не ставят.'
      out.push({ id: 'bt:' + x.ko, pre, post, ru: x.ru, right, wrong, why })
    }
    return out
  })
}

/** Дни недели с русским «в …» для заданий 에도: «В субботу я встречаюсь с другом. И в воскресенье тоже.» */
const DAYS_RU: [string, string][] = [['월요일', 'в понедельник'], ['화요일', 'во вторник'], ['수요일', 'в среду'], ['목요일', 'в четверг'], ['금요일', 'в пятницу'], ['토요일', 'в субботу'], ['일요일', 'в воскресенье']]
const DAY_ACTS: [string, string][] = [['친구를 만나요', 'встречаюсь с другом'], ['공부해요', 'занимаюсь'], ['운동해요', 'занимаюсь спортом'], ['커피를 마셔요', 'пью кофе']]
/** Места, куда ходят («иду в …»). */
const GO_RU: [string, string][] = [['학교', 'в школу'], ['도서관', 'в библиотеку'], ['공원', 'в парк'], ['카페', 'в кафе'], ['시장', 'на рынок'], ['식당', 'в столовую'], ['백화점', 'в универмаг'], ['은행', 'в банк']]
/** Действие и места, где оно естественно: «쉬어요» в парке, но не в банке. */
const AT_ACTS: [string, string, [string, string][]][] = [
  ['쉬어요', 'отдыхаю', [['집', 'дома'], ['공원', 'в парке'], ['카페', 'в кафе']]],
  ['책을 읽어요', 'читаю книгу', [['집', 'дома'], ['도서관', 'в библиотеке'], ['카페', 'в кафе'], ['공원', 'в парке'], ['학교', 'в школе']]],
  ['공부해요', 'занимаюсь', [['학교', 'в школе'], ['도서관', 'в библиотеке'], ['카페', 'в кафе'], ['집', 'дома']]],
  ['커피를 마셔요', 'пью кофе', [['카페', 'в кафе'], ['집', 'дома'], ['식당', 'в столовой'], ['학교', 'в школе']]],
]
const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** «Тоже» после слова времени и места: 에도 («И в воскресенье тоже») и 에서도 («И в кафе тоже»): собираются из шаблонов, их сотни. */
export function tooAtItems(): BankItem[] {
  return memo('too-at', () => {
    const out: BankItem[] = []
    const mk = (id: string, pre: string, post: string, ru: string, right: '에도' | '에서도'): BankItem => ({
      id,
      pre,
      post,
      ru,
      right,
      wrong: () => shuffle(right === '에도' ? ['도', '에', '에서도'] : ['도', '에서', '에도']),
      why: `С 에 и 에서 частица 도 добавляется: ${right}.`,
    })
    for (const [d1, r1] of DAYS_RU)
      for (const [d2, r2] of DAYS_RU) {
        if (d1 === d2) continue
        for (const [act, ar] of DAY_ACTS) out.push(mk(`ta:${d1}:${d2}:${act}`, `저는 ${d1}에 ${act}. ${d2}`, ` ${act}.`, `${cap1(r1)} я ${ar}. И ${r2} тоже.`, '에도'))
      }
    for (const [p1, g1] of GO_RU)
      for (const [p2, g2] of GO_RU) {
        if (p1 === p2) continue
        out.push(mk(`tg:${p1}:${p2}`, `저는 ${p1}에 가요. ${p2}`, ' 가요.', `Я иду ${g1}. И ${g2} тоже.`, '에도'))
      }
    for (const [act, ar, places] of AT_ACTS)
      for (const [p1, l1] of places)
        for (const [p2, l2] of places) {
          if (p1 === p2) continue
          out.push(mk(`te:${p1}:${p2}:${act}`, `저는 ${p1}에서 ${act}. ${p2}`, ` ${act}.`, `Я ${ar} ${l1}. И ${l2} тоже.`, '에서도'))
        }
    return out
  })
}

/** «Только» (만, 에만, 에서만). */
export function bankOnly(): BankItem[] {
  return memo('only', () => {
    const out: BankItem[] = []
    for (const x of ptextPool()) {
      const m = only(x, '만', 'man')
      if (!m || !/только|лишь/i.test(x.ru)) continue
      const { start, lead } = withPlace(x, m.at)
      const pre = x.ko.slice(0, start)
      const post = x.ko.slice(m.at + 1)
      if (!pre.trim() || /\s$/.test(pre)) continue
      const lemmas = lemmasOf(x.ko)
      if (lead === '에' && !lemmas.some(v => GO.has(v) || BE.has(v))) continue
      if (lead === '에서' && lemmas.some(v => GO.has(v) || BE.has(v) || BOTH_AT.has(v))) continue
      const right = lead + '만'
      const wrong = () => {
        if (lead === '에') return shuffle(['만에', '에서만', rnd(plainOf(pre)) + '만'])
        if (lead === '에서') return shuffle(['만에서', '에만', rnd(plainOf(pre)) + '만'])
        return shuffle(['도', rnd(plainOf(pre)), rnd(otherOf(pre))])
      }
      const why = lead ? `Сначала 에 / 에서, потом 만: «${right}». 만 не ставится перед 에 и не рядом с 은/는, 이/가, 을/를.` : '만 выделяет одно: «только». Вместо 은/는, 이/가, 을/를; 받침 на неё не влияет.'
      out.push({ id: 'bo:' + x.ko, pre, post, ru: x.ru, right, wrong, why })
    }
    return out
  })
}

/** 에 или 에서 при месте: «иду в …», «нахожусь в …» (에) и «делаю в …» (에서). */
export function bankPlace(): BankItem[] {
  return memo('place', () => {
    const out: BankItem[] = []
    for (const x of ptextPool()) {
      const cand = x.marks.filter(m => m.text === '에' || m.text === '에서')
      if (cand.length !== 1) continue
      const m = cand[0]!
      if (m.g === 'when_e') continue
      if (/(까지|부터)/.test(x.ko)) continue
      const verbs = lemmasOf(x.ko)
      if (m.text === '에') {
        if (!verbs.some(v => GO.has(v) || BE.has(v))) continue
      } else if (verbs.some(v => GO.has(v) || BE.has(v) || BOTH_AT.has(v))) continue
      const pre = x.ko.slice(0, m.at)
      const post = x.ko.slice(m.at + m.text.length)
      if (!pre.trim() || /\s$/.test(pre)) continue
      const why = m.text === '에' ? 'Куда идёшь или где находишься (가다 / 오다, 있다 / 없다) → 에' : 'Где что-то делаешь (действие в месте) → 에서'
      const other = m.text === '에' ? '에서' : '에'
      out.push({ id: 'bp:' + x.ko, pre, post, ru: x.ru, right: m.text, wrong: () => shuffle([other, '를', '는']), why })
    }
    return out
  })
}

/** Будущее: пропуск «갈 거예요» целиком, неверные: настоящее, прошедшее и неверное окончание (ㄹ / 을). */
export function bankFuture(): BankItem[] {
  return memo('fut', () => {
    const out: BankItem[] = []
    for (const x of ptextPool()) {
      const segs = placed(x.ko)
      const hits = segs.filter(p => p.s.g === 'future_my' && p.s.type === 'verb' && p.s.lemma)
      if (hits.length !== 1) continue
      const { s, at } = hits[0]!
      const e = VERBS.find(v => v.ko === s.lemma)
      if (!e) continue
      const right = futureForm(e.ko)
      if (!right || right !== s.text + ' 거예요' || x.ko.slice(at, at + right.length) !== right) continue
      const pre = x.ko.slice(0, at)
      const post = x.ko.slice(at + right.length)
      if (!pre.trim()) continue
      const stem = e.ko.slice(0, -1)
      const j = jong(stem[stem.length - 1]!)
      const wrongMark = j === 0 || j === 8 ? stem + '을 거예요' : stem + 'ㄹ 거예요'
      const set = [e.pres, e.past, wrongMark].filter(v => v !== right)
      if (new Set(set).size !== 3) continue
      const why = (j === 8 ? 'Основа на ㄹ: ничего не добавляем' : j === 0 ? '받침 нет: ㄹ под последней гласной' : '받침 есть: 을') + '; сам 거예요 не меняется.'
      out.push({ id: 'bf:' + x.ko, pre, post, ru: x.ru, right, wrong: () => shuffle(set), why })
    }
    return out
  })
}

/** Вопросительные слова: одно в предложении-вопросе, перевод говорит, какое нужно. */
const QWORDS = ['어디', '누구', '누가', '뭐', '무엇', '얼마', '몇', '언제', '왜']
/** Слова-синонимы: вместе в вариантах не бывают (у пропуска было бы два верных ответа). */
const SYN_Q: string[][] = [['뭐', '무엇'], ['누구', '누가']]
export function bankQuestion(): BankItem[] {
  return memo('qw', () => {
    const out: BankItem[] = []
    for (const x of ptextPool()) {
      if (!x.ko.endsWith('?')) continue
      const hits = placed(x.ko).filter(p => p.s.type === 'word' && QWORDS.includes(p.s.text))
      if (hits.length !== 1) continue
      const { s, at } = hits[0]!
      const w = s.text
      if (at < 0 || x.ko.slice(at, at + w.length) !== w) continue
      const group = SYN_Q.find(g => g.includes(w)) ?? [w]
      const pool = ['어디', '누구', '뭐', '얼마', '몇', '언제', '왜'].filter(q => !group.includes(q) && (q !== '누구' || w !== '누가'))
      out.push({ id: 'bq:' + x.ko, pre: x.ko.slice(0, at), post: x.ko.slice(at + w.length), ru: x.ru, right: w, wrong: () => shuffle(pool).slice(0, 3), why: x.ru })
    }
    return out
  })
}

/** Счётные слова после числа: правильное для предмета, неверные из этого же набора без «двойных» пар. */
const COUNTERS = ['병', '잔', '개', '그릇', '명', '마리', '권', '장']
const NUMERAL = /^(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\d+)$/
export function bankCounter(): BankItem[] {
  return memo('count', () => {
    const out: BankItem[] = []
    for (const x of ptextPool()) {
      const segs = placed(x.ko)
      const hits: number[] = []
      segs.forEach((p, i) => {
        if (p.s.type === 'word' && COUNTERS.includes(p.s.text) && i > 0 && (NUMERAL.test(segs[i - 1]!.s.text) || segs[i - 1]!.s.type === 'num')) hits.push(i)
      })
      if (hits.length !== 1) continue
      const hit = segs[hits[0]!]!
      const c = hit.s.text
      const cut = hit.at
      if (cut < 0 || x.ko.slice(cut, cut + c.length) !== c) continue
      const pool = COUNTERS.filter(k => k !== c && k !== '개' && !(c === '병' && k === '잔') && !(c === '잔' && k === '병') && !(c === '그릇' && k === '잔') && !(c === '잔' && k === '그릇') && !(c === '권' && k === '장') && !(c === '장' && k === '권'))
      if (pool.length < 3) continue
      out.push({ id: 'bc:' + x.ko, pre: x.ko.slice(0, cut), post: x.ko.slice(cut + c.length), ru: x.ru, right: c, wrong: () => shuffle(pool).slice(0, 3), why: `${c}: счётное слово для этого предмета; число стоит перед ним.` })
    }
    return out
  })
}
