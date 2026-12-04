# Границы слоёв и проверки кода

## dependency-cruiser (`npm run deps`)

Аналог Deptrac для TypeScript. Правила в `.dependency-cruiser.cjs`, псевдонимы `@/` и `~/` в `tsconfig.deps.json`.
Типовые импорты (`import type`) не считаются: цикл через тип не ломает код.

| Правило | Что запрещает |
|---|---|
| `no-circular` | циклические импорты |
| `front-lib-is-bottom` | `lib/` и `data/` берут `components`, `views`, `pages`, `composables` (`stores` и `game` им можно) |
| `front-game-below-ui` | `game/` берёт `components`, `views`, `pages` |
| `front-stores-below-ui` | `stores/` и `composables/` берут `components`, `views`, `pages` |
| `front-components-below-views` | `components/` берёт `views`, `pages` |
| `front-views-below-pages` | `views/` берёт `pages` |
| `no-front-back-mix`, `no-back-front-mix` | сайт и сервер импортируют друг друга |
| `src-not-from-tests` | боевой код импортирует тесты |

Порядок слоёв на сайте: `lib`, `data` → `game`, `stores` → `composables` → `components` → `views` → `pages`.
Тест `tests/deps.test.mjs` запускает проверку, CI тоже (внутри `npm test`).


## knip (`npm run knip`)

Ищет неиспользуемые файлы и пакеты и пакеты без записи в `package.json`. Настройка в `knip.json` (по рабочим папкам `frontend`, `backend`).
Неиспользуемые экспорты и типы выключены (проверено 2026-12-04: около 130). Многие экспортированы ради тестов, которые грузят модули через `tests/_load.mjs` по строке пути, knip их использования не видит; `knip --fix` вслепую сломал бы тесты. Включать можно по папкам, сверяя каждое имя с `tests/` и `scripts/`.
Запускается в CI перед типами.

## cspell (`npm run spell`)

Ищет опечатки в `docs/`, README, CLAUDE.md и коде (русский словарь `@cspell/dict-ru_ru`, корейские знаки и ссылки пропускаются).
Настройка в `cspell.json`, слова проекта (имена, сокращения, транслитерация) в `cspell-words.txt`. Список собран из текущего кода, чтобы ловить только **новые** опечатки.
Слово верное, но подчёркнуто: допиши его в `cspell-words.txt` (по алфавиту). Данные `frontend/src/data/korean/` не проверяются.

## Gitleaks и OSV-Scanner (`.github/workflows/security.yml`)

Gitleaks ищет ключи и токены во всей истории git (репозиторий открытый). OSV-Scanner сверяет три `package-lock.json` с базой osv.dev;
шаг информационный (`continue-on-error`), блокирует только `npm audit --audit-level=high` в `ci.yml`. Запуск: push в `main`, pull request, раз в неделю.
Исключения в `.gitleaks.toml`: два ложных срабатывания (имя ключа `PREFS_KEY` в `manhwa.state.ts`, тест `shortcuts.test.mjs`); новое срабатывание сначала проверь, настоящий секрет перевыпусти.
Локально: `docker run --rm -v "$PWD:/repo" ghcr.io/gitleaks/gitleaks:v8.30.1 detect --source /repo --redact` (на этой истории идёт несколько минут).

## Lighthouse CI (`.github/workflows/lighthouse.yml`, `lighthouserc.json`)

Раз в неделю и руками (`gh workflow run Lighthouse`) собирает сайт и меряет `/`, `/about`, `/history` (без сервера API, поэтому `/dict` и `/ru` не входят).
Пороги только предупреждения. Локальный замер 2026-12-04 (`/about`, сервер Nuxt без Caddy, поэтому без сжатия и кэша): скорость 0,47, доступность 0,96, best-practices 0,74, SEO 1,0. Ниже скорости виноваты крупные картинки обзора, 125 КБ CSS и 380 КБ JS первой страницы; ошибка в консоли — только 502 от несуществующего локального API. Настоящие цифры смотри в запуске на GitHub. Не проверялось локально (тяжёлая сборка), первый запуск смотри в журнале.

## Одна команда перед пушем (`npm run check`)

Подряд: `deps`, `knip`, `spell`, `lint`, `type-check`. Хуков git нет (решение: ноутбук слабый, одна тяжёлая команда за раз). Тесты отдельно, по файлу.
Dependabot (`.github/dependabot.yml`) следит за пакетами, Actions и Dockerfile'ами сайта и сервера. Образы Gitleaks и OSV-Scanner в `security.yml` записаны в строках `run:`, его проверка их не видит: версии обновляй руками раз в несколько месяцев.

## Бюджет размера сборки (`scripts/check-build-size.mjs`)

После сборки CI считает сумму JS и CSS в `frontend/.output/public/_nuxt` (на 2026-12-04 было 4,99 МБ) и падает, если она больше лимита из `scripts/build-size-budget.json` (5,5 МБ, запас около 10%).
Выросло законно: подними лимит в том же коммите и напиши, почему. Картинки в бюджет не входят. Локально: `npm run build`, затем `node scripts/check-build-size.mjs`.
