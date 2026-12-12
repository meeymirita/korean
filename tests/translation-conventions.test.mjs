// Условности переводов (docs/data.md, «Проверка нейросетями: чему научились»): ловят то, что нейросети и люди повторяют из раунда в раунд.
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { close, load, stubLocalStorage } from './_load.mjs'

stubLocalStorage()
const { TRANSLATIONS } = await load('/src/data/korean/translations.ts')
const pool = JSON.parse(readFileSync(new URL('../scripts/translation-sentences.json', import.meta.url), 'utf8'))
after(close)

/** Все пары «корейское → русское»: переводы сайта и предложения для «Перевода по грамматикам». */
const pairs = [...Object.entries(TRANSLATIONS), ...pool.map(p => [p.ko, p.ru])]

/** 학생 без 대학/대학원/초등/중학/고등/유학 перед ним — «ученик», не «студент»; в университетском контексте (대학교, 기숙사) «студенты» верно. */
const isPlainStudent = ko => /학생/.test(ko) && !/(대학|대학원|초등|중학|고등|유학)생/.test(ko) && !/대학교|기숙사/.test(ko)

describe('условности переводов', () => {
  test('학생 переводится «ученик», а не «студент» (студент это 대학생)', () => {
    const bad = pairs.filter(([ko, ru]) => isPlainStudent(ko) && /студент/i.test(ru)).map(([ko, ru]) => `${ko} → ${ru}`)
    assert.deepEqual(bad, [])
  })

  test('в переводах нет «я кореец / японец / американец»: род неизвестен, говори «я из …» или в скобках', () => {
    const NATIONAL = /(?:^|[\s.!?—-])(?:[Яя]|[Мм]ы)\s+(?:[—-]\s*)?(?:кореец|кореянка|японец|японка|американец|американка|китаец|китаянка|вьетнамец|вьетнамка|англичанин|англичанка|русский|русская)(?![а-яё])/
    const bad = Object.entries(TRANSLATIONS).filter(([, ru]) => NATIONAL.test(ru)).map(([ko, ru]) => `${ko} → ${ru}`)
    assert.deepEqual(bad, [])
  })

  test('проверка узнаёт нарушения (самопроверка теста)', () => {
    assert.ok(isPlainStudent('저는 학생이에요.'))
    assert.ok(!isPlainStudent('저는 대학생이에요.'))
    assert.ok(!isPlainStudent('저는 대학원생이에요.'))
    assert.ok(!isPlainStudent('대학교에서 학생들하고 이야기해요.'), 'в университете студенты')
  })
})
