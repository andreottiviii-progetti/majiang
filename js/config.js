// ===== Configurazione =====
// Progressi online: con js/chiave.js (vedi ONLINE.md) si entra con una password e i progressi sono condivisi.
// Senza: tutto resta sul dispositivo e la sfida passa per un codice da scambiarsi.
const CONFIG = {
  perleFilo: 10,        // perle per chiudere il filo di oggi
  nome: 'Majiang',
};

// I tre regolamenti. Ognuno ha la sua divisa (grafica), che si applica con body[data-divisa].
const REGOLE = {
  riichi: {
    id: 'riichi', divisa: 'riichi', nome: 'Riichi', paese: 'Giappone', han: '日本', hanInsegna: '麻雀',
    tessere: 34, colore: '#064428',
    breve: 'Il mahjong giapponese: si chiude con il riichi e si contano han e fu.',
    scheda: 'Tessere: 34 tipi, senza fiori e stagioni. Si punta a una mano chiusa e si dichiara «riichi».',
  },
  hk: {
    id: 'hk', divisa: 'hk', nome: 'Hong Kong', paese: 'Cantonese', han: '香港', hanInsegna: '麻將館',
    tessere: 42, colore: '#07060e',
    breve: 'Il mahjong di Hong Kong: veloce, con fiori e stagioni, si contano i faan.',
    scheda: 'Tessere: 144 con fiori e stagioni. Servono almeno 3 faan per vincere.',
  },
  mcr: {
    id: 'mcr', divisa: 'cinese', nome: 'Cinese', paese: 'Ufficiale', han: '國標', hanInsegna: '麻將',
    tessere: 42, colore: '#d4001a',
    breve: 'Il mahjong cinese ufficiale (MCR): 81 combinazioni, almeno 8 punti per vincere.',
    scheda: 'Tessere: 144 con fiori e stagioni. Si vince con almeno 8 punti di combinazioni.',
  },
};
const ORDINE_REGOLE = ['riichi', 'hk', 'mcr'];
// La divisa della schermata di scelta iniziale e delle schermate comuni
const DIVISA_COMUNE = 'cinese';
