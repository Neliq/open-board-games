// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMatch, createScenarioMatch, runScript } from '@obg/engine';
import { tessera, tesseraScenarios } from '../../src';
import { TesseraOverlay } from '../TesseraOverlay';
import { Tray } from '../Tray';
import { IDLE, hover, pickPiece } from '../selection';
import { strings } from '../strings.en';

afterEach(cleanup);

const seats = [
  { id: 'p0', name: 'Ana', kind: 'human' as const },
  { id: 'p1', name: 'Robo', kind: 'bot' as const },
];

describe('Tray', () => {
  const s = createMatch(tessera, { players: ['p0', 'p1'], seed: 1 });

  it('offers every tile, the cross faded since it cannot cover a corner', () => {
    render(<Tray view={s} sel={IDLE} onSelect={() => {}} onLay={() => {}} />);
    const tray = screen.getByRole('group', { name: strings.trayLabel });
    expect(within(tray).getAllByRole('button')).toHaveLength(21);
    expect((screen.getByRole('button', { name: strings.tile(strings.tileNames['pen-x'], false) }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe(strings.hintPickFirst);
  });

  it('picking a tile hands it up; the Lay button waits for a spot where it may go', () => {
    const onSelect = vi.fn();
    const onLay = vi.fn();
    const { rerender } = render(<Tray view={s} sel={IDLE} onSelect={onSelect} onLay={onLay} />);
    fireEvent.click(screen.getByRole('button', { name: strings.tileNames['tet-o'] }));
    expect(onSelect).toHaveBeenCalledWith(pickPiece(IDLE, 'tet-o'));

    rerender(<Tray view={s} sel={hover(pickPiece(IDLE, 'tet-o'), [5, 5])} onSelect={onSelect} onLay={onLay} />);
    expect((screen.getByRole('button', { name: strings.placeLabel }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Your first tile must cover your corner.');

    rerender(<Tray view={s} sel={hover(pickPiece(IDLE, 'tet-o'), [0, 0])} onSelect={onSelect} onLay={onLay} />);
    fireEvent.click(screen.getByRole('button', { name: strings.placeLabel }));
    expect(onLay).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: strings.rotateLabel }));
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ piece: 'tet-o', orient: 1 }));
  });
});

describe('TesseraOverlay', () => {
  it("lists each seat's points and tiles left, marking a player who is out", () => {
    const s = runScript(tessera, tesseraScenarios.blocked).at(-1)!.state;
    render(<TesseraOverlay view={s} seats={seats} />);
    const [ana, robo] = within(screen.getByRole('list', { name: strings.playersLabel })).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expect(ana.getAttribute('aria-current')).toBe('true');
    expect(ana.textContent).toContain(strings.tilesLeft(7));
    expect(robo.textContent).toContain(strings.out);
    expect(robo.textContent).toContain(strings.points(57));
  });

  it('shows the final standings when the game is over', () => {
    const s = runScript(tessera, tesseraScenarios.end).at(-1)!.state;
    render(<TesseraOverlay view={s} seats={seats} />);
    const standings = screen.getByRole('region', { name: strings.revealLabel });
    expect(standings.textContent).toContain(strings.points(67));
    expect(standings.textContent).toContain(strings.reason.points);
    expect(createScenarioMatch(tessera, tesseraScenarios.end).ctx.gameover).toBeUndefined();
  });
});
