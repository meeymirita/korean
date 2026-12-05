/**
 * Окна слов на странице «Слова»: нажатие на слово или предложение открывает окно по центру,
 * нажатие на слово или правило внутри окна открывает ещё одно справа, ничего не закрывается.
 */
export interface WordWin {
  /** уникальный ключ окна (для анимации и прокрутки) */
  id: number
  /** слово словаря или карточка правила (частица, окончание, связка) */
  kind: 'word' | 'rule'
  /** номер слова в словаре (`Word.n`), у правила 0 */
  n: number
  /** id карточки грамматики (`G`), у слова пустая строка */
  g: string
  /** из какого окна открыли это (подпись «из …»), если то окно ещё открыто */
  from?: number
  /** какое время показано (0 настоящее, 1 прошедшее, 2 будущее), у правила не нужно */
  tense: number
}

/** Окна сами не закрываются: новое встаёт справа от всех. Предел нужен только чтобы страница не тормозила, тогда уходит самое левое. */
export const MAX_WINDOWS = 20

export function useWordWindows() {
  // состояние запроса, а не переменная модуля: на сервере она общая для всех посетителей
  const wins = useState<WordWin[]>('word_wins', () => [])
  const seq = useState<number>('word_wins_seq', () => 0)
  /** какое окно открыли или повторно нажали последним: к нему плавно переезжает ряд (`n` растёт, чтобы сработало и на то же окно) */
  const focus = useState<{ id: number; n: number; fresh: boolean }>('word_wins_focus', () => ({ id: 0, n: 0, fresh: false }))

  /**
   * Открыть окно. Без `after` окна начинаются заново (нажали в списке). С `after` (нажали внутри окна) новое окно встаёт
   * справа от всех открытых, ничего не закрывается. Слово или правило, которое уже открыто, не дублируется:
   * к нему переезжает ряд (у слова ещё переключается время).
   */
  function place(make: Omit<WordWin, 'id' | 'from'>, after?: number) {
    const base = after === undefined ? [] : wins.value
    const same = base.find(w => w.kind === make.kind && w.n === make.n && w.g === make.g)
    let id: number
    if (same) {
      id = same.id
      if (same.tense !== make.tense && make.kind === 'word') wins.value = wins.value.map(w => (w.id === id ? { ...w, tense: make.tense } : w))
    } else {
      id = ++seq.value
      const from = after !== undefined && base.some(w => w.id === after) ? after : undefined
      wins.value = [...base, { id, from, ...make }].slice(-MAX_WINDOWS)
    }
    focus.value = { id, n: focus.value.n + 1, fresh: !same }
    return id
  }
  const open = (n: number, opts: { after?: number; tense?: number } = {}) => place({ kind: 'word', n, g: '', tense: opts.tense ?? 0 }, opts.after)
  const openRule = (g: string, opts: { after?: number } = {}) => place({ kind: 'rule', n: 0, g, tense: 0 }, opts.after)
  /** Закрыть только это окно. */
  const close = (id: number) => (wins.value = wins.value.filter(w => w.id !== id))
  const closeLast = () => (wins.value = wins.value.slice(0, -1))
  const closeAll = () => (wins.value = [])
  const setTense = (id: number, tense: number) => (wins.value = wins.value.map(w => (w.id === id ? { ...w, tense } : w)))

  return { wins, focus, open, openRule, close, closeLast, closeAll, setTense }
}
