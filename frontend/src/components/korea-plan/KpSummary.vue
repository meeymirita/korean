<script setup lang="ts">
import type { PlanDoc, PlanOverrides, PlanParams } from '@/lib/koreaPlan'

const props = defineProps<{ doc: PlanDoc; p: PlanParams; over: PlanOverrides; hasOver: boolean; kpi: { label: string; value: string; sub: string }[] }>()
const emit = defineEmits<{ 'update:over': [PlanOverrides] }>()
const set = (patch: PlanOverrides) => emit('update:over', { ...props.over, ...patch })
const num = (e: Event) => Number((e.target as HTMLInputElement).value)
</script>

<template>
  <section id="kp-main" class="kp-sec">
    <div class="kp-kpi">
      <div v-for="k in kpi" :key="k.label" class="kp-card">
        <small>{{ k.label }}</small>
        <b>{{ k.value }}</b>
        <span>{{ k.sub }}</span>
      </div>
    </div>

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

    <div v-if="doc.findings?.length" class="kp-find">
      <h3>Главное</h3>
      <ol>
        <li v-for="(f, i) in doc.findings" :key="i">{{ f }}</li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
.kp-kpi { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
.kp-card { display: grid; gap: 4px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow); align-content: start; }
.kp-card small { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--muted); text-transform: uppercase; }
.kp-card b { font-size: 24px; line-height: 1.15; color: var(--pink, #d64da9); overflow-wrap: anywhere; }
.kp-card span { font-size: 13px; color: var(--muted); line-height: 1.35; }
.kp-params, .kp-find { margin-top: 18px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
h3 { margin: 0 0 10px; font-size: 16px; }
h3 small { margin-left: 8px; font-size: 12px; font-weight: 500; color: var(--muted); }
.kp-pgrid { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
.kp-pgrid label { display: grid; gap: 4px; font-size: 12.5px; color: var(--muted); font-weight: 600; }
.kp-pgrid input, .kp-pgrid select { min-width: 120px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: #fff; color: var(--ink); font: inherit; font-size: 15px; }
.kp-reset { padding: 9px 14px; border: 1px solid var(--line); border-radius: 999px; background: none; color: var(--ink); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.kp-reset:hover { border-color: var(--pink, #d64da9); }
.kp-find ol { margin: 0; padding-left: 22px; display: grid; gap: 7px; line-height: 1.5; font-size: 14.5px; }
</style>
