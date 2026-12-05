/** Fixed section order of every rulebook. */
export const SECTION_ORDER = ['overview', 'components', 'setup', 'turn', 'special', 'winning'] as const;
export type SectionId = (typeof SECTION_ORDER)[number];

export type Vec3 = [number, number, number];

/** A looping diagram: plays the named teaching scenario next to the text. */
export interface DiagramRef {
  scenario: string;
  caption: string;
  camera?: { position: Vec3; target: Vec3 };
  highlight?: string[];
}

export interface RuleSection {
  id: SectionId;
  title: string;
  /** markdown */
  body: string;
  diagrams?: DiagramRef[];
}

export interface RuleBook {
  gameId: string;
  title: string;
  intro: string;
  sections: RuleSection[];
}

/** Returns human-readable problems; an empty list means the book is valid. */
export function validateRuleBook(book: RuleBook, scenarioIds: readonly string[]): string[] {
  const errors: string[] = [];
  const known = new Set(scenarioIds);
  const seen = new Set<SectionId>();

  book.sections.forEach((section, i) => {
    if (seen.has(section.id)) {
      errors.push(`duplicate section ${section.id}`);
    } else {
      const expected = SECTION_ORDER[i];
      if (expected !== undefined && expected !== section.id) {
        errors.push(`section ${i}: expected ${expected}, got ${section.id}`);
      }
    }
    seen.add(section.id);
    for (const d of section.diagrams ?? []) {
      if (!known.has(d.scenario)) errors.push(`${section.id}: unknown scenario ${d.scenario}`);
    }
  });

  for (const id of SECTION_ORDER) {
    if (!seen.has(id)) errors.push(`missing section ${id}`);
  }
  return errors;
}
