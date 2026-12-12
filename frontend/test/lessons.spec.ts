import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { G } from '@/data/korean/grammar'
import { D } from '@/data/korean/words'
import { parseParts, plainKo } from '@/data/korean/kguSpec'
import { normalizeAnswer } from '@/data/korean/kguPractice'
import { analyze } from '@/data/korean/parse'
import { wordOfSegment } from '@/data/korean/word-segment'
import { ALL_LESSONS, CARD_LESSONS, GRAMMAR_LESSONS, lessonByCard, lessonOf, lessonTexts, lessonTopic } from '@/data/korean/lessons'
import { useWordWindows } from '@/composables/useWordWindows'
import LessonView from '@/views/korean/LessonView.vue'

const TOPIC = /^[a-z0-9]{1,6}-\d{1,2}$/
const HAN = /[぀-ヿ一-鿿]/

// Уроки по темам грамматики (`/korean/lesson`): данные целые, задания строятся из примеров, страница показывает список и открывает урок.
describe('уроки по темам грамматики', () => {
  it('у каждого урока своя карточка, id подходит серверу и повторов нет', () => {
    expect(GRAMMAR_LESSONS.length).toBe(4)
    expect(new Set(GRAMMAR_LESSONS.map(l => l.id)).size).toBe(GRAMMAR_LESSONS.length)
    expect(new Set(GRAMMAR_LESSONS.map(l => l.card)).size).toBe(GRAMMAR_LESSONS.length)
    for (const l of GRAMMAR_LESSONS) {
      expect(TOPIC.test(l.id), l.id).toBe(true)
      expect(G.some(g => g.id === l.card), `нет карточки ${l.card}`).toBe(true)
      expect(lessonByCard(l.card)).toBe(l)
    }
  })

  it('описания: один пропуск, верная форма не среди неверных, ошибки различимы, нет иероглифов', () => {
    for (const l of GRAMMAR_LESSONS) {
      const s = l.spec
      expect(s.ex.length, l.id).toBeGreaterThanOrEqual(6)
      expect(s.rule.length, l.id).toBeGreaterThanOrEqual(4)
      expect(s.err?.length ?? 0, l.id).toBeGreaterThanOrEqual(2)
      expect(s.source, l.id).toContain('서울대 한국어+')
      for (const e of s.ex) {
        const gaps = e.ko.match(/\[[^\]]+\]/g) ?? []
        expect(gaps.length, `${l.id}: ${e.ko}`).toBe(1)
        expect(e.bad?.length ?? 0, `${l.id}: ${e.ko}`).toBeGreaterThanOrEqual(2)
        expect(e.bad!.includes(gaps[0]!.slice(1, -1)), `${l.id}: верная форма среди неверных ${e.ko}`).toBe(false)
        expect(new Set(e.bad).size, `${l.id}: повтор в bad ${e.ko}`).toBe(e.bad!.length)
        expect(HAN.test(e.ko + e.ru), e.ko).toBe(false)
      }
      for (const r of s.err ?? []) expect(r.wrong, l.id).not.toBe(r.right)
    }
  })

  it('задания собраны: выбор, ввод или сборка, пары и поиск ошибки; плитки и варианты без повторов', () => {
    for (const l of GRAMMAR_LESSONS) {
      const lesson = lessonOf(l)
      const kinds = new Set(lesson.tasks.map(t => t.k))
      expect(kinds.has('choose'), l.id).toBe(true)
      expect(kinds.has('build'), l.id).toBe(true)
      expect(kinds.has('match'), l.id).toBe(true)
      expect(lesson.tasks.length, l.id).toBeGreaterThanOrEqual(10)
      expect(lesson.examples.length, l.id).toBe(l.spec.ex.length)
      for (const t of lesson.tasks) {
        expect(t.why.length, `${l.id}: ${t.k}`).toBeGreaterThan(10)
        if (t.k === 'choose') {
          expect(new Set(t.opts).size, `${l.id}: варианты повторяются`).toBe(t.opts.length)
          expect(t.opts[t.a], l.id).toBeTruthy()
        }
        if (t.k === 'build') expect(new Set(t.parts).size, `${l.id}: плитки повторяются`).toBe(t.parts.length)
        if (t.k === 'type') expect(t.a.every(a => normalizeAnswer(a).length > 0), l.id).toBe(true)
      }
      expect(plainKo(l.spec.ex[0]!.ko).length).toBeGreaterThan(0)
      expect(lessonOf(l)).toBe(lesson) // собирается один раз
    }
  })

  it('пример и неверные варианты строятся так, что ответ в задании всегда виден в примере', () => {
    for (const l of GRAMMAR_LESSONS) {
      const plains = new Set(l.spec.ex.map(e => plainKo(e.ko)))
      for (const t of lessonOf(l).tasks) {
        if (t.k !== 'choose' || t.label !== 'Выбери форму') continue
        const answer = t.opts[t.a]!
        const q = t.q.split(' — ')[0]!
        expect([...plains].some(p => p === q.replace('___', answer)), `${l.id}: ${t.q}`).toBe(true)
      }
    }
  })

  it('разбор: у каждого примера есть части, вместе они дают предложение, изучаемое подсвечено', () => {
    const strip = (x: string) => x.replace(/[\s.?,!]/g, '')
    for (const l of GRAMMAR_LESSONS) {
      for (const e of l.spec.ex) {
        expect(e.parse, `${l.id}: нет разбора ${e.ko}`).toBeTruthy()
        const parts = parseParts(e.parse!)
        expect(strip(parts.map(p => p.text).join('')), `${l.id}: части не дают предложение ${e.ko}`).toBe(strip(plainKo(e.ko)))
        expect(parts.some(p => p.hit), `${l.id}: ничего не подсвечено ${e.ko}`).toBe(true)
        for (const p of parts) expect(p.gloss.length, `${l.id}: ${p.text}`).toBeGreaterThan(1)
      }
    }
  })

  it('разбор по записи: вид по приставке, частицы и реплики узнаются сами, звёздочка подсвечивает', () => {
    expect(parseParts('*w:이=этот | 책=книга | 은=тема | v:가요=идти | n:가:=реплика')).toEqual([
      { text: '이', kind: 'word', gloss: 'этот', hit: true },
      { text: '책', kind: 'word', gloss: 'книга' },
      { text: '은', kind: 'particle', gloss: 'тема' },
      { text: '가요', kind: 'verb', gloss: 'идти' },
      { text: '가:', kind: 'note', gloss: 'реплика' },
    ])
    expect(lessonOf(GRAMMAR_LESSONS[0]!).examples.every(e => e[2]?.length)).toBe(true)
  })

  it('тексты: у каждого урока диалог (10 строк) и рассказ (от 8), с переводом, слова из словаря, без иероглифов', () => {
    const NEW_FORMS = /까요$|^못$/ // формы самих тем: общий разбор их не знает
    for (const l of ALL_LESSONS) {
      const texts = lessonTexts(l.id)
      expect(texts.map(t => t.kind), l.id).toEqual(['dialog', 'story'])
      for (const t of texts) {
        expect(t.title.length, l.id).toBeGreaterThan(3)
        expect(t.note.length, l.id).toBeGreaterThan(20)
        if (t.kind === 'dialog') expect(t.lines.length, `${l.id}: ${t.title}`).toBe(10)
        else expect(t.lines.length, `${l.id}: ${t.title}`).toBeGreaterThanOrEqual(8)
        for (const [ko, ru] of t.lines) {
          expect(ko.trim() && ru.trim(), `${l.id}: ${ko}`).toBeTruthy()
          expect(HAN.test(ko + ru), ko).toBe(false)
          const unknown = analyze(ko.replace(/^[가나]: /, '')).filter(x => x.type === 'unknown' && !NEW_FORMS.test(x.text))
          expect(unknown.map(x => x.text), `${l.id}: незнакомые слова в «${ko}»`).toEqual([])
        }
      }
    }
  })

  it('блоки разбора нажимаются: слово открывает окно слова, частица и форма темы окно правила', async () => {
    const w = await mountSuspended(LessonView, { route: '/korean/lesson?c=next_gachi' })
    const wins = useWordWindows()
    wins.closeAll()
    await w.findAll('.ex .how')[0]!.trigger('click')
    const picks = w.findAll('.ex')[0]!.findAll('.part.pick')
    expect(picks.length).toBeGreaterThanOrEqual(3)
    // «같이» (слово словаря) открывает слово
    await picks[0]!.trigger('click')
    expect(wins.wins.value.at(-1)?.kind).toBe('word')
    // «에서» (частица) открывает правило
    const particle = w.findAll('.ex')[0]!.find('.part.particle')
    expect(particle.classes()).toContain('pick')
    await particle.trigger('click')
    expect(wins.wins.value.at(-1)?.kind).toBe('rule')
    // «Слово словаря не найдено» не нажимается: реплики-пояснения без кнопки
    for (const d of w.findAll('.part.note')) expect(d.element.tagName).toBe('DIV')
    wins.closeAll()
    w.unmount()
  })

  it('формы самой темы (갈까요) открывают карточку темы урока', async () => {
    const w = await mountSuspended(LessonView, { route: '/korean/lesson?c=next_lkka' })
    const wins = useWordWindows()
    wins.closeAll()
    await w.findAll('.ex .how')[0]!.trigger('click')
    const hit = w.findAll('.ex')[0]!.find('.part.hit')
    expect(hit.classes()).toContain('pick')
    await hit.trigger('click')
    expect(wins.wins.value.at(-1)).toMatchObject({ kind: 'rule', g: 'next_lkka' })
    wins.closeAll()
    w.unmount()
  })

  it('уроки из карточек: по одному на каждую тему 1A, id подходят серверу, содержание из карточки', () => {
    const a = G.filter(g => g.bk && /^\d+-\d/.test(g.bk))
    expect(ALL_LESSONS.length).toBe(a.length)
    expect(new Set(ALL_LESSONS.map(l => l.id)).size).toBe(a.length)
    expect(new Set(ALL_LESSONS.map(l => l.card)).size).toBe(a.length)
    for (const l of CARD_LESSONS) {
      expect(l.id, l.card).toMatch(/^[a-z0-9]{1,6}-\d{1,2}$/)
      expect(l.unit, l.card).toMatch(/^Единица \d · \d-\d/)
      const L = lessonOf(l)
      expect(L.formula.length, l.card).toBeGreaterThan(3)
      expect(L.rule.length, l.card).toBeGreaterThanOrEqual(1)
      expect(L.examples.length, l.card).toBeGreaterThanOrEqual(4)
      expect(L.tasks.length, l.card).toBeGreaterThanOrEqual(5)
      const all = JSON.stringify(L)
      expect(all, l.card).not.toMatch(/\{[a-z]+\||\*\*|<[a-z/]/)
      expect(HAN.test(all), l.card).toBe(false)
    }
  })

  it('уроки из карточек: пропуск стоит в примере, части разбора дают предложение, подсвечена одна часть', () => {
    const strip = (x: string) => x.replace(/[\s.?,!]/g, '')
    for (const l of CARD_LESSONS) {
      for (const e of l.spec.ex) {
        expect(/\[[^\]]+\]/.test(e.ko) || !e.ko.includes('['), `${l.card}: ${e.ko}`).toBe(true)
        if (!e.parse) continue
        const parts = parseParts(e.parse)
        expect(strip(parts.map(p => p.text).join('')), `${l.card}: ${e.ko}`).toBe(strip(plainKo(e.ko)))
        expect(parts.filter(p => p.hit).length, `${l.card}: ${e.ko}`).toBeLessThanOrEqual(1)
        for (const p of parts) expect(p.gloss.trim().length, `${l.card}: ${p.text}`).toBeGreaterThan(0)
      }
      // ошибки из предупреждений: неверное и верное разные
      for (const er of l.spec.err ?? []) expect(er.wrong, l.card).not.toBe(er.right)
      // ответ на вписывание есть в предложении
      for (const t of lessonOf(l).tasks) if (t.k === 'type' && t.label === 'Вставь слово') expect(lessonOf(l).examples.some(e => e[0].includes(t.a[0]!)), `${l.card}: ${t.a[0]}`).toBe(true)
    }
  })

  it('разбор: «살» в «서울에서 살 거예요» это «жить», а не «купить», и открывает слово 살다', async () => {
    const l = CARD_LESSONS.find(x => x.card === 'future_my')!
    const e = l.spec.ex.find(x => plainKo(x.ko) === '서울에서 살 거예요.')!
    const part = parseParts(e.parse!).find(p => p.text === '살')!
    expect(part.gloss).toContain('жить')
    expect(part.gloss).toContain('от 살다')
    const w = await mountSuspended(LessonView, { route: '/korean/lesson?c=future_my' })
    const wins = useWordWindows()
    wins.closeAll()
    await w.findAll('.ex .how')[0]!.trigger('click')
    const live = w.findAll('.ex')[0]!.findAll('.part').find(d => d.find('b').text() === '살')!
    expect(live.classes()).toContain('pick')
    await live.trigger('click')
    const last = wins.wins.value.at(-1)!
    expect(last.kind).toBe('word')
    expect(D.find(d => d.n === last.n)?.k).toBe('살다')
    wins.closeAll()
    w.unmount()
  })

  it('разбор: счётное слово 개 подписано как «штука», а не «собака»', () => {
    const glosses = CARD_LESSONS.flatMap(l => l.spec.ex.flatMap(e => (e.parse ? parseParts(e.parse) : []))).filter(p => p.text === '개').map(p => p.gloss)
    expect(glosses.length).toBeGreaterThan(0)
    for (const g of glosses) expect(g).not.toContain('собака')
  })

  it('задания: в «найди ошибку» нет двух одинаковых вариантов, при «тот / мой / вопрос» принимаются оба верных ответа', () => {
    const norm = (x: string) => x.replace(/[.,!?]/g, '') // пробел различает варианты («수요일 하고» и «수요일하고»)
    for (const l of CARD_LESSONS) {
      for (const t of lessonOf(l).tasks) {
        if (t.k !== 'choose') continue
        expect(new Set(t.opts.map(norm)).size, `${l.card}: ${t.opts.join(' | ')}`).toBe(t.opts.length)
      }
    }
    const typed = (card: string) => lessonOf(CARD_LESSONS.find(l => l.card === card)!).tasks.filter((t): t is Extract<typeof t, { k: 'type' }> => t.k === 'type')
    expect(typed('ijeo').some(t => t.a.length === 2)).toBe(true)
    expect(typed('ui').find(t => t.a[0] === '제')?.a).toContain('저의')
    expect(typed('iga').find(t => t.q.startsWith('시험'))?.a).toEqual(['이', '은'])
  })

  it('ответ на задание: пояснение одним абзацем, а не по куску в строке (корейское в «таблетках» не рвёт текст)', async () => {
    const w = await mountSuspended(LessonView, { route: '/korean/lesson?c=man' })
    // дойти по вкладкам до последней и начать задания
    for (let i = 0; i < 5 && !w.find('.go .primary').text().includes('к заданиям'); i++) await w.find('.go .primary').trigger('click')
    await w.find('.go .primary').trigger('click')
    // первое задание: выбор или ввод
    const input = w.find('.typed input')
    if (input.exists()) {
      await input.setValue('만')
      await w.find('.typed').trigger('submit')
    } else await w.find('.opt').trigger('click')
    const fb = w.find('.fb')
    expect(fb.exists()).toBe(true)
    // в блоке ответа только абзац пояснения и кнопка «Дальше»
    expect(fb.findAll(':scope > *').map(e => e.element.tagName)).toEqual(['P', 'BUTTON'])
    expect(fb.find('.why').text()).toMatch(/Верно|Пока нет/)
    w.unmount()
  })

  it('слова урока: неверные варианты сначала той же части речи (глагол к глаголам)', async () => {
    const { wordTasks, shortRu } = await import('@/data/korean/lessonWords')
    const { STUDY } = await import('@/data/korean/study')
    const { VERBS, ADJECTIVES } = await import('@/data/korean/forms')
    const known = new Set([...VERBS, ...ADJECTIVES].map(v => v.k))
    const verbs = VERBS.map(v => STUDY.find(d => d.k === v.k)).filter(Boolean).slice(0, 6) as typeof STUDY
    const others = STUDY.filter(d => !known.has(d.k)).slice(0, 8)
    const asItem = (d: (typeof STUDY)[number]) => ({ ko: d.k, ru: shortRu(d), n: d.n, plain: true })
    const items = [...verbs, ...others].map(asItem)
    const verbRu = new Set(verbs.map(d => shortRu(d)))
    const verbKo = new Set(verbs.map(d => d.k))
    let checked = 0
    for (const id of ['post-test', 'post-test-2', 'post-test-3']) {
      for (const t of wordTasks(id, items)) {
        if (t.k !== 'choose') continue
        const right = t.opts[t.a]!
        const set = verbRu.has(right) ? verbRu : verbKo.has(right) ? verbKo : null
        if (!set) continue
        checked++
        expect(t.opts.every(o => set.has(o)), `все варианты глагольные: ${t.q}: ${t.opts.join(' | ')}`).toBe(true)
      }
    }
    expect(checked, 'нашлись задания про глаголы').toBeGreaterThan(0)
  })

  it('слова урока: набор по теме (не случайный), стабильный, 15–25 заданий, плитка открывает окно слова', async () => {
    const { lessonItems, wordTasks } = await import('@/data/korean/lessonWords')
    const { STUDY } = await import('@/data/korean/study')
    const { VERBS, ADJECTIVES } = await import('@/data/korean/forms')
    const verbs = new Set(VERBS.map(v => v.k))
    const adjs = new Set(ADJECTIVES.map(v => v.k))
    const items = (card: string) => {
      const l = CARD_LESSONS.find(x => x.card === card)!
      return lessonItems(card, l.id, lessonOf(l).examples.map(e => e[0]))
    }
    for (const l of CARD_LESSONS) {
      const ws = items(l.card)
      expect(ws.length, l.card).toBeGreaterThanOrEqual(8)
      expect(ws.length, l.card).toBeLessThanOrEqual(25)
      expect(new Set(ws.map(w => w.ko)).size).toBe(ws.length)
      for (const w of ws) expect(STUDY.some(d => d.n === w.n), `${l.card}: ${w.ko}`).toBe(true)
      expect(items(l.card).map(w => w.ko)).toEqual(ws.map(w => w.ko))
      const ts = wordTasks(l.id, ws)
      expect(ts.length, l.card).toBeGreaterThanOrEqual(15)
      expect(ts.length, l.card).toBeLessThanOrEqual(25)
      expect(ts.map(t => JSON.stringify(t))).toEqual(wordTasks(l.id, ws).map(t => JSON.stringify(t)))
      const qs = ts.flatMap(t => (t.k === 'choose' || t.k === 'type' ? [t.q] : []))
      expect(new Set(qs).size, `${l.card}: повторяется вопрос`).toBe(qs.length)
      for (const t of ts) {
        if (t.k === 'choose') {
          expect(new Set(t.opts).size, `${l.card}: ${t.q}`).toBe(t.opts.length)
          expect(t.opts.length).toBe(4)
        }
        if (t.k === 'match') expect(new Set(t.pairs.map(p => p[0])).size).toBe(t.pairs.length)
      }
      const text = JSON.stringify(ts)
      for (const w of ws) expect(text.includes(w.ko) || text.includes(w.ru), `${l.card}: ${w.ko}`).toBe(true)
    }
    // темы времени, прилагательных: только глаголы или только прилагательные
    for (const c of ['future_my', 'past_my', 'ayo', 'an']) for (const w of items(c)) expect(verbs.has(w.ko), `${c}: ${w.ko}`).toBe(true)
    for (const w of items('adj')) expect(adjs.has(w.ko), `adj: ${w.ko}`).toBe(true)
    // частицы: правильная форма по последнему звуку, неверная форма отличается
    for (const w of items('eul')) {
      expect(w.ko).toMatch(/[가-힣]+(을|를)$/)
      expect(w.wrong).not.toBe(w.ko)
    }
    expect(items('eun').every(w => /(은|는)$/.test(w.ko))).toBe(true)
    expect(items('iga').some(w => /(저|나|너)가$/.test(w.ko))).toBe(false)
    expect(items('hago').every(w => w.ko.includes('하고 '))).toBe(true)
    expect(items('next_go').every(w => /고 [가-힣]+다$/.test(w.ko))).toBe(true)
    expect(items('when_e').every(w => w.ko.endsWith('에'))).toBe(true)
    expect(items('juse').every(w => w.ko.endsWith(' 주세요'))).toBe(true)
    expect(items('counters').every(w => /(개|잔|병|권|장|명|마리|그릇)$/.test(w.ko))).toBe(true)
    const w = await mountSuspended(LessonView, { route: '/korean/lesson?c=eul' })
    const chips = w.findAll('.word-card')
    expect(chips.length).toBeGreaterThanOrEqual(10)
    expect(chips[0]!.find('b').text()).toMatch(/[을를]$/)
    const wins = useWordWindows()
    wins.closeAll()
    await chips[0]!.trigger('click')
    expect(wins.wins.value.at(-1)?.kind).toBe('word')
    wins.closeAll()
    w.unmount()
  })

  it('таблицы урока: ровные, без разметки, числа верные, слова примеров из словаря, на странице видны', async () => {
    const { LESSON_TABLES } = await import('@/data/korean/lessonTables')
    const { lessonItems } = await import('@/data/korean/lessonWords')
    for (const l of CARD_LESSONS) {
      for (const t of lessonOf(l).tables ?? []) {
        for (const r of t.rows) {
          expect(r.length, `${l.card}: ${t.title ?? t.head.join('|')}`).toBe(t.head.length)
          for (const c of [...r, ...t.head]) expect(c, l.card).not.toMatch(/[{}<>]/)
        }
      }
    }
    for (const t of LESSON_TABLES.next_sigan!) {
      for (const c of t.rows.flat().filter(x => /[가-힣]/.test(x) && /[.?]$/.test(x))) {
        const unknown = analyze(c).filter(x => x.type === 'word' && !wordOfSegment(x) && !/^\d/.test(x.text))
        expect(unknown.map(x => x.text), c).toEqual([])
      }
    }
    const one = LESSON_TABLES.next_sigan!.find(t => t.title?.startsWith('Числа 1–10'))!
    expect(one.rows.map(r => r.slice(1).join('/'))).toEqual(['하나/한/일', '둘/두/이', '셋/세/삼', '넷/네/사', '다섯/다섯/오', '여섯/여섯/육', '일곱/일곱/칠', '여덟/여덟/팔', '아홉/아홉/구', '열/열/십'])
    const l = CARD_LESSONS.find(x => x.card === 'next_sigan')!
    const tables = lessonOf(l).tables!
    expect(tables.length).toBeGreaterThanOrEqual(10)
    const words = lessonItems('next_sigan', l.id, []).map(w => w.ko)
    expect(words).toHaveLength(25)
    for (const k of ['오늘', '내일', '모레', '주말', '매일', '이번 주']) expect(words).toContain(k)
    const w = await mountSuspended(LessonView, { route: '/korean/lesson?c=next_sigan' })
    expect(w.findAll('.tb').length).toBe(tables.length)
    expect(w.text()).toContain('Две системы чисел')
    w.unmount()
  })

  it('урок читается по вкладкам; у каждого урока есть таблицы; слова урока таблицей с примерами', async () => {
    for (const l of CARD_LESSONS) expect(lessonOf(l).tables?.length, `${l.card}: нет таблиц`).toBeGreaterThan(0)
    const w = await mountSuspended(LessonView, { route: '/korean/lesson?c=eun' })
    const tabs = w.findAll('.read-tabs button')
    expect(tabs.map(t => t.text().replace(/\d+$/, ''))).toEqual(['Правило', 'Таблицы', 'Примеры', 'Слова'])
    const shown = () => w.findAll('section.card').filter(s => s.attributes('style')?.includes('display: none') !== true).map(s => s.find('h3').text().replace(/\d.*$/, ''))
    expect(shown()).toEqual(['Правило'])
    // диалог и рассказ рядом только на вкладке «Правило», на остальных страница во всю ширину
    expect(w.find('.side').exists()).toBe(true)
    await tabs[1]!.trigger('click')
    expect(w.find('.side').exists()).toBe(false)
    expect(w.find('.cols').classes()).toContain('solo')
    await tabs[0]!.trigger('click')
    expect(w.find('.side').exists()).toBe(true)
    expect(w.find('.scheme').exists() || w.find('.formula').exists()).toBe(true)
    // кнопка внизу ведёт по вкладкам по очереди, к заданиям только с последней
    const go = () => w.find('.go .primary')
    expect(go().text()).toContain('Дальше: Таблицы')
    await go().trigger('click')
    expect(shown()).toEqual(['Таблицы'])
    expect(go().text()).toContain('Дальше: Примеры')
    await go().trigger('click')
    expect(shown()).toEqual(['Примеры'])
    expect(go().text()).toContain('Дальше: Слова')
    await go().trigger('click')
    expect(shown()).toEqual(['Слова урока'])
    expect(go().text()).toContain('к заданиям')
    await tabs[0]!.trigger('click')
    expect(go().text()).toContain('Дальше: Таблицы')
    await tabs[1]!.trigger('click')
    expect(shown()).toEqual(['Таблицы'])
    expect(w.find('.tb h4').text()).toBe('Какую форму выбрать')
    await tabs[3]!.trigger('click')
    expect(shown()).toEqual(['Слова урока'])
    expect(w.findAll('.word-card').length).toBeGreaterThanOrEqual(10)
    expect(w.findAll('.word-card .word-ex').length).toBeGreaterThan(0)
    w.unmount()
    const t = await mountSuspended(LessonView, { route: '/korean/lesson?c=next_sigan' })
    await t.findAll('.read-tabs button')[1]!.trigger('click')
    expect(t.findAll('.tb-grid').length).toBeGreaterThan(0)
    t.unmount()
  })

  it('окно заданий получает тему урока, а не тему учебника', () => {
    const l = GRAMMAR_LESSONS[0]!
    const topic = lessonTopic(l, '같이')
    expect(topic).toMatchObject({ id: 'lsn-1', group: 'lsn', title: '같이', page: 0 })
  })

  it('страница: все темы книги 1A по единицам, у четырёх готовых кнопка «Начать урок», у остальных «урок готовится»', async () => {
    const w = await mountSuspended(LessonView)
    const a = G.filter(g => g.bk && /^\d+-\d/.test(g.bk))
    const b = G.filter(g => g.bk?.startsWith('1B '))
    // две вкладки: открыта 1A
    expect(w.findAll('.bookTab').map(t => t.text().slice(0, 2))).toEqual(['1A', '1B'])
    expect(w.findAll('.bookTab.on').length).toBe(1)
    expect(w.findAll('.item').length).toBe(a.length)
    expect(w.findAll('.unit').length).toBe(8)
    // у каждой темы 1A есть урок
    expect(w.findAll('.go').length).toBe(a.length)
    expect(w.findAll('.item.soon').length).toBe(0)
    // единицы идут по порядку, внутри единицы по порядку книги
    expect(w.findAll('.unit h2').map(h => h.text())).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map(n => `Единица ${n}`))
    expect(w.find('.unit .item small').text()).toBe('1-1 ①')
    expect(w.text()).toContain('같이 + -아요/어요')
    w.unmount()
    // вкладка 1B (адрес ?b=1B): единицы 9–16, только карточки-заглушки
    const w2 = await mountSuspended(LessonView, { route: '/korean/lesson?b=1B' })
    expect(w2.findAll('.bookTab.on')[0]!.text()).toContain('1B')
    expect(w2.findAll('.unit h2').map(h => h.text())).toEqual([9, 10, 11, 12, 13, 14, 15, 16].map(n => `Единица ${n}`))
    expect(w2.findAll('.item').length).toBe(b.length)
    expect(w2.findAll('.go').length).toBe(0)
    expect(w2.find('.unit .item small').text()).toBe('9-1 ①')
    w2.unmount()
  })

  it('адрес ?c=<карточка> открывает урок: правило, примеры, кнопка «К урокам»', async () => {
    const w = await mountSuspended(LessonView, { route: '/korean/lesson?c=next_gachi' })
    expect(w.findAll('.item').length).toBe(0)
    expect(w.text()).toContain('К урокам')
    expect(w.text()).toContain('같이 공원에서 산책해요')
    // разбор: у каждого примера кнопка, нажатие раскрывает карточки частей, изучаемое подсвечено
    const how = w.findAll('.how')
    expect(how.length).toBe(7)
    expect(w.findAll('.ex.on').length).toBe(0)
    await how[0]!.trigger('click')
    expect(w.findAll('.ex.on').length).toBe(1)
    const first = w.findAll('.ex')[0]!
    expect(first.findAll('.part').length).toBe(4)
    expect(first.find('.part.hit').text()).toContain('같이')
    await w.find('.all').trigger('click')
    expect(w.findAll('.ex.on').length).toBe(7)
    // тексты справа: перевод открывается нажатием на строку и кнопкой «показать весь перевод»
    expect(w.findAll('.lt .text').length).toBe(2)
    expect(w.findAll('.lt .line.on').length).toBe(0)
    await w.findAll('.lt .line')[0]!.trigger('click')
    expect(w.findAll('.lt .line.on').length).toBe(1)
    await w.find('.lt .all').trigger('click')
    expect(w.findAll('.lt .text')[0]!.findAll('.line.on').length).toBe(10)
    expect(w.findAll('.lt .text')[1]!.findAll('.line.on').length).toBe(0)
    expect(w.find('.lt .dialog .who-b').exists()).toBe(true)
    w.unmount()
  })
})
