import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QualityToggle } from '../QualityToggle';
import { strings } from '../../strings.en';

afterEach(cleanup);

describe('QualityToggle', () => {
  it('cycles auto → high → lite → auto with labels from strings', () => {
    const onChange = vi.fn();
    function Host() {
      const [c, setC] = useState<'auto' | 'high' | 'lite'>('auto');
      return (
        <QualityToggle
          choice={c}
          onChange={(n) => {
            onChange(n);
            setC(n);
          }}
        />
      );
    }
    render(<Host />);
    const seen = [screen.getByRole('button').textContent];
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole('button'));
      seen.push(screen.getByRole('button').textContent);
    }
    expect(onChange.mock.calls.map(([c]) => c)).toEqual(['high', 'lite', 'auto']);
    expect(seen).toEqual([strings.quality.auto, strings.quality.high, strings.quality.lite, strings.quality.auto]);
  });
});
