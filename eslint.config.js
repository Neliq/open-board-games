import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import { PURE_GLOBS, purityRestrictedImports } from './packages/config/purity.js';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.next/**', '**/.turbo/**', 'docs/**', '.claude/**', '.superpowers/**'] },
  ...tseslint.configs.recommended,
  {
    files: PURE_GLOBS,
    rules: {
      'no-restricted-imports': ['error', purityRestrictedImports],
    },
  },
  {
    files: ['**/*.tsx'],
    ...reactHooks.configs.flat.recommended,
  },
);
