# Боевой сервер

Ubuntu (`root@se-40678`), проект в `/var/sites/korean`, сайт `https://korean.meeymirita.ru` (отдельный блок в Caddy). Главная `meeymirita.ru` другой проект.
Владелец заходит по SSH сам, Claude доступа не имеет: команды даём текстом, короткие (терминал владельца портит длинные строки), перед правкой конфига просим показать его (`cat`).

## Ресурсы боевого сервера (снято владельцем 2026-12-12, не спрашивай заново)

| Что | Значение |
|---|---|
| Память | 3,8 ГБ всего; занято 1,4 ГБ, кэш файлов 1,9 ГБ, доступно 2,4 ГБ |
| Подкачка (swap) | 2 ГБ, использовано 751 МБ: **памяти впритык**, подкачка уже работает |
| Диск | 58 ГБ, занято 41 ГБ (71%), свободно 17 ГБ; `/boot` 17% |
| Кэш манхвы на диске | `MANHWA_CACHE_MB=2000` (в `.env.example` по умолчанию 3000) |
| Redis для кэша | `CACHE_REDIS_MAXMEMORY=256mb`, `CACHE_REDIS_MEM_LIMIT=384m` (по умолчанию 512mb и 768m) |

Что из этого следует:
- Сервер **не недогружен**: память почти вся занята, подкачка в работе. Запас есть по диску (17 ГБ), но не по памяти.
- Новые тяжёлые сервисы на этот сервер не ставить без расчёта по памяти: свой GitLab требует от 4 ГБ и сюда не помещается, лёгкий Forgejo (около 300–500 МБ) возможен только вместо чего-то другого или на втором сервере.
- Кэш держим там, где он ничего не стоит: HTTP-заголовки (браузер), запоминание в браузере (`lib/swr.ts`) и дисковый кэш манхвы. Redis-кэш ограничен 256 МБ: класть туда только мелкое и пересчитываемое (список манхв, словарь, отчёты), не страницы целиком.
- Значения `.env` на сервере правит владелец (`MANHWA_CACHE_MB`, `CACHE_REDIS_*` применяются после `docker compose up -d`).

## Как это работает
Подробно про стек, обновление, копии и мониторинг: `docs/docker.md`. Здесь: сервер, Caddy, защита, диагностика.
| Что | Как |
|---|---|
| Сайт и API | контейнеры `frontend` (`127.0.0.1:3000`) и `backend` (`127.0.0.1:3001`) из `docker-compose.yml`, `restart: unless-stopped` |
| Данные | том `app-data` (картинки, копии), база в томе PostgreSQL; секреты в `.env` проекта (права 600), оба вне git |
| Видео | на Яндекс.Диске, папка `korean_video`; хостовый Caddy шлёт `/video/*` на `/api/video/*` (`docs/disk-and-telegram.md`). Старая `/var/sites/korean-video/` не нужна |
| Вход | хостовый Caddy сервера (`/etc/caddy/Caddyfile`, ниже блок сайта), он же обслуживает остальные сайты; Caddy из compose (профиль `edge`) на сервере не включают |
| Docker | Docker Engine и Compose v2 (`docker compose version`) |

## Обновление
**Обычно автоматически:** пуш в `main` → CI → при зелёном CI сам запускается Deploy (GitHub Actions, по SSH выполняет `scripts/deploy.sh`); при красном CI деплоя нет. Вручную: `cd /var/sites/korean && bash scripts/deploy.sh` (или Actions → Deploy → Run workflow). Скрипт отказывается работать при несохранённых правках, делает `git pull --ff-only`, копию базы, собирает образы, запускает изменившиеся службы и ждёт ответа `/api/health` и сайта до 60 секунд. **Если что-то не ответило или сборка упала, возвращает прежнюю версию.**
Параметры: `--force`, `--no-restart`, `--no-backup`. Telegram-уведомление по желанию: `/etc/korean-deploy.env` с `NOTIFY_TELEGRAM_TOKEN` и `NOTIFY_TELEGRAM_CHAT` (права 600).
Тест: `tests/deploy.test.mjs`. Диагностика: `docker compose ps`, `docker compose logs --tail 50 backend`, `docker compose logs --tail 50 frontend`, `curl http://127.0.0.1:3001/api/health`; то же без консоли в «Кабинет → Сервисы».

## Caddy (`/etc/caddy/Caddyfile`, блок сайта)
```
korean.meeymirita.ru {
    encode zstd gzip
    log {
        output file /var/log/caddy/korean.log {
            mode 640
            roll_size 20MiB
            roll_keep 5
        }
        format json
    }
    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "no-referrer"
        Permissions-Policy "camera=(), microphone=(self), geolocation=(), payment=()"
        -Server
    }
    @usual not path /api/music/upload
    request_body @usual {
        max_size 60MB
    }
    request_body /api/music/upload {
        max_size 350MB
    }
    @pages path / /index.html /sitemap.xml /robots.txt
    header @pages Cache-Control "no-cache"
    handle /api/* {
        reverse_proxy 127.0.0.1:3001
    }
    handle_path /video/* {
        rewrite * /api/video{path}
        reverse_proxy 127.0.0.1:3001
    }
    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
```
После правки: `caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`. `/api/*` и `/video/*` должны стоять выше общего `handle`. Content-Security-Policy сайт ставит сам (пока в режиме отчёта, см. ниже), в Caddy её не добавляй. Строку `@assets … immutable` не добавляй: Caddy навешивал её и на 404 и 502 во время деплоя, и браузеры запоминали ошибку на год (Nuxt сам ставит нужный заголовок на найденные файлы).

### Страница обслуживания на время деплоя (вставляет владелец руками)
Пока контейнеры перезапускаются, Caddy отдаёт голый 502. Страница `docker/caddy/maintenance.html` (самодостаточная, сама обновляется раз в 15 секунд) это исправляет. Хостовый Caddy вне репозитория, поэтому делается руками:
```
mkdir -p /var/www/maintenance
cp /var/sites/korean/docker/caddy/maintenance.html /var/www/maintenance/
```
В блок `korean.meeymirita.ru` перед закрывающей `}` добавить:
```
    handle_errors {
        @down expression {http.error.status_code} in [502, 503, 504]
        handle @down {
            header Cache-Control "no-store"
            header Retry-After "15"
            @api path /api/*
            handle @api {
                respond `{"error":"maintenance"}` 503
            }
            handle {
                root * /var/www/maintenance
                rewrite * /maintenance.html
                file_server {
                    status 503
                }
            }
        }
    }
```
Дальше `caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`. `no-store` обязателен: иначе браузер запомнит ошибку (см. предупреждение про `@assets` выше). Файл после правки в репозитории копируй заново. Проверка: `docker compose stop frontend`, открыть сайт (страница с 우리말), `docker compose start frontend`.

## Защита от парсинга (словарь `/dict`, `/ru`)
Словарь открыт людям и поисковикам, но массовый сбор затруднён (решение владельца 2026-11-29). Полностью защитить открытый сайт нельзя: цель в том, чтобы сбор был медленным и давал мусор.
- **Страницы** (`frontend/src/nitro/middleware/scrape-guard.ts`, логика и пороги в `src/lib/scrapeGuard.ts`, тест `tests/scrape-guard.test.mjs`): считаются запросы страниц с одного адреса (переходы внутри сайта сервера не касаются, поэтому человек почти не набирает счёт). Подмена (вместо слова отдаётся другое слово: код 200, `noindex`, `no-store`, `plugins/scrape-decoy.ts`) на 30 минут: User-Agent программы (curl, python-requests, пустой и т. п.), больше 45 страниц в минуту, 12 страниц за 10 минут без cookie `kv` (её ставит `plugins/human-mark.client.ts`, у сборщиков без JavaScript её нет). Больше 120 в минуту: отказ 429 с текстом без подробностей. Скрытая ссылка-ловушка `/dict/full-list` (в `DictShell.vue`, запрещена в `robots.txt`): заход = подмена на сутки.
- **Не ограничиваются:** владелец (cookie `own`: после входа сайт спрашивает метку у сервера, `GET /api/session/own-mark`; при заданном в `.env` секрете `OWN_MARK_SECRET` (создать: `openssl rand -hex 24`, потом `docker compose up -d`) метка подписана и истекает через год, поставить её вручную нельзя, а старая `1` перестаёт приниматься, владельцу достаточно обновить страницу; без секрета работает прежняя метка `1`, которую может поставить любой; проверочные запросы `scripts/deploy.sh` несут ту же метку; тест `tests/own-mark.test.mjs`) и настоящие поисковые роботы Google, Яндекс, Bing и другие: подлинность проверяется обратным DNS (результат на сутки в памяти).
- **API** (`backend/src/security.ts`): `GET /api/dict/*` не больше `RATE_DICT_PER_MIN` (90) в минуту с адреса; запросы самого сайта изнутри не считаются.
- Адрес берётся из `X-Forwarded-For`, который Caddy ставит сам. Состояние в памяти процесса: после перезапуска сайта счётчики обнуляются. Нужно впустить адрес: перезапусти сайт (`docker compose restart frontend`).
- **Журнал и оповещения:** каждое срабатывание (подмена, отказ, ловушка, частые выгрузки `/words.json`) серверная часть сайта сообщает API (`POST /api/dict/guard`, изнутри), оно пишется в события (`scrape_decoy`, `scrape_trap`, `scrape_block`, `scrape_bulk`, не чаще раза в 10 минут на адрес и вид). О ловушке и отказе уходит оповещение в Telegram (тема `alert`, не чаще раза в час). Итоги за неделю (сколько адресов получили подмену и так далее) видны в «Кабинет → Сервисы» (`GET /api/dict/guard`, `backend/src/dict/dict.guard.service.ts`).
- **Крупные выгрузки:** `/words.json` не больше 10 раз в час с адреса (файл лежит в `frontend/src/nitro/assets/`, отдаёт маршрут `nitro/routes/words.json.get.ts`: статика из `public/` идёт мимо middleware и лимит бы не сработал); `/api/public/grammar` и `/api/public/sentences` не больше `RATE_BULK_PER_HOUR` (20) в час. Это не стена: один раз файл скачать можно, ограничены повторы.
- **Лимит самого сайта:** серверная часть Nuxt ходит в API с одного внутреннего адреса за всех посетителей, поэтому её запросы идут по лимиту в `RATE_INTERNAL_FACTOR` (10) раз выше обычного; при 80% лимита в журнал API пишется предупреждение (раз в 10 минут).
- Что не закрыто сознательно: `/api/public/rules`, `/api/public/me`, `sitemap`.

## Dependabot
Раз в неделю открывает pull request-ы (`dependabot/...`), CI показывает, ничего ли не сломалось. Крупные обновления (смена первой цифры: TypeScript 7, `@types/node` 26, `actions/checkout` 7) не сливай вслепую;
мелкие (`minor-and-patch`) обычно безопасны. Слил в `main`: выкладка пойдёт сама после зелёного CI. Сомневаешься: закрой, Dependabot предложит снова.

## Усиление защиты (делает владелец, всё ещё открыто)
1. **Контейнеры:** приложение работает не от root (пользователь `node`), порты сайта и API слушают только `127.0.0.1`, база, Redis и поиск во внутренней сети Docker без выхода наружу, Docker-сокет доступен только через read-only прокси (`docs/docker.md`). Делать здесь больше нечего.
2. **CSP сайта** (`frontend/src/nitro/plugins/csp.ts`): сайт сам ставит заголовок на каждую страницу: только свои файлы, а встроенные скрипты Nuxt разрешены по хэшу (без `'unsafe-inline'` для скриптов).
   Сейчас режим «только отчёт» (`Content-Security-Policy-Report-Only`): браузер ничего не блокирует, а нарушения шлёт на `POST /api/csp-report` (`backend/src/csp-report.controller.ts`), они попадают в журнал событий строкой `csp` (не больше 20 новых в час).
   Включить блокировку: через неделю без записей `csp` в журнале добавь в `.env` на сервере `CSP_ENFORCE=1` и выполни `docker compose up -d frontend`. Готовые заранее страницы (`/about`, `/history`, `/growth`) отдаются файлами, заголовок им ставит тот же плагин перед ответом (хук `beforeResponse`, хэши скриптов считаются по самому файлу). В Caddy отдельную CSP не добавляй: две политики складываются.
   **Яндекс.Метрика (с 2026-11-26):** счётчик `114693891` с `webvisor` и `clickmap` стоит в общем `<head>` (`nuxt.config.ts`, скрипт и `noscript`), но **только для открытых страниц** (решение владельца: закрытое Яндекс видеть не должен). Что открыто, решает `src/lib/metrika.ts` (`/`, `/about`, `/history`, `/growth`, `/me`, `/dict…`, `/ru…`; `/korean/…`, `/game`, `/upload` закрыты). Сайт открыли сразу на закрытой странице: счётчик не подключается вообще. Зашли на открытую и перешли на закрытую внутри сайта: `plugins/metrika-mask.client.ts` ставит на `body` классы `ym-hide-content` и `ym-disable-keys`, вебвизор не видит текст и нажатия клавиш. Новая открытая страница: допиши в `OPEN_SRC`, тест `frontend/test/metrika.spec.ts`. Адреса `mc.yandex.ru`, `mc.yandex.com`, `yandexmetrica.com` разрешены в `cspPolicy`: без них при `CSP_ENFORCE=1` счётчик заблокируется. CSP `frame-src` разрешает `mc.yandex.ru`, `mc.yandex.com` и `yandexmetrica.com` (2026-12-04: без `mc.yandex.com` в консоли была ошибка report-only); сторонние куки Метрики снижают best-practices в Lighthouse до 0,73, это известно и принято.
3. **Брандмауэр и SSH:** `ufw allow 22,80,443/tcp && ufw enable` (порты 3000 и 3001 наружу не открывать), SSH только по ключу (`PasswordAuthentication no`), `apt install fail2ban`.
4. **Токен:** длинный случайный, только в `.env` проекта (права 600). Подозрение на утечку: сменить `PROGRESS_TOKEN` в `.env`, `docker compose up -d`, гостевые токены отозвать в кабинете.
5. **Копии:** ночной `pg_dump` внутри `backend`, копия на хост (`scripts/backup-docker.sh`, таймер) и полный архив на Яндекс.Диск: `docs/backup.md`. Копии вне сервера не настроены (`OFFSITE_RSYNC` в `.env`, если понадобится).
6. **Обновления системы:** `apt update && apt upgrade` раз в месяц, `apt install unattended-upgrades`. Яндекс.Вебмастер и Google Search Console: добавить сайт и `https://korean.meeymirita.ru/sitemap.xml`.

## Приложение и видео
- PWA (сервис-воркер `sw.js`, `manifest.webmanifest`) убрано 2026-11-22: приложение у владельца Electron на Mac (`docs/mac-app.md`); при заходе сайт сам снимает ранее установленный воркер и чистит кэши (`plugins/app.client.ts`). Видео-обзор `public/demo.webm` открывается на главной только по ссылке (само при заходе не показывается с 2026-11-09), файл тяжёлый, поэтому в тестах размера он исключён.
- **Видеоуроки** (44 файла, уроки 1–30 курса 양쌤의 한국어 교실, AV1 + Opus, 7,8 ГБ) лежат на Яндекс.Диске в папке `korean_video`: `lesson-01.mp4` … `lesson-30.mp4`, `lesson-16-1.mp4`, `lesson-16-2.mp4`, `part2-01.mp4` … `part2-13.mp4`.
  Сайт берёт файл по подписи карточки («Урок N», `videoOf` в `src/data/korean/course.ts`); нет файла: заглушка. Новое видео: положить на Диск в `korean_video` руками или `node scripts/upload-videos.mjs [папка]` (копия видео у владельца в `~/Movies/Korean-videos/`).
  AV1 не везде играет (Safari, часть iPad); перекодировать: `ffmpeg -i in.mp4 -c:v libx264 -crf 24 -c:a aac -movflags +faststart out.mp4`.


## Яндекс.Диск, Telegram, вход на неделю
Диск, раздача видео через Caddy, сеанс входа, поломки: `docs/disk-and-telegram.md`. Уведомления в Telegram: `docs/telegram.md`.

## Проверка HTML (2026-11-29)
Страницы `/dict` и `/ru` проверены валидатором W3C (Nu Html Checker). Исправлено: подсказки `<link rel="prefetch" as=…>` на этих страницах вырезает Nitro-плагин `nitro/plugins/strip-prefetch.ts` (около 200 штук, ~25 КБ разметки; остальные страницы сайта их сохраняют); у вкладок слова есть `role="tabpanel"` (`DictWordView.vue`); блок значений и панель вкладок больше не `article` / `section` без заголовка; уведомления (`ToastHost.vue`) выводятся только в браузере (`TransitionGroup` в SSR писал недопустимый атрибут `name`); ссылка-ловушка `rel="nofollow"` без `noindex`; счётчик Метрики в `noscript` без `/>`. Проверка: `https://validator.w3.org/nu/?doc=<адрес страницы>`.

**Сообщение о сборщике в Telegram (2026-11-29).** У оповещений `scrape_trap` и `scrape_block` своя подпись «Защита словаря сработала сама, делать ничего не нужно»; общий совет «смените токен» остался только у событий про вход и токен (`securityMail(…, foot)` в `mail/templates.ts`, поле `foot` в `events.service.ts`).
