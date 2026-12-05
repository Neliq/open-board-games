// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import type { GameEvent, GameState, MoveRequest, PlayerId } from '@obg/engine';
import type * as Renderer from '@obg/renderer';
import type { CloudwrightsG } from '../../src';
import { ActionPanel } from '../ActionPanel';
import { CloudwrightsOverlay } from '../CloudwrightsOverlay';
import { CloudwrightsTable } from '../CloudwrightsTable';
import { IDLE, type Selection } from '../selection';
import { strings } from '../strings.en';
import { followOffer } from '../TradePanel';
import { legal, midGame, play, table, viewOf, type S } from './fixtures';

// No WebGL here: the table's DOM side (its action panel) is tested without the canvas.
vi.mock('@obg/renderer', async (importOriginal) => ({ ...(await importOriginal<typeof Renderer>()), TableCanvas: () => null }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const seats = [
  { id: 'p0', name: 'Ana', kind: 'human' as const },
  { id: 'p1', name: 'Bo', kind: 'bot' as const },
];

describe('the outcome of an offer', () => {
  /** The statuses that report an offer's outcome, as the smoke test finds them. */
  const outcome = () => screen.queryAllByRole('status').filter((el) => /declined|Traded with/.test(el.textContent ?? ''));
  const tableOf = (view: S, pending: { events: GameEvent[]; next: S } | null, canAct: boolean, onMove: (r: MoveRequest) => void = () => {}) => (
    <CloudwrightsTable view={view} pending={pending} canAct={canAct} onMove={onMove} onAnimationsDone={() => {}} />
  );

  it('tells the offering player how it ended, until their next move or for a few seconds', () => {
    vi.useFakeTimers();
    // Ana (Red) offers Blue, a bot, 1 stone for 1 timber; Blue declines.
    const s0 = midGame({ hands: { p0: { stone: 1 }, p1: { timber: 1 } } });
    const offer = play(s0, 'p0', { move: 'offer', payload: { give: { stone: 1 }, want: { timber: 1 }, to: 'p1' } });
    const no = play(offer.state, 'p1', { move: 'answer', payload: { accept: false } }, 'spectator');
    const onMove = vi.fn();
    const { rerender } = render(tableOf(viewOf(s0, 'p0'), offer.pending, true, onMove));
    rerender(tableOf(viewOf(offer.state, 'spectator'), null, false, onMove));
    rerender(tableOf(viewOf(offer.state, 'spectator'), no.pending, false, onMove));
    rerender(tableOf(viewOf(no.state, 'p0'), null, true, onMove));
    expect(outcome().map((el) => el.textContent)).toEqual([strings.declined('Blue')]);
    fireEvent.click(screen.getByRole('button', { name: strings.endTurn }));
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(outcome()).toEqual([]);
    cleanup();

    // Blue accepts and Ana trades with them: the notice fades on its own.
    const yes = play(offer.state, 'p1', { move: 'answer', payload: { accept: true } }, 'spectator');
    const traded = play(yes.state, 'p0', { move: 'pickPartner', payload: { partner: 'p1' } });
    const second = render(tableOf(viewOf(s0, 'p0'), offer.pending, true));
    second.rerender(tableOf(viewOf(offer.state, 'spectator'), yes.pending, false));
    second.rerender(tableOf(viewOf(yes.state, 'p0'), traded.pending, true));
    second.rerender(tableOf(viewOf(traded.state, 'p0'), null, true));
    expect(outcome().map((el) => el.textContent)).toEqual([strings.tradedWith('Blue')]);
    act(() => vi.advanceTimersByTime(5000));
    expect(outcome()).toEqual([]);
  });

  it('says everyone declined when an offer to all finds no taker, and nothing when the maker calls it off', () => {
    const s = midGame({ hands: { p0: { stone: 1 }, p1: { timber: 1 }, p2: { timber: 1 } } }, ['p0', 'p1', 'p2']);
    const offer = play(s, 'p0', { move: 'offer', payload: { give: { stone: 1 }, want: { timber: 1 }, to: 'all' } });
    const one = play(offer.state, 'p1', { move: 'answer', payload: { accept: false } });
    const two = play(one.state, 'p2', { move: 'answer', payload: { accept: false } });
    const players = s.ctx.players;
    const afterOffer = followOffer(null, offer.events, players);
    const afterOne = followOffer(afterOffer.log, one.events, players);
    expect(afterOne.notice).toBeNull();
    expect(followOffer(afterOne.log, two.events, players).notice).toEqual({ from: 'p0', text: strings.allDeclined });
    // Orange accepts, then Red calls the offer off: they know, so nothing is said.
    const yes = play(one.state, 'p2', { move: 'answer', payload: { accept: true } });
    const off = play(yes.state, 'p0', { move: 'pickPartner', payload: { partner: null } });
    const afterYes = followOffer(afterOne.log, yes.events, players);
    expect(followOffer(afterYes.log, off.events, players)).toEqual({ log: null, notice: null });
  });
});

/** The panel with its own selection, as the table holds it. */
function Panel(p: { state: S; actor: PlayerId; onMove(r: MoveRequest): void; onSelect?(s: Selection): void }) {
  const [sel, setSel] = useState<Selection>(IDLE);
  return (
    <ActionPanel
      view={viewOf(p.state, p.actor)}
      actor={p.actor}
      sel={sel}
      onSelect={(s) => {
        setSel(s);
        p.onSelect?.(s);
      }}
      onMove={p.onMove}
    />
  );
}
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
/** p0 has offered p1 one timber for one grain; p1 holds `hand`. */
const offered = (hand: Record<string, number>) =>
  play(midGame({ hands: { p0: { timber: 1 }, p1: hand } }), 'p0', { move: 'offer', payload: { give: { timber: 1 }, want: { grain: 1 }, to: 'p1' } }).state;

describe('CloudwrightsOverlay', () => {
  it('names whose turn it is and who is being waited on', () => {
    const s = offered({ grain: 1 });
    expect(s.ctx.awaiting?.players[0]).toBe('p1');
    render(<CloudwrightsOverlay view={viewOf(s, 'p1')} seats={seats} />);
    expect(screen.getByText(strings.waitingFor('Bo'))).toBeTruthy();
    expect(screen.getAllByRole('status')[0]!.textContent).toContain('Ana');
  });

  it("lists every seat's points, hand by resource, pieces left and cards, ringing the player whose turn it is", () => {
    const s = midGame({ hands: { p0: { timber: 2, gold: 1 }, p1: { crystal: 3 } }, cards: { p1: ['card:skyShrine:0'] }, banner: 'p1', flips: { p1: 3 } });
    render(<CloudwrightsOverlay view={viewOf(s, 'p0')} seats={seats} />);
    const [ana, bo] = within(screen.getByRole('list', { name: strings.playersLabel })).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expect(ana.getAttribute('aria-current')).toBe('true');
    expect(bo.getAttribute('aria-current')).toBeNull();
    expect(ana.textContent).toContain(strings.points(1));
    expect(ana.textContent).toContain(strings.held(strings.resources.timber, 2));
    expect(ana.textContent).toContain(strings.handTotal(3, 10));
    expect(ana.textContent).toContain(strings.piecesLeft(12, 4, 4));
    // A camp, a Sky Shrine and the Pathfinder banner.
    expect(bo.textContent).toContain(strings.points(4));
    expect(bo.textContent).toContain(strings.cardsHeld(1));
    expect(bo.textContent).toContain(strings.banner);
    expect(bo.textContent).toContain(strings.bot);
    expect(screen.queryByText(strings.waitingFor('Bo'))).toBeNull();
  });

  it('shows the final standings once the game is over', () => {
    const s = midGame({ cards: { p1: ['card:skyShrine:0'] } });
    const over: GameState<CloudwrightsG> = { ...s, ctx: { ...s.ctx, gameover: { winners: ['p1'], reason: 'points' } } };
    render(<CloudwrightsOverlay view={viewOf(over, 'spectator')} seats={seats} />);
    const standings = screen.getByRole('region', { name: strings.revealLabel });
    expect(standings.textContent!.indexOf('Bo')).toBeLessThan(standings.textContent!.indexOf('Ana'));
    expect(standings.textContent).toContain(strings.winner);
    expect(standings.textContent).toContain(strings.reason.points);
  });
});

describe('answering during another turn', () => {
  it('asks the awaited player to accept or decline, and Accept answers yes', () => {
    const s = offered({ grain: 1 });
    const onMove = vi.fn();
    render(<Panel state={s} actor="p1" onMove={onMove} />);
    const prompt = screen.getByRole('dialog', { name: strings.answerTitle });
    expect(prompt.textContent).toContain(strings.offerText('Red', '1 timber', '1 grain'));
    fireEvent.click(button(strings.accept));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'answer', payload: { accept: true } });
    expect(legal(s, 'p1', onMove.mock.calls[0]![0])).toBe(true);
  });

  it('keeps Accept off, saying why, for a player who cannot pay; Decline still answers', () => {
    const s = offered({ gold: 3 });
    const onMove = vi.fn();
    render(<Panel state={s} actor="p1" onMove={onMove} />);
    expect(button(strings.accept).disabled).toBe(true);
    expect(screen.getByText(strings.cantAccept('1 grain'))).toBeTruthy();
    fireEvent.click(button(strings.decline));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'answer', payload: { accept: false } });
    expect(legal(s, 'p1', onMove.mock.calls[0]![0])).toBe(true);
  });

  it('lets the offering player pick a partner among those who accepted', () => {
    const s = play(offered({ grain: 1 }), 'p1', { move: 'answer', payload: { accept: true } }).state;
    const onMove = vi.fn();
    render(<Panel state={s} actor="p0" onMove={onMove} />);
    fireEvent.click(button(strings.tradeWith('Blue')));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'pickPartner', payload: { partner: 'p1' } });
    expect(legal(s, 'p0', onMove.mock.calls[0]![0])).toBe(true);
  });

  it('asks a Levy payer which resource to give', () => {
    const s = play(midGame({ cards: { p0: ['card:levy:0'] }, hands: { p1: { crystal: 2, stone: 1 } } }), 'p0', { move: 'playEvent', payload: { card: 'card:levy:0' } }).state;
    const onMove = vi.fn();
    render(<Panel state={s} actor="p1" onMove={onMove} />);
    expect(screen.getByRole('dialog', { name: strings.levyTitle }).textContent).toContain(strings.levyHint('Red'));
    fireEvent.click(button(strings.give(strings.resources.stone)));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'levyGive', payload: { resource: 'stone' } });
    expect(legal(s, 'p1', onMove.mock.calls[0]![0])).toBe(true);
  });
});

describe('ActionPanel', () => {
  it('rolls, nudges for gold and collects', () => {
    const onMove = vi.fn();
    render(<Panel state={table({ phase: 'roll', current: 'p0' })} actor="p0" onMove={onMove} />);
    fireEvent.click(button(strings.roll));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'roll', payload: {} });
    cleanup();
    const s = midGame({ phase: 'nudge', dice: [3, 6], hands: { p0: { gold: 1 } } });
    render(<Panel state={s} actor="p0" onMove={onMove} />);
    expect(button(strings.nudge(1, true, strings.nudgeCost(false))).disabled).toBe(true);
    fireEvent.click(button(strings.nudge(0, true, strings.nudgeCost(false))));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'nudge', payload: { die: 0, delta: 1 } });
    expect(legal(s, 'p0', onMove.mock.lastCall![0])).toBe(true);
    fireEvent.click(button(strings.produce));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'produce', payload: {} });
    cleanup();
    render(<Panel state={midGame({ phase: 'nudge', dice: [3, 6] })} actor="p0" onMove={onMove} />);
    expect(button(strings.nudge(0, true, strings.nudgeCost(false))).disabled).toBe(true);
  });

  it('turns on a build mode only for pieces the player can place and pay for', () => {
    const onSelect = vi.fn();
    render(<Panel state={midGame({ hands: { p0: { timber: 1, stone: 1 } } })} actor="p0" onMove={() => {}} onSelect={onSelect} />);
    fireEvent.click(button(strings.build(strings.pieces.bridge, '1 timber and 1 stone')));
    expect(onSelect).toHaveBeenLastCalledWith({ mode: 'bridge' });
    // Now picking on the table: a hint and a way back.
    expect(screen.getByRole('status').textContent).toContain(strings.hintBuild.bridge);
    fireEvent.click(button(strings.cancel));
    expect(onSelect).toHaveBeenLastCalledWith(IDLE);
    expect(button(strings.build(strings.pieces.village, '2 grain, 2 stone and 1 crystal')).disabled).toBe(true);
  });

  it('ends the turn at once under the hold limit', () => {
    const onMove = vi.fn();
    render(<Panel state={midGame({ hands: { p0: { timber: 3 } } })} actor="p0" onMove={onMove} />);
    fireEvent.click(button(strings.endTurn));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'endTurn', payload: {} });
  });

  it('asks for exactly the excess back before ending a turn over the limit', () => {
    const s = midGame({ hands: { p0: { timber: 5, grain: 4, stone: 3 } } });
    const onMove = vi.fn();
    render(<Panel state={s} actor="p0" onMove={onMove} />);
    fireEvent.click(button(strings.endTurn));
    expect(onMove).not.toHaveBeenCalled();
    const picker = screen.getByRole('dialog', { name: strings.discardTitle });
    expect(picker.textContent).toContain(strings.discardHint(2, 10));
    expect(button(strings.confirm).disabled).toBe(true);
    fireEvent.click(button(strings.returnOne(strings.resources.timber, 5)));
    fireEvent.click(button(strings.returnOne(strings.resources.grain, 4)));
    // Two chosen: nothing more can go back.
    expect(button(strings.returnOne(strings.resources.stone, 3)).disabled).toBe(true);
    fireEvent.click(button(strings.keepOne(strings.resources.grain)));
    fireEvent.click(button(strings.returnOne(strings.resources.timber, 4)));
    fireEvent.click(button(strings.confirm));
    expect(onMove).toHaveBeenCalledWith({ move: 'endTurn', payload: { discard: { timber: 2 } } });
    expect(legal(s, 'p0', onMove.mock.calls[0]![0])).toBe(true);
  });

  it('buys a card from the market', () => {
    const s = midGame({ hands: { p0: { timber: 2, grain: 1, stone: 2, crystal: 3, gold: 1 } } });
    const onMove = vi.fn();
    render(<Panel state={s} actor="p0" onMove={onMove} />);
    fireEvent.click(button(strings.drawers.market));
    const market = screen.getByRole('list', { name: strings.marketLabel });
    expect(within(market).getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(within(market).getAllByRole('button', { name: /^Buy / })[0]!);
    expect(onMove.mock.lastCall![0]).toMatchObject({ move: 'buyCard' });
    expect(legal(s, 'p0', onMove.mock.lastCall![0])).toBe(true);
  });

  it('plays events: Windfall asks for its two resources, Gale picks a tile on the table', () => {
    const s = midGame({ cards: { p0: ['card:windfall:0', 'card:gale:0'] } });
    const onMove = vi.fn();
    const onSelect = vi.fn();
    render(<Panel state={s} actor="p0" onMove={onMove} onSelect={onSelect} />);
    fireEvent.click(button(strings.cardsCount(2)));
    fireEvent.click(button(strings.playLabel(strings.cardNames.windfall)));
    const picker = screen.getByRole('dialog', { name: strings.windfallTitle });
    fireEvent.click(within(picker).getByRole('button', { name: strings.more(strings.take, strings.resources.stone) }));
    expect((within(picker).getByRole('button', { name: strings.take }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(picker).getByRole('button', { name: strings.more(strings.take, strings.resources.crystal) }));
    fireEvent.click(within(picker).getByRole('button', { name: strings.take }));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'playEvent', payload: { card: 'card:windfall:0', take: { stone: 1, crystal: 1 } } });
    expect(legal(s, 'p0', onMove.mock.lastCall![0])).toBe(true);
    fireEvent.click(button(strings.cardsCount(2)));
    fireEvent.click(button(strings.playLabel(strings.cardNames.gale)));
    expect(onSelect).toHaveBeenLastCalledWith({ mode: 'event', extra: 'card:gale:0' });
  });

  it('posts a trade offer checked against the rules', () => {
    const s = midGame({ hands: { p0: { timber: 2 }, p1: { crystal: 1 } } });
    const onMove = vi.fn();
    render(<Panel state={s} actor="p0" onMove={onMove} />);
    fireEvent.click(button(strings.drawers.trade));
    const offer = button(strings.offer);
    expect(offer.disabled).toBe(true);
    fireEvent.click(button(strings.more(strings.youGive, strings.resources.timber)));
    fireEvent.click(button(strings.more(strings.youWant, strings.resources.crystal)));
    fireEvent.click(button(strings.offer));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'offer', payload: { give: { timber: 1 }, want: { crystal: 1 }, to: 'all' } });
    expect(legal(s, 'p0', onMove.mock.lastCall![0])).toBe(true);
  });

  it('trades 3 for 1 at the trading post', () => {
    const s = midGame({ hands: { p0: { stone: 3 } } });
    const onMove = vi.fn();
    render(<Panel state={s} actor="p0" onMove={onMove} />);
    fireEvent.click(button(strings.drawers.trade));
    fireEvent.click(button(strings.postTrade(3)));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'bankTrade', payload: { give: 'stone', get: 'gold' } });
    expect(legal(s, 'p0', onMove.mock.lastCall![0])).toBe(true);
  });
});

describe('overlay type contract', () => {
  it('is assignable to the GameClientModule overlay prop shape', () => {
    interface OverlayProps {
      view: GameState<CloudwrightsG>;
      seats: { id: PlayerId; name: string; kind: 'human' | 'bot' }[];
      peekFor?(p: PlayerId): GameState<CloudwrightsG>;
    }
    const o: (p: OverlayProps) => unknown = CloudwrightsOverlay;
    expect(o).toBe(CloudwrightsOverlay);
  });
});
