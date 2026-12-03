/**
 * Каталог игр страницы `/game/home`: всё открывается на этой же странице, выбранная игра записана в адрес (`?game=…`).
 * Режимы движка «Хлебушек» (word, rev, form…) и тренажёры (TOOL_IDS) показываются на месте каталога, сверху ссылка «К списку игр».
 */
/** Игры-тренажёры (компоненты Vue); остальные id в каталоге это режимы движка «Хлебушек». */
export const TOOL_IDS = ['match', 'quick', 'particles', 'pairs', 'translate', 'explain', 'speech', 'read', 'syllables', 'rule', 'keyboard', 'pics'] as const

export interface GameCard {
  id: string
  name: string
  desc: string
  /** имя файла иконки в src/assets/game/icons */
  icon: string
  to: string
}
export interface GameGroup {
  id: string
  title: string
  desc: string
  icon: string
  games: GameCard[]
}

export const GAME_GROUPS: GameGroup[] = [
  {
    id: 'vocab',
    title: 'Словарный запас',
    desc: 'Запоминай новые слова, переводы и значения.',
    icon: 'dict',
    games: [
      { id: 'word', name: 'Слово → перевод', desc: 'Корейское слово, выбери перевод', icon: 'speech', to: '/game/home?game=word' },
      { id: 'rev', name: 'Перевод → слово', desc: 'Русское слово, выбери корейское', icon: 'card', to: '/game/home?game=rev' },
      { id: 'match', name: 'Найди пару', desc: 'Соедини слова и их переводы', icon: 'hearts', to: '/game/home?game=match' },
      { id: 'typewords', name: 'Напиши перевод', desc: 'Введи перевод с клавиатуры', icon: 'pencil', to: '/game/home?game=match&mode=type' },
      { id: 'pics', name: 'Угадай по картинке', desc: 'Слово и шесть картинок: найди подходящую', icon: 'card', to: '/game/home?game=pics' },
      { id: 'pairs', name: 'Похожие, но разные', desc: 'Выбери верное из похожих слов', icon: 'book', to: '/game/home?game=pairs' },
      { id: 'speech', name: 'Определи часть речи', desc: 'Глагол, прилагательное или вопросительное слово', icon: 'grammar', to: '/game/home?game=speech' },
    ],
  },
  {
    id: 'hangul',
    title: 'Хангыль и слоги',
    desc: 'Тренируй чтение, слоги и написание на хангыле.',
    icon: 'han',
    games: [
      { id: 'han', name: 'Хангыль-блиц', desc: 'Собери слог или узнай, как он читается', icon: 'han', to: '/game/home?game=han' },
      { id: 'syllables', name: 'Собери по слогам', desc: 'Составь слово из слогов', icon: 'board', to: '/game/home?game=syllables' },
      { id: 'keyboard', name: 'Печать на корейском', desc: 'Буквы, слоги, слова и предложения, а ещё свой набор', icon: 'pencil', to: '/game/home?game=keyboard' },
    ],
  },
  {
    id: 'be',
    title: 'Быть и отрицание',
    desc: '이에요 / 예요, 이 / 가 아니에요: «это» и «это не».',
    icon: 'heart',
    games: [{ id: 'neg', name: 'Это или не это', desc: 'Скажи «это …» и «это не …» по 받침', icon: 'heart', to: '/game/home?game=neg' }],
  },
  {
    id: 'particles',
    title: 'Частицы',
    desc: '은/는, 이/가, 을/를 и другие: какая частица и в какой форме.',
    icon: 'macaron',
    games: [
      { id: 'pair', name: 'Пара или нет', desc: 'Выбери верный вариант из двух, а на сложном уровне целый рассказ', icon: 'hearts', to: '/game/home?game=pair' },
      { id: 'ptext', name: 'Тексты по правилу', desc: 'Выбери правило (은/는, 이/가, 을/를, 에 / 에서, 하고 / 와 / 과, 만) и расставь частицы в предложениях и рассказах из учебника', icon: 'wand', to: '/game/home?game=ptext' },
      { id: 'expert', name: 'Эксперт: смесь правил', desc: 'Один большой текст без перевода: частицы, счётные слова и окончания глаголов вперемешку, 5, 10 или 15 пропусков', icon: 'wand', to: '/game/home?game=expert' },
      { id: 'part', name: 'Частицы и счёт', desc: 'Вставь частицу или счётное слово', icon: 'macaron', to: '/game/home?game=part' },
      { id: 'particles', name: 'Частицы и окончания', desc: 'Девять правил со своими наборами', icon: 'wand', to: '/game/home?game=particles' },
      { id: 'err', name: 'Найди ошибку', desc: 'Найди неверное слово в предложении', icon: 'eraser', to: '/game/home?game=err' },
      { id: 'finderr', name: 'Найди ошибки в тексте', desc: 'Текст из 6–8 предложений: в каких частица неверная, отметь «верно» или «ошибка»', icon: 'eraser', to: '/game/home?game=finderr' },
      { id: 'only', name: 'Только (만)', desc: '«Только» или «тоже»: 만 и 도, а ещё 에만, 에서만', icon: 'sparkle', to: '/game/home?game=only' },
      { id: 'small', name: 'Малые правила', desc: 'Пять маленьких тем: 안, 들, 주세요, 저는 / 제가, 의', icon: 'pen', to: '/game/home?game=small' },
      { id: 'link', name: 'Связки: «или» и «и»', desc: '(이)나, 거나, 하고, 고: выбери связку по смыслу, а для «или» ещё и по 받침', icon: 'comet', to: '/game/home?game=link' },
    ],
  },
  {
    id: 'place',
    title: 'Место и направление',
    desc: 'Куда, где и где что-то делают: 에, 에서, 있어요.',
    icon: 'home',
    games: [
      { id: 'place', name: 'Куда, где', desc: 'Вставь 에 или 에서 при месте', icon: 'home', to: '/game/home?game=place' },
      { id: 'pos', name: 'Где находится?', desc: 'Слова положения 앞, 뒤, 옆, 위, 아래, 안, 밖 и 에 / 에서', icon: 'home', to: '/game/home?game=pos' },
    ],
  },
  {
    id: 'verbs',
    title: 'Глаголы',
    desc: 'Настоящее и прошедшее время глаголов и прилагательных.',
    icon: 'pen',
    games: [
      { id: 'form', name: 'Выбери форму', desc: 'Глагол в настоящем или прошедшем времени', icon: 'pen', to: '/game/home?game=form' },
      { id: 'tenses', name: 'Смесь времён', desc: 'Текст, где время определяет слово: 어제, 지금, 내일; все формы глаголов в одних плитках', icon: 'clock', to: '/game/home?game=tenses' },
      { id: 'type', name: 'Напиши правильную форму', desc: 'Введи форму глагола с клавиатуры', icon: 'pencil', to: '/game/home?game=type' },
    ],
  },
  {
    id: 'questions',
    title: 'Указатели и вопросы',
    desc: 'Вопросительные слова, «этот / тот», «здесь / там».',
    icon: 'cat-q',
    games: [
      { id: 'qw', name: 'Вопросы', desc: 'Вставь вопросительное слово', icon: 'cat-q', to: '/game/home?game=qw' },
      { id: 'dem', name: 'Этот, тот, вон тот', desc: '이 / 그 / 저, 이것 / 그것 / 저것, 여기 / 거기 / 저기', icon: 'telescope', to: '/game/home?game=dem' },
    ],
  },
  {
    id: 'sentences',
    title: 'Построение предложений',
    desc: 'Собирай, переводи и проверяй предложения.',
    icon: 'board',
    games: [
      { id: 'build', name: 'Собери предложение', desc: 'Составь предложение из плиток', icon: 'board', to: '/game/home?game=build' },
      { id: 'spot', name: 'Найди верное', desc: 'Выбери верное предложение по переводу', icon: 'telescope', to: '/game/home?game=spot' },
      { id: 'ord', name: 'Порядок слов', desc: 'Поставь слово на своё место', icon: 'comet', to: '/game/home?game=ord' },
      { id: 'translate', name: 'Переведи предложение', desc: 'Три режима с разбором ответа', icon: 'sparkle', to: '/game/home?game=translate' },
      { id: 'explain', name: 'Переведи и объясни', desc: 'Выбери перевод, потом разбор и правила', icon: 'grammar', to: '/game/home?game=explain' },
    ],
  },
  {
    id: 'talk',
    title: 'Общение и вежливость',
    desc: 'Диалоги и уровни вежливости: кому как говорить.',
    icon: 'mail',
    games: [
      { id: 'dlg', name: 'Диалог', desc: 'Выбери подходящий ответ собеседнику', icon: 'mail', to: '/game/home?game=dlg' },
      { id: 'read', name: 'Чтение и диалоги', desc: 'Рассказ с вопросом по смыслу или сценка из нескольких реплик', icon: 'book', to: '/game/home?game=read' },
      { id: 'polite', name: 'Уровень вежливости', desc: 'Как сказать «спасибо» другу и начальнику', icon: 'star', to: '/game/home?game=polite' },
      { id: 'oddone', name: 'Лишнее предложение', desc: 'В рассказ вставили чужое предложение: найди, какое лишнее', icon: 'board', to: '/game/home?game=oddone' },
    ],
  },
  {
    id: 'numbers',
    title: 'Числа и деньги',
    desc: 'Корейские и китайские числа, цены и счётные слова.',
    icon: 'croissant',
    games: [
      { id: 'num', name: 'Числа', desc: 'Число и цифра: корейский и китайский счёт', icon: 'dice', to: '/game/home?game=num' },
      { id: 'price', name: 'Сколько стоит?', desc: 'Прочитай цену в вонах', icon: 'croissant', to: '/game/home?game=price' },
      { id: 'assemble', name: 'Собери число', desc: 'Число, дата или цена крупно: собери по слогам', icon: 'dice', to: '/game/home?game=assemble' },
      { id: 'clock', name: 'Который час?', desc: 'Время по часам: 시 и 분, а ещё 부터, 까지 и 에', icon: 'clock', to: '/game/home?game=clock' },
      { id: 'count', name: 'Счётные слова', desc: 'Бутылка, чашка, штука: выбери слово и число', icon: 'macaron', to: '/game/home?game=count' },
    ],
  },
  {
    id: 'time',
    title: 'Время и дни недели',
    desc: 'Дни недели, утро и вечер, частицы 에 («когда») и 도 («тоже»).',
    icon: 'clock',
    games: [
      { id: 'days', name: 'Дни недели', desc: 'Понедельник, будни, выходные, эта неделя', icon: 'sun', to: '/game/home?game=days' },
      { id: 'when', name: 'Когда? (에)', desc: 'Нужна ли частица «когда»: в пятницу, но сегодня', icon: 'clock', to: '/game/home?game=when' },
      { id: 'too', name: 'Тоже (도)', desc: 'Вставь «тоже»: 도, 에도, 에서도', icon: 'hearts', to: '/game/home?game=too' },
      { id: 'fut', name: 'Планы (-(으)ㄹ 거예요)', desc: 'Буду делать: 갈, 먹을, 살 거예요; сейчас или потом', icon: 'rocket', to: '/game/home?game=fut' },
    ],
  },
]

/** Отдельно от групп: быстрые режимы со смесью заданий. */
export const GAME_MIX: GameCard[] = [
  { id: 'mix', name: 'Микс', desc: 'Все режимы вперемешку', icon: 'dice', to: '/game/home?game=mix' },
      { id: 'weak', name: 'Слабые места', desc: 'Игра сама берёт правила, где у тебя меньше 90%: частицы, формы, числа, время', icon: 'rocket', to: '/game/home?game=weak' },
  { id: 'quick', name: '5 минут', desc: 'Десять заданий вперемешку', icon: 'rocket', to: '/game/home?game=quick' },
  { id: 'rule', name: 'Потренировать правило', desc: 'Десять заданий из примеров любой карточки', icon: 'grammar', to: '/game/home?game=rule' },
]

/**
 * Каталог `/game/home` (дизайн 2026-11-25): семь компактных разделов вместо одиннадцати групп.
 * Боковое меню слева остаётся на `GAME_GROUPS`; здесь игры только перечислены по id, тест следит, что каждая игра в каталоге ровно в одном разделе.
 * `icon`: значок раздела из `src/assets/game/icons`; `bg` / `fg`: фон карточки и цвет точки, `ko`: подпись хангылем.
 */
export interface CatalogSection {
  id: string
  title: string
  ko: string
  icon: string
  bg: string
  fg: string
  ids: string[]
}
export const CATALOG_SECTIONS: CatalogSection[] = [
  { id: 'words', title: 'Слова', ko: '단어', icon: 'dict', bg: '#FCE3F0', fg: '#D6488E', ids: ['word', 'rev', 'match', 'pair', 'typewords', 'pics', 'pairs', 'neg', 'speech'] },
  { id: 'forms', title: 'Формы и правила', ko: '문법', icon: 'pen', bg: '#FFE9D6', fg: '#D9722A', ids: ['form', 'type', 'tenses', 'fut', 'polite', 'qw', 'dem', 'ptext', 'expert'] },
  { id: 'particles', title: 'Частицы', ko: '조사', icon: 'macaron', bg: '#D9F2E8', fg: '#2B9470', ids: ['particles', 'part', 'only', 'link', 'small', 'too', 'when', 'place', 'pos'] },
  { id: 'sentences', title: 'Предложения', ko: '문장', icon: 'board', bg: '#E0ECFF', fg: '#4A6FE0', ids: ['build', 'ord', 'spot', 'err', 'translate', 'explain'] },
  { id: 'numbers', title: 'Числа и время', ko: '숫자', icon: 'clock', bg: '#E5F3D6', fg: '#5B9128', ids: ['num', 'assemble', 'clock', 'count', 'price', 'days'] },
  { id: 'texts', title: 'Тексты и диалоги', ko: '대화', icon: 'mail', bg: '#ECE3FF', fg: '#8357E0', ids: ['dlg', 'read', 'oddone', 'finderr'] },
  { id: 'hangul', title: 'Хангыль', ko: '한글', icon: 'han', bg: '#DCEFFA', fg: '#2783B8', ids: ['han', 'syllables', 'keyboard'] },
]
/** Цвета плиток быстрого старта (по id игры из `GAME_MIX`). */
export const QUICK_COLORS: Record<string, { bg: string; fg: string }> = {
  mix: { bg: '#EEE6FF', fg: '#7C5CFF' },
  weak: { bg: '#FDE4F0', fg: '#D6488E' },
  quick: { bg: '#FFE9D6', fg: '#D9722A' },
  rule: { bg: '#E0ECFF', fg: '#4A6FE0' },
}

/** Все игры списком (для счётчика и поиска). */
export const ALL_GAMES: GameCard[] = [...GAME_MIX, ...GAME_GROUPS.flatMap(g => g.games)]

/** Поиск по названию и описанию без учёта регистра; пустой запрос возвращает всё. */
export function findGames(games: GameCard[], q: string): GameCard[] {
  const s = q.trim().toLowerCase()
  return s ? games.filter(g => g.name.toLowerCase().includes(s) || g.desc.toLowerCase().includes(s)) : games
}
