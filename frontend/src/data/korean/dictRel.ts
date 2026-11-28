/** Связи между словами в большом словаре (из официальной выгрузки 한국어기초사전): код → подпись по-русски; порядок = порядок показа. */
export const REL_LABELS: [code: string, label: string][] = [
  ['syn', 'Синонимы'],
  ['ant', 'Антонимы'],
  ['see', 'См. также'],
  ['hon', 'Вежливая форма'],
  ['low', 'Сниженная форма'],
  ['short', 'Сокращение'],
  ['full', 'Полная форма'],
  ['big', 'Усиленная форма'],
  ['small', 'Ослабленная форма'],
  ['hard', 'Резкая форма'],
  ['soft', 'Мягкая форма'],
]

/** Связи значения в порядке показа; неизвестные коды и пустые списки пропускаются. */
export function relRows(rel: Record<string, string[]> | undefined): { label: string; words: string[] }[] {
  if (!rel) return []
  return REL_LABELS.flatMap(([code, label]) => (rel[code]?.length ? [{ label, words: rel[code]! }] : []))
}
