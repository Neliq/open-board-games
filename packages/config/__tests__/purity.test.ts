import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

async function lint(code: string, filePath: string) {
  const eslint = new ESLint({ cwd: process.cwd() });
  const [result] = await eslint.lintText(code, { filePath });
  return result?.messages.filter((m) => m.severity === 2) ?? [];
}

describe('purity lint', () => {
  it('rejects react in the engine', async () => {
    const errors = await lint(
      "import React from 'react';\nexport default React;\n",
      'packages/engine/src/x.ts',
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]?.ruleId).toBe('no-restricted-imports');
  });

  it('allows non-UI libraries in the engine', async () => {
    const errors = await lint(
      "import { produce } from 'immer';\nexport { produce };\n",
      'packages/engine/src/x.ts',
    );
    expect(errors).toHaveLength(0);
  });

  it('allows react outside pure packages', async () => {
    const errors = await lint(
      "import React from 'react';\nexport default React;\n",
      'apps/web/x.ts',
    );
    expect(errors).toHaveLength(0);
  });
});
