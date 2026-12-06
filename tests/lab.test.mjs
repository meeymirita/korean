import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load } from './_load.mjs'

const lab = await load('/src/data/korean/lab.ts')
const ls = await load('/src/data/korean/labSentence.ts')
after(close)

const P = id => ls.PARTICLES.find(p => p.id === id)
const spec = o => ({ ...ls.START, ...o, clauses: o.clauses ?? ls.START.clauses })
const HAN = /[぀-ヿ一-鿿]/

describe('мастерская: конструктор', () => {
  test('частица выбирается по 받침', () => {
    assert.equal(ls.attach('친구', P('topic')).text, '친구는')
    assert.equal(ls.attach('학생', P('topic')).text, '학생은')
    assert.equal(ls.attach('책', P('obj')).text, '책을')
    assert.equal(ls.attach('커피', P('obj')).text, '커피를')
    assert.equal(ls.attach('물', P('subj')).text, '물이')
    assert.equal(ls.attach('카페', P('subj')).text, '카페가')
    assert.equal(ls.attach('엄마', P('wa')).text, '엄마와')
    assert.equal(ls.attach('선생님', P('wa')).text, '선생님과')
    assert.equal(ls.attach('선생님', P('hago')).text, '선생님하고')
  })
  test('у 에, 에서, 도, 만 одна форма, у 저 с 이/가 особая', () => {
    assert.equal(ls.attach('집', P('to')).text, '집에')
    assert.equal(ls.attach('학교', P('at')).text, '학교에서')
    assert.equal(ls.attach('커피', P('too')).text, '커피도')
    assert.equal(ls.attach('책', P('only')).text, '책만')
    assert.equal(ls.attach('저', P('subj')).text, '제가')
    assert.equal(ls.attach('저', P('topic')).text, '저는')
  })
  test('предложение из начального выбора: слова, частицы, глагол и перевод', () => {
    const b = ls.build(ls.START)
    assert.equal(b.sentence, '저는 카페에서 커피를 마셔요.')
    assert.equal(b.ru, 'Я пью кофе в кафе.')
    assert.deepEqual(b.warnings, [])
    assert.equal(b.steps.length, 4)
  })
  test('время, «с кем», отрицание, прошедшее и будущее', () => {
    const c = [{ verb: '가다', obj: null, objP: 'obj', place: '학교', placeP: 'to' }]
    assert.equal(ls.build(spec({ time: '어제', tense: 'past', clauses: c })).sentence, '어제 저는 학교에 갔어요.')
    assert.equal(ls.build(spec({ time: '주말', tense: 'future', mate: '친구', mateP: 'hago', clauses: c })).sentence, '주말에 저는 친구하고 학교에 갈 거예요.')
    assert.equal(ls.build(spec({ neg: true, clauses: c })).sentence, '저는 학교에 안 가요.')
    assert.equal(ls.build(spec({ time: '어제', tense: 'past', clauses: c })).ru, 'Вчера я ходил(а) в школу.')
    assert.equal(ls.build(spec({ tense: 'future', clauses: c })).ru, 'Я пойду в школу.')
    assert.equal(ls.build(spec({ subj: '엄마', tense: 'past', clauses: c })).ru, 'Мама ходила в школу.')
  })
  test('у глаголов на 하다 отрицание стоит перед 하, у 좋아하다 перед всем глаголом', () => {
    const study = [{ verb: '공부하다', obj: '한국어', objP: 'obj', place: '도서관', placeP: 'at' }]
    assert.equal(ls.build(spec({ neg: true, clauses: study })).sentence, '저는 도서관에서 한국어를 공부 안 해요.')
    assert.equal(ls.build(spec({ neg: true, tense: 'past', clauses: study })).sentence, '저는 도서관에서 한국어를 공부 안 했어요.')
    const like = [{ verb: '좋아하다', obj: '음악', objP: 'obj', place: null, placeP: 'at' }]
    assert.equal(ls.build(spec({ neg: true, clauses: like })).sentence, '저는 음악을 안 좋아해요.')
  })
  test('несколько действий связываются через -고, время и «не» только у последнего', () => {
    const two = [
      { verb: '먹다', obj: '밥', objP: 'obj', place: '식당', placeP: 'at' },
      { verb: '마시다', obj: '커피', objP: 'obj', place: null, placeP: 'at' },
    ]
    const b = ls.build(spec({ tense: 'past', neg: true, clauses: two }))
    assert.equal(b.sentence, '저는 식당에서 밥을 먹고 커피를 안 마셨어요.')
    assert.equal(b.ru, 'Я ел(а) рис в ресторане и не пил(а) кофе.')
  })
  test('도 и 만 заменяют 을/를 и 은/는', () => {
    const c = [{ verb: '마시다', obj: '커피', objP: 'only', place: null, placeP: 'at' }]
    assert.equal(ls.build(spec({ subjP: 'too', clauses: c })).sentence, '저도 커피만 마셔요.')
  })
  test('неверная частица места не запрещается, а даёт предупреждение без перевода', () => {
    const bad = [{ verb: '가다', obj: null, objP: 'obj', place: '학교', placeP: 'at' }]
    const b = ls.build(spec({ clauses: bad }))
    assert.equal(b.warnings.length, 1)
    assert.equal(b.ru, null)
    assert.match(b.warnings[0], /нужна 에/)
    const bad2 = [{ verb: '먹다', obj: '밥', objP: 'obj', place: '식당', placeP: 'to' }]
    assert.match(ls.build(spec({ clauses: bad2 })).warnings[0], /нужна 에서/)
  })
  test('normalize подгоняет выбор: объект и место берутся из списка глагола, время ограничивает форму', () => {
    const n = ls.normalize(spec({ time: '어제', tense: 'future', clauses: [{ verb: '마시다', obj: '밥', objP: 'obj', place: '시장', placeP: 'at' }] }))
    assert.equal(n.tense, 'past')
    assert.equal(n.clauses[0].obj, '커피')
    assert.equal(n.clauses[0].place, null)
    assert.equal(ls.normalize(spec({ clauses: [{ verb: '가다', obj: '밥', objP: 'obj', place: null, placeP: 'to' }] })).clauses[0].obj, null)
    assert.ok(ls.normalize(spec({ clauses: [{ verb: '가다', obj: null, objP: 'obj', place: null, placeP: 'to' }] })).clauses[0].place)
    assert.equal(ls.normalize(spec({ subj: '친구', clauses: [{ verb: '만나다', obj: '친구', objP: 'obj', place: null, placeP: 'at' }] })).clauses[0].obj, '선생님')
    assert.equal(ls.normalize(spec({ mate: '친구', clauses: [{ verb: '만나다', obj: '엄마', objP: 'obj', place: null, placeP: 'at' }] })).mate, null)
  })
  test('у каждого глагола есть все формы, у слов в списках нет повторов', () => {
    assert.ok(ls.VERBS.length >= 15)
    for (const x of ls.VERBS) {
      const c = ls.conjOf(x.k)
      assert.ok(c && c.present && c.past && c.future, x.k)
      for (const o of x.objs) assert.ok(ls.objectChoices(x.k).some(y => y.k === o), `${x.k}: нет слова ${o}`)
      for (const w of x.where ?? []) assert.ok(ls.PLACES.some(p => p.k === w), `${x.k}: нет места ${w}`)
    }
    for (const list of [ls.PERSONS, ls.PLACES, ls.THINGS, ls.TIMES, ls.VERBS]) assert.equal(new Set(list.map(x => x.k)).size, list.length)
  })
  test('все слова конструктора есть в словаре заданий (STUDY)', async () => {
    const { STUDY } = await load('/src/data/korean/study.ts')
    const have = new Set(STUDY.map(d => d.k))
    for (const list of [ls.PERSONS, ls.PLACES, ls.THINGS, ls.TIMES, ls.VERBS]) for (const x of list) assert.ok(have.has(x.k), `нет в словаре: ${x.k}`)
  })
  test('частицы и темы конструктора только из пройденных карточек', async () => {
    const { G } = await load('/src/data/korean/grammar.ts')
    for (const p of ls.PARTICLES) assert.equal(G.find(g => g.id === p.card)?.st, 'ok', `карточка ${p.card} не пройдена`)
    for (const id of ['when_e', 'next_go', 'future_my', 'past', 'an', 'ayo']) assert.equal(G.find(g => g.id === id)?.st, 'ok', id)
  })
  test('тысяча случайных предложений: без предупреждений, с переводом, без пустот и иероглифов', () => {
    let seed = 11
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 1000; i++) {
      const s = ls.randomSpec(rnd)
      const b = ls.build(s)
      assert.deepEqual(b.warnings, [], b.sentence)
      assert.ok(b.ru && b.ru.endsWith('.'), b.sentence)
      assert.ok(!/undefined|null|NaN/.test(b.sentence + b.ru + b.steps.map(x => x.text).join()), b.sentence)
      assert.ok(!HAN.test(b.sentence + b.ru), b.sentence)
      assert.ok(ls.tensesFor(s.time).includes(s.tense), b.sentence)
      assert.ok(b.steps.length >= s.clauses.length, b.sentence)
    }
  })
})

describe('мастерская: дерево тем', () => {
  test('все темы дерева есть в грамматике, зависимости известны и без циклов', async () => {
    const { G } = await load('/src/data/korean/grammar.ts')
    const ids = new Set(G.map(g => g.id))
    for (const [id, deps] of Object.entries(lab.DEPS)) {
      assert.ok(ids.has(id), `нет карточки ${id}`)
      for (const d of deps) {
        assert.ok(ids.has(d) && d in lab.DEPS, `${id}: неизвестная зависимость ${d}`)
        assert.ok(lab.depthOf(d) < lab.depthOf(id), `${id}: цикл или неверный уровень с ${d}`)
      }
    }
  })
  test('уровни покрывают все темы по одному разу', () => {
    const flat = lab.treeLevels().flat()
    assert.equal(flat.length, Object.keys(lab.DEPS).length)
    assert.equal(lab.depthOf('iyo'), 0)
    assert.ok(lab.depthOf('past_i') > lab.depthOf('past'))
  })
})

describe('мастерская: «Почему так» и два стиля', () => {
  test('объяснения привязаны к существующим пройденным карточкам', async () => {
    const { G } = await load('/src/data/korean/grammar.ts')
    for (const w of lab.WHY) {
      const g = G.find(x => x.id === w.id)
      assert.ok(g, `нет карточки ${w.id}`)
      assert.ok(w.q.trim() && w.a.length > 40, w.id)
    }
    assert.equal(new Set(lab.WHY.map(w => w.id)).size, lab.WHY.length)
  })
  test('пары стилей полные, разговорная форма отличается от вежливой', () => {
    assert.ok(lab.STYLES.length >= 10)
    for (const s of lab.STYLES) {
      assert.ok(s.pol && s.cas && s.ru && s.note)
      assert.notEqual(s.pol, s.cas)
    }
  })
  test('нет будущего времени и японских/китайских знаков', () => {
    const all = JSON.stringify([lab.WHY, lab.STYLES, lab.STYLE_RULES])
    assert.ok(!/[぀-ヿ一-鿿]/.test(all))
    assert.ok(!/ㄹ 거예요|ㄹ까요/.test(all))
  })
})
