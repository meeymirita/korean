<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { errText, fetchT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'
import type { GuardSummary, OpsLogsReply, OpsServiceState, OpsServicesReply } from '@/types/ops'
import { searchDocuments } from '@/data/korean/search'
import type { SearchServiceStatus } from '@/types/search'
import UiSelect from '@/components/ui/UiSelect.vue'

const progress = useProgressStore()
const state = ref<OpsServicesReply | null>(null)
const logs = ref<OpsLogsReply | null>(null)
const selected = ref('backend')
const error = ref('')
const logError = ref('')
const loading = ref(false)
const refreshing = ref(false)
const indexing = ref(false)
const searchMessage = ref('')
const searchState = ref<SearchServiceStatus | null>(null)
const privateIndexing = ref(false)
const privateIndexMessage = ref('')
const reporting = ref(false)
const guard = ref<GuardSummary | null>(null)
const GUARD_NAMES: Record<keyof GuardSummary['kinds'], string> = { decoy: 'получили подмену слова', trap: 'зашли в ловушку', block: 'получили отказ (слишком часто)', bulk: 'качали /words.json слишком часто' }
const reportMessage = ref('')
let timer: ReturnType<typeof setInterval> | undefined

const headers = () => ({ Authorization: `Bearer ${progress.bearer}` })

async function loadServices() {
  if (loading.value) return
  loading.value = true
  try {
    const response = await fetchT('/api/ops/services', { headers: headers() })
    if (!response.ok) throw new Error(response.status === 403 ? 'Состояние сервисов доступно только владельцу.' : `Сервер ответил кодом ${response.status}.`)
    state.value = await response.json() as OpsServicesReply
    error.value = ''
    if (!state.value.services.some(service => service.name === selected.value)) selected.value = state.value.services[0]?.name || ''
  } catch (cause) {
    error.value = errText(cause)
  } finally {
    loading.value = false
  }
}

async function loadLogs() {
  if (!selected.value) return
  try {
    const response = await fetchT(`/api/ops/logs/${encodeURIComponent(selected.value)}?tail=200`, { headers: headers() })
    if (!response.ok) throw new Error(response.status === 403 ? 'Журналы доступны только владельцу.' : `Сервер ответил кодом ${response.status}.`)
    logs.value = await response.json() as OpsLogsReply
    logError.value = ''
  } catch (cause) {
    logs.value = null
    logError.value = errText(cause)
  }
}

async function refresh() {
  if (refreshing.value) return
  refreshing.value = true
  await loadServices()
  await loadLogs()
  await loadSearchStatus()
  await loadGuard()
  refreshing.value = false
}

/** Защита словаря от сбора: сколько адресов за неделю получили подмену, отказ или попали в ловушку. */
async function loadGuard() {
  try {
    const response = await fetchT('/api/dict/guard?days=7', { headers: headers() })
    guard.value = response.ok ? await response.json() as GuardSummary : null
  } catch {
    guard.value = null
  }
}

async function loadSearchStatus() {
  try {
    const response = await fetchT('/api/search/status', { headers: headers() })
    if (!response.ok) throw new Error(`Состояние Meilisearch недоступно: HTTP ${response.status}.`)
    searchState.value = await response.json() as SearchServiceStatus
  } catch (cause) {
    searchState.value = null
    searchMessage.value = errText(cause)
  }
}

/** Отчёт для разбора неполадок: собирается на сервере, копируется в буфер и скачивается файлом (без паролей и токенов). */
async function makeReport() {
  if (reporting.value) return
  reporting.value = true
  reportMessage.value = ''
  try {
    const response = await fetchT('/api/ops/report', { headers: headers() }, 60_000)
    if (!response.ok) throw new Error(`Сервер ответил кодом ${response.status}.`)
    const text = await response.text()
    let copied = false
    try { await navigator.clipboard.writeText(text); copied = true } catch { /* буфер недоступен: останется файл */ }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
    link.download = `otchet-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.md`
    link.click()
    URL.revokeObjectURL(link.href)
    reportMessage.value = copied ? 'Отчёт скопирован и скачан файлом: пришли его целиком.' : 'Отчёт скачан файлом: пришли его целиком.'
  } catch (cause) {
    reportMessage.value = errText(cause)
  } finally {
    reporting.value = false
  }
}

async function rebuildSearchIndex() {
  if (indexing.value) return
  indexing.value = true
  searchMessage.value = ''
  try {
    const response = await fetchT('/api/search/reindex', {
      method: 'POST',
      headers: { ...headers(), 'Content-Type': 'application/json' },
      body: JSON.stringify(searchDocuments()),
    }, 120_000)
    const reply = await response.json().catch(() => ({})) as { documents?: number; error?: string; detail?: string }
    if (!response.ok) throw new Error([reply.error || `Сервер ответил кодом ${response.status}.`, reply.detail].filter(Boolean).join(': '))
    searchMessage.value = `Индекс обновлён: ${reply.documents || 0} документов.`
    await loadSearchStatus()
  } catch (cause) {
    searchMessage.value = errText(cause)
  } finally {
    indexing.value = false
  }
}

async function rebuildPrivateSearchIndex() {
  if (privateIndexing.value) return
  privateIndexing.value = true
  privateIndexMessage.value = ''
  try {
    const response = await fetchT('/api/search/private/reindex', { method: 'POST', headers: headers() }, 120_000)
    const reply = await response.json().catch(() => ({})) as { documents?: number; error?: string }
    if (!response.ok) throw new Error(reply.error || `Сервер ответил кодом ${response.status}.`)
    privateIndexMessage.value = `Закрытый индекс обновлён: ${reply.documents || 0} документов.`
  } catch (cause) {
    privateIndexMessage.value = errText(cause)
  } finally {
    privateIndexing.value = false
  }
}

function serviceName(name: string) {
  return ({ backend: 'Сервер', frontend: 'Сайт', 'caddy-host': 'Caddy на сервере', caddy: 'Caddy в Docker (edge)', prometheus: 'Prometheus', grafana: 'Grafana', 'node-exporter': 'node-exporter', 'docker-proxy': 'Docker proxy', postgres: 'PostgreSQL', redis: 'Redis', meilisearch: 'Meilisearch' } as Record<string, string>)[name] || name
}

function healthName(service: OpsServiceState) {
  if (service.state !== 'running') return 'Не запущен'
  return ({ healthy: 'Работает', starting: 'Запускается', unhealthy: 'Ошибка healthcheck', not_configured: 'Healthcheck не задан', unknown: 'Состояние неизвестно' } as Record<string, string>)[service.health] || service.health
}

const time = (value?: string) => value ? new Date(value).toLocaleString('ru-RU') : '—'

onMounted(() => {
  void refresh()
  timer = setInterval(() => void refresh(), 15_000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <section class="ops-tab">
    <div class="ops-head">
      <div>
        <h2>Сервисы и контейнеры</h2>
        <p class="muted">Статусы и последние журналы текущего Docker Compose проекта.</p>
      </div>
      <div class="ops-btns">
        <button type="button" class="chip" :disabled="reporting" title="Состояние, нагрузка, ошибки и копии одним файлом" @click="makeReport">{{ reporting ? 'Собираю…' : 'Отчёт для разбора' }}</button>
        <button type="button" class="chip" :disabled="refreshing" @click="refresh">{{ refreshing ? 'Обновляю…' : 'Обновить' }}</button>
      </div>
    </div>
    <p v-if="reportMessage" class="muted" role="status">{{ reportMessage }}</p>

    <p v-if="error" class="ops-error" role="alert">{{ error }}</p>
    <p v-else-if="!state && loading" class="muted">Загружаю состояния…</p>

    <div v-if="state" class="ops-meta muted">
      Проект: <b>{{ state.project }}</b> · проверено {{ time(state.checkedAt) }}
    </div>
    <div v-if="guard" class="ops-search-index">
      <div>
        <b>Защита словаря от сбора: за {{ guard.days }} дней</b>
        <p v-for="(name, kind) in GUARD_NAMES" :key="kind" class="muted">
          {{ name }}: <b>{{ guard.kinds[kind].addresses }}</b> адресов ({{ guard.kinds[kind].events }} раз)
        </p>
        <p v-if="!guard.recent.length" class="muted">Срабатываний не было: сборщики не приходили или защита им не мешала.</p>
        <details v-else>
          <summary class="muted">Последние срабатывания</summary>
          <p v-for="r in guard.recent" :key="r.t + r.info" class="muted">{{ new Date(r.t).toLocaleString('ru-RU') }} · {{ r.type.replace('scrape_', '') }} · {{ r.info }}</p>
        </details>
      </div>
    </div>
    <div class="ops-search-index">
      <div>
        <b>Поисковый индекс Meilisearch</b>
        <p class="muted">Индекс содержит только открытые учебные материалы. При изменении каталога его можно пересобрать здесь.</p>
        <p class="muted" role="status">
          <template v-if="searchState?.indexed && searchState.available">Готов · {{ searchState.documents }} документов</template>
          <template v-else-if="searchState?.available">Сервис работает, индекс ещё не создан</template>
          <template v-else-if="searchState">{{ searchState.message || 'Сервис не настроен или недоступен' }}</template>
          <template v-else>Проверка состояния пока не выполнена</template>
        </p>
        <p v-if="searchMessage" class="muted" role="status">{{ searchMessage }}</p>
      </div>
      <button type="button" class="chip" :disabled="indexing" @click="rebuildSearchIndex">{{ indexing ? 'Индексирую…' : 'Пересобрать индекс' }}</button>
      <div class="ops-private-index">
        <span class="muted">Закрытый поиск заметок и галереи восстанавливается из PostgreSQL. Данные доступны только через API владельца.</span>
        <button type="button" class="chip" :disabled="privateIndexing" @click="rebuildPrivateSearchIndex">{{ privateIndexing ? 'Индексирую…' : 'Обновить личный индекс' }}</button>
        <span v-if="privateIndexMessage" class="muted" role="status">{{ privateIndexMessage }}</span>
      </div>
    </div>
    <div v-if="state" class="ops-grid">
      <button
        v-for="service in state.services"
        :key="service.name"
        type="button"
        class="ops-service"
        :class="{ selected: selected === service.name, down: service.state !== 'running' || service.health === 'unhealthy' }"
        @click="if (!service.external) { selected = service.name; loadLogs() }"
      >
        <span class="ops-service-top"><b>{{ serviceName(service.name) }}</b><i :class="service.state === 'running' && service.health !== 'unhealthy' ? 'up' : 'down'" /></span>
        <span>{{ healthName(service) }}</span>
        <small>{{ service.container || service.status }}</small>
      </button>
    </div>

    <div class="ops-logs-head">
      <h3>Журнал приложения</h3>
      <label>
        <span class="sr-only">Выбрать сервис</span>
        <UiSelect v-model="selected" size="sm" @change="loadLogs">
          <option v-for="service in (state?.services || []).filter(item => !item.external)" :key="service.name" :value="service.name">{{ serviceName(service.name) }}</option>
        </UiSelect>
      </label>
    </div>
    <p v-if="logError" class="ops-error" role="alert">{{ logError }}</p>
    <pre v-else class="ops-log" aria-live="polite">{{ logs?.logs || 'Журнал пуст.' }}</pre>
  </section>
</template>

<style scoped>
.ops-tab { display: grid; gap: 1rem; }
.ops-head, .ops-service-top, .ops-logs-head { display: flex; align-items: center; justify-content: space-between; gap: .8rem; }
.ops-head h2, .ops-logs-head h3 { margin: 0; }
.ops-head p { margin: .35rem 0 0; }
.ops-btns { display: flex; flex-wrap: wrap; gap: .5rem; }
.ops-meta { font-size: .9rem; }
.ops-search-index { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1rem; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.ops-search-index p { margin: .35rem 0 0; }
.ops-private-index { display: flex; align-items: center; flex-wrap: wrap; gap: .6rem; margin-top: .7rem; }
.ops-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: .7rem; }
.ops-service { display: grid; gap: .35rem; text-align: left; border: 1px solid var(--line, #ddd); border-radius: 12px; padding: .8rem; background: var(--card, #fff); color: inherit; cursor: pointer; }
.ops-service.selected { outline: 2px solid var(--accent, #508b72); }
.ops-service.down { border-color: #c66; }
.ops-service small { overflow-wrap: anywhere; color: var(--muted, #777); }
.ops-service-top i { width: .65rem; height: .65rem; border-radius: 50%; background: #5a8; }
.ops-service-top i.down { background: #c55; }
.ops-log { overflow: auto; max-height: 32rem; min-height: 9rem; margin: 0; padding: 1rem; border-radius: 10px; background: #161a19; color: #d8e5df; font: .8rem/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
.ops-error { color: #a22; }
@media (max-width: 600px) { .ops-head, .ops-logs-head, .ops-search-index { align-items: flex-start; flex-wrap: wrap; } }
</style>
