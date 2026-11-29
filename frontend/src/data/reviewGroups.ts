import { CATN } from '@/data/korean/words'
import { STUDY } from '@/data/korean/study'
import { PAIR_SETS, SETS, pool } from '@/data/korean/trainer'

// Группы страницы «Повторение»: те же, что в «Найди пару» (все слова, темы словаря, наборы по грамматике, предложения).
export interface GroupCard {
  id: string
  name: string
  /** слов (или пар) в группе */
  n: number
}

/** Слова группы: `all` — все слова для заданий, тема словаря — её слова, остальное — наборы из `trainer.ts`. */
export function groupWords(id: string): { k: string }[] {
  if (id === 'all') return STUDY
  if (id in CATN) return STUDY.filter(d => d.c.includes(id))
  return pool(id)
}

/** Очки слов есть только у слов; у предложений («Предложение ↔ перевод», «Слово ↔ пример», вопросительные предложения) их нет. */
export const hasStats = (id: string) => id !== 'qsent' && !PAIR_SETS.some(s => s.id === id)

/** Корейский знак на плитке группы (украшение, как на карточках «Повторения»): две буквы, чтобы влезало. */
const GLYPH: Record<string, string> = {
  all: '말', 'Люди': '사람', 'природа': '자연', 'окружение': '주변', 'еда': '음식', 'место': '장소', 'животные': '동물', 'одежда': '옷', 'событие': '일', 'тело': '몸',
  'наречие': '동', 'эмоции': '마음', 'время': '시간', verbs: '동사', adjectives: '형용사', qwords: '뭐', qsent: '질문', sent: '문장', example: '예문',
}
export const glyphOf = (id: string) => GLYPH[id] ?? '말'

export const GROUP_LISTS: { title: string; items: GroupCard[] }[] = [
  { title: 'Слова', items: [{ id: 'all', name: 'Все слова', n: groupWords('all').length }, ...Object.entries(CATN).map(([c, name]) => ({ id: c, name, n: groupWords(c).length }))] },
  { title: 'Грамматика', items: SETS.map(x => ({ id: x.id, name: x.title, n: pool(x.id).length })) },
  { title: 'Предложения', items: PAIR_SETS.map(x => ({ id: x.id, name: x.title, n: pool(x.id).length })) },
]
