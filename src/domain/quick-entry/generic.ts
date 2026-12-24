/**
 * Everyday words that no food is literally called, or that leave the variant open. Each points to a
 * curated basic food (data/curated/generic-foods.de.json). `assumed` marks a choice between real
 * alternatives: the review list says so.
 */
import { matchKey } from "./match";

export interface GenericFood {
  name: string;
  assumed: boolean;
  note?: string;
}

const table = new Map<string, GenericFood>();
function add(words: string, name: string, assumed = true, note?: string) {
  for (const w of words.split("|")) table.set(matchKey(w), { name, assumed, ...(note && { note }) });
}

add("ei|eier|frühstücksei", "Hühnerei", false);
add("gekochtes ei|gekochte eier|hartgekochtes ei", "Ei, hart gekocht", false);
add("milch", "Fettarme Milch 1,5 %");
add("milch 1,5%|fettarme milch", "Fettarme Milch 1,5 %", false);
add("milch 3,5%|vollmilch", "Vollmilch 3,5 %", false);
add("joghurt|naturjoghurt", "Naturjoghurt 3,5 %");
add("griechischer joghurt|griechischen joghurt", "Griechischer Joghurt 10 %", false);
add("quark", "Magerquark");
add("skyr", "Skyr natur", false);
add("käse", "Gouda");
add("frischkäse", "Frischkäse (Doppelrahm)");
add("sahne", "Schlagsahne");
add("reis", "Reis, weiß (gekocht)", true, "Gekocht gerechnet");
add("nudeln|pasta|spaghetti", "Nudeln (gekocht)", true, "Gekocht gerechnet");
add("vollkornnudeln", "Vollkornnudeln (gekocht)", true, "Gekocht gerechnet");
add("linsen", "Linsen (gekocht)", true, "Gekocht gerechnet");
add("kichererbsen", "Kichererbsen (gekocht)", true, "Gekocht gerechnet");
add("kidneybohnen", "Kidneybohnen (gekocht)", false);
add("quinoa", "Quinoa (gekocht)", true, "Gekocht gerechnet");
add("couscous", "Couscous (gekocht)", true, "Gekocht gerechnet");
add("bulgur", "Bulgur (gekocht)", true, "Gekocht gerechnet");
add("kartoffel|kartoffeln", "Salzkartoffeln (gekocht, geschält)");
add("pommes|pommes frites", "Pommes frites (frittiert)");
add("brot", "Mehrkornbrot");
add("toast", "Toastbrot", false);
add("brötchen|semmel", "Brötchen (Weizen)");
add("brezel|breze", "Laugenbrezel", false);
add("wrap|tortilla", "Tortilla-Wrap (Weizen)", false);
add("müsli", "Knuspermüsli (Granola)");
add("hähnchen|hühnchen|hähnchenbrust|hühnerbrust", "Hähnchenbrust, gebraten");
add("hackfleisch", "Hackfleisch, gemischt");
add("lachs", "Lachs, gebraten");
add("thunfisch", "Thunfisch im eigenen Saft (Dose)");
add("schinken", "Kochschinken");
add("wurst|aufschnitt", "Fleischwurst (Lyoner)");
add("paprika", "Paprika, rot", false);
add("tomate|tomaten", "Tomate", false);
add("gurke", "Salatgurke", false);
add("salat|blattsalat", "Kopfsalat");
add("pilze", "Champignons");
add("nuss|nüsse", "Studentenfutter");
add("erdnussmus", "Erdnussbutter", false);
add("marmelade|konfitüre", "Konfitüre (Marmelade)", false);
add("öl", "Rapsöl");
add("schokolade|schoki", "Vollmilchschokolade");
add("gummibärchen", "Fruchtgummi (Gummibärchen)", false);
add("chips", "Kartoffelchips");
add("kaffee", "Kaffee, schwarz", true, "Ohne Milch und Zucker gerechnet");
add("tee", "Kräutertee");
add("wasser|sprudel", "Mineralwasser", false);
add("bier|pils", "Bier (Pils)", false);
add("wein", "Weißwein");
add("orangensaft|o saft", "Orangensaft", false);
add("cola zero|cola light|cola ohne zucker", "Cola light/zero", false);
add("pizza", "Pizza Margherita (TK)");
add("lasagne", "Lasagne mit Fleischsauce");
add("haferbrei|porridge", "Haferbrei (mit Wasser)");
add("müsliriegel", "Müsliriegel", false);

export function genericFoodFor(query: string): GenericFood | null {
  return table.get(matchKey(query)) ?? null;
}

/** Every curated name the table points to, so a test can guard against renamed seed data. */
export const GENERIC_TARGETS: readonly string[] = [...new Set([...table.values()].map((g) => g.name))];
