<script setup lang="ts">
import SectionHead from '@/components/korean/SectionHead.vue'
import FormsPanel from '@/components/korean/FormsPanel.vue'
import WordWindows from '@/components/korean/WordWindows.vue'
import { CONJUGATIONS } from '@/data/korean/conjugation'
</script>

<template>
  <div class="wrap">
    <SectionHead id="forms" :big="CONJUGATIONS.length" />
    <FormsPanel />
    <WordWindows />
  </div>
</template>
