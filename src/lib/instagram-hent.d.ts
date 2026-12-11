export const BEHOLD_FEED_URL: string;

export function uddrag(tekst: string, maks?: number): string;

export interface InstagramKilde {
  href: string;
  w: number;
}

export interface InstagramOpslag {
  id: string;
  link: string;
  tekst: string;
  alt: string;
  type: "billede" | "video" | "karrusel";
  dato: string | null;
  bredde: number;
  hoejde: number;
  src: string;
  srcset: InstagramKilde[];
}

export interface InstagramFeed {
  brugernavn: string;
  foelgere: number | null;
  opslag: InstagramOpslag[];
}

export function hentInstagram(antal?: number): Promise<InstagramFeed>;

export function forberedInstagram(options?: {
  feedUrl?: string;
  fetchImpl?: typeof fetch;
  cacheDir?: string;
  outDir?: string;
  metaDir?: string;
  antal?: number;
}): Promise<InstagramFeed>;
