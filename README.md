# Step11kk Mood

Личный дневник настроения в стиле «светлое жидкое стекло»: **сайт (PWA)** и **Android-приложение (APK)** из одной кодовой базы. Одна оценка в день от 1 до 10, эмодзи и подписи, заметка, календарь, честная статистика, умные напоминания, домашний виджет и резервные копии.

**Опубликованный сайт:** https://stepan0115.github.io/step11kk-mood/
**APK для Android:** https://stepan0115.github.io/step11kk-mood/download/Step11kk-Mood.apk
**Автор / Telegram:** [@Step11kk](https://t.me/Step11kk)

> Всё работает **локально-first**: без регистрации, без интернета и без единого платного сервиса. Аккаунт и синхронизация между сайтом и APK уже работают через бесплатный backend Convex. Web Push при закрытой вкладке пока не подключён — на сайте работает локальный таймер, а в APK — нативные уведомления.

---

## Возможности

- **Оценка дня 1–10**: цветные эмодзи, подписи, всегда видимая подсказка «1 — худший день, 10 — лучший», необязательная заметка до 2000 символов. Одна запись на локальную дату; прошлые дни можно заполнять и редактировать, будущие — заблокированы.
- **Сегодня, История, Статистика, Настройки** — четыре раздела. В «Истории» календарь с понедельника, отметками настроения и редактором любого прошедшего дня.
- **Статистика**: среднее арифметическое за неделю (пн–вс), месяц, всё время и свой период; учитываются только заполненные дни, округление до 0,1; график по дням/неделям/месяцам, распределение оценок 1–10, сравнение с предыдущим периодом (стрелка вверх/вниз и разница).
- **Умные напоминания**:
  - **APK**: точное ежедневное напоминание через `AlarmManager`; не приходит, если день уже оценён; действия в уведомлении «Оценить» и «Через 30 минут»; автоматическое перепланирование после перезагрузки, смены времени/часового пояса/языка; тест в настройках.
  - **Сайт**: таймер при открытой вкладке. Web Push (доставка при закрытой вкладке) в текущей сборке не подключён.
  - Время по умолчанию — **23:00**, выбирается на онбординге и меняется в настройках.
- **Android-виджет**: resizable, 5 адаптивных раскладок (2×2, 3×2, 4×2, 3×3, 4×3 и больше): эмодзи и оценка за сегодня, полоса эмодзи за последние 7 дней, среднее за 7 дней. Светлая и тёмная (`values-night`) темы, тап открывает «Сегодня».
- **Экспорт**: JSON (полный бэкап, пригодный для повторного импорта), CSV для таблиц, Markdown-отчёт. **Импорт** JSON/CSV с предпросмотром, режимами «Объединить» и «Заменить», списком проблемных строк и автоматической резервной копией перед заменой.
- **Аккаунт и синхронизация**: email + пароль, сессии, last-write-wins по `updatedAt`, надгробия удалений, синхронизация записей и настроек между APK и сайтом через Convex. Работает из коробки, без `.env.local`.
- **Оформление**: токены из `design/DESIGN.md`, темы «Системная / Светлая / Тёмная», плотность «Комфортная / Компактная», языки **русский / английский**, шрифты Inter / Inter Tight (self-host), иконки Lucide, тач-цели ≥ 44 px, поддержка `prefers-reduced-motion`, пустые состояния и скелетоны.
- **PWA**: манифест, service worker (офлайн-кэш, клик по уведомлению), установка на главный экран, иконки из `design/дневник настроения.webp`.

---

## Технологии

| Слой | Стек |
|---|---|
| UI | React 19, TypeScript, Vite 8, HashRouter, lucide-react |
| Состояние и данные | Dexie (IndexedDB) + `dexie-react-hooks` (`liveQuery`) |
| Даты и графики | date-fns, CSS-график без сторонних библиотек |
| PWA | vite-plugin-pwa (`injectManifest`), собственный `src/sw.ts`, Workbox |
| Android | Capacitor 9, Kotlin: `MoodNativePlugin`, `MoodWidgetProvider` (RemoteViews), `AlarmManager` |
| Аккаунт и синхронизация | Convex (HTTP API, Node action с `scrypt` для паролей, сессии, last-write-wins) |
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

Приложение полностью работоспособно сразу после сборки: данные хранятся в IndexedDB браузера, экспорт/импорт работают локально, а аккаунт и синхронизация используют уже развёрнутый Convex backend (см. ниже).

### Переменные окружения

`.env.local` нужен только для переопределения backend или локальной разработки Convex:

```env
# Необязательно: адрес Convex HTTP API. По умолчанию указан production в src/lib/backend.ts.
VITE_BACKEND_URL=https://uncommon-fly-895.convex.site
# Для npx convex dev укажите dev deployment:
CONVEX_DEPLOYMENT=dev:aromatic-salamander-456
```

После изменения `.env.local` пересоберите проект (`pnpm build`).

---

## Публикация сайта бесплатно

Сборка полностью статическая (`dist/`), роутинг — хэш (`/#/history`), поэтому подходит любой статический хостинг.

### Cloudflare Pages (рекомендуется)

1. Запушьте репозиторий на GitHub.
2. Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
3. Build command: `pnpm build`; Build output directory: `dist`.
4. Переменные окружения (необязательно): `VITE_BACKEND_URL`, если хотите использовать свой Convex deployment.
5. Deploy. Сайт доступен по HTTPS — PWA устанавливается, аккаунт и синхронизация работают.

### GitHub Pages

Сайт уже опубликован: **https://stepan0115.github.io/step11kk-mood/** (репозиторий: https://github.com/Stepan0115/step11kk-mood).

Как обновить сайт после изменений:

```bash
pnpm build          # собрать dist/
pnpm deploy:pages   # отправить dist/ в ветку gh-pages (git push --force)
```

`scripts/deploy-pages.mjs` кладёт содержимое `dist/` (вместе с `.nojekyll`) в ветку `gh-pages` и пушит её в `origin`. В настройках репозитория **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages` / `/ (root)`**. В `vite.config.ts` стоит `base: './'`, поэтому сборка работает из подпапки `https://<user>.github.io/<repo>/`, а HashRouter не требует rewrite-правил.

> Установка PWA и обращения к backend требуют HTTPS (или `localhost`). На GitHub Pages и Cloudflare Pages HTTPS включён по умолчанию.

---

## Аккаунт и синхронизация (Convex)

Аккаунт и синхронизация уже развёрнуты в Convex и работают на сайте и в APK без дополнительных ключей. Клиент обращается к HTTP API production-deployment по адресу `https://uncommon-fly-895.convex.site` (задан по умолчанию в `src/lib/backend.ts`, можно переопределить через `VITE_BACKEND_URL`).

Что лежит в `convex/`:

- `schema.ts` — таблицы `users`, `sessions`, `entries`, `profiles`;
- `moodAuth.ts` — регистрация и вход по email + паролю: пароль хешируется `scrypt` со случайной солью, сессия — случайный токен на 365 дней;
- `http.ts` — HTTP endpoints `/mood/signup`, `/mood/signin`, `/mood/signout`, `/mood/session`, `/mood/sync` с CORS и проверкой токена;
- `mood.ts` — серверное слияние записей и настроек по правилу last-write-wins (`updatedAt`), с учётом надгробий удалений.

Как пользоваться:

1. Откройте «Настройки → Аккаунт и синхронизация» на сайте или в APK.
2. Создайте аккаунт (email и пароль от 6 символов) или войдите в существующий.
3. Локальные записи автоматически объединятся с облачными; дальше синхронизация запускается после каждого изменения (с задержкой ~1,5 с), при возврате онлайна и раз в минуту.
4. На другом устройстве войдите в тот же аккаунт — записи и настройки подтянутся.

Записи сливаются по `updatedAt`, удалённые дни передаются надгробиями (`deleted: true`) и не «воскресают». Профиль настроек (время/включение напоминания, часовой пояс, язык, тема) синхронизируется так же. Ошибки и офлайн не блокируют интерфейс: статус виден в «Настройках», данные остаются локально до следующей успешной синхронизации.

Обновление backend (нужен вход в Convex CLI):

```bash
pnpm backend:dev --once   # проверить и задеплоить в dev deployment
pnpm backend:deploy       # задеплоить в production
```

При первом запуске `npx convex dev` создаёт/выбирает dev deployment и записывает его в `.env.local`. Для публикации в production можно использовать `CONVEX_DEPLOY_KEY` production-деплоймента. Секретов в клиентской сборке нет.

## Напоминания на сайте

Пока вкладка открыта, напоминание показывает локальный таймер. Web Push (доставка при закрытой вкладке) в текущей сборке не подключён: старые материалы `supabase/` оставлены в репозитории для справки. В APK работают нативные уведомления через `AlarmManager`.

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
pnpm android:sync       # собрать сайт, исключить dist/download из APK и выполнить cap sync
cd android
./gradlew assembleDebug # Windows: gradlew.bat assembleDebug
```

Готовый APK: **`android/app/build/outputs/apk/debug/app-debug.apk`**. Для публикации на сайте скопируйте его в `public/download/Step11kk-Mood.apk` и пересоберите `pnpm build` (файл исключён из `.gitignore`).

Установка на подключённый телефон (включите «Отладка по USB»):

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Для release-сборки создайте keystore и настройте `signingConfigs` в `android/app/build.gradle` (файлы `*.keystore` и `*.jks` уже в `.gitignore`), затем `gradlew assembleRelease`.

### Разрешения и особенности Android

- `POST_NOTIFICATIONS` — запрашивается на онбординге и в настройках (Android 13+).
- `RECEIVE_BOOT_COMPLETED` — перепланирование напоминаний после перезагрузки.
- `SCHEDULE_EXACT_ALARM` — точный будильник, если система разрешает; иначе используется `setAndAllowWhileIdle` (может прийти с небольшой задержкой).
- `INTERNET` — аккаунт и синхронизация с Convex backend.
- Deep link `step11kk-mood://rate` — открытие «Сегодня» из уведомления и виджета.
- Если система ограничивает фоновую работу (агрессивная экономия батареи на некоторых прошивках), разрешите приложению автозапуск/работу в фоне — напоминания станут стабильнее.
- Виджет: длинное нажатие на свободном месте рабочего стола → «Виджеты» → **Step11kk Mood** → перетащите и меняйте размер. Раскладка переключается автоматически: 2×2, 3×2, 4×2, 3×3, 4×3 и больше.

> **Важно:** адрес Convex backend уже задан в `src/lib/backend.ts` и попадает в сборку автоматически — `.env.local` для синхронизации не обязателен. Если переопределяете `VITE_BACKEND_URL`, сделайте это до `pnpm build` / `cap sync android`. Команда `pnpm android:sync` удаляет `dist/download` перед копированием в Android, чтобы APK не вложился сам в себя. Секретов в APK нет: токен сессии выдаётся после входа и хранится локально.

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
                            backend, native, notify, push, files, runtime, supabase, sync
  pages/                    Onboarding, Today, History, Stats, Settings, NotFound
  styles/                   tokens.css (дизайн-токены), app.css (компоненты)
  sw.ts                     service worker: precache, push, notificationclick
  App.tsx, main.tsx         маршрутизация, провайдеры, мост runtime
convex/                     backend аккаунта и синхронизации (схема, auth, HTTP API)
public/download/            Step11kk-Mood.apk для скачивания с сайта
supabase/                   старые материалы для Web Push (в текущей сборке не подключены)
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

**Нужно ли что-то настраивать, чтобы просто пользоваться?**
Нет. Сайт открывается по адресу из шапки, APK скачивается кнопкой на сайте или из `public/download/Step11kk-Mood.apk`. Аккаунт и синхронизация уже подключены к Convex.

**Почему напоминание на сайте не приходит при закрытой вкладке?**
Браузер не даёт сайту работать в фоне без Web Push, а Web Push в текущей сборке не подключён. Пока вкладка открыта, напоминание показывает локальный таймер. В APK используются нативные будильники `AlarmManager`.

**Где хранятся данные?**
В IndexedDB браузера/WebView (Dexie, база `step11kk-mood`). При входе в аккаунт записи и настройки синхронизируются с Convex и доступны на других устройствах под тем же аккаунтом. Экспортируйте JSON-бэкап перед очисткой данных браузера.

**Что с безопасностью?**
В репозитории и клиентской сборке нет секретов. Пароли хранятся на сервере только как `scrypt`-хеш со случайной солью, сессия — случайный 256-битный токен в `localStorage`. Чужие записи недоступны без токена соответствующего аккаунта. Адрес backend и токен сессии не дают доступа к другим пользователям.

**Можно ли использовать другие языки?**
Сейчас поддерживаются русский и английский; тексты вынесены в `src/i18n/ru.ts` и `src/i18n/en.ts` (типизированный словарь — TypeScript подскажет все ключи).
