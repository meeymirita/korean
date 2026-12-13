<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import KpBrief from '@/components/korea-plan/KpBrief.vue'
import KpMoney from '@/components/korea-plan/KpMoney.vue'
import KpParams from '@/components/korea-plan/KpParams.vue'
import KpPlan from '@/components/korea-plan/KpPlan.vue'
import KpProgress from '@/components/korea-plan/KpProgress.vue'
import KpSummary from '@/components/korea-plan/KpSummary.vue'
import KpTrust from '@/components/korea-plan/KpTrust.vue'
import KpUniversities from '@/components/korea-plan/KpUniversities.vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { useQueryParam } from '@/composables/useQueryParam'
import { askConfirm } from '@/composables/useConfirm'
import { useKoreaPlan } from '@/composables/useKoreaPlan'
import { errText } from '@/lib/http'
import { useToastStore } from '@/stores/toast'

const toast = useToastStore()
const { store, over, hasOver, doc, p, rows, pace, work, live, kpi } = useKoreaPlan()
const loading = ref(true)
const error = ref('')
const showVersions = ref(false)
const file = ref<HTMLInputElement | null>(null)

const tab = useQueryParam('tab', 'brief', ['brief', 'full'] as const)
const TABS = [['brief', 'Кратко'], ['full', 'Подробно']] as const
const NAV = [['kp-unis', 'Вузы'], ['kp-money', 'Деньги'], ['kp-visa', 'Виза'], ['kp-gks', 'GKS'], ['kp-progress', 'Прогресс'], ['kp-when', 'Когда TOPIK 4'], ['kp-plan', 'План']] as const
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
const checked = computed(() => (doc.value?.meta.checked ?? '').split('-').reverse().join('.'))
const fmtAt = (t: number) => new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

async function reload() {
  error.value = ''
  try {
    await store.load()
  } catch (e) {
    error.value = errText(e)
  } finally {
    loading.value = false
  }
}
onMounted(reload)

async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  let body: unknown
  try {
    body = JSON.parse(await f.text())
  } catch {
    toast.error('Это не JSON: файл не читается')
    return
  }
  const ok = await askConfirm({ title: 'Заменить план?', text: `Файл «${f.name}» станет текущим планом. Прежний останется в «Версиях», его можно вернуть.`, ok: 'Заменить' })
  if (!ok) return
  try {
    await store.save(body)
    toast.ok('План обновлён')
  } catch (err) {
    toast.error(errText(err))
  }
}

async function restore(at: number, title: string) {
  const ok = await askConfirm({ title: 'Вернуть эту версию?', text: `${fmtAt(at)}: «${title}». Текущий план уйдёт в «Версии».`, ok: 'Вернуть' })
  if (!ok) return
  try {
    await store.restore(at)
    toast.ok('Версия возвращена')
  } catch (err) {
    toast.error(errText(err))
  }
}
</script>

<template>
  <div class="wrap kp-page">
    <SectionHead id="korea-plan" />

    <div class="kp-bar">
      <p v-if="doc" class="kp-meta">Сверено {{ checked }}. Данные пришли {{ store.at ? fmtAt(store.at) : '' }}; грамматика и слова считаются по сайту прямо сейчас.</p>
      <div class="kp-acts">
        <button type="button" @click="file?.click()">Загрузить JSON</button>
        <button v-if="store.versions.length" type="button" :class="{ on: showVersions }" :aria-expanded="showVersions" @click="showVersions = !showVersions">Версии · {{ store.versions.length }}</button>
        <NuxtLink to="/korean/services">← Сервисы</NuxtLink>
        <input ref="file" type="file" accept="application/json,.json" hidden @change="upload" />
      </div>
    </div>

    <div v-if="showVersions" class="kp-vers">
      <div v-for="v in store.versions" :key="v.at"><span>{{ fmtAt(v.at) }} · {{ v.title }} · {{ Math.round(v.size / 1000) }} КБ</span><button type="button" @click="restore(v.at, v.title)">Вернуть</button></div>
    </div>

    <p v-if="loading" class="kp-empty">Загружаю…</p>
    <p v-else-if="error" class="kp-empty bad">{{ error }} <button type="button" @click="reload">Ещё раз</button></p>
    <div v-else-if="!doc || !p" class="kp-empty">
      <b>План ещё не загружен.</b>
      <span>Нажми «Загрузить JSON» и выбери файл плана или попроси Claude из десктопного приложения прислать его: формат и команды в <code>docs/korea-plan.md</code>.</span>
    </div>

    <template v-else>
      <div class="kp-tabs" role="tablist">
        <button v-for="[id, label] in TABS" :key="id" type="button" role="tab" :aria-selected="tab === id" :class="{ on: tab === id }" @click="tab = id">{{ label }}</button>
      </div>
      <KpParams :p="p" :over="over" :has-over="hasOver" @update:over="over = $event" />

      <template v-if="tab === 'brief'">
        <KpSummary :findings="doc.findings" :kpi="kpi">
          <KpBrief :doc="doc" :rows="rows" :pace="pace" :live="live" :start-year="p.startYear" />
          <KpTrust :doc="doc" :live="live" :rate="store.rate" />
        </KpSummary>
        <p class="kp-more">Таблицы, графики, виза, GKS и план по полугодиям: вкладка <button type="button" @click="tab = 'full'">«Подробно»</button>.</p>
      </template>

      <template v-else>
        <nav class="kp-nav" aria-label="Разделы страницы">
          <button v-for="[id, label] in NAV" :key="id" type="button" @click="go(id)">{{ label }}</button>
        </nav>
        <section id="kp-unis" class="kp-sec">
          <h2>{{ rows.length }} вузов: что даёт TOPIK 4</h2>
          <KpUniversities :rows="rows" />
        </section>
        <KpMoney v-if="work" :doc="doc" :p="p" :rows="rows" :work="work" />
        <KpProgress :doc="doc" :pace="pace" :live="live" />
        <KpPlan :doc="doc" :p="p" />
      </template>
    </template>
  </div>
</template>

<style scoped>
.kp-page { padding-bottom: 60px; }
.kp-bar { display: flex; justify-content: space-between; align-items: center; gap: 12px 20px; flex-wrap: wrap; margin: 6px 0 4px; }
.kp-meta { margin: 0; max-width: 680px; font-size: 13.5px; line-height: 1.45; color: var(--muted); }
.kp-acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.kp-acts button, .kp-acts a, .kp-nav button, .kp-vers button { padding: 7px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: inherit; font: inherit; font-size: 13.5px; font-weight: 600; text-decoration: none; cursor: pointer; transition: border-color .15s; }
.kp-acts button:hover, .kp-acts a:hover, .kp-nav button:hover, .kp-vers button:hover, .kp-acts button.on { border-color: var(--pink, #d64da9); }
.kp-tabs { display: flex; gap: 8px; margin: 16px 0 0; }
.kp-tabs button { padding: 8px 20px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: inherit; font: inherit; font-weight: 700; cursor: pointer; transition: border-color .15s, background .15s; }
.kp-tabs button:hover { border-color: var(--pink, #d64da9); }
.kp-tabs button.on { background: var(--pink, #d64da9); border-color: var(--pink, #d64da9); color: #fff; }
.kp-more { margin: 20px 2px 0; font-size: 14px; color: var(--muted); }
.kp-more button { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
.kp-vers { display: grid; gap: 6px; margin: 10px 0; padding: 10px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); }
.kp-vers div { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 13.5px; }
.kp-nav { position: sticky; top: 8px; z-index: 20; display: flex; gap: 6px; flex-wrap: wrap; width: fit-content; max-width: 100%; margin: 14px 0 18px; padding: 6px; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow); backdrop-filter: blur(10px); }
.kp-nav button { border-color: transparent; background: transparent; }
.kp-nav button:hover { background: var(--gold-soft); border-color: transparent; }
.kp-sec { scroll-margin-top: 64px; margin-top: 8px; }
.kp-sec :deep(h2) { scroll-margin-top: 64px; }
h2 { margin: 26px 0 12px; font-size: 18px; }
.kp-empty { display: grid; gap: 6px; margin: 30px 0; padding: 22px; border: 1px dashed var(--line); border-radius: 16px; background: var(--surface); line-height: 1.5; }
.kp-empty.bad { color: var(--bad); }
.kp-empty code { font-size: 13px; }
</style>
