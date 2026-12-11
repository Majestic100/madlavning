import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { describe, test } from "node:test";
import { billedKandidater, forberedInstagram, uddrag } from "../src/lib/instagram-hent.mjs";

test("uddrag fjerner emoji og afkorter ved et ord", () => {
  assert.equal(uddrag("  \nHej fra køkkenet\nanden linje"), "Hej fra køkkenet");
  assert.equal(uddrag("😍 Havregrynskugler er bedst"), "Havregrynskugler er bedst");
  const lang = "Denne billedtekst er med vilje lang nok til at skulle klippes et sted midt i en sætning uden at ramme et halvt ord.";
  const kort = uddrag(lang, 90);
  assert.ok(kort.endsWith("…"));
  assert.ok(kort.length < lang.length);
});

test("billedKandidater springer videofilen over og beholder thumbnail", () => {
  const urls = billedKandidater({
    mediaType: "VIDEO",
    mediaUrl: "https://cdninstagram.com/video.mp4",
    sizes: { medium: { mediaUrl: "https://behold.pictures/a.jpg?class=originalMedium" } },
  });
  assert.deepEqual(urls, ["https://behold.pictures/a.jpg?class=originalMedium"]);
});

describe("forbered falder tilbage uden at kaste", { concurrency: 1 }, () => {
  test("når feedet ikke kan hentes", async () => {
    const feed = await forberedInstagram({ feedUrl: "http://127.0.0.1:9/feed" });
    assert.equal(typeof feed.brugernavn, "string");
    assert.ok(Array.isArray(feed.opslag));
    assert.ok(feed.opslag.length > 0, "den gemte kopi skal bruges når feedet er nede");
  });

  test("når behold.pictures svarer 403", async () => {
    const server = createServer((req, res) => {
      const port = server.address().port;
      if (req.url.startsWith("/feed")) {
        const billede = `http://127.0.0.1:${port}/img.jpg`;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({
          username: "merveholck",
          followersCount: 1,
          posts: [{
            id: "ikke-i-cache",
            permalink: "https://www.instagram.com/p/test/",
            timestamp: "2026-12-01T00:00:00+0000",
            mediaType: "IMAGE",
            caption: "Testopslag",
            mediaUrl: billede,
            sizes: { medium: { mediaUrl: billede, width: 10, height: 10 } },
          }],
        }));
        return;
      }
      res.writeHead(403, { "content-type": "text/plain" });
      res.end("nej");
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const port = server.address().port;
      const feed = await forberedInstagram({ feedUrl: `http://127.0.0.1:${port}/feed` });
      assert.ok(feed.opslag.length > 0);
      assert.ok(feed.opslag.every((o) => o.id !== "ikke-i-cache"));
      assert.equal(feed.foelgere, 1);
      assert.ok(feed.opslag.every((o) => o.billede.startsWith("/instagram/") && o.billede.endsWith(".webp")));
    } finally {
      server.close();
    }
  });
});
