# WSVW Planningtool

Planningstool voor de jeugdteams van WV Wolphaartsdijk: kalender, aanwezigheid, trainers, ribs en kosten per deelname.
Gebaseerd op de mockup van Arjan Rijnaard (v36, mei 2026).

## Hoe het in elkaar zit

| Onderdeel | Waar | Wat |
| --- | --- | --- |
| Website | deze map (`index.html`, `css/`, `js/`, `img/`) | Wat gebruikers zien. Gewone HTML en JavaScript, geen bouwstap nodig. |
| Database en inloggen | Supabase, project in organisatie "WSVW Jeugd" (account jeugd@wsvw.com) | Alle gegevens, inloggen (wachtwoord of e-mailcode), rechten per rol. |
| Databasestructuur | `supabase/migrations/` | Genummerde SQL-scripts. Elke wijziging aan de database komt hier als nieuw script bij. |

## Bestanden per onderdeel (`js/`)

De volgorde van laden staat onderaan `index.html` en is belangrijk.

| Bestand | Onderdeel |
| --- | --- |
| `config.js` | Adres en openbare sleutel van Supabase |
| `gegevens.js` | Haalt gegevens uit Supabase; slaat aanwezigheid en beschikbaarheid op |
| `bewaren.js` | Slaat alle andere wijzigingen op. Een scherm wijzigt `DB` en roept daarna `bewaar()` aan |
| `basis.js` | Gedeelde variabelen |
| `helpers.js` | Rollen en rechten in het scherm, datumfuncties |
| `login.js` | Inloggen met wachtwoord of e-mailcode (`LOGIN_STANDAARD` bepaalt wat voorop staat) |
| `rollen.js` | Menu en wisselen tussen rollen |
| `kalender.js` | Kalender (maandoverzicht) |
| `kalender-lijst.js` | Kalender als lijst op de telefoon, met Ja / Nee direct erbij |
| `activiteit-venster.js` | Venster van een activiteit: aanwezigheid, gasten, ribs |
| `activiteiten.js` | Tabblad Activiteiten |
| `gebruikers.js`, `teams.js`, `teammanagers.js` | Beheer van personen en teams |
| `trainer-keuze.js`, `trainer-inzet.js` | Trainers |
| `financieel.js`, `factureren.js` | Kosten en facturen |
| `profiel.js` | Mijn profiel, agenda-export |
| `excel-activiteiten.js`, `excel-gebruikers.js` | Importeren uit Excel |
| `tabellen.js` | Sorteren van tabellen |
| `start.js` | Start de app (als laatste geladen) |

## Telefoon

Alle aanpassingen voor telefoons (tot 700 px breed) staan in `css/mobiel.css`, dat na `app.css` wordt geladen. Knoppen zijn daar minstens 44 px hoog en invoervelden 16 px, anders zoomt een iPhone in.

## Wat er in deze versie wordt opgeslagen

Alles: activiteiten, aanwezigheid, gasten, personen, teams, teammanagers, ribs, toewijzingen, tarieven en je eigen profiel.

Lukt opslaan niet, dan verschijnt een melding en komt de laatst bewaarde stand terug op het scherm.

## Rechten

De rechten staan in de database (`001_basis.sql`, Row Level Security). Ook wie de website omzeilt, kan alleen zien en wijzigen wat bij zijn rol hoort. Voorbeelden:

- Een ouder ziet en wijzigt alleen gegevens van zijn eigen kinderen (ook als dat er meerdere zijn).
- Een teammanager beheert alleen zijn eigen teams.
- De technische commissie kan activiteiten in het verleden niet meer wijzigen.

## Een wijziging doorvoeren

1. Wijzig het bestand van het onderdeel (bijvoorbeeld `js/kalender.js`).
2. Is er een databasewijziging nodig? Maak een nieuw script `supabase/migrations/00X_omschrijving.sql` en voer het uit in de SQL Editor van Supabase.
3. Test eerst op het testadres, zet het daarna live.

## Nieuwe gebruiker toevoegen

1. Voeg de persoon toe in de tool, bij Gebruikers.
2. Ga naar Authentication > Users > "Invite user" en vul hetzelfde e-mailadres in.
3. De persoon wordt automatisch aan het profiel gekoppeld zodra het account is aangemaakt.

## Inloggen met wachtwoord (zolang het mailen nog niet is ingeregeld)

De gebruikersnaam is het e-mailadres. Er wordt geen mail verstuurd.

1. Maak eerst het profiel aan. Voor bestuurders: vul `bestuurders-toevoegen.sql` in en voer het uit in de SQL Editor. Zet de ingevulde versie niet op GitHub (openbaar, persoonsgegevens).
2. Ga naar Authentication > Users > "Add user" > "Create new user". Vul hetzelfde e-mailadres en een eigen, sterk wachtwoord per persoon in en zet "Auto Confirm User" aan.
3. Laat "Allow new users to sign up" uit staan.

Wie kan inloggen, wijzigt zijn wachtwoord zelf bij Mijn profiel.

Wachtwoord vergeten: zolang er geen mail is, moet de beheerder dit in Supabase oplossen. Dat kan door het account bij Users te verwijderen en opnieuw aan te maken; het profiel blijft bestaan en wordt weer gekoppeld.
