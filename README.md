<!-- README for Unik Chat -->
<div align="center">
  <h1>Unik Chat</h1>
  <p><strong>Один чат. Все твои устройства.</strong></p>
  <p>Учебный многоплатформенный мессенджер с общим сервером, каналами и сообщениями в реальном времени.</p>
  <p>
    <a href="https://github.com/ladwyn72/unik/actions/workflows/ci.yml"><img src="https://github.com/ladwyn72/unik/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
    <img src="https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white" alt="Node.js 22">
    <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19">
  </p>
</div>

---

## О проекте

**Unik Chat** — учебный мессенджер, который объединяет веб-клиент, desktop-приложение и мобильную оболочку. Все клиенты работают с одним сервером: аккаунт, каналы и история сообщений остаются общими при подключении с разных устройств.

Интерфейс поддерживает регистрацию и вход, создание каналов, отправку сообщений, просмотр истории и поиск по переписке. Новые сообщения и каналы передаются подключённым клиентам через WebSocket.

## Возможности

- **Аккаунты:** регистрация и вход по имени пользователя и паролю.
- **Каналы:** просмотр существующих и создание новых каналов с описанием.
- **Общение в реальном времени:** доставка новых сообщений через WebSocket.
- **История:** загрузка последних сообщений и просмотр более ранней переписки.
- **Поиск:** Elasticsearch с резервным полнотекстовым поиском PostgreSQL.
- **Несколько клиентов:** адаптивный веб-интерфейс, установка как PWA, desktop-клиент на Electron и мобильная оболочка на Capacitor.
- **Настройка сервера:** клиент может подключаться к указанному URL сервера.
- **Автопереподключение:** веб-клиент пытается восстановить WebSocket-соединение после разрыва.

При первом запуске база данных автоматически получает стартовые каналы: «Общий», «Учёба», «Разработка» и «Оффтоп».

## Архитектура

    ┌────────────────────────────────────────────────────┐
    │                       Клиенты                       │
    │                                                    │
    │       Web / PWA       Desktop       Android / iOS   │
    │       React + Vite    Electron      Capacitor      │
    └───────────────┬──────────────┬───────────────┬──────┘
                    └──────────────┼───────────────┘
                                   │ HTTP / WebSocket
                                   ▼
                        ┌────────────────────┐
                        │   Node.js + API    │
                        │   Express + ws     │
                        └─────────┬──────────┘
                                  │
                        ┌─────────┴──────────┐
                        ▼                    ▼
                  PostgreSQL           Elasticsearch
                  данные и              полнотекстовый
                  история               поиск

Elasticsearch используется для поиска, если он доступен. При ошибке поискового сервиса сервер выполняет резервный поиск средствами PostgreSQL.

## Технологии

| Часть | Технологии |
|---|---|
| Web-клиент | React 19, Vite 6, Lucide |
| Сервер | Node.js 22, Express 5 |
| Авторизация | JSON Web Token, bcryptjs |
| Обмен сообщениями | WebSocket (ws) |
| Основная база данных | PostgreSQL 16 |
| Поиск | Elasticsearch 8.17 |
| Desktop | Electron 37, electron-builder |
| Mobile | Capacitor 7 |
| Контейнеризация | Docker, Docker Compose |
| CI | GitHub Actions |

## Структура проекта

    unik/
    ├── client/                 # React-интерфейс и PWA
    │   ├── public/             # Иконки и статические ресурсы
    │   ├── scripts/            # Сборка и тесты PWA
    │   ├── src/                # Компоненты и стили приложения
    │   └── vite.config.js
    ├── server/                 # API и WebSocket-сервер
    │   ├── index.js            # Маршруты, авторизация и WebSocket
    │   ├── schema.sql          # Схема PostgreSQL и стартовые каналы
    │   └── search.js           # Поиск и резервный режим PostgreSQL
    ├── desktop/                # Desktop-клиент на Electron
    │   ├── main.cjs
    │   └── connect.html
    ├── mobile/                 # Конфигурация Capacitor
    │   └── capacitor.config.json
    ├── scripts/
    │   ├── setup-env.mjs       # Генерация локальных секретов
    │   ├── smoke.mjs           # Интеграционная проверка
    │   └── load.mjs            # Локальный нагрузочный тест
    ├── .github/workflows/      # CI GitHub Actions
    ├── compose.yaml            # Сервисы приложения и инфраструктуры
    ├── Dockerfile
    └── README.md

## Быстрый запуск

### Требования

- Git
- Node.js 22 или новее
- Docker Desktop или Docker Engine с Docker Compose

### 1. Клонирование

    git clone https://github.com/ladwyn72/unik.git
    cd unik

### 2. Создание конфигурации

    node scripts/setup-env.mjs

Скрипт создаст локальный файл .env и сгенерирует случайные значения для пароля PostgreSQL и JWT-секрета. Если файл уже существует, скрипт не перезаписывает его. Файл .env исключён из Git.

### 3. Запуск

    docker compose up -d --build

Docker Compose поднимет приложение, PostgreSQL и Elasticsearch. После запуска открой:

**http://localhost:3000**

Проверить состояние контейнеров:

    docker compose ps

Посмотреть логи приложения:

    docker compose logs -f app

Остановить сервисы:

    docker compose down

Данные PostgreSQL и Elasticsearch хранятся в Docker volumes и сохраняются после обычной команды docker compose down.

## Клиенты

### Web и PWA

Веб-клиент запускается вместе с сервером и доступен по адресу сервера. Для установки открой приложение в браузере и воспользуйся командой установки приложения.

PWA использует service worker для кэширования статических файлов интерфейса. Для полноценной установки на обычном домене и работы service worker нужен HTTPS. На localhost браузеры обычно разрешают разработку в secure context.

**Важно:** кэш PWA не заменяет сервер. Для входа, поиска, отправки сообщений и синхронизации устройств требуется доступное соединение с API.

### Desktop (Electron)

Установить зависимости и запустить приложение:

    npm ci --prefix desktop
    npm start --prefix desktop

При первом запуске укажи URL работающего сервера. Адрес сохраняется локально для следующих запусков.

Собрать установщик:

    npm run dist --prefix desktop

Конфигурация electron-builder включает следующие форматы:

- Windows — NSIS installer
- Linux — AppImage
- macOS — DMG

Результаты сборки сохраняются в desktop/release/.

### Mobile (Capacitor)

Для подготовки Android-приложения:

    npm ci --prefix client
    npm ci --prefix mobile
    npm run add:android --prefix mobile
    npm run build --prefix mobile
    npm run android --prefix mobile

Команда add:android создаёт нативный проект Android (её нужно выполнить один раз). Команда build собирает веб-клиент и синхронизирует файлы с Capacitor.

Для iOS вместо Android-команд используй:

    npm run add:ios --prefix mobile
    npm run build --prefix mobile
    npm run ios --prefix mobile

Для сборки и запуска iOS-приложения необходимы macOS и Xcode. Для Android потребуется Android Studio и Android SDK.

Перед использованием на телефоне укажи адрес сервера, доступный из сети устройства. localhost на телефоне означает сам телефон, а не компьютер, на котором запущен сервер.

## API

Основные HTTP-маршруты:

| Метод | Endpoint | Назначение |
|---|---|---|
| GET | /api/health | Проверка доступности API и базы данных |
| POST | /api/register | Регистрация пользователя |
| POST | /api/login | Вход |
| GET | /api/me | Данные текущего пользователя |
| GET | /api/channels | Список каналов |
| POST | /api/channels | Создание канала |
| GET | /api/channels/:id/messages | История сообщений канала |
| POST | /api/channels/:id/messages | Отправка сообщения |
| GET | /api/search?q=... | Поиск сообщений |

Для защищённых HTTP-маршрутов передавай JWT в заголовке Authorization:

    Authorization: Bearer <token>

WebSocket подключается по адресу /ws. После соединения клиент должен отправить JSON с токеном:

    {"token":"<JWT>"}

## Конфигурация

Локальные параметры задаются в корневом файле .env:

| Переменная | Назначение |
|---|---|
| POSTGRES_PASSWORD | Пароль пользователя PostgreSQL |
| JWT_SECRET | Секрет подписи JWT, не менее 32 символов |
| HTTP_PORT | Порт приложения на хосте (по умолчанию 3000) |
| CORS_ORIGIN | Список разрешённых источников через запятую |

Для генерации безопасных случайных секретов используй node scripts/setup-env.mjs. Не публикуй .env и не добавляй реальные секреты в репозиторий.

## Проверки

Перед проверками запусти приложение и убедись, что API доступен.

Сборка веб-клиента:

    npm ci --prefix client
    npm run build --prefix client

Автоматические тесты PWA:

    npm run test:pwa --prefix client

Интеграционная проверка API, авторизации, каналов, сообщений, WebSocket и поиска:

    node scripts/smoke.mjs

Небольшой локальный нагрузочный тест (100 сообщений, 5 параллельных запросов):

    node scripts/load.mjs 100 5

GitHub Actions запускает CI при push и pull request: устанавливает зависимости, собирает клиент, проверяет PWA, запускает интеграционный smoke-тест и нагрузочную проверку.

Результаты последнего документированного прогона находятся в [TEST-RESULTS.md](TEST-RESULTS.md).

---

<div align="center">
  <sub>Unik Chat · учебный проект</sub>
</div>
