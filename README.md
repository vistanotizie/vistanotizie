# VistaNotizie 2.2 — ramo di prova

Nuova architettura statica in Node.js, senza dipendenze esterne e senza chiamate API durante la navigazione. Questa branch è un ambiente di verifica del codice: non è un rilascio, include solo i contenuti approvati e revisionati destinati al futuro rilascio e disattiva il deploy Git automatico per questo ramo in Vercel.

## Anteprima locale (Node.js >=22)

- `npm run dev`: sito e redazione locale su http://localhost:3000/studio.
- `npm test`: test automatici.
- `npm run build`: genera i file statici in dist/; non pubblica online.
- `npm run ingest -- percorso-file.json`: importa bozze in locale.
- `npm run migrate -- percorso-cartella-2.1`: copia controllata dell'archivio locale precedente.

La redazione richiede revisione esplicita. Le bozze, il cestino, le guide demo e il pannello redazione non vengono inclusi nella build pubblicabile. Verificare fonti, originalità, eventuali rischi e licenze delle foto prima di approvare. Nessuna API pagante o automazione remota è integrata.

## Pubblicazione

Non unire questa branch a main finché non sono verificati dati editoriali, anteprima, quote dell'hosting e obblighi editoriali.


## SEO prima del rilascio

- Le pagine pubblicabili espongono titoli, sommari, URL canonici, metadati social e dati strutturati `NewsArticle` per notizie e `Article` per guide e approfondimenti. Le immagini entrano nei metadati solo se presenti nell'articolo; non si inventano orari, date di modifica, fotografi o immagini.
- Una sitemap XML elenca solo le pagine indicizzabili (non le categorie vuote, gli errori o le bozze). Le anteprime locali e le build Vercel non-production riportano `noindex`: in Vercel mantenere disponibili le variabili di sistema `VERCEL_ENV` / `VERCEL_TARGET_ENV` e verificare il tipo di deployment prima di pubblicare. Una build normale senza indicatori Vercel produce il sito statico destinato alla produzione.
- Dopo il rilascio: verificare HTTPS, allineare il dominio principale a https://vistanotizie.it e il reindirizzamento da www, controllare che le pagine pubbliche non abbiano una protezione/noindex accidentale, verificare gli URL e la sitemap con Google Search Console (proprietà dominio tramite DNS), poi inviare la sitemap e richiedere l'indicizzazione. Con il Test dei risultati avanzati controllare un articolo notizia e uno di approfondimento; correggere eventuali avvisi. Quando si accumulano contenuti reali, valutare anche Google News.
- La SEO tecnica non garantisce indicizzazione, posizionamento o ammissione alle funzioni di Google News. Continuare con notizie verificate, fonti consultabili, trasparenza editoriale e informazioni identificative/contatti reali prima del lancio.


## Immagini e layout

Le quattro immagini iniziali sono illustrazioni originali generate con IA per accompagnare i rispettivi articoli, non fotografie di luoghi o avvenimenti documentati. Nelle schede e nelle didascalie sono identificate come tali. Le copie WebP sono ottimizzate per il web e conservate localmente sul sito. Non si caricano immagini da terzi durante la navigazione e non si usano API di immagini a pagamento. Le eventuali fotografie reali aggiunte in futuro devono avere diritti verificati, credito e testo alternativo; gli articoli senza immagini rimangono leggibili senza segnaposto.

## Preparare la prossima edizione

1. Apri **Redazione → Edizione**, copia le istruzioni e incollale nella chat di dot. Il testo contiene la data italiana e fino a 60 titoli recenti (bozze, approvati e cestino) per ridurre i doppioni.
2. Scarica il JSON ricevuto da dot e importalo nella redazione locale. Verifica le fonti, correggi il testo, aggiungi l'eventuale immagine con i relativi diritti e approva gli articoli idonei.
3. Nella sezione degli articoli pronti seleziona quelli da trasferire e premi **Scarica pacchetto per GitHub**. Il file include solo gli articoli approvati selezionati e le immagini locali a cui fanno riferimento, con checksum SHA-256. Massimo 20 articoli e 10 MiB di immagini per pacchetto.
4. Allega il pacchetto alla chat di progetto chiedendo di verificarlo e aggiungerlo al ramo di prova. Il pacchetto non è un JSON di bozze da reimportare.

Il download non rimuove o sovrascrive articoli, non contatta GitHub, non attiva Vercel o API paganti e non pubblica nulla. Il trasferimento remoto richiede ancora una verifica e un'azione esplicita. Per aggiornare una copia locale, conserva la cartella precedente e trasferisci eventuali contenuti locali non ancora condivisi prima di abbandonarla.

## Redazione online — prototipo in ramo di prova

Il sito pubblico rimane statico. La pagina riservata `/redazione/` è gestita da una sola funzione Node in `api/redazione.js`. Legge i documenti dalla repository privata `vistanotizie/vistanotizie-redazione` (non collegarla a Vercel). Conserva le bozze fuori dal codice e dalla build pubblica. Il pannello locale resta disponibile ma non è necessario nel flusso online.

### Configurazione (solo dopo la riattivazione e il collaudo di Vercel)
- `REDAZIONE_GITHUB_TOKEN` (Secret): fine-grained personal access token, account vistanotizie, selezionare **solo** vistanotizie e vistanotizie-redazione, permesso repository Contents Read and write (Metadata Read automatico), scadenza definita. Non inserirlo in chat o nel repository. Rinnovare prima della scadenza.
- `REDAZIONE_ACCESS_KEY` (Secret): 32 byte casuali crittograficamente sicuri in esadecimale (64 caratteri minuscoli), generati sul computer dell'utente, salvati nel suo gestore password. La chiave rimane esclusivamente nel gestore password e in Vercel. Ad esempio in PowerShell, con Node installato: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. La rotazione invalida le sessioni e le firme di approvazione precedenti: riaprire e riapprovare gli articoli ancora in attesa; gli invii in sospeso devono essere riconciliati prima di ruotare.
- `REDAZIONE_ORIGIN` (Config): origine HTTPS esatta e senza slash finale del dominio su cui è attivo il pannello.
- `REDAZIONE_TARGET_BRANCH` (Config): inizialmente `preview-v2.2`, che ha deploy Git automatici disabilitati. Usare `main` soltanto dopo rilascio del nuovo sito, verifica delle quote e autorizzazione esplicita.
- `REDAZIONE_PUBLISH_ENABLED` (Config): inizialmente `no`. Cambiare a `yes` dopo i test di accesso e invio a un ramo di prova; l'invio a main richiede una decisione separata. I segreti vanno limitati all'ambiente necessario.

L'accesso è negato senza configurazione completa, la sessione dura 8 ore, i POST richiedono l'origine attesa. Le approvazioni sono firmate dal server. Le bozze approvate non vengono inviate al sito finché non vengono selezionate e confermate; l'aggiornamento Git è unico per lotto e non usa force push. L'archivio privato mantiene anche gli scartati e gli inviati. Un eventuale invio interrotto può essere ripreso dal pannello; non sovrascrive articoli o immagini in conflitto. L'invio riuscito a GitHub non equivale alla conclusione di un deployment.

Formati e percorsi privati: vedere EDITORIA.md nella repository privata. Max 50 bozze attive, invio massimo 10 per volta, immagini facoltative JPG/PNG/WebP ≤400 KiB. La prima versione online permette di correggere titolo, sommario, categoria, tipo, sezioni e fonti già presenti; non permette ancora di caricare manualmente immagini nuove o aggiungere/togliere sezioni/fonti. Le immagini predisposte dall'automazione possono essere visualizzate e trasferite.

Test: `npm test` (flusso HTTP con archivio simulato, senza chiamate a GitHub, e test del sito statico). Il collaudo effettivo su Vercel e sul repository privato con token reale resta da fare prima di attivare l'automazione giornaliera o la pubblicazione.
