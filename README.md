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
