Unik Chat
Unik Chat — учебный многоплатформенный мессенджер. Веб-, desktop- и мобильный клиенты подключаются к одному серверу. Поддерживаются регистрация и вход, каналы, история сообщений, поиск и обмен сообщениями в реальном времени через WebSocket.
Структура проекта
Папка / файл	Назначение
client/	Веб-интерфейс на React и Vite, адаптивная версия и PWA
server/	API на Node.js и Express, авторизация, WebSocket и работа с данными
desktop/	Настольное приложение на Electron
mobile/	Мобильная оболочка на Capacitor для Android и iOS
compose.yaml	Запуск сервера, PostgreSQL и Elasticsearch через Docker Compose
scripts/	Создание настроек, проверка работы и нагрузочный тест


Основные технологии: React, Vite, Node.js, Express, Electron, Capacitor, PostgreSQL, Elasticsearch, WebSocket, Docker.
Запуск проекта
Требуются Git, Node.js 22+ и Docker Desktop с Docker Compose.
git clone https://github.com/ladwyn72/unik.git
cd unik
node scripts/setup-env.mjs
docker compose up -d --build
После запуска откройте в браузере: http://localhost:3000. Состояние контейнеров можно проверить командой:
docker compose ps
Запуск desktop-приложения
Сначала запустите сервер по инструкции выше, затем выполните из корня проекта:
npm ci --prefix desktop
npm start --prefix desktop
В окне Unik Chat укажите адрес сервера http://localhost:3000.

Сборка установщика:
npm run dist --prefix desktop
Готовый установщик появится в desktop/release.
Мобильная версия
Мобильный интерфейс можно открыть в браузере телефона по адресу сервера. Для установки как PWA нужен HTTPS-адрес. Нативная оболочка Android/iOS создаётся с помощью Capacitor из папки mobile/.
Проверка работы
node scripts/smoke.mjs
npm run test:pwa --prefix client
Для просмотра логов сервера и остановки проекта:
docker compose logs -f app
docker compose down
docker compose down останавливает контейнеры, но сохраняет данные базы в Docker volumes.
