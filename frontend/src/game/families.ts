/**
 * Правила-«семьи» для режима «Тексты по правилу» (`ptext`): какие частицы собираются в пропусках и какие карточки грамматики к ним относятся.
 * `g` это id карточек из `data/korean/grammar.ts` (их отдаёт разбор предложений в поле `g`), `marks` плитки банка.
 */
export interface RuleFamily {
  id: string
  name: string
  hint: string
  marks: string[]
  g: string[]
}

const BASE: RuleFamily[] = [
  { id: 'topic', name: '은 / 는', hint: 'частица темы: 은 после 받침, 는 без него', marks: ['은', '는'], g: ['eun'] },
  { id: 'subject', name: '이 / 가', hint: 'частица подлежащего: 이 после 받침, 가 без него', marks: ['이', '가'], g: ['iga'] },
  { id: 'object', name: '을 / 를', hint: 'частица объекта: 을 после 받침, 를 без него', marks: ['을', '를'], g: ['eul'] },
  { id: 'place', name: '에 / 에서', hint: '에: куда, где находишься, когда; 에서: где происходит действие', marks: ['에', '에서'], g: ['iss', 'gada', 'eseo', 'when_e'] },
  { id: 'and', name: '하고 / 와 / 과', hint: '«и», «с»: 하고 в любом случае, 와 без 받침, 과 с 받침', marks: ['하고', '와', '과'], g: ['hago'] },
  { id: 'too', name: '도', hint: '«тоже»: 도 стоит вместо 은/는, 이/가, 을/를, а после 에 / 에서 стоит 도 (에도, 에서도); 받침 на неё не влияет', marks: ['도'], g: ['too_do'] },
  { id: 'only', name: '만', hint: '«только»: 만 стоит после слова, а после 에 / 에서 стоит 만 (집에서만); 받침 на неё не влияет', marks: ['만'], g: ['man'] },
]

export const PFAMS: RuleFamily[] = [
  ...BASE,
  { id: 'all', name: 'Все вместе', hint: 'все шесть правил вперемешку', marks: [...new Set(BASE.flatMap(f => f.marks))], g: BASE.flatMap(f => f.g) },
]

/** Семья по id карточки грамматики (для кнопки «Текст по правилу» в окне карточки), у других карточек нет. */
export const famOfCard = (cardId: string): string | undefined => BASE.find(f => f.g.includes(cardId))?.id

/** Игра движка, которая тренирует именно это правило (кнопка «Игра по правилу» в окне карточки). */
export const gameOfCard = (cardId: string): string | undefined => ({ future_my: 'fut', man: 'only', ina: 'link', geona: 'link', next_go: 'link', pos: 'pos', next_sigan: 'clock', next_buteo: 'clock', an: 'small', deul: 'small', juse: 'small', je_ga: 'small', ui: 'small' } as Record<string, string>)[cardId]
