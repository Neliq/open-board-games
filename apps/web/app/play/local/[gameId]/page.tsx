import { notFound } from 'next/navigation';
import { LocalGame } from '../../../../components/LocalGame';
import { findManifest } from '../../../../lib/games';
import { parseSeed } from '../../../../lib/seats';

export default async function LocalPlayPage(props: PageProps<'/play/local/[gameId]'>) {
  const { gameId } = await props.params;
  const manifest = findManifest(gameId);
  if (!manifest) notFound();
  const { seed } = await props.searchParams;
  return <LocalGame manifest={manifest} seed={parseSeed(typeof seed === 'string' ? seed : null)} />;
}
