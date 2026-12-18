// Chiave per i progressi online, cifrata con la password (la scrive tools/cifra_chiave.py).
// ORA È VUOTA: i progressi online non sono ancora attivi e l'app funziona solo sul dispositivo.
// Quando sarà creato il repository privato dei progressi e la nuova chiave (vedi ONLINE.md),
// si lancia tools/cifra_chiave.py e questo file viene riscritto con repo, salt, iv e ct.
var CHIAVE_ONLINE = { "repo": "", "giri": 600000, "salt": "", "iv": "", "ct": "" };
