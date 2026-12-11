/** Переставить `id` до или после `overId`. */
export function moveId(ids: string[], id: string, overId: string, after: boolean): string[] {
  const a = ids.filter(x => x !== id)
  const i = a.indexOf(overId)
  if (i < 0) return ids
  a.splice(after ? i + 1 : i, 0, id)
  return a
}
