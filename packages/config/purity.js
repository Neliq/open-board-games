/** Globs of packages that must stay free of UI / rendering dependencies. */
export const PURE_GLOBS = ['packages/engine/**', 'packages/components/**/*.ts', 'packages/client/**', 'games/*/src/**', 'packages/rules/src/*.ts', 'packages/tutorial/src/*.ts'];

const message = 'Pure packages (engine, components, client, game rules) must not depend on UI or rendering code.';

const FORBIDDEN = ['react', 'react-dom', 'three', 'next', '@obg/renderer', '@obg/ui'];

/** Options object for ESLint's `no-restricted-imports` rule. */
export const purityRestrictedImports = {
  // `paths` match exact specifiers only; `patterns` below cover subpaths.
  paths: FORBIDDEN.map((name) => ({ name, message })),
  patterns: [
    {
      group: ['react/*', 'react-dom/*', 'three/*', 'next/*', '@obg/renderer/*', '@obg/ui/*', '@react-three/*'],
      message,
    },
  ],
};
