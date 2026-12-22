<script setup lang="ts">
import Icon from '@/components/Icon.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import '@/assets/home/fonts.css'
import day from '@/assets/home/seoul-day.webp'
import sunset from '@/assets/home/seoul-sunset.webp'
import { PHRASES } from '@/data/phrases'
import yunaImg from '@/assets/home/yuna.webp'
import yuna720 from '@/assets/home/yuna-720.webp'
import HomeGuideDrawer from '@/components/home/HomeGuideDrawer.vue'
import { D } from '@/data/korean/words'
import { RULES_COUNT } from '@/data/korean/grammar'
import { useToastStore } from '@/stores/toast'
import { HOME_LINKS, HOME_MORE, useHome, useHomePicks } from '@/composables/useHome'
import { withSeed } from '@/lib/seeded'
import MosaicWall from '@/components/home/MosaicWall.vue'
import WallText from '@/components/home/WallText.vue'
import { useHomeMode } from '@/composables/useHomeMode'

const { progress, days, hello, due, dueText } = useHome()
/** Без входа в меню главной только «Большой словарь»; остальные ссылки (Словарь, Грамматика, Памятка, Чтение) видны вошедшим. */
const homeLinks = computed(() => (progress.unlocked ? HOME_LINKS : HOME_LINKS.filter(l => l.to === '/dict')))
const { seed, rule: HOME_RULE, phrase: HOME_PHRASE } = useHomePicks()
const evening = ref(false)
const paused = ref(false)
const phraseIndex = ref(PHRASES.findIndex(p => p.ko === HOME_PHRASE.ko))
const phrase = computed(() => PHRASES[phraseIndex.value] ?? HOME_PHRASE)
const guide = ref(false)
/** Режим «только картинка и кнопка Войти» (включает владелец в «Настройках»); читается при отрисовке на сервере */
const homeMode = await useHomeMode()
const minimal = computed(() => homeMode.value.minimal)
const wall = computed(() => homeMode.value.items)
/**
 * Кнопка видео-обзора скрыта по просьбе владельца (2026-11-14): вместо неё ссылка на «О платформе». Окно и видео оставлены:
 * чтобы вернуть кнопку, поставь `SHOW_DEMO = true`.
 */
const SHOW_DEMO = false
/** Окно с видео-обзором платформы: видео грузится, только когда окно открыто. */
const demo = ref(false)
/** Файл лежит в public/: путь строкой, чтобы сборка не пыталась его подключать как модуль. */
const DEMO_SRC = '/demo.webm'
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') demo.value = false
}
const demoVideo = ref<HTMLVideoElement>()
/** Звук без нажатия браузеры не разрешают: если запуск со звуком отклонён, включаем без звука (звук включается значком в плеере). */
const mutedStart = ref(false)
watch(demo, open => {
  if (!open) return
  mutedStart.value = false
  void nextTick(async () => {
    const v = demoVideo.value
    if (!v) return
    try {
      await v.play()
    } catch {
      v.muted = true
      mutedStart.value = true
      void v.play().catch(() => undefined)
    }
  })
})
/** Видео-обзор открывается только по ссылке «посмотреть видео-демонстрацию»: само при заходе не показывается (решение владельца, 2026-11-09). */
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
const toast = useToastStore()
/** Слово дня: другое после каждой перезагрузки страницы (от того же зерна, что и фраза: одинаково на сервере и в браузере). */
const word = withSeed(seed + ':word', () => D[Math.floor(Math.random() * D.length)]!)
/** Карточка слова переворачивается по нажатию: видно перевод. */
const flipped = ref(false)
const wordLink = computed(() => (word.k ? { path: '/korean/words', query: { q: word.k } } : '/korean/words'))
</script>

<template>
  <!-- только картинка и кнопка «Войти»: заголовок спрятан для поисковиков и чтецов экрана -->
  <main v-if="minimal" class="home home-solo">
    <h1 class="sr-only">우리말 · Тихое пространство для корейского</h1>
    <RouterLink to="/korean/home" class="solo-enter">{{ progress.unlocked ? 'Платформа' : 'Войти' }}</RouterLink>
    <MosaicWall v-if="wall.length" :items="wall" />
    <img v-else class="solo-img" :src="yunaImg" :srcset="`${yuna720} 720w, ${yunaImg} 1372w`" sizes="100vw" alt="" fetchpriority="high" draggable="false" data-si-skip />
    <WallText :t="homeMode" />
  </main>
  <main v-else class="home home-light" :class="{ evening, paused }">
    <div class="stage">
      <div class="landscape" aria-hidden="true" data-no-motion>
        <img :src="day" alt="" fetchpriority="high" data-si-skip />
        <img class="sunset" :src="sunset" alt="" fetchpriority="low" data-si-skip />
        <i v-for="n in 24" :key="n" :style="{ left: (n * 37 % 111) + '%', animationDelay: -n * 2.73 + 's', animationDuration: 9 + n % 8 + 's' }"></i>
      </div>
      <header class="topbar">
        <div class="brand">
          <span class="mark">✳︎</span>
          <span class="name ko">우리말</span>
        </div>
        <nav class="nav" :class="{ member: progress.unlocked }">
          <template v-if="progress.unlocked">
            <RouterLink to="/about">О платформе</RouterLink>
            <RouterLink to="/history" class="hide-sm">История изменений</RouterLink>
            <RouterLink to="/growth" class="hide-sm">Рост платформы</RouterLink>
          </template>
          <RouterLink v-for="l in homeLinks" :key="l.to" :to="l.to" class="hide-sm">{{ l.title }}</RouterLink>
          <RouterLink to="/korean/home" class="enter">{{ progress.unlocked ? 'Платформа →' : 'Войти →' }}</RouterLink>
        </nav>
      </header>

      <section class="center">
        <div class="kick-row">
          <div class="kicker"><Icon name="sakura" /> {{ days }}-й день с начала пути</div>
          <button v-if="SHOW_DEMO" type="button" class="demo-link" aria-haspopup="dialog" @click="demo = true">▶ посмотреть видео-демонстрацию</button>
          <RouterLink v-else-if="progress.unlocked" to="/about" class="demo-link">о платформе →</RouterLink>
        </div>

        <h1 class="title">
          Корейский<br />
          <em>каждый день<svg viewBox="0 0 400 24" aria-hidden="true"><path d="M4 20Q170 -5 394 10" pathLength="1" /></svg></em>
        </h1>

        <div class="actions">
          <RouterLink to="/korean/home" class="btn-main">Продолжить <span class="arrow">→</span></RouterLink>
          <template v-if="progress.unlocked">
            <button class="link" aria-haspopup="dialog" @click="guide = true">что здесь есть</button>
            <RouterLink to="/korean/cabinet" class="link">{{ hello.title }}</RouterLink>
          </template>
        </div>

        <RouterLink v-if="due" to="/korean/review" class="due">
          <span class="due-dot"></span>Пора повторить {{ dueText }}<span class="arrow">→</span>
        </RouterLink>

        <div class="more">
          <template v-if="progress.unlocked">
            <RouterLink to="/history" class="link show-sm">История изменений</RouterLink>
            <RouterLink to="/growth" class="link show-sm">Рост платформы</RouterLink>
          </template>
          <RouterLink v-for="l in homeLinks" :key="l.to" :to="l.to" class="link show-sm">{{ l.title }}</RouterLink>
          <template v-if="progress.unlocked">
            <RouterLink v-for="m in HOME_MORE" :key="m.to" :to="m.to" class="link">{{ m.title }}</RouterLink>
          </template>
        </div>
      </section>

      <div class="weather" data-no-motion>
        <button class="sun" type="button" :aria-pressed="evening" aria-label="Закат в Сеуле" @click="evening = !evening">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>
          </svg>
          {{ evening ? 'Вернуть день' : 'Включить закат' }}
        </button>
        <button class="pause" type="button" :aria-label="paused ? 'Запустить лепестки' : 'Остановить лепестки'" @click="paused = !paused">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="paused ? 'M7 4l12 8-12 8Z' : 'M8 5v14m8-14v14'" /></svg>
        </button>
      </div>
      <aside class="notes">
        <button class="note phrase" type="button" aria-label="Следующая фраза" @click="phraseIndex = (phraseIndex + 1) % PHRASES.length">
          <span class="lbl"><svg viewBox="0 0 24 24"><path d="M3 11a9 8 0 1 1 5 7l-5 2 1-5Z M8 10h8m-8 4h4"/></svg>Фраза дня</span>
          <span :key="phrase.ko" class="pair" aria-live="polite">
            <span class="val ko">{{ phrase.ko }}</span>
            <span class="hint">{{ phrase.ru }}</span>
          </span>
          <span class="corner" aria-hidden="true">↻</span>
        </button>

        <div class="note flip" :class="{ on: flipped }">
          <button type="button" class="flip-btn" :aria-pressed="flipped" aria-label="Слово дня: нажми, чтобы перевернуть карточку" @click="flipped = !flipped">
            <span class="face front">
              <span class="lbl"><svg viewBox="0 0 24 24"><path d="M3 6q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 7v14"/></svg>Слово дня</span>
              <span class="val ko">{{ word.k }}</span>
              <span class="hint">{{ word.r }}</span>
            </span>
            <span class="face back">
              <span class="lbl">Перевод</span>
              <span class="val">{{ word.t }}</span>
              <span class="hint">{{ word.r }}</span>
            </span>
          </button>
          <span class="corner" aria-hidden="true">⇄</span>
          <RouterLink :to="wordLink" class="flip-more">в словарь →</RouterLink>
        </div>

        <RouterLink :to="HOME_RULE.to" class="note grammar" :title="HOME_RULE.label">
          <span class="corner" aria-hidden="true">↗</span>
          <span class="lbl"><svg viewBox="0 0 24 24"><path d="M3 21l5-1L21 7l-4-4L4 16ZM14 6l4 4M4 16l4 4"/></svg>Грамматика</span>
          <span class="val ko">{{ HOME_RULE.rule }}</span>
          <span class="hint ko">{{ HOME_RULE.examples }}</span>
        </RouterLink>
      </aside>

      <footer class="footer">
        <div class="meta">
          <span><b v-count="D.length">{{ D.length }}</b> слов</span>
          <span><b v-count="RULES_COUNT">{{ RULES_COUNT }}</b> правил</span>
          <span>вопросы — <a href="https://t.me/meeymirita" target="_blank" rel="noopener">@meeymirita</a></span>
        </div>
        <p class="foot-note">* Отображается только пройденный материал автором, новое появляется по мере изучения.</p>
        <span class="seal"><i></i>made with <Icon name="sakura" /> · <span class="ko">우리말</span></span>
      </footer>
    </div>

    <HomeGuideDrawer v-if="progress.unlocked" v-model="guide" />

    <Teleport to="body">
      <div v-if="demo" class="demo-back" @click.self="demo = false">
        <div class="demo-box" role="dialog" aria-modal="true" aria-label="Видео-демонстрация платформы">
          <button type="button" class="demo-x" aria-label="Закрыть" @click="demo = false">✕</button>
          <video ref="demoVideo" class="demo-video" :src="DEMO_SRC" controls autoplay playsinline preload="auto"></video>
          <p class="demo-cap">Обзор платформы: все страницы и вкладки (кабинет, «Сегодня», словарь, грамматика, справочник, тренажёры, игра), а в конце тёмная тема и скрытие бокового меню. Данные в видео демонстрационные, со звуком (музыка).<span v-if="mutedStart"> Браузер включил видео без звука: нажми на значок динамика в плеере.</span></p>
        </div>
      </div>
    </Teleport>
  </main>
</template>

<style scoped>
.home {
  --ink: #1e2350; --soft: #8b8fc4; --line: rgba(120, 110, 200, .16); --accent: #d64da9; --accent2: #6a5cd0; --cream: #fbf8ff;
  position: fixed; inset: 0; overflow: auto; color: var(--ink); background: var(--cream); word-break: keep-all;
  font-family: 'Inter', 'Archivo', 'Noto Sans KR', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
.home::before { content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none;
  background:
    radial-gradient(circle at 92% 4%, rgba(201, 228, 255, .55) 0, transparent 30%),
    radial-gradient(circle at 4% 96%, rgba(255, 209, 236, .5) 0, transparent 28%),
    radial-gradient(circle at 50% 50%, rgba(224, 212, 255, .35) 0, transparent 60%); }
.home-solo { display: grid; place-items: center; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.solo-enter { position: fixed; top: 20px; right: 24px; z-index: 5; padding: 9px 20px; border: 1px solid var(--ink); border-radius: 22px; font-weight: 600; font-size: 13px; background: rgba(255, 255, 255, .82); backdrop-filter: blur(8px); box-shadow: 0 6px 20px rgba(30, 35, 80, .18); transition: .22s; }
.solo-enter:hover { background: var(--ink); color: #fff; }
.solo-img { position: relative; z-index: 2; display: block; max-width: 100vw; max-height: 100vh; object-fit: contain; }
.home :lang(ko), .home .ko { font-family: 'Noto Sans KR', 'Archivo', sans-serif; }
.home a { color: inherit; text-decoration: none; }
.home button { font: inherit; cursor: pointer; border: 0; color: inherit; background: none; }

.home-light { --ink:#242345; --soft:#565975; --accent:#be427c; --accent2:#6054bb; background:#fffafd; }
.home-light::before { display:none; }
.stage { position:relative; isolation:isolate; display:grid; grid-template-rows:auto 1fr auto auto auto; min-height:100%; padding:0 max(6vw,(100vw - 1500px)/2); }
.landscape { position:absolute; inset:0 0 0; grid-row:1/4; bottom:-110px; overflow:hidden; pointer-events:none; z-index:-1; background:#eff5ff; }
.landscape img { position:absolute; width:100%; height:100%; object-fit:cover; object-position:70% 50%; }
.landscape .sunset { opacity:0; transition:opacity 1.4s; }
.evening .sunset { opacity:1; }
.landscape::after { content:''; position:absolute; inset:0; background:linear-gradient(0deg,#fffafd,transparent 17%),linear-gradient(90deg,#fffcffce 0%,#fffbfd94 30%,transparent 56%); }
.landscape i { position:absolute; top:-5%; width:16px; height:10px; border-radius:95% 0 90% 15%; background:linear-gradient(140deg,#fff2f8,#ffa4ca 60%,#ef84af); animation:drift linear infinite; }
.landscape i:nth-child(3n){ width:9px; height:6px; }
.landscape i:nth-child(4n){ filter:blur(1.7px); width:23px; height:14px; }
.paused i { animation-play-state:paused; }
@keyframes drift {
  0% { transform:translate(6vw,0) rotate(0deg); }
  30% { transform:translate(-3vw,26vh) rotate(120deg) rotateX(120deg); }
  70% { transform:translate(-8vw,60vh) rotate(280deg) rotateX(330deg); }
  100% { transform:translate(-21vw,115vh) rotate(510deg) rotateX(470deg); }
}
.topbar,.nav,.brand,.kicker,.actions,.more,.weather,.home .weather button,.lbl,.btn-main,.kick-row { display:flex; align-items:center; }
.topbar { justify-content:space-between; gap:20px; padding-top:clamp(22px,3.8vh,44px); }
.brand { gap:9px; font-size:26px; font-weight:800; letter-spacing:-1px; }
.mark { color:#ed629b; line-height:1; font-size:36px; transition:transform .65s; }
.brand:hover .mark { transform:rotate(120deg); }
.nav,.weather { padding:5px; background:#ffffffd9; border-radius:32px; border:1px solid white; backdrop-filter:blur(15px); box-shadow:0 5px 25px #3029460d; }
.nav { gap:1.55vw; padding-left:22px; font-size:14px; font-weight:600; }
.nav a:hover,.link:hover { color:var(--accent); }
.nav .enter,.home .btn-main { color:white; background:var(--ink); border-radius:32px; transition:background .3s,transform .3s; }
.nav .enter { padding:11px 22px; }
.nav .enter:hover,.home .btn-main:hover { background:#554488; color:white; transform:translateY(-3px); }
.center { align-self:center; padding:clamp(36px,6vh,98px) 0 30px; max-width:55%; }
.kick-row,.actions,.more { gap:12px 20px; flex-wrap:wrap; }
.kicker,.demo-link,.link { font-size:14px; font-weight:600; }
.kicker { gap:9px; color:#64446a; }
.kicker :deep(img) { width:21px; height:21px; }
.title { margin:20px 0 54px; font-size:clamp(68px,min(7.7vw,12vh),135px); font-weight:760; line-height:.97; letter-spacing:-.045em; }
.title em { position:relative; color:#a03e78; font:italic 1.01em/1.03 Georgia,serif; letter-spacing:-.038em; white-space:nowrap; }
.title svg { position:absolute; width:94%; left:4%; bottom:-10%; fill:none; stroke:#f591b5; stroke-width:4; stroke-linecap:round; stroke-dasharray:1; animation:draw 1.2s .35s ease-out backwards; }
@keyframes draw { from { stroke-dashoffset:1; } }
.btn-main { padding:16px 27px; gap:30px; width:max-content; font-size:17px; font-weight:600; box-shadow:0 9px 24px #30264a24; }
.arrow { font-size:1.4em; line-height:1; transition:transform .3s; }
.btn-main:hover .arrow { transform:translateX(6px); }
.more:not(:empty) { margin-top:15px; }
.show-sm { display:none; }
.weather { justify-self:end; margin:-76px 0 30px; }
.home .weather button { justify-content:center; gap:9px; font-size:13px; font-weight:650; height:34px; padding:0 13px; border-radius:22px; }
.home .weather .pause { width:34px; padding:0; background:#ebe9f9; }
.home .weather button:hover { background:#ffe0eb; }
.weather svg,.lbl svg { width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linejoin:round; stroke-linecap:round; }
.sun svg { color:#c96918; transition:transform .8s; }
.evening .sun svg { transform:rotate(135deg); }
.notes { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:20px; }
.notes .note { --tint:#ae4073; position:relative; display:grid; align-content:start; text-align:left; padding:24px 28px; border:1px solid #fff; background:linear-gradient(120deg,#fffbfdfc,#ffedf5ef); backdrop-filter:blur(18px); box-shadow:0 12px 36px #54376c10; border-radius:24px; transition:translate .3s,box-shadow .3s; }
.notes .flip { --tint:#4564ae; background:linear-gradient(120deg,#f9fdfffc,#e8f4ffef); perspective:900px; }
.notes .grammar { --tint:#7152b4; background:linear-gradient(120deg,#fdfbfffc,#f1ebffef); }
.note:hover { translate:0 -5px; box-shadow:0 17px 38px #54376c20; }
.lbl { gap:9px; font-size:14px; color:var(--tint); font-weight:650; }
.val,.hint { display:block; overflow-wrap:anywhere; }
.val { font-weight:750; font-size:clamp(20px,1.85vw,32px); line-height:1.3; margin:17px 0 6px; letter-spacing:-.025em; }
.hint { color:var(--soft); font-size:15px; line-height:1.45; }
.pair { animation:turn .45s; }
@keyframes turn { from { opacity:0; transform:translateY(8px); } }
.corner { position:absolute; top:15px; right:18px; width:34px; line-height:34px; border-radius:50%; text-align:center; font-size:21px; background:#ffffffbc; color:var(--tint); pointer-events:none; transition:transform .4s; }
.phrase:hover .corner { transform:rotate(90deg); }
.home .flip-btn { display:grid; padding:0; text-align:left; transform-style:preserve-3d; transition:transform .5s; }
.flip.on .flip-btn { transform:rotateY(180deg); }
.face { grid-area:1/1; backface-visibility:hidden; }
.back { transform:rotateY(180deg); }
.flip .hint { padding-right:86px; }
.flip-more { position:absolute; bottom:25px; right:24px; font-size:13px; color:var(--tint); }
.flip-more:hover { text-decoration:underline; }
.due { display: inline-flex; align-items: center; gap: 8px; margin-top: 16px; padding: 7px 14px; border-radius: 99px; background: rgba(255, 183, 206, .28);
  color: var(--ink); font-size: 12.5px; font-weight: 600; transition: .2s; }
.due:hover { background: rgba(255, 183, 206, .5); }
.due .arrow { transition: .2s; }
.due:hover .arrow { transform: translateX(3px); }
.due-dot { width: 8px; height: 8px; border-radius: 50%; background: #e86f95; }
@media (prefers-reduced-motion: reduce) { .flip-btn { transition: none; } }

.footer { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap;
  padding-top: clamp(14px, 2vh, 20px); border-top: 1px solid var(--line); font-size: 10.5px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--soft); }
.footer .meta { display: flex; gap: clamp(14px, 2vw, 28px); flex-wrap: wrap; }
.footer .foot-note { flex: 1 1 auto; margin: 0; text-align: center; white-space: nowrap; text-transform: none; letter-spacing: 0; font-size: 11.5px; }
.footer .meta b { color: var(--ink); font-weight: 600; }
.footer a { color: var(--accent2); text-transform: none; letter-spacing: 0; font-weight: 600; }
.footer a:hover { color: var(--accent); }
.footer .seal { display: inline-flex; align-items: center; gap: 8px; }
.footer .seal i { width: 8px; height: 8px; border-radius: 50%; background: #b6e7c9; box-shadow: 0 0 0 3px rgba(182, 231, 201, .3); display: inline-block; }

.footer { padding:28px 0; border:0; letter-spacing:0; text-transform:none; font-size:12px; }
@media (max-width:1280px) {
  .nav { gap:13px; font-size:12px; }
  .stage { padding-inline:4vw; }
}
@media (max-width:1100px) {
  .weather { margin-top:0; }
  .hide-sm { display:none; }
  .show-sm { display:inline; }
  .nav:not(.member) a[href="/dict"] { display:inline; }
  .stage:not(:has(.member)) .more a[href="/dict"] { display:none; }
  .footer .foot-note { white-space:normal; flex-basis:100%; order:3; }
  .notes { gap:10px; }
  .notes .note { padding:20px; }
  .flip-more { position:static; margin-top:10px; }
  .landscape img { object-position:67% 50%; }
  .landscape::after { background:linear-gradient(0deg,#fffafd,transparent 20%),linear-gradient(90deg,#fffafdfc,#fffafdaf 38%,transparent 70%); }
}
@media (max-width:760px) {
  .stage { grid-template-rows:auto auto auto auto auto; padding-inline:5vw; }
  .brand { gap:4px; font-size:20px; }
  .mark { font-size:25px; }
  .nav { gap:10px; padding:4px 4px 4px 12px; }
  .nav .enter { padding:9px 12px; }
  .center { max-width:100%; padding:40px 0 0; }
  .title { font-size:min(14.5vw,82px); margin:14px 0 42px; }
  .btn-main { padding:14px 22px; font-size:15px; }
  .weather { margin:155px 0 18px; justify-self:start; }
  .notes { grid-template-columns:1fr; gap:14px; }
  .landscape { background:linear-gradient(#ecf5ff,#fff6fa); bottom:-65px; }
  .landscape img { top:auto; bottom:0; height:510px; object-position:76% 50%; mask-image:linear-gradient(transparent,#000 38%); }
  .landscape::after { background:linear-gradient(0deg,#fffafd,transparent 12%,transparent 30%,#fffafd70 55%,transparent 85%),linear-gradient(90deg,#fffafd9c,transparent 82%); }
  .more,.actions { gap:12px; }
  .link { text-shadow:0 0 6px white; }
  .flip-more { position:absolute; bottom:20px; }
  .footer .foot-note { text-align:left; }
}
@media (max-width:400px) {
  .nav a[href="/about"] { font-size:10px; }
  .title { font-size:14vw; }
  .nav { font-size:11px; gap:6px; padding-left:8px; }
  .topbar { gap:6px; }
}
@media (prefers-reduced-motion:reduce) {
  .home-light *, .home-light button { transition:none !important; animation:none !important; }
  .landscape i,.home .weather .pause { display:none; }
}
</style>

<style>
/* для тех, кто выбрал тёмную тему: пока страница оживает и заменяется на новую главную, светлую не видно */
</style>
