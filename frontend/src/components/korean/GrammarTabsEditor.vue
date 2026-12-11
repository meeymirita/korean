<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'

/** Окно «Вкладки» страницы грамматики: владелец в режиме редактирования выбирает, какие вкладки показывать. Слой 55 (выше окна грамматики 50, ниже подтверждения 500). */
const props = defineProps<{ open: boolean; items: readonly { id: number; label: string; sub: string }[]; hidden: number[] }>()
const emit = defineEmits<{ close: []; 'update:hidden': [ids: number[]] }>()

const shown = (id: number) => !props.hidden.includes(id)
/** Последнюю видимую вкладку скрыть нельзя: иначе на странице не останется ни одной. */
const isLast = (id: number) => shown(id) && props.items.filter(p => shown(p.id)).length <= 1
function toggle(id: number) {
  if (isLast(id)) return
  emit('update:hidden', shown(id) ? [...props.hidden, id] : props.hidden.filter(x => x !== id))
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !props.open) return
  e.stopImmediatePropagation()
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="gte-back" role="dialog" aria-modal="true" aria-label="Вкладки грамматики" @click="emit('close')">
      <div class="gte-box" @click.stop>
        <h3>Вкладки грамматики</h3>
        <p class="gte-note">Отметь, какие вкладки показывать. Настройка хранится в этом браузере.</p>
        <label v-for="p in items" :key="p.id" class="gte-row" :class="{ off: !shown(p.id) }">
          <input type="checkbox" :checked="shown(p.id)" :disabled="isLast(p.id)" @change="toggle(p.id)" />
          <span><b>{{ p.label }}</b><small>{{ p.sub }}</small></span>
        </label>
        <button type="button" class="gte-ok" @click="emit('close')">Готово</button>
      </div>
    </div>
  </Teleport>
</template>

<style>
.gte-back { position: fixed; inset: 0; z-index: 55; display: grid; place-items: center; padding: 20px; background: rgba(32, 38, 92, .45); backdrop-filter: blur(6px); }
.gte-box { width: min(420px, 100%); display: grid; gap: 8px; padding: 22px; background: #fff; border-radius: 20px; box-shadow: 0 30px 80px rgba(30, 36, 100, .35); color: #1e2350; }
.gte-box h3 { margin: 0; font-size: 18px; }
.gte-note { margin: 0 0 6px; font-size: 13.5px; color: #6b6f92; }
.gte-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid #e7e4f7; border-radius: 12px; cursor: pointer; }
.gte-row.off { opacity: .6; }
.gte-row input { flex: none; width: 18px; height: 18px; margin: 0; accent-color: #8f7cf0; cursor: pointer; }
.gte-row input:disabled { cursor: not-allowed; }
.gte-row span { display: flex; flex-direction: column; gap: 2px; }
.gte-row small { font-size: 12.5px; color: #6b6f92; }
.gte-ok { justify-self: end; margin-top: 6px; padding: 9px 20px; font: inherit; font-weight: 600; color: #fff; background: #8f7cf0; border: 0; border-radius: 99px; cursor: pointer; }
</style>
