// Конвертер официальной выгрузки 한국어기초사전 в наш формат krdict_ko_ru.json (scripts/krdict-official-to-ru.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import { convertEntry, dedupe } from '../scripts/krdict-official-to-ru.mjs'

const entry = {
  Lemma: { feat: { att: 'writtenForm', val: '호평하다' } },
  Sense: {
    Equivalent: [
      { feat: [{ att: 'language', val: '영어' }, { att: 'lemma', val: 'comment favorably' }, { att: 'definition', val: 'To evaluate positively.' }] },
      { feat: [{ att: 'language', val: '러시아어' }, { att: 'lemma', val: '(нет эквивалента)' }, { att: 'definition', val: ' Положительно  оценивать. ' }] },
    ],
    SenseExample: [
      { feat: [{ att: 'type', val: '구' }, { att: 'example', val: '다수가 호평하다.' }] },
      { feat: [{ att: 'type', val: '대화' }, { att: 'example', val: 'Вопрос?' }, { att: 'example', val: 'Ответ.' }] },
    ],
    SenseRelation: [{ feat: [{ att: 'type', val: '반대말' }, { att: 'id', val: '66534' }, { att: 'lemma', val: '악평하다' }] }, { feat: [{ att: 'type', val: '유의어' }, { att: 'lemma', val: '칭찬하다' }] }, { feat: [{ att: 'type', val: '반대말' }, { att: 'lemma', val: '악평하다' }] }, { feat: [{ att: 'type', val: '비교' }, { att: 'lemma', val: '무시' }] }],
    feat: [{ att: 'definition', val: '좋게 평하다.' }, { att: 'syntacticPattern', val: '1이 2를 3-고 호평하다' }],
    val: '1',
  },
  WordForm: [
    { feat: [{ att: 'type', val: '발음' }, { att: 'pronunciation', val: '호ː평하다' }, { att: 'sound', val: 'https://dicmedia.korean.go.kr/a.wav' }] },
    { feat: [{ att: 'type', val: '활용' }, { att: 'writtenForm', val: '호평한' }, { att: 'pronunciation', val: '호평한' }] },
  ],
  feat: [{ att: 'homonym_number', val: '0' }, { att: 'lexicalUnit', val: '단어' }, { att: 'partOfSpeech', val: '동사' }, { att: 'vocabularyLevel', val: '고급' }, { att: 'semanticCategory', val: '사회 생활 > 언어 행위' }],
  val: '88265',
}

test('запись: только русский, «нет эквивалента» пусто, пробелы убраны, аудио нет, обе реплики диалога', () => {
  const r = convertEntry(entry)
  assert.equal(r.id, '88265')
  assert.equal(r.word, '호평하다')
  assert.equal(r.part_of_speech, '동사')
  assert.equal(r.vocabulary_level, '고급')
  assert.deepEqual(r.senses[0].translations, [{ translation: '', definition: 'Положительно оценивать.' }])
  assert.equal(r.senses[0].definition, '좋게 평하다.')
  assert.deepEqual(r.senses[0].examples, [{ type: '구', text: '다수가 호평하다.' }, { type: '대화', text: 'Вопрос?' }, { type: '대화', text: 'Ответ.' }])
  assert.deepEqual(r.word_forms, [{ type: '발음', pronunciation: '호ː평하다' }, { type: '활용', writtenForm: '호평한', pronunciation: '호평한' }])
  assert.ok(!JSON.stringify(r).includes('wav'), 'ссылки на звук в файл не попадают')
  assert.equal(r.lexical_unit, '단어')
  assert.equal(r.senses[0].pattern, '1이 2를 3-고 호평하다')
  assert.deepEqual(r.senses[0].relations, [{ type: 'ant', word: '악평하다' }, { type: 'syn', word: '칭찬하다' }], 'связи: коды, без повторов и неизвестных видов')
})

test('одно значение и один объект вместо списка (так XML превращён в JSON) читаются так же', () => {
  const lone = { Lemma: [{ feat: { att: 'writtenForm', val: '가' } }], Sense: [], feat: { att: 'homonym_number', val: '1' }, val: '1' }
  const r = convertEntry(lone)
  assert.equal(r.word, '가')
  assert.equal(r.homonym_number, '1')
  assert.deepEqual(r.senses, [])
})

test('записи с одним id склеиваются, остаётся более полная', () => {
  const thin = convertEntry({ ...entry, Sense: { feat: [], val: '1' } })
  const full = convertEntry(entry)
  const out = dedupe([thin, full, convertEntry({ ...entry, val: '2' })])
  assert.equal(out.length, 2)
  assert.equal(out[0].senses[0].translations.length, 1)
})
