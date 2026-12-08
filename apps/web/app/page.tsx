import Link from 'next/link';
import { Button } from '@obg/ui/components/button';
import { CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@obg/ui/components/card';
import { GameCard } from '../components/GameCard';
import { JoinCodeForm } from '../components/JoinCodeForm';
import { CATALOG, findPreview, hasTutorial } from '../lib/games';
import { strings } from '../lib/strings.en';

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-12 px-6 py-16">
      <header className="flex flex-col gap-4">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{strings.appName}</h1>
        <p className="max-w-2xl text-lg text-muted-foreground">{strings.pitch}</p>
        <JoinCodeForm />
      </header>
      <section aria-labelledby="catalog-heading" className="flex flex-col gap-4">
        <h2 id="catalog-heading" className="text-2xl font-semibold">
          {strings.catalogHeading}
        </h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {CATALOG.map((game) => (
            <GameCard
              key={game.id}
              accent={game.accent}
              preview={findPreview(game.id)}
              alt={strings.previewAlt(game.name)}
            >
              <CardHeader>
                <CardTitle>{game.name}</CardTitle>
                <CardDescription>{game.tagline}</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {strings.formatMeta(game.players.min, game.players.max, game.minutes)}
              </CardContent>
              <CardFooter className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link href={`/play/local/${game.id}`}>{strings.play}</Link>
                </Button>
                {hasTutorial(game.id) && (
                  <Button asChild variant="secondary">
                    <Link href={`/learn/${game.id}`}>{strings.learn}</Link>
                  </Button>
                )}
                <Button asChild variant="outline">
                  <Link href={`/games/${game.id}/rules`}>{strings.howToPlay}</Link>
                </Button>
              </CardFooter>
            </GameCard>
          ))}
        </div>
      </section>
    </main>
  );
}
