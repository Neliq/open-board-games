import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LearnGame } from '../../../components/LearnGame';
import { CATALOG, findManifest, hasTutorial } from '../../../lib/games';
import { strings } from '../../../lib/strings.en';

export const dynamicParams = false;

export function generateStaticParams() {
  return CATALOG.filter((g) => hasTutorial(g.id)).map((g) => ({ gameId: g.id }));
}

export async function generateMetadata(props: PageProps<'/learn/[gameId]'>): Promise<Metadata> {
  const { gameId } = await props.params;
  const manifest = findManifest(gameId);
  return manifest ? { title: strings.learnPage.title(manifest.name) } : {};
}

export default async function LearnPage(props: PageProps<'/learn/[gameId]'>) {
  const { gameId } = await props.params;
  const manifest = findManifest(gameId);
  if (!manifest || !hasTutorial(gameId)) notFound();
  return <LearnGame gameId={manifest.id} />;
}
