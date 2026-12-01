<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useInboxPicsStore } from '@/stores/inboxPics'

/** Миниатюра картинки «Грамматики»: файл запрашивается с токеном и показывается через blob. */
const props = defineProps<{ id: string; alt: string }>()
const pics = useInboxPicsStore()
const src = ref('')
const failed = ref(false)
onMounted(() => {
  pics.blobUrl(props.id, 'thumb').then(u => (src.value = u)).catch(() => (failed.value = true))
})
</script>

<template>
  <img v-if="src" :src="src" :alt="alt" class="pic-img" loading="lazy" />
  <span v-else class="pic-img pic-ph">{{ failed ? 'не загрузилось' : '…' }}</span>
</template>

<style scoped>
.pic-img { display: block; width: 100%; height: 100%; object-fit: cover; }
.pic-ph { display: grid; place-items: center; color: var(--muted); font-size: 13px; }
</style>
