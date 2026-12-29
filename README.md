# VistaNotizie 2.2 — ramo di prova

Nuova architettura statica in Node.js, senza dipendenze esterne e senza chiamate API durante la navigazione. Questa branch è un ambiente di verifica del codice: non è un rilascio, non contiene gli articoli approvati sul computer della redazione e disattiva il deploy Git automatico per questo ramo in Vercel.

## Anteprima locale (Node.js >=22)

- `npm run dev`: sito e redazione locale su http://localhost:3000/studio.
- `npm test`: test automatici.
- `npm run build`: genera i file statici in dist/; non pubblica online.
- `npm run ingest -- percorso-file.json`: importa bozze in locale.
- `npm run migrate -- percorso-cartella-2.1`: copia controllata dell'archivio locale precedente.

La redazione richiede revisione esplicita. Le bozze, il cestino, le guide demo e il pannello redazione non vengono inclusi nella build pubblicabile. Verificare fonti, originalità, eventuali rischi e licenze delle foto prima di approvare. Nessuna API pagante o automazione remota è integrata.

## Pubblicazione

Non unire questa branch a main finché non sono verificati dati editoriali, anteprima, quote dell'hosting e obblighi editoriali.
