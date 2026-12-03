-- Наборы «Перевод по грамматикам». Только новая таблица: прежний код после отката работает.
CREATE TABLE IF NOT EXISTS tr_sets (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'work',
  created BIGINT NOT NULL,
  reviewed BIGINT,
  score INTEGER,
  items TEXT NOT NULL,
  mistakes TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS tr_sets_created ON tr_sets (created);
