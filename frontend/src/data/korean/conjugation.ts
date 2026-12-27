import { ADJECTIVES, VERBS, type TWord } from './forms'
import { TENSES } from './tenses'

export interface Conjugation {
  /** будущее с -(으)ㄹ 거예요: из `tenses.ts` (там и прилагательные, и ㄷ / ㅂ-слова), иначе по правилу `futureForm` (только глаголы) */
  future?: string
  k: string
  r: string
  t: string
  kind: 'verb' | 'adj'
  /** вежливое настоящее */
  present: string
  past: string
  /** отрицание с 안; у 있다 и 없다 пара 없어요 / 있어요; пустая строка там, где «안 + форма» не говорят (모르다, 재미없다, 맛없다) */
  neg: string
}

/** Отрицание не «안 + форма»: у 있다 и 없다 свои слова-противоположности (있다 → 없어요, 없다 → 있어요) */
const NEG_OWN: Record<string, string> = { 있다: '없어요', 없다: '있어요' }
/** «안 몰라요», «안 재미없어요», «안 맛없어요» так не говорят, а форма с -지 않아요 ещё не пройдена: отрицания в таблице нет */
const NEG_NONE = new Set(['모르다', '재미없다', '맛없다'])

/** Отрицание слова таблицы форм: обычное с «안», своя пара (있다, 없다) или пустая строка (нет такой формы) */
export function negFor(k: string, present: string): string {
  if (NEG_NONE.has(k)) return ''
  return NEG_OWN[k] ?? negate(k, present)
}

/** Отрицание этого слова строится как «안 + форма» (для заданий на правило «안»: у 있다, 없다, 모르다и др. оно другое или его нет) */
export const hasAn = (c: Conjugation): boolean => /(^| )안 /.test(c.neg)

/** Глаголы на 하다, где 하다 не отдельное слово: отрицание ставится перед самим глаголом («안 좋아해요»), а не после существительного. */
const WHOLE = new Set(['좋아하다', '싫어하다'])

/** Отрицание с «안»: 가다 → 안 가요; существительное + 하다 → существительное + 안 해요 (공부하다 → 공부 안 해요). */
export function negate(k: string, present: string): string {
  if (ADJECTIVES.some(a => a.k === k)) return `안 ${present}`
  if (k.endsWith('하다') && k.length > 2 && !WHOLE.has(k)) return `${k.slice(0, -2)} 안 해요`
  return `안 ${present}`
}

/** Глаголы, у которых перед ㄹ / 을 меняется основа (ㄷ, ㅂ): их будущее пока не показываем, чтобы не научить неправильной форме. */
const FUTURE_IRREGULAR = new Set(['듣다', '걷다', '묻다', '돕다', '눕다', '굽다', '짓다', '낫다', '붓다', '긋다', '덥다', '춥다', '맵다', '쉽다', '어렵다', '귀엽다', '무섭다', '무겁다', '가볍다', '가깝다', '즐겁다', '반갑다', '뵙다', '어떻다'])

/**
 * Будущее с -(으)ㄹ 거예요: основа без ㄷ / ㅂ-изменений + ㄹ после гласной (가 → 갈), + 을 после 받침 (먹 → 먹을), основа на ㄹ без добавки (살 → 살).
 * Возвращает null для не-глаголов и для глаголов с изменением основы.
 */
export function futureForm(k: string): string | null {
  if (!k.endsWith('다') || k.length < 2 || FUTURE_IRREGULAR.has(k)) return null
  const stem = k.slice(0, -1)
  const code = stem.charCodeAt(stem.length - 1) - 0xac00
  if (code < 0 || code > 11171) return null
  const jong = code % 28
  if (jong === 8) return `${stem} 거예요` // 살다, 만들다: основа на ㄹ
  if (jong !== 0) return `${stem}을 거예요`
  return `${stem.slice(0, -1)}${String.fromCharCode(0xac00 + code + 8)} 거예요` // 가 + ㄹ → 갈
}

const conj = (w: TWord, kind: Conjugation['kind']): Conjugation | null =>
  w.form && w.past
    ? { k: w.k, r: w.r, t: w.t, kind, present: w.form, past: w.past, neg: negFor(w.k, w.form), future: TENSES[w.k]?.f[2] ?? (kind === 'verb' ? futureForm(w.k) ?? undefined : undefined) }
    : null

/** Все глаголы и прилагательные с тремя формами. */
export const CONJUGATIONS: Conjugation[] = [
  ...VERBS.map(w => conj(w, 'verb')),
  ...ADJECTIVES.map(w => conj(w, 'adj')),
].filter((c): c is Conjugation => !!c)
