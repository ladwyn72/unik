CREATE TABLE IF NOT EXISTS users (
 id BIGSERIAL PRIMARY KEY, username VARCHAR(32) UNIQUE NOT NULL, password_hash TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS channels (
 id BIGSERIAL PRIMARY KEY, name VARCHAR(64) UNIQUE NOT NULL, description VARCHAR(250) NOT NULL DEFAULT '', created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS messages (
 id BIGSERIAL PRIMARY KEY, channel_id BIGINT NOT NULL REFERENCES channels(id),
 user_id BIGINT NOT NULL REFERENCES users(id), body VARCHAR(4000) NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_channel_id_idx ON messages(channel_id,id DESC);
CREATE INDEX IF NOT EXISTS messages_search_idx ON messages USING GIN (to_tsvector('simple',body));
ALTER TABLE messages ADD COLUMN IF NOT EXISTS search_indexed BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS messages_pending_search_idx ON messages(id) WHERE NOT search_indexed;
INSERT INTO channels(name,description) VALUES ('Общий','Общение на любые темы'),('Учёба','Задания, проекты и вопросы'),('Разработка','Код и технические обсуждения'),('Оффтоп','Всё остальное') ON CONFLICT DO NOTHING;
