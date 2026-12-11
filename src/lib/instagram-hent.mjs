/**
 * Henter Merves Instagram-opslag fra Behold og lægger billederne lokalt,
 * før Astro bygger siderne.
 *
 * Behold-feedet (JSON) kan sagtens svare 200, mens billed-URL'erne på
 * behold.pictures svarer 403. Astros egen billedpipeline fejler hele buildet
 * på det, så vi henter og komprimerer selv. Lykkes det ikke, bruges den
 * gemte kopi i src/data/instagram-cache/, og der logges en advarsel.
 * Et nedbrud hos Behold kan altså ikke vælte buildet.
 */
import { mkdirSync, writeFileSync, readFileSync, rmSync, copyFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROD = fileURLToPath(new URL("../..", import.meta.url));
const PUBLIC_DIR = path.join(ROD, "public/instagram");
const CACHE_DIR = path.join(ROD, "src/data/instagram-cache");
const GENERATED = path.join(ROD, "src/generated/instagram.json");

/** Feed oprettet på behold.so. Skift URL'en her, hvis feedet laves om. */
export const BEHOLD_FEED_URL = "https://feeds.behold.so/3uKIdSDiOjriVfEaJDYe";

const TYPER = {
  IMAGE: "billede",
  VIDEO: "video",
  CAROUSEL_ALBUM: "karrusel",
};

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "image/avif,image/webp,image/apng,image/jpeg,image/*;q=0.8,*/*;q=0.5",
  Referer: "https://merveholck.dk/",
};

/** Første linje af teksten uden emojis i enderne, afkortet ved et ord. */
export function uddrag(tekst, maks = 90) {
  const linje = (String(tekst).split(/\n/).find((l) => l.trim()) ?? "").trim();
  const ren = linje.replace(/^[\p{Extended_Pictographic}\s]+|[\p{Extended_Pictographic}\s]+$/gu, "").trim();
  if (ren.length <= maks) return ren;
  const kort = ren.slice(0, maks);
  return kort.slice(0, kort.lastIndexOf(" ") > 40 ? kort.lastIndexOf(" ") : maks).replace(/[,.;:!?-]+$/, "") + "…";
}

/** Behold-størrelser først. Instagrams egen CDN kun for billedfiler, ikke video. */
export function billedKandidater(post) {
  const urls = [];
  for (const noegle of ["medium", "small", "large"]) {
    const url = post.sizes?.[noegle]?.mediaUrl;
    if (typeof url === "string" && url) urls.push(url);
  }
  if (typeof post.thumbnailUrl === "string" && post.thumbnailUrl) urls.push(post.thumbnailUrl);
  if (post.mediaType !== "VIDEO" && typeof post.mediaUrl === "string" && post.mediaUrl) urls.push(post.mediaUrl);
  return [...new Set(urls)];
}

function tomFeed() {
  return { brugernavn: "merveholck", foelgere: null, hentet: null, opslag: [] };
}

function filnavn(id) {
  const ren = String(id).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!ren) throw new Error("ugyldigt id");
  return `${ren}.webp`;
}

function laesCache() {
  try {
    const manifest = JSON.parse(readFileSync(path.join(CACHE_DIR, "manifest.json"), "utf8"));
    if (!Array.isArray(manifest?.opslag) || manifest.opslag.length === 0) return null;
    return manifest;
  } catch {
    return null;
  }
}

function skrivFeed(feed) {
  mkdirSync(path.dirname(GENERATED), { recursive: true });
  writeFileSync(GENERATED, `${JSON.stringify(feed)}\n`);
  return feed;
}

function rydPublic() {
  rmSync(PUBLIC_DIR, { recursive: true, force: true });
  mkdirSync(PUBLIC_DIR, { recursive: true });
}

function kopierCacheBillede(opslag) {
  const fil = opslag.fil || filnavn(opslag.id);
  const fra = path.join(CACHE_DIR, fil);
  if (!existsSync(fra)) return false;
  copyFileSync(fra, path.join(PUBLIC_DIR, fil));
  return true;
}

function skrivFraCache(manifest, grund, overskriv = {}) {
  console.warn(`[instagram] ${grund} Bruger de senest gemte opslag.`);
  rydPublic();
  const opslag = manifest.opslag.filter((o) => kopierCacheBillede(o));
  if (opslag.length === 0) {
    console.warn("[instagram] Den gemte kopi mangler billedfiler. Sektionen vises uden opslag.");
    return skrivFeed({ ...tomFeed(), ...overskriv, opslag: [] });
  }
  return skrivFeed({ ...manifest, ...overskriv, opslag });
}

function gemCache(feed) {
  rmSync(CACHE_DIR, { recursive: true, force: true });
  mkdirSync(CACHE_DIR, { recursive: true });
  for (const opslag of feed.opslag) {
    const fil = opslag.fil || filnavn(opslag.id);
    copyFileSync(path.join(PUBLIC_DIR, fil), path.join(CACHE_DIR, fil));
  }
  writeFileSync(path.join(CACHE_DIR, "manifest.json"), `${JSON.stringify(feed, null, 2)}\n`);
}

async function hentBytes(url) {
  let sidste = new Error("ukendt fejl");
  for (let forsog = 0; forsog < 2; forsog++) {
    try {
      const svar = await fetch(url, {
        headers: BROWSER_HEADERS,
        redirect: "follow",
        signal: AbortSignal.timeout(12_000),
      });
      if (!svar.ok) {
        sidste = new Error(`HTTP ${svar.status}`);
        if (svar.status === 403 || svar.status === 404 || svar.status === 410) break;
      } else {
        const type = svar.headers.get("content-type") || "";
        if (type.includes("text/html") || type.startsWith("video/") || type.startsWith("text/")) {
          throw new Error(`uventet indhold (${type || "ukendt"})`);
        }
        const data = Buffer.from(await svar.arrayBuffer());
        if (data.length < 32) throw new Error("tomt svar");
        if (data.length > 8_000_000) throw new Error("billedet er for stort");
        return data;
      }
    } catch (fejl) {
      sidste = fejl instanceof Error ? fejl : new Error(String(fejl));
      if (/HTTP 403|HTTP 404|HTTP 410|uventet indhold|for stort/.test(sidste.message)) break;
    }
    if (forsog === 0) await new Promise((r) => setTimeout(r, 250));
  }
  throw sidste;
}

async function komprimer(buffer) {
  const behandlet = sharp(buffer, { failOn: "none" }).rotate();
  const meta = await behandlet.metadata();
  if (!meta.width || !meta.height) throw new Error("ikke et billede");
  const width = Math.min(480, meta.width);
  const { data, info } = await behandlet
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 74 })
    .toBuffer({ resolveWithObject: true });
  if (!info.width || !info.height) throw new Error("ikke et billede");
  return { data, bredde: info.width, hoejde: info.height };
}

function lavOpslag(post, bredde, hoejde) {
  const type = TYPER[post.mediaType] ?? "billede";
  const tekst = uddrag(post.prunedCaption ?? post.caption ?? "");
  const navn = type === "video" ? "Reel" : "Opslag";
  const fil = filnavn(post.id);
  return {
    id: String(post.id),
    link: post.permalink,
    fil,
    billede: `/instagram/${fil}`,
    bredde,
    hoejde,
    tekst,
    alt: tekst ? `${navn} fra Instagram: ${tekst}` : `${navn} fra Merves Instagram`,
    type,
    dato: new Date(post.timestamp).toISOString(),
  };
}

async function hentBillede(post) {
  const urls = billedKandidater(post);
  let sidste = "intet billede i feedet";
  let beholdBlokeret = false;
  for (const url of urls) {
    let host = "";
    try {
      host = new URL(url).hostname;
    } catch {
      continue;
    }
    const fraBehold = host === "behold.pictures" || host.endsWith(".behold.pictures");
    if (beholdBlokeret && fraBehold) continue;
    try {
      const bytes = await hentBytes(url);
      const billede = await komprimer(bytes);
      return { billede, fraBehold, status: sidste };
    } catch (fejl) {
      sidste = fejl instanceof Error ? fejl.message : String(fejl);
      if (fraBehold && /HTTP 403/.test(sidste)) beholdBlokeret = true;
    }
  }
  const fejl = new Error(sidste);
  fejl.beholdBlokeret = beholdBlokeret;
  throw fejl;
}

async function hentFeed(feedUrl) {
  const svar = await fetch(feedUrl, {
    headers: { Accept: "application/json", "User-Agent": BROWSER_HEADERS["User-Agent"] },
    signal: AbortSignal.timeout(15_000),
  });
  if (!svar.ok) throw new Error(`HTTP ${svar.status}`);
  const data = await svar.json();
  if (!Array.isArray(data.posts)) throw new Error("feedet manglede opslag");
  return data;
}

/**
 * Skriver public/instagram/*.webp og src/generated/instagram.json.
 * `gemCache` opdaterer src/data/instagram-cache/ (kun når kopien skal fornys i git).
 */
export async function forberedInstagram({ gemCache: skalGemme = false, feedUrl } = {}) {
  const cache = laesCache();
  const url = feedUrl || process.env.BEHOLD_FEED_URL || BEHOLD_FEED_URL;
  try {
    let data;
    try {
      data = await hentFeed(url);
    } catch (fejl) {
      const besked = fejl instanceof Error ? fejl.message : String(fejl);
      if (cache) return skrivFraCache(cache, `Kunne ikke hente feedet (${besked}).`);
      console.warn(`[instagram] Kunne ikke hente feedet (${besked}), og der er ingen gemt kopi. Sektionen vises uden opslag.`);
      return skrivFeed(tomFeed());
    }

    rydPublic();
    const resultater = await Promise.all(
      data.posts.slice(0, 6).map(async (post) => {
        if (!post?.permalink || !post?.id) return null;
        try {
          const { billede, fraBehold, status } = await hentBillede(post);
          if (!fraBehold) {
            console.warn(
              `[instagram] Kunne ikke hente opslag ${post.id} fra behold.pictures (${status}). Bruger Instagrams eget billede.`,
            );
          }
          const opslag = lavOpslag(post, billede.bredde, billede.hoejde);
          writeFileSync(path.join(PUBLIC_DIR, opslag.fil), billede.data);
          return opslag;
        } catch (fejl) {
          const besked = fejl instanceof Error ? fejl.message : String(fejl);
          const gemt = cache?.opslag.find((o) => o.id === String(post.id));
          if (gemt && kopierCacheBillede(gemt)) {
            console.warn(`[instagram] Billede for opslag ${post.id} kunne ikke hentes (${besked}). Bruger gemt kopi.`);
            return gemt;
          }
          console.warn(`[instagram] Springer opslag ${post.id} over (${besked}).`);
          return null;
        }
      }),
    );

    const opslag = resultater.filter(Boolean);
    const frisk = {
      brugernavn: typeof data.username === "string" && data.username ? data.username : "merveholck",
      foelgere: typeof data.followersCount === "number" ? data.followersCount : null,
      hentet: new Date().toISOString(),
    };
    if (opslag.length === 0) {
      if (cache) return skrivFraCache(cache, "Ingen billeder kunne hentes.", frisk);
      console.warn("[instagram] Ingen billeder kunne hentes, og der er ingen gemt kopi. Sektionen vises uden opslag.");
      return skrivFeed({ ...tomFeed(), ...frisk });
    }

    const feed = { ...frisk, opslag };
    if (skalGemme) gemCache(feed);
    return skrivFeed(feed);
  } catch (fejl) {
    const besked = fejl instanceof Error ? fejl.message : String(fejl);
    console.warn(`[instagram] Uventet fejl (${besked}).`);
    if (cache) return skrivFraCache(cache, "Uventet fejl under hentning.");
    return skrivFeed(tomFeed());
  }
}
