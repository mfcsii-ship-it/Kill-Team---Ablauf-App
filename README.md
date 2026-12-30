# Kill-Team---Ablauf-App

Taktischer Tisch-Ablaufplan & Gefechts-Assistent für **Warhammer 40.000: Kill Team (3. Edition)** — im dunklen, modernen **Obsidian Forge**-Design, komplett lokal & offline-fähig als eigenständige Single-File-Web-App ([`index.html`](./index.html)).

## Funktionsumfang

- **Startscreen & Beenden-Screen:** Aufgeräumter Einstieg mit **Programm starten**, **Beenden** und automatischer Erkennung laufender Partien (**Partie fortsetzen**).
- **Voreinstellungen (Pre-Game Setup):** Einheitlicher Konfigurationsscreen vor dem Gefecht für:
  - **Spielfeld / Killzone (Map):** Standard / Ruinen, Offenes Feld, Indoor / Eng
  - **Gegner:** 5 Schnell-Archetypen + Suche über 50 Kill Teams der 3. Edition inkl. automatischer `★`-Optimum-Empfehlungen
  - **Missionspaket:** *Kill Team 3. Ed. (2024)*, *Approved Ops 2025* und *Approved Ops 2026* (Crit Op, Kill Op, Tac Op & Primäreinsatz bis 21 SP)
  - **Eigenes Team & Vorlagen:** Kämpfer-Slots, regelkonforme Waffenwahl, Male des Chaos, 4/15 Ausrüstungen, eigene Team-Vorlagen & JSON-Backup (Export/Import)
- **Geführter Ablaufplaner (Aufstellung → WP 1–4 → Auswertung):**
  - Sequenzielles **A → B → C → D Gating** (Initiative → Bereit inkl. Ikonenträger-BP → Strategiephase → Gefechtsphase)
  - **Live-BP-Konto** mit strenger 0-BP-Sperre für Strategielisten, Gefechtslisten & Befehlswiederholungen
  - **Dynamische Multi-Faktor-RW-2+-Empfehlung** über alle Wendepunkte 1–4
  - **⚡ Aktive Effekte in Schritt D:** Hervorgehobenes Runden-Board + eigene Effekt-Box direkt auf jeder Kämpferkarte (nach Auslöser wie *Wenn Gegner schießt*, *Nahkampf*, *Schaden/Save*, inkl. Mal-Filterung & automatischem Ablauf bei `solange BEREIT`) — generisch über `PLAYER_TEAM_RULES` für zukünftige eigene Teams erweiterbar
  - **Live-Gegenmaßnahmen** pro Kämpfer (ASTARTES-Defensiv-Regel, aktive 1-AP-Missionsaktionen, Dämon-Sperre) & **Gegner-Kill-Counter**
  - **21-SP-Gesamtauswertung** (Crit + Kill + Tac + Primäreinsatz + Tabling & Live-Gegner-SP-Vergleich)

## Nutzung

### Direkt im Browser (ohne Build / ohne Server)
Öffne einfach [`index.html`](./index.html) direkt im Browser (Desktop, Tablet oder Handy). Alle Daten, Spielstände und eigene Team-Vorlagen werden lokal im Browser (`localStorage`) gespeichert. Ohne Internetverbindung greift automatisch ein integriertes Offline-Layout.

### GitHub Pages (optional)
Aktiviere unter **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / `/root`)** GitHub Pages, um die App direkt über deinen Browser/Smartphone am Spieltisch zu öffnen.

## Automatisierte Tests ausführen

Benötigt Node.js (ab v18, keine externen npm-Pakete erforderlich):

```bash
node tests/test_ablaufplan_e2e.js
```

Die Suite prüft **29 automatisierte E2E-Tests** (Kernfunktionen, 3-Stufen-Flow, Aktive Effekte & Multi-Team-Engine, Sonderfälle wie leere Eingaben, Offline-Modus, 5.000–10.000-Zeichen-Texte, Umlaute/XSS, korruptes `localStorage`, JSON-Backup-Roundtrip und Render-Caching). Siehe auch [`docs/abschlusstest_checkliste.md`](./docs/abschlusstest_checkliste.md).
