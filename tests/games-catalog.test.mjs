import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { load, close } from './_load.mjs'
import { readFileSync } from 'node:fs'

const { ALL_GAMES, GAME_GROUPS, GAME_MIX, CATALOG_SECTIONS, QUICK_COLORS, TOOL_IDS, findGames } = await load('/src/data/games.ts')
after(close)

test('одиннадцать групп и у каждой есть игры', () => {
  assert.equal(GAME_GROUPS.length, 11)
  for (const g of GAME_GROUPS) assert.ok(g.games.length > 0, g.id)
})

test('id игр не повторяются, адреса ведут в игру или в раздел', () => {
  const ids = ALL_GAMES.map(g => g.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const g of ALL_GAMES) assert.match(g.to, /^\/game\/home\?game=\w+(&mode=\w+)?$/, g.id)
})

test('режимы ?game=… существуют в движке игры или среди тренажёров', () => {
  const engine = readFileSync(new URL('../frontend/src/game/modes.ts', import.meta.url), 'utf8')
  for (const g of ALL_GAMES) {
    const m = /^\/game\/home\?game=(\w+)$/.exec(g.to)
    if (m && !TOOL_IDS.includes(m[1])) assert.ok(engine.includes(`{id:'${m[1]}'`), `нет режима ${m[1]}`)
  }
})

test('иконки каталога есть среди нарезанных', () => {
  for (const g of [...ALL_GAMES, ...GAME_GROUPS]) {
    assert.ok(readFileSync(new URL(`../frontend/src/assets/game/icons/${g.icon}.webp`, import.meta.url)).length > 0, g.icon)
  }
})

test('поиск по названию и описанию, пустой запрос возвращает всё', () => {
  assert.equal(findGames(ALL_GAMES, '').length, ALL_GAMES.length)
  assert.ok(findGames(ALL_GAMES, 'ПАРУ').some(g => g.id === 'match'))
  assert.equal(findGames(ALL_GAMES, 'zzzz').length, 0)
})

test('группы по темам: «Числа и деньги» и «Время и дни недели» со своими играми', () => {
  const byId = Object.fromEntries(GAME_GROUPS.map(g => [g.id, g.games.map(x => x.id)]))
  assert.deepEqual(byId.numbers, ['num', 'price', 'assemble', 'clock', 'count'])
  assert.deepEqual(byId.time, ['days', 'when', 'too', 'fut'])
})

test('группы по разделам грамматики: каждая игра ровно в одной группе', () => {
  const byId = Object.fromEntries(GAME_GROUPS.map(g => [g.id, g.games.map(x => x.id)]))
  assert.deepEqual(byId.be, ['neg'])
  assert.deepEqual(byId.particles, ['pair', 'ptext', 'expert', 'part', 'particles', 'err', 'finderr', 'only', 'small', 'link'])
  assert.deepEqual(byId.place, ['place', 'pos'])
  assert.deepEqual(byId.verbs, ['form', 'tenses', 'type'])
  assert.deepEqual(byId.questions, ['qw', 'dem'])
  assert.deepEqual(byId.talk, ['dlg', 'read', 'polite', 'oddone'])
  const all = GAME_GROUPS.flatMap(g => g.games.map(x => x.id))
  assert.equal(new Set(all).size, all.length)
})

test('игры: кнопки «Микс» в строке игры больше нет, режимы выбираются в каталоге', () => {
  const markup = readFileSync(new URL('../frontend/src/components/game/GameShell.vue', import.meta.url), 'utf8')
  const engine = readFileSync(new URL('../frontend/src/game/engine.ts', import.meta.url), 'utf8')
  assert.ok(!markup.includes('id="modes"'))
  assert.ok(!engine.includes('drawModes'))
})

test('каталог: семь разделов, каждая игра групп ровно в одном, иконки раздела есть', () => {
  assert.equal(CATALOG_SECTIONS.length, 7)
  const inGroups = GAME_GROUPS.flatMap(g => g.games.map(x => x.id)).sort()
  const inSections = CATALOG_SECTIONS.flatMap(s => s.ids).sort()
  assert.deepEqual(inSections, inGroups)
  for (const s of CATALOG_SECTIONS) {
    assert.ok(readFileSync(new URL(`../frontend/src/assets/game/icons/${s.icon}.webp`, import.meta.url)).length > 0, s.icon)
  }
})

test('каталог: у каждого быстрого режима есть цвет плитки', () => {
  for (const x of GAME_MIX) assert.ok(QUICK_COLORS[x.id], x.id)
})
