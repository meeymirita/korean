// Пул предложений раздела «Перевод по грамматикам»: каждое предложение сайта с главной грамматикой, подмешанными темами, числом слов и уровнем.
// Пишет backend/src/translation-sets/pool.data.ts; руками не править. Запуск: node scripts/build-translation-pool.mjs (его же вызывает `npm run sync`).
// Уровень по числу корейских слов (через пробел): 1 — до 8, 2 — 9–14, 3 — 15–20, 4 — больше 20.
// Пустые клетки «грамматика × уровень» заполнены ТЕСТОВЫМИ предложениями (поле `t: 1`): они склеены из настоящих предложений той же грамматики
// через «, 그리고» и нужны, чтобы проверить страницу. Настоящие предложения: `translation-sentences.json` (в коде) и те, что Claude присылает через POST /api/materials (поля grammar и level, лежат в базе).
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { close, load } from '../tests/_load.mjs'

export const OUT = fileURLToPath(new URL('../backend/src/translation-sets/pool.data.ts', import.meta.url))
/** Настоящие предложения, написанные Claude и проверенные нейросетями (раунд 2026-12-03): `{ grammar, level, ko, ru }`, лежат в коде, а не в базе. */
export const EXTRA = fileURLToPath(new URL('./translation-sentences.json', import.meta.url))

/** Сколько тестовых предложений держать в каждой клетке уровней 2–4. С 2026-12-03 ноль по слову владельца: только настоящие предложения (тестовые склейки отключены; вернуть 8 и `npm run sync`, если снова нужна проверка страницы). */
export const TEST_PER_CELL = 0
/** Самые базовые темы: на уровне 1 они допустимы рядом с любой главной грамматикой и сами главными становятся в последнюю очередь. */
export const BASE = ['iyo', 'eun', 'iga', 'ayo', 'eul']

/** Запасные признаки для тем, которые `analyze` не размечает (поле `g` у частицы или окончания пустое). Ловят только очевидное. */
export const EXTRA_MARKS = {
  /* темы-метки (TAGS) */
  past_my: /[았었였]어요|했어요|[았었]습니다/,
  je_ga: /(^|\s)(저는|제가|저의)(\s|$)/,
  thanks: /감사합니다|감사해요|고마워요|고맙습니다/,
  date_my: /(일월|이월|삼월|사월|오월|유월|칠월|팔월|구월|시월|십일월|십이월|[월화수목금토일]요일|몇 월|며칠)/,
  next_sigan: /(^|\s)(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두) ?시(\s|[.,?!]|$|에|가|예요|이에요|까지|부터)|몇 시/,
  anie: /아니에요|이 아니|가 아니/,
  an: /(^|\s)안 \S+/,
  pos: /(^|\s)(앞|뒤|옆|위|아래|밑)(에|은|는|이|가|도)?(\s|[.,?!]|$)/,
  here: /(^|\s)(여기|거기|저기)/,
  nuga: /(^|\s)(누가|누구)/,
  ijeo: /(^|\s)(이것|그것|저것|이거|그거|저거)/,
  juse: /주세요/,
  past: /[았었였]어요|했어요|[았었]습니다/,
  counters: /(^|\s)(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열) ?(개|병|잔|그릇|명)(\s|[.,?!]|$|을|를|이|가)/,
  price: /(^|\s)[가-힣\d]+ 원/,
  num_sino: /(^|\s)[일이삼사오육칠팔구십백천만]{1,6} ?(원|층|호|번)(\s|[.,?!]|$|에|이|은|는|을|를|짜리)/,
  num_native: /(^|\s)(하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열)(\s|[.,?!]|$|예요|이에요)|(^|\s)(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두) ?(개|병|잔|그릇)(\s|[.,?!]|$|을|를|이|가)/,
  q_words: /(^|\s)(뭐|무엇|어디|언제|몇)/,
  next_gachi: /(^|\s)같이(\s|[.,?!]|$)/,
  next_mot: /(^|\s)못 \S/,
  b9_eu: /(^|\s)(?:(?:아|배고)(?:파요|팠어요)|(?:바|나)(?:빠요|빴어요)|예(?:뻐요|뻤어요)|써요|썼어요|꺼요|껐어요)(?=\s|[.,?!]|$)/,
  next_bieup: /[가-힣](워요|웠어요)(\s|[.,?!]|$)/,
}

/** Темы-метки: предложение показывается в их списке, если содержит их, но главной темой не становится (звуки, даты и «лёгкие» темы не должны отбирать предложения у грамматики). */
export const TAGS = ['past_my', 'je_ga', 'thanks', 'ui', 'wagwa_my', 'date_my', 'yeon', 'pyeong', 'assim', 'rieul', 'num_sino', 'num_native']

/** Слоги слова: [начальная, гласная, конечная] (индексы ㄱ…ㅎ, ㅏ…ㅣ, 받침) или null для не хангыля. */
const L = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const T = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
const syl = ch => {
  const c = ch.charCodeAt(0) - 0xac00
  return c < 0 || c > 11171 ? null : { i: L[Math.floor(c / 588)], f: T[c % 28] }
}
const tokens = ko => ko.split(/[\s.,?!]+/).filter(Boolean).map(t => [...t].map(syl))
/** Есть ли в слове пара соседних слогов, для которой верно условие. */
const pair = (ko, ok) => tokens(ko).some(t => t.some((a, k) => a && t[k + 1] && ok(a, t[k + 1], k)))
const HAS = (ko, ok) => tokens(ko).some(t => t.some(a => a && ok(a)))

export const EXTRA_MARKS_FN = {
  /** 연음: конечная согласная и следующий слог на ㅇ внутри слова (한국어, 음악) */
  yeon: ko => pair(ko, (a, b) => a.f && a.f !== 'ㅇ' && b.i === 'ㅇ'),
  /** 동화: ㄱ / ㄷ / ㅂ-подобная конечная и следующий ㄴ или ㅁ (합니다, 학년) */
  assim: ko => pair(ko, (a, b) => 'ㄱㄲㅋㄷㅅㅆㅈㅊㅌㅂㅍㄳㅄ'.includes(a.f.charAt(0) || '-') && 'ㄴㅁ'.includes(b.i)),
  /** 평음: ㄱ ㄷ ㅂ ㅈ в середине слова после гласной или ㄴ ㄹ ㅁ ㅇ звучит звонко (아기, 바다, 친구) */
  pyeong: ko => pair(ko, (a, b) => 'ㄱㄷㅂㅈ'.includes(b.i) && (!a.f || 'ㄴㄹㅁㅇ'.includes(a.f))),
  /** ㄹ: в слове есть ㄹ в начале слога или в конце */
  rieul: ko => HAS(ko, a => a.i === 'ㄹ' || a.f === 'ㄹ'),
}

/** Относится ли предложение к грамматике (так же считает сервер). */
export const inGrammar = (s, g) => s.g === g || (TAGS.includes(g) && s.x.includes(g))
export const levelOf = words => (words <= 8 ? 1 : words <= 14 ? 2 : words <= 20 ? 3 : 4)
export const wordsOf = ko => ko.trim().split(/\s+/).length
export const idOf = ko => 's' + createHash('sha1').update(ko).digest('hex').slice(0, 8)

/** Детерминированный перемешиватель: файл не должен меняться без причины. */
function rng(seed) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5) >>> 0) / 4294967296
}

const lowerFirst = s => s.charAt(0).toLowerCase() + s.slice(1)

/** Склеивает несколько предложений в одно длинное, как в «Мастере»: ", 그리고". */
function join(parts) {
  const ko = parts.map(p => p.ko.replace(/[.?!]$/, '')).join(', 그리고 ') + '.'
  const ru = parts.map((p, i) => (i ? lowerFirst(p.ru) : p.ru).replace(/[.?!]$/, '')).join(', и ') + '.'
  return { ko, ru }
}

export async function data() {
  const { G } = await load('/src/data/korean/grammar.ts')
  const { ptextPool } = await load('/src/game/ptext-pool.ts')
  const { analyze } = await load('/src/data/korean/parse.ts')

  const passed = G.filter(g => g.st === 'ok')
  const order = passed.map(g => g.id)
  const pos = id => order.indexOf(id)
  const okIds = new Set(order)
  const strip = s => String(s).replace(/\{[a-z]\|([^}]*)\}/g, '$1')

  /** Все пройденные темы предложения: по разбору и по запасным признакам. */
  const tagsOf = (ko, segs = analyze(ko)) => {
    const ids = new Set(segs.map(s => s.g).filter(g => g && okIds.has(g)))
    for (const sg of segs) {
      if (sg.type !== 'particle') continue
      if (sg.text === '와' || sg.text === '과') ids.add('wagwa_my')
      if (sg.text === '의') ids.add('ui')
    }
    for (const [id, re] of Object.entries(EXTRA_MARKS)) if (okIds.has(id) && re.test(ko)) ids.add(id)
    for (const [id, fn] of Object.entries(EXTRA_MARKS_FN)) if (okIds.has(id) && fn(ko)) ids.add(id)
    return [...ids].filter(i => okIds.has(i))
  }

  /** Главная тема: самая поздняя из не базовых, иначе самая поздняя из базовых. */
  const pick = ids => {
    const main = ids.filter(i => !TAGS.includes(i))
    const rest = main.filter(i => !BASE.includes(i))
    const from = rest.length ? rest : main.length ? main : ids
    return from.slice().sort((a, b) => pos(b) - pos(a))[0]
  }

  const real = []
  for (const p of ptextPool()) {
    const ids = tagsOf(p.ko)
    if (!ids.length) continue
    const w = wordsOf(p.ko)
    const main = pick(ids)
    real.push({ id: idOf(p.ko), ko: p.ko, ru: p.ru, g: main, x: ids.filter(i => i !== main).sort((a, b) => pos(a) - pos(b)), w, l: levelOf(w) })
  }

  // написанные отдельно: главная грамматика задана, остальные темы ищем разбором (так же попадают в списки тем-меток)
  const have = new Set(real.map(r => r.ko))
  for (const e of JSON.parse(readFileSync(EXTRA, 'utf8'))) {
    if (have.has(e.ko) || !okIds.has(e.grammar)) continue
    have.add(e.ko)
    const ids = tagsOf(e.ko)
    const w = wordsOf(e.ko)
    real.push({ id: idOf(e.ko), ko: e.ko, ru: e.ru, g: e.grammar, x: ids.filter(i => i !== e.grammar).sort((a, b) => pos(a) - pos(b)), w, l: levelOf(w) })
  }

  // тестовые предложения для пустых клеток уровней 2–4
  const seen = new Set(real.map(r => r.ko))
  const test = []
  const short = real.filter(r => r.w <= 8)
  for (const g of order) {
    const own = short.filter(r => r.g === g || r.x.includes(g))
    if (own.length < 3) continue
    const have = { 2: 0, 3: 0, 4: 0 }
    for (const r of real) if (r.g === g && r.l > 1) have[r.l]++
    for (const level of [2, 3, 4]) {
      const rand = rng(`${g}-${level}`)
      let tries = 0
      while (have[level] < TEST_PER_CELL && tries++ < 400) {
        const parts = []
        const used = new Set()
        let cur = { ko: '', ru: '' }
        // берём предложения, пока число слов не дойдёт до нужного уровня; хотя бы одно из них главной грамматики
        const first = own[Math.floor(rand() * own.length)]
        parts.push(first)
        used.add(first.ko)
        while (levelOf(wordsOf((cur = join(parts)).ko)) < level && parts.length < 9) {
          const pool = rand() < 0.7 ? own : short
          const next = pool[Math.floor(rand() * pool.length)]
          if (used.has(next.ko)) continue
          used.add(next.ko)
          parts.push(next)
        }
        const w = wordsOf(cur.ko)
        if (levelOf(w) !== level || seen.has(cur.ko)) continue
        const segs = analyze(cur.ko)
        if (segs.some(s => s.type === 'unknown')) continue
        const ids = tagsOf(cur.ko, segs)
        seen.add(cur.ko)
        test.push({ id: idOf(cur.ko), ko: cur.ko, ru: cur.ru, g, x: ids.filter(i => i !== g).sort((a, b) => pos(a) - pos(b)), w, l: level, t: 1 })
        have[level]++
      }
    }
  }

  const grammars = passed.map(g => ({ id: g.id, ko: strip(g.ko), ru: strip(g.ru) }))
  const sentences = [...real, ...test].sort((a, b) => pos(a.g) - pos(b.g) || a.l - b.l || a.ko.localeCompare(b.ko))
  return { grammars, sentences, realCount: real.length, testCount: test.length }
}

export async function build() {
  const { grammars, sentences } = await data()
  const rows = sentences.map(s => JSON.stringify(s)).join(',\n')
  return `// Файл создаёт scripts/build-translation-pool.mjs из данных сайта, руками не править.
// Раздел «Перевод по грамматикам»: id, ko, ru, g (главная грамматика), x (подмешанные), w (слов), l (уровень 1–4), t (1 = тестовое, склеено из настоящих).
/** Пройденные грамматики в порядке прохождения. */
export const TR_GRAMMARS: { id: string; ko: string; ru: string }[] = ${JSON.stringify(grammars)}
/** Предложения пула. */
/** Темы-метки: их список составляют предложения, где они подмешаны (поле x), а не только где они главные. */
export const TR_TAGS: string[] = ${JSON.stringify(TAGS)}
export const TR_POOL_JSON = ${JSON.stringify(`[\n${rows}\n]\n`)}
`
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = await build()
  writeFileSync(OUT, out)
  const { grammars, realCount, testCount } = await data()
  console.log(`${OUT}: ${grammars.length} грамматик, ${realCount} настоящих и ${testCount} тестовых предложений`)
  await close()
}
