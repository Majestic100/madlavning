# Merve — madblog

Statisk madblog bygget med [Astro](https://astro.build): opskrifter på bagværk, kager,
desserter, snacks og pizza plus bagetips-guides. Udgives automatisk via GitHub Pages.

**Designet efter `madsite-spec.md`-principperne:** hurtig, ren opskriftsside uden
reklamestøj, alt indhold gratis, personligt brand synligt på hver side, og fuld Recipe/BreadcrumbList/FAQ JSON-LD til Google.

## Kom i gang lokalt

```bash
npm install
npm run dev        # udviklingsserver på http://localhost:4321
npm test           # unit-tests af mængde- og tidsformatering
npm run build      # produktion → dist/
```

## Sådan udgiver du

Sitet udgives på **[https://merveholck.dk](https://merveholck.dk)** via GitHub Pages.
Workflowet `.github/workflows/deploy.yml` bygger ved push til `main`, hver 3. time og når det startes manuelt.

Apex-domænet er den kanoniske adresse. `www.merveholck.dk` peger på GitHub Pages og videresendes til apex. `public/CNAME` indeholder derfor `merveholck.dk`. Workflowet ser filen og bygger med `https://merveholck.dk` og base `/`, så kanoniske links, sitemap, RSS og de gamle adresser lander på roden af domænet.

DNS peger allerede rigtigt: A-records for apex til GitHub Pages, og `www` som CNAME til `<brugernavn>.github.io`. Under **Settings → Pages** er custom domain `merveholck.dk` med *Enforce HTTPS*, og source er **GitHub Actions**.

## Sådan tilføjer du en opskrift

Opret en fil i `src/content/opskrifter/`, fx `citronmaane.md`. Filnavnet bliver URL'en
(`/opskrifter/citronmaane/`). Brug kun `a-z`, tal og bindestreger (æ→ae, ø→oe, å→aa).

Læg et **foto** i `src/assets/opskrifter/` med samme navn (`citronmaane.jpg`) —
4:3-format og mindst 1600 px bredt. Findes der ikke et foto, kan `npm run billeder`
generere et midlertidigt pladsholderbillede.

Skabelon (alle felter valideres ved build — mangler noget, fejler buildet med en forklaring):

```yaml
---
title: "Citronmåne med marcipan"
metaDescription: "Beskrivelse til Google, 50-155 tegn."
excerpt: "1-2 sætninger til opskriftskort og deling."
publishedAt: 2026-09-01
image:
  src: ../../assets/opskrifter/citronmaane.jpg
  alt: "Beskriv billedet til skærmlæsere og Google"
ekstraBilleder:        # valgfrit: flere billeder i et galleri øverst på opskriften
  - src: ../../assets/opskrifter/citronmaane-2.jpg
    alt: "Beskriv billede nr. 2"
video: null            # evt. YouTube-ID (de 11 tegn efter watch?v=)
instagram: null        # evt. link til Instagram-opslag med fremgangsmåden
prepTime: 30           # minutter, aktivt arbejde
cookTime: 35           # minutter i ovn/på blus
waitTime: 0            # hæve-/hvile-/køletid i minutter
servings: 12
servingsUnit: "stykker"
category: kager        # bagvaerk | desserter | kager | snacks | pizza
subcategory: cookies   # valgfri, se UNDERKATEGORIER i src/lib/kategorier.ts (fx brioche, surdej, pandekager)
diet: []               # vegetarisk | vegansk | glutenfri
keywords: [citronmåne, marcipan]
storage: "Holder 3 dage i lufttæt dåse."
freezable: true
seasonal: false        # true = vises først i karussellen øverst på forsiden
ingredients:
  - group: "Dej"       # group kan være null, hvis der kun er én gruppe
    items:
      - { amount: 200, unit: "g", name: "smør", note: "blødt" }
      - { amount: 2, unit: "stk", name: "æg" }
      - { amount: null, unit: null, name: "flagesalt" }   # "efter smag"
instructions:
  - group: null
    steps:
      - text: "Første trin …"
      - text: "Andet trin …"
tips:
  - "Det bedste råd til opskriften."
related: [gulerodskage]   # filnavne på beslægtede opskrifter (uden .md)
---

Din personlige intro i markdown — hvorfor betyder retten noget for dig?
```

**Vigtigt om mængder:** `amount` skal være et tal (brug `0.5`, ikke "½") og `unit` en af:
`g, kg, dl, ml, l, tsk, spsk, stk, fed, knivspids, bundt, dåse, kvist`.
Det er dét, der får portionsberegneren til at virke.

Bagetips-artikler fungerer på samme måde i `src/content/bagetips/` (enklere felter — se
de eksisterende filer).

## Instagram-sektionen på forsiden

Sektionen viser Merves 6 seneste opslag og opdaterer sig selv. Den henter dem fra et gratis
feed hos [Behold](https://behold.so), når siden bygges (`src/lib/instagram.ts`).

- Billederne hentes og komprimeres under byggeriet (`src/lib/instagram-hent.mjs`) og ligger på siden selv.
  Besøgende henter intet fra Instagram eller Behold, så der sættes ingen cookies, og siden forbliver hurtig.
- Reels og karruseller får et lille ikon i hjørnet. Alle opslag linker til Instagram.
- Siden bygges om hver 3. time (`schedule` i `.github/workflows/deploy.yml`), så nye opslag
  og antal følgere kommer med inden for et par timer. Vil du se et nyt opslag med det samme: Actions → "Byg og udgiv" →
  "Run workflow".
- Fejler feedet eller et billede (Behold nede, eller `behold.pictures` svarer 403), bruges den gemte kopi i
  `src/data/instagram-cache/`. Bygget fejler ikke, og der logges en advarsel. Mangler kopien også, vises kun
  "Følg med"-knappen. Kopien opdateres ikke af sig selv, så et almindeligt build ikke ændrer git.
- Feedet styres på behold.so. Laves det om, skal `BEHOLD_FEED_URL` i `src/lib/instagram-hent.mjs`
  opdateres.
- GitHub sætter natlige kørsler på pause, hvis der ikke har været aktivitet i repoet i 60 dage.
  Så kommer der en mail fra GitHub, og den kan slås til igen under Actions.

## Opskrifter fra den gamle merveholck.dk

De 21 opskrifter er hentet fra den gamle Webnode-side med tekst, ingredienser, trin og
originalbilleder. Merves egne tekster er bevaret ordret, og kun åbenlyse tastefejl er rettet.

- **Udledte felter:** Den gamle side havde ikke tider, portioner, kategori eller
  nøgleord. De er udledt af opskrifternes egen tekst, fx "Lad den hæve i 1 time". Hvor teksten
  ikke siger det, er det et skøn. Det gælder portioner for kanelsneglecookies, æblekage,
  granola, studenterbrød og cookie cups, samt tiden for surdejsbrødet. Ret dem i
  frontmatter, hvis de ikke passer.
- **Intervaller:** "550-575 g hvedemel" skrives som `amount: 550, amountMax: 575`. Begge tal
  skaleres med portionsvælgeren.
- **Gamle adresser:** `/l/<slug>/`, `/blog-opskrifter/` og `/om-mig/` sender videre til de nye
  sider (`redirects` i `astro.config.mjs`), så links fra den gamle side bliver ved med at virke på merveholck.dk.
- **Snurrer med smør** er nu med, hentet fra Instagram-opslaget med den fulde opskrift.

## Opskrifter fra Instagram

29 opskrifter er hentet fra captions på @merveholck, hvor hele opskriften stod i opslaget.
Hver fil har et `instagram:`-link til det oprindelige opslag.

- **Billeder:** Midlertidigt er reel-coverbilledet brugt (lav opløsning og ofte med tekst
  ovenpå). Skift dem ud med rigtige fotos i `src/assets/opskrifter/` med samme filnavn.
- **Udledte felter:** Tider, sæson og anledning er skøn ud fra opskriftens
  tekst. Portioner står kun i opslaget for nogle af dem. Ret i frontmatter.
- **Intro-tekster** er Merves caption-tekst, kortet ned og renset for emojis og
  "skriv i kommentarfeltet"-opfordringer.

## Ting, der venter på dig (TODO)

- **Fotos til Instagram-opskrifterne:** Udskift coverbillederne med rigtige fotos.
- **Udledte felter:** Tjek tider og portioner på de importerede opskrifter (se ovenfor).
- **Fotos til bagetips:** Billederne i `src/assets/bagetips/` er stadig pladsholdere.
- **Kontakt-e-mail:** Indsæt på `src/pages/kontakt.astro`, når den er klar.

## Kvalitetskrav (håndhæves af CI)

Hver pull request kører tests + Lighthouse og fejler under:
Performance 90 · Accessibility 95 · SEO 100. Målt ved denne version: 99 / 100 / 100 / 100.

## Struktur

```
src/
├── content/opskrifter/   ← opskrifterne (én .md-fil pr. opskrift)
├── content/bagetips/     ← guides/artikler
├── assets/opskrifter/    ← opskriftsfotos (matcher filnavne)
├── data/                 ← sitetekster, forfattere, kategoritekster/FAQ
├── components/           ← byggeklodser (kort, header, footer …)
├── components/sider/     ← opskriftsside- og kategoriside-templates
├── pages/                ← ruter (forside, søgning, RSS, sitemap …)
├── scripts/              ← klient-JS (skalering, filtre, søgning, cooking mode)
└── lib/                  ← delt logik (mængder, tid, JSON-LD) + tests i tests/
```
