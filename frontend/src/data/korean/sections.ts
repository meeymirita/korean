export interface Section {
  id: string
  num: string
  menu: string
  kicker: string
  title: string
  sub: string
  /** открывается только после входа по токену */
  private?: boolean
  /** только для владельца: гость (по гостевому токену) страницу не видит */
  owner?: boolean
  /** страница живёт вкладкой внутри другого раздела и не показывается в меню */
  group?: string
}

export const sections: Section[] = [
  { id: 'home', num: '00', menu: 'Главная', kicker: 'Обзор', title: 'Главная', sub: 'поиск по всему сайту и статистика' },
  { id: 'cabinet', num: '01', menu: 'Кабинет', kicker: 'Профиль и прогресс', title: 'Мой кабинет', sub: 'профиль, повторение, итоги недели, история и настройки', private: true },
  { id: 'today', num: '02', menu: 'Сегодня', kicker: 'На сегодня', title: 'Сегодня', sub: 'случайные слова, правило и задания — каждый раз новые', private: true },
  { id: 'words', num: '03', menu: 'Слова', kicker: 'Словарь', title: 'Слова', sub: 'словарь корейского', private: true },
  { id: 'grammar', num: '04', menu: 'Грамматика', kicker: 'Правила', title: 'Грамматика', sub: 'нажми на карточку — откроется объяснение', private: true },
  { id: 'translate-sets', num: '31', menu: 'Перевод по грамматикам', kicker: 'Задания', title: 'Перевод по грамматикам', sub: 'выбери грамматику и уровень, отметь русские предложения, возьми набор в работу и получи проверку', private: true, owner: true },
  { id: 'map', num: '27', menu: 'Карта', kicker: 'По учебнику', title: 'Карта обучения', sub: 'граф тем по книгам 1A и 1B: пройденные темы расцвели, дальше бутоны', private: true },
  { id: 'ref', num: '05', menu: 'Справочник', kicker: 'Справочник', title: 'Справочник', sub: 'шпаргалка, разговорник, выражения, письмо, чтение, примеры и числа', private: true },
  { id: 'cheat', num: '05', menu: 'Шпаргалка', kicker: 'Формулы', title: 'Шпаргалка', sub: 'частицы, формулы, шаблоны предложений', private: true, group: 'ref' },
  { id: 'talk', num: '05', menu: 'Разговорник', kicker: 'Фразы', title: 'Разговорник', sub: 'фразы из TikTok, диалоги знакомства, слэнг', private: true, group: 'ref' },
  { id: 'hangul', num: '05', menu: 'Хангыль', kicker: 'Письмо', title: 'Хангыль', sub: 'таблица слогов, как читать и писать', private: true, group: 'ref' },
  { id: 'alphabet', num: '05', menu: 'Алфавит', kicker: 'Буквы', title: 'Алфавит', sub: 'все буквы и слоги', private: true, group: 'ref' },
  { id: 'reading', num: '05', menu: 'Чтение', kicker: 'Чтение', title: 'Правила чтения', sub: 'как звучит ㄹ, что происходит между гласными, 받침 и другие случаи', private: true, group: 'ref' },
  { id: 'sentences', num: '05', menu: 'Примеры', kicker: 'Из словаря', title: 'Примеры предложений', sub: 'все предложения из словаря', private: true, group: 'ref' },
  { id: 'expressions', num: '05', menu: 'Выражения', kicker: 'Сочетания', title: 'Выражения', sub: 'устойчивые сочетания вокруг одного слова: настроение, время, деньги…', private: true, group: 'ref' },
  { id: 'numbers', num: '05', menu: 'Числа', kicker: 'Счёт', title: 'Числа и счёт', sub: 'цены, количество, счётные слова', private: true, group: 'ref' },
  { id: 'trainers', num: '06', menu: 'Тренажёры', kicker: 'Игры', title: 'Тренажёры слов', sub: 'найди пару и напиши перевод', private: true, group: 'extra' },
  { id: 'review', num: '07', menu: 'Повторение', kicker: 'Карточки', title: 'Повторение', sub: 'вспомни слово, переверни карточку и отметь: помню или не помню', private: true },
  { id: 'quick', num: '09', menu: '5 минут', kicker: 'Быстрый набор', title: '5 минут', sub: 'десять заданий вперемешку: слабые слова, правило и новое', private: true, group: 'extra' },
  { id: 'mistakes', num: '10', menu: 'Мои ошибки', kicker: 'Слабые места', title: 'Мои ошибки', sub: 'слова, в которых ошибаешься чаще всего, и быстрая тренировка', private: true, group: 'extra' },
  { id: 'marks', num: '11', menu: 'Важное', kicker: 'Закладки', title: 'Важное', sub: 'слова и правила, отмеченные звёздочкой', private: true, group: 'extra' },
  { id: 'particles', num: '12', menu: 'Частицы', kicker: 'Тренажёр', title: 'Частицы и окончания', sub: 'вставь нужную форму в предложение: для каждого правила свой набор', private: true, group: 'extra' },
  { id: 'pairs', num: '13', menu: 'Похожие слова', kicker: 'Тренажёр', title: 'Похожие, но разные', sub: 'выбери верное слово среди похожих', private: true, group: 'extra' },
  { id: 'translate', num: '14', menu: 'Перевод', kicker: 'Тренажёр', title: 'Переведи предложение', sub: 'целое предложение: на русский, на корейский или вперемешку', private: true, group: 'extra' },
  { id: 'syllables', num: '15', menu: 'Слоги', kicker: 'Тренажёр', title: 'Собери слово по слогам', sub: 'по переводу собери корейское слово из слогов', private: true, group: 'extra' },
  { id: 'pics', num: '23', menu: 'Картинки', kicker: 'Тренажёр', title: 'Угадай по картинке', sub: 'слово и шесть картинок: найди подходящую', private: true, group: 'extra' },
  { id: 'forms', num: '16', menu: 'Формы', kicker: 'Глаголы и прилагательные', title: 'Слово в разных формах', sub: 'настоящее, прошедшее и отрицание у глаголов и прилагательных', private: true, group: 'extra' },
  { id: 'talks', num: '22', menu: 'Разговоры', kicker: 'История', title: 'Разговоры', sub: 'чаты с помощником и голосовые разговоры в одном списке с поиском по тексту', private: true, owner: true, group: 'extra' },
  { id: 'chat', num: '17', menu: 'Помощник', kicker: 'Вопросы по корейскому', title: 'Помощник', sub: 'спроси про слово или правило и проверь своё предложение', private: true, owner: true },
  { id: 'garden', num: '09', menu: 'Сад', kicker: 'Прогресс слов', title: 'Сад воспоминаний', sub: 'каждое выученное слово — цветок, а ещё коллекция карточек', private: true },
  { id: 'culture', num: '18', menu: 'Культура', kicker: 'Мини-уроки', title: 'Культура Кореи', sub: 'еда, праздники и этикет короткими карточками', private: true, group: 'extra' },
  { id: 'know', num: '19', menu: 'Что я знаю', kicker: 'Перед созвоном', title: 'Что я уже знаю', sub: 'пройденная грамматика на одной странице: формула и пример', private: true, group: 'extra' },
  { id: 'lab', num: '20', menu: 'Мастерская', kicker: 'Грамматика', title: 'Мастерская грамматики', sub: 'собери предложение из слов, частиц и окончаний и посмотри, почему так', private: true, group: 'extra' },
  { id: 'keyboard', num: '21', menu: 'Клавиатура', kicker: 'Тренажёр', title: 'Печать на корейском', sub: 'от букв до предложений: учись печатать вслепую на корейской раскладке', private: true, group: 'extra' },
  { id: 'lesson', num: '34', menu: 'Уроки', kicker: 'Грамматика', title: 'Уроки по темам', sub: 'правило, примеры и задания к ближайшим темам книги: подготовка к занятию с Лерой', private: true, owner: true, group: 'extra' },
  { id: 'book-plan', num: '36', menu: 'График', kicker: 'Грамматика', title: 'График уроков', sub: 'уроки с Лерой по всем книгам от 1A до 4B: что и когда разобрано и что дальше, закрепление после каждой единицы', private: true, owner: true, group: 'extra' },
  { id: 'kgu', num: '33', menu: 'Учебник', kicker: 'Грамматика', title: 'Korean Grammar in Use', sub: 'содержание купленного учебника: введение, 24 урока и приложение (демо)', private: true, owner: true, group: 'extra' },
  { id: 'sites', num: '22', menu: 'Сайты', kicker: 'Практика', title: 'Полезные сайты', sub: 'словари, уроки, произношение и общение с носителями', private: true, group: 'extra' },
  { id: 'clip', num: '26', menu: 'Вырезка', kicker: 'Свой текст', title: 'Вырезка из текста', sub: 'вставь корейский текст: слова из твоего словаря подсветятся, по нажатию будет перевод', private: true, group: 'extra' },
  { id: 'services', num: '23', menu: 'Сервисы', kicker: 'Сервер', title: 'Сервисы', sub: 'контейнеры, журналы, поиск, Grafana и Prometheus', private: true, owner: true, group: 'extra' },
  { id: 'korea-plan', num: '35', menu: 'План: Корея', kicker: 'Цель', title: 'План: Корея 2029–2030', sub: 'IT-магистратура со скидкой за TOPIK 4: вузы, деньги, GKS, темп учёбы и план по полугодиям', private: true, owner: true, group: 'extra' },
  { id: 'report', num: '25', menu: 'Отчёт', kicker: 'Кабинет', title: 'Отчёт', sub: 'все ответы по режимам: графики, PDF и каждое занятие целиком', private: true, owner: true, group: 'extra' },
  { id: 'exam', num: '24', menu: 'Экзамены', kicker: 'Проверка знаний', title: 'Экзамены', sub: 'блиц дня, экзамен единицы, большой экзамен и пробник TOPIK I в одном месте', private: true, owner: true },
  { id: 'vlog-study', num: '29', menu: 'Разбор влога', kicker: 'Живая речь', title: 'Разбор влога', sub: 'текст влога с переводом, справка по новой грамматике и слова', private: true, group: 'extra' },
  { id: 'story', num: '30', menu: 'Истории', kicker: 'Чтение', title: 'История', sub: 'учебное дело с уликами и вопросами', private: true, owner: true, group: 'extra' },
  { id: 'manhwa', num: '30', menu: 'Манхва', kicker: 'Чтение', title: 'Манхва', sub: 'главы лентой: листай, отмечай прочитанное, продолжай с того места, где остановился', private: true, owner: true },
  { id: 'course', num: '37', menu: 'Курс', kicker: 'Живая речь', title: 'Курс корейского языка', sub: 'Видеоуроки, аудирование и задания для самопроверки', private: true, owner: true },
  { id: 'vlog', num: '28', menu: 'Влог', kicker: 'Живая речь', title: 'Влог', sub: 'видео с медленной речью: текст по фразам, перевод по нажатию и подсветка слов', private: true },
]

/** вкладки раздела «Справочник» */
export const refTabs = sections.filter(s => s.group === 'ref')

export const REF_TAB_KEY = 'ref_last_tab'

/** Последняя открытая вкладка справочника (или первая). */
export function lastRefTab() {
  try {
    const id = localStorage.getItem(REF_TAB_KEY)
    if (refTabs.some(t => t.id === id)) return id!
  } catch {
    /* хранилище недоступно */
  }
  return refTabs[0]!.id
}

export const sectionById = (id: string) => sections.find(s => s.id === id)!

/** Значки пунктов бокового меню: имена иконок из `src/lib/icons.ts`. У каждого пункта свой значок (тест `menu-icons.spec.ts`). */
export const MENU_ICONS: Record<string, string> = { game: 'dice', home: 'home', today: 'sun', cabinet: 'heart', words: 'dict', grammar: 'grammar', ref: 'book', trainers: 'target', review: 'card', garden: 'sakura', chat: 'speech', exam: 'trophy', culture: 'flag-kr', know: 'bulb', map: 'plant-bloom', lab: 'wand', sites: 'telescope', kgu: 'comet', lesson: 'calendar', clip: 'pen', course: 'star', vlog: 'picture', manhwa: 'sparkle', story: 'cat-q', report: 'chart', mistakes: 'eraser', marks: 'goldstar', forms: 'wrench', services: 'gear', 'korea-plan': 'plant-bud', 'book-plan': 'plant-sprout',
  // страницы, которых нет в строке меню, но они есть в выезжающей панели групп (`menu.ts`); значки тоже не повторяются
  'translate-sets': 'notebook', quick: 'stopwatch', particles: 'puzzle', pairs: 'arrows', translate: 'chat', syllables: 'sprout', pics: 'question', talks: 'mail', keyboard: 'pencil', docs: 'key', 'vlog-study': 'search',
  cheat: 'check', talk: 'hearts', hangul: 'han', alphabet: 'board', reading: 'moon', sentences: 'macaron', expressions: 'rocket', numbers: 'clock' }
