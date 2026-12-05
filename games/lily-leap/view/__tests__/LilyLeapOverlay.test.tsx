// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { GameState, PlayerId } from '@obg/engine';
import { HandOffScreen, PeekButton } from '@obg/ui/hud';
import { FROG_COLORS, lilyLeap, rolesOf, type FrogColor, type LilyLeapG } from '../../src';
import { LilyLeapOverlay } from '../LilyLeapOverlay';
import { SecretCard } from '../SecretCard';
import { strings } from '../strings.en';
import { scenario } from './fixtures';

afterEach(cleanup);

const seats = [
  { id: 'p1', name: 'Ana', kind: 'human' as const },
  { id: 'p2', name: 'Bo', kind: 'human' as const },
  { id: 'p3', name: 'Robo', kind: 'bot' as const },
];

const state = (): GameState<LilyLeapG> => scenario();
const colorOf = (s: GameState<LilyLeapG>, p: string): FrogColor => rolesOf(s.table)[p]!;
const view = (s: GameState<LilyLeapG>, v: string) => lilyLeap.playerView!(s, v);
const otherLabels = (c: FrogColor) => FROG_COLORS.filter((x) => x !== c).map((x) => strings.colors[x]);

describe('SecretCard [RF2]', () => {
  it("shows only the viewer's own color from their view", () => {
    const s = state();
    const own = colorOf(s, 'p2');
    render(<SecretCard view={view(s, 'p2')} player="p2" />);
    expect(screen.getByText(strings.colors[own])).toBeTruthy();
    for (const label of otherLabels(own)) expect(screen.queryByText(label)).toBeNull();
  });

  it('renders a neutral hidden state from the spectator view', () => {
    const s = state();
    const { container } = render(<SecretCard view={view(s, 'spectator')} player="p2" />);
    for (const c of FROG_COLORS) expect(container.textContent).not.toContain(strings.colors[c]);
    expect(screen.getByText(strings.secretHidden)).toBeTruthy();
  });

  it("does not reveal another player's color in a player's own view", () => {
    const s = state();
    const { container } = render(<SecretCard view={view(s, 'p1')} player="p2" />);
    for (const c of FROG_COLORS) expect(container.textContent).not.toContain(strings.colors[c]);
  });
});

describe('hand-off with peek [RF2]', () => {
  it('shows the color only while Peek is held', () => {
    const s = state();
    const own = colorOf(s, 'p2');
    const label = strings.colors[own];
    const onContinue = vi.fn();
    render(
      <HandOffScreen
        name="Bo"
        onContinue={onContinue}
        peek={<PeekButton renderSecret={() => <SecretCard view={view(s, 'p2')} player="p2" />} />}
      />,
    );
    const peek = screen.getByRole('button', { name: 'Hold to peek' });
    expect(screen.queryByText(label)).toBeNull();
    fireEvent.pointerDown(peek);
    expect(screen.getByText(label)).toBeTruthy();
    fireEvent.pointerUp(peek);
    expect(screen.queryByText(label)).toBeNull();
    fireEvent.pointerDown(peek);
    expect(screen.getByText(label)).toBeTruthy();
    fireEvent.pointerLeave(peek);
    expect(screen.queryByText(label)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});

describe('LilyLeapOverlay', () => {
  it('summarises the dice pool from the view, with the back face as an arrow', () => {
    const s = scenario({ dice: { green: 3, blue: -1, red: 2 } });
    render(<LilyLeapOverlay view={view(s, 'spectator')} seats={seats} />);
    const pool = screen.getByRole('list', { name: strings.poolLabel });
    const text = (c: FrogColor) => screen.getByText(strings.colors[c], { selector: 'li *' }).closest('li')?.textContent;
    expect(pool).toBeTruthy();
    expect(text('green')).toContain('3');
    expect(text('blue')).toContain('↩');
    expect(text('red')).toContain('2');
  });

  it('omits used dice from the pool summary', () => {
    const s = scenario({ used: ['green'] });
    render(<LilyLeapOverlay view={view(s, 'spectator')} seats={seats} />);
    expect(screen.queryByText(strings.colors.green, { selector: 'li *' })).toBeNull();
  });

  it('shows no color and no peek while spectating without peekFor', () => {
    const s = state();
    const { container } = render(<LilyLeapOverlay view={view(s, 'spectator')} seats={seats} />);
    expect(screen.queryByRole('button', { name: 'Hold to peek' })).toBeNull();
    const text = container.textContent ?? '';
    // colors only appear in the dice pool summary: never as an owner reveal
    expect(screen.queryByRole('region', { name: strings.revealLabel })).toBeNull();
    expect(text).toContain(seats[0]!.name);
  });

  it('offers Peek for the current human seat through peekFor', () => {
    const s = state();
    const cur = s.ctx.currentPlayer;
    const own = strings.colors[colorOf(s, cur)];
    const peekFor = vi.fn((p: string) => view(s, p));
    render(<LilyLeapOverlay view={view(s, 'spectator')} seats={seats} peekFor={peekFor} />);
    const peek = screen.getByRole('button', { name: 'Hold to peek' });
    expect(peekFor).not.toHaveBeenCalled();
    fireEvent.pointerDown(peek);
    expect(peekFor).toHaveBeenCalledWith(cur);
    expect(screen.getByRole('status', { name: strings.secretLabel }).textContent).toContain(own);
    fireEvent.pointerUp(peek);
    expect(screen.queryByRole('status', { name: strings.secretLabel })).toBeNull();
  });

  it('offers no Peek when the current seat is a bot', () => {
    const s = state();
    const botSeats = seats.map((x) => ({ ...x, kind: 'bot' as const }));
    render(<LilyLeapOverlay view={view(s, 'spectator')} seats={botSeats} peekFor={(p) => view(s, p)} />);
    expect(screen.queryByRole('button', { name: 'Hold to peek' })).toBeNull();
  });

  it("offers the sole human Peek during a bot's turn, for the human's own seat", () => {
    const s = state();
    const cur = s.ctx.currentPlayer;
    const human = seats.find((x) => x.id !== cur)!;
    const solo = seats.map((x) => ({ ...x, kind: x.id === human.id ? ('human' as const) : ('bot' as const) }));
    const peekFor = vi.fn((p: string) => view(s, p));
    render(<LilyLeapOverlay view={view(s, 'spectator')} seats={solo} peekFor={peekFor} />);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Hold to peek' }));
    expect(peekFor).toHaveBeenCalledWith(human.id);
    expect(screen.getByRole('status', { name: strings.secretLabel }).textContent).toContain(
      strings.colors[colorOf(s, human.id)],
    );
  });

  it('reveals every seat color after game over, from the game-over view', () => {
    const s = state();
    const over: GameState<LilyLeapG> = { ...s, ctx: { ...s.ctx, gameover: { winners: ['p2'], reason: 'closest' } } };
    render(<LilyLeapOverlay view={lilyLeap.playerView!(over, 'spectator')} seats={seats} />);
    const region = screen.getByRole('region', { name: strings.revealLabel });
    const roles = rolesOf(over.table);
    for (const seat of seats) {
      const row = screen.getByText(seat.name, { selector: 'dt' }).closest('div');
      expect(row?.textContent).toContain(strings.colors[roles[seat.id]!]);
    }
    expect(region).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Hold to peek' })).toBeNull();
  });
});

describe('overlay type contract [P1]', () => {
  it('is assignable to the GameClientModule overlay prop shape', () => {
    interface OverlayProps {
      view: GameState<LilyLeapG>;
      seats: { id: PlayerId; name: string; kind: 'human' | 'bot' }[];
      peekFor?(p: PlayerId): GameState<LilyLeapG>;
    }
    const o: (p: OverlayProps) => unknown = LilyLeapOverlay;
    expect(o).toBe(LilyLeapOverlay);
  });
});
