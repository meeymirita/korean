<script setup lang="ts">
import ManhwaView from '@/views/korean/ManhwaView.vue'
definePageMeta({
  private: true,
  middleware: to => {
    const { tab, story } = to.query
    if (tab === 'stories' && typeof story === 'string' && story) {
      return navigateTo({ path: '/korean/story', query: { id: story } }, { replace: true })
    }
  },
})
</script>

<template>
  <ManhwaView />
</template>
