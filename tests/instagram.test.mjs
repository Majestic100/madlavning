import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  uddrag,
  normaliserFeed,
  hentBilledBytes,
  tilladtBilledUrl,
  forberedInstagram,
  hentInstagram,
} from "../src/lib/instagram-hent.mjs";

const JPEG = await sharp({
  create: { width: 32, height: 40, channels: 3, background: { r: 180, g: 90, b: 40 } },
}).jpeg().toBuffer();

function jsonSvar(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function billedeSvar(status, bytes = JPEG, type = "image/jpeg") {
  return new Response(bytes, { status, headers: { "content-type": type } });
}

const OPSLAG = {
  id: "123",
  permalink: "https://www.instagram.com/p/abc/",
  mediaType: "IMAGE",
  timestamp: "2026-12-01T12:00:00.000Z",
  prunedCaption: "Frisk kanelsnegl",
  mediaUrl: "https://scontent.cdninstagram.com/v/billede.jpg",
  sizes: {
    medium: {
      width: 32,
      height: 40,
      mediaUrl: "https://behold.pictures/hash/billede.jpg?class=originalMedium",
    },
  },
};

test("uddrag fjerner emoji i enderne og knækker ved et ord", () => {
  assert.equal(uddrag("  🥐 Frisk kanelsnegl  "), "Frisk kanelsnegl");
  const lang = "Denne sætning er med vilje lang nok til at skulle klippes et sted midt i teksten her";
  assert.ok(uddrag(lang, 40).endsWith("…"));
  assert.ok(uddrag(lang, 40).length <= 41);
});

test("normaliserFeed lægger Behold først og Instagram-CDN bagefter", () => {
  const feed = normaliserFeed({ username: "merveholck", followersCount: 10, posts: [OPSLAG] });
  assert.equal(feed.opslag.length, 1);
  assert.deepEqual(feed.opslag[0].urls, [
    "https://behold.pictures/hash/billede.jpg?class=originalMedium",
    "https://scontent.cdninstagram.com/v/billede.jpg",
  ]);
  assert.equal(feed.opslag[0].tekst, "Frisk kanelsnegl");
  assert.equal(feed.foelgere, 10);
});

test("ukendte billedværter er ikke tilladt", () => {
  assert.equal(tilladtBilledUrl("https://behold.pictures/a.jpg"), true);
  assert.equal(tilladtBilledUrl("https://scontent-dfw5-1.cdninstagram.com/v/a.jpg"), true);
  assert.equal(tilladtBilledUrl("https://evil.example/a.jpg"), false);
  assert.equal(tilladtBilledUrl("http://behold.pictures/a.jpg"), false);
});

test("hentBilledBytes springer 403 over og bruger næste kilde", async () => {
  const kald = [];
  const fetchImpl = async (url) => {
    kald.push(String(url));
    if (String(url).includes("behold.pictures")) return billedeSvar(403, "nej", "text/plain");
    return billedeSvar(200);
  };
  const buf = await hentBilledBytes(
    ["https://behold.pictures/a.jpg", "https://scontent.cdninstagram.com/v/a.jpg", "https://evil.example/a.jpg"],
    fetchImpl,
  );
  assert.ok(buf);
  assert.equal(kald.length, 2);
  assert.ok(kald[1].includes("cdninstagram.com"));
});

test("hentBilledBytes returnerer null når alle kilder fejler", async () => {
  const fetchImpl = async () => {
    throw new Error("netværk nede");
  };
  const buf = await hentBilledBytes(["https://behold.pictures/a.jpg"], fetchImpl);
  assert.equal(buf, null);
});

test("forberedInstagram bruger cachen når feedet er nede", async () => {
  const rod = await mkdtemp(path.join(tmpdir(), "ig-"));
  const cacheDir = path.join(rod, "cache");
  const outDir = path.join(rod, "out");
  const metaDir = path.join(rod, "meta");
  await mkdir(cacheDir);
  await writeFile(path.join(cacheDir, "123.jpg"), JPEG);
  await writeFile(
    path.join(cacheDir, "manifest.json"),
    JSON.stringify({
      brugernavn: "merveholck",
      foelgere: 42,
      opslag: [{
        id: "123",
        link: "https://www.instagram.com/p/abc/",
        tekst: "Gemt opslag",
        alt: "Gemt",
        type: "billede",
        dato: "2026-12-01T00:00:00.000Z",
        fil: "123.jpg",
      }],
    }),
  );

  const manifest = await forberedInstagram({
    feedUrl: "http://127.0.0.1:9/nej",
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
    cacheDir,
    outDir,
    metaDir,
  });

  assert.equal(manifest.foelgere, 42);
  assert.equal(manifest.opslag.length, 1);
  assert.equal(manifest.opslag[0].tekst, "Gemt opslag");
  assert.match(manifest.opslag[0].src, /^\/instagram\/123-/);
  const webp = await readFile(path.join(outDir, path.basename(manifest.opslag[0].src)));
  assert.equal(webp.toString("ascii", 0, 4), "RIFF");
});

test("forberedInstagram bruger Instagram-CDN når Behold svarer 403", async () => {
  const rod = await mkdtemp(path.join(tmpdir(), "ig-"));
  const manifest = await forberedInstagram({
    feedUrl: "https://feeds.behold.so/test",
    fetchImpl: async (url) => {
      const u = String(url);
      if (u.includes("feeds.behold.so")) {
        return jsonSvar({ username: "merveholck", followersCount: 7, posts: [OPSLAG] });
      }
      if (u.includes("behold.pictures")) return billedeSvar(403, "no", "text/plain");
      if (u.includes("cdninstagram.com")) return billedeSvar(200);
      throw new Error(u);
    },
    cacheDir: path.join(rod, "tom-cache"),
    outDir: path.join(rod, "out"),
    metaDir: path.join(rod, "meta"),
  });
  assert.equal(manifest.foelgere, 7);
  assert.equal(manifest.opslag.length, 1);
  assert.equal(manifest.opslag[0].tekst, "Frisk kanelsnegl");
});

test("forberedInstagram falder tilbage til gemt kopi for det enkelte opslag", async () => {
  const rod = await mkdtemp(path.join(tmpdir(), "ig-"));
  const cacheDir = path.join(rod, "cache");
  await mkdir(cacheDir);
  await writeFile(path.join(cacheDir, "123.jpg"), JPEG);
  await writeFile(
    path.join(cacheDir, "manifest.json"),
    JSON.stringify({
      brugernavn: "merveholck",
      foelgere: 1,
      opslag: [{
        id: "123",
        link: "https://www.instagram.com/p/abc/",
        tekst: "Gammel tekst",
        alt: "Gammel",
        type: "billede",
        dato: null,
        fil: "123.jpg",
      }],
    }),
  );

  const manifest = await forberedInstagram({
    fetchImpl: async (url) => {
      const u = String(url);
      if (u.includes("feeds.behold.so")) {
        return jsonSvar({
          username: "merveholck",
          followersCount: 99,
          posts: [{ ...OPSLAG, prunedCaption: "Ny billedtekst fra feedet" }],
        });
      }
      return billedeSvar(403, "no", "text/plain");
    },
    cacheDir,
    outDir: path.join(rod, "out"),
    metaDir: path.join(rod, "meta"),
  });

  assert.equal(manifest.foelgere, 99);
  assert.equal(manifest.opslag[0].tekst, "Ny billedtekst fra feedet");
  assert.equal(manifest.opslag.length, 1);
});

test("forberedInstagram kaster ikke når både feed og cache mangler", async () => {
  const rod = await mkdtemp(path.join(tmpdir(), "ig-"));
  const manifest = await forberedInstagram({
    fetchImpl: async () => {
      throw new Error("nede");
    },
    cacheDir: path.join(rod, "ingen"),
    outDir: path.join(rod, "out"),
    metaDir: path.join(rod, "meta"),
  });
  assert.deepEqual(manifest.opslag, []);
  const laest = await hentInstagram(6, { metaDir: path.join(rod, "meta") });
  assert.equal(laest.opslag.length, 0);
  assert.equal(laest.brugernavn, "merveholck");
});
