<script setup lang="ts">
import type { PlanOverrides, PlanParams } from '@/lib/koreaPlan'

const props = defineProps<{ p: PlanParams; over: PlanOverrides; hasOver: boolean }>()
const emit = defineEmits<{ 'update:over': [PlanOverrides] }>()
const set = (patch: PlanOverrides) => emit('update:over', { ...props.over, ...patch })
const num = (e: Event) => Number((e.target as HTMLInputElement).value)
</script>

<template>
  <div class="kp-params">
    <h3>Вводные <small>меняешь здесь, цифры на странице пересчитываются; сохраняется только на время вкладки</small></h3>
    <div class="kp-pgrid">
      <label>Год старта (осень)
        <select :value="p.startYear" @change="set({ startYear: num($event) })">
          <option v-for="y in [2029, 2030, 2031]" :key="y" :value="y">{{ y }}</option>
        </select>
      </label>
      <label>Курс для плана, ₽ за ₩1 000
        <input type="number" min="40" max="150" step="1" :value="p.ratePlan" @change="set({ ratePlan: num($event) })" />
      </label>
      <label>Рост платы в год, %
        <input type="number" min="0" max="15" step="0.5" :value="Math.round(p.growthBase * 1000) / 10" @change="set({ growthBase: num($event) / 100 })" />
      </label>
      <label>Темп сейчас, месяцев на книгу
        <select :value="p.paceNow" @change="set({ paceNow: num($event) })">
          <option v-for="m in [3, 4, 5, 6, 7, 8]" :key="m" :value="m">{{ m }}</option>
        </select>
      </label>
      <button v-if="hasOver" class="kp-reset" type="button" @click="emit('update:over', {})">Сбросить к файлу</button>
    </div>
  </div>
</template>

<style scoped>
.kp-params { margin: 14px 0 18px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
h3 { margin: 0 0 10px; font-size: 16px; }
h3 small { margin-left: 8px; font-size: 12px; font-weight: 500; color: var(--muted); }
.kp-pgrid { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
.kp-pgrid label { display: grid; gap: 4px; font-size: 12.5px; color: var(--muted); font-weight: 600; }
.kp-pgrid input, .kp-pgrid select { min-width: 120px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: #fff; color: var(--ink); font: inherit; font-size: 15px; }
.kp-reset { padding: 9px 14px; border: 1px solid var(--line); border-radius: 999px; background: none; color: var(--ink); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.kp-reset:hover { border-color: var(--pink, #d64da9); }
</style>
