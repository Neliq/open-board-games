// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { applyMove, type GameState, type MoveRequest, type PlayerId } from '@obg/engine';
import { gemGuild, type GemGuildG } from '../../src';
import { ActionStrip } from '../ActionStrip';
import { GemGuildOverlay } from '../GemGuildOverlay';
import { IDLE, type Selection } from '../selection';
import { strings } from '../strings.en';
import { own, table, viewOf, type S } from './fixtures';

afterEach(cleanup);

const seats = [
  { id: 'p0', name: 'Ana', kind: 'human' as const },
  { id: 'p1', name: 'Robo', kind: 'bot' as const },
];

describe('GemGuildOverlay', () => {
  const s = table({
    tableau: { p0: ['card:1:35', 'card:1:5'], p1: ['card:2:25'] },
    reserve: { p1: ['card:3:0', 'card:3:1'] },
    visited: { p0: ['noble:9'] },
    tokens: { p0: { red: 2, gold: 1 }, p1: { white: 3 } },
  });

  it("lists every seat's prestige, bonuses, tokens and reserved cards, ringing the player to move", () => {
    render(<GemGuildOverlay view={viewOf(s, 'p0')} seats={seats} />);
    const rows = within(screen.getByRole('list', { name: strings.playersLabel })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    const [ana, robo] = rows as [HTMLElement, HTMLElement];
    expect(ana.getAttribute('aria-current')).toBe('true');
    expect(robo.getAttribute('aria-current')).toBeNull();
    // card:1:35 is a 1-point white card, card:1:5 a white one, and a noble brings 3.
    expect(ana.textContent).toContain(strings.prestige(4));
    expect(ana.textContent).toContain(strings.bonus(strings.tokens.white, 2));
    expect(ana.textContent).toContain(strings.token(strings.tokens.red, 2));
    expect(ana.textContent).toContain(strings.tokenTotal(3, 10));
    expect(ana.textContent).toContain(strings.nobles(1));
    // card:2:25 is a 3-point white card; the reserved ones count even unseen.
    expect(robo.textContent).toContain(strings.prestige(3));
    expect(robo.textContent).toContain(strings.reserved(2));
    expect(robo.textContent).toContain(strings.bot);
    expect(screen.getByRole('status').textContent).toContain('Ana');
    expect(screen.queryByText(strings.lastRound)).toBeNull();
  });

  it('warns that the last round is on', () => {
    render(<GemGuildOverlay view={viewOf(table({ lastRound: true }), 'p0')} seats={seats} />);
    expect(screen.getByText(strings.lastRound)).toBeTruthy();
  });

  it('shows the final standings and how the win was decided once the game is over', () => {
    const over: GameState<GemGuildG> = { ...s, ctx: { ...s.ctx, gameover: { winners: ['p0'], reason: 'points' } } };
    render(<GemGuildOverlay view={viewOf(over, 'spectator')} seats={seats} />);
    const standings = screen.getByRole('region', { name: strings.revealLabel });
    expect(within(standings).getAllByRole('listitem')).toHaveLength(2);
    expect(standings.textContent?.indexOf('Ana')).toBeLessThan(standings.textContent!.indexOf('Robo'));
    expect(standings.textContent).toContain(strings.winner);
    expect(standings.textContent).toContain(strings.reason.points);
    expect(screen.queryByText(strings.lastRound)).toBeNull();
  });
});

/** The strip with its own selection state, as the table holds it; moves are checked against the rules. */
function Strip(p: { state: S; onMove(r: MoveRequest): void; start?: Selection }) {
  const [sel, setSel] = useState<Selection>(p.start ?? IDLE);
  return <ActionStrip view={own(p.state)} sel={sel} onSelect={setSel} onMove={p.onMove} />;
}
const legal = (s: S, r: MoveRequest) => applyMove(gemGuild, s, s.ctx.currentPlayer, r).ok;
const button = (name: string) => screen.getByRole('button', { name });

describe('ActionStrip', () => {
  it('takes a whole pick of gems', () => {
    const s = table();
    const onMove = vi.fn();
    render(<Strip state={s} onMove={onMove} start={{ kind: 'gems', gems: ['white', 'blue'] }} />);
    expect((button(strings.take) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    render(<Strip state={s} onMove={onMove} start={{ kind: 'gems', gems: ['white', 'blue', 'green'] }} />);
    fireEvent.click(button(strings.take));
    expect(onMove).toHaveBeenCalledWith({ move: 'takeGems', payload: { gems: ['white', 'blue', 'green'] } });
    expect(legal(s, onMove.mock.calls[0]![0])).toBe(true);
  });

  it('buys or reserves a clicked card', () => {
    const s = table({ market: { 'market:1:0': 'card:1:0' }, tokens: { p0: { blue: 1, green: 1, red: 1 } } });
    const onMove = vi.fn();
    render(<Strip state={s} onMove={onMove} start={{ kind: 'card', card: 'card:1:0' }} />);
    expect(screen.getByRole('status').textContent).toContain(strings.cardHint(strings.tokens.white, 0));
    fireEvent.click(button(strings.reserveGold));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'reserve', payload: { card: 'card:1:0' } });
    cleanup();
    render(<Strip state={s} onMove={onMove} start={{ kind: 'card', card: 'card:1:0' }} />);
    fireEvent.click(button(strings.buy));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'buy', payload: { card: 'card:1:0' } });
    for (const [r] of onMove.mock.calls) expect(legal(s, r)).toBe(true);
  });

  it('asks which tokens go back past ten before taking', () => {
    const s = table({ tokens: { p0: { white: 2, blue: 2, green: 2, red: 2, black: 1 } } });
    const onMove = vi.fn();
    render(<Strip state={s} onMove={onMove} start={{ kind: 'gems', gems: ['green', 'red', 'black'] }} />);
    fireEvent.click(button(strings.take));
    expect(onMove).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: strings.discardTitle });
    expect(dialog.textContent).toContain(strings.discardHint(2));
    const confirm = button(strings.confirm) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(button(strings.putBack(strings.tokens.white, 2)));
    fireEvent.click(button(strings.putBack(strings.tokens.blue, 2)));
    // Changed my mind about the blue.
    fireEvent.click(button(strings.keep(strings.tokens.blue)));
    fireEvent.click(button(strings.putBack(strings.tokens.white, 1)));
    fireEvent.click(button(strings.confirm));
    expect(onMove).toHaveBeenCalledWith({ move: 'takeGems', payload: { gems: ['green', 'red', 'black'], discard: ['white', 'white'] } });
    expect(legal(s, onMove.mock.calls[0]![0])).toBe(true);
  });

  it('asks which noble comes when a purchase meets two', () => {
    const s = table({
      nobles: ['noble:0', 'noble:2', 'noble:7'],
      tableau: { p0: ['card:1:0', 'card:1:5', 'card:1:10', 'card:1:15', 'card:1:2', 'card:1:7', 'card:1:12', 'card:1:4', 'card:1:9', 'card:1:14', 'card:1:19'] },
      market: { 'market:1:1': 'card:1:17' },
      tokens: { p0: { red: 1, blue: 2 } },
    });
    const onMove = vi.fn();
    render(<Strip state={s} onMove={onMove} start={{ kind: 'card', card: 'card:1:17' }} />);
    fireEvent.click(button(strings.buy));
    const dialog = screen.getByRole('dialog', { name: strings.nobleTitle });
    const options = within(dialog).getAllByRole('button').filter((b) => b.textContent !== strings.cancel);
    expect(options).toHaveLength(2);
    fireEvent.click(options[1]!);
    expect(onMove).toHaveBeenCalledWith({ move: 'buy', payload: { card: 'card:1:17', noble: 'noble:2' } });
    expect(legal(s, onMove.mock.calls[0]![0])).toBe(true);
  });

  it('offers Pass only when nothing else is possible', () => {
    const onMove = vi.fn();
    render(<Strip state={table()} onMove={onMove} />);
    expect(screen.queryByRole('button', { name: strings.pass })).toBeNull();
    cleanup();
    const stuck = table({
      supply: { white: 0, blue: 0, green: 0, red: 0, black: 0 },
      reserve: { p0: ['card:3:0', 'card:3:1', 'card:3:2'] },
    });
    render(<Strip state={stuck} onMove={onMove} />);
    fireEvent.click(button(strings.pass));
    expect(onMove).toHaveBeenCalledWith({ move: 'pass', payload: {} });
    expect(legal(stuck, onMove.mock.calls[0]![0])).toBe(true);
  });
});

describe('overlay type contract', () => {
  it('is assignable to the GameClientModule overlay prop shape', () => {
    interface OverlayProps {
      view: GameState<GemGuildG>;
      seats: { id: PlayerId; name: string; kind: 'human' | 'bot' }[];
      peekFor?(p: PlayerId): GameState<GemGuildG>;
    }
    const o: (p: OverlayProps) => unknown = GemGuildOverlay;
    expect(o).toBe(GemGuildOverlay);
  });
});
