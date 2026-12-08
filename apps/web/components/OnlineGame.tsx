'use client';

import { useEffect, useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { GameManifest } from '@obg/engine';
import { Button } from '@obg/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@obg/ui/components/card';
import { Input } from '@obg/ui/components/input';
import { Label } from '@obg/ui/components/label';
import { roomRequest, roomTokenKey } from '../lib/online';
import type { RoomSnapshot } from '../lib/rooms';
import { strings } from '../lib/strings.en';
import { RulesButton } from './RulesButton';

const OnlineMatch = dynamic(() => import('./OnlineMatch'), {
  ssr: false,
  loading: () => <Status text={strings.game.loading} />,
});

const SELECT_CLASS =
  'h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground';

type Conn = 'connecting' | 'open' | 'lost' | 'gone';

const noSubscribe = () => () => {};

/** One online room: pick a name (if this browser has no seat yet), the lobby, then the match. */
export function OnlineGame(p: { code: string; manifest: GameManifest }) {
  const { code, manifest } = p;
  // undefined until hydrated: the token lives in localStorage only.
  const stored = useSyncExternalStore(noSubscribe, () => localStorage.getItem(roomTokenKey(code)), () => undefined);
  const [joined, setJoined] = useState<string | null>(null);
  const token = joined ?? stored;
  const [snap, setSnap] = useState<RoomSnapshot | null>(null);
  const [conn, setConn] = useState<Conn>('connecting');

  useEffect(() => {
    if (!token) return;
    const es = new EventSource(`/api/rooms/${code}?token=${encodeURIComponent(token)}`);
    es.onopen = () => setConn('open');
    es.onmessage = (e) => setSnap(JSON.parse(e.data));
    es.onerror = () => {
      // CLOSED = the server refused the stream (room gone or token unknown); otherwise it retries.
      if (es.readyState !== EventSource.CLOSED) return setConn('lost');
      localStorage.removeItem(roomTokenKey(code));
      setConn('gone');
    };
    return () => es.close();
  }, [token, code]);

  if (stored === undefined) return <Status text={strings.online.connecting} />;
  if (conn === 'gone') {
    return (
      <Shell manifest={manifest}>
        <p role="alert">{strings.online.gone}</p>
      </Shell>
    );
  }
  if (!token) return <JoinForm code={code} manifest={manifest} onJoined={setJoined} />;
  if (!snap) return <Status text={strings.online.connecting} />;

  const banner = conn === 'lost' && (
    <p role="status" className="absolute left-1/2 top-3 z-50 -translate-x-1/2 rounded-lg border bg-card px-4 py-2 text-sm shadow">
      {strings.online.reconnecting}
    </p>
  );
  if (snap.match) {
    return (
      <>
        <OnlineMatch snap={snap} view={snap.match.view} events={snap.match.events} token={token} />
        {banner}
      </>
    );
  }
  return (
    <Shell manifest={manifest}>
      {banner}
      <Lobby snap={snap} manifest={manifest} token={token} />
    </Shell>
  );
}

function Status(p: { text: string }) {
  return (
    <p role="status" className="flex h-dvh items-center justify-center text-muted-foreground">
      {p.text}
    </p>
  );
}

function Shell(p: { manifest: GameManifest; title?: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 px-6 py-12">
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
        {strings.backHome}
      </Link>
      <Card style={{ borderTopColor: p.manifest.accent, borderTopWidth: 4 }}>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <CardTitle className="text-2xl">{p.title ?? strings.online.roomTitle(p.manifest.name)}</CardTitle>
            <CardDescription>{p.manifest.tagline}</CardDescription>
          </div>
          <RulesButton gameId={p.manifest.id} />
        </CardHeader>
        <CardContent className="flex flex-col gap-5">{p.children}</CardContent>
      </Card>
    </main>
  );
}

function JoinForm(p: { code: string; manifest: GameManifest; onJoined(token: string): void }) {
  const id = useId();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token } = await roomRequest<{ token: string }>(`/api/rooms/${p.code}`, { action: 'join', name });
      localStorage.setItem(roomTokenKey(p.code), token);
      p.onJoined(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <Shell manifest={p.manifest} title={strings.online.joinTitle(p.manifest.name)}>
      <form onSubmit={submit} className="flex items-end gap-3">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor={`${id}-name`}>{strings.online.yourName}</Label>
          <Input id={`${id}-name`} value={name} maxLength={24} autoFocus onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy || name.trim() === ''}>
          {strings.online.join}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </Shell>
  );
}

function Lobby(p: { snap: RoomSnapshot; manifest: GameManifest; token: string }) {
  const { snap, manifest } = p;
  const id = useId();
  const [map, setMap] = useState(manifest.maps?.[0]?.id);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isHost = snap.you === snap.host;
  const hostName = snap.seats.find((s) => s.id === snap.host)?.name ?? '';
  const enough = snap.seats.length >= manifest.players.min;

  const copy = () =>
    navigator.clipboard.writeText(location.href).then(
      () => setCopied(true),
      () => {},
    );
  const start = () =>
    roomRequest(`/api/rooms/${snap.code}`, { action: 'start', token: p.token, map }).catch((err: Error) =>
      setError(err.message),
    );

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{strings.online.share}</p>
        <div className="flex items-center gap-3">
          <output aria-label={strings.online.code} className="font-mono text-3xl font-bold tracking-[0.3em]">
            {snap.code}
          </output>
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            {copied ? strings.online.copied : strings.online.copyLink}
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">{strings.online.players(snap.seats.length, manifest.players.max)}</h2>
        <ol className="flex flex-col gap-1">
          {snap.seats.map((s) => (
            <li key={s.id} className="text-sm">
              {s.name}
              {s.id === snap.host && <span className="text-muted-foreground"> ({strings.online.host})</span>}
              {s.id === snap.you && <span className="text-muted-foreground"> ({strings.online.you})</span>}
            </li>
          ))}
        </ol>
      </div>
      {isHost && manifest.maps && manifest.maps.length > 1 && (
        <div className="flex items-center gap-3">
          <Label htmlFor={`${id}-map`}>{strings.setup.map}</Label>
          <select id={`${id}-map`} className={SELECT_CLASS} value={map} onChange={(e) => setMap(e.target.value)}>
            {manifest.maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {isHost ? (
        <>
          {!enough && <p className="text-sm text-muted-foreground">{strings.online.needPlayers(manifest.players.min)}</p>}
          <Button type="button" size="lg" disabled={!enough} onClick={start}>
            {strings.online.start}
          </Button>
        </>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          {strings.online.waitingForHost(hostName)}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
