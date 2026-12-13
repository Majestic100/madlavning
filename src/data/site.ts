export const SITE = {
  navn: "Merve",
  titel: "Merve: opskrifter på bagværk, kager og pizza der virker",
  beskrivelse:
    "Gennemtestede opskrifter på bagværk, kager, desserter, snacks og pizza. Alt er skrevet i gram og uden reklamestøj.",
  slogan: "Opskrifter der virker. Også første gang.",
} as const;

/**
 * Kontaktformularen sendes via Web3Forms (web3forms.com) til e-mailen nedenfor.
 * Nøglen er ikke hemmelig; den står i sidens HTML og kan kun sende til den e-mail,
 * den blev oprettet til. Er nøglen tom, vises kun et mail-link i stedet for formularen.
 */
export const KONTAKT = {
  email: "kontakt@merveholck.dk",
  web3formsNoegle: "",
} as const;

/**
 * Google Analytics 4. Målingen indlæses først, når den besøgende har sagt ja i
 * cookiebanneret (src/components/Cookiebanner.astro). Tom streng = ingen måling og intet banner.
 */
export const STATISTIK = {
  gaMaaleId: "G-FSJEY08QB1",
} as const;
