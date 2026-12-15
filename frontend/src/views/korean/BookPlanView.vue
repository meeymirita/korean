<script setup lang="ts">
import BookPlan from '@/components/korean/BookPlan.vue'
import SectionHead from '@/components/korean/SectionHead.vue'
</script>

<template>
  <div class="wrap">
    <SectionHead id="book-plan" />
    <p class="intro">
      Уроки по субботам: на каждом две грамматики из книги, а после двух уроков единицы ещё один, «закрепление» всей единицы. Книги 1A и 1B из ваших карточек, 2A–4B по оглавлениям издательства (названия уроков). Снизу старт, вверх идут уроки. Розовая точка это урок по двум грамматикам, синяя звезда закрепление, пунктир это план вперёд.
    </p>
    <BookPlan />
  </div>
</template>

<style scoped>
.intro { margin: 14px 0 0; max-width: 62ch; font-size: 14.5px; line-height: 1.55; color: var(--muted); }
</style>
