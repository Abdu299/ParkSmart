# ParkSmart med Cloudflare Workers AI

Både iOS og Android bruker samme Worker, `parksmart-ai`. Den kjører [Gemma 4 26B](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/) på Cloudflare med en direkte AI-binding. Du trenger ingen modellnøkkel i appen eller i Worker. Kart, lokalt parkeringssøk og skiltguiden kan brukes uten AI.

## Hold AI-bruken på gratisplanen

Kontroller at den aktuelle kontoen står på **Workers Free** i [Cloudflare](https://dash.cloudflare.com/). Stopp hvis kontoen står på Workers Paid, du er usikker på kontoen eller du blir bedt om betalingskort eller kjøp. Du trenger ingen AI Gateway-kreditter.

[Gratiskvoten](https://developers.cloudflare.com/workers-ai/platform/pricing/) er 10 000 Neurons per dag for hele kontoen. Antall spørsmål avhenger av lengde og bilder. Workers Free avviser flere kall når kvoten er brukt opp. På en betalt konto kan forbruk over kvoten faktureres. Bruk derfor kun Workers Free, også etter lansering.

Kommandoene for utvikling, publisering og modelltest spør om du har kontrollert gratisplanen. Skriv `FREE` bare hvis du har bekreftet den i Cloudflare. Bekreftelsen er manuell. Appen kan ikke se kontoplanen. Å bruke Wrangler direkte omgår denne kontrollen.

## Installer og test lokalt

Bruk Node 24 fra roten av ParkSmart. Disse kontrollene krever ingen modelltilgang.

```sh
npm ci
npm --prefix worker ci
npm run check
npm --prefix worker run check
(cd worker && npx wrangler deploy --dry-run)
```

## Bytt Worker og app samtidig

Den nye Workeren avviser gamle forespørsler. Gamle appversjoner mister tilgang til AI ved byttet. Oppdater derfor også appen og publiser den tilhørende personvern- og hjelpeteksten ved utrulling. Ta vare på tidligere innstillinger frem til du har testet overgangen.

1. Logg inn på riktig konto og kontroller Workers Free. Hvis du har flere kontoer, velg kontoen som eier `parksmart-ai`.

   ```sh
   (cd worker && npx wrangler login && npx wrangler whoami)
   ```

2. Publiser med konfigurasjonen i `worker/wrangler.jsonc`. Dette erstatter den nåværende Workeren med samme navn.

   ```sh
   npm --prefix worker run deploy
   ```

3. Sjekk at `EXPO_PUBLIC_PARKSMART_AI_URL` i den lokale `.env` og i aktuelle EAS-miljøer viser til HTTPS-adressen Wrangler returnerte. Behold eksisterende Firebase-innstillinger. Ved ny installasjon kan du kopiere `.env.example` dersom `.env` mangler. Bruk kun Worker-opprinnelsen uten ekstra sti. Appen legger til `/v2/ask`. Bygg appen på nytt ved endring av Expo-variabler.

4. Kjør den valgfrie modelltesten. Den bruker inntil fire forespørsler fra gratiskvoten. Testen sender ett norsk spørsmål og tre JPEG-bilder fra appens egen skiltguide (370, 372, 552). Den leser ingen private bilder. Kontroller forklaringene i tillegg til skiltnumrene.

   ```sh
   npm --prefix worker run smoke
   ```

   Du kan angi adressen direkte med `npm --prefix worker run smoke -- https://arbeidernavn.konto.workers.dev`. Testen stopper før sending av innhold hvis tjenesten ikke bekrefter riktig leverandør.

5. Start appen med `npm start -- --clear`. Test et lokalt søk, et vanlig spørsmål, et skilt med underskilt og et uklart bilde. Prøv både «Avbryt» og «Tillat og send». Sjekk at et uklart bilde ikke fører til en skråsikker konklusjon. Test også deling av chatter og parkeringsdata hver for seg.

6. Når overgangen er bekreftet, kan du fjerne den gamle hemmeligheten `GEMINI_API_KEY` fra akkurat denne Workeren hvis den fortsatt finnes. Den nye koden leser den aldri. Kontroller eventuell annen bruk av nøkkelen før du endrer den hos Google.

## Hva som sendes

ParkSmart ber om tillatelse for hver forespørsel. Etter godkjenning sjekker appen leverandøren med en innholdsløs GET. Deretter sender den bare det godkjente innholdet til samme adresse med POST. Den tidligere Workeren kan ikke lese det nye meldingsformatet som et spørsmål.

- Ved tekstspørsmål kan brukeren velge å dele opptil åtte tidligere tekstmeldinger og opplysninger om opptil åtte parkeringssteder. Begge valg er av som standard. Adresser og avstander kan røpe området.
- Ved skiltanalyse sendes spørsmålet og en nedskalert JPEG som kodes på nytt fra bildepikslene. Historikk og parkeringsdata utelates. Unngå ansikter og registreringsnumre.
- Appen legger ikke ved GPS-koordinater, konto-ID eller e-post. Cloudflare behandler nettverksinformasjon som IP-adressen. Workeren logger ikke forespørslene og lagrer ingen samtaler i en database. Se [Cloudflares informasjon om databruk](https://developers.cloudflare.com/workers-ai/platform/data-usage/).

## Grenser og feil

Appen tillater fem forsøk per minutt per innlogget bruker eller gjest i den aktive appøkten. Telleren lagres bare i minnet. Workeren har i tillegg en [omtrentlig grense](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) på tolv forespørsler per minutt per IP-adresse per Cloudflare-lokasjon. Flere brukere på samme nett kan dele denne grensen. Dette er vern mot hyppige kall. Den felles dagsgrensen håndheves av Workers Free.

Ved [feil 3036](https://developers.cloudflare.com/workers-ai/platform/errors/) er kvoten brukt opp frem til 00.00 UTC. 3040 betyr midlertidig kapasitetsmangel. Ved feil prøver appen verken en annen modell eller en annen leverandør. Sjekk at AI- og AI_LIMIT-bindingene er aktive ved vedvarende feil.
