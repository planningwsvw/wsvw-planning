# WSVW Planningtool

Planningstool voor de jeugdteams van WV Wolphaartsdijk: kalender, aanwezigheid, trainers, ribs en kosten per deelname.
Gebaseerd op de mockup van Arjan Rijnaard (v36, mei 2026).

## Hoe het in elkaar zit

| Onderdeel | Waar | Wat |
| --- | --- | --- |
| Website | deze map (`index.html`, `css/`, `js/`, `img/`) | Wat gebruikers zien. Gewone HTML en JavaScript, geen bouwstap nodig. |
| Database en inloggen | Supabase, project in organisatie "WSVW Jeugd" (account jeugd@wsvw.com) | Alle gegevens, inloggen met e-mailcode, rechten per rol. |
| Databasestructuur | `supabase/migrations/` | Genummerde SQL-scripts. Elke wijziging aan de database komt hier als nieuw script bij. |

## Bestanden per onderdeel (`js/`)

De volgorde van laden staat onderaan `index.html` en is belangrijk.

| Bestand | Onderdeel |
| --- | --- |
| `config.js` | Adres en openbare sleutel van Supabase |
| `gegevens.js` | Haalt gegevens uit Supabase en slaat wijzigingen op |
| `basis.js` | Gedeelde variabelen |
| `helpers.js` | Rollen en rechten in het scherm, datumfuncties |
| `login.js` | Inloggen met e-mailcode |
| `rollen.js` | Menu en wisselen tussen rollen |
| `kalender.js` | Kalender |
| `activiteit-venster.js` | Venster van een activiteit: aanwezigheid, gasten, ribs |
| `activiteiten.js` | Tabblad Activiteiten |
| `gebruikers.js`, `teams.js`, `teammanagers.js` | Beheer van personen en teams |
| `trainer-keuze.js`, `trainer-inzet.js` | Trainers |
| `financieel.js`, `factureren.js` | Kosten en facturen |
| `profiel.js` | Mijn profiel, agenda-export |
| `excel-activiteiten.js`, `excel-gebruikers.js` | Importeren uit Excel |
| `tabellen.js` | Sorteren van tabellen |
| `start.js` | Start de app (als laatste geladen) |

## Wat er in deze versie wordt opgeslagen

- Aanwezigheid (Ja / Nee / ??), ook voor gasten
- Beschikbaarheid van trainers

Andere wijzigingen (activiteiten, personen, ribs, tarieven) werken in het scherm maar worden nog niet bewaard. Die komen in fase 4.

## Rechten

De rechten staan in de database (`001_basis.sql`, Row Level Security). Ook wie de website omzeilt, kan alleen zien en wijzigen wat bij zijn rol hoort. Voorbeelden:

- Een ouder ziet en wijzigt alleen gegevens van zijn eigen kinderen (ook als dat er meerdere zijn).
- Een teammanager beheert alleen zijn eigen teams.
- De technische commissie kan activiteiten in het verleden niet meer wijzigen.

## Een wijziging doorvoeren

1. Wijzig het bestand van het onderdeel (bijvoorbeeld `js/kalender.js`).
2. Is er een databasewijziging nodig? Maak een nieuw script `supabase/migrations/00X_omschrijving.sql` en voer het uit in de SQL Editor van Supabase.
3. Test eerst op het testadres, zet het daarna live.

## Nieuwe gebruiker toevoegen (tijdelijk, tot het beheerscherm opslaat)

1. Voeg een regel toe aan de tabel `profielen` in Supabase (Table Editor), met naam, e-mail, hoofdrol en team.
2. Ga naar Authentication > Users > "Invite user" en vul hetzelfde e-mailadres in.
3. De persoon wordt bij de eerste keer inloggen automatisch aan het profiel gekoppeld.
