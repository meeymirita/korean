// Метка «это браузер с JavaScript»: cookie `kv` на год. Роботы-сборщики без JavaScript её не ставят, и защита словаря (lib/scrapeGuard.ts) это учитывает.
export default defineNuxtPlugin(() => {
  try {
    if (!/(?:^|;\s*)kv=1/.test(document.cookie)) document.cookie = 'kv=1; path=/; max-age=31536000; SameSite=Lax'
  } catch {
    /* cookie запрещены: просто без метки */
  }
})
