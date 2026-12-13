-- Файлы кабинета (Word, Excel, PDF) и их версии. Только новые таблицы: прежний код после отката работает.
CREATE TABLE IF NOT EXISTS own_files (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  ext TEXT NOT NULL,
  ver INTEGER NOT NULL DEFAULT 1,
  size BIGINT NOT NULL,
  created BIGINT NOT NULL,
  updated BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS own_file_versions (
  id BIGSERIAL PRIMARY KEY,
  file_id TEXT NOT NULL,
  n INTEGER NOT NULL,
  size BIGINT NOT NULL,
  created BIGINT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS own_file_versions_file_n ON own_file_versions (file_id, n);
