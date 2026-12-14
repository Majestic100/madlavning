/*
 * Feedback-værktøj til at give Claude præcise noter om siden.
 *
 * Slå til med ?feedback i adressen (huskes i localStorage, også på tværs af sider).
 * Klik "Vælg", klik på et element, skriv en note. "Kopiér" lægger alle noter i
 * udklipsholderen som markdown med selector, position ("kort 2 af 8"), nærmeste
 * overskrift og viewport. Indsæt det i chatten.
 *
 * Indlæses kun, når værktøjet er slået til (se loaderen nederst i Layout.astro),
 * så almindelige besøgende henter intet. Ingen afhængigheder, ingen server.
 */
(() => {
  if (window.__feedback) return;
  window.__feedback = true;

  const FLAG = "feedback-til";
  const NOEGLE = "feedback-noter";

  const param = new URLSearchParams(location.search).get("feedback");
  if (param === "fra" || param === "0") {
    localStorage.removeItem(FLAG);
    return;
  }
  localStorage.setItem(FLAG, "1");

  /* ---------- Data ---------- */

  const hent = () => {
    try {
      return JSON.parse(localStorage.getItem(NOEGLE) || "[]");
    } catch {
      return [];
    }
  };
  const gem = (noter) => localStorage.setItem(NOEGLE, JSON.stringify(noter));
  let noter = hent();
  const sideSti = () => location.pathname;

  /* ---------- Beskrivelse af et element ---------- */

  const STOEJ = /^(astro-|is-|har-|data-)|[:[\]]/;
  const klasser = (el) => Array.from(el.classList).filter((k) => !STOEJ.test(k)).slice(0, 2);
  const kort = (el) => el.tagName.toLowerCase() + klasser(el).map((k) => "." + CSS.escape(k)).join("");
  const unik = (s) => {
    try {
      return document.querySelectorAll(s).length === 1;
    } catch {
      return false;
    }
  };

  function selektor(el) {
    const dele = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) {
      if (n.id && unik("#" + CSS.escape(n.id))) {
        dele.unshift("#" + CSS.escape(n.id));
        break;
      }
      let del = kort(n);
      const foraelder = n.parentElement;
      if (foraelder) {
        const ens = Array.from(foraelder.children).filter((s) => s.matches(del));
        if (ens.length > 1) {
          const sammeTag = Array.from(foraelder.children).filter((s) => s.tagName === n.tagName);
          del += `:nth-of-type(${sammeTag.indexOf(n) + 1})`;
        }
      }
      dele.unshift(del);
      if (unik(dele.join(" > "))) break;
    }
    return dele.join(" > ");
  }

  const tekst = (el, max = 90) => {
    const t = (el.getAttribute("aria-label") || el.alt || el.innerText || el.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
    return t.length > max ? t.slice(0, max - 1) + "…" : t;
  };

  /** "li.kort nr. 2 af 8 i ul.grid": det der svarer til "det andet kort fra venstre". */
  function placering(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const foraelder = n.parentElement;
      if (!foraelder) break;
      const s = kort(n);
      const ens = Array.from(foraelder.children).filter((x) => x.tagName === n.tagName && kort(x) === s);
      if (ens.length > 1) {
        const r = n.getBoundingClientRect();
        const raekke = ens.filter((x) => Math.abs(x.getBoundingClientRect().top - r.top) < 4);
        let txt = `\`${s}\` nr. ${ens.indexOf(n) + 1} af ${ens.length} i \`${kort(foraelder)}\``;
        if (raekke.length > 1 && raekke.length < ens.length) {
          txt += ` (nr. ${raekke.indexOf(n) + 1} fra venstre i sin række)`;
        }
        return txt;
      }
    }
    return null;
  }

  /** Nærmeste h1/h2 før elementet (h3 springes over: det er typisk titler i kort). */
  function overskrift(el) {
    let fundet = null;
    for (const h of document.querySelectorAll("h1, h2")) {
      if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) fundet = h;
      else break;
    }
    return fundet ? `${fundet.tagName.toLowerCase()} "${tekst(fundet, 60)}"` : null;
  }

  function beskriv(el) {
    const r = el.getBoundingClientRect();
    return {
      side: sideSti(),
      selektor: selektor(el),
      element: `<${kort(el)}>`,
      tekst: tekst(el),
      placering: placering(el),
      overskrift: overskrift(el),
      stoerrelse: `${Math.round(r.width)}×${Math.round(r.height)}`,
      viewport: `${innerWidth}×${innerHeight}`,
    };
  }

  /* ---------- Markdown til Claude ---------- */

  function markdown() {
    const linjer = [`# Feedback på ${location.host} (${noter.length} ${noter.length === 1 ? "note" : "noter"})`, ""];
    noter.forEach((n, i) => {
      linjer.push(`## ${i + 1}. ${n.side}`);
      linjer.push(`- Element: \`${n.element}\`${n.tekst ? ` med teksten "${n.tekst}"` : ""}`);
      if (n.placering) linjer.push(`- Placering: ${n.placering}`);
      if (n.overskrift) linjer.push(`- Under: ${n.overskrift}`);
      linjer.push(`- Selector: \`${n.selektor}\``);
      linjer.push(`- Størrelse: ${n.stoerrelse} px, viewport ${n.viewport}`);
      linjer.push("", n.note.trim().replace(/^/gm, "> "), "");
    });
    return linjer.join("\n");
  }

  async function kopier(txt) {
    try {
      await navigator.clipboard.writeText(txt);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = txt;
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }
  }

  /* ---------- UI (i shadow DOM, så sidens CSS ikke rører det) ---------- */

  const vaert = document.createElement("div");
  vaert.setAttribute("data-feedback-ui", "");
  const rod = vaert.attachShadow({ mode: "open" });
  rod.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; font: 13px/1.4 system-ui, -apple-system, sans-serif; }
  .ramme { position: fixed; pointer-events: none; z-index: 2147483646; border: 2px solid #e5484d;
    background: rgba(229,72,77,.08); border-radius: 3px; display: none; }
  .etiket { position: absolute; left: -2px; bottom: 100%; background: #e5484d; color: #fff; padding: 1px 6px;
    border-radius: 3px 3px 0 0; white-space: nowrap; font-size: 11px; max-width: 80vw; overflow: hidden; text-overflow: ellipsis; }
  .ramme.under .etiket { bottom: auto; top: 100%; border-radius: 0 0 3px 3px; }
  .bar { position: fixed; right: 12px; bottom: 12px; z-index: 2147483647; display: flex; gap: 4px; align-items: center;
    background: #18181b; color: #fafafa; padding: 6px; border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.3); }
  button { all: unset; cursor: pointer; padding: 6px 10px; border-radius: 6px; color: inherit; white-space: nowrap; }
  button:hover { background: #3f3f46; }
  button:focus-visible { outline: 2px solid #60a5fa; }
  button.aktiv { background: #e5484d; color: #fff; }
  button.primaer { background: #fafafa; color: #18181b; }
  button[disabled] { opacity: .4; cursor: default; }
  button[disabled]:hover { background: none; }
  button.primaer[disabled]:hover { background: #fafafa; }
  .tal { min-width: 18px; text-align: center; background: #3f3f46; border-radius: 9px; padding: 0 6px; font-size: 12px; }
  .pop { position: fixed; z-index: 2147483647; width: min(340px, calc(100vw - 24px)); background: #fff; color: #18181b;
    border-radius: 10px; box-shadow: 0 10px 40px rgba(0,0,0,.3); padding: 10px; display: none; }
  .pop .info { font-size: 12px; color: #52525b; margin-bottom: 6px; word-break: break-word; }
  .pop code { font-family: ui-monospace, monospace; font-size: 11.5px; background: #f4f4f5; padding: 0 3px; border-radius: 3px; }
  textarea { width: 100%; min-height: 80px; resize: vertical; border: 1px solid #d4d4d8; border-radius: 6px; padding: 6px;
    color: #18181b; background: #fff; }
  textarea:focus { outline: 2px solid #60a5fa; border-color: transparent; }
  .knapper { display: flex; gap: 4px; margin-top: 6px; align-items: center; }
  .knapper .fyld { flex: 1; }
  .pop button { padding: 5px 9px; }
  .pop button:hover { background: #f4f4f5; }
  .pop button.primaer { background: #18181b; color: #fff; }
  .pin { position: fixed; z-index: 2147483645; width: 20px; height: 20px; border-radius: 50%; background: #e5484d; color: #fff;
    font-size: 11px; font-weight: 700; display: grid; place-items: center; pointer-events: auto; cursor: pointer;
    box-shadow: 0 1px 4px rgba(0,0,0,.4); transform: translate(-50%, -50%); }
  .liste { position: fixed; right: 12px; bottom: 64px; z-index: 2147483647; width: min(380px, calc(100vw - 24px));
    max-height: 60vh; overflow: auto; background: #fff; color: #18181b; border-radius: 10px; box-shadow: 0 10px 40px rgba(0,0,0,.3);
    padding: 6px; display: none; }
  .liste .punkt { display: flex; gap: 6px; padding: 6px; border-radius: 6px; align-items: flex-start; }
  .liste .punkt:hover { background: #f4f4f5; }
  .liste .nr { color: #e5484d; font-weight: 700; }
  .liste .tekst { flex: 1; min-width: 0; }
  .liste .side { font-size: 11px; color: #71717a; }
  .liste a { color: inherit; }
  .liste .tom { padding: 8px; color: #71717a; }
  .besked { position: fixed; right: 12px; bottom: 64px; z-index: 2147483647; background: #18181b; color: #fff;
    padding: 8px 12px; border-radius: 8px; display: none; }
</style>
<div class="ramme"><span class="etiket"></span></div>
<div class="pins"></div>
<div class="pop" role="dialog" aria-label="Note til elementet">
  <div class="info"></div>
  <textarea placeholder="Hvad skal ændres? (⌘/Ctrl+Enter gemmer)"></textarea>
  <div class="knapper">
    <button data-h="op" title="Vælg forælder-elementet (pil op)">↑ Større</button>
    <button data-h="ned" title="Tilbage til det mindre element (pil ned)">↓ Mindre</button>
    <span class="fyld"></span>
    <button data-h="annuller">Annullér</button>
    <button data-h="gem" class="primaer">Gem</button>
  </div>
</div>
<div class="liste"></div>
<div class="besked" role="status"></div>
<div class="bar">
  <button data-h="vaelg" title="Vælg et element (Esc afbryder)">✎ Vælg</button>
  <button data-h="liste" title="Vis noter"><span class="tal">0</span></button>
  <button data-h="kopier" class="primaer" title="Kopiér alle noter som markdown til Claude">Kopiér</button>
  <button data-h="ryd" title="Slet alle noter">Ryd</button>
  <button data-h="luk" title="Slå feedback fra (?feedback igen for at slå til)">×</button>
</div>`;
  document.body.appendChild(vaert);

  const $ = (s) => rod.querySelector(s);
  const ramme = $(".ramme");
  const etiket = $(".etiket");
  const pop = $(".pop");
  const info = $(".info");
  const felt = $("textarea");
  const liste = $(".liste");
  const pins = $(".pins");
  const besked = $(".besked");
  const vaelgKnap = $('[data-h="vaelg"]');

  let vaelger = false;
  let svaever = null;
  let valgt = null;
  let historik = [];
  let redigerer = -1;

  const vis = (txt) => {
    besked.textContent = txt;
    besked.style.display = "block";
    clearTimeout(vis.t);
    vis.t = setTimeout(() => (besked.style.display = "none"), 2200);
  };

  function tegnRamme(el, label) {
    if (!el) {
      ramme.style.display = "none";
      return;
    }
    const r = el.getBoundingClientRect();
    Object.assign(ramme.style, {
      display: "block",
      left: r.left - 2 + "px",
      top: r.top - 2 + "px",
      width: r.width + 4 + "px",
      height: r.height + 4 + "px",
    });
    ramme.classList.toggle("under", r.top < 24);
    etiket.textContent = label ?? `${kort(el)}  ${Math.round(r.width)}×${Math.round(r.height)}`;
  }

  /* --- Vælg-tilstand --- */

  const erUI = (e) => e.composedPath().includes(vaert);

  function startVaelg() {
    lukPop();
    liste.style.display = "none";
    vaelger = true;
    vaelgKnap.classList.add("aktiv");
    document.documentElement.style.cursor = "crosshair";
  }
  function stopVaelg() {
    vaelger = false;
    svaever = null;
    vaelgKnap.classList.remove("aktiv");
    document.documentElement.style.cursor = "";
    if (!valgt) tegnRamme(null);
  }

  addEventListener(
    "pointermove",
    (e) => {
      if (!vaelger || erUI(e)) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (el && el !== svaever && el !== vaert) {
        svaever = el;
        tegnRamme(el);
      }
    },
    true,
  );

  const blokér = (e) => {
    if (!vaelger || erUI(e)) return;
    e.preventDefault();
    e.stopPropagation();
  };
  for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
    addEventListener(t, blokér, { capture: true, passive: false });
  }
  addEventListener(
    "click",
    (e) => {
      if (!vaelger || erUI(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const el = document.elementFromPoint(e.clientX, e.clientY) || e.target;
      if (!el || el === vaert) return;
      stopVaelg();
      aabnPop(el);
    },
    true,
  );

  /* --- Note-popover --- */

  function aabnPop(el, indeks = -1) {
    valgt = el;
    redigerer = indeks;
    historik = [];
    felt.value = indeks >= 0 ? noter[indeks].note : felt.value;
    opdaterPop();
    pop.style.display = "block";
    placerPop();
    felt.focus();
  }

  function opdaterPop() {
    const d = beskriv(valgt);
    info.innerHTML = "";
    const linje = (txt, kode) => {
      const div = document.createElement("div");
      if (kode) {
        const c = document.createElement("code");
        c.textContent = kode;
        div.append(c, " " + txt);
      } else div.textContent = txt;
      info.append(div);
    };
    linje(d.tekst ? `"${d.tekst.slice(0, 60)}"` : "", d.element);
    if (d.placering) linje(d.placering.replace(/`/g, ""));
    tegnRamme(valgt);
    $('[data-h="op"]').disabled = !valgt.parentElement || valgt.parentElement === document.documentElement;
    $('[data-h="ned"]').disabled = historik.length === 0;
  }

  function placerPop() {
    if (!valgt) return;
    const r = valgt.getBoundingClientRect();
    const h = pop.offsetHeight;
    const w = pop.offsetWidth;
    let top = r.bottom + 8;
    if (top + h > innerHeight - 8) top = r.top - h - 8;
    if (top < 8) top = Math.min(innerHeight - h - 70, Math.max(8, r.top + 8));
    const left = Math.min(Math.max(8, r.left), innerWidth - w - 8);
    pop.style.top = top + "px";
    pop.style.left = left + "px";
  }

  function lukPop() {
    pop.style.display = "none";
    valgt = null;
    redigerer = -1;
    felt.value = "";
    tegnRamme(null);
  }

  function gemNote() {
    const note = felt.value.trim();
    if (!note || !valgt) {
      felt.focus();
      return;
    }
    const data = { ...beskriv(valgt), note, tid: new Date().toISOString() };
    if (redigerer >= 0) noter[redigerer] = data;
    else noter.push(data);
    gem(noter);
    lukPop();
    opdater();
  }

  felt.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      gemNote();
    } else if (e.key === "Escape") {
      e.preventDefault();
      lukPop();
    } else if (e.key === "ArrowUp" && e.altKey) {
      e.preventDefault();
      handling("op");
    } else if (e.key === "ArrowDown" && e.altKey) {
      e.preventDefault();
      handling("ned");
    }
  });

  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && vaelger) stopVaelg();
  });

  /* --- Pins og liste --- */

  function tegnPins() {
    pins.innerHTML = "";
    noter.forEach((n, i) => {
      if (n.side !== sideSti()) return;
      let el = null;
      try {
        el = document.querySelector(n.selektor);
      } catch {}
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const pin = document.createElement("div");
      pin.className = "pin";
      pin.textContent = String(i + 1);
      pin.title = n.note;
      pin.style.left = Math.max(10, r.left) + "px";
      pin.style.top = Math.max(10, r.top) + "px";
      pin.addEventListener("click", () => aabnPop(el, i));
      pins.append(pin);
    });
  }

  function tegnListe() {
    liste.innerHTML = "";
    if (!noter.length) {
      liste.innerHTML = '<div class="tom">Ingen noter endnu. Klik "✎ Vælg" og derefter på et element.</div>';
      return;
    }
    noter.forEach((n, i) => {
      const p = document.createElement("div");
      p.className = "punkt";
      const nr = document.createElement("span");
      nr.className = "nr";
      nr.textContent = i + 1 + ".";
      const t = document.createElement("div");
      t.className = "tekst";
      const side = document.createElement("div");
      side.className = "side";
      const a = document.createElement("a");
      a.href = n.side;
      a.textContent = n.side;
      side.append(a, ` · ${n.element}`);
      const note = document.createElement("div");
      note.textContent = n.note;
      t.append(note, side);
      const slet = document.createElement("button");
      slet.textContent = "✕";
      slet.title = "Slet note";
      slet.addEventListener("click", () => {
        noter.splice(i, 1);
        gem(noter);
        opdater();
      });
      p.append(nr, t, slet);
      liste.append(p);
    });
  }

  function opdater() {
    $(".tal").textContent = String(noter.length);
    $('[data-h="kopier"]').disabled = noter.length === 0;
    tegnPins();
    if (liste.style.display === "block") tegnListe();
  }

  /* --- Knapper --- */

  async function handling(h) {
    switch (h) {
      case "vaelg":
        vaelger ? stopVaelg() : startVaelg();
        break;
      case "op":
        if (valgt?.parentElement && valgt.parentElement !== document.documentElement) {
          historik.push(valgt);
          valgt = valgt.parentElement;
          opdaterPop();
          placerPop();
        }
        felt.focus();
        break;
      case "ned":
        if (historik.length) {
          valgt = historik.pop();
          opdaterPop();
          placerPop();
        }
        felt.focus();
        break;
      case "gem":
        gemNote();
        break;
      case "annuller":
        lukPop();
        break;
      case "liste":
        liste.style.display = liste.style.display === "block" ? "none" : "block";
        tegnListe();
        break;
      case "kopier":
        if (!noter.length) break;
        vis((await kopier(markdown())) ? "Kopieret. Indsæt det i chatten med Claude." : "Kunne ikke kopiere");
        break;
      case "ryd":
        if (noter.length && confirm(`Slet alle ${noter.length} noter?`)) {
          noter = [];
          gem(noter);
          opdater();
        }
        break;
      case "luk":
        localStorage.removeItem(FLAG);
        stopVaelg();
        vaert.remove();
        break;
    }
  }

  rod.addEventListener("click", (e) => {
    const knap = e.target.closest("button[data-h]");
    if (knap && !knap.disabled) handling(knap.dataset.h);
  });

  let ventende = false;
  const genTegn = () => {
    if (ventende) return;
    ventende = true;
    requestAnimationFrame(() => {
      ventende = false;
      tegnPins();
      if (valgt) {
        tegnRamme(valgt);
        placerPop();
      } else if (svaever && vaelger) tegnRamme(svaever);
    });
  };
  addEventListener("scroll", genTegn, true);
  addEventListener("resize", genTegn);
  /* Noter fra en anden fane */
  addEventListener("storage", (e) => {
    if (e.key === NOEGLE) {
      noter = hent();
      opdater();
    }
  });

  opdater();
})();
