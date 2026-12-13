/* Cookiesamtykke til Google Analytics.
   Intet fra Google indlæses, før den besøgende har trykket "Ja tak". Valget gemmes i
   localStorage, og knappen "Cookie-indstillinger" i footeren åbner banneret igen. */

declare global {
  interface Window { dataLayer: unknown[]; gtag?: (...args: unknown[]) => void; }
}

const NOEGLE = "merve-cookiesamtykke";
const banner = document.querySelector<HTMLElement>("#cookiebanner");
const maaleId = banner?.dataset.gaId ?? "";

const hentValg = (): string | null => {
  try { return localStorage.getItem(NOEGLE); } catch { return null; }
};
const gemValg = (v: "ja" | "nej") => {
  try { localStorage.setItem(NOEGLE, v); } catch { /* privat tilstand: valget gælder kun denne side */ }
};

let indlaest = false;
function startMaaling() {
  if (indlaest || !maaleId) return;
  indlaest = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  window.gtag("config", maaleId);
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(maaleId)}`;
  document.head.append(s);
}

/* Fjerner Google Analytics' cookies (_ga, _ga_XXXX), når et ja trækkes tilbage. */
function sletGaCookies() {
  const navne = document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter((n) => n.startsWith("_ga"));
  const dele = location.hostname.split(".");
  const domaener = ["", location.hostname, ...dele.map((_, i) => "." + dele.slice(i).join(".")).slice(0, -1)];
  for (const navn of navne) {
    for (const d of domaener) {
      document.cookie = `${navn}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ""}`;
    }
  }
}

if (banner && maaleId) {
  const valg = hentValg();
  if (valg === "ja") startMaaling();
  else if (valg !== "nej") banner.hidden = false;

  for (const knap of banner.querySelectorAll<HTMLButtonElement>("[data-samtykke]")) {
    knap.addEventListener("click", () => {
      const nyt = knap.dataset.samtykke === "ja" ? "ja" : "nej";
      const foer = hentValg();
      gemValg(nyt);
      banner.hidden = true;
      if (nyt === "ja") startMaaling();
      else if (foer === "ja" || indlaest) { sletGaCookies(); location.reload(); }
    });
  }

  for (const knap of document.querySelectorAll<HTMLButtonElement>("[data-cookie-indstillinger]")) {
    knap.hidden = false;
    knap.addEventListener("click", () => {
      banner.hidden = false;
      banner.querySelector<HTMLButtonElement>("[data-samtykke]")?.focus();
    });
  }
}

export {};
