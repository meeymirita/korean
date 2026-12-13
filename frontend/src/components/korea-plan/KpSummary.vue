<script setup lang="ts">
defineProps<{ findings?: string[]; kpi: { label: string; value: string; sub: string }[] }>()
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
    <slot />
    <div v-if="findings?.length" class="kp-find">
      <h3>Главное</h3>
      <ol>
        <li v-for="(f, i) in findings" :key="i">{{ f }}</li>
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
.kp-find { margin-top: 18px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
h3 { margin: 0 0 10px; font-size: 16px; }
.kp-find ol { margin: 0; padding-left: 22px; display: grid; gap: 7px; line-height: 1.5; font-size: 14.5px; }
</style>
