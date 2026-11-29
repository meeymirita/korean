<script setup lang="ts">
import GuestBlocked from '@/components/korean/GuestBlocked.vue'
import { useGuestAccess } from '@/composables/useGuestAccess'
import GameHomeView from '@/views/GameHomeView.vue'
definePageMeta({ private: true })
const { blocked } = useGuestAccess()
</script>

<template>
  <GuestBlocked v-if="blocked" />
  <GameHomeView v-else />
</template>
