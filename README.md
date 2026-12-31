# Step11kk Mood

Личный дневник настроения в стиле «светлое жидкое стекло»: **сайт (PWA)** и **Android-приложение (APK)** из одной кодовой базы. Одна оценка в день от 1 до 10, эмодзи и подписи, заметка, календарь, честная статистика, умные напоминания, домашний виджет и резервные копии.

**Опубликованный сайт:** https://stepan0115.github.io/step11kk-mood/

> Всё работает **локально-first**: без регистрации, без интернета и без единого платного сервиса. Облачная синхронизация и Web Push подключаются опционально на бесплатном тарифе Supabase.

---

## Возможности

- **Оценка дня 1–10**: цветные эмодзи, подписи, всегда видимая подсказка «1 — худший день, 10 — лучший», необязательная заметка до 2000 символов. Одна запись на локальную дату; прошлые дни можно заполнять и редактировать, будущие — заблокированы.
- **Сегодня, История, Статистика, Настройки** — четыре раздела. В «Истории» календарь с понедельника, отметками настроения и редактором любого прошедшего дня.
- **Статистика**: среднее арифметическое за неделю (пн–вс), месяц, всё время и свой период; учитываются только заполненные дни, округление до 0,1; график по дням/неделям/месяцам, распределение оценок 1–10, сравнение с предыдущим периодом (стрелка вверх/вниз и разница).
- **Умные напоминания**:
  - **APK**: точное ежедневное напоминание через `AlarmManager`; не приходит, если день уже оценён; действия в уведомлении «Оценить» и «Через 30 минут»; автоматическое перепланирование после перезагрузки, смены времени/часового пояса/языка; тест в настройках.
  - **Сайт**: таймер при открытой вкладке + **Web Push** (VAPID) через Supabase Edge Function и pg_cron, если включён push и выполнен вход.
  - Время по умолчанию — **23:00**, выбирается на онбординге и меняется в настройках.
- **Android-виджет**: resizable, 5 адаптивных раскладок (2×2, 3×2, 4×2, 3×3, 4×3 и больше): эмодзи и оценка за сегодня, полоса эмодзи за последние 7 дней, среднее за 7 дней. Светлая и тёмная (`values-night`) темы, тап открывает «Сегодня».
- **Экспорт**: JSON (полный бэкап, пригодный для повторного импорта), CSV для таблиц, Markdown-отчёт. **Импорт** JSON/CSV с предпросмотром, режимами «Объединить» и «Заменить», списком проблемных строк и автоматической резервной копией перед заменой.
- **Синхронизация (опционально)**: Supabase Auth (email + пароль), RLS, last-write-wins по `updatedAt`, надгробия удалений, синхронизация записей и настроек между APK и сайтом.
- **Оформление**: токены из `design/DESIGN.md`, темы «Системная / Светлая / Тёмная», плотность «Комфортная / Компактная», языки **русский / английский**, шрифты Inter / Inter Tight (self-host), иконки Lucide, тач-цели ≥ 44 px, поддержка `prefers-reduced-motion`, пустые состояния и скелетоны.
- **PWA**: манифест, service worker (офлайн-кэш, push, клик по уведомлению), установка на главный экран, иконки из `design/дневник настроения.webp`.

---

## Технологии

| Слой | Стек |
|---|---|
| UI | React 19, TypeScript, Vite 8, HashRouter, lucide-react |
| Состояние и данные | Dexie (IndexedDB) + `dexie-react-hooks` (`liveQuery`) |
| Даты и графики | date-fns, CSS-график без сторонних библиотек |
| PWA | vite-plugin-pwa (`injectManifest`), собственный `src/sw.ts`, Workbox |
| Android | Capacitor 9, Kotlin: `MoodNativePlugin`, `MoodWidgetProvider` (RemoteViews), `AlarmManager` |
| Облако (опция) | Supabase (Postgres, Auth, RLS, Edge Functions на Deno, pg_cron, pg_net, Vault) |
| Тесты | Vitest (чистые функции дат, статистики, импорта/экспорта, слияния) |

---

## Быстрый старт (сайт)

Нужны **Node.js 20+** (проверено на 24) и **pnpm** (можно `npm i -g pnpm`).

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # unit-тесты
pnpm build        # проверка типов + production-сборка в dist/
pnpm preview      # локальный просмотр production-сборки
```

Без `.env.local` приложение полностью работоспособно: данные хранятся в IndexedDB браузера, напоминания работают, пока открыта вкладка, доступны экспорт/импорт.

### Переменные окружения

Скопируйте `.env.example` в `.env.local` и заполните при необходимости:

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
VITE_VAPID_PUBLIC_KEY=<публичный VAPID-ключ>
```

Без этих переменных разделы «Аккаунт» и «Web Push» показывают понятные подсказки, а не ошибки. После изменения `.env.local` пересоберите проект (`pnpm build`).

---

## Публикация сайта бесплатно

Сборка полностью статическая (`dist/`), роутинг — хэш (`/#/history`), поэтому подходит любой статический хостинг.

### Cloudflare Pages (рекомендуется)

1. Запушьте репозиторий на GitHub.
2. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
3. Build command: `pnpm build`; Build output directory: `dist`.
4. Переменные окружения (если нужны): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`.
5. Deploy. Сайт доступен по HTTPS — PWA устанавливается, Web Push работает.

### GitHub Pages

Сайт уже опубликован: **https://stepan0115.github.io/step11kk-mood/** (репозиторий: https://github.com/Stepan0115/step11kk-mood).

Как обновить сайт после изменений:

```bash
pnpm build          # собрать dist/
pnpm deploy:pages   # отправить dist/ в ветку gh-pages (git push --force)
```

`scripts/deploy-pages.mjs` кладёт содержимое `dist/` (вместе с `.nojekyll`) в ветку `gh-pages` и пушит её в `origin`. В настройках репозитория **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages` / `/ (root)`**. В `vite.config.ts` стоит `base: './'`, поэтому сборка работает из подпапки `https://<user>.github.io/<repo>/`, а HashRouter не требует rewrite-правил.

> Web Push и установка PWA требуют HTTPS (или `localhost`). На GitHub Pages и Cloudflare Pages HTTPS включён по умолчанию.

---

## Supabase: синхронизация и Web Push

Всё ниже укладывается в бесплатный тариф Supabase.

### 1. Проект и ключи

1. Создайте проект на [supabase.com](https://supabase.com) (регион ближе к вам).
2. **Project Settings → API**: скопируйте `Project URL` и `anon public` в `.env.local`.
3. **Authentication → Providers → Email**: включите Email. Для простого теста можно выключить «Confirm email» — тогда после регистрации вход происходит сразу. Если подтверждение включено, письмо ведёт на `Site URL` (задайте его в **Authentication → URL Configuration** как адрес сайта).
4. **Authentication → URL Configuration → Redirect URLs**: добавьте адрес сайта (и `http://localhost:5173` для разработки).

### 2. Схема и RLS

Откройте **SQL Editor → New query**, вставьте содержимое [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) и нажмите Run. Скрипт создаёт:

- `profiles` — настройки для сервера (время/включение напоминания, часовой пояс, язык, тема);
- `entries` — оценки и заметки с надгробиями (`deleted`) и ключом `(user_id, date)`;
- `push_subscriptions` — подписки Web Push;
- `push_log` — журнал отправленных напоминаний (защита от дублей);
- триггер автосоздания профиля при регистрации, индексы, RLS-политики «только свои данные» и гранты.

Скрипт идемпотентен — его можно запускать повторно.

### 3. Web Push: VAPID-ключи

```bash
npx web-push generate-vapid-keys
```

- **Публичный ключ** → `VITE_VAPID_PUBLIC_KEY` в `.env.local` (и в переменных хостинга).
- **Приватный ключ** → только в секреты Edge Function (см. ниже), никогда не коммитьте его.

### 4. Edge Function `send-reminders`

Установите [Supabase CLI](https://supabase.com/docs/guides/cli) и выполните в корне репозитория:

```bash
supabase login
supabase link --project-ref <PROJECT_REF>
supabase functions deploy send-reminders
supabase secrets set \
  VAPID_PUBLIC_KEY="<публичный ключ>" \
  VAPID_PRIVATE_KEY="<приватный ключ>" \
  VAPID_SUBJECT="mailto:you@example.com"
```

Функция уже настроена в `supabase/config.toml` с `verify_jwt = true`: снаружи её нельзя вызвать без ключа Supabase, а планировщик использует `service_role` из Vault. `SUPABASE_URL` и `SUPABASE_SERVICE_ROLE_KEY` подставляются платформой автоматически.

Что делает функция при каждом запуске:

1. Берёт профили с `reminder_enabled = true`.
2. Для каждого вычисляет локальные дату и время в его `timezone` и проверяет попадание в окно `[reminder_time; reminder_time + 20 минут)`.
3. Пропускает, если за эту дату уже есть активная запись или отметка в `push_log`.
4. Отправляет push на все подписки пользователя (текст на его языке), удаляет протухшие подписки (404/410) и пишет `push_log`.

Ручная проверка (подставьте URL, service role key и функцию):

```bash
curl -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/send-reminders" \
  -H "Authorization: Bearer <SERVICE_ROLE_KEY>" \
  -H "Content-Type: application/json" -d '{}'
```

### 5. Расписание pg_cron

1. Dashboard → **Database → Extensions**: включите `pg_cron` и `pg_net` (или раскомментируйте `create extension` в скрипте).
2. Откройте [`supabase/push_cron.sql`](supabase/push_cron.sql), замените `<PROJECT_REF>` и `<SERVICE_ROLE_KEY>` и выполните в SQL Editor.
3. Скрипт кладёт URL и ключ в Supabase Vault и создаёт задание `step11kk-send-reminders` с расписанием `*/5 * * * *`.

Проверка:

```sql
select * from cron.job_run_details order by start_time desc limit 10;
select * from net._http_response order by created desc limit 10;
```

> Напоминание через Web Push приходит, только если пользователь вошёл в аккаунт и включил push в «Настройках». Иначе на сайте работает локальный таймер при открытой вкладке, а в APK — нативные уведомления.

### Как устроена синхронизация

- Вход по email + пароль. После входа и при каждом изменении данных (с задержкой ~1,5 с), при возврате онлайна и раз в минуту выполняется слияние.
- Записи сливаются по правилу **last-write-wins** по `updatedAt`; удаления передаются надгробиями (`deleted = true`), поэтому удалённый на одном устройстве день не «воскресает» на другом.
- Профиль настроек тоже сливается по `updatedAt`; часовой пояс и язык уходят на сервер для push.
- Ошибки и офлайн не блокируют интерфейс: статус виден в «Настройках», данные остаются локально.

---

## Android APK

### Что уже готово в репозитории

- `capacitor.config.ts` (`appId: com.step11kk.mood`, `appName: Step11kk Mood`).
- `android/` — Capacitor-проект с нативным Kotlin-кодом:
  - `MoodNativePlugin.kt` — мост `setSnapshot`, `requestNotificationPermission`, `getNotificationPermission`, `showTestNotification`;
  - `MoodData.kt` — разбор снимка данных, уровни шкалы, форматирование;
  - `ReminderScheduler.kt`, `ReminderReceiver.kt` — умные напоминания, «+30 минут», перепланирование после перезагрузки/смены времени/пояса, обновление виджета в полночь;
  - `NotificationHelper.kt` — канал уведомлений, напоминание с действиями «Оценить» / «Через 30 минут», тест;
  - `MoodWidgetProvider.kt`, `MoodWidgetRenderer.kt`, `res/layout/widget_*.xml` — виджет с пятью адаптивными раскладками;
  - `res/values-night/colors.xml` — тёмная тема виджета;
  - иконки лаунчера и экраны запуска сгенерированы из `design/дневник настроения.webp`.
- `scripts/generate-android-assets.mjs` — перегенерация иконок и splash-экранов (`pnpm android:assets`).
- `scripts/generate-widget-layouts.mjs` — генерация XML-раскладок виджета.

### Требования для сборки

- **JDK 21** (Temurin 21 подходит; Capacitor 9 / AGP 9.4 собираются на Java 21).
- **Android SDK** с `platforms;android-37.0` и `build-tools;37.0.0` (Capacitor 9: `compileSdk = 37`). Удобно поставить через Android Studio или `sdkmanager`.
- Переменная окружения `ANDROID_HOME` (или файл `android/local.properties` со строкой `sdk.dir=...`).
- `JAVA_HOME` указывает на JDK 21, `JAVA_HOME\bin` — в `PATH`.
- Путь к проекту может содержать кириллицу: в `android/gradle.properties` уже включён `android.overridePathCheck=true`, поэтому сборка из папок вроде «проекты OPENCODE/дневник настроения» работает. При первом запуске Gradle сам скачает Build-Tools 36 (нужен плагину Capacitor) и зависимости — требуется интернет.

Быстрый способ получить JDK и пакеты SDK без Android Studio (Windows, PowerShell):

```powershell
# JDK 21 (Temurin) во временную папку .tools (в .gitignore)
New-Item -ItemType Directory -Force .tools | Out-Null
curl.exe -L -o .tools\jdk21.zip "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jdk_x64_windows_hotspot_21.0.13.1_2.zip"
Expand-Archive .tools\jdk21.zip .tools\jdk21
$env:JAVA_HOME = (Resolve-Path .tools\jdk21\jdk-21.0.13.1+2).Path
$env:Path = "$env:JAVA_HOME\bin;$env:Path"

# Пакеты Android SDK (если SDK уже установлен)
& "$env:LOCALAPPDATA\Android\Sdk\cmdline-tools\latest\bin\sdkmanager.bat" "platforms;android-37.0" "build-tools;37.0.0"
```

### Сборка

```bash
pnpm install
pnpm build              # обновить dist/ (туда же попадут .env.local при наличии)
npx cap sync android    # скопировать веб-сборку и плагины в android/
cd android
./gradlew assembleDebug # Windows: gradlew.bat assembleDebug
```

Готовый APK: **`android/app/build/outputs/apk/debug/app-debug.apk`**.

Установка на подключённый телефон (включите «Отладка по USB»):

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Для release-сборки создайте keystore и настройте `signingConfigs` в `android/app/build.gradle` (файлы `*.keystore` и `*.jks` уже в `.gitignore`), затем `gradlew assembleRelease`.

### Разрешения и особенности Android

- `POST_NOTIFICATIONS` — запрашивается на онбординге и в настройках (Android 13+).
- `RECEIVE_BOOT_COMPLETED` — перепланирование напоминаний после перезагрузки.
- `SCHEDULE_EXACT_ALARM` — точный будильник, если система разрешает; иначе используется `setAndAllowWhileIdle` (может прийти с небольшой задержкой).
- `INTERNET` — синхронизация и Web Push (при наличии `.env.local` на момент сборки).
- Deep link `step11kk-mood://rate` — открытие «Сегодня» из уведомления и виджета.
- Если система ограничивает фоновую работу (агрессивная экономия батареи на некоторых прошивках), разрешите приложению автозапуск/работу в фоне — напоминания станут стабильнее.
- Виджет: длинное нажатие на свободном месте рабочего стола → «Виджеты» → **Step11kk Mood** → перетащите и меняйте размер. Раскладка переключается автоматически: 2×2, 3×2, 4×2, 3×3, 4×3 и больше.

> **Важно:** `.env.local` вшивается в веб-сборку на этапе `pnpm build`. Если хотите синхронизацию и push в APK, создайте `.env.local` до `pnpm build` / `npx cap sync android`. Anon key и VAPID public key публичны по своей природе — приватный VAPID-ключ и service role key в приложение не попадают.

### Иконка приложения

Исходник — `design/дневник настроения.webp` (стеклянное сердце). Команды:

```bash
pnpm icons          # public/: favicon.ico, favicon-32.png, apple-touch-icon.png, icons/icon-192.png, icon-512.png, maskable-512.png, icon-48.png
pnpm android:assets # android/: mipmap-*/ic_launcher*.png, splash.png во всех плотностях
```

---

## Структура проекта

```text
design/                     DESIGN.md, demo-токены, исходная иконка, референсы
docs/PLAN.md                зафиксированный план и архитектура
public/                     иконки PWA/favicon (генерируются)
scripts/                    генераторы иконок, splash и раскладок виджета
src/
  app/                      SettingsContext, ToastContext, Layout, useToday
  components/               Modal, Brand, ScorePicker, EntryEditor, Segmented, Switch
  i18n/                     ru.ts (эталон), en.ts, index.ts, useI18n
  lib/                      types, dates, score, settings, stats, backup, db, merge,
                            native, notify, push, files, runtime, supabase, sync
  pages/                    Onboarding, Today, History, Stats, Settings, NotFound
  styles/                   tokens.css (дизайн-токены), app.css (компоненты)
  sw.ts                     service worker: precache, push, notificationclick
  App.tsx, main.tsx         маршрутизация, провайдеры, мост runtime
supabase/
  migrations/0001_init.sql  таблицы, RLS, триггеры, гранты
  functions/send-reminders/ Edge Function рассылки Web Push
  push_cron.sql             расписание pg_cron + pg_net + Vault
  config.toml               конфигурация функций
android/                    Capacitor-проект + Kotlin (плагин, напоминания, виджет)
```

### Форматы экспорта/импорта

- **JSON** (`step11kk-mood-backup-YYYY-MM-DD.json`): `{ app: "Step11kk Mood", version, exportedAt, settings, entries: [{ date, score, note, createdAt, updatedAt, deleted }] }`. Полный бэкап; импортируется обратно без потерь (включая настройки и надгробия).
- **CSV** (`step11kk-mood-YYYY-MM-DD.csv`): `date,score,note` — открывается в Excel/Google Таблицах; импортируется обратно (колонки `date`, `score`, `note`).
- **Markdown** (`step11kk-mood-report-YYYY-MM-DD.md`): сводка за всё время — средние, распределение, таблица по дням; только экспорт.
- Импорт: файл читается локально, показывается предпросмотр (добавлено / обновлено / без изменений / удалено при замене), проблемные строки перечисляются. При режиме «Заменить» сначала автоматически выгружается `step11kk-mood-before-import-YYYY-MM-DD.json`.

---

## Проверки

```bash
pnpm typecheck   # tsc --noEmit
pnpm test        # Vitest: даты, статистика, импорт/экспорт, слияние
pnpm build       # typecheck + production-сборка PWA
```

---

## Частые вопросы

**Нужны ли Supabase и хостинг, чтобы просто пользоваться?**
Нет. Сайт можно открыть локально (`pnpm preview`), а APK — установить из `app-debug.apk`. Синхронизация и Web Push — необязательные бонусы.

**Почему напоминание на сайте не приходит при закрытой вкладке?**
Браузер не даёт сайту работать в фоне без Web Push. Включите push в настройках (нужны Supabase и VAPID), и напоминания будет отправлять сервер. В APK используются нативные будильники.

**Где хранятся данные?**
В IndexedDB браузера/WebView (Dexie, база `step11kk-mood`). При включённой синхронизации данные также лежат в вашем проекте Supabase под защитой RLS. Экспортируйте JSON-бэкап перед очисткой данных браузера.

**Что с безопасностью?**
В репозитории нет секретов: `anon key` и VAPID public key публичны, приватный VAPID-ключ и `service_role` хранятся только в секретах Supabase/Vault. RLS не позволяет пользователям читать или менять чужие записи. Функция `send-reminders` требует JWT.

**Можно ли использовать другие языки?**
Сейчас поддерживаются русский и английский; тексты вынесены в `src/i18n/ru.ts` и `src/i18n/en.ts` (типизированный словарь — TypeScript подскажет все ключи).
