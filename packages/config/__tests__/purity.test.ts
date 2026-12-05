import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

async function lint(spec: string, filePath: string) {
  const eslint = new ESLint({ cwd: process.cwd() });
  const code = `import * as m from '${spec}';\nexport { m };\n`;
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).filter((m) => m.severity === 2);
}

const PURE_FILES = [
  'packages/engine/src/x.ts',
  'packages/components/src/x.ts',
  'games/lily-leap/src/x.ts',
  'packages/client/src/x.ts',
  'packages/rules/src/schema.ts',
  'packages/tutorial/src/runner.ts',
];

const FORBIDDEN = [
  'react',
  'react-dom',
  'three',
  'next',
  '@obg/renderer',
  '@obg/ui',
  'react/jsx-runtime',
  'react-dom/client',
  'three/addons/x',
  'three/examples/jsm/controls/OrbitControls.js',
  'next/link',
  '@obg/ui/button',
  '@obg/renderer/x',
  '@react-three/fiber',
];

describe('purity lint', () => {
  for (const file of PURE_FILES) {
    describe(file, () => {
      it.each(FORBIDDEN)('rejects %s', async (spec) => {
        const errors = await lint(spec, file);
        expect(errors).toHaveLength(1);
        expect(errors[0]?.ruleId).toBe('no-restricted-imports');
      });

      it('allows non-UI libraries', async () => {
        expect(await lint('zod', file)).toHaveLength(0);
        expect(await lint('immer', file)).toHaveLength(0);
      });
    });
  }

  it.each(FORBIDDEN)('allows %s outside pure packages', async (spec) => {
    expect(await lint(spec, 'apps/web/x.ts')).toHaveLength(0);
  });

  describe('view code', () => {
    it.each([
      'packages/components/src/dice/view.tsx',
      'games/lily-leap/view/x.tsx',
      'packages/renderer/src/x.tsx',
      'packages/rules/src/view/RuleBookView.tsx',
      'packages/rules/src/diagram/x.tsx',
      'packages/tutorial/src/view/x.tsx',
    ])('allows react and three in %s', async (file) => {
      expect(await lint('react', file)).toHaveLength(0);
      expect(await lint('three', file)).toHaveLength(0);
    });

    it('still keeps components .ts files pure', async () => {
      expect(await lint('three', 'packages/components/src/dice/faces.ts')).toHaveLength(1);
    });
  });
});
