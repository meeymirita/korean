/**
 * «Слова урока»: 10–25 пунктов, которые стоит выучить вместе с темой. Набор зависит от темы (`PROFILES`), а не от случая:
 * у времени глаголов это глаголы, у частиц существительные сразу с частицей («커피를»), у связок готовые связки («빵하고 우유»),
 * у счёта и цен готовые сочетания. Слова берутся только из `STUDY`. Набор зависит лишь от номера урока и не меняется;
 * на нём строятся 15–25 заданий (`wordTasks`).
 */
import { seededRandom } from '@/lib/seeded'
import { STUDY, STUDY_TRANSLATIONS } from './study'
import { CAT } from './dictionary'
import { ADJECTIVES, VERBS } from './forms'
import { analyze } from './parse'
import { posWords } from './part-of-speech'
import { wordOfSegment } from './word-segment'
import type { ChooseTask, KguTable, KguTask, MatchTask, TypeTask } from './kguPractice'
import type { Word } from './words'

export const LESSON_WORDS_MIN = 10
export const LESSON_WORDS_MAX = 25

/** Пункт набора: слово, слово с частицей или готовая связка. */
export interface LessonItem {
  /** что показывается и что надо знать: `커피`, `커피를`, `빵하고 우유`, `사과 세 개` */
  ko: string
  /** перевод */
  ru: string
  /** слово словаря, которое открывает плитка (`Word.n`) */
  n: number
  /** одно слово без частицы: для него есть задание «вставь слово» в предложении из словаря */
  plain: boolean
  /** подпись частицы в вопросе: «+ 을/를» */
  label?: string
  /** то же слово с неверной частицей («커피을»): неверный вариант в выборе */
  wrong?: string
  /** другая верная запись (порядок «빵하고 우유» / «우유하고 빵») */
  alt?: string
  /** пример из словаря: предложение и перевод (только если оно в `STUDY_TRANSLATIONS`) */
  ex?: [string, string]
}

const byK = new Map(STUDY.map(d => [d.k, d]))
/** Часть речи пункта (по `Word.n`), где она известна: глагол, прилагательное, вопросительное слово; у остальных нет. Неверные варианты в заданиях берутся сначала из той же части речи. */
let posByN: Map<number, string> | undefined
const posOf = (it: LessonItem): string => {
  if (!posByN) {
    posByN = new Map()
    for (const p of posWords()) {
      const d = byK.get(p.k)
      if (d) posByN.set(d.n, p.pos)
    }
  }
  return posByN.get(it.n) ?? 'other'
}
/** Короткий перевод для плитки: до первой запятой или точки с запятой, без скобок (`t` перевод, `r` русское чтение). */
export const shortRu = (w: Word) => (w.k === '공부하다' ? 'заниматься' : w.t.replace(/\s*[(（].*$/, '').split(/[;,/]/)[0]!.trim())

const hasBatchim = (s: string) => {
  const c = s.charCodeAt(s.length - 1) - 0xac00
  return c >= 0 && c <= 11171 && c % 28 !== 0
}
/** Частица, которая меняется по последнему звуку: [после согласного, после гласного]. */
const ALLOMORPH = {
  topic: { pair: ['은', '는'], label: '+ 은/는' },
  subj: { pair: ['이', '가'], label: '+ 이/가' },
  obj: { pair: ['을', '를'], label: '+ 을/를' },
  cop: { pair: ['이에요', '예요'], label: '+ 이에요/예요' },
  notcop: { pair: ['이 아니에요', '가 아니에요'], label: '+ 이/가 아니에요' },
} as const
type Allo = keyof typeof ALLOMORPH
type Attach = Allo | { fixed: string } | { copy: string; before?: string }

interface Profile {
  /** откуда берутся слова */
  pool: { pos: 'verb' | 'adj' } | { cats: Record<string, number> } | { keys: string[] } | { phrases: Array<[string, string, string]> } | { pairs: Array<[string, string]> } | { duos: Array<[string, string]> }
  attach?: Attach
  /** слова, которых в этом наборе быть не должно */
  skip?: ReadonlySet<string>
  /** взять все пункты по порядку (не перемешивать и не отбирать случайные): для тем с готовым полным списком */
  all?: boolean
}

/** Существительные: первые `n` слов категории словаря (они идут в порядке изучения), без глаголов, прилагательных и слов не из `STUDY`. */
const nouns = (cats: Record<string, number>, skip: ReadonlySet<string> = new Set()): Word[] =>
  Object.entries(cats).flatMap(([c, n]) =>
    (CAT[c] ?? [])
      .slice(0, n)
      .map(k => byK.get(k))
      .filter((w): w is Word => !!w && !w.k.endsWith('다') && !w.k.includes('(') && !skip.has(w.k))
  )

/** Указательные слова и «я / ты»: у них своя форма (저 → 제가, 나 → 내가) или нет смысла в «дайте это есть». Из наборов с частицами их не берём. */
const DEMO: ReadonlySet<string> = new Set(['이것', '그것', '저것', '이거', '그거', '저거', '저', '나', '너', '우리'])
/** Слова места: не «куда идти», а где что лежит, и общие слова вроде «здесь». */
const WHERE: ReadonlySet<string> = new Set(['옆', '뒤', '위', '앞', '밖', '밑', '층', '위치', '장소', '끝', '가운데', '왼쪽', '오른쪽', '자리', '중심', '여기', '저기', '거기', '지하', '남쪽', '외국', '안', '다리'])
const THINGS = { окружение: 45, еда: 30 }
const FOOD = { еда: 85 }
const PLACES = { место: 70 }

const PROFILES: Record<string, Profile> = {
  eun: { pool: { cats: { Люди: 40, время: 30, окружение: 40 } }, attach: 'topic' },
  iyo: { pool: { cats: { Люди: 60 } }, attach: 'cop' },
  anie: { pool: { cats: { Люди: 60 } }, attach: 'notcop', skip: new Set([...DEMO, '여성', '남성']) },
  ijeo: { pool: { cats: { окружение: 60 } } },
  ui: { pool: { cats: { Люди: 30 } }, attach: { fixed: '의' } },
  iga: { pool: { cats: { Люди: 30, окружение: 45 } }, attach: 'subj', skip: DEMO },
  // пары продуктов, которые вправду берут вместе (случайные пары давали «спагетти и еду», «пиво и огурец»; замечание проверки 2026-12-08)
  hago: {
    pool: {
      duos: [
        ['빵', '우유'], ['밥', '김치'], ['커피', '케이크'], ['사과', '바나나'], ['김밥', '라면'], ['고기', '야채'], ['피자', '콜라'], ['밥', '국'], ['치킨', '맥주'], ['우유', '과자'],
        ['과일', '주스'], ['냉면', '만두'], ['불고기', '김치'], ['녹차', '커피'], ['돼지고기', '소고기'], ['생선', '고기'], ['스파게티', '피자'], ['샌드위치', '주스'], ['아이스크림', '과자'],
        ['딸기', '바나나'], ['햄버거', '콜라'], ['쌀', '소금'], ['두부', '김치'], ['달걀', '우유'], ['떡볶이', '김밥'], ['감자', '당근'], ['오렌지', '귤'], ['홍차', '녹차'],
      ],
    },
  },
  juse: { pool: { cats: FOOD }, attach: { copy: '주세요' }, skip: new Set([...DEMO, '요리', '맛', '입맛', '식사', '한식', '재료', '음식', '점심', '아침밥', '간식', '기름']) },
  iss: { pool: { cats: THINGS }, attach: { copy: '있어요', before: 'subj' }, skip: DEMO },
  pos: { pool: { keys: ['앞', '뒤', '옆', '위', '밑', '밖', '왼쪽', '오른쪽', '가운데'] } },
  ayo: { pool: { pos: 'verb' } },
  eul: { pool: { cats: FOOD }, attach: 'obj', skip: DEMO },
  gada: { pool: { cats: PLACES }, attach: { fixed: '에' }, skip: WHERE },
  eseo: { pool: { cats: PLACES }, attach: { fixed: '에서' }, skip: WHERE },
  adj: { pool: { pos: 'adj' } },
  an: { pool: { pos: 'verb' } },
  counters: {
    pool: {
      phrases: [
        ['사과 세 개', 'три яблока', '사과'], ['우유 한 병', 'бутылка молока', '우유'], ['커피 두 잔', 'две чашки кофе', '커피'], ['책 세 권', 'три книги', '책'],
        ['종이 두 장', 'два листа бумаги', '종이'], ['학생 네 명', 'четыре ученика', '학생'], ['고양이 한 마리', 'одна кошка', '고양이'], ['비빔밥 한 그릇', 'одна миска бибимбапа', '비빔밥'],
        ['볼펜 다섯 개', 'пять ручек', '볼펜'], ['물 한 병', 'бутылка воды', '물'], ['차 두 잔', 'две чашки чая', '차'], ['의자 세 개', 'три стула', '의자'],
        ['공책 두 권', 'две тетради', '공책'], ['표 한 장', 'один билет', '표'], ['사진 두 장', 'две фотографии', '사진'], ['친구 세 명', 'три друга', '친구'],
        ['빵 두 개', 'две булочки', '빵'], ['콜라 한 병', 'бутылка колы', '콜라'], ['새 두 마리', 'две птицы', '새'], ['가방 한 개', 'одна сумка', '가방'],
      ],
    },
  },
  price: {
    pool: {
      phrases: [
        ['천 원', '1 000 вон', '원'], ['이천 원', '2 000 вон', '원'], ['삼천 원', '3 000 вон', '원'], ['오천 원', '5 000 вон', '원'], ['만 원', '10 000 вон', '원'],
        ['만오천 원', '15 000 вон', '원'], ['이만 원', '20 000 вон', '원'], ['삼만 원', '30 000 вон', '원'], ['십만 원', '100 000 вон', '원'], ['오백 원', '500 вон', '원'],
        ['천오백 원', '1 500 вон', '원'], ['사천오백 원', '4 500 вон', '원'],
        ['빵은 이천 원이에요', 'Хлеб стоит 2 000 вон', '빵'], ['우유는 천오백 원이에요', 'Молоко стоит 1 500 вон', '우유'], ['책은 만 원이에요', 'Книга стоит 10 000 вон', '책'],
        ['가방은 오만 원이에요', 'Сумка стоит 50 000 вон', '가방'], ['커피는 사천 원이에요', 'Кофе стоит 4 000 вон', '커피'],
      ],
    },
  },
  when_e: {
    pool: { keys: ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일', '주말', '평일', '아침', '저녁', '밤', '새벽', '낮', '오전', '오후', '방학', '휴가', '추석', '설날'] },
    attach: { fixed: '에' },
  },
  too_do: { pool: { cats: { еда: 60, Люди: 30 } }, attach: { fixed: '도' }, skip: new Set(['우리', '너']) },
  future_my: { pool: { pos: 'verb' } },
  man: { pool: { cats: { еда: 50, Люди: 30, окружение: 40 } }, attach: { fixed: '만' }, skip: new Set(['이것', '그것', '저것', '이거', '그거', '저거', '반']) },
  next_sigan: {
    pool: { keys: ['오늘', '내일', '모레', '어제', '이번 주', '다음 주', '지난주', '주말', '평일', '매일', '새벽', '아침', '오전', '점심', '낮', '오후', '저녁', '밤', '지금', '시', '분', '시간', '몇', '언제', '요일'] },
    all: true,
  },
  next_buteo: {
    pool: {
      phrases: [
        ['월요일부터 금요일까지', 'с понедельника по пятницу', '월요일'], ['화요일부터 목요일까지', 'со вторника по четверг', '화요일'], ['수요일부터 금요일까지', 'со среды по пятницу', '수요일'],
        ['토요일부터 일요일까지', 'с субботы по воскресенье', '토요일'], ['아침부터 저녁까지', 'с утра до вечера', '아침'], ['아침부터 밤까지', 'с утра до ночи', '아침'],
        ['점심부터 저녁까지', 'от обеда до вечера', '점심'], ['한 시부터 세 시까지', 'с часу до трёх', '시'], ['아홉 시부터 여섯 시까지', 'с девяти до шести', '시'],
        ['열 시부터 열두 시까지', 'с десяти до двенадцати', '시'], ['오늘부터 내일까지', 'с сегодняшнего дня до завтра', '오늘'], ['내일부터', 'с завтрашнего дня', '내일'],
        ['지금부터', 'с этого момента', '지금'], ['월요일부터', 'с понедельника', '월요일'], ['오후부터', 'с полудня', '오후'],
      ],
    },
  },
  next_go: {
    pool: {
      pairs: [
        ['먹다', '마시다'], ['읽다', '쓰다'], ['씻다', '먹다'], ['만나다', '이야기하다'], ['보다', '사다'], ['보다', '듣다'], ['공부하다', '쉬다'], ['일하다', '쉬다'],
        ['운동하다', '샤워하다'], ['요리하다', '먹다'], ['사다', '먹다'], ['씻다', '자다'], ['듣다', '쓰다'], ['청소하다', '쉬다'], ['세수하다', '먹다'],
      ],
    },
  },
  past_my: { pool: { pos: 'verb' } },
}

/** Слова, которые стоят в предложениях урока: в наборе они идут первыми. */
export function wordsInSentences(sentences: string[]): Word[] {
  const seen = new Set<number>()
  const out: Word[] = []
  for (const s of sentences) {
    for (const seg of analyze(s)) {
      const w = wordOfSegment(seg)?.word
      // слово точно есть в предложении (основа без -다), а не придумано разбором
      const stem = w?.k.endsWith('다') ? w.k.slice(0, -1) : w?.k
      if (w && stem && s.includes(stem) && !seen.has(w.n) && STUDY.some(d => d.n === w.n)) {
        seen.add(w.n)
        out.push(w)
      }
    }
  }
  return out
}

function shuffled<T>(a: T[], rnd: () => number): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[r[i], r[j]] = [r[j]!, r[i]!]
  }
  return r
}

/** Предложение-пример слова из словаря с переводом. */
const exOf = (w: Word): [string, string] | undefined => (w.s && STUDY_TRANSLATIONS[w.s] ? [w.s, STUDY_TRANSLATIONS[w.s]!] : undefined)

function attachItem(w: Word, a: Attach): LessonItem {
  const ru = shortRu(w)
  const ex = exOf(w)
  const withEx = (it: LessonItem): LessonItem => (ex ? { ...it, ex } : it)
  if (typeof a === 'string') {
    const { pair, label } = ALLOMORPH[a]
    const right = pair[hasBatchim(w.k) ? 0 : 1]
    const wrong = pair[hasBatchim(w.k) ? 1 : 0]
    return withEx({ ko: `${w.k}${right}`, ru: a === 'notcop' ? `не ${ru}` : ru, n: w.n, plain: false, label, wrong: `${w.k}${wrong}` })
  }
  if ('fixed' in a) return withEx({ ko: `${w.k}${a.fixed}`, ru, n: w.n, plain: false, label: `+ ${a.fixed}` })
  const sub = a.before ? ALLOMORPH[a.before as Allo].pair[hasBatchim(w.k) ? 0 : 1] : ''
  return { ko: a.before ? `${w.k}${sub} ${a.copy}` : `${w.k} ${a.copy}`, ru: a.copy === '주세요' ? `дайте: ${ru}` : `есть: ${ru}`, n: w.n, plain: false }
}

/** Все пункты темы (до выбора 10–25): по профилю, свои слова из примеров первыми. */
function pool(card: string, rnd: () => number, own: Set<number>): LessonItem[] {
  const prof = PROFILES[card]
  if (!prof) return []
  const p = prof.pool
  const sortOwn = (ws: Word[]) => {
    if (prof.all) return ws
    const mixed = shuffled(ws, rnd)
    return [...mixed.filter(w => own.has(w.n)), ...mixed.filter(w => !own.has(w.n))]
  }
  if ('phrases' in p) return shuffled(p.phrases, rnd).flatMap(([ko, ru, key]) => (byK.get(key) ? [{ ko, ru, n: byK.get(key)!.n, plain: false }] : []))
  if ('pairs' in p)
    return shuffled(p.pairs, rnd).flatMap(([a, b]) => {
      const x = byK.get(a)
      const y = byK.get(b)
      if (!x || !y) return []
      const stem = a.slice(0, -1)
      return [{ ko: `${stem}고 ${b}`, ru: `${shortRu(x)} и ${shortRu(y)}`, n: x.n, plain: false }]
    })
  if ('duos' in p)
    return shuffled(p.duos, rnd).flatMap(([a, b]) => {
      const x = byK.get(a)
      const y = byK.get(b)
      if (!x || !y) return []
      return [{ ko: `${a}하고 ${b}`, ru: `${shortRu(x)} и ${shortRu(y)}`, n: x.n, plain: false, alt: `${b}하고 ${a}` }]
    })
  let ws: Word[]
  if ('pos' in p) {
    const list = (p.pos === 'verb' ? VERBS : ADJECTIVES).map(v => byK.get(v.k)).filter((w): w is Word => !!w)
    ws = sortOwn(list)
  } else if ('keys' in p) ws = sortOwn(p.keys.map(k => byK.get(k)).filter((w): w is Word => !!w))
  else ws = sortOwn(nouns(p.cats, prof.skip))
  return ws.map(w => (prof.attach ? attachItem(w, prof.attach) : { ko: w.k, ru: shortRu(w), n: w.n, plain: true, ...(exOf(w) ? { ex: exOf(w)! } : {}) }))
}

/** Набор урока: 10–25 пунктов темы (число от зерна), всегда один и тот же. Пусто, если темы нет в `PROFILES`. */
export function lessonItems(card: string, id: string, sentences: string[]): LessonItem[] {
  if (!PROFILES[card]) return []
  const rnd = seededRandom(id)
  const want = LESSON_WORDS_MIN + Math.floor(rnd() * (LESSON_WORDS_MAX - LESSON_WORDS_MIN + 1))
  const own = new Set(wordsInSentences(sentences).map(w => w.n))
  const all = pool(card, rnd, own)
  // одинаковый перевод или запись у двух пунктов сбивает выбор: оставляем первый
  const seen = new Set<string>()
  const uniq = all.filter(i => (seen.has(i.ko) || seen.has(i.ru) ? false : (seen.add(i.ko), seen.add(i.ru), true)))
  return uniq.slice(0, PROFILES[card]!.all ? LESSON_WORDS_MAX : want)
}

export const WORD_TASKS_MIN = 15
export const WORD_TASKS_MAX = 25

/**
 * Задания на набор: сначала каждый пункт один раз («пункт → перевод» и «перевод → пункт» вперемешку), потом второй проход
 * (пропуск в предложении из словаря для отдельных слов, ввод для слов с частицей, ещё раз выбор для связок), две серии пар.
 * Всего 15–25 (не меньше числа пунктов). Неверные варианты из самого набора; у слов с частицей среди них то же слово с неверной частицей.
 */
export function wordTasks(id: string, items: LessonItem[]): KguTask[] {
  if (items.length < 6) return []
  const rnd = seededRandom(`${id}:tasks`)
  const order = shuffled(items, rnd)
  /** Неверные варианты: сначала той же части речи (глагол к глаголам, прилагательное к прилагательным), остальные после них. */
  const others = (it: LessonItem) => {
    const rest = shuffled(order.filter(x => x.ko !== it.ko && x.ru !== it.ru), rnd)
    const same = rest.filter(x => posOf(x) === posOf(it))
    return [...same, ...rest.filter(x => !same.includes(x))]
  }
  // пункты, попавшие в «пары», уже повторены: отдельного вопроса про них в первом проходе нет
  const inPairs = new Set(order.slice(0, order.length >= 10 ? 10 : order.length >= 5 ? 5 : 0).map(x => x.ko))
  const first: KguTask[] = order.filter(it => !inPairs.has(it.ko)).map((it, i): ChooseTask => {
    const rest = others(it)
    if (i % 2 === 0) return { k: 'choose', label: 'Слово урока: перевод', q: `${it.ko} — это…`, opts: [it.ru, ...rest.slice(0, 3).map(x => x.ru)], a: 0, why: `${it.ko} — ${it.ru}` }
    const bad = it.wrong ? [it.wrong, ...rest.slice(0, 2).map(x => x.ko)] : rest.slice(0, 3).map(x => x.ko)
    const how = it.label ? ` ${it.label}` : ''
    return { k: 'choose', label: it.wrong ? 'Слово урока: частица' : 'Слово урока: по-корейски', q: `Как по-корейски: «${it.ru}»${how}?`, opts: [it.ko, ...bad], a: 0, why: `${it.ko} — ${it.ru}` }
  })
  const second: KguTask[] = shuffled(order, rnd).map((it, i): ChooseTask | TypeTask => {
    const w = [...byK.values()].find(d => d.n === it.n)
    const ru = w ? STUDY_TRANSLATIONS[w.s] : undefined
    if (it.plain && w && ru && w.s.includes(w.k) && w.s.split(w.k).length === 2) {
      return { k: 'choose', label: 'Слово урока: вставь слово', q: `${w.s.replace(w.k, '___')} — ${ru}`, opts: [w.k, ...others(it).slice(0, 3).map(x => x.ko)], a: 0, why: `Правильно: ${w.s} (${ru})` }
    }
    if (it.plain || it.label) return { k: 'type', label: 'Слово урока: впиши', q: `Напиши по-корейски: «${it.ru}»${it.label ? ` ${it.label}` : ''}`, a: [it.ko], hint: `начинается с «${it.ko[0]}»`, why: `${it.ko} — ${it.ru}` }
    const rest = others(it)
    return i % 2
      ? { k: 'choose', label: 'Слово урока: перевод', q: `${it.ko} — это…`, opts: [it.ru, ...rest.slice(0, 3).map(x => x.ru)], a: 0, why: `${it.ko} — ${it.ru}` }
      : { k: 'choose', label: 'Слово урока: по-корейски', q: `Как по-корейски: «${it.ru}»?`, opts: [it.ko, ...rest.slice(0, 3).map(x => x.ko)], a: 0, why: `${it.ko} — ${it.ru}` }
  })
  const pairsOf = (xs: LessonItem[]): MatchTask => ({ k: 'match', q: 'Слова урока: соедини перевод с корейским', pairs: xs.map(x => [x.ru, x.ko] as [string, string]), why: 'Все пункты из набора этого урока.' })
  const matchSets = [order.slice(0, 5), order.slice(5, 10)].filter(c => c.length === 5)
  const matches: MatchTask[] = matchSets.map(pairsOf)
  const total = Math.min(WORD_TASKS_MAX, Math.max(WORD_TASKS_MIN, matches.length + first.length + 3 + Math.floor(rnd() * 5)))
  // третий проход, если до минимума не хватает: каждый пункт ещё раз в другую сторону
  const third: KguTask[] = shuffled(order, rnd).map((it, i): ChooseTask => {
    const rest = others(it)
    return i % 2
      ? { k: 'choose', label: 'Слово урока: перевод', q: `${it.ko} — это…`, opts: [it.ru, ...rest.slice(0, 3).map(x => x.ru)], a: 0, why: `${it.ko} — ${it.ru}` }
      : { k: 'choose', label: 'Слово урока: по-корейски', q: `Как по-корейски: «${it.ru}»${it.label ? ` ${it.label}` : ''}?`, opts: [it.ko, ...(it.wrong ? [it.wrong, ...rest.slice(0, 2).map(x => x.ko)] : rest.slice(0, 3).map(x => x.ko))], a: 0, why: `${it.ko} — ${it.ru}` }
  })
  const seenQ = new Set<string>()
  const distinct = [...first, ...second, ...third].filter(t => {
    const q = t.k === 'choose' || t.k === 'type' ? t.q : ''
    return !q || (seenQ.has(q) ? false : (seenQ.add(q), true))
  })
  const body = distinct.slice(0, Math.max(0, total - matches.length))
  const half = Math.floor(body.length / 2)
  return [...(matches[0] ? [matches[0]] : []), ...body.slice(0, half), ...(matches[1] ? [matches[1]] : []), ...body.slice(half)]
}

/**
 * Таблицы для уроков, у которых своих таблиц в карточке нет: у частиц с выбором по последнему звуку «как выбрать»
 * (с примерами из набора урока), у всех остальных сетка «перевод → по-корейски» из первых 12 пунктов набора.
 */
export function autoTables(card: string, items: LessonItem[]): KguTable[] {
  const prof = PROFILES[card]
  if (!prof || !items.length) return []
  const out: KguTable[] = []
  if (typeof prof.attach === 'string') {
    const { pair } = ALLOMORPH[prof.attach]
    const ends = (it: LessonItem, i: number) => (it.wrong ? it.ko.endsWith(pair[i]!) : false)
    const sample = (i: number) => items.filter(it => ends(it, i)).slice(0, 3).map(it => it.ko).join(' · ')
    out.push({
      title: 'Какую форму выбрать',
      head: ['Слово кончается на', 'Форма', 'Примеры'],
      rows: [['согласный (есть 받침)', pair[0], sample(0)], ['гласный (нет 받침)', pair[1], sample(1)]].filter(r => r[2]),
      note: 'Смотри на последний звук слова, а не на его значение.',
    })
  }
  out.push({ title: 'Слова урока: перевод и по-корейски', head: ['Перевод', 'По-корейски'], rows: items.slice(0, 12).map(it => [it.ru, it.ko]) })
  return out
}
