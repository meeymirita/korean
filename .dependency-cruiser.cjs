// Границы слоёв (аналог Deptrac). Запуск: npm run deps. Описание и список слоёв: docs/architecture.md.
// Нижний слой не импортирует верхний. Фронт: lib, data → game, stores → composables → components → views → pages.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', comment: 'Циклические импорты запрещены', from: {}, to: { circular: true } },
    {
      name: 'front-lib-is-bottom',
      severity: 'error',
      comment: 'lib и data не знают про экраны, компоненты и composables (stores и game им можно: data читает прогресс)',
      from: { path: '^frontend/src/(lib|data)/' },
      to: { path: '^frontend/src/(components|views|pages|composables)/' },
    },
    {
      name: 'front-game-below-ui',
      severity: 'error',
      comment: 'движок игры (game/) не импортирует экраны и компоненты',
      from: { path: '^frontend/src/game/' },
      to: { path: '^frontend/src/(components|views|pages)/' },
    },
    {
      name: 'front-stores-below-ui',
      severity: 'error',
      comment: 'stores и composables не импортируют components, views, pages',
      from: { path: '^frontend/src/(stores|composables)/' },
      to: { path: '^frontend/src/(components|views|pages)/' },
    },
    {
      name: 'front-components-below-views',
      severity: 'error',
      comment: 'components не импортируют views и pages',
      from: { path: '^frontend/src/components/' },
      to: { path: '^frontend/src/(views|pages)/' },
    },
    {
      name: 'front-views-below-pages',
      severity: 'error',
      comment: 'views не импортируют pages',
      from: { path: '^frontend/src/views/' },
      to: { path: '^frontend/src/pages/' },
    },
    {
      name: 'no-front-back-mix',
      severity: 'error',
      comment: 'сайт и сервер не импортируют друг друга',
      from: { path: '^frontend/src/' },
      to: { path: '^backend/' },
    },
    {
      name: 'no-back-front-mix',
      severity: 'error',
      from: { path: '^backend/src/' },
      to: { path: '^frontend/' },
    },
    {
      name: 'src-not-from-tests',
      severity: 'error',
      comment: 'боевой код не импортирует тесты',
      from: { path: '^(frontend|backend)/src/' },
      to: { path: '^(frontend|backend)/test/|^tests/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: ['/generated/', '/dist/', '/\\.nuxt/', '/\\.output/'] },
    tsConfig: { fileName: 'tsconfig.deps.json' },
    tsPreCompilationDeps: false,
    moduleSystems: ['es6', 'cjs'],
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.vue', '.json'],
    },
    skipAnalysisNotInRules: true,
  },
};
