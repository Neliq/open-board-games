import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RuleBookView } from '@obg/rules/view';
import { ClientDiagram } from '../../../../components/ClientDiagram';
import { ClientDiagramHost } from '../../../../components/ClientDiagramHost';
import { CATALOG, findManifest, findRuleBook, hasTutorial } from '../../../../lib/games';
import { strings } from '../../../../lib/strings.en';

export const dynamicParams = false;

export function generateStaticParams() {
  return CATALOG.map((g) => ({ gameId: g.id }));
}

export async function generateMetadata(props: PageProps<'/games/[gameId]/rules'>): Promise<Metadata> {
  const { gameId } = await props.params;
  const manifest = findManifest(gameId);
  return manifest ? { title: strings.rules.pageTitle(manifest.name) } : {};
}

export default async function RulesPage(props: PageProps<'/games/[gameId]/rules'>) {
  const { gameId } = await props.params;
  const manifest = findManifest(gameId);
  const book = findRuleBook(gameId);
  if (!manifest || !book) notFound();
  return (
    <ClientDiagramHost>
      <main>
        <nav className="mx-auto flex max-w-3xl flex-wrap gap-4 px-4 pt-6 text-sm">
          <Link href="/" className="text-muted-foreground hover:text-foreground">
            {strings.backHome}
          </Link>
          <Link href={`/play/local/${manifest.id}`} className="underline underline-offset-4">
            {strings.play}
          </Link>
          {hasTutorial(manifest.id) && (
            <Link href={`/learn/${manifest.id}`} className="underline underline-offset-4">
              {strings.learn}
            </Link>
          )}
        </nav>
        <RuleBookView book={book} renderDiagram={(d) => <ClientDiagram gameId={manifest.id} diagram={d} />} />
      </main>
    </ClientDiagramHost>
  );
}
