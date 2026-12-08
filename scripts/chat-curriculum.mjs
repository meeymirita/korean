// @ts-check
// Что помощник-чат знает о программе владельца: пройденные темы грамматики и слова словаря.
// Пишет backend/src/chat/curriculum.ts. Запуск: node scripts/chat-curriculum.mjs (после изменения словаря или грамматики).
// Тест tests/chat-prompt.test.mjs следит, что файл не отстал от данных сайта.
import { writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { close, load } from '../tests/_load.mjs'

/** Темы, которых нет в книгах 1A и 1B (во «Мои карточки» их нет), но которые помощник и голос не должны использовать, пока их не объяснит Лера. */
export const OUTSIDE_BOOKS = ['-(으)니까 («потому что», причина и повод)', '-겠어요 / -(으)ㄹ게요 (будущее: решение)', '반말 (без 요)', '-는 것 / -(으)ㄴ 것 («то, что …»)']

export const OUT = fileURLToPath(new URL('../backend/src/chat/curriculum.ts', import.meta.url))

/** @typedef {{ n: number; k: string; r: string; t: string; s: string }} RawWord слово словаря сайта (dictionary.ts) */

/** Без разметки сайта: цвета `{k|…}`, переносы `<br>`, жирный `**…**`. */
const strip = t => String(t).replace(/\{[a-z]\|([^}]*)\}/g, '$1').replace(/<br\s*\/?>/g, ' ').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()

/** Краткие правила пройденных карточек (формула, правило, частая ошибка, один пример): голосовой собеседник объясняет строго по ним, а не по памяти модели. */
function rulesOf(G) {
  const seen = new Set()
  const out = []
  for (const g of G.filter(x => x.st === 'ok')) {
    const key = g.ko.split(' ')[0]
    if (seen.has(key)) continue
    seen.add(key)
    const f = g.b.find(x => x[0] === 'formula')?.[1]
    const r = g.b.find(x => x[0] === 'rule')?.[1]
    const w = g.b.find(x => x[0] === 'warn')?.[1]
    const ex = g.b.find(x => x[0] === 'ex')?.[1]?.[0]
    const t = `${g.ko}: ` + [f && strip(f), r && strip(r), w && 'Ошибка: ' + strip(w), ex && `Пример: ${strip(ex[0])} (${strip(ex[1])})`].filter(Boolean).join(' | ')
    out.push(t.length > 420 ? t.slice(0, 420).replace(/[^.!?»)]*$/, '') || t.slice(0, 420) : t)
  }
  return out
}

/** Текст файла curriculum.ts по текущим данным сайта. */
export async function build() {
  /** @type {{ G: { ko: string; ru: string; st: string; l?: string; b: any[][] }[] }} */
  const { G } = await load('/src/data/korean/grammar.ts')
  /** @type {{ RAW: RawWord[] }} */
  const { RAW } = await load('/src/data/korean/dictionary.ts')
  const grammar = G.filter(g => g.st === 'ok').map(g => `- ${g.ko} — ${g.ru}`)
  const words = [...new Set(RAW.map(r => r.k))]
  // чтение кириллицей глаголов и прилагательных (ученик называет их так вслух): «мокта=먹다»
  const readings = [...new Set(RAW.filter(r => /다$/.test(r.k) && r.r).map(r => `${r.r.split(/[ /]/)[0]}=${r.k}`))]
  return `// Файл создаёт scripts/chat-curriculum.mjs из данных сайта, руками не править.
/** Пройденные темы грамматики (карточки со статусом «пройдено»). */
export const KNOWN_GRAMMAR = ${JSON.stringify(grammar.join('\n'))}

/** Свои карточки («Мои карточки», без номера урока), которые ещё не пройдены: темы впереди (карточки-заглушки с полем ahead в grammar.ts) и непройденные карточки; инструкции модели не используют их без прямого вопроса. */
export const KNOWN_NOT_YET = ${JSON.stringify([...G.filter(g => !g.l && g.st !== 'ok').map(g => (g.bk?.startsWith('1B ') ? g.ko : `${g.ko} (${g.ru})`)), ...OUTSIDE_BOOKS].join('; '))}

/** Краткие правила пройденных карточек (для голосового собеседника). */
export const KNOWN_RULES = ${JSON.stringify(rulesOf(G).join('\n'))}

/** Чтение глаголов и прилагательных кириллицей (так ученик называет их вслух). */
export const KNOWN_READINGS = ${JSON.stringify(readings.join(' '))}

/** Все слова словаря владельца. */
export const KNOWN_WORDS = ${JSON.stringify(words.join(' '))}
`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(OUT, await build())
  close()
  console.log('записано:', OUT)
}
