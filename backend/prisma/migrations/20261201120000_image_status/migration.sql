-- Статус картинки во «Входящих» → «Грамматика» (new | added). Только новый столбец со значением по умолчанию: прежний код после отката работает.
ALTER TABLE images ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT '';
