# Merve — madblog

Statisk madblog bygget med [Astro](https://astro.build): opskrifter på bagværk, kager,
desserter, snacks og pizza. Udgives automatisk via GitHub Pages.

**Designet efter `madsite-spec.md`-principperne:** hurtig, ren opskriftsside uden
reklamestøj, alt indhold gratis, personligt brand synligt på hver side, og fuld Recipe/BreadcrumbList/FAQ JSON-LD til Google.

## Kom i gang lokalt

```bash
npm install
npm run dev        # udviklingsserver på http://localhost:4321
npm test           # unit-tests af mængde- og tidsformatering
npm run build      # produktion → dist/
```

## Udgivelse

Hvert push til `main` bygger og udgiver via GitHub Actions (`.github/workflows/deploy.yml`).
Siden ligger på **https://merveholck.dk/** (apex, uden www). `www.merveholck.dk` sender videre til apex; det klarer GitHub Pages.

`public/CNAME` indeholder `merveholck.dk`. Workflowet læser filen og bygger med
`https://merveholck.dk` og base `/`, så kanoniske URL'er, sitemap og deling peger på domæneroden.
Uden filen falder buildet tilbage til `https://<bruger>.github.io/<repo>/`.

DNS og Pages-domænet er sat uden for repoet: A-records på apex, og www som CNAME til `<bruger>.github.io`.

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

## Populære opskrifter på forsiden

Karussellen øverst på forsiden viser opskrifterne i `src/data/forside.ts`, i den rækkefølge
de står der. Skriv opskriftens filnavn uden `.md`, fx `"gifler"`. "Nyeste opskrifter" viser
altid de 8 senest udgivne opskrifter, uanset hvad der står i karussellen.

## Instagram-sektionen på forsiden

Sektionen viser Merves 6 seneste opslag og opdaterer sig selv. Den henter dem fra et gratis
feed hos [Behold](https://behold.so), når siden bygges (`src/lib/instagram.ts`).

- Billederne hentes under byggeriet og lægges på siden som webp. Besøgende henter
  intet fra Instagram eller Behold, så der sættes ingen cookies, og siden forbliver hurtig.
- Reels og karruseller får et lille ikon i hjørnet. Alle opslag linker til Instagram.
- Siden bygges om hver 3. time (`schedule` i `.github/workflows/deploy.yml`), så nye opslag
  og antal følgere kommer med inden for et par timer. Vil du se et nyt opslag med det samme: Actions → "Byg og udgiv" →
  "Run workflow".
- Behold-billeder kan svare 403 (det skete i det planlagte build 11. dec 2026, og Astro
  stoppede buildet). Buildet prøver så opslagets billed-URL fra Instagram og til sidst de
  gemte kopier i `src/data/instagram-cache/`. Er feedet også nede, bruges samme kopi.
  Der logges en advarsel, og buildet fortsætter. Sektionen bliver stående; mangler alt,
  vises kun "Følg med".
- `npm run instagram-cache` opdaterer den gemte kopi, når du vil have en nyere reserve.
- Feedet styres på behold.so. Laves det om, skal `BEHOLD_FEED_URL` i `src/lib/instagram.ts`
  opdateres.
- GitHub sætter natlige kørsler på pause, hvis der ikke har været aktivitet i repoet i 60 dage.
  Så kommer der en mail fra GitHub, og den kan slås til igen under Actions.

## Feedback-værktøj (noter til Claude)

Tilføj `?feedback` til en adresse, fx `https://merveholck.dk/?feedback`. Så kommer en lille
værktøjslinje nederst til højre, og den bliver ved på tværs af sider, indtil du trykker ×
(eller åbner en side med `?feedback=fra`).

1. Tryk **✎ Vælg** og klik på det element, det handler om. Links og knapper reagerer ikke, mens du vælger.
2. Brug **↑ Større** / **↓ Mindre** (eller Alt+pil op/ned), hvis det er hele kortet og ikke bare titlen.
3. Skriv noten og gem (⌘/Ctrl+Enter). Noten får en rød nummerpin på siden.
4. Saml noter på så mange sider, du vil. Tryk **Kopiér** og indsæt teksten i chatten med Claude.

Hver note kommer med side, element og tekst, placering ("`li.kort` nr. 2 af 8 i `ul.kort-net`,
nr. 2 fra venstre i sin række"), nærmeste overskrift, CSS-selector og viewport-størrelse.
Noterne ligger kun i din egen browser (localStorage). Almindelige besøgende henter ikke
`public/feedback.js`; kun et par hundrede bytes loader-kode i `Layout.astro`.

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
  sider (`redirects` i `astro.config.mjs`). Det er vigtigt, når merveholck.dk flyttes hertil,
  så Google-placeringer og delte links bliver ved med at virke.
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
- **Kontakt-e-mail:** Indsæt på `src/pages/kontakt.astro`, når den er klar.

## Kvalitetskrav (håndhæves af CI)

Hver pull request kører tests + Lighthouse og fejler under:
Performance 90 · Accessibility 95 · SEO 100. Målt ved denne version: 99 / 100 / 100 / 100.

## Struktur

```
src/
├── content/opskrifter/   ← opskrifterne (én .md-fil pr. opskrift)
├── assets/opskrifter/    ← opskriftsfotos (matcher filnavne)
├── data/                 ← sitetekster, forfattere, kategoritekster/FAQ
├── components/           ← byggeklodser (kort, header, footer …)
├── components/sider/     ← opskriftsside- og kategoriside-templates
├── pages/                ← ruter (forside, søgning, RSS, sitemap …)
├── scripts/              ← klient-JS (skalering, filtre, søgning, cooking mode)
└── lib/                  ← delt logik (mængder, tid, JSON-LD) + tests i tests/
```

## Statistik (Google Analytics)

Siden måler besøg med Google Analytics 4 (måle-id i `STATISTIK` i `src/data/site.ts`).
Målingen indlæses først, når den besøgende trykker "Ja tak" i cookiebanneret
(`src/components/Cookiebanner.astro` og `src/scripts/samtykke.ts`). Valget gemmes i browseren,
og "Cookie-indstillinger" i footeren åbner banneret igen. Sættes måle-id'et til en tom streng,
forsvinder både måling og banner. Husk at rette privatlivspolitikken, hvis målingen ændres.
