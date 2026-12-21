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
    // la home: la strada di questo regolamento (combinazioni = quante tacche, combT = come si scrive)
    home: { combinazioni: 40, combT: '≈40', soglia: '1 yaku', kicker: 'Strada 2', entra: 'Entra',
      testo: 'Regole chiare. All\'inizio bastano 5 o 6 combinazioni; i punti li conta il contapunti. Dal set si tolgono fiori e stagioni.' },
  },
  hk: {
    id: 'hk', divisa: 'hk', nome: 'Hong Kong', paese: 'Cantonese', han: '香港', hanInsegna: '麻將館',
    tessere: 42, colore: '#07060e',
    breve: 'Il mahjong di Hong Kong: veloce, con fiori e stagioni, si contano i faan.',
    scheda: 'Tessere: 144 con fiori e stagioni. Servono almeno 3 faan per vincere.',
    home: { combinazioni: 20, combT: '≈20', soglia: '3 faan', kicker: 'Strada 1 · consigliata', entra: 'Parti da qui',
      testo: 'Punti veloci, le combinazioni che escono sono poche. Si gioca con fiori e stagioni: il set della valigetta va bene così.' },
  },
  mcr: {
    id: 'mcr', divisa: 'cinese', nome: 'Cinese', paese: 'Ufficiale', han: '國標', hanInsegna: '麻將',
    tessere: 42, colore: '#d4001a',
    breve: 'Il mahjong cinese ufficiale (MCR): 81 combinazioni, almeno 8 punti per vincere.',
    scheda: 'Tessere: 144 con fiori e stagioni. Si vince con almeno 8 punti di combinazioni.',
    home: { combinazioni: 81, combT: '81', soglia: '8 punti', kicker: 'Strada 3 · per ultima', entra: 'Entra',
      testo: 'Il regolamento dei tornei: una mano qualsiasi non basta, per chiudere servono 8 punti di combinazioni.' },
  },
};
const ORDINE_REGOLE = ['riichi', 'hk', 'mcr'];
// L'ordine delle tre strade nella home (quello consigliato per imparare)
const ORDINE_HOME = ['hk', 'riichi', 'mcr'];
// La divisa della home e delle schermate comuni
const DIVISA_COMUNE = 'cinese';
