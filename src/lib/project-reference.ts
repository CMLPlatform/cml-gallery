function string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function authorName(author: unknown): string | undefined {
  if (!author || typeof author !== "object") return undefined;
  const { literal, family, given } = author as Record<string, unknown>;
  return (
    string(literal) ?? ([string(given), string(family)].filter(Boolean).join(" ") || undefined)
  );
}

const FOUR_DIGITS = /^\d{4}$/;

export function readableCitation(snapshot: Record<string, unknown> | undefined) {
  const title = string(snapshot?.title);
  if (!title) return undefined;
  const people = Array.isArray(snapshot?.author)
    ? snapshot.author.flatMap((author) => authorName(author) ?? [])
    : [];
  const issued = snapshot?.issued;
  const dates =
    issued && typeof issued === "object" && "date-parts" in issued
      ? issued["date-parts"]
      : undefined;
  const first: unknown = Array.isArray(dates) && Array.isArray(dates[0]) ? dates[0][0] : undefined;
  // CSL-JSON allows date parts as numbers or strings.
  const year =
    Number.isInteger(first) || (typeof first === "string" && FOUR_DIGITS.test(first))
      ? Number(first)
      : undefined;
  return {
    title,
    people,
    year,
    version: string(snapshot?.version),
    publisher: string(snapshot?.publisher),
  };
}

const reuseNotes = new Map([
  [
    "r9lab",
    "The DOI identifies the AGPL-licensed software. The project plans to release the dataset under CC BY 4.0.",
  ],
  [
    "r9cam",
    "The software licence covers r9cam. The published API specification and r9cam-models package are Apache-2.0.",
  ],
  ["ai4ie-resource-hub", "The MIT licence covers the code. The hub’s content is CC BY 4.0."],
  [
    "ramascene-explorer",
    "The DOI identifies the archived Explorer. The MIT licence covers the code. The derived EXIOBASE results are CC BY 4.0.",
  ],
]);

export function projectReuseNote(id: string) {
  return reuseNotes.get(id);
}
