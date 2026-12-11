/**
 * Læser de Instagram-opslag, som `src/lib/instagram-hent.mjs` har lagt klar,
 * før siderne bygges. Selve hentningen sker der, så et 403 fra
 * behold.pictures ikke når Astros billedpipeline.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const FEED_STI = path.join(process.cwd(), "src/generated/instagram.json");

export type OpslagsType = "billede" | "video" | "karrusel";

export interface InstagramOpslag {
  id: string;
  link: string;
  /** Sti fra siteroden, fx /instagram/123.webp. Skal igennem sti(). */
  billede: string;
  bredde: number;
  hoejde: number;
  /** Kort uddrag af teksten til hover-laget. */
  tekst: string;
  alt: string;
  type: OpslagsType;
  dato: Date;
}

export interface InstagramFeed {
  brugernavn: string;
  foelgere: number | null;
  opslag: InstagramOpslag[];
}

const TOM: InstagramFeed = { brugernavn: "merveholck", foelgere: null, opslag: [] };

/** Opslagene til forsiden. Tom liste, hvis hverken feed eller gemt kopi kunne bruges. */
export function hentInstagram(antal = 6): InstagramFeed {
  try {
    const raw = JSON.parse(readFileSync(FEED_STI, "utf8")) as {
      brugernavn?: string;
      foelgere?: number | null;
      opslag?: Array<Omit<InstagramOpslag, "dato"> & { dato: string }>;
    };
    const opslag = (raw.opslag ?? []).slice(0, antal).map((o) => ({ ...o, dato: new Date(o.dato) }));
    return {
      brugernavn: raw.brugernavn || TOM.brugernavn,
      foelgere: typeof raw.foelgere === "number" ? raw.foelgere : null,
      opslag,
    };
  } catch (fejl) {
    console.warn(`[instagram] Ingen forberedte opslag (${(fejl as Error).message}). Sektionen vises uden opslag.`);
    return TOM;
  }
}
