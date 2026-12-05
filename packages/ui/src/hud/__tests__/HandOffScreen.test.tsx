import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HandOffScreen } from '../HandOffScreen';
import { PeekButton } from '../PeekButton';

afterEach(cleanup);

describe('HandOffScreen', () => {
  it('asks to pass the device and fires onContinue once', () => {
    const onContinue = vi.fn();
    render(<HandOffScreen name="Ana" onContinue={onContinue} />);
    expect(screen.getByText('Pass to Ana')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('moves focus to Continue so the keyboard lands on the cover, not behind it', () => {
    render(<HandOffScreen name="Ana" onContinue={() => {}} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Continue' }));
  });

  it('shows the peek node only when provided', () => {
    const { rerender } = render(<HandOffScreen name="Ana" onContinue={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Hold to peek' })).toBeNull();
    rerender(<HandOffScreen name="Ana" onContinue={() => {}} peek={<PeekButton renderSecret={() => 'x'} />} />);
    expect(screen.getByRole('button', { name: 'Hold to peek' })).toBeTruthy();
  });
});

describe('PeekButton', () => {
  const secret = () => <span>SECRET-VALUE</span>;
  const btn = () => screen.getByRole('button', { name: 'Hold to peek' });

  it('keeps the secret out of the DOM unless held (pointer)', () => {
    render(<PeekButton renderSecret={secret} />);
    expect(screen.queryByText('SECRET-VALUE')).toBeNull();
    fireEvent.pointerDown(btn());
    expect(screen.getByText('SECRET-VALUE')).toBeTruthy();
    fireEvent.pointerUp(btn());
    expect(screen.queryByText('SECRET-VALUE')).toBeNull();
    fireEvent.pointerDown(btn());
    fireEvent.pointerLeave(btn());
    expect(screen.queryByText('SECRET-VALUE')).toBeNull();
  });

  it('works by keyboard hold (Space/Enter) and hides on keyup and blur', () => {
    render(<PeekButton renderSecret={secret} label="Look" />);
    const b = screen.getByRole('button', { name: 'Look' });
    fireEvent.keyDown(b, { key: ' ' });
    expect(screen.getByText('SECRET-VALUE')).toBeTruthy();
    fireEvent.keyUp(b, { key: ' ' });
    expect(screen.queryByText('SECRET-VALUE')).toBeNull();
    fireEvent.keyDown(b, { key: 'Enter' });
    expect(screen.getByText('SECRET-VALUE')).toBeTruthy();
    fireEvent.blur(b);
    expect(screen.queryByText('SECRET-VALUE')).toBeNull();
  });

  it('captures the pointer while held, so the secret appearing (and shifting layout) cannot end the hold', () => {
    render(<PeekButton renderSecret={secret} />);
    const capture = vi.fn();
    btn().setPointerCapture = capture;
    fireEvent.pointerDown(btn(), { pointerId: 7 });
    expect(capture).toHaveBeenCalledWith(7);
    expect(screen.getByText('SECRET-VALUE')).toBeTruthy();
  });

  it('ignores other keys', () => {
    render(<PeekButton renderSecret={secret} />);
    fireEvent.keyDown(btn(), { key: 'a' });
    expect(screen.queryByText('SECRET-VALUE')).toBeNull();
  });
});
