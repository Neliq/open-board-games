/** Globs of packages that must stay free of UI / rendering dependencies. */
export const PURE_GLOBS = ['packages/engine/**', 'packages/components/**', 'games/*/src/**'];

const message = 'Pure packages (engine, components, game rules) must not depend on UI or rendering code.';

/** Options object for ESLint's `no-restricted-imports` rule. */
export const purityRestrictedImports = {
  paths: ['react', 'react-dom', 'three', 'next', '@obg/renderer', '@obg/ui'].map((name) => ({
    name,
    message,
  })),
  patterns: [
    { group: ['@react-three/*'], message },
    { group: ['next/*'], message },
  ],
};
