/** What the seed hands to the screenshot states: sessions and the ids used in URLs. */
export type PersonaKey =
  | "fresh"
  | "empty"
  | "tiny"
  | "partial"
  | "active"
  | "counted"
  | "scratch"
  | "full"
  | "over"
  | "many"
  | "long"
  | "demo"
  | "broken"
  | "steady"
  | "implausible";

export interface Persona {
  /** Session cookie, so no state has to go through the login form. */
  cookie: { name: string; value: string };
  /** Named ids, e.g. `entry`, `recipe`, `food`. */
  ids: Record<string, string>;
}

export interface Fixtures {
  personas: Record<PersonaKey, Persona>;
}

export function id(fixtures: Fixtures, persona: PersonaKey, key: string): string {
  const value = fixtures.personas[persona].ids[key];
  if (!value) throw new Error(`Fixture ${persona}.${key} is missing`);
  return value;
}
