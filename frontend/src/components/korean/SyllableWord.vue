<script setup lang="ts">
import { computed } from 'vue'
import { useWordWindows } from '@/composables/useWordWindows'
import { parseSylWord } from '@/data/korean/root-syllables'
import { wordByK } from '@/data/korean/word-segment'

/**
 * Слово в листе «Корневые слоги»: слог выделен цветом, под словом перевод из словаря.
 * Слово из словаря нажимается и открывает окно слова; «+слова» (их нет в словаре сайта) показаны пунктиром.
 * `print`: в печатной копии без нажатия.
 */
const props = defineProps<{ entry: string; hl?: string; print?: boolean }>()
const { open } = useWordWindows()

const info = computed(() => {
  const p = parseSylWord(props.entry)
  const d = p.extra ? undefined : wordByK(p.k)
  return {
    k: p.k,
    n: d?.n,
    extra: p.extra,
    reading: d?.r ?? '',
    ru: p.extra ? p.note : d ? d.t.split(/ →| \(/)[0]!.trim() : '',
    note: p.extra ? '' : p.note,
  }
})
/** слово по кускам: кусок со слогом выделяется */
const pieces = computed(() => {
  const s = (props.hl ?? '').replace(/^-/, '')
  const k = info.value.k
  if (!s || !/[가-힣]/.test(s) || !k.includes(s)) return [{ t: k, hit: false }]
  const out: { t: string; hit: boolean }[] = []
  k.split(s).forEach((part, i) => {
    if (i) out.push({ t: s, hit: true })
    if (part) out.push({ t: part, hit: false })
  })
  return out
})
const clickable = computed(() => !props.print && info.value.n !== undefined)
</script>

<template>
  <component
    :is="clickable ? 'button' : 'span'"
    class="rsyl-w"
    :class="{ ext: info.extra, btn: clickable }"
    :type="clickable ? 'button' : undefined"
    :title="clickable ? `${info.reading} — открыть слово` : info.extra ? 'Слова пока нет в словаре сайта' : undefined"
    @click="clickable && open(info.n!)"
  >
    <span class="rsyl-ko"><template v-for="(p, i) in pieces" :key="i"><b v-if="p.hit">{{ p.t }}</b><template v-else>{{ p.t }}</template></template></span>
    <small v-if="info.ru" class="rsyl-ru">{{ info.ru }}</small>
    <small v-if="info.note" class="rsyl-note">{{ info.note }}</small>
  </component>
</template>
