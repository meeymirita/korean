<script setup lang="ts">
import Icon from '@/components/Icon.vue'
import { onMounted, ref } from 'vue'
import yuna720 from '@/assets/home/yuna-720.webp'
import { HOME_MODE_KEY, OFF, toHomeMode, type HomeMode } from '@/composables/useHomeMode'
import { askConfirm } from '@/composables/useConfirm'
import { errText, fetchT, LONG_TIMEOUT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'

/** «Настройки» → «Главная страница»: галочка «только картинка и кнопка Войти» и загрузка своей картинки (только владелец). */
const progress = useProgressStore()
const toast = useToastStore()
const mode = ref<HomeMode>({ ...OFF })
const busy = ref(false)
const MAX = 12 * 1024 * 1024
const headers = (json = false) => ({ Authorization: `Bearer ${progress.bearer}`, ...(json ? { 'Content-Type': 'application/json' } : {}) })

async function load() {
  try {
    const res = await fetchT('/api/home-mode')
    if (res.ok) mode.value = toHomeMode(await res.json())
  } catch {
    /* сервер не ответил: остаётся выключенное */
  }
}
onMounted(load)

/** Главная, если она открыта в этой же вкладке, перечитывает режим */
const refreshHome = () => refreshNuxtData(HOME_MODE_KEY)

async function setMinimal(on: boolean) {
  busy.value = true
  try {
    const res = await fetchT('/api/home-mode', { method: 'PUT', headers: headers(true), body: JSON.stringify({ minimal: on }) })
    if (!res.ok) throw new Error(`Ошибка ${res.status}`)
    mode.value = toHomeMode(await res.json())
    await refreshHome()
    toast.ok(on ? 'Главная: только картинка и кнопка «Войти»' : 'Главная вернулась к обычному виду')
  } catch (e) {
    toast.error(errText(e) || 'Не удалось сохранить')
    await load()
  } finally {
    busy.value = false
  }
}

async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!file.type.startsWith('image/') || file.size > MAX) {
    toast.error('Нужна картинка размером до 12 МБ.')
    return
  }
  busy.value = true
  try {
    const form = new FormData()
    form.append('file', file)
    const res = await fetchT('/api/site-images/home-solo/file', { method: 'POST', headers: headers(), body: form }, LONG_TIMEOUT)
    if (!res.ok) throw new Error(res.status === 413 ? 'Файл слишком большой' : res.status === 400 ? 'Сервер не принял картинку' : `Ошибка ${res.status}`)
    await load()
    await refreshHome()
    toast.ok('Картинка главной сохранена')
  } catch (err) {
    toast.error(errText(err) || 'Не удалось загрузить картинку')
  } finally {
    busy.value = false
  }
}

async function reset() {
  if (!(await askConfirm({ title: 'Вернуть картинку Юны?', text: 'Твоя картинка для главной удалится с сервера.', ok: 'Вернуть', danger: true }))) return
  busy.value = true
  try {
    const res = await fetchT('/api/site-images/home-solo', { method: 'DELETE', headers: headers() })
    if (!res.ok && res.status !== 404) throw new Error(`Ошибка ${res.status}`)
    await load()
    await refreshHome()
    toast.ok('Вернул картинку Юны')
  } catch (e) {
    toast.error(errText(e) || 'Не удалось вернуть картинку')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="st-block home-mode">
    <h3>Главная страница</h3>
    <p>Страница <b>/</b> может показывать только одну картинку и сверху кнопку «Войти». Вид меняется у всех посетителей.</p>
    <label class="st-edit">
      <input type="checkbox" :checked="mode.minimal" :disabled="busy" @change="setMinimal(($event.target as HTMLInputElement).checked)" />
      <span><b>Только картинка и кнопка «Войти»</b><small>Выключено: обычная главная с заголовком, словом дня и ссылками. Включено: ничего, кроме картинки и кнопки.</small></span>
    </label>
    <div class="hm-row">
      <img class="hm-pic" :src="mode.src || yuna720" alt="Картинка главной" data-si-skip />
      <div class="st-avatars">
        <label class="st-up"><template v-if="busy">Загружаю…</template><template v-else><Icon name="picture" /> Загрузить картинку</template><input type="file" accept="image/*" :disabled="busy" @change="upload" /></label>
        <button v-if="mode.src" class="st-up" type="button" :disabled="busy" @click="reset">Вернуть Юну</button>
        <RouterLink to="/" class="st-up">Открыть главную</RouterLink>
      </div>
    </div>
    <p class="hm-hint">Картинка сожмётся до 1600 px и покажется целиком, без обрезки. Пока своей нет, на главной будет картинка с Юной.</p>
  </div>
</template>

<style scoped>
.hm-row { display: flex; align-items: center; gap: 16px; margin-top: 14px; flex-wrap: wrap; }
.hm-pic { width: 120px; height: 100px; object-fit: contain; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); }
.hm-hint { margin: 10px 0 0; font-size: 12.5px; color: var(--muted); }
</style>
