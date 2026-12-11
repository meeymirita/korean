import { type Block } from './grammar'

export const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').trim()

export function F(s: string) {
  return String(s)
    .replace(/\{(o|b|g|p|r|k)\|([^}]*)\}/g, '<span class="c-$1">$2</span>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
}

export function esc(s: string) {
  return s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
}

/** Подсветка найденных фрагментов; не трогает уже вставленные теги. */
export function hl(text: string, qs: string[]) {
  let out = esc(text)
  qs.filter(Boolean).forEach(q => {
    const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi')
    out = out.replace(/(<[^>]+>)|([^<]+)/g, (_m, tag, txt) => (tag ? tag : txt.replace(re, '<mark>$1</mark>')))
  })
  return out
}

/** Значки в тексте предупреждения: «(×)» и «✗» красный крестик, «(○)» и «✓» зелёная галочка (раньше стояли голыми значками в строке). */
const marks = (h: string) =>
  h
    .replace(/\s*\(×\)/g, ' <span class="mk x">✗</span>')
    .replace(/\s*\(○\)/g, ' <span class="mk o">✓</span>')
    .replace(/\s*✗/g, ' <span class="mk x">✗</span>')
    .replace(/\s*✓/g, ' <span class="mk o">✓</span>')

/** Самая длинная форма в списке «неверно»/«верно»: длиннее значит, что это не слова, а фраза с пояснением, и блок остаётся обычным текстом. */
const CHIP_MAX = 34

/**
 * Предупреждение вида «неверно (×), неверно (×) → верно (○), верно (○). Пояснение.» или «Неверно: … ✗ → верно: … ✓. Пояснение.»
 * делится на «было» (с красными метками), «стало» (с зелёными) и пояснение. Другой текст: `null`, блок рисуется как раньше.
 */
export function parseMistake(text: string): { lead: string; wrong: string[]; right: string[]; why: string } | null {
  const items = (part: string, mark: RegExp) => part.split(mark).map(x => x.replace(/^[\s,]+|[\s,]+$/g, '')).filter(Boolean)
  const arrow = text.indexOf(' → ')
  if (arrow < 0) return null
  const left = text.slice(0, arrow)
  const rest = text.slice(arrow + 3)
  const ok = (xs: string[]) => xs.length > 0 && xs.every(x => x.length <= CHIP_MAX && !/[.:;]\s/.test(x))
  // 1) «[вводное предложение:] ошибка (×), ошибка (×) → верно (○), верно (○). Пояснение»
  if (/\(×\)\s*$/.test(left)) {
    const last = rest.lastIndexOf('(○)')
    if (last < 0) return null
    const right = items(rest.slice(0, last + 3), /\(○\)/)
    const why = rest.slice(last + 3).replace(/^[\s.,;]+/, '').trim()
    // сначала весь левый кусок, потом то, что идёт после последнего «: » или «. » (до него вводное предложение)
    const cut = Math.max(left.lastIndexOf(': '), left.lastIndexOf('. '))
    for (const [lead, tail] of [['', left], ...(cut >= 0 ? [[left.slice(0, cut).trim(), left.slice(cut + 2)]] : [])] as [string, string][]) {
      const wrong = items(tail, /\(×\)/)
      if (ok(wrong) && ok(right)) return { lead, wrong, right, why }
    }
    return null
  }
  // 2) «Неверно: … ✗ → верно: … ✓. Пояснение»
  const m = /^(?:Неверно|Ошибка):\s*(.+?)\s*✗$/.exec(left)
  const r = /^(?:верно:\s*)?(.+?)\s*✓\.?\s*(.*)$/s.exec(rest)
  if (m && r && ok([m[1]!]) && ok([r[1]!])) return { lead: '', wrong: [m[1]!], right: [r[1]!], why: (r[2] ?? '').trim() }
  return null
}

/** «Частая ошибка» в разметку: пары «было → стало» плашками, пояснение под ними; остальное текстом с общим значком. */
function warnHtml(text: string): string {
  const icon = '<span class="warn-ico" aria-hidden="true">!</span>'
  const title = '<div class="warn-title">Частая ошибка</div>'
  const m = parseMistake(text)
  if (!m) return `<div class="warn">${icon}<div class="warn-body">${title}${marks(F(text))}</div></div>`
  const side = (cls: 'bad' | 'good', lab: string, xs: string[]) =>
    `<div class="mist-side ${cls}"><span class="mist-lab">${lab}</span><span class="mist-chips">${xs.map(x => `<i>${F(x)}</i>`).join('')}</span></div>`
  return `<div class="warn mist">${icon}<div class="warn-body">${title}${m.lead ? `<p class="mist-lead">${marks(F(m.lead))}</p>` : ''}<div class="mist-cmp">${side('bad', 'Неверно', m.wrong)}<span class="mist-arrow" aria-hidden="true">→</span>${side('good', 'Верно', m.right)}</div>${m.why ? `<p class="mist-why">${marks(F(m.why))}</p>` : ''}</div></div>`
}

export function blk(b: Block): string {
  switch (b[0]) {
    case 'p': return `<p>${F(b[1])}</p>`
    case 'h': return `<h4>${b[1]}</h4>`
    case 'rule': return `<div class="rule">${F(b[1])}</div>`
    case 'formula': return `<div class="formula">${F(b[1])}</div>`
    case 'warn': return warnHtml(b[1])
    case 'tip': return `<div class="tip">💡 ${F(b[1])}</div>`
    case 'ok': return `<div class="ok">✅ ${F(b[1])}</div>`
    case 'good': return `<div class="ok good">✅ ${F(b[1])}</div>`
    case 'deep': return '' // метка, её разворачивает blocksHtml
    case 'ex': return `<div class="exl">${b[1].map(r => `<div><b>${F(r[0])}</b><span>${F(r[1])}</span></div>`).join('')}</div>`
    case 'tbl':
      return `<table class="t"><tr>${b[1].map(h => `<th>${F(h)}</th>`).join('')}</tr>${b[2]
        .map(r => `<tr>${r.map(x => `<td>${F(x)}</td>`).join('')}</tr>`)
        .join('')}</table>`
  }
}

/**
 * Вся карточка в разметку: блоки до метки `deep` как есть, блоки после неё в свёрнутом «Глубже» (`<details>`, раскрывается плавно).
 * Метки нет: то же, что `bs.map(blk).join('')`.
 */
export function blocksHtml(bs: Block[]): string {
  const { head, deep } = splitDeep(bs)
  return deep ? `${head}${deep}` : head
}

/**
 * Карточка двумя частями (окно грамматики): `head` всё до метки `deep`, `deep` раскрывающийся блок «Глубже» (или пусто, если метки нет).
 * `open` сразу раскрывает блок: в окне он лежит на правой половине и не прячется.
 */
export function splitDeep(bs: Block[], open = false): { head: string; deep: string } {
  const i = bs.findIndex(b => b[0] === 'deep')
  if (i < 0) return { head: bs.map(blk).join(''), deep: '' }
  const head = bs.slice(0, i).map(blk).join('')
  const inner = bs.slice(i + 1).map(blk).join('')
  return { head, deep: `<details class="deep"${open ? ' open' : ''}><summary>${F(bs[i]![1] as string)}</summary><div class="deep-in">${inner}</div></details>` }
}

export function blk2(c: { h: string; b: Block[] }) {
  return `<div class="card"><h3>${c.h}</h3>${c.b.map(blk).join('')}</div>`
}
