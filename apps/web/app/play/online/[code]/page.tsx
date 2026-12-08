import { notFound } from 'next/navigation';
import { OnlineGame } from '../../../../components/OnlineGame';
import { findManifest } from '../../../../lib/games';
import { findRoom } from '../../../../lib/rooms';

export default async function OnlinePlayPage(props: PageProps<'/play/online/[code]'>) {
  const { code } = await props.params;
  const room = findRoom(decodeURIComponent(code));
  if (!room) notFound();
  return <OnlineGame code={room.code} manifest={findManifest(room.gameId)!} />;
}
