<script setup lang="ts">
import { computed } from 'vue'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { usePersisted } from '@/composables/usePersisted'
import { filterConjugations, type FormsKind } from '@/data/korean/forms-filter'
import { TENSES } from '@/data/korean/tenses'
import { negSentence } from '@/data/korean/forms-neg'
import { D } from '@/data/korean/words'
import { useWordWindows } from '@/composables/useWordWindows'

/**
 * Таблица «Слово в разных формах» без заголовка страницы. Сама по себе (страница `/korean/forms`) у неё свой поиск и вид «Все / Глаголы /
 * Прилагательные». Внутри «Слов» (`kind` и `query` заданы снаружи) показывает только таблицу: поиск и вид выбирает страница «Слова».
 */
const props = defineProps<{ kind?: FormsKind; query?: string }>()
const embedded = computed(() => props.kind !== undefined)
const ownKind = usePersisted<FormsKind>('forms_kind', '', v => v === '' || v === 'verb' || v === 'adj')
const ownQ = usePersisted('forms_q', '', v => typeof v === 'string')
const { open } = useGrammarModal()
const windows = useWordWindows()
/** Строка открывает окно разбора слова, как в таблице слов (кроме нажатия по ссылкам и кнопкам) */
const openWord = (e: MouseEvent, k: string) => {
  if ((e.target as HTMLElement).closest('button, a')) return
  const w = D.find(d => d.k === k)
  if (w) windows.open(w.n)
}

const rows = computed(() => (embedded.value ? filterConjugations(props.kind!, props.query ?? '') : filterConjugations(ownKind.value, ownQ.value)))
</script>

<template>
  <div class="forms-panel">
    <div v-if="!embedded" class="searchbar">
      <div class="sb">
        <input v-model="ownQ" type="text" autocomplete="off" placeholder="먹다, есть, мокта…" aria-label="Поиск по формам" />
        <button title="Очистить" aria-label="Очистить" @click="ownQ = ''">✕</button>
      </div>
      <div class="chips">
        <button class="chip" :class="{ on: !ownKind }" @click="ownKind = ''">Все</button>
        <button class="chip" :class="{ on: ownKind === 'verb' }" @click="ownKind = 'verb'">Глаголы</button>
        <button class="chip" :class="{ on: ownKind === 'adj' }" @click="ownKind = 'adj'">Прилагательные</button>
      </div>
    </div>
    <p class="sub-note">
      Настоящее — основа + 아요/어요 (<button class="fm-link" @click="open('ayo')">правило</button>), прошедшее — 았어요/었어요, будущее — основа + ㄹ / 을 + 거예요 (<button class="fm-link" @click="open('future_my')">правило</button>), отрицание — «안» перед формой
      (<button class="fm-link" @click="open('an')">правило</button>). Прилагательные меняются так же (<button class="fm-link" @click="open('adj')">правило</button>).
    </p>

    <div v-if="rows.length" class="tb fm-tb">
      <div class="row h"><span>Слово</span><span>Перевод</span><span>Настоящее</span><span>Прошедшее</span><span>Будущее</span><span>Отрицание</span></div>
      <div v-for="c in rows" :key="c.k" class="row fm-click" title="Открыть разбор слова" @click="openWord($event, c.k)">
        <span class="k ko">{{ c.k }}<small class="fm-rd">{{ c.r }}</small></span>
        <span class="tr">{{ c.t }}</span>
        <span v-for="(f, i) in [c.present, c.past, c.future ?? '—']" :key="i" class="fm-form">
          <span class="ko fm-f">{{ f }}</span>
          <template v-if="TENSES[c.k]?.s[i]">
            <span class="ko fm-ex">{{ TENSES[c.k]!.s[i]![0] }}</span>
            <small class="fm-ru">{{ TENSES[c.k]!.s[i]![1] }}</small>
          </template>
        </span>
        <span class="fm-form">
          <span class="ko fm-f" :title="c.neg ? undefined : 'У этого слова нет отрицания с «안»'">{{ c.neg || '—' }}</span>
          <template v-if="negSentence(c)">
            <span class="ko fm-ex">{{ negSentence(c)![0] }}</span>
            <small class="fm-ru">{{ negSentence(c)![1] }}</small>
          </template>
        </span>
      </div>
    </div>
    <p v-else class="cb-empty">Ничего не нашлось. Попробуй другое слово или перевод.</p>
  </div>
</template>
