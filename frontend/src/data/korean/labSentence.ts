import { CONJUGATIONS, negate, type Conjugation } from './conjugation'
import { hasBatchim } from './lab'

/**
 * Конструктор предложений мастерской (`/korean/lab`, вкладка «Конструктор»).
 * Порядок как в корейском: время, подлежащее, «с кем», затем одно или несколько действий (место, объект, глагол), у последнего глагола время и «не».
 * Слова только из словаря (`STUDY`), частицы и формы только пройденные. Что с чем сочетается, решают данные ниже: объекты и места берутся из списков глагола,
 * несовпадение частицы (с 가다 нужна 에, а с 먹다 нужна 에서) не запрещается, а подсвечивается предупреждением. Русский перевод строится по тем же данным («я» без рода).
 */

/* ---------- частицы ---------- */

export interface Particle {
  id: string
  /** после согласной / после гласной (у частиц без пары одинаково) */
  c: string
  v: string
  ru: string
  /** id карточки грамматики */
  card: string
  /** что частица заменяет (для 도 и 만) */
  replaces?: string
}
export const PARTICLES: Particle[] = [
  { id: 'topic', c: '은', v: '는', ru: 'тема: «а что касается…»', card: 'eun' },
  { id: 'subj', c: '이', v: '가', ru: 'подлежащее: «именно кто»', card: 'iga' },
  { id: 'obj', c: '을', v: '를', ru: 'прямое дополнение: «что»', card: 'eul' },
  { id: 'to', c: '에', v: '에', ru: 'куда (место-цель)', card: 'gada' },
  { id: 'at', c: '에서', v: '에서', ru: 'где происходит действие', card: 'eseo' },
  { id: 'too', c: '도', v: '도', ru: 'тоже', card: 'too_do', replaces: 'заменяет частицу (은/는, 이/가, 을/를)' },
  { id: 'only', c: '만', v: '만', ru: 'только', card: 'man', replaces: 'заменяет частицу (은/는, 이/가, 을/를)' },
  { id: 'wa', c: '과', v: '와', ru: 'с (кем)', card: 'wagwa_my' },
  { id: 'hago', c: '하고', v: '하고', ru: 'с (кем), разговорнее', card: 'hago' },
]
const P = (id: string) => PARTICLES.find(p => p.id === id)!
export const SUBJ_PARTICLES = ['topic', 'subj', 'too', 'only'].map(P)
export const OBJ_PARTICLES = ['obj', 'too', 'only'].map(P)
export const PLACE_PARTICLES = ['to', 'at'].map(P)
export const MATE_PARTICLES = ['wa', 'hago'].map(P)
/** подпись частицы в списке */
export const particleLabel = (p: Particle) => `${p.c === p.v ? p.c : `${p.c} / ${p.v}`} · ${p.ru}`

export interface Attached {
  text: string
  particle: string
  why: string
}
/** Присоединяет частицу к слову по правилу 받침 (у 저 с 이/가 своя форма 제가). */
export function attach(noun: string, p: Particle): Attached {
  const extra = p.replaces ? `; ${p.replaces}` : ''
  if (p.c === p.v) return { text: noun + p.c, particle: p.c, why: `у ${p.c} одна форма, 받침 не важна${extra}` }
  if (noun === '저' && p.id === 'subj') return { text: '제가', particle: '가', why: '저 + 가 даёт особую форму 제가 (запомнить как есть)' }
  const b = hasBatchim(noun)
  const particle = b ? p.c : p.v
  return { text: noun + particle, particle, why: b ? `есть 받침 → ${p.c}` : `нет 받침 → ${p.v}` }
}

/* ---------- слова ---------- */

export interface Person {
  k: string
  ru: string
  /** m / f / x (неизвестно): для прошедшего времени по-русски */
  g: 'm' | 'f' | 'x'
  /** «с кем»: творительный с предлогом */
  ins: string
}
export const PERSONS: Person[] = [
  { k: '저', ru: 'я', g: 'x', ins: '' },
  { k: '친구', ru: 'друг', g: 'm', ins: 'с другом' },
  { k: '학생', ru: 'ученик', g: 'm', ins: 'с учеником' },
  { k: '선생님', ru: 'учитель', g: 'm', ins: 'с учителем' },
  { k: '엄마', ru: 'мама', g: 'f', ins: 'с мамой' },
  { k: '아빠', ru: 'папа', g: 'm', ins: 'с папой' },
  { k: '동생', ru: 'младший брат (сестра)', g: 'x', ins: 'с младшим братом (сестрой)' },
]
export const MATES = PERSONS.filter(p => p.k !== '저')

export interface Place {
  k: string
  ru: string
  /** куда (на вопрос «куда?») и где */
  dir: string
  loc: string
}
export const PLACES: Place[] = [
  { k: '학교', ru: 'школа', dir: 'в школу', loc: 'в школе' },
  { k: '집', ru: 'дом', dir: 'домой', loc: 'дома' },
  { k: '카페', ru: 'кафе', dir: 'в кафе', loc: 'в кафе' },
  { k: '커피숍', ru: 'кофейня', dir: 'в кофейню', loc: 'в кофейне' },
  { k: '도서관', ru: 'библиотека', dir: 'в библиотеку', loc: 'в библиотеке' },
  { k: '공원', ru: 'парк', dir: 'в парк', loc: 'в парке' },
  { k: '병원', ru: 'больница', dir: 'в больницу', loc: 'в больнице' },
  { k: '은행', ru: 'банк', dir: 'в банк', loc: 'в банке' },
  { k: '식당', ru: 'ресторан, столовая', dir: 'в ресторан', loc: 'в ресторане' },
  { k: '마트', ru: 'супермаркет', dir: 'в супермаркет', loc: 'в супермаркете' },
  { k: '시장', ru: 'рынок', dir: 'на рынок', loc: 'на рынке' },
  { k: '회사', ru: 'компания, офис', dir: 'в офис', loc: 'в офисе' },
  { k: '영화관', ru: 'кинотеатр', dir: 'в кинотеатр', loc: 'в кинотеатре' },
  { k: '가게', ru: 'магазин', dir: 'в магазин', loc: 'в магазине' },
  { k: '서울', ru: 'Сеул', dir: 'в Сеул', loc: 'в Сеуле' },
  { k: '한국', ru: 'Корея', dir: 'в Корею', loc: 'в Корее' },
]

export interface Thing {
  k: string
  ru: string
  /** винительный */
  acc: string
}
export const THINGS: Thing[] = [
  { k: '밥', ru: 'рис, еда', acc: 'рис' },
  { k: '빵', ru: 'хлеб', acc: 'хлеб' },
  { k: '라면', ru: 'рамен', acc: 'рамен' },
  { k: '김치', ru: 'кимчи', acc: 'кимчи' },
  { k: '사과', ru: 'яблоко', acc: 'яблоко' },
  { k: '과일', ru: 'фрукты', acc: 'фрукты' },
  { k: '커피', ru: 'кофе', acc: 'кофе' },
  { k: '물', ru: 'вода', acc: 'воду' },
  { k: '우유', ru: 'молоко', acc: 'молоко' },
  { k: '차', ru: 'чай', acc: 'чай' },
  { k: '주스', ru: 'сок', acc: 'сок' },
  { k: '책', ru: 'книга', acc: 'книгу' },
  { k: '신문', ru: 'газета', acc: 'газету' },
  { k: '편지', ru: 'письмо', acc: 'письмо' },
  { k: '영화', ru: 'фильм', acc: 'фильм' },
  { k: '음악', ru: 'музыка', acc: 'музыку' },
  { k: '한국어', ru: 'корейский язык', acc: 'корейский язык' },
  { k: '숙제', ru: 'домашнее задание', acc: 'домашнее задание' },
]

export type Tense = 'present' | 'past' | 'future'
export const TENSES: { id: Tense; label: string }[] = [
  { id: 'present', label: 'Сейчас' },
  { id: 'past', label: 'Прошедшее' },
  { id: 'future', label: 'Будущее' },
]
const ALL_TENSES: Tense[] = ['present', 'past', 'future']

export interface TimeWord {
  k: string
  ru: string
  /** нужна ли частица 에 («в какое время»): 오늘, 어제, 내일, 지금 идут без неё */
  e: boolean
  tenses: Tense[]
}
export const TIMES: TimeWord[] = [
  { k: '오늘', ru: 'сегодня', e: false, tenses: ALL_TENSES },
  { k: '어제', ru: 'вчера', e: false, tenses: ['past'] },
  { k: '내일', ru: 'завтра', e: false, tenses: ['present', 'future'] },
  { k: '지금', ru: 'сейчас', e: false, tenses: ['present'] },
  { k: '아침', ru: 'утром', e: true, tenses: ALL_TENSES },
  { k: '저녁', ru: 'вечером', e: true, tenses: ALL_TENSES },
  { k: '주말', ru: 'на выходных', e: true, tenses: ALL_TENSES },
]

/* ---------- глаголы ---------- */

/** русские формы: я / он (она), прошедшее м. и ж., будущее; tail идёт после формы (занимаюсь спортом) */
interface Ru {
  inf: string
  p1: string
  p3: string
  pm: string
  pf: string
  f1?: string
  f3?: string
  tail?: string
}
export interface Verb {
  k: string
  /** с 에 (куда) или с 에서 (где делается); null: места нет */
  place: 'to' | 'at' | null
  placeReq?: boolean
  /** где это делают (если не любое место из списка) */
  where?: string[]
  /** какие слова ставятся в дополнение */
  objs: string[]
  objReq?: boolean
  /** можно ли «с кем» (친구하고 가요) */
  mate?: boolean
  ru: Ru
  /** другие русские формы, когда есть дополнение (공부하다: занимаюсь → изучаю) */
  ruObj?: Ru
  /** как по-русски выглядит дополнение у этого глагола, если не винительный */
  objRu?: Record<string, string>
}
const v = (inf: string, p1: string, p3: string, pm: string, pf: string, o: Partial<Ru> = {}): Ru => ({ inf, p1, p3, pm, pf, ...o })
const FOOD = ['밥', '빵', '라면', '김치', '사과', '과일']
const DRINK = ['커피', '물', '우유', '차', '주스']
export const VERBS: Verb[] = [
  { k: '가다', place: 'to', placeReq: true, objs: [], mate: true, ru: v('идти', 'иду', 'идёт', 'ходил', 'ходила', { f1: 'пойду', f3: 'пойдёт' }) },
  { k: '오다', place: 'to', placeReq: true, objs: [], mate: true, ru: v('приходить', 'прихожу', 'приходит', 'приходил', 'приходила', { f1: 'приду', f3: 'придёт' }) },
  { k: '먹다', place: 'at', where: ['집', '식당', '카페', '커피숍', '학교', '회사', '공원'], objs: FOOD, objReq: true, mate: true, ru: v('есть', 'ем', 'ест', 'ел', 'ела') },
  { k: '마시다', place: 'at', where: ['집', '카페', '커피숍', '식당', '학교', '회사', '공원'], objs: DRINK, objReq: true, mate: true, ru: v('пить', 'пью', 'пьёт', 'пил', 'пила') },
  { k: '보다', place: 'at', where: ['집', '영화관'], objs: ['영화'], objReq: true, mate: true, ru: v('смотреть', 'смотрю', 'смотрит', 'смотрел', 'смотрела') },
  { k: '읽다', place: 'at', where: ['집', '도서관', '카페', '커피숍', '학교', '공원'], objs: ['책', '신문', '편지'], objReq: true, mate: true, ru: v('читать', 'читаю', 'читает', 'читал', 'читала') },
  { k: '사다', place: 'at', where: ['가게', '마트', '시장'], objs: ['빵', '사과', '과일', '우유', '주스', '커피', '차', '책', '신문'], objReq: true, mate: true, ru: v('покупать', 'покупаю', 'покупает', 'покупал', 'покупала', { f1: 'куплю', f3: 'купит' }) },
  { k: '자다', place: 'at', where: ['집', '병원'], objs: [], ru: v('спать', 'сплю', 'спит', 'спал', 'спала') },
  { k: '만나다', place: 'at', where: ['카페', '커피숍', '식당', '공원', '학교', '도서관', '회사', '집'], objs: ['친구', '선생님', '엄마', '아빠', '동생'], objReq: true, ru: v('встречаться', 'встречаюсь', 'встречается', 'встречался', 'встречалась') },
  { k: '공부하다', place: 'at', where: ['학교', '도서관', '집', '카페', '커피숍'], objs: ['한국어'], mate: true, ru: v('заниматься', 'занимаюсь', 'занимается', 'занимался', 'занималась'), ruObj: v('изучать', 'изучаю', 'изучает', 'изучал', 'изучала') },
  { k: '일하다', place: 'at', where: ['회사', '가게', '식당', '은행', '병원', '마트', '시장', '학교', '집', '서울', '한국'], objs: [], mate: true, ru: v('работать', 'работаю', 'работает', 'работал', 'работала') },
  { k: '운동하다', place: 'at', where: ['공원', '학교', '집'], objs: [], mate: true, ru: v('заниматься', 'занимаюсь', 'занимается', 'занимался', 'занималась', { tail: ' спортом' }) },
  { k: '좋아하다', place: null, objs: ['커피', '차', '빵', '김치', '사과', '과일', '영화', '음악', '한국어'], objReq: true, ru: v('любить', 'люблю', 'любит', 'любил', 'любила') },
  { k: '말하다', place: 'at', where: ['학교', '집', '회사', '카페', '병원', '은행', '가게', '식당'], objs: ['한국어'], objRu: { 한국어: 'по-корейски' }, ru: v('говорить', 'говорю', 'говорит', 'говорил', 'говорила') },
  { k: '하다', place: 'at', where: ['집', '학교', '도서관', '카페'], objs: ['숙제'], objReq: true, ru: v('делать', 'делаю', 'делает', 'делал', 'делала') },
  { k: '쇼핑하다', place: 'at', where: ['시장', '마트', '가게'], objs: [], mate: true, ru: v('ходить', 'хожу', 'ходит', 'ходил', 'ходила', { tail: ' за покупками' }) },
  { k: '산책하다', place: 'at', where: ['공원', '학교', '시장'], objs: [], mate: true, ru: v('гулять', 'гуляю', 'гуляет', 'гулял', 'гуляла') },
  { k: '수영하다', place: null, objs: [], mate: true, ru: v('плавать', 'плаваю', 'плавает', 'плавал', 'плавала') },
  { k: '숙제하다', place: 'at', where: ['집', '학교', '도서관', '카페'], objs: [], mate: true, ru: v('делать', 'делаю', 'делает', 'делал', 'делала', { tail: ' домашнее задание' }) },
]
const VERB_BY = new Map(VERBS.map(x => [x.k, x]))
const CONJ = new Map<string, Conjugation>(CONJUGATIONS.filter(c => c.kind === 'verb').map(c => [c.k, c]))
export const conjOf = (k: string) => CONJ.get(k)!
export const verbOf = (k: string) => VERB_BY.get(k) ?? VERBS[0]!
const PERSON_BY = new Map(PERSONS.map(p => [p.k, p]))
const PLACE_BY = new Map(PLACES.map(p => [p.k, p]))
const THING_BY = new Map(THINGS.map(t => [t.k, t]))
const TIME_BY = new Map(TIMES.map(t => [t.k, t]))

/** Слова, которые можно ставить в дополнение глагола (вещи и, у 만나다, люди). */
/** Места, которые подходят глаголу по смыслу. */
export const placeChoices = (verb: string): Place[] => {
  const x = verbOf(verb)
  if (!x.place) return []
  return x.where ? x.where.map(k => PLACE_BY.get(k)!) : PLACES
}

export const objectChoices = (verb: string): { k: string; ru: string }[] =>
  verbOf(verb).objs.map(k => THING_BY.get(k) ?? PERSON_BY.get(k)!).filter(Boolean).map(x => ({ k: x.k, ru: x.ru }))

/* ---------- форма предложения ---------- */

export interface Clause {
  verb: string
  obj: string | null
  objP: 'obj' | 'too' | 'only'
  place: string | null
  placeP: 'to' | 'at'
}
export interface Spec {
  time: string | null
  subj: string | null
  subjP: 'topic' | 'subj' | 'too' | 'only'
  mate: string | null
  mateP: 'wa' | 'hago'
  clauses: Clause[]
  tense: Tense
  neg: boolean
}
export const MAX_CLAUSES = 3

/** Новое действие для глагола: место и дополнение подставляются по списку глагола. */
export function newClause(verb: string, from?: Partial<Clause>): Clause {
  const x = verbOf(verb)
  return {
    verb: x.k,
    obj: from?.obj ?? null,
    objP: from?.objP ?? 'obj',
    place: from?.place ?? null,
    placeP: x.place ?? 'at',
  }
}
export const START: Spec = {
  time: null,
  subj: '저',
  subjP: 'topic',
  mate: null,
  mateP: 'hago',
  clauses: [{ verb: '마시다', obj: '커피', objP: 'obj', place: '카페', placeP: 'at' }],
  tense: 'present',
  neg: false,
}

/** Допустимые времена глагола с этим словом времени (어제 только прошедшее, 내일 не прошедшее). */
export const tensesFor = (time: string | null): Tense[] => TIME_BY.get(time ?? '')?.tenses ?? ALL_TENSES

/** Приводит выбор к допустимому: лишнее убирается, обязательное подставляется. */
export function normalize(s: Spec): Spec {
  const out: Spec = { ...s, clauses: s.clauses.slice(0, MAX_CLAUSES).map(c => ({ ...c })) }
  if (!out.clauses.length) out.clauses = [newClause('가다')]
  if (out.time && !TIME_BY.has(out.time)) out.time = null
  if (out.subj && !PERSON_BY.has(out.subj)) out.subj = null
  const tenses = tensesFor(out.time)
  if (!tenses.includes(out.tense)) out.tense = tenses[0]!
  for (const c of out.clauses) {
    const x = verbOf(c.verb)
    c.verb = x.k
    if (!x.objs.length) c.obj = null
    else if (!c.obj || !x.objs.includes(c.obj)) c.obj = x.objReq ? x.objs[0]! : null
    if (c.obj && (c.obj === out.subj || c.obj === out.mate)) c.obj = x.objs.find(o => o !== out.subj && o !== out.mate) ?? (x.objReq ? x.objs[0]! : null)
    const spots = placeChoices(x.k)
    if (!spots.length || (c.place && !spots.some(p => p.k === c.place))) c.place = null
    if (spots.length && x.placeReq && !c.place) c.place = spots[0]!.k
  }
  const first = verbOf(out.clauses[0]!.verb)
  if (!first.mate || out.mate === out.subj || (out.mate && !PERSON_BY.has(out.mate))) out.mate = null
  return out
}

/** Что не сходится по смыслу (частица места не та, что нужна глаголу). */
export function warnings(s: Spec): string[] {
  const out: string[] = []
  for (const c of s.clauses) {
    const x = verbOf(c.verb)
    if (!c.place || !x.place || c.placeP === x.place) continue
    out.push(
      x.place === 'to'
        ? `С ${x.k} место это точка, куда идут: нужна 에, а не 에서 (${c.place}에 ${conjOf(x.k).present}).`
        : `С ${x.k} место это площадка, где действие происходит: нужна 에서, а не 에 (${c.place}에서 ${conjOf(x.k).present}).`,
    )
  }
  return out
}

/* ---------- корейская форма глагола ---------- */

/** Отрицание 안 у формы: 가요 → 안 가요; 공부해요 → 공부 안 해요 (у слов на 하다 «не» встаёт перед 하). */
function negated(k: string, form: string): string {
  const base = conjOf(k)
  const probe = negate(k, base.present) // «공부 안 해요» или «안 가요»
  if (probe.startsWith('안 ')) return `안 ${form}`
  const noun = probe.slice(0, probe.indexOf(' 안 '))
  return `${noun} 안 ${form.slice(noun.length)}`
}

/** Форма сказуемого в нужном времени (с «안», если нужно). */
export function verbForm(k: string, tense: Tense, neg: boolean): string {
  const c = conjOf(k)
  const form = tense === 'future' ? (c.future ?? c.present) : c[tense]
  return neg ? negated(k, form) : form
}

function tenseWhy(k: string, tense: Tense): string {
  const c = conjOf(k)
  const stem = k.slice(0, -1)
  if (tense === 'future') {
    const fut = c.future ?? ''
    const code = stem.charCodeAt(stem.length - 1) - 0xac00
    const jong = code >= 0 ? code % 28 : 0
    if (jong === 0) return `основа без 받침: к последнему слогу добавляется ㄹ (${stem}- → ${fut.split(' ')[0]}), потом 거예요`
    if (jong === 8) return `основа уже кончается на ㄹ: просто ${fut}`
    return `основа с 받침: ${stem}- + 을 거예요`
  }
  const form = c[tense]
  const ending = form.startsWith(stem) ? form.slice(stem.length) : ''
  return ending ? `основа ${stem}- + ${ending}` : `основа ${stem}- и окончание слились: ${stem}- → ${form}`
}

/* ---------- сборка ---------- */

export type Role = 'time' | 'subj' | 'mate' | 'place' | 'obj' | 'verb'
export interface Part {
  role: Role
  ko: string
  /** русская подсказка к слову */
  gl: string
}
export interface Step {
  text: string
  /** id карточки грамматики, которую можно открыть */
  card?: string
}
export interface Built {
  parts: Part[]
  sentence: string
  /** русский перевод; null, пока есть предупреждения */
  ru: string | null
  steps: Step[]
  warnings: string[]
}

/** «ходил» + «ходила» → «ходил(а)» (род неизвестен); «занимался» + «занималась» → «занимался(ась)». */
function both(m: string, f: string): string {
  let i = 0
  while (i < m.length && i < f.length && m[i] === f[i]) i++
  return `${m}(${f.slice(i)})`
}

function ruVerb(r: Ru, tense: Tense, person: 1 | 3, g: 'm' | 'f' | 'x', neg: boolean): string {
  let w: string
  if (tense === 'present') w = person === 1 ? r.p1 : r.p3
  else if (tense === 'past') w = g === 'm' ? r.pm : g === 'f' ? r.pf : both(r.pm, r.pf)
  else w = (person === 1 ? r.f1 : r.f3) ?? `${person === 1 ? 'буду' : 'будет'} ${r.inf}`
  return `${neg ? 'не ' : ''}${w}${r.tail ?? ''}`
}

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function build(spec: Spec): Built {
  const s = normalize(spec)
  const parts: Part[] = []
  const steps: Step[] = []
  const warn = warnings(s)
  const subject = s.subj ? PERSON_BY.get(s.subj)! : null
  const person: 1 | 3 = !subject || subject.k === '저' ? 1 : 3
  const gender = subject ? subject.g : 'x'

  const time = s.time ? TIME_BY.get(s.time)! : null
  if (time) {
    parts.push({ role: 'time', ko: time.e ? `${time.k}에` : time.k, gl: time.ru })
    steps.push(
      time.e
        ? { text: `${time.k} + 에: «когда?», у 에 одна форма (в 오늘, 어제, 내일, 지금 частица не нужна)`, card: 'when_e' }
        : { text: `${time.k}: слова 오늘, 어제, 내일, 지금 ставятся без 에` },
    )
  }
  if (subject) {
    const a = attach(subject.k, P(s.subjP))
    parts.push({ role: 'subj', ko: a.text, gl: subject.ru })
    steps.push({ text: `${subject.k} + ${a.particle}: ${a.why}`, card: P(s.subjP).card })
  }
  const mate = s.mate ? PERSON_BY.get(s.mate)! : null
  if (mate) {
    const a = attach(mate.k, P(s.mateP))
    parts.push({ role: 'mate', ko: a.text, gl: mate.ins })
    steps.push({ text: `${mate.k} + ${a.particle}: ${a.why}; «с кем» ставится перед действием`, card: P(s.mateP).card })
  }

  const last = s.clauses.length - 1
  const ruClauses: string[] = []
  s.clauses.forEach((c, i) => {
    const x = verbOf(c.verb)
    const ruForm = c.obj && x.ruObj ? x.ruObj : x.ru
    let ruObj = ''
    if (c.place) {
      const pl = PLACE_BY.get(c.place)!
      const a = attach(pl.k, P(c.placeP))
      parts.push({ role: 'place', ko: a.text, gl: c.placeP === 'to' ? pl.dir : pl.loc })
      steps.push({ text: `${pl.k} + ${a.particle}: ${a.why}`, card: P(c.placeP).card })
    }
    if (c.obj) {
      const thing = THING_BY.get(c.obj)
      const human = PERSON_BY.get(c.obj)
      const a = attach(c.obj, P(c.objP))
      const base = x.objRu?.[c.obj] ?? thing?.acc ?? human?.ins ?? c.obj
      ruObj = c.objP === 'too' ? `и ${base}` : c.objP === 'only' ? `только ${base}` : base
      parts.push({ role: 'obj', ko: a.text, gl: base })
      steps.push({ text: `${c.obj} + ${a.particle}: ${a.why}`, card: P(c.objP).card })
    }
    const cj = conjOf(x.k)
    let ko: string
    if (i < last) {
      const stem = x.k.slice(0, -1)
      ko = `${stem}고`
      steps.push({ text: `${x.k} → ${ko}: основа ${stem}- + 고 («и», время и «не» ставятся только у последнего глагола)`, card: 'next_go' })
    } else {
      ko = verbForm(x.k, s.tense, s.neg)
      steps.push({ text: `${x.k} → ${verbForm(x.k, s.tense, false)}: ${tenseWhy(x.k, s.tense)}`, card: s.tense === 'future' ? 'future_my' : s.tense === 'past' ? 'past' : 'ayo' })
      if (s.neg) steps.push({ text: `${verbForm(x.k, s.tense, false)} → ${ko}: «не» ставится перед глаголом${ko.startsWith('안 ') ? '' : ' (у слов на 하다 перед 하)'}`, card: 'an' })
    }
    parts.push({ role: 'verb', ko, gl: `${cj.t}${i < last ? ', затем' : ''}` })
    const place = c.place && c.placeP === x.place ? (c.placeP === 'to' ? PLACE_BY.get(c.place)!.dir : PLACE_BY.get(c.place)!.loc) : ''
    ruClauses.push([ruVerb(ruForm, s.tense, person, gender, i === last && s.neg), ruObj, place].filter(Boolean).join(' '))
  })

  // русская фраза: время, подлежащее, «с кем», действия через «и»
  const ruHead: string[] = []
  if (time) ruHead.push(time.ru)
  if (subject) ruHead.push(s.subjP === 'too' ? `${subject.ru} тоже` : s.subjP === 'only' ? `только ${subject.ru}` : subject.ru)
  if (mate) ruHead.push(mate.ins)
  const sentence = `${parts.map(p => p.ko).join(' ')}.`
  const ru = warn.length ? null : `${upper([...ruHead, ruClauses.join(' и ')].join(' '))}.`
  return { parts, sentence, ru, steps, warnings: warn }
}

/* ---------- случайное предложение ---------- */

/** Случайное верное предложение (rnd возвращает число от 0 до 1; в тестах подставляется своё). */
export function randomSpec(rnd: () => number = Math.random): Spec {
  const pick = <T>(a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))]!
  const clause = (): Clause => {
    const x = pick(VERBS)
    const c = newClause(x.k)
    if (x.objs.length && (x.objReq || rnd() < 0.5)) c.obj = pick(x.objs)
    if (x.place && (x.placeReq || rnd() < 0.6)) c.place = pick(placeChoices(x.k)).k
    if (c.obj && rnd() < 0.2) c.objP = pick(['too', 'only'] as const)
    return c
  }
  const clauses = [clause()]
  if (rnd() < 0.35) {
    let second = clause()
    for (let i = 0; i < 5 && second.verb === clauses[0]!.verb; i++) second = clause()
    clauses.push(second)
  }
  const time = rnd() < 0.6 ? pick(TIMES).k : null
  const tense = pick(tensesFor(time))
  const subj = rnd() < 0.1 ? null : pick(PERSONS).k
  const mate = rnd() < 0.3 ? pick(MATES).k : null
  return normalize({
    time,
    subj,
    subjP: rnd() < 0.15 ? 'too' : rnd() < 0.2 ? 'subj' : 'topic',
    mate,
    mateP: pick(['wa', 'hago'] as const),
    clauses,
    tense,
    neg: rnd() < 0.2,
  })
}
