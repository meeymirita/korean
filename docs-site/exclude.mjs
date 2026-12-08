// Что НЕ попадает на сайт документации: рабочие файлы для Claude (правила работы, навык десктопного приложения, заметки с идеями).
// Они остаются в репозитории, но человеку-читателю документации не нужны. Список читают prepare.mjs и tests/docs-vitepress.test.mjs.
export const EXCLUDE = ['CLAUDE.md', 'docs/desktop-skill.md', 'docs/ideas.md']
