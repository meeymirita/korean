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
шаг информационный (команда кончается `|| true`, чтобы PR не краснел), блокирует только `npm audit --audit-level=high` в `ci.yml`. Запуск: push в `main`, pull request, раз в неделю.
Исключения в `.gitleaks.toml`: два ложных срабатывания (имя ключа `PREFS_KEY` в `manhwa.state.ts`, тест `shortcuts.test.mjs`); новое срабатывание сначала проверь, настоящий секрет перевыпусти.
Локально: `docker run --rm -v "$PWD:/repo" ghcr.io/gitleaks/gitleaks:v8.30.1 detect --source /repo --redact` (на этой истории идёт несколько минут).

## Lighthouse CI (`.github/workflows/lighthouse.yml`, `lighthouserc.json`)

Раз в неделю и руками (`gh workflow run Lighthouse`) меряет боевой сайт: `/`, `/about`, `/history`, `/dict`, `/ru` (с настоящим сервером, сжатием Caddy и словарём).
Замер боевого сайта 2026-12-04 после правки главной картинки: LCP главной 2,2 с (было 4,8 с), best-practices 0,77 на всех страницах (было 0,73), остальное выше порога. Пороги только предупреждения, отчёты открываются по ссылкам в журнале запуска. Первый замер на сборке без API (2026-12-04) был нерепрезентативным: best-practices 0,73 давали сторонние куки Яндекс.Метрики и 502 от несуществующего API. Метрика остаётся решением владельца.
Замер ходит на сайт обычным браузером, Метрика может засчитать его как визиты (раз в неделю, пять страниц).

## Бюджет размера сборки (`scripts/check-build-size.mjs`)

После сборки CI считает сумму JS и CSS в `frontend/.output/public/_nuxt` (на 2026-12-04 было 4,99 МБ) и падает, если она больше лимита из `scripts/build-size-budget.json` (5,65 МБ; поднят с 5,5 осознанно 2026-12-06: уроки по темам с таблицами, текстами и словами добавили около 0,05 МБ данных, на 2026-12-06 было 5,55 МБ).
Выросло законно: подними лимит в том же коммите и напиши, почему. Картинки в бюджет не входят. Локально: `npm run build`, затем `node scripts/check-build-size.mjs`. Тест логики: `tests/build-size.test.mjs`.

## Одна команда перед пушем (`npm run check`)

Подряд: `deps`, `knip`, `spell`, `lint`, `type-check`. Хуков git нет (решение: ноутбук слабый, одна тяжёлая команда за раз). Тесты отдельно, по файлу.
Dependabot (`.github/dependabot.yml`) следит за пакетами, Actions и Dockerfile'ами сайта и сервера. Образы Gitleaks и OSV-Scanner в `security.yml` записаны в строках `run:`, его проверка их не видит: версии обновляй руками раз в несколько месяцев.
`vite` во фронте закреплён ниже 8.3 (8.4 ломает сборку сервера Nuxt 4.6.4: `EXTERNAL_MODULES_CANNOT_BE_TRANSFORMED_TO_MODULES` на `unctx`, проверено 2026-12-04); снять запрет, когда Nuxt объявит поддержку.

## Версии API и открытая документация

`/api/v1/...` равен `/api/...`. Документация (Scalar, Swagger удалён 2026-12-04): открытая часть `/api/v1/docs` (только открытые маршруты) и полная `/api/v1/docs/full` (все маршруты, только после входа владельца): подробности и устройство в `docs/server.md`, раздел «API».

## Что проверено и что осталось (2026-12-04)

Проверено: слои без нарушений, `knip` чистый, опечаток нет, CI и Deploy зелёные, `/api/v1/docs` открывается на боевом сайте (в браузере, Scalar без рекламных кнопок), Gitleaks без настоящих секретов (два ложных срабатывания в `.gitleaks.toml`).
Осталось (в `docs/ideas.md`, раздел 11): неиспользуемые экспорты в `knip`, куки Метрики и CSS первой страницы против скорости, девять средних уязвимостей OSV во фронте без исправлений выше по цепочке.
