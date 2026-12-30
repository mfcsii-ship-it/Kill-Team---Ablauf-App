# Abschlusstest-Checkliste — LEGIONEN Tisch-Ablaufplan

Diese Checkliste deckt den kompletten Funktions-, Sonderfall-, Offline- und Spieltisch-Test für [legionen_tisch_ablaufplan.html](file:///home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/9527f34a-18aa-4131-b490-5ad277aa1cc2/legionen_tisch_ablaufplan.html) ab.

> [!TIP]
> Die automatisierte Test-Suite lässt sich jederzeit im Terminal erneut starten:
> ```bash
> node /home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/9527f34a-18aa-4131-b490-5ad277aa1cc2/scratch/test_ablaufplan_e2e.js
> ```

---

## 1. Kernfunktionen (Kompletter Turnier-Durchlauf)

### A. Gegner & Spielfeld (Reiter `1. Gegner`)
- [ ] App startet sauber auf **1. Gegner** ohne Konsolenfehler.
- [ ] Wechsel zwischen den 3 Kartentypen (**Standard / Volkus**, **Offenes Feld**, **Indoor / Eng**) aktualisiert `★`-Empfehlungen (z. B. Leitern vs. Barrikaden vs. Indoor-Wachsamkeit).
- [ ] Auswahl eines **Archetyps** und eines **konkreten Teams** (z. B. *Legion of the Damned*, *Todeskorps*) aktualisiert HUD, Gegner-Stärkeleiste und Kill-Breakpoints.
- [ ] Suche (`#enemy-search`) filtert ruckelfrei, ohne Fokusverlust oder Tastatur-Flackern.

### B. Missionspaket & 3-Säulen-Setup (Reiter `2. Mission & Paket`)
- [ ] Wechsel zwischen **Approved Ops 2026**, **Approved Ops 2025** und **Kill Team 3. Edition (2024)** schaltet jeweils die 9 zugehörigen Crit Ops und 6 LEGIONEN Tac Ops (Seek & Destroy + Security) um.
- [ ] **Kill-Op-Tabelle** zeigt bei 6-Mann-Gegnern exakt den Unterschied: **AO 2026** Stufe 3 ab **3 Kills** vs. **2024/2025** Stufe 3 ab **4 Kills**.
- [ ] **Primäreinsatz (Primary Op)** lässt sich wählen (`Crit` / `Kill` / `Tac`) und spiegelt sich im HUD und in WP 1 Schritt C wider.
- [ ] Bei **KT 3. Edition (2024)** erscheint in Phase 0 der **Scouting-Schritt**-Hinweis.

### C. Team, Ausrüstung & Vorlagen (Reiter `3. Team & Ausrüstung` & `Vorlagen`)
- [ ] Auswahlfelder erscheinen nur bei echten Waffen-/Ausrüstungsoptionen; max. 4 Ausrüstungen wählbar.
- [ ] Speichern, Laden und Löschen eigener Vorlagen bleibt nach Seiten-Reload (`F5`) erhalten.
- [ ] Laden einer 2025er Profi-Vorlage im **AO-2026**-Modus zeigt oben das Hinweis-Banner zur automatischen Tac-Op-Anpassung.
- [ ] **JSON-Backup Export → Reset → Import** stellt Spielstand & Vorlagen vollständig wieder her.

### D. Wendepunkte WP 1–4 (Ablauf, BP, RW 2+, Gegenmaßnahmen)
- [ ] **Mini-Mission-Briefing** passt sich live an eigene Verluste (`≤3/6 Marines`), Gegner-Kills, BP-Stand, Crit/Kill/Tac Op und Primäreinsatz an.
- [ ] **Gestufter Ablauf A → B → C → D:** Schritte B, C und D sind gesperrt/ausgegraut bis der jeweilige Vorschritt erledigt ist (Vorschau per Klick bleibt möglich).
- [ ] **Schritt B:** 1-Klick-Button **„✓ Alle Bereit-Checks auf einmal abhaken“** funktioniert; **Ikonenträger (+1 BP)** wird ab WP 2 explizit *vor* den Listen abgefragt und sofort aufs BP-Konto gebucht.
- [ ] **Schritt C — RW 2+:** Zeigt in **allen 4 WP (inkl. WP 3 & WP 4)** immer **★ #1** inkl. Begründung & **☆ #2** an — auch wenn Standard-Träger bereits tot sind; toter Gesandter wird nie empfohlen; Dämon-Gesalbter verliert Missions-Priorität.
- [ ] **Harte 0-BP-Sperre:** Bei `0 BP` färbt sich das BP-Konto rot; Strategielisten, Gefechtslisten und **Befehlswiederholungswurf** sind `disabled` und ausgegraut; bereits aktive Listen lassen sich rückbuchen (`+1 BP`); Plasma-Träger warnen vor *„Heiß“* ohne Reroll.
- [ ] **Schritt D — Gegenmaßnahmen:** Zeigt ASTARTES-Defensiv-Gegenmaßnahmen, aktive 1-AP-Crit-/Tac-Ops (blockiert bei *Dämon aktiv*), `Frei` vs. `Gebunden ≤1"` und Indoor-`Wachsam`.
- [ ] **Rundenende-Wertung:** Crit-Op-SP (`−`/`+`, *Codesequenz* 1–6 Straße), Tac-Op-SP (inkl. WP-Buchungsanzeige, 6-SP-Deckel & `−1 SP`-Undo) und **WP 4 abschließen → Auswertung**.

### E. Gesamtauswertung (Reiter `Auswertung`, max. 21 SP)
- [ ] Exakte Berechnung: `Crit (0–6) + Kill (0–6 inkl. Führung) + Tac (0–6) + ceil(Primär / 2) (0–3) = max. 21 SP`.
- [ ] **Tabling-Erkennung** bei 0 aktiven Gegnern (Stufe 5/5 + Badge *„GEGNER GETABLET!“*).
- [ ] Vergleich gegen **Gegner-SP** zeigt korrekt *SIEG*, *UNENTSCHIEDEN* oder *NIEDERLAGE*.

---

## 2. Sonderfälle & Stresstests

### Leere Eingaben
- [ ] **Vorlagenname leer / nur Leerzeichen (`"   "`):** Wird beim Speichern automatisch zu `Eigenes Team 1` (kein leerer Titel).
- [ ] **Gegnersuche leer (`""`):** Zeigt alle Teams der gewählten Fraktion ohne Fehlermeldung.
- [ ] **Backup-Import mit leerem Textfeld:** Zeigt klare Warnung (*„Bitte füge zuerst ein Backup-JSON…“*) statt Fehler.
- [ ] **Gegner-SP in Auswertung geleert:** Entfernt sauber das Sieg/Niederlage-Badge (`null`, kein `0` oder `NaN`).
- [ ] **Keine Gegnerwahl (`enemyId === null`):** Aufstellung, WP 1–4 und Auswertung rendern trotzdem fehlerfrei mit Hinweis-Banner.

### Fehlende Internetverbindung & Server nicht erreichbar
- [ ] **Flugmodus / blockiertes `gstatic.com`-CDN:** Beim Laden erscheint automatisch das gelbe **Offline-Modus-Banner** und aktiviert `body.offline-mode` (schlankes lokales Basis-CSS für Karten, Rahmen, Buttons & Inputs); alle Berechnungen, Zähler und Buttons bleiben voll funktionsfähig.
- [ ] **Kein Backend-Server erforderlich:** Die Datei funktioniert rein lokal via `file://` ohne API-Timeouts.
- [ ] **Zwischenablage blockiert (`navigator.clipboard` verweigert):** Backup-Export füllt das Textfeld trotzdem und meldet freundlich, manuell zu kopieren.

### Browser-Speicher & korrupte Daten
- [ ] **Inkognito-Modus / `localStorage` voll (`QuotaExceededError`):** App stürzt nicht ab, sondern zeigt eine verständliche gelbe Speicher-Warnung.
- [ ] **Kaputtes JSON im `localStorage` oder Backup-Import (`"{kaputt"`):** Wird sauber abgefangen und meldet eine verständliche Fehlermeldung statt weißem Bildschirm.
- [ ] **Manipulierte/veraltete Speicherstände** (unbekannter `tab`, gelöschter `slot.type`, `equip` kein Array, ungültiger `mapType`, negative/`NaN` BP/SP, defekte `customPresets`): Werden automatisch auf gültige Werte repariert.
- [ ] **Notfall-Recovery:** Bei einem unerwarteten Render-Fehler erscheint die rote Reparatur-Karte (*„Sicher zur Startseite“* / *„Spielstand reparieren“*).

### Sehr lange Texte
- [ ] **Sehr langer Vorlagenname (5.000 Zeichen):** Wird über `maxlength="60"` und im Speicher-Handler sofort auf max. 60 Zeichen gekürzt (inkl. Hinweis-Banner).
- [ ] **Sehr langer Suchbegriff (10.000 Zeichen) in Gegnersuche:** Antwortzeit `< 50 ms`, saubere Anzeige *„Kein Team gefunden“*.
- [ ] **Sehr viele gespeicherte Vorlagen (z. B. 20+):** Seite bleibt scrollbar, Löschen & Backup bleiben reaktionsschnell.

### Sonderzeichen, Umlaute, Emojis & XSS
- [ ] **Umlaute & Sonderzeichen** (`ÄÖÜäöüß`, `&`, `"`, `'`, `—`, `/`, `\`, Emojis `🔥★`) in Vorlagenname, Suche und Backup-Roundtrip bleiben korrekt erhalten.
- [ ] **HTML/XSS-Eingaben** (`<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`) werden überall via `esc()` als harmloser Klartext dargestellt — keine Skriptausführung!
- [ ] **RegEx-Sonderzeichen** (`[.*+?^${}()|[\]\\]`) in der Gegnersuche lösen keinen Absturz aus.
- [ ] **Dateiname / Pfad:** Die HTML-Datei selbst (`legionen_tisch_ablaufplan.html`) verwendet reine ASCII-Zeichen ohne Umlaute/Leerzeichen (sicher auf Windows, macOS, Linux, iOS & Android).

---

## 3. Mobil- & Spieltisch-Check (Manuelle Sichtprüfung)
- [ ] Auf Smartphone-Breite (`~375 px`) keine abgeschnittenen Buttons; Tab-Leiste horizontal wischbar.
- [ ] **Sticky Mini-HUD** bleibt in WP 1–4 beim Scrollen zu Kämpfer 5 & 6 sauber sichtbar; `−`/`+` BP-Tasten funktionieren direkt dort.
- [ ] **Hell- & Dunkelmodus:** Alle Kontraste, Rahmen (`--error`, `--warning`, `--success`, `--primary`) und deaktivierte `0 BP`-Buttons sind klar unterscheidbar.
- [ ] **Performance:** Schnelles Durchklicken von LP, Kills, Strategielisten und Gegnersuche ohne Verzögerung.

---

## 4. Ergebnis des automatisierten Testlaufs (Stand: 28.12.2026)

**Ergebnis: 20 von 20 automatisierten Tests bestanden — 0 offene Haken!**

| Bereich | Testfall | Status |
|---|---|---|
| Kernfunktionen | Alle 3 Missionspakete (9 Crit Ops, 6 LEGIONEN Tac Ops je Paket) | **PASS** |
| Kernfunktionen | Kill-Op-Tabellen-Unterschied 2026 vs. 2024/2025 (6 Modelle, 3 Kills) | **PASS** |
| Kernfunktionen | Strenge 0-BP-Sperre (Listen, Gefechtslisten, Reroll, Plasma, Gegenm.) | **PASS** |
| Kernfunktionen | Sequenzielles A → B → C → D Gating + 1-Klick Schritt B | **PASS** |
| Kernfunktionen | Dynamische RW-2+-Empfehlung in WP 1–4 (inkl. Ausfall Standard-Träger) | **PASS** |
| Kernfunktionen | Gesamtauswertung 21 SP, Codesequenz-Straße, Tabling & Sieg/Niederlage | **PASS** |
| Kernfunktionen | Gegenmaßnahmen (ASTARTES Defensiv, 1-AP Crit/Tac, Dämon-Sperre) | **PASS** |
| Leere Eingaben | Leerer Vorlagenname → Fallback `Eigenes Team 1` | **PASS** |
| Leere Eingaben | Leeres Backup-Import-Feld → verständliche Warnung | **PASS** |
| Leere Eingaben | Leere / zu große Gegner-SP (`99` → auf `21` geklemmt + Warnung) | **PASS** |
| Offline / Server | Fehlendes Tailwind-CDN → `offline-mode` Basis-CSS & Offline-Hinweis | **PASS** |
| Offline / Server | Blockierter `localStorage` → verständliche Speicher-Warnung | **PASS** |
| Sehr lange Texte | 5.000-Zeichen Vorlagenname beim direkten Speichern auf 60 Zeichen gekappt | **PASS** |
| Sehr lange Texte | 10.000-Zeichen Suchbegriff (`< 50 ms`, kein Absturz) | **PASS** |
| Sonderzeichen / XSS | `<img onerror=...>`, Umlaute `ÄÖÜß`, Anführungszeichen, RegEx-Zeichen | **PASS** |
| Korrupte Daten | Defektes Backup-JSON → klare Fehlermeldung | **PASS** |
| Korrupte Daten | Alle 10 korrupten `localStorage`-Strukturen ohne Absturz repariert | **PASS** |
| Backup Roundtrip | Export → Import inkl. Umlauten exakt wiederhergestellt | **PASS** |
| UX-Edge-Case | Gegner-SP-Eingabe live beim Tippen (`input`, sofortiges Sieg/Niederlage-Badge) | **PASS** |
| Performance | Per-Render-Cache in WP 2 (`ectx: 1`, `killOp: 1`, `recipe: 6`, `weapons: 6`) | **PASS** |

