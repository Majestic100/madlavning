/**
 * Henter Merves Instagram-opslag, når siden bygges eller dev-serveren starter.
 *
 * Feed-JSON kommer fra Behold og fejler blødt. Billederne på behold.pictures
 * kan derimod svare 403 — det væltede det planlagte build 11. dec 2026, fordi
 * Astro afbryder hele buildet, når en fjern-URL til <Image> ikke er 200.
 * Samme URL svarede 200 fra et andet netværk bagefter, så feed-adressen er
 * rigtig: det er Beholds billed-CDN (Bunny), der afviser nogle klienter
 * (GitHub Actions den morgen), ikke et forkert feed.
 *
 * Derfor henter vi billederne selv, før siden renderes:
 *   1. Behold-størrelsen, med et almindeligt browser-User-Agent
 *   2. opslagets mediaUrl på Instagrams CDN (samme feed-svar)
 *   3. den gemte kopi i src/data/instagram-cache
 * Et nedbrud må kun logges. Sektionen bliver stående.
 */
import { existsSync } from "node:fs";
import { access, cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

/**
 * Astro kører hooket som almindeligt Node-modul, men bundler samme fil ind i
 * SSR-buildet, hvor import.meta.url ikke længere peger på src/lib. cwd er
 * repo-roden i begge tilfælde (`npm run build` / GitHub Actions).
 */
function projektRod() {
  const cwd = process.cwd();
  if (existsSync(path.join(cwd, "astro.config.mjs"))) return cwd;
  const fraFil = fileURLToPath(new URL("../..", import.meta.url));
  if (existsSync(path.join(fraFil, "astro.config.mjs"))) return fraFil;
  return cwd;
}

const ROD = projektRod();
const CACHE_DIR = path.join(ROD, "src/data/instagram-cache");
const OUT_DIR = path.join(ROD, "public/instagram");
const META_DIR = path.join(ROD, ".cache/instagram");

/** Feed oprettet på behold.so. Skift URL'en her, hvis feedet laves om. */
export const BEHOLD_FEED_URL = "https://feeds.behold.so/3uKIdSDiOjriVfEaJDYe";

// "node"/"undici" bliver oftere afvist af billed-CDN'er end en browser.
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const BREDER = [240, 360, 480];

const TYPER = {
  IMAGE: "billede",
  VIDEO: "video",
  CAROUSEL_ALBUM: "karrusel",
};

/** Første linje af teksten uden emojis i enderne, afkortet ved et ord. */
export function uddrag(tekst, maks = 90) {
  const linje = (String(tekst).split(/\n/).find((l) => l.trim()) ?? "").trim();
  const ren = linje.replace(/^[\p{Extended_Pictographic}\s]+|[\p{Extended_Pictographic}\s]+$/gu, "").trim();
  if (ren.length <= maks) return ren;
  const kort = ren.slice(0, maks);
  return kort.slice(0, kort.lastIndexOf(" ") > 40 ? kort.lastIndexOf(" ") : maks).replace(/[,.;:!?-]+$/, "") + "…";
}

function sikkertId(id) {
  const ren = String(id).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!ren) throw new Error("ugyldigt opslags-id");
  return ren;
}

function hostnavn(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "ukendt vært";
  }
}

/** Kun de CDN'er feedet selv peger på. Et kompromitteret feed må ikke få buildet til at hente vilkårlige adresser. */
export function tilladtBilledUrl(url) {
  let host;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    host = parsed.hostname;
  } catch {
    return false;
  }
  return (
    host === "behold.pictures" ||
    host.endsWith(".behold.pictures") ||
    host === "cdninstagram.com" ||
    host.endsWith(".cdninstagram.com") ||
    host === "fbcdn.net" ||
    host.endsWith(".fbcdn.net")
  );
}

function erBillede(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8) return true;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return true;
  if (buf.toString("ascii", 0, 4) === "GIF8") return true;
  return false;
}

function isoDato(ts) {
  if (!ts) return null;
  const dato = new Date(ts);
  return Number.isNaN(dato.valueOf()) ? null : dato.toISOString();
}

function billedUrls(opslag) {
  const sizes = opslag.sizes ?? {};
  const behold = [sizes.medium, sizes.large, sizes.small, sizes.full]
    .map((s) => s?.mediaUrl)
    .filter((u) => typeof u === "string");
  const ig = typeof opslag.mediaUrl === "string" ? opslag.mediaUrl : null;
  const urls = [];
  // Medium først, så Instagram-CDN (anden vært), derefter Beholds øvrige størrelser.
  if (behold[0]) urls.push(behold[0]);
  if (ig && !urls.includes(ig)) urls.push(ig);
  for (const url of behold.slice(1)) {
    if (!urls.includes(url)) urls.push(url);
  }
  return urls;
}

/** Gør Behold-JSON om til de felter sektionen skal bruge. Kaster ved helt ugyldigt svar. */
export function normaliserFeed(data) {
  if (!data || typeof data !== "object") throw new Error("uventet feed");
  const opslag = [];
  for (const p of data.posts ?? []) {
    if (!p?.id || !p.permalink) continue;
    const urls = billedUrls(p);
    if (!urls.length) continue;
    const type = TYPER[p.mediaType] ?? "billede";
    const tekst = uddrag(p.prunedCaption ?? p.caption ?? "");
    const navn = type === "video" ? "Reel" : "Opslag";
    const str = p.sizes?.medium ?? p.sizes?.large ?? p.sizes?.small ?? p.sizes?.full ?? {};
    opslag.push({
      id: String(p.id),
      link: p.permalink,
      tekst,
      alt: tekst ? `${navn} fra Instagram: ${tekst}` : `${navn} fra Merves Instagram`,
      type,
      dato: isoDato(p.timestamp),
      bredde: typeof str.width === "number" ? str.width : null,
      hoejde: typeof str.height === "number" ? str.height : null,
      urls,
    });
  }
  return {
    brugernavn: typeof data.username === "string" && data.username ? data.username : "merveholck",
    foelgere: typeof data.followersCount === "number" ? data.followersCount : null,
    opslag,
  };
}

/**
 * Prøver URL'erne i rækkefølge. 403, netværksfejl og svar der ikke er et
 * billede springes over. Returnerer null, når ingen kilde duer.
 */
export async function hentBilledBytes(urls, fetchImpl = globalThis.fetch) {
  for (const url of urls) {
    if (!tilladtBilledUrl(url)) {
      console.warn(`[instagram] Springer ukendt billedvært over: ${hostnavn(url)}`);
      continue;
    }
    try {
      const svar = await fetchImpl(url, {
        headers: {
          "User-Agent": UA,
          Accept: "image/jpeg,image/png,image/webp,image/*;q=0.8",
        },
        signal: AbortSignal.timeout(12_000),
        redirect: "follow",
      });
      if (!svar.ok) {
        console.warn(`[instagram] ${hostnavn(url)} svarede HTTP ${svar.status}`);
        continue;
      }
      const buf = Buffer.from(await svar.arrayBuffer());
      if (!erBillede(buf)) {
        console.warn(`[instagram] Svar fra ${hostnavn(url)} var ikke et billede`);
        continue;
      }
      return buf;
    } catch (fejl) {
      console.warn(`[instagram] Kunne ikke hente billede fra ${hostnavn(url)}: ${fejl.message}`);
    }
  }
  return null;
}

async function skrivVarianter(outDir, id, buffer) {
  const navnId = sikkertId(id);
  const meta = await sharp(buffer, { failOn: "none" }).rotate().metadata();
  const filer = new Map();
  for (const bredde of BREDER) {
    const navn = `${navnId}-${bredde}.webp`;
    const info = await sharp(buffer, { failOn: "none" })
      .rotate()
      .resize({ width: bredde, withoutEnlargement: true })
      .webp({ quality: 74 })
      .toFile(path.join(outDir, navn));
    filer.set(info.width, { href: `/instagram/${navn}`, w: info.width });
  }
  const srcset = [...filer.values()];
  const stoerste = srcset[srcset.length - 1];
  return {
    src: stoerste.href,
    srcset,
    bredde: meta.width || stoerste.w,
    hoejde: meta.height || stoerste.w,
  };
}

async function materialiser(outDir, post, bytes) {
  try {
    const varianter = await skrivVarianter(outDir, post.id, bytes);
    return {
      id: String(post.id),
      link: post.link,
      tekst: post.tekst ?? "",
      alt: post.alt ?? "Opslag fra Merves Instagram",
      type: post.type ?? "billede",
      dato: post.dato ?? null,
      bredde: varianter.bredde,
      hoejde: varianter.hoejde,
      src: varianter.src,
      srcset: varianter.srcset,
    };
  } catch (fejl) {
    console.warn(`[instagram] Kunne ikke behandle billede ${post.id}: ${fejl.message}`);
    return null;
  }
}

async function laesJson(fil) {
  const data = JSON.parse(await readFile(fil, "utf8"));
  if (!data || typeof data !== "object" || !Array.isArray(data.opslag)) return null;
  return data;
}

async function laesCache(cacheDir) {
  try {
    return await laesJson(path.join(cacheDir, "manifest.json"));
  } catch (fejl) {
    if (fejl.code !== "ENOENT") console.warn(`[instagram] Kunne ikke læse cachen: ${fejl.message}`);
    return null;
  }
}

async function laesManifest(metaDir) {
  try {
    return await laesJson(path.join(metaDir, "manifest.json"));
  } catch {
    return null;
  }
}

async function bytesFraCache(cacheDir, cache, id) {
  const post = cache?.opslag?.find((o) => String(o.id) === String(id));
  if (!post?.fil) return null;
  try {
    const buf = await readFile(path.join(cacheDir, path.basename(post.fil)));
    return erBillede(buf) ? buf : null;
  } catch {
    return null;
  }
}

/** public/ kopieres til dist ved buildets start. Skrives billederne senere, skal de også lægges i dist. */
async function spejlTilDist(outDir) {
  if (!process.argv.includes("build")) return;
  const distRod = path.join(ROD, "dist");
  try {
    await access(distRod);
  } catch {
    return;
  }
  const maal = path.join(distRod, "instagram");
  await rm(maal, { recursive: true, force: true });
  await cp(outDir, maal, { recursive: true });
}

async function afslut(metaDir, outDir, manifest) {
  await mkdir(metaDir, { recursive: true });
  await writeFile(path.join(metaDir, "manifest.json"), JSON.stringify(manifest));
  await spejlTilDist(outDir);
  return manifest;
}

async function fraCache(outDir, cacheDir, cache) {
  const opslag = (
    await Promise.all(
      cache.opslag.map(async (post) => {
        const bytes = await bytesFraCache(cacheDir, cache, post.id);
        if (!bytes) {
          console.warn(`[instagram] Gemt billede mangler for opslag ${post.id}`);
          return null;
        }
        return materialiser(outDir, post, bytes);
      }),
    )
  ).filter(Boolean);
  return {
    brugernavn: cache.brugernavn || "merveholck",
    foelgere: typeof cache.foelgere === "number" ? cache.foelgere : null,
    opslag,
  };
}

async function hentFeed(feedUrl, fetchImpl) {
  const svar = await fetchImpl(feedUrl, {
    headers: { Accept: "application/json", "User-Agent": UA },
    signal: AbortSignal.timeout(15_000),
  });
  if (!svar.ok) throw new Error(`HTTP ${svar.status}`);
  return normaliserFeed(await svar.json());
}

async function koerForbered(options) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const outDir = options.outDir ?? OUT_DIR;
  const cacheDir = options.cacheDir ?? CACHE_DIR;
  const metaDir = options.metaDir ?? META_DIR;
  const feedUrl = options.feedUrl ?? process.env.BEHOLD_FEED_URL ?? BEHOLD_FEED_URL;
  const antal = options.antal ?? 6;

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const cache = await laesCache(cacheDir);
  let feed = null;
  try {
    feed = await hentFeed(feedUrl, fetchImpl);
  } catch (fejl) {
    console.warn(`[instagram] Kunne ikke hente feedet: ${fejl.message}`);
  }

  if (!feed) {
    if (cache?.opslag?.length) {
      console.warn(`[instagram] Bruger ${cache.opslag.length} gemte opslag.`);
      const manifest = await fraCache(outDir, cacheDir, cache);
      return afslut(metaDir, outDir, manifest);
    }
    console.warn("[instagram] Ingen gemte opslag. Sektionen vises uden billeder.");
    return afslut(metaDir, outDir, { brugernavn: "merveholck", foelgere: null, opslag: [] });
  }

  const friske = (
    await Promise.all(
      feed.opslag.slice(0, antal).map(async (post) => {
        const bytes = await hentBilledBytes(post.urls, fetchImpl);
        if (bytes) return materialiser(outDir, post, bytes);
        const gemt = await bytesFraCache(cacheDir, cache, post.id);
        if (gemt) {
          console.warn(`[instagram] Billede for opslag ${post.id} fejlede. Bruger gemt kopi.`);
          return materialiser(outDir, post, gemt);
        }
        console.warn(`[instagram] Springer opslag ${post.id} over: intet billede.`);
        return null;
      }),
    )
  ).filter(Boolean);

  if (!friske.length && cache?.opslag?.length) {
    console.warn("[instagram] Ingen friske billeder. Bruger seneste gemte opslag.");
    const manifest = await fraCache(outDir, cacheDir, cache);
    return afslut(metaDir, outDir, manifest);
  }

  return afslut(metaDir, outDir, {
    brugernavn: feed.brugernavn,
    foelgere: feed.foelgere,
    opslag: friske,
  });
}

/** Skriver webp-filer og et manifest. Kaster ikke: et dødt feed eller 403 giver cachen eller en tom liste. */
export async function forberedInstagram(options = {}) {
  try {
    return await koerForbered(options);
  } catch (fejl) {
    console.warn(`[instagram] Uventet fejl, fortsætter uden friske billeder: ${fejl.message}`);
    const tom = { brugernavn: "merveholck", foelgere: null, opslag: [] };
    try {
      const outDir = options.outDir ?? OUT_DIR;
      await mkdir(outDir, { recursive: true });
      return await afslut(options.metaDir ?? META_DIR, outDir, tom);
    } catch {
      return tom;
    }
  }
}

/**
 * Læser manifestet fra forberedInstagram(). Kaldes fra siden.
 * Mangler manifestet (hooket kørte ikke), hentes der på stedet.
 */
export async function hentInstagram(antal = 6, options = {}) {
  const metaDir = options.metaDir ?? META_DIR;
  let manifest = await laesManifest(metaDir);
  if (!manifest) manifest = await forberedInstagram(options);
  return {
    brugernavn: manifest.brugernavn || "merveholck",
    foelgere: typeof manifest.foelgere === "number" ? manifest.foelgere : null,
    opslag: (manifest.opslag ?? []).slice(0, antal),
  };
}

/** Opdaterer den committede reserve (npm run instagram-cache). Kaster, hvis intet kunne hentes. */
export async function gemCache(options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const cacheDir = options.cacheDir ?? CACHE_DIR;
  const feedUrl = options.feedUrl ?? process.env.BEHOLD_FEED_URL ?? BEHOLD_FEED_URL;
  const feed = await hentFeed(feedUrl, fetchImpl);
  await mkdir(cacheDir, { recursive: true });
  const opslag = [];
  for (const post of feed.opslag.slice(0, options.antal ?? 6)) {
    const bytes = await hentBilledBytes(post.urls, fetchImpl);
    if (!bytes) {
      console.warn(`[instagram] Cache: intet billede for opslag ${post.id}`);
      continue;
    }
    const fil = `${sikkertId(post.id)}.jpg`;
    const info = await sharp(bytes, { failOn: "none" })
      .rotate()
      .resize({ width: 900, withoutEnlargement: true })
      .jpeg({ quality: 78 })
      .toFile(path.join(cacheDir, fil));
    opslag.push({
      id: post.id,
      link: post.link,
      tekst: post.tekst,
      alt: post.alt,
      type: post.type,
      dato: post.dato,
      bredde: info.width,
      hoejde: info.height,
      fil,
    });
  }
  if (!opslag.length) throw new Error("Ingen billeder at gemme");
  const manifest = { brugernavn: feed.brugernavn, foelgere: feed.foelgere, opslag };
  await writeFile(path.join(cacheDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  const behold = new Set([...opslag.map((o) => o.fil), "manifest.json"]);
  for (const fil of await readdir(cacheDir)) {
    if (!behold.has(fil)) await rm(path.join(cacheDir, fil));
  }
  console.log(`[instagram] Gemte ${opslag.length} opslag i ${cacheDir}`);
  return manifest;
}
