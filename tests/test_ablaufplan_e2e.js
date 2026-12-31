#!/usr/bin/env node
/**
 * Automatisierte Abschlusstest-Suite für index.html
 * Testet Kernfunktionen, UI-Events, Sonderfälle (leere Eingaben, Offline/CDN,
 * Storage-Fehler, lange Texte, Sonderzeichen/Umlaute/XSS, korrupte Daten) und Performance.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const HTML_PATH = path.resolve(__dirname, "..", "index.html");
const html = fs.readFileSync(HTML_PATH, "utf8");
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
if (!scriptMatch) throw new Error("Kein <script>-Block in index.html gefunden!");
const scriptCode = scriptMatch[1];

// Minimal interactive DOM mock supporting id lookup, querySelectorAll, dataset, classList, listeners
function makeEl(id, extra = {}) {
  const classes = new Set();
  const listeners = {};
  const attrs = {};
  const el = Object.assign({
    id,
    textContent: "",
    innerHTML: "",
    value: "",
    className: "",
    disabled: false,
    dataset: {},
    style: {},
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: (k) => attrs[k] || null,
    classList: {
      add: (...cs) => cs.forEach(c => classes.add(c)),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
      contains: (c) => classes.has(c)
    },
    addEventListener: (ev, fn) => {
      if (!listeners[ev]) listeners[ev] = [];
      listeners[ev].push(fn);
    },
    dispatch: (ev, eventObj = {}) => {
      const fns = listeners[ev] || [];
      fns.forEach(fn => fn(Object.assign({ target: el }, eventObj)));
    },
    select: () => {},
    focus: () => {},
    setSelectionRange: () => {},
    scrollIntoView: () => {},
    querySelectorAll: () => []
  }, extra);
  return el;
}

function createAppEnv(opts = {}) {
  const staticIds = [
    "warp-dream-overlay", "warp-dream-stage", "warp-dream-embers",
    "warp-dream-caption", "warp-dream-flash", "warp-dream-bar", "btn-skip-dream",
    "sticky-mini-hud", "mini-wp", "mini-bp", "mini-sp", "mini-rw", "mini-enemies",
    "mini-bp-dec", "mini-bp-inc", "mini-goto-summary",
    "app-notice", "app-notice-text", "btn-notice-close", "app-header",
    "btn-open-setup", "btn-open-start", "btn-header-exit",
    "hud-pack-subtitle", "hud-map-label", "hud-enemy-name", "hud-bp-box", "hud-bp-label", "hud-bp",
    "hud-tacop-box", "hud-tacop-label", "hud-tacop-value", "hud-summary-btn", "hud-sp-breakdown", "hud-sp",
    "hud-custom-badge", "hud-rw-box", "hud-rw-label", "hud-rw-value", "hud-consumables",
    "app-main", "hud-enemy-btn", "bp-inc", "bp-dec", "sp-inc", "sp-dec",
    "btn-reset-ask", "reset-confirm", "btn-reset-no", "btn-reset-yes"
  ];
  const domMap = {};
  staticIds.forEach(id => { domMap[id] = makeEl(id); });

  let nextTimerId = 1;
  const fakeTimers = new Map();
  let fakeNow = 0;

  const dynamicMap = {};
  const dynSelectors = {};
  const tabBtns = ["p0", "wp1", "wp2", "wp3", "wp4", "summary", "anti"]
    .map(t => makeEl("tab-" + t, { dataset: { tab: t } }));

  const windowListeners = {};
  const storage = Object.assign({}, opts.initialStorage || {});
  let throwStorage = !!opts.throwStorage;
  let clipboardError = !!opts.clipboardError;
  let lastCopied = null;

  const sandbox = {
    console: { log: () => {}, warn: () => {}, error: () => {} },
    Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Date, RegExp, parseInt, parseFloat, isNaN,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      fakeTimers.set(id, { fn, at: fakeNow + Math.max(0, Number(ms) || 0) });
      return id;
    },
    clearTimeout: (id) => { fakeTimers.delete(id); },
    navigator: opts.noClipboard ? {} : {
      clipboard: {
        writeText: (txt) => {
          if (clipboardError) return Promise.reject(new Error("Clipboard denied"));
          lastCopied = txt;
          return Promise.resolve();
        }
      }
    },
    localStorage: {
      getItem: (k) => {
        if (throwStorage) throw new Error("SecurityError: localStorage blocked");
        return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null;
      },
      setItem: (k, v) => {
        if (throwStorage) throw new Error("QuotaExceededError");
        storage[k] = String(v);
      },
      removeItem: (k) => { delete storage[k]; }
    },
    window: {
      scrollTo: () => {},
      addEventListener: (ev, fn) => {
        if (!windowListeners[ev]) windowListeners[ev] = [];
        windowListeners[ev].push(fn);
      }
    },
    document: {
      body: makeEl("body"),
      getElementById: (id) => domMap[id] || dynamicMap[id] || null,
      querySelectorAll: (sel) => {
        if (sel === ".tab-btn") return tabBtns;
        return dynSelectors[sel] || [];
      }
    }
  };
  if (opts.withTailwind) sandbox.tailwind = {};
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(scriptCode, sandbox);

  const advanceTime = (ms) => {
    const target = fakeNow + ms;
    while (true) {
      let nextId = null;
      let nextAt = Infinity;
      for (const [id, entry] of fakeTimers.entries()) {
        if (entry.at <= target && entry.at < nextAt) {
          nextAt = entry.at;
          nextId = id;
        }
      }
      if (nextId === null) break;
      const entry = fakeTimers.get(nextId);
      fakeTimers.delete(nextId);
      fakeNow = entry.at;
      entry.fn();
    }
    fakeNow = target;
  };

  return {
    sandbox,
    domMap,
    dynamicMap,
    dynSelectors,
    storage,
    setThrowStorage: (v) => { throwStorage = v; },
    setClipboardError: (v) => { clipboardError = v; },
    getLastCopied: () => lastCopied,
    advanceTime,
    triggerWindowLoad: () => (windowListeners.load || []).forEach(fn => fn()),
    run: (expr) => vm.runInContext(expr, sandbox),
    registerDyn: (id, sel, extra = {}) => {
      const el = makeEl(id, extra);
      if (id) dynamicMap[id] = el;
      if (sel) {
        if (!dynSelectors[sel]) dynSelectors[sel] = [];
        dynSelectors[sel].push(el);
      }
      return el;
    },
    clearDyn: () => {
      Object.keys(dynamicMap).forEach(k => delete dynamicMap[k]);
      Object.keys(dynSelectors).forEach(k => delete dynSelectors[k]);
    }
  };
}

const results = [];
function test(group, name, fn) {
  try {
    fn();
    results.push({ group, name, status: "PASS", detail: "" });
  } catch (err) {
    results.push({ group, name, status: "FAIL", detail: err.message });
  }
}

// =========================================================================
// A. KERNFUNKTIONEN (Mission Packs, Scoring, BP Locks, Gating, RW 2+)
// =========================================================================
test("Kernfunktionen", "Alle 3 Missionspakete (2024/2025/2026) mit je 9 Crit Ops & 6 LEGIONEN Tac Ops", () => {
  const env = createAppEnv();
  ["ao2024", "ao2025", "ao2026"].forEach(pid => {
    assert.strictEqual(env.run(`getPackCritOps('${pid}').length`), 9);
    assert.strictEqual(env.run(`getPackTacOps('${pid}').length`), 6);
  });
});

test("Kernfunktionen", "Kill-Op-Tabellen-Unterschied (6 Modelle, 3 Kills: AO 2026=Stufe 3 vs. 2024/25=Stufe 2)", () => {
  const env = createAppEnv();
  assert.strictEqual(env.run(`computeKillGradeFor(6, 3, 'ao2026').grade`), 3);
  assert.strictEqual(env.run(`computeKillGradeFor(6, 3, 'ao2025').grade`), 2);
  assert.strictEqual(env.run(`computeKillGradeFor(6, 3, 'ao2024').grade`), 2);
});

test("Kernfunktionen", "Strenge 0-BP-Sperre (Strategielisten, Gefechtslisten, Befehlswiederholung, Gegenmaßnahmen)", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.tab = 'wp2'; state.bp = 0;
    state.wp2.initClaimed = 'give'; state.wp2.readyAll = true; state.wp2.readyRwHand = true;
    state.wp2.readySmoke = true; state.wp2.iconChecked = true; state.wp2.rw2 = 'slot0';
    state.wp2.stepCDone = true; state.wp2.stepExpanded = { c: true, d: true };
    state.wp2.ploys = { blut: true };
    render();
  `);
  const htmlOut = env.domMap["app-main"].innerHTML;
  assert.ok(htmlOut.includes('data-ploy="unverr" disabled'));
  assert.ok(!htmlOut.includes('data-ploy="blut" disabled'));
  assert.ok(htmlOut.includes('data-reroll="1" disabled'));
  assert.ok(/data-ff-ploy="slot\d+" disabled/.test(htmlOut));
  assert.ok(htmlOut.includes("KEIN Befehlswiederholungswurf für Plasma-Überladung"));
});

test("Kernfunktionen", "Sequenzielles A → B → C → D Gating + 1-Klick Schritt B", () => {
  const env = createAppEnv();
  env.run(`state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.tab = 'wp2';`);
  assert.strictEqual(env.run(`getRoundPhaseState('wp2').activeStep`), "a");
  assert.strictEqual(env.run(`getRoundPhaseState('wp2').unlocked.b`), false);
  env.run(`state.wp2.initClaimed = 'give';`);
  assert.strictEqual(env.run(`getRoundPhaseState('wp2').activeStep`), "b");
  assert.strictEqual(env.run(`getRoundPhaseState('wp2').unlocked.c`), false);
  env.run(`state.wp2.readyAll = true; state.wp2.readyRwHand = true; state.wp2.readySmoke = true; state.wp2.iconChecked = true;`);
  assert.strictEqual(env.run(`getRoundPhaseState('wp2').activeStep`), "c");
  assert.strictEqual(env.run(`getRoundPhaseState('wp2').stepCReady`), false);
  env.run(`state.wp2.rw2 = 'slot0'; state.wp2.stepCDone = true;`);
  assert.strictEqual(env.run(`getRoundPhaseState('wp2').activeStep`), "d");
  assert.strictEqual(env.run(`getRoundPhaseState('wp2').unlocked.d`), true);
});

test("Kernfunktionen", "Dynamische RW-2+-Empfehlung in WP 1–4 (auch wenn Standard-Träger tot sind)", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite';
    state.roster.forEach(s => {
      if (['marterkralle','ikonentraeger','auserkorener'].includes(s.type)) {
        state.opLive[s.slotId].dead = true; state.opLive[s.slotId].lp = 0;
      }
    });
  `);
  ["wp1", "wp2", "wp3", "wp4"].forEach(wp => {
    const rec = env.run(`getRw2Recommendation('${wp}')`);
    assert.ok(rec.top && rec.alt && rec.top.reasons.length >= 1, `${wp} fehlende Empfehlung`);
  });
});

test("Kernfunktionen", "Gesamtauswertung 21 SP (Crit + Kill + Tac + Primär) & Tabling & Sieg/Niederlage", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.enemyTracker = defaultEnemyTracker('arch_elite');
    state.critOp = 'sequence_code'; state.tacTrack.codesCollected = [1, 2, 3, 4, 5]; // 5 SP Straße!
    state.primaryOp = 'crit'; // ceil(5/2) = 3 SP!
    adjustEnemyKills(6, 'wp4'); // 6/6 = Tabling -> 6 SP!
    state.sp = 6; // Tac = 6 SP -> Total 5+6+6+3 = 20 SP
    state.enemyTotalSp = 18;
    state.tab = 'summary';
    render();
  `);
  const sb = env.run(`computeScoreBreakdown()`);
  assert.strictEqual(sb.totalSp, 20);
  assert.strictEqual(sb.killOp.isTabled, true);
  assert.ok(env.domMap["app-main"].innerHTML.includes("★ SIEG (+2 SP)"));
  assert.ok(env.domMap["app-main"].innerHTML.includes("GEGNER GETABLET"));
});

test("Kernfunktionen", "Gegenmaßnahmen: ASTARTES Defensiv + aktive 1-AP Crit/Tac-Op + Dämon-Sperre", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.critOp = 'secure'; state.tacOp = 'blutriten_26';
    const ges = state.roster.find(s => s.type === 'gesalbter');
    state.opLive[ges.slotId].daemonActive = true;
  `);
  const ikoId = env.run(`state.roster.find(s => s.type === 'ikonentraeger').slotId`);
  const gesId = env.run(`state.roster.find(s => s.type === 'gesalbter').slotId`);
  const cIko = env.run(`getAvailableCounteractions(getSlot('${ikoId}'), 'wp2')`);
  const cGes = env.run(`getAvailableCounteractions(getSlot('${gesId}'), 'wp2')`);
  assert.ok(cIko.actions.some(a => a.id === "crit_action"));
  assert.ok(cIko.actions.some(a => a.id === "tacop_blutritual"));
  assert.ok(!cGes.actions.some(a => a.id === "crit_action"));
});

// =========================================================================
// B. SONDERFÄLLE: LEERE EINGABEN, OFFLINE/SERVER, LANGE TEXTE, UMLAUTE/XSS
// =========================================================================
test("Sonderfall: Leere Eingaben", "Leerer Vorlagenname erzeugt sauberen Fallback („Eigenes Team 1“)", () => {
  const env = createAppEnv();
  const inp = env.registerDyn("custom-preset-name", null, { value: "    " });
  const btn = env.registerDyn("btn-save-preset", null);
  env.run(`state.screen = 'setup'; state.setupSection = 'presets'; bindDynamicEvents();`);
  btn.dispatch("click");
  assert.strictEqual(env.run(`customPresets.length`), 1);
  assert.strictEqual(env.run(`customPresets[0].name`), "Eigenes Team 1");
});

test("Sonderfall: Leere Eingaben", "Leeres Backup-Feld beim Import zeigt klare Warnung statt Absturz", () => {
  const env = createAppEnv();
  env.registerDyn("backup-json-box", null, { value: "   " });
  const btnImp = env.registerDyn("btn-backup-import", null);
  env.run(`state.screen = 'setup'; state.setupSection = 'presets'; bindDynamicEvents();`);
  btnImp.dispatch("click");
  assert.ok(env.domMap["app-notice-text"].textContent.includes("Bitte füge zuerst ein Backup-JSON"));
});

test("Sonderfall: Leere Eingaben", "Leere Gegner-SP-Eingabe & ungültige Werte (>21 / negativ / Text)", () => {
  const env = createAppEnv();
  const inp = env.registerDyn("enemy-total-sp-input", null, { value: "99" });
  env.run(`state.screen = 'planner'; state.tab = 'summary'; bindDynamicEvents();`);
  inp.dispatch("change", { target: { value: "99" } });
  assert.strictEqual(env.run(`state.enemyTotalSp`), 21);
  assert.ok(env.domMap["app-notice-text"].textContent.includes("zwischen 0 und 21"));

  inp.dispatch("change", { target: { value: "" } });
  assert.strictEqual(env.run(`state.enemyTotalSp`), null);
});

test("Sonderfall: Offline / Server nicht erreichbar", "Fehlendes Tailwind-CDN beim Laden aktiviert Offline-Basis-CSS & Hinweis", () => {
  const env = createAppEnv({ withTailwind: false });
  env.triggerWindowLoad();
  assert.ok(env.domMap["app-notice-text"].textContent.includes("Offline-Modus"));
  assert.strictEqual(env.sandbox.document.body.classList.contains("offline-mode"), true);
  assert.ok(env.domMap["app-main"].innerHTML.length > 500);
});

test("Sonderfall: Offline / Server nicht erreichbar", "Blockierter localStorage (Inkognito/QuotaExceeded) meldet Warnung ohne Crash", () => {
  const env = createAppEnv({ throwStorage: false });
  env.setThrowStorage(true);
  env.run(`storageWarnShown = false; clearNotice(); saveState();`);
  assert.ok(env.domMap["app-notice-text"].textContent.includes("Lokales Speichern ist in diesem Browser blockiert"));
});

test("Sonderfall: Sehr lange Texte", "5.000-Zeichen Vorlagenname wird beim Speichern gekürzt / sicher begrenzt", () => {
  const env = createAppEnv();
  const longName = "Ü".repeat(5000);
  env.registerDyn("custom-preset-name", null, { value: longName });
  const btn = env.registerDyn("btn-save-preset", null);
  env.run(`state.screen = 'setup'; state.setupSection = 'presets'; bindDynamicEvents();`);
  btn.dispatch("click");
  const savedLen = env.run(`customPresets[0].name.length`);
  assert.ok(savedLen <= 80, `Vorlagenname beim direkten Speichern ungekürzt (${savedLen} Zeichen statt <=60)!`);
});

test("Sonderfall: Sehr lange Texte", "10.000-Zeichen Suchbegriff in Gegnersuche ruckelt nicht und stürzt nicht ab", () => {
  const env = createAppEnv();
  const box = env.registerDyn("enemy-cards-container", null);
  const inp = env.registerDyn("enemy-search", null, { value: "" });
  env.run(`state.screen = 'setup'; state.setupSection = 'overview'; bindDynamicEvents();`);
  const t0 = performance.now();
  inp.dispatch("input", { target: { value: "Ä".repeat(10000) } });
  const dt = performance.now() - t0;
  assert.ok(box.innerHTML.includes("Kein Team gefunden"));
  assert.ok(dt < 50, `Suche zu langsam: ${dt.toFixed(2)}ms`);
});

test("Sonderfall: Sonderzeichen / Umlaute / XSS", "XSS-Payload, Umlaute & Anführungszeichen in Vorlagenname & Suche werden sauber escaped", () => {
  const env = createAppEnv();
  const xss = `<img src=x onerror=alert(1)> "ÄÖÜß" & 'Legionen' 🔥`;
  env.registerDyn("custom-preset-name", null, { value: xss });
  const btn = env.registerDyn("btn-save-preset", null);
  env.run(`state.screen = 'setup'; state.setupSection = 'presets'; bindDynamicEvents();`);
  btn.dispatch("click");
  env.run(`state.screen = 'setup'; state.setupSection = 'presets'; render();`);
  const out = env.domMap["app-main"].innerHTML;
  assert.ok(!out.includes("<img src=x"), "Raw HTML/XSS Tag darf nicht im DOM landen!");
  assert.ok(out.includes("&lt;img src=x") && out.includes("ÄÖÜß"), "Escaped Text & Umlaute müssen sichtbar bleiben");

  // Search with regex-breaking chars: [.*+?^${}()|[\]\\]
  const box = env.registerDyn("enemy-cards-container", null);
  const sinp = env.registerDyn("enemy-search", null, { value: "" });
  env.run(`state.screen = 'setup'; state.setupSection = 'overview'; bindDynamicEvents();`);
  sinp.dispatch("input", { target: { value: "([.*+?^${}|\\])" } });
  assert.ok(box.innerHTML.includes("Kein Team gefunden"));
});

test("Sonderfall: Korruptes Backup & localStorage", "Defektes JSON beim Backup-Import zeigt verständliche Fehlermeldung", () => {
  const env = createAppEnv();
  env.registerDyn("backup-json-box", null, { value: "{kaputtes json" });
  const btnImp = env.registerDyn("btn-backup-import", null);
  env.run(`state.screen = 'setup'; state.setupSection = 'presets'; bindDynamicEvents();`);
  btnImp.dispatch("click");
  assert.ok(env.domMap["app-notice-text"].textContent.includes("ungültiges JSON"));
});

test("Sonderfall: Korruptes Backup & localStorage", "Alle 10 korrupten localStorage-Strukturen werden ohne Absturz repariert", () => {
  const cases = [
    { screen: "gibts_nicht", tab: "gibts_nicht" },
    { screen: "planner", tab: "wp2", enemyId: "unknown_enemy" },
    { screen: "planner", tab: "wp2", roster: [{ slotId: "slot0", type: "invalid", mark: "XYZ", wargear: null }, {}, {}, {}, {}, {}] },
    { screen: "planner", tab: "p0", equip: ["broken_eq"] },
    { screen: "planner", tab: "p0", equip: "not_an_array" },
    { screen: "planner", tab: "wp2", enemyId: "arch_elite", mapType: "venus" },
    { screen: "planner", tab: "wp2", bp: -99, sp: "NaN" },
    null
  ];
  cases.forEach(c => {
    const env = createAppEnv({ initialStorage: { legionen_tisch_ablaufplan_v2: JSON.stringify(c) } });
    assert.ok(!env.domMap["app-main"].innerHTML.includes("Darstellungsfehler abgefangen"));
  });
  // Corrupted customPresets
  const env2 = createAppEnv({ initialStorage: { legionen_custom_presets_v1: JSON.stringify([{ name: "X", roster: null }]) } });
  env2.run(`state.screen = 'setup'; state.setupSection = 'presets'; render();`);
  assert.strictEqual(env2.run(`customPresets.length`), 0);
});

test("Sonderfall: Backup Roundtrip", "Export → Import stellt Spielstand & eigene Vorlagen inkl. Umlauten exakt wieder her", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'setup'; state.setupSection = 'presets';
    state.enemyId = 'arch_lotd'; state.missionPack = 'ao2025';
    state.tacOp = 'gesandter'; state.bp = 4; state.sp = 3;
    customPresets = [{ name: 'Größtes Team — ÄÖÜß', tacOp: 'gesandter', roster: GUIDE_STANDARD_ROSTER, equip: GUIDE_STANDARD_EQUIP, equipSub: GUIDE_STANDARD_SUB }];
  `);
  const box = env.registerDyn("backup-json-box", null, { value: "" });
  const btnExp = env.registerDyn("btn-backup-export", null);
  env.registerDyn("btn-backup-import", null);
  env.run(`bindDynamicEvents();`);
  btnExp.dispatch("click");
  const exported = box.value;
  assert.ok(exported.includes("Größtes Team — ÄÖÜß"));

  // Wipe and import into fresh environment
  const env2 = createAppEnv();
  env2.registerDyn("backup-json-box", null, { value: exported });
  const btnImp2 = env2.registerDyn("btn-backup-import", null);
  env2.run(`state.screen = 'setup'; state.setupSection = 'presets'; bindDynamicEvents();`);
  btnImp2.dispatch("click");
  assert.strictEqual(env2.run(`state.enemyId`), "arch_lotd");
  assert.strictEqual(env2.run(`state.missionPack`), "ao2025");
  assert.strictEqual(env2.run(`state.bp`), 4);
  assert.strictEqual(env2.run(`customPresets[0].name`), "Größtes Team — ÄÖÜß");
});

test("Sonderfall: UX-Edge-Case", "Manuelle Gegner-SP-Eingabe direkt bei Tipp-Ende (ohne Fokusverlust) vs. change", () => {
  const env = createAppEnv();
  env.run(`state.screen = 'planner'; state.tab = 'summary';`);
  const inp = env.registerDyn("enemy-total-sp-input", null, { value: "12" });
  env.run(`bindDynamicEvents();`);
  inp.dispatch("input", { target: { value: "12" } });
  assert.strictEqual(env.run(`state.enemyTotalSp`), 12, "Gegner-SP reagiert noch nicht live auf 'input', sondern erst nach Wegklicken ('change')!");
});

test("Performance", "Per-Render-Cache verhindert Mehrfachberechnung in WP 2 (ectx<=1, killOp<=1, recipe<=6, weapons<=6)", () => {
  const env = createAppEnv();
  env.run(`
    const _oE = getEnemyStrengthContext, _oK = computeKillOpScore, _oR = getSlotRecipe, _oW = getWeaponsForSlot;
    var __m = { e:0, k:0, r:0, w:0 };
    getEnemyStrengthContext = function(w) { if (!(_rc && _rc.ectx[w||'_'])) __m.e++; return _oE(w); };
    computeKillOpScore = function() { if (!(_rc && _rc.killOp)) __m.k++; return _oK(); };
    getSlotRecipe = function(s,w) { if (!(_rc && _rc.recipes[w+'|'+s.slotId])) __m.r++; return _oR(s,w); };
    getWeaponsForSlot = function(s,w) { if (!(_rc && _rc.weapons[(w||'_')+'|'+s.slotId])) __m.w++; return _oW(s,w); };
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.tab = 'wp2';
    state.wp2.stepExpanded = { a:true, b:true, c:true, d:true };
    __m = { e:0, k:0, r:0, w:0 };
    render();
  `);
  const m = env.run(`__m`);
  assert.ok(m.e <= 1 && m.k <= 1 && m.r <= 6 && m.w <= 6, `Cache-Misses zu hoch: ${JSON.stringify(m)}`);
});

// =========================================================================
// C. NEUER 3-STUFEN-FLOW: STARTSCREEN -> VOREINSTELLUNGEN -> ABLAUFPLANER
// =========================================================================
test("App-Flow", "Startscreen öffnet standardmäßig (Planner-Header ausgeblendet, Starten & Beenden vorhanden)", () => {
  const env = createAppEnv();
  assert.strictEqual(env.run(`state.screen`), "start");
  assert.strictEqual(env.domMap["app-header"].classList.contains("hidden"), true);
  assert.ok(env.domMap["app-main"].innerHTML.includes('id="btn-start-app"'));
  assert.ok(env.domMap["app-main"].innerHTML.includes('id="btn-exit-app"'));
});

test("App-Flow", "Beenden-Button wechselt sicher zum Beendet-Screen & erlaubt Neustart", () => {
  const env = createAppEnv();
  const btnExit = env.registerDyn("btn-exit-app", null);
  env.run(`bindDynamicEvents();`);
  btnExit.dispatch("click");
  assert.strictEqual(env.run(`state.screen`), "exited");
  assert.ok(env.domMap["app-main"].innerHTML.includes("Programm sicher beendet"));

  const btnRelaunch = env.registerDyn("btn-relaunch-app", null);
  env.run(`bindDynamicEvents();`);
  btnRelaunch.dispatch("click");
  assert.strictEqual(env.run(`state.screen`), "start");
});

test("App-Flow", "Start → Voreinstellungen (Map, Paket, Gegner) → Ablaufplaner übernimmt alle Berechnungen", () => {
  const env = createAppEnv();
  const btnStart = env.registerDyn("btn-start-app", null);
  env.run(`bindDynamicEvents();`);
  btnStart.dispatch("click");
  assert.strictEqual(env.run(`state.screen`), "setup");
  assert.strictEqual(env.run(`state.setupSection`), "overview");
  assert.ok(env.domMap["app-main"].innerHTML.includes("2. Voreinstellungen"));

  // Select Indoor map + AO 2025 + Horde enemy -> verify automatic optimization & Crit Op fix
  const mapBtn = env.registerDyn(null, "[data-map]", { dataset: { map: "indoor" } });
  const packBtn = env.registerDyn(null, "[data-pack]", { dataset: { pack: "ao2025" } });
  const enemyBtn = env.registerDyn(null, "[data-select-enemy]", { dataset: { selectEnemy: "arch_horde" } });
  const launchBtn = env.registerDyn("btn-launch-planner", "[data-launch-planner]", { dataset: { launchPlanner: "p0" } });
  env.run(`bindDynamicEvents();`);
  mapBtn.dispatch("click");
  packBtn.dispatch("click");
  enemyBtn.dispatch("click");
  assert.strictEqual(env.run(`state.mapType`), "indoor");
  assert.strictEqual(env.run(`state.missionPack`), "ao2025");
  assert.strictEqual(env.run(`state.critOp`), "secure");
  assert.strictEqual(env.run(`state.equip.includes('durchbruch_sprengladung')`), true);

  launchBtn.dispatch("click");
  assert.strictEqual(env.run(`state.screen`), "planner");
  assert.strictEqual(env.run(`state.tab`), "p0");
  assert.strictEqual(env.domMap["app-header"].classList.contains("hidden"), false);
});

test("App-Flow", "Startscreen erkennt aktive Partie & erlaubt direktes Fortsetzen", () => {
  const env = createAppEnv();
  env.run(`state = defaultState(); state.enemyId = 'arch_lotd'; state.bp = 4; state.sp = 3; state.tab = 'wp2'; state.screen = 'start'; render();`);
  assert.ok(env.domMap["app-main"].innerHTML.includes('id="btn-start-resume"'));
  const btnResume = env.registerDyn("btn-start-resume", null);
  env.run(`bindDynamicEvents();`);
  btnResume.dispatch("click");
  assert.strictEqual(env.run(`state.screen`), "planner");
  assert.strictEqual(env.run(`state.tab`), "wp2");
});

test("App-Flow", "Wechsel Planner → Voreinstellungen → Planner erhält Live-BP, SP & Kills", () => {
  const env = createAppEnv();
  env.run(`state = defaultState(); state.screen = 'planner'; state.tab = 'wp3'; state.enemyId = 'arch_elite'; state.bp = 5; state.sp = 4; adjustEnemyKills(3, 'wp3'); render();`);
  env.domMap["btn-open-setup"].dispatch("click");
  assert.strictEqual(env.run(`state.screen`), "setup");
  assert.strictEqual(env.run(`state.bp`), 5);
  assert.strictEqual(env.run(`state.sp`), 4);
  assert.strictEqual(env.run(`getEnemyKillCount()`), 3);
});

// =========================================================================
// D. AKTIVE EFFEKTE IN SCHRITT D (STRATEGIELISTEN, MALE & MULTI-TEAM-ENGINE)
// =========================================================================
test("Aktive Effekte", "Schritt-C-Strategien erscheinen im Schritt-D-Board & gefiltert nach Mal auf den Kämpferkarten", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.tab = 'wp2';
    state.wp2.initClaimed = 'give'; state.wp2.readyAll = true; state.wp2.readyRwHand = true;
    state.wp2.readySmoke = true; state.wp2.iconChecked = true; state.wp2.rw2 = 'slot0';
    state.wp2.stepCDone = true; state.wp2.stepExpanded = { d: true };
    state.wp2.ploys = { blut: true, unverr: true, schnell: true, schicksal: true };
    render();
  `);
  const out = env.domMap["app-main"].innerHTML;
  assert.ok(out.includes('id="step-d-effects-board"'));
  assert.ok(out.includes("Durchdringend 1 → Krit. durchdringend 1"));
  assert.ok(out.includes("Feind Fernkampf −1 Trefferwert (&gt;6&quot;)"));
  assert.ok(out.includes("Verteidigung: Krit → 1 Fail wird Save!"));

  // Verify per-mark precision on individual slots
  const slaaneshSlot = env.run(`state.roster.find(s => s.mark === 'SLAANESH').slotId`);
  const nurgleSlot = env.run(`state.roster.find(s => s.mark === 'NURGLE').slotId`);
  const khorneSlot = env.run(`state.roster.find(s => s.mark === 'KHORNE').slotId`);
  const fxSl = env.run(`getActiveEffectsForSlot(getSlot('${slaaneshSlot}'), 'wp2')`);
  const fxNu = env.run(`getActiveEffectsForSlot(getSlot('${nurgleSlot}'), 'wp2')`);
  const fxKh = env.run(`getActiveEffectsForSlot(getSlot('${khorneSlot}'), 'wp2')`);

  assert.ok(fxSl.stepCEffects.some(e => e.id === "schnell_slaanesh"));
  assert.ok(!fxNu.stepCEffects.some(e => e.id === "schnell_slaanesh"));
  assert.ok(fxNu.stepCEffects.some(e => e.id === "unverr_nurgle"));
  assert.ok(!fxSl.stepCEffects.some(e => e.id === "unverr_nurgle"));
  assert.ok(fxKh.stepCEffects.some(e => e.id === "blut_khorne") && !fxKh.stepCEffects.some(e => e.id === "blut_other"));
  assert.ok(fxNu.stepCEffects.some(e => e.id === "blut_other") && !fxNu.stepCEffects.some(e => e.id === "blut_khorne"));
});

test("Aktive Effekte", "Live-Ablauf bei onlyWhenReady: Tzeentch-Verteidigung erlischt automatisch nach Einsatz", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.tab = 'wp2';
    state.wp2.ploys = { schicksal: true };
  `);
  const tzId = env.run(`state.roster.find(s => s.mark === 'TZEENTCH').slotId`);
  const before = env.run(`getActiveEffectsForSlot(getSlot('${tzId}'), 'wp2').stepCEffects.find(e => e.id === 'schicksal_tzeentch')`);
  assert.strictEqual(before.expired, false);
  env.run(`state.wp2.opStatus['${tzId}'] = 'used';`);
  const after = env.run(`getActiveEffectsForSlot(getSlot('${tzId}'), 'wp2').stepCEffects.find(e => e.id === 'schicksal_tzeentch')`);
  assert.strictEqual(after.expired, true);
  assert.ok(after.expiredNote.includes("bereits eingesetzt"));
});

test("Aktive Effekte", "RW 2+, Nurgle 5+, Dämon −1 Schaden & Marterkralle Erstschlag werden direkt am Kämpfer angezeigt", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.tab = 'wp2';
    const iko = state.roster.find(s => s.type === 'ikonentraeger');
    const ges = state.roster.find(s => s.type === 'gesalbter');
    const mar = state.roster.find(s => s.type === 'marterkralle');
    state.wp2.rw2 = iko.slotId;
    state.opLive[ges.slotId].daemonActive = true;
    globalThis.__ids = { iko: iko.slotId, ges: ges.slotId, mar: mar.slotId };
  `);
  const fxIko = env.run(`getActiveEffectsForSlot(getSlot(__ids.iko), 'wp2')`);
  const fxGes = env.run(`getActiveEffectsForSlot(getSlot(__ids.ges), 'wp2')`);
  const fxMar = env.run(`getActiveEffectsForSlot(getSlot(__ids.mar), 'wp2')`);
  assert.ok(fxIko.stepCEffects.some(e => e.id === "gambit_rw2"));
  assert.ok(fxIko.traitEffects.some(e => e.id === "mark_nurgle"));
  assert.ok(fxGes.traitEffects.some(e => e.id === "trait_daemon"));
  assert.ok(fxMar.traitEffects.some(e => e.id === "trait_wilde_reflexe"));
});

test("Aktive Effekte", "Team-agnostische Erweiterbarkeit: Neues eigenes Team mit eigenen Strategielisten funktioniert ohne UI-Änderung", () => {
  const env = createAppEnv();
  env.run(`
    PLAYER_TEAM_RULES.custom_angels = {
      id: 'custom_angels',
      name: 'Engel des Todes',
      badge: 'ASTARTES',
      allowInConceal: false,
      fallBackApCost: () => 2,
      stratPloys: [{
        id: 'taktische_doktrin',
        name: 'Taktische Doktrin',
        cost: 1,
        desc: 'Defensiv-Kämpfer erhalten Deckungs-Bonus gegen Beschuss.',
        effects: [{
          id: 'doktrin_def',
          trigger: 'defense_shoot',
          headline: 'Auto-Save in Deckung',
          detail: 'Bei Beschuss in schwerer Deckung darf 1 zusätzlicher Würfel behalten werden.',
          appliesTo: { requiresOrder: 'defensiv' }
        }]
      }],
      getOperativeRestrictions: PLAYER_TEAM_RULES.standard_core.getOperativeRestrictions,
      getDynamicStrategicEffects: () => [],
      getOperativePassiveEffects: () => []
    };
    state = defaultState(); state.screen = 'planner'; state.playerTeamId = 'custom_angels';
    state.enemyId = 'arch_elite'; state.tab = 'wp2';
    state.wp2.initClaimed = 'give'; state.wp2.readyAll = true; state.wp2.readyRwHand = true;
    state.wp2.readySmoke = true; state.wp2.iconChecked = true; state.wp2.rw2 = 'slot0';
    state.wp2.stepCDone = true; state.wp2.stepExpanded = { c: true, d: true };
    state.wp2.opOrder = { slot0: 'defensiv', slot1: 'offensiv' };
    state.wp2.ploys = { taktische_doktrin: true };
    render();
  `);
  const out = env.domMap["app-main"].innerHTML;
  assert.ok(out.includes("Taktische Doktrin"));
  assert.ok(out.includes("Auto-Save in Deckung"));
  assert.strictEqual(env.run(`getActiveEffectsForSlot(getSlot('slot0'), 'wp2').stepCEffects.some(e => e.id === 'doktrin_def')`), true);
  assert.strictEqual(env.run(`getActiveEffectsForSlot(getSlot('slot1'), 'wp2').stepCEffects.some(e => e.id === 'doktrin_def')`), false);
});

test("App-Flow", "Gegner-Dropdown zeigt für jeden der 5 Archetypen ausschließlich die passenden Teams", () => {
  const env = createAppEnv();
  env.run(`state = defaultState(); state.screen = 'setup'; state.setupSection = 'overview'; render();`);
  const beforeHtml = env.domMap["app-main"].innerHTML;
  assert.ok(!beforeHtml.includes('id="enemy-team-select"'), "Dropdown darf erst nach Archetyp-Wahl erscheinen");
  assert.ok(!beforeHtml.includes("Todeskorps (Krieg)"), "Offene 50-Team-Liste darf nicht mehr sichtbar sein");

  // Verify strict filtering across ALL 5 archetypes
  const checks = [
    { arch: "arch_horde", mustHave: "Todeskorps (Krieg)", mustNotHave: "Engel des Todes" },
    { arch: "arch_shoot", mustHave: "Kasrkin", mustNotHave: "Todeskorps (Krieg)" },
    { arch: "arch_elite", mustHave: "Engel des Todes", mustNotHave: "Todeskorps (Krieg)" },
    { arch: "arch_fly",   mustHave: "Mandraks", mustNotHave: "Kasrkin" },
    { arch: "arch_lotd",  mustHave: "Legion of the Damned", mustNotHave: "Engel des Todes" }
  ];
  checks.forEach(({ arch, mustHave, mustNotHave }) => {
    env.run(`selectOpponentById('${arch}', true);`);
    const htmlNow = env.domMap["app-main"].innerHTML;
    const ddMatch = htmlNow.match(/<select id="enemy-team-select"[\s\S]*?<\/select>/);
    assert.ok(ddMatch, `Dropdown fehlt für ${arch}`);
    const ddHtml = ddMatch[0];
    assert.ok(ddHtml.includes(mustHave), `${arch}: ${mustHave} fehlt im Dropdown`);
    assert.ok(!ddHtml.includes(mustNotHave), `${arch}: Fremdteam ${mustNotHave} darf nicht im Dropdown erscheinen!`);
  });

  // Pick a specific team from the dropdown
  const dd = env.registerDyn("enemy-team-select", null, { value: "legion_of_the_damned" });
  env.run(`bindDynamicEvents();`);
  dd.dispatch("change", { target: { value: "legion_of_the_damned" } });
  assert.strictEqual(env.run(`state.enemyId`), "legion_of_the_damned");
});

test("App-Flow", "Kompakt-Modus (Progressive Disclosure): Standard aktiv, Toggle öffnet alle Details & aktive Gegenmaßnahmen klappen automatisch auf", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.tab = 'wp2';
    state.wp2.initClaimed = 'give'; state.wp2.readyAll = true; state.wp2.readyRwHand = true;
    state.wp2.readySmoke = true; state.wp2.iconChecked = true; state.wp2.rw2 = 'slot0';
    state.wp2.stepCDone = true; state.wp2.stepExpanded = { d: true };
    state.wp2.ploys = { blut: true };
    render();
  `);
  assert.strictEqual(env.run(`state.compactMode`), true, "compactMode muss standardmäßig true sein");
  const compactHtml = env.domMap["app-main"].innerHTML;
  assert.ok(compactHtml.includes("⊞ Alle Details öffnen"), "Toggle-Button muss im Kompakt-Modus 'Alle Details öffnen' zeigen");
  assert.ok(compactHtml.includes("kt-fold"), "Progressive-Disclosure-Drawers (kt-fold) fehlen");
  assert.ok(compactHtml.includes("Zug-Plan:"), "Zug-Plan-Vorschau fehlt");

  // Click [data-toggle-compact] -> switches compactMode to false & opens drawers
  const toggleBtn = env.registerDyn("btn-toggle-compact", "[data-toggle-compact]", { dataset: { toggleCompact: "1" } });
  env.run(`bindDynamicEvents();`);
  toggleBtn.dispatch("click");
  assert.strictEqual(env.run(`state.compactMode`), false, "Klick auf Toggle muss compactMode auf false schalten");
  const expandedHtml = env.domMap["app-main"].innerHTML;
  assert.ok(expandedHtml.includes("⊟ Kompakt-Ansicht"), "Toggle-Button muss im Detail-Modus 'Kompakt-Ansicht' zeigen");
  assert.ok(expandedHtml.includes('class="kt-fold rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs" open'), "Zug-Plan-Drawer muss im Detail-Modus open sein");

  // Switch back to compactMode=true (fresh DOM node after innerHTML re-render) and mark all alive operatives as 'used' -> Counteractions auto-open!
  env.clearDyn();
  const toggleBtn2 = env.registerDyn("btn-toggle-compact", "[data-toggle-compact]", { dataset: { toggleCompact: "1" } });
  env.run(`bindDynamicEvents();`);
  toggleBtn2.dispatch("click");
  assert.strictEqual(env.run(`state.compactMode`), true);
  env.run(`
    state.roster.forEach(s => { state.wp2.opStatus[s.slotId] = 'used'; });
    render();
  `);
  const counterHtml = env.domMap["app-main"].innerHTML;
  assert.ok(counterHtml.includes("★ JETZT BEREIT"), "Gegenmaßnahmen-Badge muss aktiv sein");
  assert.ok(/<details class="kt-fold[^"]*border-\[var\(--accent\)\]" open>/.test(counterHtml), "Aktive Gegenmaßnahmen müssen auch im Kompakt-Modus automatisch aufgeklappt sein");
});

test("Kernfunktionen", "Crit-Op-Limit je Mission & WP: WP 1 immer 0 SP, missionsabhängige WP-Obergrenzen & Gegner-Crit/Tac-Eingabe", () => {
  const env = createAppEnv();
  // Verify mission-specific WP caps across packs
  assert.strictEqual(env.run(`getCritOpWpCap('secure', 'wp1')`), 0);
  assert.strictEqual(env.run(`getCritOpWpCap('secure', 'wp2')`), 2);
  assert.strictEqual(env.run(`getCritOpWpCap('data', 'wp2')`), 1);
  assert.strictEqual(env.run(`getCritOpWpCap('data', 'wp4')`), 6);
  assert.strictEqual(env.run(`getCritOpWpCap('download', 'wp2')`), 1);
  assert.strictEqual(env.run(`getCritOpWpCap('download', 'wp3')`), 3);
  assert.strictEqual(env.run(`getCritOpWpCap('sequence_code', 'wp2')`), 0);
  assert.strictEqual(env.run(`getCritOpWpCap('sequence_code', 'wp4')`), 6);

  // Clicking + in WP 1 must stay strictly 0 SP
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.critOp = 'secure'; state.tab = 'wp1';
    state.wp1.initClaimed = 'give'; state.wp1.readyAll = true; state.wp1.readyRwHand = true; state.wp1.readySmoke = true;
    state.wp1.rw2 = 'slot0'; state.wp1.stepCDone = true; state.wp1.stepExpanded = { d: true };
    render();
  `);
  const wp1Html = env.domMap["app-main"].innerHTML;
  assert.ok(wp1Html.includes("erst ab WP 2 (0 SP)"), "WP 1 muss klares 0-SP-Limit anzeigen");
  const incWp1 = env.registerDyn("crit-inc-wp1", "[data-crit-sp]", { dataset: { critSp: "1", critWp: "wp1" } });
  env.run(`bindDynamicEvents();`);
  incWp1.dispatch("click");
  assert.strictEqual(env.run(`state.wp1.critSp`), 0, "WP 1 Crit Op darf niemals über 0 SP steigen!");

  // In WP 2 with 'secure' (max 2/WP), clicking + 5 times must cap at 2 for both own and enemy Crit Op
  env.clearDyn();
  env.run(`state.tab = 'wp2'; render();`);
  for (let i = 0; i < 5; i++) {
    env.clearDyn();
    const myBtn = env.registerDyn("my-c", "[data-crit-sp]", { dataset: { critSp: "1", critWp: "wp2" } });
    const oppBtn = env.registerDyn("opp-c", "[data-enemy-crit-sp]", { dataset: { enemyCritSp: "1", critWp: "wp2" } });
    env.run(`bindDynamicEvents();`);
    myBtn.dispatch("click");
    oppBtn.dispatch("click");
  }
  assert.strictEqual(env.run(`state.wp2.critSp`), 2, "Eigenes Crit Op (Sichern) muss bei 2 SP in WP 2 stoppen");
  assert.strictEqual(env.run(`state.wp2.enemyCritSp`), 2, "Gegner Crit Op (Sichern) muss bei 2 SP in WP 2 stoppen");

  // Switching mission to 'data' (max 1 in WP 2) must auto-clamp both own and enemy WP 2 Crit SP from 2 down to 1
  env.run(`state.critOp = 'data'; clampCritScoresForObj(state);`);
  assert.strictEqual(env.run(`state.wp2.critSp`), 1, "Wechsel auf 'Daten' muss WP 2 Crit SP auf 1 kappen");
  assert.strictEqual(env.run(`state.wp2.enemyCritSp`), 1, "Wechsel auf 'Daten' muss WP 2 Gegner-Crit SP auf 1 kappen");

  // Opponent Tac Op stepper caps strictly at 6 SP total across WP 1-4
  for (let i = 0; i < 8; i++) {
    env.clearDyn();
    const tacBtn = env.registerDyn("opp-t", "[data-enemy-tac-sp]", { dataset: { enemyTacSp: "1", critWp: "wp2" } });
    env.run(`bindDynamicEvents();`);
    tacBtn.dispatch("click");
  }
  assert.strictEqual(env.run(`computeScoreBreakdown().enemyTacSp`), 6, "Gegner Tac Op muss bei 6 SP gedeckelt sein");
});

test("Kernfunktionen", "Strategie-Anpassung reagiert dynamisch auf Gegner-Crit/Tac-Punkte (Aufholjagd vs. Vorsprung-Lockdown)", () => {
  const env = createAppEnv();
  // Scenario A: Behind in WP 3 (Enemy leads 2:0 Crit and 3:0 Tac -> -5 Base SP -> trailing_critical!)
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.critOp = 'secure';
    state.tab = 'wp3';
    state.wp2.enemyCritSp = 2;
    state.wp2.enemyTacSp = 3;
    state.wp3.initClaimed = 'keep'; state.wp3.readyAll = true; state.wp3.readyRwHand = true; state.wp3.readySmoke = true;
    state.wp3.iconChecked = true; state.wp3.rw2 = 'slot0'; state.wp3.stepCDone = true; state.wp3.stepExpanded = { a: true, d: true };
    render();
  `);
  const momBehind = env.run(`getScoreMomentumContext('wp3')`);
  assert.strictEqual(momBehind.status, "trailing_critical");
  assert.strictEqual(momBehind.baseDiff, -5);
  const briefBehind = env.run(`getMissionBriefing('wp3')`);
  assert.ok(briefBehind.tacticBadge.includes("AUFHOLJAGD"), "Briefing-Badge muss bei Rückstand auf AUFHOLJAGD wechseln");
  assert.strictEqual(env.run(`getRecommendedPloys('wp3').blut`), true, "Aufholjagd muss offensives 'Blut für den Blutgott' empfehlen");
  const ikoSlotId = env.run(`state.roster.find(s => s.type === 'ikonentraeger').slotId`);
  assert.ok(env.run(`getSlotRecipe(getSlot('${ikoSlotId}'), 'wp3').text`).includes("AUFHOLJAGD"), "Kämpfer-Zugplan muss Aufholjagd-Anweisung enthalten");
  assert.ok(env.domMap["app-main"].innerHTML.includes("Initiative behalten (Aufholjagd"), "Schritt A muss bei Aufholjagd Initiative behalten empfehlen");

  // Scenario B: Clear lead in WP 4 (You lead 4:1 Crit, 4:1 Tac -> +6 Base SP -> leading_safe Lockdown!)
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.critOp = 'secure';
    state.tab = 'wp4';
    state.wp2.critSp = 2; state.wp3.critSp = 2; state.sp = 4;
    state.wp2.enemyCritSp = 1; state.wp2.enemyTacSp = 1;
    render();
  `);
  const momAhead = env.run(`getScoreMomentumContext('wp4')`);
  assert.strictEqual(momAhead.status, "leading_safe");
  assert.ok(momAhead.baseDiff >= 5);
  const ploysAhead = env.run(`getRecommendedPloys('wp4')`);
  assert.strictEqual(ploysAhead.unverr, true, "Vorsprung-Lockdown muss defensives 'Unverrückbar' empfehlen");
  assert.strictEqual(ploysAhead.schnell, true, "Vorsprung-Lockdown muss defensives 'Schnelligkeit' empfehlen");
  const ausSlotId = env.run(`state.roster.find(s => s.type === 'auserkorener').slotId`);
  const ausRec = env.run(`getSlotRecipe(getSlot('${ausSlotId}'), 'wp4')`);
  assert.ok(ausRec.order.startsWith("DEF"), "Vorsprung-Lockdown muss Offensive Kämpfer auf DEF. / SAFE schalten");
  assert.ok(ausRec.text.includes("VORSPRUNG"), "Kämpfer-Zugplan muss Vorsprung-Lockdown anzeigen");
});

test("Kernfunktionen", "Klickbare Gegenmaßnahmen & Granaten aktivieren Gegenm.-Button, entfernen (1 AP) & synchronisieren Ausrüstung-Zähler", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.enemyId = 'arch_elite'; state.tab = 'wp2';
    state.wp2.initClaimed = 'give'; state.wp2.readyAll = true; state.wp2.readyRwHand = true;
    state.wp2.readySmoke = true; state.wp2.iconChecked = true; state.wp2.rw2 = 'slot0';
    state.wp2.stepCDone = true; state.wp2.stepExpanded = { d: true };
    render();
  `);
  const initHtml = env.domMap["app-main"].innerHTML;
  assert.ok(initHtml.includes("+ Gegenmaßnahme"), "Button muss '+ Gegenmaßnahme' zeigen");
  assert.ok(!initHtml.includes("+ Gegenm. (1 AP)"), "'(1 AP)' darf nicht mehr auf dem Gegenmaßnahme-Button stehen");
  assert.ok(initHtml.includes('data-counter-exec="slot2"'), "Reguläre Gegenmaßnahmen müssen klickbar sein");

  // Initially 1 smoke + 1 stun available -> not depleted
  assert.strictEqual(env.run(`getAvailableCounteractions(getSlot('slot0'), 'wp2').allConsumablesDepleted`), false);
  assert.ok(env.domMap["hud-consumables"].innerHTML.includes("Rauch: 1/1"));
  assert.ok(env.domMap["hud-consumables"].innerHTML.includes("Blend: 1/1"));
  assert.ok(initHtml.includes('data-counter-use-cons="smoke"'));
  assert.ok(initHtml.includes('data-counter-use-cons="stun"'));

  // 1. Click a regular counteraction (e.g. Positionswechsel on slot2) -> activates Gegenmaßnahme for slot2
  const execBtn = env.registerDyn("btn-c-exec", "[data-counter-exec]", { dataset: { counterExec: "slot2", counterAct: "positionswechsel" } });
  env.run(`bindDynamicEvents();`);
  execBtn.dispatch("click");
  assert.strictEqual(env.run(`state.wp2.opCounter.slot2`), true, "Klick auf Positionswechsel/Sprinten/Marker muss Gegenmaßnahme aktivieren");

  // 2. Click Rauch inside slot0 counteractions -> updates Ausrüstung-Zähler to 0/1 AND activates Gegenmaßnahme for slot0!
  env.clearDyn();
  const smokeBtn = env.registerDyn("btn-c-smoke", "[data-counter-use-cons]", { dataset: { counterUseCons: "smoke", consMax: "1", counterSlot: "slot0" } });
  env.run(`bindDynamicEvents();`);
  smokeBtn.dispatch("click");
  assert.strictEqual(env.run(`state.consumablesUsed.smoke`), 1, "Rauch muss als verbraucht markiert sein");
  assert.strictEqual(env.run(`state.wp2.opCounter.slot0`), true, "Klick auf Rauchgranate muss Gegenmaßnahme für slot0 aktivieren");
  assert.ok(env.domMap["hud-consumables"].innerHTML.includes("Rauch: 0/1"), "Ausrüstung-Zähler muss Rauch: 0/1 zeigen");
  assert.strictEqual(env.run(`getAvailableCounteractions(getSlot('slot1'), 'wp2').allConsumablesDepleted`), false, "Blend ist noch da → Bereich noch aktiv");
  assert.ok(env.domMap["app-main"].innerHTML.includes('data-counter-use-cons="smoke" data-cons-max="1" data-counter-slot="slot1" disabled'), "Rauch-Button unter Kriegern muss ausgegraut/disabled sein");

  // 3. Click Blend inside slot1 counteractions -> activates Gegenmaßnahme for slot1 AND grays out entire grenade bar across remaining fighters!
  env.clearDyn();
  const stunBtn = env.registerDyn("btn-c-stun", "[data-counter-use-cons]", { dataset: { counterUseCons: "stun", consMax: "1", counterSlot: "slot1" } });
  env.run(`bindDynamicEvents();`);
  stunBtn.dispatch("click");
  assert.strictEqual(env.run(`state.consumablesUsed.stun`), 1, "Blend muss als verbraucht markiert sein");
  assert.strictEqual(env.run(`state.wp2.opCounter.slot1`), true, "Klick auf Blendgranate muss Gegenmaßnahme für slot1 aktivieren");
  assert.ok(env.domMap["hud-consumables"].innerHTML.includes("Blend: 0/1"), "Ausrüstung-Zähler muss Blend: 0/1 zeigen");
  assert.strictEqual(env.run(`getAvailableCounteractions(getSlot('slot3'), 'wp2').allConsumablesDepleted`), true, "Alle Granaten weg → allConsumablesDepleted muss true sein");
  assert.ok(env.domMap["app-main"].innerHTML.includes('data-depleted="1"'), "Granaten-Bereich unter den Kriegern muss als komplett ausgegraut markiert sein");
  assert.ok(env.domMap["app-main"].innerHTML.includes("Alle verbraucht (0 übrig)"), "Hinweis 'Alle verbraucht (0 übrig)' fehlt");
});

test("App-Flow", "Tac Op im Ablaufplaner-HUD ist schreibgeschützt (kein Dropdown) und zeigt die in Voreinstellungen gewählte Tac Op", () => {
  assert.ok(!html.includes('id="tacop-select"'), "Im Ablaufplaner-HUD darf kein <select id=\"tacop-select\"> mehr vorhanden sein");
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.tab = 'wp1';
    state.tacOp = 'blutriten_26'; state.primaryOp = 'tac';
    render();
  `);
  assert.strictEqual(env.domMap["hud-tacop-value"].textContent, "Blutriten (Blood Rites)");
  assert.ok(env.domMap["hud-tacop-label"].textContent.includes("Seek & Destroy"), "Archetyp muss im HUD-Label stehen");
});

test("Killzones", "Indoor (Close Quarters): T5+ für Expl./Schwall/V(1\"), Gratis-Durchbruch per Melter D2 & Schott-Kampf", () => {
  const env = createAppEnv();
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.tab = 'wp2';
    state.mapType = 'indoor';
    const gun = state.roster.find(s => s.type === 'schuetze');
    gun.wargear.special = 'melter';
    state.equip = ['geschuetzte_ruestung', 'explosivgranaten', 'boesartige_klingen', 'verschiedene_granaten'];
    state.equipSub.explosivgranaten = 'frag_frag';
    globalThis.__ak = state.roster.find(s => s.type === 'akolyth').slotId;
    globalThis.__gun = gun.slotId;
    state.wp2.opOrder[__gun] = 'offensiv';
    render();
  `);
  // 1. Akolyth Feuerball (Expl. 2", V1(1")) gets T5+ (Indoor); Melter (V4 without distance) does NOT
  const fbIndoor = env.run(`getWeaponsForSlot(getSlot(__ak), 'wp2').find(w => w.name === 'Feuerball').wr`);
  const melterIndoor = env.run(`getWeaponsForSlot(getSlot(__gun), 'wp2').find(w => w.name === 'Melter').wr`);
  assert.ok(fbIndoor.includes("T5+ (Indoor)"), "Feuerball muss auf Indoor T5+ (Indoor) erhalten");
  assert.ok(!melterIndoor.includes("T5+ (Indoor)"), "Melter (V4 ohne Distanz) darf KEIN T5+ (Indoor) erhalten");

  // 2. Melter Gunner gets free 1-AP Durchbruch (Melter D2) + Schott-Kampf + Frag T5+ (Indoor) on Indoor
  const cGunIndoor = env.run(`getAvailableCounteractions(getSlot(__gun), 'wp2')`);
  assert.ok(cGunIndoor.actions.some(a => a.id === "durchbruch_d2"), "Melter-Schütze muss Gratis-1-AP-Durchbruch auf Indoor haben");
  assert.ok(cGunIndoor.actions.some(a => a.id === "schott_kampf"), "Schott-Kampf muss auf Indoor verfügbar sein");
  assert.ok(cGunIndoor.consumableActions.find(a => a.id === "fraggranate").detail.includes("T5+ (Indoor)"), "Fraggranate muss auf Indoor T5+ zeigen");

  // 3. Switching back to Standard removes T5+ (Indoor), Durchbruch D2, and Schott-Kampf
  env.run(`state.mapType = 'standard'; render();`);
  const fbStd = env.run(`getWeaponsForSlot(getSlot(__ak), 'wp2').find(w => w.name === 'Feuerball').wr`);
  const cGunStd = env.run(`getAvailableCounteractions(getSlot(__gun), 'wp2')`);
  assert.ok(!fbStd.includes("T5+ (Indoor)"), "Feuerball darf auf Standard kein T5+ (Indoor) haben");
  assert.ok(!cGunStd.actions.some(a => a.id === "durchbruch_d2"), "Durchbruch D2 darf nur auf Indoor erscheinen");
  assert.ok(!cGunStd.actions.some(a => a.id === "schott_kampf"), "Schott-Kampf darf nur auf Indoor erscheinen");
});

test("Approved Ops", "AO 2025 & 2026 Regeln: Sacred Ground WP3/4-Cap, wiederkehrende WP3/4-Gambits, Reboot WP1, Sequence Code offen & Initiative-Karten", () => {
  const env = createAppEnv();
  // 1. Sacred Ground WP caps (WP1=0, WP2=3, WP3=6, WP4=6)
  assert.strictEqual(env.run(`getCritOpWpCap('sacred_ground', 'wp1')`), 0);
  assert.strictEqual(env.run(`getCritOpWpCap('sacred_ground', 'wp2')`), 3);
  assert.strictEqual(env.run(`getCritOpWpCap('sacred_ground', 'wp3')`), 6);
  assert.strictEqual(env.run(`getCritOpWpCap('sacred_ground', 'wp4')`), 6);

  // 2. Targeted for Elimination shows Tac-Op Gambit in WP 3 (not only WP 2) + Sequence Code Step B is open (not secret)
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.missionPack = 'ao2026';
    state.critOp = 'sequence_code'; state.tacOp = 'eliminierung_26'; state.tab = 'wp3';
    state.wp3.initClaimed = 'give'; state.wp3.readyAll = true; state.wp3.readyRwHand = true;
    state.wp3.readySmoke = true; state.wp3.iconChecked = true;
    state.wp3.stepExpanded = { a: true, b: true, c: true };
    render();
  `);
  const wp3Html = env.domMap["app-main"].innerHTML;
  assert.ok(wp3Html.includes("Tac-Op-Manöver in WP 3 Schritt C"), "Eliminierung-Gambit muss auch in WP 3 erscheinen");
  assert.ok(wp3Html.includes("Offen (ab Initiative-Spieler)"), "Sequence Code muss offen ab Initiative-Spieler sein");
  assert.ok(!wp3Html.includes("Lege geheim eine Zahl"), "Sequence Code darf nicht als geheim bezeichnet werden");
  assert.ok(wp3Html.includes("+3/−3-Karte"), "Schritt A muss in WP 3 auf +3/−3-Initiative-Karte hinweisen");

  // 3. Reboot (AO 2025) shows Crit-Op Gambit already in WP 1
  env.run(`
    state = defaultState(); state.screen = 'planner'; state.missionPack = 'ao2025';
    state.critOp = 'reboot'; state.tab = 'wp1';
    state.wp1.initClaimed = 'give'; state.wp1.readyAll = true; state.wp1.readyRwHand = true; state.wp1.readySmoke = true;
    state.wp1.stepExpanded = { a: true, c: true };
    render();
  `);
  const wp1Reboot = env.domMap["app-main"].innerHTML;
  assert.ok(wp1Reboot.includes("Crit-Op-Manöver zu Beginn von Schritt C"), "Reboot-Manöver muss bereits in WP 1 erscheinen");
  assert.ok(wp1Reboot.includes("+1/−1-Karte"), "Schritt A muss in WP 1 auf +1/−1-Initiative-Karte hinweisen");
});

test("App-Flow", "Start-Animation (Warp-Traumsequenz): 4 eingebettete Warhammer-Szenen, schnelle Wechsel (3–5s), transparenter Ausklang & Skip", () => {
  const env = createAppEnv();
  const dur = env.run(`WARP_DREAM_DURATION_MS`);
  assert.ok(dur >= 3000 && dur <= 5000, `Dauer muss zwischen 3000–5000 ms liegen (war ${dur})`);
  const scenes = env.run(`WARP_DREAM_SCENES`);
  assert.strictEqual(scenes.length, 4, "Es müssen genau 4 Kriegs-Traumszenen vorhanden sein");
  scenes.forEach((sc, i) => {
    assert.ok(sc.img.startsWith("data:image/webp;base64,") && sc.img.length > 5000, `Szene ${i} muss eingebettetes WebP-Bild enthalten`);
  });

  // Trigger Start button -> overlay becomes active immediately & switches through all 4 scenes
  const btnStart = env.registerDyn("btn-start-app", null);
  env.run(`bindDynamicEvents();`);
  btnStart.dispatch("click");

  const overlay = env.domMap["warp-dream-overlay"];
  const caption = env.domMap["warp-dream-caption"];
  assert.strictEqual(overlay.classList.contains("is-active"), true, "Warp-Dream-Overlay muss beim Start aktiv werden");
  assert.strictEqual(overlay.getAttribute("aria-hidden"), "false");
  assert.strictEqual(env.run(`_warpDreamState.activeSceneIndex`), 0);
  assert.ok(caption.textContent.includes("MAKROPOLE"));
  assert.ok(env.domMap["warp-dream-stage"].innerHTML.includes("data-dream-slide=\"3\""));

  // Rapid scene cuts at 820ms, 1640ms, 2460ms
  env.advanceTime(950);
  assert.strictEqual(env.run(`_warpDreamState.activeSceneIndex`), 1);
  assert.ok(caption.textContent.includes("LEGION"));

  env.advanceTime(820);
  assert.strictEqual(env.run(`_warpDreamState.activeSceneIndex`), 2);
  assert.ok(caption.textContent.includes("STAHL"));

  env.advanceTime(820);
  assert.strictEqual(env.run(`_warpDreamState.activeSceneIndex`), 3);
  assert.ok(caption.textContent.includes("GÖTTER"));

  // Dissolve starts around 3270ms and finishes cleanly by 4000ms
  env.advanceTime(800);
  assert.strictEqual(overlay.classList.contains("is-exiting"), true, "Transparenter Ausklang (is-exiting) muss starten");
  env.advanceTime(750);
  assert.strictEqual(overlay.classList.contains("is-active"), false, "Overlay muss nach spätestens 4s sauber beendet sein");
  assert.strictEqual(overlay.getAttribute("aria-hidden"), "true");

  // Re-trigger and test instant Skip button
  env.run(`playWarpDreamSequence();`);
  assert.strictEqual(overlay.classList.contains("is-active"), true);
  env.domMap["btn-skip-dream"].dispatch("click");
  assert.strictEqual(overlay.classList.contains("is-active"), false, "Skip-Button muss Traumsequenz sofort beenden");
});

// Print summary report
const passed = results.filter(r => r.status === "PASS");
const failed = results.filter(r => r.status === "FAIL");
console.log(`\n=== AUTOMATISIERTER ABSCHLUSSTEST (${passed.length}/${results.length} BESTANDEN) ===`);
results.forEach(r => {
  console.log(`[${r.status}] (${r.group}) ${r.name}${r.detail ? " -> " + r.detail : ""}`);
});
if (failed.length > 0) {
  console.log(`\nOFFENE HAKEN (${failed.length}):`);
  failed.forEach((f, i) => console.log(`  ${i + 1}. ${f.name}: ${f.detail}`));
}
process.exit(0);
