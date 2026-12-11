import { G } from '@/data/korean/grammar'
import { bookKey, plain } from '@/lib/grammarView'
import { cleanTag } from '@/lib/tags'

/** Тег одной пройденной грамматики: нажимается на странице массовой загрузки картинок (`/upload`). */
export interface GrammarTag {
  /** id карточки в `grammar.ts` */
  id: string
  /** значение тега (по правилам `cleanTag`: без «#», строчные, слова через дефис) */
  tag: string
  /** название карточки без разметки: «은 / 는» */
  ko: string
  ru: string
}

/** Тег из названия карточки: русские пояснения в скобках и после двоеточия отброшены («에 (когда): в пятницу» → «에»), остальное по правилам тегов. */
export const grammarTagOf = (ko: string) => cleanTag(plain(ko).replace(/\s*\([^)]*[а-яё][^)]*\)/gi, '').replace(/:.*$/, ''))

/** Пройденная грамматика (карточки `st: 'ok'`) в порядке книги, у каждой свой тег; повторы тегов (две карточки на одну тему) убраны. */
export function passedGrammarTags(): GrammarTag[] {
  const out = new Map<string, GrammarTag>()
  const passed = G.filter(g => g.st === 'ok').sort((a, b) => bookKey(a) - bookKey(b))
  for (const g of passed) {
    const tag = grammarTagOf(g.ko)
    if (tag && !out.has(tag)) out.set(tag, { id: g.id, tag, ko: plain(g.ko), ru: g.ru })
  }
  return [...out.values()]
}
