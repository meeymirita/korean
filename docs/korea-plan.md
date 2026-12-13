# План: Корея 2029–2030

Страница `/korean/korea-plan` (только владелец; с 2026-12-13): план IT-магистратуры в Корее со скидкой за TOPIK 4 одной страницей. Открывается из «Сервисов» (карточка «План: Корея» на странице и во вкладке кабинета). Это бывший Excel «Корея 2029-2030 IT-магистратура TOPIK4.xlsx»: листы «Дашборд», «Вузы», «Прогноз», «Виза и деньги», «GKS», «Прогресс», «План», «Ещё проверить», «Вопросы», «Источники» и «Параметры» теперь разделы одной страницы. Отдельных копий плана на сайте нет: всё лежит в одном JSON на сервере.

Две вкладки (`?tab=full`, по умолчанию «Кратко»): «Кратко» это карточки сверху, «Главное», живые числа учёбы, пять самых дешёвых вузов на 4 семестра и когда будет TOPIK 4; «Подробно» это всё остальное (вузы, деньги, виза, GKS, прогресс, план). Вводные сверху общие для обеих вкладок.

## Откуда данные

| Что | Откуда |
|---|---|
| вузы, тарифы, скидки, визы, общежития, GKS, план по полугодиям, вопросы, источники, вводные | JSON, который присылает Claude из десктопного приложения (или владелец кнопкой «Загрузить JSON») |
| прогноз денег на 4 семестра, 1-й семестр с TOPIK 3 и 4, подработка, даты книг, TOPIK 4 и ближайший набор, карточки сверху | считает сайт из вводных (`src/lib/koreaPlan.ts`, формулы листов Excel); при смене года старта, курса, роста платы или темпа всё пересчитывается |
| сколько грамматик пройдено, по каким разделам, сколько тем пройдено в книгах 1A и 1B, доля пути до TOPIK 4, сколько слов в словаре | живьём из данных сайта (карточки `st: 'ok'` и `bk` в `grammar.ts`, `STUDY`), а не из JSON; книги 2A–4B на сайте не заведены, для них остаётся темп |
| курс воны к рублю (`rate_cbr`) | живьём у Банка России: сервер берёт `https://www.cbr.ru/scripts/XML_daily.asp` и кэширует на 6 часов (`GET /api/korea-plan/rate`, `meta.korea_rate_v1`); значение из JSON только запасное |
| тарифы, скидки, условия, виза, общежития, GKS, минимальная ставка, вопросы и источники | из гайдов вузов и официальных сайтов, у каждого вуза ссылка и год тарифа; сайт сам их не обновляет, данные присылаются заново |
| рост платы, запас курса, темп книг, подработка, профиль | допущения и слова владельца, не подтверждены источником; на вкладке «Кратко» блок «Что подтверждено, а что допущение» собирает их из пометок `source` у вводных |

Отдельно не дублируется: прогноз баллов TOPIK I остаётся на странице экзаменов (`/korean/exam?tab=topik`), прогноз выучивания словаря в кабинете, поэтому здесь только когда по темпу выйдет TOPIK 4.

## API

`/api/korea-plan` (владелец; токен входящих читает, токен с записью присылает):

- `GET /api/korea-plan` → `{ at, doc }` (последняя версия или `doc: null`);
- `POST /api/korea-plan` с JSON плана целиком → новая версия, прежняя уходит в историю (до 30, `meta.korea_plan_hist_v1`);
- `GET /api/korea-plan/rate` → `{ at, date, rub1000, stale? }` курс воны от Банка России (читает и токен входящих);
- `GET /api/korea-plan/versions` → список прежних версий (`at`, `title`, `size`), только владелец;
- `POST /api/korea-plan/restore` с `{ "at": <время версии> }` → вернуть версию (текущая сама уходит в историю), только владелец.

Сервер проверяет форму (`meta.title`, `params`, `universities` с `id`, `name`, `tuition_per_semester`; до 400 КБ), остальные разделы необязательны: нет раздела, нет блока на странице. Хранится в `meta.korea_plan_v1`.

Как отправляет Claude: токен входящих с записью (страница «Слова» → «API» → «Входящие»), затем `curl -X POST -H "Authorization: Bearer <токен>" -H "Content-Type: application/json" --data-binary @plan.json https://korean.meeymirita.ru/api/korea-plan`. Всегда присылай план целиком (не кусок), так проще откатить.

## Формат JSON

Ключи верхнего уровня (суммы в вонах, проценты долями: 0.6 = 60%, месяцы `ГГГГ-ММ`):

- `meta`: `title`, `checked` (дата сверки `ГГГГ-ММ-ДД`), `note`;
- `params`: объекты `{ label, value, source }`. Нужны: `rate_plan`, `rate_cbr`, `start_year`, `growth_low`, `growth_base`, `growth_high`, `round_step`, `first_payment_limit`, `visa_amount`, `min_wage_2027`, `work_hours_topik4`, `work_hours_no_topik4`, `weeks_per_month`, `book_1a_done`, `pace_now_months`, `pace_fast_months`, `pace_fastest_months`, `grammar_per_week`, `months_4b_to_topik_result`; нет ключа, берётся значение по умолчанию;
- `profile` (необязательно, блок «Моё положение» на вкладке «Кратко»): `education` (список `level`, `years`, `field`, `diploma` в виде `ГГГГ-ММ`, `note`), `achievements`, `notes`; по диплому считается, сколько лет пройдёт до старта;
- `findings`: список строк («Главное»);
- `universities`: по вузу `id`, `name`, `city`, `type`, `programs`, `tuition_per_semester`, `admission_fee`, `tariff_year`, `discount_topik4` и `discount_topik3` (`tuition_pct`, `fixed`, `fee_pct`), `discount_semesters`, `conditions`, `language`, `after_first_semester`, `visa` (`amount`, `alternatives`), `guide`, `source_url`, `note`; ещё `conditional: true`, если скидка держится на условиях сверх приёма (стипендия по отбору, рекомендация кафедры, «без работы»): тогда рядом считается итог без неё (метка «с условием», звёздочка у вуза, колонка «Без скидки с условием», карточка «дешевле всего без условий»), и `my_check`: список `{ ok, text }` проверок этих условий по моему положению (`true` выполняется, `false` нет, `null` решаешь ты), они видны в раскрытой строке вуза;
- `dormitories` (`name`, `from`, `to`, `includes`), `visa.note`, `gks` (`items`, `stipend_month_krw`, `language_points`, `notes`);
- `progress`: `as_of`, `now` (`books_done`, `books_total`), `vocabulary_history`, `vocabulary_targets`, `books` (`book`, `level`, `topik_after`), `intakes` (`intake`, `apply_from`), `assumption`;
- `plan` (`period`, `korean`, `admission_money`, `priority`, `status`), `check_more`, `questions`, `sources`.

Поля с готовыми расчётами (`forecast`, `first_semester`, `charts`, `kpi`, `part_time_work`, `forecast_summary`) сайт не читает: он считает всё сам, чтобы цифры не расходились с вводными.

## Устройство

| Что | Где |
|---|---|
| страница | `views/korean/KoreaPlanView.vue`, `pages/korean/korea-plan.vue` |
| блоки | `components/korea-plan/` (`KpSummary`, `KpUniversities`, `KpMoney`, `KpProgress`, `KpPlan`, `KpBars`) |
| расчёты | `lib/koreaPlan.ts` (тест `frontend/test/korea-plan.spec.ts`, цифры Kunsan и Kangwon сверены с Excel), `composables/useKoreaPlan.ts` |
| запросы | `stores/koreaPlan.ts` |
| сервер | `backend/src/koreaplan/` (тест `backend/test/korea-plan.spec.ts`) |

Вводные сверху страницы (год старта, курс, рост платы, темп) хранятся только на время вкладки (`usePersisted`), в JSON они не пишутся.
