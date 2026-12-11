// @ts-check
import { defineConfig, fontProviders } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { readdirSync } from "node:fs";
import { forberedInstagram } from "./src/lib/instagram-hent.mjs";

// Kanonisk adresse er apex https://merveholck.dk med base /.
// Workflowet sætter SITE_URL og BASE_PATH ud fra public/CNAME (merveholck.dk).
// Uden de variabler bygger `npm run build` til samme domæne.
const SITE = process.env.SITE_URL || "https://merveholck.dk";
const BASE = process.env.BASE_PATH || "/";

/** public/ skal være fyldt, før Vite kopierer den til dist. */
function instagramBilleder() {
  const forbered = () => forberedInstagram();
  return {
    name: "instagram-billeder",
    hooks: {
      "astro:build:start": forbered,
      "astro:server:start": forbered,
    },
  };
}

/** Interne links i markdown-indhold ("/opskrifter/…") skal respektere BASE_PATH. */
function rehypeBasePrefix() {
  const praefiks = BASE.replace(/\/$/, "");
  return (tree) => {
    if (!praefiks) return;
    const gaa = (node) => {
      if (node.type === "element" && node.tagName === "a") {
        const href = node.properties?.href;
        if (typeof href === "string" && href.startsWith("/") && !href.startsWith(praefiks + "/")) {
          node.properties.href = praefiks + href;
        }
      }
      node.children?.forEach(gaa);
    };
    gaa(tree);
  };
}

/**
 * Videresendelse fra den gamle Webnode-side (merveholck.dk), så links og
 * Google-placeringer virker, når domænet peger hertil. Opskrifterne har
 * samme slug som før, så /l/<slug>/ sendes til /opskrifter/<slug>/.
 */
const B = BASE.replace(/\/$/, ""); // Astro præfikser ikke selv målet med base
const GAMLE_ADRESSER = {
  "/blog-opskrifter": `${B}/opskrifter/`,
  "/om-mig": `${B}/om/`,
  // Opskrifter, der hedder noget andet her end på den gamle side
  "/l/havresnack": `${B}/opskrifter/havre-peanut-snickers/`,
  "/l/kanelgifler": `${B}/opskrifter/gifler/`,
  // Bagetips er fjernet; gamle links sendes til opskriftsoversigten
  "/bagetips": `${B}/opskrifter/`,
  "/bagetips/gaer-guide": `${B}/opskrifter/`,
  "/bagetips/derfor-skal-dejen-aeltes": `${B}/opskrifter/`,
  "/bagetips/din-ovn-lyver": `${B}/opskrifter/`,
  ...Object.fromEntries(
    readdirSync(new URL("./src/content/opskrifter", import.meta.url))
      .filter((f) => f.endsWith(".md"))
      .map((f) => f.replace(/\.md$/, ""))
      .map((slug) => [`/l/${slug}`, `${B}/opskrifter/${slug}/`]),
  ),
};

export default defineConfig({
  redirects: GAMLE_ADRESSER,
  site: SITE,
  base: BASE,
  trailingSlash: "ignore",
  integrations: [instagramBilleder(), sitemap({ filter: (side) => !side.includes("/kontakt/tak/") })],
  // Gotham ligger lokalt (src/assets/fonts) som woff2, beskåret til latinske tegn.
  // Medium dækker 500–650 og Bold 651–900, så de eksisterende vægte i CSS rammer rigtigt.
  // Astro laver selv en metrik-tilpasset reservefont, så teksten ikke hopper, når Gotham loader.
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Gotham",
      cssVariable: "--font-gotham",
      fallbacks: ["Helvetica Neue", "Arial", "sans-serif"],
      display: "swap",
      options: {
        variants: [
          { src: ["./src/assets/fonts/gotham-book.woff2"], weight: "400", style: "normal" },
          { src: ["./src/assets/fonts/gotham-medium.woff2"], weight: "500 650", style: "normal" },
          { src: ["./src/assets/fonts/gotham-bold.woff2"], weight: "651 900", style: "normal" },
          { src: ["./src/assets/fonts/gotham-bold-italic.woff2"], weight: "651 900", style: "italic" },
        ],
      },
    },
  ],
  image: {
    // Placeholder-billederne er genereret lokalt; rigtige fotos behandles på samme måde.
    // Instagram-billeder hentes i instagram-hent.mjs og lægges i public/instagram,
    // så et 403 fra Behold ikke går gennem Astros fjern-billeder (det fejler buildet).
    responsiveStyles: true,
  },
  build: {
    inlineStylesheets: "auto",
  },
  markdown: {
    rehypePlugins: [rehypeBasePrefix],
  },
});
