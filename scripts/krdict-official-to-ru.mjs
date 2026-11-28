#!/usr/bin/env node
/**
 * Официальная выгрузка 한국어기초사전 (JSON, «전체 내려받기», все языки) → наш файл krdict_ko_ru.json (только русские переводы).
 *   node scripts/krdict-official-to-ru.mjs <папка с 1_5000_….json> [куда писать]
 * По умолчанию результат: материалы/словарь-krdict/krdict_ko_ru_<дата выгрузки>.json (в git не лежит: вес и лицензия, `docs/dict.md`).
 * Формат записи тот же, что у прежнего файла (`RawEntry` в `backend/src/dict/dict.data.ts`), поэтому сервер и индекс менять не нужно:
 * подменить файл (на сервере `/data/krdict_ko_ru.json`), индекс соберётся сам.
 * Правила: только русский (`러시아어`); «(нет эквивалента)» в переводе остаётся пустой строкой (как в прежнем файле), русское определение сохраняется;
 * аудио-ссылки не берём (по условиям источника файлы звука распространять нельзя); записи с одним `id` (в выгрузке их бывает по две) склеиваются в одну, выбирается полнее заполненная.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const arr = x => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x])
/** `feat` в выгрузке то список, то один объект (так XML превращён в JSON): приводим к словарю att → val. */
const feats = f => Object.fromEntries(arr(f).filter(x => x && typeof x === 'object' && 'att' in x).map(x => [x.att, x.val ?? '']))
const NO_EQ = '(нет эквивалента)'
/** Виды связей между словами в выгрузке → короткие коды (русские подписи в `frontend/src/data/korean/dictRel.ts`). */
export const REL_CODES = { 유의어: 'syn', 반대말: 'ant', 참고어: 'see', 작은말: 'small', 큰말: 'big', 여린말: 'soft', 센말: 'hard', 준말: 'short', 본말: 'full', 높임말: 'hon', 낮춤말: 'low' }
const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim()

/** Одна запись выгрузки → запись нашего формата. */
export function convertEntry(e) {
  const a = feats(e.feat)
  const word = feats(arr(e.Lemma)[0]?.feat).writtenForm ?? ''
  const wordForms = []
  for (const w of arr(e.WordForm)) {
    const f = feats(w.feat)
    if (f.type === '발음') wordForms.push({ type: '발음', pronunciation: f.pronunciation ?? '' })
    else if (f.type === '활용' && f.writtenForm) wordForms.push({ type: '활용', writtenForm: f.writtenForm, pronunciation: f.pronunciation ?? '' })
  }
  const senses = arr(e.Sense).map(s => {
    const sf = feats(s.feat)
    const translations = arr(s.Equivalent)
      .map(q => feats(q.feat))
      .filter(q => q.language === '러시아어')
      .map(q => ({ translation: clean(q.lemma) === NO_EQ ? '' : clean(q.lemma), definition: clean(q.definition) }))
    const examples = []
    for (const se of arr(s.SenseExample)) {
      let type = ''
      for (const f of arr(se.feat)) {
        if (f.att === 'type') type = f.val ?? ''
        else if (f.att === 'example' && clean(f.val)) examples.push({ type, text: clean(f.val) })
      }
    }
    // связи с другими словами (синонимы, антонимы…): слово без номера омонима, повторы убираем
    const relations = []
    for (const r of arr(s.SenseRelation)) {
      const f = feats(r.feat)
      const code = REL_CODES[f.type]
      const w = clean(f.lemma)
      if (code && w && !relations.some(x => x.type === code && x.word === w)) relations.push({ type: code, word: w })
    }
    const sense = { id: String(s.val ?? ''), definition: clean(sf.definition), translations, examples }
    if (sf.syntacticPattern) sense.pattern = clean(sf.syntacticPattern)
    if (relations.length) sense.relations = relations
    return sense
  })
  return {
    id: String(e.val ?? ''),
    word,
    homonym_number: a.homonym_number ?? '0',
    part_of_speech: a.partOfSpeech ?? '',
    vocabulary_level: a.vocabularyLevel ?? '',
    semantic_category: a.semanticCategory ?? '',
    lexical_unit: a.lexicalUnit ?? '',
    word_forms: wordForms,
    senses,
  }
}

const weight = r => r.senses.reduce((n, s) => n + s.translations.length * 3 + s.examples.length + (s.definition ? 1 : 0), 0)

/** Записи с одним `id` склеиваются в одну: остаётся та, где больше заполнено; порядок как в выгрузке. */
export function dedupe(list) {
  const best = new Map()
  for (const r of list) {
    const old = best.get(r.id)
    if (!old || weight(r) > weight(old)) best.set(r.id, r)
  }
  return [...best.values()]
}

export function convertDir(dir) {
  const files = fs.readdirSync(dir).filter(f => /^\d+_.*\.json$/.test(f)).sort((x, y) => parseInt(x) - parseInt(y))
  if (!files.length) throw new Error(`в ${dir} нет файлов вида 1_5000_ДАТА.json`)
  const all = []
  let created = ''
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
    const root = j.LexicalResource
    created ||= feats(root.GlobalInformation?.feat).creationDate ?? ''
    for (const e of arr(root.Lexicon?.LexicalEntry)) all.push(convertEntry(e))
  }
  const entries = dedupe(all).filter(e => e.word)
  const withRu = entries.filter(e => e.senses.some(s => s.translations.some(t => t.translation || t.definition)))
  const date = created.slice(0, 10).replace(/\//g, '-')
  return {
    metadata: {
      title: '한국어기초사전 — Korean–Russian dictionary',
      source: 'National Institute of Korean Language (국립국어원), 한국어기초사전, JSON download («전체 내려받기»)',
      source_creation_date: date,
      license: 'CC BY-SA 2.0 KR',
      attribution: '국립국어원 한국어기초사전 (krdict.korean.go.kr)',
      notes: [
        'Russian translations are attached to individual senses; «(нет эквивалента)» is stored as an empty translation.',
        'Pronunciation audio URLs are omitted; the source terms do not allow redistributing the audio files.',
        `Built by scripts/krdict-official-to-ru.mjs from the official ${date} download.`,
      ],
      counts: { translations: entries.reduce((n, e) => n + e.senses.reduce((m, s) => m + s.translations.length, 0), 0), senses: entries.reduce((n, e) => n + e.senses.length, 0), entries_with_ru: withRu.length, entries: entries.length },
    },
    entries,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const dir = process.argv[2]
  if (!dir) {
    console.error('Использование: node scripts/krdict-official-to-ru.mjs <папка с выгрузкой> [файл результата]')
    process.exit(2)
  }
  const out = convertDir(dir)
  const target = process.argv[3] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'материалы', 'словарь-krdict', `krdict_ko_ru_${out.metadata.source_creation_date}.json`)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, JSON.stringify(out))
  console.log(`Записано ${target}: ${out.metadata.counts.entries} записей, с русским ${out.metadata.counts.entries_with_ru}`)
}
