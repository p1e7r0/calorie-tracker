@AGENTS.md

# Bilancia: istruzioni operative

Bilancia è un calorie tracker mobile-first, multiutente, solo in italiano (Next.js 16 + Postgres su Neon, deploy su Vercel). Contesto di prodotto, decisioni, infrastruttura e stato attuale sono in `CONTEXT.md`; specifica in `docs/spec.md`, storico dei task in `docs/tasks.md`.

## Stack
Versioni esatte in `package.json`.
- Next.js 16 (App Router, `cacheComponents: true`, `partialPrefetching: true`, Turbopack), React 19, TypeScript strict
- Tailwind CSS 4 (`@tailwindcss/turbopack`), shadcn 4 con stile `base-nova` su Base UI (`@base-ui/react`), non Radix; lucide-react, sonner, next-themes, recharts 3, react-day-picker 10, date-fns 4
- Drizzle ORM 0.45 + drizzle-kit 0.31 con `pg` (node-postgres) e `@vercel/functions` (`attachDatabasePool`)
- better-auth 1.7 (email/password, Google opzionale), zod 4
- `@anthropic-ai/sdk` (AI), `web-push` (promemoria), Resend via REST (email)
- Vitest 5, Playwright 1; pnpm 10, Node 24

## Comandi
- `pnpm dev`: dev server su porta **3100** (non 3000; Playwright e `BETTER_AUTH_URL` dipendono da questo)
- `pnpm build` / `pnpm start` (porta 3100)
- `pnpm typecheck`: `next typegen && tsc --noEmit` (serve typegen per `PageProps`, `LayoutProps`, `RouteContext`)
- `pnpm lint`: ESLint flat config (next core-web-vitals + typescript)
- `pnpm test`: Vitest (`src/**/*.test.ts`, `scripts/**/*.test.ts`)
- `pnpm test:e2e`: Playwright; singolo spec: `pnpm exec playwright test e2e/diary.spec.ts`
- `pnpm db:generate`: genera migrazione da `src/db/schema.ts` (può fare domande interattive, vedi "Database e migrazioni")
- `pnpm drizzle-kit generate --custom --name <nome>`: migrazione SQL scritta a mano
- `pnpm db:migrate`: applica a Neon **dev** (`.env.local`)
- `pnpm db:migrate:production`: applica a Neon **main** (`NODE_ENV=production`, carica solo `.env.neon-main`); prima lancia `pnpm db:check-production-target`, che si ferma se gli URL non sono dell'endpoint del branch `main` (serve `neonctl` autenticato)
- `pnpm db:studio`
- `pnpm migrate:legacy --owner-email <email> [--dry-run]` oppure `pnpm migrate:legacy --global-only`; `pnpm migrate:legacy:production --owner-email <email>`. Non mettere `--` prima delle opzioni: pnpm 10 lo passa allo script e `parseArgs` (strict, senza argomenti posizionali) fallisce.
- `pnpm seed:ux [--allow-remote]`: azzera e ricrea gli utenti della UX review (`ux-full@example.com` con due settimane di dati, `ux-empty@example.com` senza dati) e un mini catalogo globale (`source_reference` `ux-seed:*`); rifiuta host non locali senza `--allow-remote`
- `pnpm ux:scenarios`: seed, login e scenari della UX review (`ux-review/playwright.config.ts`, build di produzione, viewport 390×844); `pnpm ux:report` scrive `ux-report/summary.md`; `pnpm ux <comando>` è il driver interattivo passo per passo (skill `bilancia-ux-review`)
- Deploy: automatico a ogni push di `main` su GitHub; a mano, solo come riserva, `npx vercel@64.3.1 deploy --prod --yes` (Vercel CLI non installato globalmente)
- Opzionale: `docker compose up -d database` (Postgres 17 locale su porta **5433**, non più usato di default)

## Struttura del repository
- `src/app/(app)`: schermate con bottom nav: `/` (Oggi), `/food`, `/progress`, `/profile`
- `src/app/(focus)`: schermate senza bottom nav: `/add`, `/food/new`, `/food/[foodId]`, `/food/[foodId]/edit`, `/meals/[savedMealId]`, `/stored-meals/new`, `/stored-meals/[storedMealId]`, `/recipes/new`, `/recipes/[recipeId]`, `/recipes/[recipeId]/edit`
- `src/app/(auth)`: login, register, forgot-password, reset-password, consent (consenso OAuth del connettore per Claude) (layout scrollabile normale)
- `src/app/actions/*.ts`: server actions (`"use server"`) per dominio: diary, foods, recipes, measurements, profile, saved-meals, stored-meals (pasti in frigo e congelatore), reminders, open-food-facts, ai, claude-connector (credenziali OAuth), shortcut-token (token Siri), weight-ingest-token (token Home Assistant), cookware (pentole)
- `src/app/api`: `auth/[...all]`, `foods/search`, `open-food-facts/search`, `diary/[day]` (anteprima della copia da un altro giorno), `export/[kind]` (CSV), `cron/evening-reminder`, `cron/weigh-in-reminder`, `cron/coach/[slot]` (coach sarcastico: `evening`, `weekly`; le notifiche dopo i pasti partono da `scheduleMealCoach` con `after()`), `mcp` (connettore per Claude, token OAuth), `shortcuts/meal` (Siri, token personale), `weights/ingest` (peso da Home Assistant, token dedicato)
- `src/app/manifest.ts`, `src/app/icons/*`, `src/app/apple-icon.tsx`, `public/sw.js` (PWA, solo push)
- `src/proxy.ts`: equivalente Next 16 del middleware (export `proxy`)
- `src/server/*.ts`: moduli dati `server-only` (query Drizzle, AI, push, cron, Open Food Facts); eccezione `loggable.ts`, che contiene solo i tipi `LoggableFood`/`LoggableRecipe`/`LoggableItem` importati anche dai client component con `import type`
- `src/lib/nutrition/*`: logica di dominio pura e testata (nutrienti, ricette, obiettivi, stima adattiva, check-in, budget settimanale, peso obiettivo, giorni incompleti, copia pasto, suggerimenti, controlli di coerenza, trend, giorni, formattazione)
- `src/lib/coach/*`: logica pura del coach (ricarica, serie di proteine, livelli, peso e data prevista, JSON per il modello, prompt di sistema, pulizia del testo)
- `src/lib/*`: `search`, `csv`, `ai-schemas`, `reminders`, `open-food-facts`, `claude-connector` (istruzioni e risposte del server MCP), `shortcut-meal` (Siri), `api-token` (token personali con scope), `weight-ingest` (validazione del peso da Home Assistant), `pull-to-refresh`, `safe-path`, `resize-image` (solo browser), `email`, `auth/*`
- `src/components/<feature>/`: componenti per feature; `src/components/ui/`: shadcn; `src/components/app-shell/`: shell fissa
- `src/db/schema.ts` (+ `auth-schema.ts` riesportato), `src/db/index.ts` (client)
- `drizzle/`: migrazioni SQL + `meta/` (journal e snapshot)
- `scripts/`: import legacy da MongoDB (`migrate-legacy.ts`, `legacy-mapping.ts` + test) e seed della UX review (`seed-ux.ts`, dati puri in `ux-seed-data.ts` + test)
- `ux-review/`: banco di prova della UX review (registratore delle metriche, driver interattivo, scenari Playwright, report); output in `ux-report/` (ignorato da git)
- `e2e/`: spec Playwright + `helpers.ts`
- `docs/spec.md`, `docs/tasks.md`

## Architettura e pattern

### Shell fissa
- Dentro `(app)` e `(focus)` la finestra non scrolla mai: `.app-viewport` è `position: fixed` con altezza `var(--viewport-height)`; scrolla solo `ScreenBody`.
- Una pagina restituisce un fragment: header (`PageHeader`, `BackHeader` o `<header className="... h-14 shrink-0">`) + `ScreenBody` + `ScreenFooter` opzionale (`src/components/app-shell/screen.tsx`).
- Ogni elemento ad altezza fissa è `shrink-0`; ogni wrapper flex tra `main` e `ScreenBody` (es. `Tabs`) richiede `min-h-0 flex-1`, altrimenti `ScreenBody` non scrolla.
- Le azioni primarie e i campi di ricerca stanno in `ScreenFooter` (in basso, stile Safari). `coversSafeArea={false}` solo quando sotto c'è la bottom nav (`FoodBrowser` su `/food`, `ProfileForm` e impostazioni su `/profile`).
- I fallback di `Suspense` devono avere la stessa forma della shell (`ScreenBody` con skeleton, eventuale `ScreenFooter`).
- `VisualViewportSync` (nel root layout) scrive `--viewport-height`, `--viewport-offset-top`, `--keyboard-inset`, `--status-bar-fallback` e `data-keyboard-open` su `<html>`; usare la variante Tailwind `in-data-keyboard-open:` o `:root[data-keyboard-open]`, non stato React. Quando la tastiera si apre o cambia altezza (`keyboardChangedShape` in `src/lib/visual-viewport.ts`) riporta in vista il campo a fuoco dentro la shell con `scrollIntoView({ block: "nearest" })`: su iOS il campo viene portato in vista al focus, quando il layout è ancora alto, e dopo che la shell si accorcia resterebbe sotto `ScreenFooter`. I controlli hanno `scroll-margin-block: 0.75rem` in `globals.css`.
- Utility in `globals.css`: `pt-safe`, `pb-safe`, `pb-safe-or-3`, `app-viewport`, `touch-target` (porta l'area di tocco a 44 px con uno pseudo-elemento `::after`: non usarla su elementi che hanno già `after:` o sono `absolute`, e lascia almeno 8 px tra due elementi adiacenti che la usano).
- Gli overlay fuori dalla shell seguono il visual viewport (su iOS la tastiera non ridimensiona il layout viewport): `DrawerContent` usa `bottom: var(--keyboard-inset)` e un'altezza massima da `--viewport-height`, `DialogContent`/`AlertDialogContent` si centrano su `--viewport-offset-top` + `--viewport-height`/2; un overlay a schermo intero usa `app-viewport` o `h-(--viewport-height,100dvh)`, mai `fixed inset-0` o `h-dvh`. Un overlay a schermo intero montato **dentro** la shell (`IngredientPicker`, `StoredMealItemPicker`) è `absolute inset-0` sul layout, mai un secondo `app-viewport`: il `transform` della shell è il contenitore del `fixed` interno e con la tastiera aperta l'offset si sommerebbe due volte, spingendo l'overlay sotto la tastiera. Sono modifiche locali a `src/components/ui/*`: rieseguire `shadcn add` le sovrascrive.
- I drawer vivono in un portal fuori dalla shell: `DrawerFooter` vuole `className="pb-[max(1rem,env(safe-area-inset-bottom))]"`. Pattern: montaggio condizionale, sempre `open`, `onOpenChange` che azzera lo stato del genitore.
- Pull-to-refresh: `PullToRefresh` (`src/components/app-shell/pull-to-refresh.tsx`, logica pura in `src/lib/pull-to-refresh.ts`) avvolge `ScreenBody` solo su Oggi e Progressi; aggiorna con `router.refresh()` dentro una transizione. Non usarlo su form, impostazioni o pagine pubbliche. Si salta su elementi con `touch-action: none`/`pan-x`, dialog e contenitori interni già scrollati. Test in `e2e/pull-to-refresh.spec.ts` (tocchi via CDP, iPhone emulato in Chromium).
- Aggiornamento automatico: `ForegroundRefresh` (`src/components/app-shell/foreground-refresh.tsx`, logica pura in `src/lib/foreground-refresh.ts`) è montato nei layout `(app)` e `(focus)` e chiama `router.refresh()` quando la pagina torna visibile dopo almeno 3 s in background, perché connettore per Claude, Siri e Home Assistant scrivono senza passare dalle server action. Il tracker è a livello di modulo, condiviso dai due layout: ricorda quando ogni percorso è stato caricato e aggiorna anche le route conservate da `<Activity>` quando ci si torna. Nei layout va dentro `<Suspense fallback={null}>`: usa `usePathname`, che senza Suspense fa fallire `next build` sulle route dinamiche (in sviluppo non si vede). Test in `e2e/foreground-refresh.spec.ts` (visibilità simulata ridefinendo `document.hidden`).
- `e2e/shell.spec.ts` verifica la shell: lanciarlo dopo modifiche al layout.

### Componenti e stato client
- Base UI, non Radix: si compone con la prop `render` (non `asChild`); link con aspetto di bottone tramite `buttonVariants()` su `next/link`, avvolto in `cn`.
- `src/components/ui/*` importano `cn` dal pacchetto npm `cn`; il codice applicativo da `@/lib/utils`.
- `DrawerHeader` è stato modificato localmente (allineato a sinistra): rieseguire `shadcn add drawer` lo sovrascrive.
- `cacheComponents` mantiene vive le route nascoste in `<Activity>`: per resettare un form su navigazione nuova si usa `key={bfcacheId}` da `useRouter()` (`FoodForm`, `AddScreen`); i drawer aperti si chiudono nel cleanup di un `useLayoutEffect` (`MealSection`).
- Nei server component chiamare `getCurrentUser()` (accesso dinamico) prima di `new Date()`.
- Le pagine restano sincrone e avvolgono in `<Suspense>` un componente async interno.
- Valori condivisi tra client e server stanno in moduli semplici (es. `food-form-values.ts`), mai esportati da un modulo `"use client"`.

### Server actions e accesso ai dati
- Ogni action: `try/catch`, `const userId = await requireUserId()`, validazione zod (id con `z.uuid()`), ritorno `ActionResult<T>` = `{ ok: true; data } | { ok: false; error }`. Il tipo è definito in `src/app/actions/diary.ts` e importato da `./diary`.
- Le mutazioni riuscite chiamano `refresh()` da `next/cache` (non `revalidatePath`).
- Quasi ogni file di action ha il suo `failure()` (`profile.ts` gestisce l'errore inline): `diary.ts` e `reminders.ts` nascondono i messaggi zod, gli altri mostrano il primo messaggio zod, quindi i messaggi di `refine`/`min` vanno scritti in italiano. `ai.ts` e `open-food-facts.ts` trasformano gli errori esterni in un messaggio generico ("... non risponde. Riprova tra poco.").
- I moduli `src/server/*` ricevono `userId` come parametro e si fidano: mai passare un `userId` arrivato dal client.
- La logica di scrittura sta nei moduli server (`diary-entries`, `food-writes`, `recipe-writes`, `saved-meals`, `stored-meals`, `measurements`, `profile-writes`), condivisa da action e connettore per Claude: le action fanno solo `requireUserId()`, `refresh()` e la conversione dell'errore. Una nuova funzione dell'app che scrive dati va esposta anche come strumento in `src/server/claude-connector.ts`, con le istruzioni in `src/lib/claude-connector.ts`.
- Pagine: `getCurrentUser()` (redirect a `/login`); action: `requireUserId()`; route handler: `auth.api.getSession({ headers: await headers() })` con 401 `{ error: "Non autenticato" }`. Eccezioni: `/api/mcp` accetta solo il token OAuth del connettore, `/api/shortcuts/meal` solo il token personale di Siri e `/api/weights/ingest` solo quello di Home Assistant (`authenticateApiToken` con lo scope: `shortcut` o `weight_ingest`).
- `src/proxy.ts` controlla solo la presenza del cookie di sessione e il matcher esclude `/api`: l'autenticazione vera va fatta in ogni handler e action. Nuove route pubbliche vanno in `publicPaths` o nelle esclusioni del matcher.

### Catalogo globale e cibi privati
- `food.owner_id IS NULL` = catalogo globale (fonte `swiss` o `open_food_facts`), sola lettura per gli utenti; `owner_id` valorizzato = cibo personale (fonte `user`).
- Modificare un cibo globale crea una copia personale con `replacesFoodId` (copy-on-write, `updateFood`), sposta il preferito; l'id restituito può differire da quello in ingresso.
- Ogni lettura di cibi per un utente passa da `visibleFoodCondition(userId)` (`src/server/foods.ts`): esclude archiviati e globali sostituiti dall'utente.
- Cibi e ricette si archiviano (`archived_at`), non si cancellano.
- Ricette, diario, misure, pasti salvati, pasti messi da parte, pentole, push subscription sono strettamente per utente.
- Pasti salvati e pasti messi da parte sono cose diverse: il pasto salvato è un modello che rilegge i valori attuali di alimenti e ricette; il pasto messo da parte (`stored_meal`) salva le voci di una porzione come snapshot (come `diary_entry`) e ha porzioni che calano a ogni registrazione (`logStoredMealPortion`, annullabile con `undoStoredMealPortion`); a 0 la riga resta ma non si vede.

### Diario
- `diary_entry` salva uno snapshot dei nutrienti (kcal, proteine, carboidrati, grassi + extra fibre, zuccheri, grassi saturi, sale) calcolato da `resolveEntryValues`; `food_id`/`recipe_id` sono `ON DELETE SET NULL`. Non ricalcolare lo storico dai valori attuali.
- Tipi di voce: `food`, `recipe`, `quick` ("Kcal veloci"). Porzione ricetta in grammi (peso cotto) oppure in porzioni.
- `diary_entry.source` dice chi ha creato la voce: `app` (default), `connector` (Claude) o `shortcut` (Siri); `insertDiaryEntries` e `copyMealEntries` lo ricevono come ultimo parametro.
- Valori nutrizionali dei cibi per 100 g/ml.
- Giorni come stringhe ISO `yyyy-mm-dd`, fuso fisso `Europe/Rome` (`todayIsoDate()` in `src/lib/nutrition/days.ts`).

### Feature attivate da env
I flag sono costanti booleane calcolate all'avvio, non funzioni.
- AI: `isAiEnabled` (`src/server/ai.ts`) = `ANTHROPIC_API_KEY` presente; senza, sono nascosti anche il token Siri e la sua sezione in Profilo (modello `ANTHROPIC_MODEL`, default `claude-haiku-5-5`; 40 richieste per utente nelle 24 h mobili, tabella `ai_request`, la riga si inserisce prima della chiamata).
- Foto etichetta: da 1 a 3 foto (tabella e fronte con nome e marca) in un'unica richiesta AI; il client ridimensiona ognuna a 1600 px JPEG qualità 0.85 (`src/lib/resize-image.ts`). Limiti in `src/lib/label-photos.ts` (3 foto, 3,5 MB in tutto), controllati sia dal client sia dall'action; `bodySizeLimit: "4mb"` in `next.config.ts` deve restare sopra il totale e sotto i 4,5 MB accettati da Vercel: se cambi uno dei due, allinea l'altro.
- Coach: `isCoachAvailable` (`src/server/coach.ts`) = AI + push; per utente `profile.coach_enabled`. Modello `COACH_MODEL` (default `claude-opus-5-5`, effort `high`, `fallbacks: "default"`), probabilità dei livelli `COACH_PROBABILITY_FIERCE`/`JACKPOT`/`SILENCE` (normale è il resto; se la somma supera 1 valgono i default). Non usa il limite di 40 richieste AI: lo limita `coach_message` (4 notifiche inviate al giorno più pesata e resoconto; una riga per fascia, garantita dall'indice unico `coach_message_user_day_slot_unique`: fasce `evening`, `weekly`, `meal-<pasto>`, `weigh-in`). La riga si inserisce prima di chiamare il modello e si cancella se la generazione o il push falliscono. Una riga rimasta senza testo per 10 minuti (funzione terminata) non blocca la fascia. La notifica dopo il pasto (`scheduleMealCoach`, logica pura in `src/lib/coach/meal-trigger.ts`) attende 30-150 s in `after()` e parte solo se il pasto ha ancora voci e l'ultima voce di oggi ha almeno 25 s: l'attesa deve restare sotto la durata massima della funzione (300 s, anche in `maxDuration` della route di Siri). Il container delle sessioni cloud ha già `ANTHROPIC_BASE_URL` nell'ambiente, che prevale su `.env.local`: per un finto server passalo sulla riga di comando di `pnpm dev`.
- Push: `isPushEnabled` (`src/server/push.ts`) = `NEXT_PUBLIC_VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` + `VAPID_SUBJECT`.
- Google: `isGoogleSignInEnabled` (`src/lib/auth/providers.ts`) = `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`.
- Reset password: `isPasswordResetEnabled` (`src/lib/auth/providers.ts`) = `isEmailDeliveryConfigured` (`src/lib/email.ts`: `RESEND_API_KEY` + `EMAIL_FROM`), oppure sempre in sviluppo (il link viene stampato in console).
- Cron: `CRON_SECRET` obbligatorio (Bearer); senza, le route cron rispondono 401.
- Quando una feature è disattivata la UI la nasconde: non mostrare pulsanti che falliscono.

## Database e migrazioni
- Client: `import { database } from "@/db"`, tabelle da `@/db/schema`. `src/db/index.ts` è `server-only`: gli script tsx creano il proprio `Pool` + drizzle con `casing: "snake_case"`.
- Tabelle app: proprietà camelCase mappate in snake_case da `casing`, PK uuid, `timestamptz`. Tabelle better-auth: nomi colonna espliciti, `timestamp` senza fuso, `user.id` è `text`.
- Flusso: modifica `schema.ts` → `pnpm db:generate` → rileggi l'SQL → `pnpm db:migrate` (dev) → test → `pnpm db:migrate:production` (main) prima del deploy → verifica (query o smoke test).
- `pnpm db:generate` chiede in modo interattivo se una colonna o tabella è stata rinominata, e senza TTY fallisce ("Interactive prompts require a TTY terminal"): in una shell non interattiva evita le rinomine nello stesso passo (aggiungi la nuova colonna, migra i dati, rimuovi la vecchia) oppure scrivi l'SQL a mano con `--custom`.
- SQL non esprimibile in Drizzle: `pnpm drizzle-kit generate --custom --name <nome>` (mantiene coerenti journal e snapshot). I backfill di dati si possono accodare a una migrazione generata con separatori `--> statement-breakpoint` (vedi 0006).
- Migrazioni custom da non perdere: 0001 (`pg_trgm`, `unaccent`, funzione `search_text`, indice GIN `food_name_search_index`), 0002 (`fuzzystrmatch`, `fuzzy_word_match`), 0004 (FK `recipe_ingredient_food_id_food_id_fk` `DEFERRABLE INITIALLY DEFERRED`, serve alla cancellazione account con ricette). Gli snapshot Drizzle non le conoscono: se Drizzle rigenera quella FK, riaggiungere il `DEFERRABLE` in una migrazione custom.
- `drizzle-kit migrate` può uscire con codice 1 senza mostrare l'errore SQL: eseguire l'SQL con `pg` dentro una transazione con rollback per leggerlo.
- In `UPDATE ... FROM` una subquery `LATERAL` non può riferirsi alla tabella aggiornata.
- Le migrazioni usano `DATABASE_URL_UNPOOLED ?? DATABASE_URL` (connessione diretta); il runtime usa `DATABASE_URL` (pooled).
- Gli URL di main stanno in `.env.neon-main`, un nome che Next non carica: con il vecchio `.env.production.local`, `next build` e `next start` si collegavano a produzione, e `next.config.ts` ora si ferma se quel file esiste. `db:migrate:production` e `migrate:legacy:production` passano da `scripts/check-production-target.ts`: vuole entrambe `DATABASE_URL` e `DATABASE_URL_UNPOOLED` nel file e le confronta con l'endpoint del branch `main` (logica in `scripts/production-target.ts`, con test).
- Copiare i dati di produzione su dev: `npx neonctl branches restore dev ^parent --preserve-under-name <backup> --project-id <id>`; subito dopo cancellare le righe di `jwks` su dev (la chiave privata è cifrata con il `BETTER_AUTH_SECRET` di produzione: «Failed to decrypt private key»).
- Il pool `pg` resta su `globalThis` in sviluppo: cambiando `DATABASE_URL` riavviare il dev server.
- Strumenti Neon: skill `neon`, `neon-postgres`, `neon-postgres-branches` in `.claude/skills`, MCP `neon` in `.mcp.json`; `neonctl` solo via `npx` (l'installazione globale è bloccata). Id del progetto con `npx neonctl projects list`, poi `npx neonctl branches list --project-id <id>`; verificare che l'organizzazione sia quella personale, mai Rentobuy o quella gestita da Vercel.
- `measurement` non ha vincolo unico per giorno (solo l'indice `measurement_user_day_index`): più misure nello stesso giorno sono possibili; salvare il profilo con un peso diverso dall'ultimo crea una misura. `logWeighIn` (`src/server/weigh-in.ts`) è l'unico punto che registra una pesata da fuori dall'app (connettore e Home Assistant): salta lo stesso peso nello stesso giorno, lo stesso `measured_at` della stessa fonte (indice unico `measurement_source_instant_unique`) e, per la bilancia, le pesate dopo la prima del giorno.

## Variabili d'ambiente
- Nomi in `.env.example`. Mai stampare, copiare o committare valori.
- `.env.local` → Neon branch **dev** (più `BETTER_AUTH_*`, `LEGACY_MONGODB_URI`, `VERCEL_OIDC_TOKEN`, VAPID di sviluppo, `CRON_SECRET`).
- `.env.neon-main` → solo `DATABASE_URL` e `DATABASE_URL_UNPOOLED` del branch **main**, letto solo dagli script di produzione.
- Produzione: variabili impostate su Vercel (progetto `bilancia`).
- Le connection string contengono `&`: non fare `source` dei file env; usare `node --env-file=.env.local` o `process.loadEnvFile()`. Per vedere i nomi: `cut -d= -f1 .env.local`.

## Test
- Unit (Vitest, ambiente node): test affiancati al sorgente in `src/lib/**` e `scripts/`. Ogni nuova logica pura va in `src/lib` con test.
- E2E (Playwright): progetto unico `mobile` (Pixel 7), test sequenziali dentro ogni file (`fullyParallel: false`) ma file eseguiti in parallelo su più worker (nessun `workers` impostato: metà dei core); per un'esecuzione seriale `pnpm test:e2e --workers=1`. Girano contro il dev server su 3100 e il **database Neon dev reale**; ogni test registra un utente nuovo `test-*@example.com` (nessuna pulizia: gli utenti si accumulano, è normale; non cancellarli in massa senza filtrare per email). Gli spec Open Food Facts usano la rete reale.
- Insidie e2e:
  - sonner mette il toast più recente **per primo** nel DOM: `.first()` o `.filter({ hasText })`;
  - route compilate al primo accesso: `page.waitForLoadState("networkidle")` prima di compilare i form; la prima compilazione può superare 30 s, usare `test.setTimeout`;
  - `getByLabel` fa match per sottostringa (anche su aria-label): `{ exact: true }` per "Kcal" e "Password" in login; regex ancorate (`/^Banana, cruda/`) perché ogni riga ha un secondo pulsante ("Aggiungi 120 g di X", "Scegli quanto di X");
  - stella preferiti: `expect(async () => ...).toPass()` per la race di idratazione;
  - formati italiani: `14.000`, `81,1kg`, `4,2 g`; `formatKcal` non raggruppa a 4 cifre (`5690`) ma sì da 5 (`13.500`); spazi variabili (`/^214\s*kcal$/`); segno meno U+2212 nei trend;
  - gli helper data degli e2e usano il fuso della macchina, l'app `Europe/Rome`;
  - Chromium headless non supporta la Push API: verificare il push lato server;
  - lo spec `ai` si salta se `ANTHROPIC_API_KEY` è impostata;
  - i test che si aspettano "nessun risultato locale" devono usare query non ancora importate da Open Food Facts nel catalogo globale.
- Sessioni cloud (container effimero): `.env.local` può puntare a un Postgres 16 locale invece che a Neon dev; se è spento, `pg_ctlcluster 16 main start`, poi `pnpm db:migrate`. Quel database non ha il catalogo svizzero, quindi gli e2e che cercano alimenti globali («Banana, cruda», «Albicocca, cruda»…) falliscono senza colpa del codice. Il Chromium di Playwright preinstallato può non coincidere con la versione attesa: usare una config locale non committata con `launchOptions: { executablePath: "/opt/pw-browsers/chromium" }`.
- UX review (`ux-review/`, skill `bilancia-ux-review`): il registratore conta solo gli elementi visibili e non coperti, perché con `cacheComponents` le route nascoste restano nel DOM (nei selettori Playwright usare `filter({ visible: true })`). Misura i tempi su `pnpm build && pnpm start`, mai sul dev server. La regola iOS (tocco in più per scrivere in un campo che ha il focus senza essere stato toccato) è un'ipotesi: `UX_IOS_KEYBOARD=0` la spegne.
- Verifica di un task: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, e2e pertinenti, controllo visivo nel browser (anche tema scuro e larghezza mobile).

## Git
- Un branch per task: `feature/<kebab>`, `fix/<kebab>`, `chore/<kebab>`; merge in `main` con `git merge --no-ff` (messaggio di default "Merge branch '<nome>'").
- Messaggi di commit in inglese, imperativo, sentence case, senza prefisso; corpo a ~80 colonne che spiega il perché. È il formato di questo progetto: prevale su quello della skill `commit-message`.
- **Mai** trailer `Co-Authored-By` (nemmeno nei merge) né attribuzioni AI nei commit o nelle PR: l'utente lo vieta.
- Remote `origin` su GitHub (repository **pubblico**: niente segreti, email o identificativi di infrastruttura nei file committati). Il push di `main` fa il deploy in produzione (integrazione Git di Vercel).
- Permesso permanente dell'utente (progetto personale): puoi fare tutto senza chiedere conferma, compresi `git push` (anche di `main`, cioè il deploy in produzione), merge, migrazioni su Neon dev e main, deploy e smoke test. Restano valide le cautele di questo file: migrare main solo con `pnpm db:migrate:production` (che controlla l'host), non toccare i dati dell'utente reale in produzione, niente segreti nel repository.
- Nelle sessioni cloud (Claude Code sul web, container effimero) fai push del branch di task a fine lavoro con `git push -u origin <branch>`, altrimenti il lavoro si perde.
- `AGENTS.md` contiene solo il blocco gestito da `next dev` (tra i marker `BEGIN/END:nextjs-agent-rules`): non modificarlo a mano. Se `next dev` lo riscrive, committa la modifica invece di annullarla. Le istruzioni di progetto vanno in questo file.

## Fine task
- Aggiungere la voce in `docs/tasks.md` (anche per i fix), aggiornare "Stato attuale", "Punti aperti e idee" e "Cronologia" in `CONTEXT.md`, e `docs/spec.md` se cambia una decisione. Committare nello stesso branch prima del merge.

## Deploy
- Dettagli del progetto (URL, regione, cron, variabili impostate) in `CONTEXT.md` › "Dati e infrastruttura". Il progetto Vercel `bilancia` è nel team `rentobuy` (scope `--scope rentobuy`), non nello spazio personale `p1e7r0s-projects`, dove il CLI risponde `project_not_found`. Solo Vercel: su Neon l'organizzazione resta quella personale.
- Il progetto Vercel è collegato al repository GitHub: ogni push di `main` fa il deploy in produzione, quindi deploy = push di `main`.
- Deploy in produzione senza chiedere conferma, a fine task dopo le verifiche (decisione Q3, aggiornata il 2026-10-31).
- Procedura: merge in `main` → se ci sono migrazioni `pnpm db:migrate:production` **prima** del push (il deploy parte subito e il codice nuovo non deve girare su uno schema vecchio) → push di `main` → a deploy finito (`npx vercel@64.3.1 ls bilancia --scope rentobuy`) smoke test su https://bilancia-cyan.vercel.app.
- Deploy dal CLI solo come riserva: carica la cartella locale, non un commit, quindi solo da `main` con `git status` pulito, dopo il merge.
- Se manca `.vercel/project.json` (è in `.gitignore`): `npx vercel@64.3.1 link --scope rentobuy --project bilancia`.
- Non eseguire `vercel env pull` su `.env.local`: sovrascriverebbe la configurazione del branch dev con quella di produzione.
- Smoke test in produzione con utenti `smoke-test-*@example.com` che si cancellano alla fine (Profilo › Impostazioni › Elimina l'account). In produzione c'è un solo utente reale: non toccare i suoi dati.
- Nuove variabili: impostarle su Vercel per nome (`npx vercel env add <NOME> production`, `preview` se servono anche ai preview).
- Preview deployment (push di altri branch): usano Neon **dev** e lo stesso `BETTER_AUTH_SECRET` di `.env.local` (la chiave in `jwks` è cifrata con quel segreto: se i due divergono, dopo il login le pagine falliscono con «Failed to decrypt private key»; `vercel env pull` non restituisce i valori Secret, quindi non serve a confrontarli); senza `BETTER_AUTH_URL` l'URL base arriva da `VERCEL_BRANCH_URL`/`VERCEL_URL` (`src/lib/auth/mcp-resource.ts`). Applicare a dev le migrazioni del branch prima del push. Per provarli da terminale (protetti da Vercel Authentication): `npx vercel@64.3.1 curl <percorso> --deployment <url>`.
- `.vercelignore` esclude i file `.env*` (tranne `.env.example`).

## Problemi noti e soluzioni
- CSS/HMR di Turbopack non aggiornato: riavviare il dev server (`rm -rf .next/dev`).
- Dopo aver lanciato un processo in background con `&` nella shell, le sostituzioni di comando successive si rompono: usare script node per i controlli HTTP.
- Accesso da LAN: `http://<ip-lan>:3100` funziona grazie a `allowedDevOrigins` e `BETTER_AUTH_TRUSTED_ORIGINS`; se cambia l'IP LAN aggiornare `BETTER_AUTH_TRUSTED_ORIGINS` in `.env.local`. Scanner del codice a barre e foto dell'etichetta usano la fotocamera di sistema (`input type=file capture`), quindi funzionano anche in HTTP.
- Push: il service worker `/sw.js` si registra solo quando si attivano i promemoria in Profilo › Impostazioni (`reminder-settings.tsx`); serve un contesto sicuro (localhost o HTTPS, non l'IP LAN in HTTP); su iPhone solo dalla PWA installata nella schermata Home, quindi in pratica in produzione.
- Cron in locale: script node che legge `CRON_SECRET` con `process.loadEnvFile(".env.local")` e chiama `GET /api/cron/evening-reminder` (o `weigh-in-reminder`) con header `Authorization: Bearer …` (come `e2e/reminders.spec.ts`). Non usare curl dopo `source` del file env.
- iOS 26 PWA standalone: il Liquid Glass sfoca la fascia sotto la status bar. `pt-safe` (sul `main` dei layout `(app)` e `(focus)`) aggiunge 0.75rem in `display-mode: standalone` e usa `--status-bar-fallback` (54px, impostato da `VisualViewportSync` solo in standalone a schermo intero) quando `env(safe-area-inset-top)` vale 0 (bug WebKit 301994). Gli header delle tab (`PageHeader` `h-14` centrato; header di Oggi con `pt-2 pb-2` e `DayNavigator`) devono avere il titolo alla stessa altezza: se si cambia un header, confrontarlo con gli altri nella PWA installata. Non è verificabile con Playwright né in Safari normale; la correzione di Oggi attende ancora conferma su iPhone.
- iOS Safari: `input[type=date]` ha `appearance: none` e `min-width: 0` per non uscire dalla colonna; il pulsante nativo di cancellazione di `type=search` è nascosto.
- Recharts `ReferenceLine` richiede `ifOverflow="extendDomain"` per restare visibile.
- `devIndicators: false` perché l'indicatore copriva i pulsanti.
- E2e su `pnpm build && pnpm start`: lanciarli con `--workers=1`, perché in produzione better-auth limita le registrazioni ravvicinate.
- Next 16.4.1 ha una vulnerabilità nota: in dev compare il badge «Security Insight» anche con `devIndicators: false`, copre i pulsanti di `ScreenFooter` e fa fallire gli e2e; quando lo lancia un agente, la prima `pnpm build` o `pnpm dev` si ferma con l'avviso e la seconda prosegue. La build su Vercel non è toccata.
- Budget settimanale: i giorni passati senza voci e quelli segnati come incompleti contano come "in linea con l'obiettivo".
- Stima adattiva: esclude l'introito di oggi ma include la pesata di oggi; ignora i giorni sotto 600 kcal (`partialDayKcal`) e quelli segnati come incompleti (tabella `incomplete_day`).
- Cron su Vercel Hobby: una esecuzione al giorno, orari fissi in UTC.

## Ricerca
- Dipende dalle migrazioni 0001/0002; il filtro usa `search_text(name || ' ' || brand)` che non sfrutta l'indice GIN su `search_text(name)`.
- Tolleranza (`src/lib/search.ts` + funzione SQL `fuzzy_word_match`): parole <4 lettere solo sottostringa esatta, 4-5 lettere 1 refuso, ≥6 lettere 2 refusi; confronto fuzzy sul prefisso solo per parole ≥5 lettere; massimo 6 parole. Vale per alimenti e ricette.
- Ordine degli alimenti (`searchFoods` in `src/server/foods.ts`): corrispondenze esatte, preferiti, uso dell'utente, prefisso del nome, similarità trigram, nome più corto.
- `/api/foods/search`: query troncata a 80 caratteri, minimo 2 caratteri (altrimenti risultati vuoti).
- Importare da Open Food Facts aggiunge righe globali permanenti (`owner_id NULL`, `source open_food_facts`, `onConflictDoNothing` sull'indice `food_global_source_unique`): le query nei test cambiano esito dopo il primo import.

## Convenzioni
- Interfaccia solo in italiano, con accenti corretti, in sentence case ("Nuovo alimento", "Pasti salvati"); seconda persona singolare, tono breve; testo citato tra «».
- Tutti i messaggi per l'utente (errori, toast, aria-label, titoli, stati vuoti, email, push) in italiano.
- Numeri e date con `src/lib/nutrition/format.ts` e `days.ts` (it-IT); `parseDecimal` accetta la virgola.
- Codice, identificatori, commit in inglese; identificatori **mai abbreviati** (`value`, `index`, `button`, non `val`, `idx`, `btn`).
- Nessun commento nel codice se non richiesto; se presenti, in inglese.
- Titoli in sentence case anche nei documenti.
- Icone lucide con suffisso `Icon`; colori di dominio tramite token (`energy`, `protein`, `carbs`, `fat`, `over`, `chart-energy`) definiti in `globals.css` per entrambi i temi.
- Rispondere all'utente sempre in italiano, con accenti corretti (è, à, ù, perché), anche se la conversazione contiene testo inglese.
