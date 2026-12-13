-- Папки для группировки файлов (один уровень); файл без папки лежит в корне
CREATE TABLE IF NOT EXISTS own_folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created BIGINT NOT NULL
);
ALTER TABLE own_files ADD COLUMN IF NOT EXISTS folder_id TEXT;
CREATE INDEX IF NOT EXISTS own_files_folder ON own_files (folder_id);
