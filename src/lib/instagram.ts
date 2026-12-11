/**
 * Instagram-sektionen på forsiden.
 *
 * Hentningen ligger i instagram-hent.mjs: Behold-feedet, og hvis billed-CDN'en
 * svarer 403, Instagrams egen billed-URL og til sidst src/data/instagram-cache.
 * Et dødt feed eller et 403 må ikke vælte buildet.
 */
export { BEHOLD_FEED_URL, hentInstagram, uddrag } from "./instagram-hent.mjs";
export type { InstagramFeed, InstagramKilde, InstagramOpslag } from "./instagram-hent.mjs";
