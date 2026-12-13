import { CONJUGATIONS, type Conjugation } from './conjugation'
import { norm } from './render'

export type FormsKind = '' | 'verb' | 'adj'

/** Строки таблицы форм: по виду (глаголы, прилагательные) и по запросу (слово, перевод, чтение, форма настоящего). Общая для страницы форм и вкладок «Слов». */
export function filterConjugations(kind: FormsKind, query: string): Conjugation[] {
  const s = norm(query)
  const raw = query.trim()
  return CONJUGATIONS.filter(c => (!kind || c.kind === kind) && (!s || c.k.includes(raw) || norm(c.t).includes(s) || norm(c.r).includes(s) || c.present.includes(raw)))
}
