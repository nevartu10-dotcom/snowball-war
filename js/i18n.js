// Simple translations. Add a language by adding a block with the same keys.
const STR = {
  en: {
    language: 'Language',
    sub: '2–6 player turn-based snowball fight. 3 hits and you\'re out!',
    yourName: 'Your name', namePh: 'e.g. Tuomas',
    joinGame: 'Join game', or: 'or', create: 'Create new game',
    gameCode: 'Game code', inviteWa: 'Invite via WhatsApp', share: 'Share…', copy: 'Copy link',
    numPlayers: 'Number of players', players: 'Players', shirt: 'Your shirt colour',
    tip: 'Tip: after sharing the link, come back to this screen so friends can join.',
    playAgain: 'Play again', waitHost: 'Waiting for the host to start a new round…', backStart: 'Back to start',
    gameOver: 'Game over',
    hint: 'Drag down to pull back · sideways to aim · release to throw',
    chatPh: 'Write a message…', send: 'Send',
    q1: 'Nice shot! 👏', q2: 'Missed me! 😜', q3: 'You\'re next! 🎯', q4: 'Ouch! 🤕',
    nameFirst: 'Type your name first.', creating: 'Creating game…', joining: 'Joining game {code}…',
    errCreate: 'Could not create a game. Try again.',
    errLib: 'Could not load the network library. Check your connection.',
    errNotFound: 'Game not found. Ask the host to keep the game open.',
    errConn: 'Connection failed ({type}).',
    errReach: 'Could not reach the game. Try again.',
    errServer: 'Could not connect to the game server. Check your internet connection and try again.',
    errFull: 'This game is full ({n} players).',
    errStarted: 'This game has already started.',
    lost: 'Connection lost', lostSub: 'The host left or the connection dropped.',
    youTag: ' (you)', host: 'host', waitingPlayer: 'Waiting for player…', starting: 'Starting…',
    joinedStatus: '{n}/{max} players joined — the game starts automatically when {max} have joined.',
    sizeMin: 'Can\'t go below {n} — that many have already joined.',
    sizeChoose: 'Choose how many players this game is for.',
    sizeGuest: 'This game is for {n} players.',
    inviteText: 'Snowball fight! ❄️ Join my game (code {code})',
    copied: 'Link copied', copyPrompt: 'Copy this link:',
    playerLeft: 'A player left — waiting for {n} again',
    skipLeft: '{name} disconnected — turn skipped', skipTime: '{name} ran out of time',
    go: 'Go!', getReady: 'Get ready!',
    yourTurn: 'Your turn! Pull down and release', aiming: '{name} is aiming…',
    calm: 'Calm', light: 'Light wind', windy: 'Windy', strong: 'Strong wind',
    throws: '{name} throws!',
    youOut: '💥 You are OUT!', otherOut: '💥 {name} is OUT!',
    youHit: '💥 You were hit!', otherHit: '💥 {name} was hit!',
    blocked: 'Blocked by snow!', missed: 'Missed!',
    youWin: '🏆 You win!', wins: '🏆 {name} wins!', winSub: 'Last one standing in the snowball fight.',
    you: 'You', player: 'Player', out: 'OUT', away: ' (away)',
    invited: 'You are invited to game {code} ❄️',
    howTitle: '❓ How to play',
    how1: 'Players take turns throwing snowballs. Everyone watches each throw.',
    how2: 'On your turn, put your finger anywhere on the screen and drag it DOWN to pull the slingshot back. The further you pull, the harder the throw.',
    how3: 'Drag sideways to aim. Like a real slingshot, pull LEFT to throw RIGHT and pull RIGHT to throw LEFT. The dotted line shows where the snowball starts flying.',
    how4: 'Let go to throw. A very short pull cancels the throw.',
    how5: 'Watch the wind arrow: it pushes the snowball and changes every turn. Snow forts and the snowman block throws, so lob over them.',
    how6: 'You have 15 seconds per turn. 3 hits and you are out. The last player standing wins!',
    how7: 'Tap 💬 to chat and 🔊 to turn sounds on or off.',
    readyBtn: 'Ready – join the game!', readyDone: 'You\'re in! Waiting for the others…',
    choosing: 'choosing…', newPlayer: 'New player',
    readyStatus: '{r}/{max} players ready — the game starts when all {max} have joined and are ready.',
  },
  fi: {
    language: 'Kieli',
    sub: 'Vuoropohjainen lumisota 2–6 pelaajalle. Kolme osumaa ja olet ulkona!',
    yourName: 'Nimesi', namePh: 'esim. Tuomas',
    joinGame: 'Liity peliin', or: 'tai', create: 'Luo uusi peli',
    gameCode: 'Pelikoodi', inviteWa: 'Kutsu WhatsAppilla', share: 'Jaa…', copy: 'Kopioi linkki',
    numPlayers: 'Pelaajien määrä', players: 'Pelaajat', shirt: 'Paitasi väri',
    tip: 'Vinkki: palaa tähän näkymään linkin jakamisen jälkeen, jotta kaverit pääsevät liittymään.',
    playAgain: 'Pelaa uudelleen', waitHost: 'Odotetaan, että isäntä aloittaa uuden kierroksen…', backStart: 'Takaisin alkuun',
    gameOver: 'Peli päättyi',
    hint: 'Vedä alas jännittääksesi · sivulle tähdätäksesi · päästä irti heittääksesi',
    chatPh: 'Kirjoita viesti…', send: 'Lähetä',
    q1: 'Hyvä heitto! 👏', q2: 'Ohi meni! 😜', q3: 'Sinä olet seuraava! 🎯', q4: 'Auts! 🤕',
    nameFirst: 'Kirjoita ensin nimesi.', creating: 'Luodaan peliä…', joining: 'Liitytään peliin {code}…',
    errCreate: 'Pelin luominen epäonnistui. Yritä uudelleen.',
    errLib: 'Verkkokirjaston lataus epäonnistui. Tarkista yhteys.',
    errNotFound: 'Peliä ei löytynyt. Pyydä isäntää pitämään peli auki.',
    errConn: 'Yhteys epäonnistui ({type}).',
    errReach: 'Peliin ei saatu yhteyttä. Yritä uudelleen.',
    errServer: 'Pelipalvelimeen ei saatu yhteyttä. Tarkista nettiyhteys ja yritä uudelleen.',
    errFull: 'Peli on täynnä ({n} pelaajaa).',
    errStarted: 'Peli on jo alkanut.',
    lost: 'Yhteys katkesi', lostSub: 'Isäntä poistui tai yhteys katkesi.',
    youTag: ' (sinä)', host: 'isäntä', waitingPlayer: 'Odotetaan pelaajaa…', starting: 'Aloitetaan…',
    joinedStatus: '{n}/{max} pelaajaa liittynyt – peli alkaa automaattisesti, kun {max} on liittynyt.',
    sizeMin: 'Alle {n} ei voi valita – niin moni on jo liittynyt.',
    sizeChoose: 'Valitse, montako pelaajaa peliin otetaan.',
    sizeGuest: 'Peli on {n} pelaajalle.',
    inviteText: 'Lumisota! ❄️ Liity peliini (koodi {code})',
    copied: 'Linkki kopioitu', copyPrompt: 'Kopioi tämä linkki:',
    playerLeft: 'Pelaaja poistui – odotetaan taas {n} pelaajaa',
    skipLeft: '{name} katkaisi yhteyden – vuoro ohitettiin', skipTime: '{name}: aika loppui',
    go: 'Nyt!', getReady: 'Valmistaudu!',
    yourTurn: 'Sinun vuorosi! Vedä alas ja päästä irti', aiming: '{name} tähtää…',
    calm: 'Tyyntä', light: 'Heikko tuuli', windy: 'Tuulista', strong: 'Kova tuuli',
    throws: '{name} heittää!',
    youOut: '💥 Olet ulkona!', otherOut: '💥 {name} on ulkona!',
    youHit: '💥 Sinuun osui!', otherHit: '💥 {name} sai osuman!',
    blocked: 'Lumi pysäytti!', missed: 'Ohi!',
    youWin: '🏆 Voitit!', wins: '🏆 {name} voitti!', winSub: 'Viimeinen pystyssä lumisodassa.',
    you: 'Sinä', player: 'Pelaaja', out: 'ULKONA', away: ' (poissa)',
    invited: 'Sinut on kutsuttu peliin {code} ❄️',
    howTitle: '❓ Näin pelaat',
    how1: 'Pelaajat heittävät lumipalloja vuorotellen. Kaikki näkevät jokaisen heiton.',
    how2: 'Kun on vuorosi, laita sormi mihin tahansa kohtaan ruutua ja vedä ALASPÄIN jännittääksesi ritsan. Mitä pidemmälle vedät, sitä kovempi heitto.',
    how3: 'Tähtää vetämällä sivulle. Kuten oikeassa ritsassa: vedä VASEMMALLE heittääksesi OIKEALLE ja OIKEALLE heittääksesi VASEMMALLE. Pisteviiva näyttää, mihin suuntaan pallo lähtee.',
    how4: 'Päästä irti heittääksesi. Hyvin lyhyt veto peruu heiton.',
    how5: 'Seuraa tuulinuolta: tuuli kuljettaa palloa ja vaihtuu joka vuorolla. Lumilinnat ja lumiukko pysäyttävät heitot, joten heitä niiden yli.',
    how6: 'Vuoroa on 15 sekuntia. Kolme osumaa ja olet ulkona. Viimeinen pystyssä oleva voittaa!',
    how7: 'Napauta 💬 keskustellaksesi ja 🔊 laittaaksesi äänet päälle tai pois.',
    readyBtn: 'Valmis – liity peliin!', readyDone: 'Olet mukana! Odotetaan muita…',
    choosing: 'valitsee…', newPlayer: 'Uusi pelaaja',
    readyStatus: '{r}/{max} pelaajaa valmiina – peli alkaa, kun kaikki {max} ovat liittyneet ja valmiina.',
  },
};
export const LANGS = [{ code: 'en', label: 'English', flag: '🇬🇧' }, { code: 'fi', label: 'Suomi', flag: '🇫🇮' }];

let lang = localStorage.getItem('sb-lang') ||
  ((navigator.language || '').toLowerCase().startsWith('fi') ? 'fi' : 'en');
if (!STR[lang]) lang = 'en';

export function getLang() { return lang; }
export function setLang(l) { if (STR[l]) { lang = l; localStorage.setItem('sb-lang', l); applyStatic(); } }

export function t(key, vars = {}) {
  let s = STR[lang][key] ?? STR.en[key] ?? key;
  for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}

// Fill elements marked with data-i18n (text) and data-i18n-ph (placeholder).
export function applyStatic() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach(e => { e.placeholder = t(e.dataset.i18nPh); });
  document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
}
