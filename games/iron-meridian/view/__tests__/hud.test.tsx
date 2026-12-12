// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMatch, createScenarioMatch, runScript } from '@obg/engine';
import { ids, ironMeridian, ironMeridianScenarios, routeBetween } from '../../src';
import { ActionPanel } from '../ActionPanel';
import { IronMeridianOverlay } from '../IronMeridianOverlay';
import { IDLE } from '../selection';
import { strings } from '../strings.en';

afterEach(cleanup);

const seats = [
  { id: 'p0', name: 'Ana', kind: 'human' as const },
  { id: 'p1', name: 'Robo', kind: 'bot' as const },
];

describe('ActionPanel', () => {
  it('at the start offers the four tickets, all ticked, and keeps the ones left ticked', () => {
    const s = createMatch(ironMeridian, { players: ['p0', 'p1'], seed: 1 });
    const onMove = vi.fn();
    render(<ActionPanel view={s} sel={IDLE} onSelect={() => {}} onMove={onMove} />);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(4);
    fireEvent.click(boxes[0]!);
    fireEvent.click(boxes[1]!);
    fireEvent.click(boxes[2]!);
    expect((screen.getByRole('button', { name: strings.keep(1) }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(boxes[2]!);
    fireEvent.click(screen.getByRole('button', { name: strings.keep(2) }));
    const offer = s.table.zones[ids.offer('p0')]!.entities;
    expect(onMove).toHaveBeenCalledWith({ move: 'keepTickets', payload: { keep: [offer[2], offer[3]] } });
  });

  it('draws cards from the market and offers each way to pay for a picked route', () => {
    const s = createScenarioMatch(ironMeridian, ironMeridianScenarios.claim);
    const onMove = vi.fn();
    const route = routeBetween('ashford', 'corvel', 'green');
    render(<ActionPanel view={s} sel={{ kind: 'route', route }} onSelect={() => {}} onMove={onMove} />);
    fireEvent.click(within(screen.getByRole('group', { name: strings.marketLabel })).getAllByRole('button').at(-1)!);
    expect(onMove).toHaveBeenLastCalledWith({ move: 'drawCard', payload: { from: 'deck' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pay 2 green + 1 engine' }));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'claimRoute', payload: { route, color: 'green', wilds: 1 } });
  });

  it('asks for the tunnel’s extra cards, or lets the player give up', () => {
    const sc = ironMeridianScenarios.tunnel;
    const s = runScript(ironMeridian, { ...sc, script: sc.script!.slice(0, 1) }).at(-1)!.state;
    const onMove = vi.fn();
    render(<ActionPanel view={s} sel={IDLE} onSelect={() => {}} onMove={onMove} />);
    expect(screen.getByRole('status').textContent).toBe(strings.tunnelTitle(2, 'red'));
    fireEvent.click(screen.getByRole('button', { name: strings.giveUp }));
    expect(onMove).toHaveBeenLastCalledWith({ move: 'abandonTunnel', payload: {} });
  });
});

describe('IronMeridianOverlay', () => {
  it('lists each seat’s points and trains, then the final scores', () => {
    const steps = runScript(ironMeridian, ironMeridianScenarios['last-round']);
    render(<IronMeridianOverlay view={steps[0]!.state} seats={seats} />);
    const [ana] = within(screen.getByRole('list', { name: strings.playersLabel })).getAllByRole('listitem');
    expect(ana!.textContent).toContain(strings.trains(2));
    expect(screen.getByText(strings.lastRound)).toBeTruthy();
    cleanup();
    render(<IronMeridianOverlay view={steps.at(-1)!.state} seats={seats} />);
    expect(screen.getByRole('region', { name: strings.revealLabel }).textContent).toContain(strings.winner);
  });
});
