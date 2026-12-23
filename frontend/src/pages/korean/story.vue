<script setup lang="ts">
import StoryShelf from '@/views/korean/StoryShelf.vue'
definePageMeta({ private: true })
</script>

<template>
  <div class="story-page">
    <StoryShelf />
  </div>
</template>

<style scoped>
.story-page { padding: 0 clamp(0px, 1vw, 16px); }
</style>
