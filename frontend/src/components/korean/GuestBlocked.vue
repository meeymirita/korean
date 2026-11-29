<script setup lang="ts">
import { RouterLink } from 'vue-router'
import Icon from '@/components/Icon.vue'
</script>

<template>
  <div class="gb">
    <div class="gb-card">
      <Icon name="lock" />
      <h2>Эта страница закрыта</h2>
      <p>По вашему гостевому доступу она не открыта. Откройте другие страницы из меню или попросите владельца добавить эту.</p>
      <RouterLink to="/korean/home" class="gb-btn">На главную раздела</RouterLink>
    </div>
  </div>
</template>

<style scoped>
.gb { display: flex; justify-content: center; padding: 60px 16px; }
.gb-card { display: flex; flex-direction: column; align-items: center; gap: 10px; max-width: 420px; padding: 28px 24px; text-align: center; background: rgba(255, 255, 255, .7); border: 1px solid rgba(120, 110, 200, .2); border-radius: 18px; color: #1e2350; }
.gb-card h2 { margin: 0; font-size: 20px; }
.gb-card p { margin: 0; color: #6b70a8; line-height: 1.5; }
.gb-btn { margin-top: 6px; padding: 9px 18px; font-weight: 600; color: #fff; background: #b83a92; border-radius: 12px; text-decoration: none; }
</style>
