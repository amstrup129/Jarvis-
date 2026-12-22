# Buddy – sikker AI-forbindelse

Denne mappe indeholder en Cloudflare Worker, som holder AI-forbindelsen på serversiden. Den hemmelige nøgle ligger derfor ikke i hjemmesidens offentlige JavaScript.

## Hvad løsningen gør
- Modtager kun korte samtaler fra Buddy-webappen.
- Tillader kun webappens GitHub Pages-origin.
- Sender tekst til Cloudflare Workers AI-modellen `@cf/google/gemma-4-26b-a4b-it`.
- Gemmer ikke samtaler i en database.
- Har ingen integration til bank, betaling, Outlook eller Dinero.
- Afviser store forespørgsler og begrænser samtalens længde.

## Før aktivering
1. Opret/log ind på en Cloudflare-konto.
2. Opret en Worker med navnet `buddy-ai`.
3. Indsæt indholdet fra `worker/buddy-ai.js` i Worker-editoren og deploy.
4. Under Worker Settings → Bindings tilføj en Workers AI binding med variabelnavnet `AI`.
5. Kontrollér at Workers AI er tilgængelig på Free-planen for den valgte model.
6. Kopiér Workerens offentlige URL. Den skal bagefter sættes ind i Buddy-webappen.

## Gratis brug og begrænsninger
Cloudflare oplyser, at Workers AI har en gratis tildeling på 10.000 Neurons pr. dag. Når grænsen nås på Free-planen, fejler yderligere AI-kald indtil den daglige nulstilling. Workers Free har desuden en grænse på 100.000 Worker-requests pr. dag. Gratis kvoter og modeltilgængelighed kan ændre sig.

## Vigtigt om privatliv
Brug ikke CPR-numre, adgangskoder, bankoplysninger eller følsomme kundeoplysninger i test. Tekst, som sendes til modellen, behandles af Cloudflare. Origin-kontrol er ikke en fuld adgangskontrol; før offentlig brug bør Workerens endpoint også beskyttes med rate limiting eller en anden brugerautentifikation.

## Test
Send en POST-forespørgsel med JSON i formatet:
```json
{"messages":[{"role":"user","content":"Hej Buddy, hvem er du?"}]}
```
Et vellykket svar indeholder `reply`.
