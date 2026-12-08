# Calorie tracker: specifiche

Applicazione per misurare le calorie nel modo più semplice e diretto possibile. Ispirata (non replica) ai vecchi `calorie-tracker-frontend` e `calorie-tracker-backend`.

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript
- Tailwind CSS 4 + shadcn/ui, `next-themes` per tema chiaro/scuro/sistema
- Lakebase Postgres su Neon, Drizzle ORM con `node-postgres` (`pg`) e `attachDatabasePool` di `@vercel/functions`, come raccomandato da Neon per Vercel Fluid compute. `DATABASE_URL` (pooled) per l'app, `DATABASE_URL_UNPOOLED` (diretta) per le migrazioni. In locale funziona anche con Postgres in Docker
- Better Auth: email/password; Google attivo solo se `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` sono presenti; provider OAuth per il connettore MCP di Claude (`/api/mcp`)
- Vitest per la logica, Playwright per lo smoke e2e
- PWA installabile (manifest, icone), senza offline
- Interfaccia solo in italiano, numeri e date `it-IT`, fuso `Europe/Rome`

## Decisioni

| # | Tema | Decisione |
|---|------|-----------|
| Q1 | Utenti | Multi-utente, dati separati per utente |
| Q2 | Migrazione | Alimenti (1341), 5 ricette, l'unica misurazione; preferiti dai 90 `priority`. Pasti storici esclusi |
| Q3 | Neon | Progetto creato con `neonctl`, branch `dev` e `main`. Deploy Vercel solo dopo conferma dell'utente; aggiornato: si fa un deploy per ogni blocco di lavoro confermato, non più solo alla fine; dal 2026-10-21 il deploy parte dal push di `main` su GitHub; dal 2026-10-31 push, migrazioni e deploy senza chiedere conferma |
| Q4 | ORM | Drizzle |
| Q5 | Lingua | Solo italiano |
| Q6 | Giornata | 4 pasti fissi: colazione, pranzo, cena, spuntini |
| Q7 | Obiettivi | Calcolati con Mifflin-St Jeor (sesso, età, altezza, attività, obiettivo, ultimo peso), sovrascrivibili; aggiornato: stima adattiva del fabbisogno da introito e trend del peso (T25) e check-in settimanale che propone di aggiornare l'obiettivo |
| Q8 | Ricette | Ingredienti crudi in grammi + peso da cotto facoltativo + numero di porzioni oppure peso fisso della porzione. Si registra in grammi di cotto o in porzioni |
| Q9 | Open Food Facts | Ricerca per nome e barcode con fotocamera; il prodotto usato viene salvato nel catalogo globale |
| Q10 | PWA | Sì, senza offline |
| Q11 | Git | Un branch per task, commit locali, merge su `main`; aggiornato: l'utente sincronizza `main` su GitHub da VS Code, i branch di task restano locali (le sessioni cloud pushano il proprio branch, che arriva come PR) |
| Q12 | Catalogo | Globale in sola lettura (banca dati svizzera + Open Food Facts) + privato per utente. Modificare un alimento globale crea una copia privata che lo sostituisce |
| Q13 | Pasti condivisi | No: ognuno registra la propria porzione (ricetta + peso da cotto) |
| Q14 | Nutrienti | Colonne: kcal, proteine, carboidrati, zuccheri, grassi, saturi, fibre, sale (per 100 g/ml). Vitamine e minerali in `jsonb` |
| Q15 | Misure | Peso obbligatorio; facoltativi % grasso, % muscolo, grasso viscerale, % acqua, massa ossea, vita, fianchi. Grafici con media mobile 7 giorni; massa grassa e muscolare visibili anche in chili (peso × percentuale della stessa misurazione) |
| Q16 | Ricorrenti | Preferiti, recenti/frequenti, pasti salvati, copia pasto da un altro giorno |
| Q17 | Nuovo alimento | "Crea «testo»" dalla ricerca vuota, modulo compatto; più "kcal veloci" senza alimento |
| Q18 | Unità | Grammi/ml più porzioni con nome per alimento |
| Q19 | Navigazione | Barra in basso: Oggi, Cibo, "+", Progressi, Profilo |
| Q20 | Statistiche | Kcal 7/30 giorni con obiettivo, media macro settimanale, peso vs kcal medie; aggiornato: budget settimanale su Oggi e fabbisogno stimato settimana per settimana in Progressi |
| Q21 | Fuori scope | Acqua, attività, integrazioni salute, digiuno, modalità offline; aggiornato: AI (T27), promemoria push (T31), connettore per Claude (T32, T35, T37, T38) e Siri (T36) implementati su richiesta dell'utente |
| Q22 | Account | Email/password senza verifica; Google pronto ma attivo con le variabili; reset password via email implementato in T26 (attivo con Resend) |
| Q23 | Stile | Neutro e compatto, un accento lime per le kcal, colori distinti per P/C/G, numeri tabellari |
| Q24 | Qualità | Vitest sulla logica, Playwright smoke, `tsc`/`eslint`/`next build` puliti, controllo visivo mobile chiaro/scuro |

## Regole di dominio

- Valori nutrizionali sempre per 100 g (o 100 ml). Nutriente di una voce = `valore * grammi / 100`.
- Ricetta: totale = somma degli ingredienti. Base per 100 g = peso da cotto se presente, altrimenti somma dei grammi crudi. Porzione = totale / numero di porzioni; se la ricetta ha un peso fisso della porzione (`serving_grams`), il numero di porzioni è peso finale / peso della porzione e può essere decimale. Un ingrediente può essere un'altra ricetta dell'utente: i suoi grammi sono di cotto e contano con i suoi valori per 100 g fissati quando la si aggiunge, perché la preparazione cambia ogni volta: modificarla o eliminarla dopo non cambia le ricette che la usano; per aggiornarli si toglie e si riaggiunge. Una ricetta non può contenere sé stessa.
- Peso da cotto con la pentola: peso totale meno il peso a vuoto della pentola, arrotondato al grammo; deve restare maggiore di zero. La stessa regola vale nel connettore per Claude (`grossWeightG`/`grossGrams` + `containerId`), per il peso da cotto di una ricetta e per la quantità di un alimento o di una ricetta registrata nel diario.
- Le voci del diario salvano una copia dei nutrienti calcolati al momento dell'inserimento (la storia non cambia se l'alimento viene corretto); vengono ricalcolate quando la voce viene modificata.
- Il giorno del diario è una data (`date`) nel fuso dell'utente, non un timestamp.
- Giorno incompleto: segnato dall'utente, resta nel diario ma è escluso da medie, stima adattiva e check-in; nel budget settimanale vale come in linea con l'obiettivo. I giorni sotto 600 kcal sono esclusi comunque dalla stima adattiva e dalle medie del connettore.
- Peso obiettivo: facoltativo, solo con obiettivo «dimagrire» o «aumentare»; la data prevista usa il ritmo osservato nelle ultime 4 settimane, altrimenti quello scelto nel profilo. Il ritmo osservato è la pendenza di Theil-Sen (mediana delle pendenze tra coppie di giorni, ultima pesata di ogni giorno), la stessa usata dalla stima del fabbisogno e mostrata in Progressi › Corpo.
- Ricarica: le kcal si mettono da parte giorno per giorno (obiettivo − mangiato per ogni giorno passato registrato sotto l'obiettivo; un giorno sopra l'obiettivo ma entro il fabbisogno non toglie niente, uno oltre il fabbisogno toglie solo l'eccesso sul fabbisogno; quelli non registrati, incompleti o sotto 600 kcal non contano) senza azzerarsi il lunedì, a partire dal 2026-11-16 o dall'ultima ricarica usata o rifiutata. Da 300 kcal la ricarica è sbloccata e vale tutte le kcal messe da parte: «Segna oggi come ricarica» porta l'obiettivo di oggi a obiettivo + kcal messe da parte (proteine invariate) e fa ripartire il conto, contando anche quanto avanza della ricarica stessa; «Rifiuta» butta le kcal messe da parte e il conto riparte da zero; la X la rimanda a domani. Il fabbisogno è quello salvato nel profilo (`profile.maintenance_kcal`): la stima adattiva quando è pronta, altrimenti la formula, aggiornato quando si salva il profilo e a ogni check-in settimanale (applicato o chiuso); non scende mai sotto l'obiettivo. Nessun limite settimanale. Il budget settimanale non cambia, quindi una ricarica che spende kcal messe da parte nelle settimane precedenti fa sforare il budget della settimana in corso.
- Coach: serie = giorni consecutivi con proteine ≥ obiettivo (oggi conta quando è raggiunto, i giorni incompleti si saltano); traguardo ogni 5 giorni; serie interrotta se ieri è sotto obiettivo dopo almeno 3 giorni. Sforamento = kcal di oggi oltre l'obiettivo, oppure oltre obiettivo + kcal messe da parte se la ricarica è sbloccata, rimandata o attiva. Il peso salito di 0,5 kg o più dalla pesata precedente con media a 7 giorni in calo o stabile (±0,1 kg rispetto ai 7 giorni prima) è segnalato come acqua. La data prevista del coach usa solo il ritmo osservato.
- Mifflin-St Jeor: BMR = 10·kg + 6,25·cm − 5·età + 5 (uomo) / −161 (donna); TDEE = BMR · fattore attività; obiettivo dimagrimento/aumento ± kcal. Macro di default: proteine 1,8 g/kg, grassi 25% kcal, resto carboidrati.

## Infrastruttura

- Neon: progetto `calorie-tracker` nell'organizzazione personale del proprietario (id con `npx neonctl projects list`), regione `aws-eu-central-1`, Postgres 18. Branch `main` (produzione) e `dev` (sviluppo). Schema e catalogo comune (1080 alimenti) già presenti su entrambi.
- Vercel: progetto `bilancia` nel team `rentobuy` (Pro), produzione su https://bilancia-cyan.vercel.app. Funzioni in `fra1` (Francoforte), accanto al database. Deploy automatico a ogni push di `main` su GitHub (integrazione Git dal 2026-10-21; prima solo dalla CLI, che resta come riserva); `.vercelignore` esclude i file `.env*`. Le variabili impostate e quelle mancanti sono elencate in `CONTEXT.md` › «Dati e infrastruttura».
- Strumenti per gli agenti: skill Neon (`neon`, `neon-postgres`, `neon-postgres-branches`) in `.claude/skills/`, server MCP Neon con OAuth in `.mcp.json`.
- Sviluppo locale alternativo: Postgres 17 in Docker (`docker-compose.yml`, porta 5433).

## Scelte fatte durante lo sviluppo

- Nome dell'app: «Bilancia».
- Driver `pg` (TCP) invece di `@neondatabase/serverless`: è la raccomandazione Neon per Vercel Fluid compute e funziona anche con Postgres locale.
- La schermata «Aggiungi» e le schermate di dettaglio non mostrano la barra in basso, per lasciare spazio all'inserimento.
- La ricerca su Open Food Facts parte da sola quando la ricerca locale trova meno di 3 risultati (da 3 caratteri, dopo una pausa di battitura; limite di 10 ricerche al minuto); il codice a barre è immediato. Inizialmente partiva solo su richiesta.
- Ricerca tollerante agli errori di battitura: ogni parola deve comparire nel nome oppure differire da una sua parola di al massimo 1 lettera (parole di 4–5 lettere) o 2 lettere (6 o più); le parole sotto le 4 lettere devono comparire esattamente; accenti e maiuscole sono ignorati e i risultati esatti vengono prima.
- Intestazioni, tab e barra in basso restano fisse e scorre solo il contenuto; il campo di ricerca sta in basso, sopra la tastiera, come in Safari.
- Colori dei grafici e dei macronutrienti validati per daltonismo e contrasto in entrambi i temi.
- Ogni elemento su cui si tocca è alto almeno 44 px (dimensione reale quando gli elementi sono adiacenti, come nei gruppi di segmenti; `touch-target` solo quando restano almeno 8 px liberi intorno). Lo stato selezionato di un controllo si distingue da quello non selezionato con un riempimento pieno (`bg-foreground` e testo invertito), non con una tinta tenue: contro lo sfondo serve almeno 3:1, come chiede WCAG 1.4.11. Un riempimento `bg-muted` non basta (vale 1,10:1 in chiaro e 1,30:1 in scuro).
- Quando si sceglie quanto registrare, la scheda della quantità e l'editor della voce mostrano le kcal che resteranno dopo: la decisione si prende senza tornare al riepilogo.
- Pasti messi da parte (T39): scorte di porzioni in frigo o congelatore, separate dai pasti salvati perché si esauriscono. Le voci di una porzione sono snapshot (cucinato una volta, i valori non devono cambiare se poi si modifica la ricetta). Ogni registrazione toglie una porzione; avviso solo visivo oltre 3 giorni in frigo e 90 in congelatore, senza promemoria push.
- Coach sarcastico: il modello scrive solo il testo; numeri, eventi e livello li calcola il codice e arrivano in JSON con chiavi italiane. Il prompt di sistema è quello dato dall'utente con nome e obiettivi presi dal profilo (era scritto per Pietro, 1700 kcal, 140 g, 75 kg), più alcune note sui campi; dal 2026-11-11 il livello normale chiede una frecciata vera invece di una «battuta sarcastica standard» e una regola limita i numeri nelle notifiche, perché la prima notifica reale era un promemoria. Il livello si estrae a caso ma sforamento e serie interrotta forzano «feroce», ricarica sbloccata e traguardo forzano «jackpot», e «silenzio» vale solo per le notifiche (nessuna chiamata al modello). Gli eventi una tantum (ricarica sbloccata, una volta per ogni conto, traguardo, serie interrotta) partono una volta sola. Dal 2026-11-19 la ricarica non è più fissa a 2000 kcal e settimanale: vale quanto si è messo da parte, che si accumula tra le settimane, perché l'utente vuole spendere tutto il risparmio e non perderlo il lunedì. Dal 2026-12-06 un giorno toglie dal conto solo per la parte oltre il fabbisogno, non oltre l'obiettivo: una cena fuori lasciava un debito di 1500 kcal che senza reset del lunedì bloccava la ricarica per settimane, mentre tra obiettivo e fabbisogno si dimagrisce comunque. Il fabbisogno si salva nel profilo invece di ricalcolarlo a ogni lettura, così il conto dei giorni passati non cambia ogni giorno con la stima. Con Vercel Hobby ogni cron gira una volta al giorno: quattro cron a orari fissi in UTC invece di uno scheduler.
- Siri (T36): endpoint dedicato invece del server MCP, perché Comandi rapidi non gestisce OAuth. Autenticazione con un token personale (`blc_` + 32 byte casuali, salvato solo come hash SHA-256, uno per utente, mostrato una volta) valido solo per registrare e annullare pasti da Siri; revocato al reset della password. Interpretazione in due chiamate fisse a Haiku (testo → voci con ricette e pasti salvati per codice; candidati del catalogo → scelta e grammi), non un ciclo libero di strumenti, per avere latenza e costo prevedibili. Le voci create portano `source = 'shortcut'`.
- Peso da Home Assistant: endpoint dedicato `/api/weights/ingest` con un token dello stesso tipo di quello di Siri ma con scope `weight_ingest`, che non vale per i pasti (e viceversa). Idempotenza su `measuredAt`; dalla bilancia conta la prima pesata del giorno, perché l'invio è automatico e una pesata serale non deve diventare il valore del giorno. Anche questo token si revoca al reset della password.
