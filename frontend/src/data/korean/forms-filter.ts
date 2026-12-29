import { CONJUGATIONS, negFor, type Conjugation } from './conjugation'
import { TENSES } from './tenses'
import { D } from './words'
import { norm } from './render'

// В играх остаётся учебный набор. Справочник дополнительно показывает все формы словаря.
const adjectives = new Set([
  '답답하다', '시원하다', '느리다', '덥다', '많다', '멀다', '좋다', '지루하다', '피곤하다',
  '바쁘다', '작다', '크다', '깨끗하다', '맛없다', '맛있다', '비싸다', '싸다', '재미없다',
  '재미있다', '친절하다', '길다', '나쁘다', '높다', '따뜻하다', '배고프다', '빠르다', '아프다',
  '예쁘다', '적다', '조용하다', '춥다', '행복하다', '미안하다', '넓다', '짧다', '맑다',
  '흐리다', '싫다', '가깝다', '멋있다', '힘들다', '어렵다', '쉽다', '즐겁다', '반갑다',
  '슬프다', '알맞다', '같다', '고프다', '무섭다', '귀엽다', '아니다', '약하다', '편하다',
  '불편하다', '똑똑하다', '편리하다', '특별하다', '다양하다', '신선하다', '유명하다', '필요하다', '익숙하다',
  '괜찮다', '싶다', '오래되다', '심심하다', '어떻다', '맵다', '무겁다', '가볍다',
])
const noShortNeg = new Set(['싶다', '어떻다', '아니다', '잘하다', '알맞다', '같다', '미안하다', '반갑다', '실례하다', '오래되다'])
const training = new Set(CONJUGATIONS.map(c => c.k))
export const DICTIONARY_FORMS: Conjugation[] = [...CONJUGATIONS]
for (const { k, r, t } of D) {
  const entry = TENSES[k]
  // Именная связка 이다 остаётся в основной таблице слов.
  if (!entry || training.has(k) || k === '이다') continue
  const [present, past, future] = entry.f
  const kind = adjectives.has(k) ? 'adj' : 'verb'
  const neg = noShortNeg.has(k) ? '' : kind === 'adj' || ['답하다', '정하다'].includes(k) ? `안 ${present}` : negFor(k, present)
  DICTIONARY_FORMS.push({ k, r, t, kind, present, past, future, neg })
}

export type FormsKind = '' | 'verb' | 'adj'

/** Строки таблицы форм: по виду (глаголы, прилагательные) и по запросу (слово, перевод, чтение, форма настоящего). Общая для страницы форм и вкладок «Слов». */
export function filterConjugations(kind: FormsKind, query: string): Conjugation[] {
  const s = norm(query)
  const raw = query.trim()
  return DICTIONARY_FORMS.filter(c => (!kind || c.kind === kind) && (!s || c.k.includes(raw) || norm(c.t).includes(s) || norm(c.r).includes(s) || [c.present, c.past, c.future, c.neg].some(f => f?.includes(raw))))
}
