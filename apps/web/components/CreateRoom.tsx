'use client';

import { useId, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@obg/ui/components/button';
import { Input } from '@obg/ui/components/input';
import { Label } from '@obg/ui/components/label';
import { roomRequest, roomTokenKey } from '../lib/online';
import { strings } from '../lib/strings.en';

/** Opens an online room for `gameId` with the caller as host, then goes to it. */
export function CreateRoom(p: { gameId: string }) {
  const id = useId();
  const router = useRouter();
  const [name, setName] = useState<string>(strings.online.defaultName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { code, token } = await roomRequest<{ code: string; token: string }>('/api/rooms', { gameId: p.gameId, name });
      localStorage.setItem(roomTokenKey(code), token);
      router.push(`/play/online/${code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{strings.online.intro}</p>
      <div className="flex items-end gap-3">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor={`${id}-name`}>{strings.online.yourName}</Label>
          <Input id={`${id}-name`} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy || name.trim() === ''}>
          {strings.online.create}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
