<script setup lang="ts">
import { computed } from 'vue'

/** Горизонтальные столбики по строкам: либо рядом (две полоски на строку), либо одной полосой из частей; необязательная отметка-лимит. */
export interface BarPart { value: number; color: string; title: string }
export interface BarRow { label: string; parts: BarPart[]; text?: string; hint?: string }
const props = defineProps<{ rows: BarRow[]; stack?: boolean; marker?: { value: number; label: string }; legend?: { color: string; label: string }[]; fmt: (n: number) => string }>()

const max = computed(() => Math.max(1, props.marker?.value ?? 0, ...props.rows.map(r => (props.stack ? r.parts.reduce((a, b) => a + b.value, 0) : Math.max(...r.parts.map(x => x.value))))))
const pct = (v: number) => `${Math.min(100, (v / max.value) * 100)}%`
</script>

<template>
  <div class="kb">
    <div v-if="legend" class="kb-leg"><span v-for="l in legend" :key="l.label"><i :style="{ background: l.color }" />{{ l.label }}</span></div>
    <div v-for="r in rows" :key="r.label" class="kb-row">
      <div class="kb-name" :title="r.hint">{{ r.label }}</div>
      <div class="kb-track">
        <div v-if="stack" class="kb-bar">
          <span v-for="(x, i) in r.parts" :key="i" :style="{ width: pct(x.value), background: x.color }" :title="`${x.title}: ${fmt(x.value)}`" />
        </div>
        <template v-else>
          <div v-for="(x, i) in r.parts" :key="i" class="kb-bar thin"><span :style="{ width: pct(x.value), background: x.color }" :title="`${x.title}: ${fmt(x.value)}`" /></div>
        </template>
        <i v-if="marker" class="kb-mark" :style="{ left: pct(marker.value) }" :title="`${marker.label}: ${fmt(marker.value)}`" />
      </div>
      <div class="kb-val">{{ r.text ?? fmt(r.parts[r.parts.length - 1]?.value ?? 0) }}</div>
    </div>
    <div v-if="marker" class="kb-note"><i class="kb-mark-i" /> {{ marker.label }}: {{ fmt(marker.value) }}</div>
  </div>
</template>

<style scoped>
.kb { display: grid; gap: 9px; }
.kb-leg { display: flex; gap: 16px; flex-wrap: wrap; font-size: 13px; color: var(--muted); }
.kb-leg i { display: inline-block; width: 10px; height: 10px; margin-right: 6px; border-radius: 3px; }
.kb-row { display: grid; grid-template-columns: minmax(96px, 170px) 1fr minmax(78px, auto); gap: 12px; align-items: center; }
.kb-name { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.kb-track { position: relative; display: grid; gap: 3px; }
.kb-bar { display: flex; height: 18px; border-radius: 6px; background: rgba(125, 100, 200, .07); overflow: hidden; }
.kb-bar.thin { height: 9px; border-radius: 4px; display: block; }
.kb-bar span { display: block; height: 100%; min-width: 0; transition: width .5s ease; }
.kb-mark { position: absolute; top: -3px; bottom: -3px; width: 0; border-left: 2px dashed var(--bad, #b44634); }
.kb-val { font-size: 13.5px; font-weight: 700; text-align: right; white-space: nowrap; }
.kb-note { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--muted); }
.kb-mark-i { width: 0; height: 12px; border-left: 2px dashed var(--bad, #b44634); }
@media (max-width: 560px) { .kb-row { grid-template-columns: 1fr auto; } .kb-track { grid-column: 1 / -1; grid-row: 2; } }
</style>
