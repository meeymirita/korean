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

Раз в неделю и руками (`gh workflow run Lighthouse`) меряет боевой сайт: `/`, `/about`, `/history`, `/dict`, `/ru` (с настоящим сервером, сжатием Caddy и словарём).
Пороги только предупреждения, отчёты открываются по ссылкам в журнале запуска. Первый замер на сборке без API (2026-12-04) был нерепрезентативным: best-practices 0,73 давали сторонние куки Яндекс.Метрики и 502 от несуществующего API. Метрика остаётся решением владельца.
Замер ходит на сайт обычным браузером, Метрика может засчитать его как визиты (раз в неделю, пять страниц).
