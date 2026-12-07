# Unik Chat

Многоплатформенный учебный мессенджер: каналы и сообщения в стиле Telegram. Один сервер для браузера, Android/iOS и компьютера.

## Функциональность

- Регистрация, вход, выход, сохранение сессии.
- Список каналов, создание новых каналов, последнее сообщение, история с пагинацией.
- Доставка через WebSocket в реальном времени и переподключение.
- Поиск через Elasticsearch с резервным поиском PostgreSQL.
- Русскоязычный адаптивный интерфейс; Docker Compose, CI и нагрузочный тест.

| Компонент | Технология |
|---|---|
| API | Node.js 22 / Express / JWT / bcrypt |
| Реальное время | WebSocket (ws) |
| Web | React / Vite |
| Desktop | Electron |
| Mobile | Capacitor (Android/iOS) |
| База данных | PostgreSQL 16 |
| Поиск | Elasticsearch 8 |

```mermaid
flowchart TD
    W[Браузер] --> A[Express API + WebSocket]
    D[Electron] --> A
    M[Capacitor] --> A
    A --> P[(PostgreSQL)]
    A --> E[(Elasticsearch)]
```

## Быстрый запуск

Установите Git, Node.js 22+ и Docker с Compose v2 (Windows — Docker Desktop).

```bash
git clone https://github.com/ladwyn72/unik.git
cd unik
node scripts/setup-env.mjs
docker compose up -d --build
docker compose ps
```

Откройте http://localhost:3000. Зарегистрируйте два аккаунта в разных браузерах и отправьте сообщение в общий канал.

```bash
docker compose logs -f app
docker compose down
```

Остановка сохраняет данные в Docker volumes. Не используйте `down -v`, если хотите сохранить историю.

## Виртуальная машина

Рекомендуется Linux VM: 2–4 vCPU, 4 ГБ RAM, 20 ГБ диска. Установите Docker Engine, Compose, Git и Node.js. Выполните команды быстрого запуска на VM. Для Elasticsearch при необходимости настройте Linux `vm.max_map_count` согласно документации выбранного образа.

Откройте TCP 3000 только для сети демонстрации; PostgreSQL и Elasticsearch не публикуются наружу. Узнать IP: `hostname -I`. URL всех клиентов: `http://IP_МАШИНЫ:3000`. Для публичного использования настройте HTTPS через reverse proxy с поддержкой WebSocket. HTTP предназначен только для локальной учебной сети.

## Разработка без Docker

Нужен работающий PostgreSQL. Откройте корень проекта в VS Code.

```bash
npm ci --prefix server
npm ci --prefix client
export DATABASE_URL=postgresql://unik:YOUR_PASSWORD@localhost:5432/unik
export JWT_SECRET=YOUR_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
npm run dev --prefix server
```

В другом терминале: `npm run dev --prefix client`. Откройте URL Vite (обычно http://localhost:5173). Vite проксирует API и WebSocket на порт 3000. Схема и начальные каналы создаются автоматически. Переменная `ELASTICSEARCH_URL` опциональна.

## Desktop

Запустите сервер, затем:

```bash
npm ci --prefix desktop
npm start --prefix desktop
```

Укажите URL сервера. Electron запоминает адрес; меню Unik позволяет его поменять. Упаковка: `npm run dist --prefix desktop`. Сборка установщика выполняется на целевой ОС (Windows — NSIS, Linux — AppImage, macOS — DMG); результат в `desktop/release`.

## Mobile

### PWA (iPhone, Android, ПК — без Xcode)

Сервер автоматически отдаёт manifest, иконки и service worker после сборки.
На iPhone откройте URL сервера в Safari, нажмите «Поделиться» → «На экран Домой» → «Добавить». Если доступен переключатель «Открывать как веб-приложение», включите его. Запустите Unik с главного экрана.

Для полноценного PWA (включая кэширование интерфейса) нужен доверенный HTTPS-адрес: например, домен виртуальной машины с настроенным HTTPS reverse proxy. Для локальной демонстрации по HTTP мобильный интерфейс доступен, но service worker не зарегистрируется. Исключение — localhost на самом устройстве. Не вводите пароли по HTTP в недоверенной сети.

Для обновления существующей установки выполните `docker compose up -d --build`, откройте приложение онлайн и закройте/откройте его заново. Service worker кэширует исключительно файлы интерфейса; сообщения, токены и API-ответы в его кэш не попадают. Для отправки и чтения сообщений требуется доступ к серверу.

Проверка PWA: `npm run build --prefix client && npm run test:pwa --prefix client`.

В мобильном браузере чат работает без установки. Для нативной оболочки Android установите Android Studio, SDK и JDK для Capacitor 7.

```bash
npm ci --prefix client
npm ci --prefix mobile
npm run build --prefix client
cd mobile
npm run add:android
npm run build
npm run android
```

В Android Studio нажмите Run на эмуляторе или устройстве. Для APK используйте Build → Generate App Bundles or APKs → Generate APKs. Нативный проект генерируется и не хранится в Git.

На экране входа нажмите «Адрес сервера» и введите `http://IP_МАШИНЫ:3000`. Для Android-эмулятора на машине разработки обычно используется `http://10.0.2.2:3000`.

Для iOS нужен Mac с Xcode и CocoaPods. После установки зависимостей и сборки React из папки mobile:

```bash
npm run add:ios
npm run build
npm run ios
```

Используйте HTTPS для iOS (для HTTP потребуется отдельная локальная настройка ATS). Для физического устройства настройте signing. Веб-сервер разрешает CORS для локальных origin Capacitor; при изменении origin добавьте его в `CORS_ORIGIN` в .env.

## Тесты и нагрузка

После запуска сервера из корня:

```bash
node scripts/smoke.mjs
node scripts/load.mjs 1000 10
```

Smoke проверяет авторизацию, регистрацию, вход, каналы, доставку WebSocket, историю, поиск и валидацию. Нагрузочный тест создаёт отдельный канал и отправляет сообщения только на локальный сервер. Аргументы: число запросов (1–5000) и параллелизм (1–20). Вывод: число успешных запросов, ошибок, сообщения/сек, p50/p95. Для VM запускайте сценарий внутри VM. Тестовые данные сохраняются в БД.

## REST API

Все маршруты кроме health/register/login требуют Bearer-токен.

| Метод | Маршрут | Назначение |
|---|---|---|
| GET | /api/health | Проверка |
| POST | /api/register | Регистрация |
| POST | /api/login | Вход |
| GET | /api/me | Текущий пользователь |
| GET | /api/channels | Каналы |
| POST | /api/channels | Создать канал |
| GET | /api/channels/:id/messages?before=ID | Страница истории |
| POST | /api/channels/:id/messages | Отправить сообщение (body) |
| GET | /api/search?q=текст | Поиск |
| WS | /ws | Первый JSON-пакет с token; события ready/message/channel |

## План и ветки

- feature/backend — БД, REST, JWT, WebSocket.
- feature/clients — React, Electron, Capacitor.
- feature/deployment — поиск, Docker, CI, документация, тесты.
- main — интеграционная версия.

Следующий этап: расширенный профиль (аватар, имя, статус), личные сообщения, приватные каналы и роли, pgvector для семантического поиска, Redis Pub/Sub для нескольких экземпляров API, метрики. Текущая версия рассчитана на один экземпляр API.

## Сценарий защиты

1. Запустить Compose на VM, показать docker compose ps.
2. Открыть браузер и Electron/мобильный клиент с одним адресом.
3. Зарегистрировать два аккаунта, создать канал и обменяться сообщениями.
4. Обновить страницу, показать историю и поиск.
5. Выполнить smoke-тест и локальный нагрузочный тест, показать метрики.
6. Показать ветки и историю коммитов.
