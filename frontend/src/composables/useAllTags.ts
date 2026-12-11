import { computed } from 'vue'
import { useImagesStore } from '@/stores/images'
import { useNotesStore } from '@/stores/notes'
import { usePlansStore } from '@/stores/plans'
import { passedGrammarTags } from '@/lib/grammarTags'

/** Общий набор тегов заметок, картинок и записей календаря: из него предлагаются подсказки при вводе и чипы для фильтра. Частые сверху. `grammar`: пройденная грамматика идёт впереди всех (для картинок). */
export function useAllTags(grammar = false) {
  const notes = useNotesStore()
  const images = useImagesStore()
  const plans = usePlansStore()
  const passed = grammar ? passedGrammarTags().map(t => t.tag) : []
  return computed(() => {
    const all = new Map<string, number>()
    for (const m of [notes.tagCounts, images.tagCounts, plans.tagCounts]) for (const [t, n] of m) all.set(t, (all.get(t) ?? 0) + n)
    const rest = [...all].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru')).map(([t]) => t)
    return passed.length ? [...new Set([...passed, ...rest])] : rest
  })
}
