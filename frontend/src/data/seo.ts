/**
 * SEO: заголовок, описание и индексация каждой страницы. app.vue подставляет их через useSeoMeta (`seoMetaFor`), nuxt.config.ts берёт
 * отсюда открытые и закрытые адреса (готовый HTML при сборке, robots.txt, sitemap.xml).
 * Закрытые токеном страницы не индексируются (`noindex`), там нет ничего, кроме поля для токена.
 */
export const SITE = 'https://korean.meeymirita.ru'
export const BRAND = '우리말'

export interface Seo {
  title: string
  description: string
  noindex?: boolean
  /** картинка для превью ссылки (по умолчанию общая картинка сайта) */
  image?: string
}

const DEFAULT: Seo = {
  title: `${BRAND} — корейский язык с нуля: слова, грамматика, игры`,
  description: 'Личная платформа для изучения корейского с нуля: словарь с чтением и примерами, грамматика по урокам, справочник, тренажёры и игра на слова.',
}

/** Неизвестный адрес: страница «такого нет», в поиск не попадает. */
const NOT_FOUND: Seo = { title: `Такой страницы нет · ${BRAND}`, description: DEFAULT.description, noindex: true }

const PAGES: Record<string, Seo> = {
  '/': DEFAULT,
  '/about': {
    title: `О платформе ${BRAND}: как устроен сайт для изучения корейского`,
    description: 'Слайдер со скриншотами всех страниц: словарь, грамматика, справочник, тренажёры, игра на слова, личный кабинет с заметками и прогрессом.',
  },
  '/history': {
    title: `История изменений платформы ${BRAND}: что и когда добавили`,
    description: 'Как росла платформа для изучения корейского: от первой версии на Vue до поиска, защиты, заметок, игры и автоматических проверок. Что и когда добавляли.',
  },
  '/growth': {
    title: `Рост платформы ${BRAND}: лента событий от первого коммита до сегодня`,
    description: 'Как росла платформа для изучения корейского: главные события слева и справа от растущей лозы, от первого коммита до итога платформы и контактов автора.',
  },
  '/me': {
    title: `Моя страница прогресса · ${BRAND}`,
    description: 'Визитка ученика корейского: сколько дней в пути, дни занятий, выученные слова и уровень. Владелец включает страницу сам и может закрыть в любой момент.',
    image: SITE + '/api/public/og.png',
  },
  '/korean/home': {
    title: `Поиск по корейскому: слова, правила, фразы · ${BRAND}`,
    description: 'Один поиск по словарю, грамматике, справочнику, примерам и буквам корейского. Правило дня, слова на сегодня и календарь занятий.',
  },
  '/korean/words': {
    title: `Корейский словарь с чтением и примерами · ${BRAND}`,
    description: 'Словарь корейского по темам: корейское слово, чтение русскими буквами, перевод и пример предложения с разбором по словам и частицам.',
    noindex: true,
  },
  '/ru': {
    title: `Русско-корейский словарь: как сказать по-корейски · ${BRAND}`,
    description: 'Русско-корейский словарь: самые частые русские слова с корейским переводом, чтением и примерами. Школа, дом, семья, рынок и другие слова для начала.',
  },
  '/dict': {
    title: `Корейско-русский словарь онлайн: 52 000 слов с переводом · ${BRAND}`,
    description: 'Большой корейско-русский словарь: 52 тысячи слов с переводом, значениями, примерами, формами, синонимами и антонимами. Поиск по-корейски, по-русски и по спряжённой форме. Бесплатно.',
  },

  '/korean/grammar': {
    title: `Корейская грамматика по урокам в карточках · ${BRAND}`,
    description: 'Правила корейской грамматики для начинающих: частицы, вежливая форма, отрицание, места и направления. Формулы, таблицы и примеры в каждой карточке.',
    noindex: true,
  },
  '/korean/ref/cheat': {
    title: `Шпаргалка по корейскому: частицы и формулы · ${BRAND}`,
    description: 'Частицы, формулы и шаблоны предложений корейского языка на одной странице: быстро вспомнить, как строится фраза.',
    noindex: true,
  },
  '/korean/ref/talk': {
    title: `Корейский разговорник: фразы и диалоги · ${BRAND}`,
    description: 'Живые корейские фразы, диалоги знакомства и слэнг с переводом и чтением. Подходит, чтобы сразу начать говорить.',
    noindex: true,
  },
  '/korean/ref/hangul': {
    title: `Хангыль: таблица слогов, как читать и писать · ${BRAND}`,
    description: 'Корейский алфавит хангыль: таблица слогов, как читать и как писать буквы, с чтением русскими буквами.',
    noindex: true,
  },
  '/korean/ref/alphabet': {
    title: `Корейский алфавит: все буквы и слоги · ${BRAND}`,
    description: 'Все буквы корейского алфавита и слоги с чтением. Нажмите на букву, чтобы увидеть подробности и примеры.',
    noindex: true,
  },
  '/korean/ref/reading': {
    title: `Правила чтения по-корейски: ㄹ, 받침, звуки · ${BRAND}`,
    description: 'Как читается корейский текст: звучание ㄹ, что происходит между гласными, как читается 받침 и другие особые случаи.',
    noindex: true,
  },
  '/korean/ref/sentences': {
    title: `Примеры корейских предложений с разбором · ${BRAND}`,
    description: 'Все примеры предложений из словаря с переводом. Нажмите на предложение, и оно разберётся по словам, частицам и формам.',
    noindex: true,
  },
  '/korean/ref/expressions': {
    title: `Корейские выражения: устойчивые сочетания со словом · ${BRAND}`,
    description: 'Устойчивые корейские выражения вокруг одного слова (настроение, время, деньги, глаза, руки) с переводом и примерами на пройденной грамматике.',
    noindex: true,
  },
  '/korean/ref/numbers': {
    title: `Корейские числа и счёт: цены и счётные слова · ${BRAND}`,
    description: 'Два вида корейского счёта, цены, количество и счётные слова: когда какой счёт нужен.',
    noindex: true,
  },
  '/korean/today': { title: `Сегодня · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/cabinet': { title: `Мой кабинет · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/chat': { title: `Помощник · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/talks': { title: `Разговоры · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/forms': { title: `Слово в разных формах · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/marks': { title: `Важное · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/mistakes': { title: `Мои ошибки · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/review': { title: `Повторение · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/calendar-demo': { title: `Календарь (демо) · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/upload': { title: `Массовая загрузка картинок · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/garden': { title: `Сад воспоминаний · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/culture': { title: `Культура Кореи · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/exam': { title: `Экзамены · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/translate-sets': { title: `Перевод по грамматикам · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/map': { title: `Карта обучения · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/topik': { title: `Прогноз TOPIK I · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/book-plan': { title: `График уроков · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/know': { title: `Что я уже знаю · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/lab': { title: `Мастерская грамматики · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/report': { title: `Отчёт · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/korea-plan': { title: `План: Корея 2029–2030 · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/services': { title: `Сервисы · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/vlog-study': { title: `Разбор влога · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/korean/vlog': { title: `Влог: смотри и читай по-корейски · ${BRAND}`, description: 'Видео с медленной корейской речью: текст по фразам со временем, перевод по нажатию, подсветка слов из твоего словаря, замедление и повтор фразы.', noindex: true },
  '/korean/clip': { title: `Вырезка из текста · ${BRAND}`, description: 'Вставь корейский текст: слова из твоего словаря подсветятся по очкам, слова большого словаря и перевод покажутся по нажатию. Текст нигде не сохраняется.', noindex: true },
  '/korean/story': { title: `Читать историю · ${BRAND}`, description: 'Учебная история на корейском языке с иллюстрациями, уликами и вопросами для самостоятельного расследования.', noindex: true },
  '/korean/manhwa': { title: `Манхва · ${BRAND}`, description: 'Манхва с главами лентой: листай, отмечай прочитанные главы и продолжай с того места, где остановился.', noindex: true },
  '/korean/lesson': { title: `Уроки по темам грамматики · ${BRAND}`, description: 'Уроки к ближайшим темам книги: правило, примеры и задания с разбором ошибок. Подготовка к занятию с учителем.', noindex: true },
  '/korean/course': { title: `Курс корейского языка · ${BRAND}`, description: 'Видеоуроки корейского языка в двух частях с аудированием, рабочими тетрадями и ответами для самопроверки.', noindex: true },
  '/korean/kgu': { title: `Korean Grammar in Use: содержание · ${BRAND}`, description: 'Содержание учебника Korean Grammar in Use (Beginning): введение, начало, 24 урока и приложение с номерами страниц.', noindex: true },
  '/korean/sites': { title: `Полезные сайты · ${BRAND}`, description: DEFAULT.description, noindex: true },
  '/game/home': { title: `Игры на слова · ${BRAND}`, description: DEFAULT.description, noindex: true },
}

/** SEO страницы по адресу; неизвестный адрес получает общие данные. */
export const seoFor = (path: string): Seo => {
  const p = path.replace(/\/+$/, '') || '/'
  // страницы слов большого словаря (52 тысячи): открыты для поисковиков, в карту сайта не входят, ссылки на них ведут со страниц слов и из поиска
  if (p === '/dict/a') return { title: `Корейские слова по алфавиту: указатель по буквам и слогам · ${BRAND}`, description: 'Корейские слова по первой букве и начальному слогу хангыля с переводом на русский. Выбери сочетание, чтобы открыть список слов из 한국어기초사전.' }
  if (p.startsWith('/dict/a/')) return { title: `Корейские слова по алфавиту · ${BRAND}`, description: 'Список корейских слов на выбранную букву или слог хангыля с переводом на русский, чтением и ссылками на страницы слов.' }
  if (p === '/dict/podborki') return { title: `Подборки корейских слов: топ-100, глаголы, темы · ${BRAND}`, description: 'Подборки корейских слов начального уровня с переводом: 100 главных слов, глаголы, прилагательные, еда, время, числа, семья, цвета. Из словаря 한국어기초사전.' }
  if (p.startsWith('/dict/podborki/')) return { title: `Подборка корейских слов · ${BRAND}`, description: 'Подборка корейских слов начального уровня с переводом на русский, чтением и ссылками на страницы слов.' }
  if (p.startsWith('/ru/')) {
    let word = p.slice('/ru/'.length)
    try { word = decodeURIComponent(word) } catch { /* оставляем как есть */ }
    return { title: `${word} по-корейски: перевод и примеры · ${BRAND}`, description: `Как по-корейски «${word}»: корейские слова с переводом, чтением, уровнем и примерами. Русско-корейский словарь ${BRAND}.` }
  }
  if (p.startsWith('/dict/')) {
    let word = p.slice('/dict/'.length)
    try { word = decodeURIComponent(word) } catch { /* оставляем как есть */ }
    return { title: `${word}: перевод, значение и спряжение · ${BRAND}`, description: `Корейское слово ${word}: перевод на русский, значения, примеры и формы. Данные 한국어기초사전 (Национальный институт корейского языка).` }
  }
  return PAGES[p] ?? NOT_FOUND
}

/** Публичные адреса для карты сайта (то, что не помечено noindex). */
export const indexablePaths = () => Object.entries(PAGES).filter(([, s]) => !s.noindex).map(([p]) => p)
export const privatePaths = () => Object.entries(PAGES).filter(([, s]) => s.noindex).map(([p]) => p)

/** Канонический адрес страницы (без завершающего «/», кроме главной). */
export const canonicalOf = (path: string) => SITE + (path === '/' ? '/' : path.replace(/\/+$/, ''))

/** Всё для <head> страницы: title, description, robots, Open Graph и Twitter. Подставляет app.vue через useSeoMeta (на сервере и в браузере). */
export function seoMetaFor(path: string) {
  const s = seoFor(path)
  const image = s.image ?? SITE + '/og-image.png'
  return {
    title: s.title,
    description: s.description,
    robots: s.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large',
    ogTitle: s.title,
    ogDescription: s.description,
    ogUrl: canonicalOf(path),
    ogImage: image,
    twitterTitle: s.title,
    twitterDescription: s.description,
    twitterImage: image,
  }
}
