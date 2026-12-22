# Kontor

Booking av møterom og pulter på kontoret. Statisk side (GitHub Pages) + Firebase (Auth + Firestore), bygget på samme måte som
handleliste: ingen byggesteg, vanlige ES-moduler, sanntidssynk og PWA.

## Slik virker det

**Møterom**: velg dag og rom, og book fra et kvarter til et annet. Ett rom vises om gangen, og tidslinjen viser hva som er opptatt.
Månedskalenderen har en prikk på dagene der det valgte rommet har bookinger. Trykk på en dag for å gå dit. Trykk på tidslinjen for å
booke fra det tidspunktet. Alle bookinger for ett rom og én dag ligger i ett dokument (`roomDays/{rom}_{dato}`), og de skrives i en
transaksjon. Da kan ikke to personer booke samme tid. Booking av møterom krever derfor nett.

**Pulter**: bookes for en hel dag. En pult kan ha en fast eier:
- Eieren velger sine **faste dager** under Mine (alle fem til de har valgt). Da er pulten deres uten at de booker.
- De andre dagene er pulten fri. Andre kan booke den fra et antall dager før, som en
  administrator velger under Admin → Regler (`settings/app.guestDays`, **7** til noen har valgt). Se `opensForOthers` i
  `js/logic.js` og `isOpenForOthers` i reglene. Eieren kan booke ekstra dager så langt frem de vil.
- Eieren kan **frigi** enkeltdager blant de faste dagene.
- En booking står: eieren kan ikke ta tilbake en dag en annen har booket, heller ikke ved å velge nye faste dager.
- Bytter en pult eier (Admin), står alle bookinger. Den gamle eierens faste og frigitte dager nullstilles.
- Pulter uten eier kan alle booke, så langt frem de vil.

**Kommer du på kontoret?** Når en eier åpner appen og pulten er deres i dag eller neste arbeidsdag (fast dag eller ekstra dag de har
booket), spør appen om de faktisk kommer, på en smal linje over innholdet. Eieren bekrefter eller frigir hver dag. Bekreftelsen lagres på brukeren (`confirmed` i
`users/{uid}`), så det spørres bare én gang per dag, også på tvers av enheter. ✕ (svar senere) skjuler linjen, og appen spør igjen neste gang den åpnes.
Svarer ikke eieren, beholder de pulten.

Én pult én dag er ett dokument (`deskSlots/{pult}_{dato}`) med `status: "booked"` (og `uid`) eller `"free"` (frigitt av eieren).
Finnes det ikke noe dokument, sitter eieren der på de faste dagene (`ownerDays` på pulten, 1 = mandag), ellers er pulten ledig.
Reglene i `firestore.rules` håndhever dette.

Fanen **Hvem kommer** (pultene) viser én uke (mandag–fredag) om gangen, og datolinjen øverst blar uke for uke. I Møterom blar den dag for dag.
Kalenderen i Hvem kommer har én rad per uke. Trykk på en rad for å gå til uken.
En prikk viser dager der minst én pult i det valgte kontoret er opptatt, enten booket eller fordi eieren sitter der. Trykk på datoen eller uken øverst for å vise eller skjule
kalenderen, både i Møterom og Hvem kommer. Valget huskes i nettleseren.

**Kart**: under Hvem kommer → Kart vises hvert kontor som en plantegning der fargen på pulten viser status den valgte dagen i uken
(grønn ledig, grå opptatt, rød prikk på dine egne plasser). Trykk på en pult for å booke.
Administratorer trykker **Rediger plassering** for å dra pultene på plass, snu dem 90° og velge rommets form.
Plasseringen lagres på pulten (`x`, `y` i prosent av rommet, `rot`) og rommets form på rommet (`planAspect`).

**Admin** (sidene Møterom, Kontorer, Regler og Brukere): administratorer legger inn møterom, kontorer, pulter og hvem som eier hvilken pult, og velger hvor mange dager i forveien andre kan booke pulter med eier.

## Oppsett

Bruk et **eget Firebase-prosjekt** for denne appen, ikke handleliste-prosjektet. Firestore har bare én regelfil per database,
så reglene her ville erstattet handlelistens regler. Det gratis Spark-abonnementet holder.

1. **Firebase-konsollen** → Add project (f.eks. `kontor`).
   - Build → **Authentication** → Sign-in method → slå på **Google**.
   - Build → **Firestore Database** → opprett (production mode, region `eur3`).
   - Project settings → General → Your apps → legg til en **Web app** → kopier konfigurasjonen inn i `firebase-config.js`.
   - Authentication → Settings → **Authorized domains** → legg til `ogaute.github.io`.
2. **Hvem som får bruke appen**: rediger `member()` øverst i `firestore.rules` (firmadomenet, og/eller enkeltadresser).
   Lim inn reglene i Firestore → **Rules** → Publish.
3. **GitHub**: lag repoet `kontor`, push filene, Settings → Pages → Deploy from branch `main` / root.
   Siden blir `https://ogaute.github.io/kontor/`.
4. **Første admin**: logg inn én gang. Gå så til Firestore → `users` → dokumentet ditt → legg til feltet `admin` (boolean) = `true`.
   Etter det kan du gjøre andre til admin fra fanen Admin.
5. Legg inn møterom, kontorer og pulter under Admin. Eiere velges blant dem som har logget inn minst én gang.
6. iPhone: Safari → Del → **Legg til på Hjem-skjerm**.

Firebase-konfigurasjonen er ikke hemmelig. Det er innlogging og regler som beskytter dataene.

## Kjøre lokalt

Start serveren (krever Python):

```
cd C:\Git\kontor
python -m http.server 8123
```

Åpne så lekeplassen: **<http://localhost:8123/tests/playground.html>**. Den krever ikke innlogging og bruker falske data.
Stopp serveren med Ctrl+C.

Får du «Python ble ikke funnet» selv om Python er installert, er det snarveien til Microsoft Store som svarer. Slå av `python` under
Innstillinger → Apper → Avanserte appinnstillinger → Appkjøringsaliaser, eller bruk hele stien:

```
& "$env:LOCALAPPDATA\Python\bin\python" -m http.server 8123
```

Alle adressene:

| Adresse | Hva | Data |
| --- | --- | --- |
| `http://localhost:8123/tests/playground.html` | Lekeplass: hele appen uten innlogging. Bytt bruker i banneret for å se appen som en kollega | Falske, ligger i fanen |
| `http://localhost:8123/tests/` | Automatiske tester (fanetittel «OK» eller «FEIL») | Falske |
| `http://localhost:8123/` | Den ekte appen | **Ekte** |

Logikktestene kan også kjøres uten nettleser: `node tests/unit-node.mjs`.

Testene og lekeplassen bruker en Firestore-etterligning i minnet (`tests/stub-firestore.js`). De tester ikke sikkerhetsreglene.
Vil du teste reglene, bruk Firebase-emulatoren (`firebase emulators:start`, krever Java og firebase-tools).

## Kodestruktur

| Fil | Innhold |
| --- | --- |
| `js/util.js` | Små rene hjelpefunksjoner |
| `js/logic.js` | Ren logikk: datoer, overlapp, status for en halvdag, hva brukeren kan gjøre med en pult |
| `js/firebase.js` | Eneste fil som bruker Firebase-SDK-en |
| `js/store.js` | Dataene fra Firestore og alle skriveoperasjoner |
| `js/ui.js` | Aktiv fane, valgt dag, `render()` og toast |
| `js/calendar.js` | Månedskalenderen i Møterom (velg dag) og Pulter (velg uke) |
| `js/rooms.js` | Møterom og bookingdialogen |
| `js/desks.js` | Hvem kommer: hvem som er på kontoret, pultene og pultdialogen |
| `js/plan.js` | Kartet over et kontor, og redigering av plasseringen |
| `js/attendance.js` | Spør eieren om de kommer i dag og neste arbeidsdag |
| `js/mine.js` | Din pult og dine bookinger |
| `js/admin.js` | Rom, pulter, eiere og administratorer |
| `js/app.js` | Innlogging og kobling av knappene i `index.html` |

Nye filer i `js/` må legges til i `SHELL` i `sw.js` (og `CACHE` økes). Firebase-versjonen står i `js/firebase.js`, `sw.js` og
importkartene i `tests/`.

Skriften (Hanken Grotesk, lisens i `fonts/LICENSE.txt`) ligger i `fonts/`. Fargene er variabler øverst i `index.html`. Grønt brukes bare
om ledige pulter, rødt om dine plasser, klokken nå og sletting.

Skriv aldri `await` foran en vanlig Firestore-skriving før noe annet skal skje: uten nett blir løftet aldri ferdig.
(Transaksjonene for møterom er unntaket: de krever nett og skal ventes på.)

Spørringene leser bare fra og med i dag (`date >= i dag`). Gamle bookinger blir liggende i databasen, men leses ikke.

## Kjente begrensninger

- Møteromsbookinger for en dag ligger i ett felles dokument. Reglene kan ikke sjekke hver booking i listen, så en innlogget
  kollega kan i teorien endre andres bookinger med egne verktøy. Appen lar bare eieren av bookingen (og admin) endre den.
