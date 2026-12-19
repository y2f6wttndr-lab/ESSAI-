/* TAMBOUR·5 — interface : RÉGLAGES › EMP-16 (surface du contrôleur Avatar / HXW EMP-16)
 *
 * Une page de référence, pas un réglage : elle dit ce que chaque contrôle de l'EMP-16 envoie,
 * et ce que TAMBOUR en fait. Rien ici ne modifie le son ni les affectations.
 *   SURFACE     la façade en ASCII (monospace, largeur fixe 74 colonnes) : potards, faders, pads, touches
 *   MESSAGES    ce que TAMBOUR comprend : canal batterie, notes GM, CC 7/74/71, molette, sustain, panique
 *   PADS        la table note → piste des 16 pads (canal 10)
 *   ACTIONS     raccourcis vers RÉGLAGES › MIDI et AFFECTATIONS
 * Source : manuel officiel EMP-16 MIDI PAD V1.01 (dépôt FCC 2BCMZ-EMP-16) + interface/midi.js.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const EMP16 = (() => {
  'use strict';

  // 74 colonnes : vérifié caractère par caractère (pas de tabulation, pas de double largeur)
  const SURFACE = [
    '+========================================================================+',
    '| EMP-16 MIDI PAD          TAMBOUR BATTERIE - RÉGLAGES > EMP-16          |',
    '+========================================================================+',
    '| OLED 128x64       MENU   OK   SET TO       SOLO  <  >  MUTE            |',
    '| < > = PAGES - ^ v = LIGNES - GROS POTARD = VALEUR                      |',
    '+------------------------------------------------------------------------+',
    '| POTARDS                                                                |',
    '|   K1  CC7   NIVEAU      K2  CC74  FILTRE                               |',
    '|   K3  CC71  RÉSONANCE   K4  CC1   MODULATION                           |',
    '|   3 banques A/B/C = 12 potards - canal 10 - Min 0 - Max 127            |',
    '+------------------------------------------------------------------------+',
    '| FADERS                                                                 |',
    '|   F1 CC12    F2 CC13    F3 CC14    F4 CC15    canal 1                  |',
    '|   (valeurs d’usine - s’apprennent dans AFFECTATIONS)                   |',
    '+------------------------------------------------------------------------+',
    '| BOUTONS   A  B  C  D = BANQUES DE PADS  (4 x 16 = 64)                  |',
    '| TRANSPORT PLAY 60 - REC 61 - CYCLE 62 - FF 63 - RW 64                  |',
    '+------------------------------------------------------------------------+',
    '| PADS - note envoyée / piste TAMBOUR (canal batterie 10)                |',
    '|  13  52  T5     14  53  T6       15  54  T7       16  55  T8           |',
    '|   9  37  T3     10  39  T3       11  40  T3       12  44  T4           |',
    '|   5  41  T2      6  43  T2        7  45  T2        8  47  T2           |',
    '|   1  36  T1      2  38  T3        3  42  T4        4  46  T4           |',
    '+------------------------------------------------------------------------+',
    '| TOUCHES  NOTE REPEAT - STEP - 16 LEVEL - FULL LEVEL                    |',
    '|          SHIFT (SET TO) - WIRELESS (MIDI PAD-01)                       |',
    '+------------------------------------------------------------------------+',
    '| ÉDITION  MENU > Trigger > OK > taper le pad / tourner                  |',
    '|          le potard > pages 1-2-3 > OK pour sauver                      |',
    '| BANQUES  Shift + OK = SET TO > A / B / C / D / ALL                     |',
    '+========================================================================+'
  ].join('\n');

  // pad 1 → 16 : note GM (canal 10) et piste de TAMBOUR (NOTEMAP de interface/midi.js)
  const PADS = [
    [1, 36, 'T1', 'GROSSE CAISSE'], [2, 38, 'T3', 'CAISSE CLAIRE'], [3, 42, 'T4', 'CHARLESTON FERMÉ'], [4, 46, 'T4', 'CHARLESTON OUVERT'],
    [5, 41, 'T2', 'TOM BASSE'], [6, 43, 'T2', 'TOM BAS MÉDIUM'], [7, 45, 'T2', 'TOM MÉDIUM'], [8, 47, 'T2', 'TOM MÉD. BAS'],
    [9, 37, 'T3', 'SIDE STICK'], [10, 39, 'T3', 'CLAP'], [11, 40, 'T3', 'CAISSE ÉLECTRO'], [12, 44, 'T4', 'CHARLESTON PÉDALE'],
    [13, 52, 'T5', 'CYMBALE CHINOISE'], [14, 53, 'T6', 'CLOCHE RIDE'], [15, 54, 'T7', 'TAMBOURIN'], [16, 55, 'T8', 'SPLASH']
  ];

  // ce que TAMBOUR fait d'un message (interface/midi.js, route() et perform())
  const MSG = [
    ['NOTE · CANAL 10 · 35 → 55', 'l’EMP-16 d’usine : chaque note tombe sur une piste (table GM ci-dessous)'],
    ['NOTE · AUTRE CANAL', 'joue sur la PISTE CHOISIE (ou sur la piste N si ROUTAGE = CANAL 1–8 → PISTE 1–8)'],
    ['CC 7 · CC 74 · CC 71', 'NIVEAU · FILTRE · RÉSONANCE de la piste visée — reconnus sans apprentissage'],
    ['CC 1', 'MOLLETTE (modulation) de la piste visée'],
    ['CC 64', 'SUSTAIN : enfoncé à partir de 64, relâché en dessous'],
    ['CC 120 · CC 123', 'PANIQUE : coupe toutes les notes'],
    ['TOUT LE RESTE', 'muet tant qu’on ne l’a pas APPRIS (RÉGLAGES › AFFECTATIONS)']
  ];

  // ce que le boîtier sait faire en plus, et qui ne passe pas par TAMBOUR
  const BOITIER = [
    ['COULEURS LED', '16 couleurs programmables (allumée / éteinte) par pad — MENU › Trigger › page 4'],
    ['VÉLOCITÉ', 'FULL LEVEL = 127 fixe · Shift + FULL LEVEL = 63 · 16 LEVEL = la vélocité se répartit de 8 à 127 sur les 16 pads'],
    ['SÉQUENCEUR', '16 pas (PAD 1 à 16) : STEP pour écrire, PLAY / STOP pour lancer — une séquence par banque'],
    ['NOTE REPEAT', 'tenir un pad = répétition ; Shift + NOTE REPEAT règle tempo, division et gate'],
    ['BLUETOOTH', 'WIRELESS : LED clignotante = prêt, fixe = connecté · nom « MIDI PAD-01 »'],
    ['VEILLE', '30 minutes sans geste : écran et LED éteints — un pad réveille le boîtier'],
    ['REMISE À ZÉRO', 'tenir OK 5 secondes → Yes → OK (efface TOUS les paramètres)'],
    ['VERSION', 'OK 8 fois de suite depuis le menu principal']
  ];

  // ---------- façade (sprites du kit : pad_off / pad_red / knob / fcap) ----------
  function faceplate(h) {
    const oled = h('div', { class: 'e16-oled' });
    const dire = (haut, bas) => { oled.textContent = ''; oled.append(h('b', {}, haut), h('span', {}, bas)); };
    dire('EMP-16 · PRÊT', 'CANAL BATTERIE 10 · 16 PADS');

    const bouton = (t, on) => h('button', { class: 'e16-btn' + (on ? ' on' : ''), type: 'button' }, t);
    const potard = (n, cc, nom, a) => h('div', { class: 'e16-knob' },
      h('i', { style: '--a:' + a + 'deg' }), h('span', {}, 'K' + n), h('em', {}, nom + ' ' + cc));

    // disposition réelle du boîtier : rangée du haut = PAD 13 → 16
    const ordre = [13, 14, 15, 16, 9, 10, 11, 12, 5, 6, 7, 8, 1, 2, 3, 4];
    const par = new Map(PADS.map((p) => [p[0], p]));
    const pads = ordre.map((n) => {
      const [, note, tr, role] = par.get(n);
      const b = h('button', { class: 'e16-pad', type: 'button', 'aria-label': 'PAD ' + n + ' · note ' + note + ' · piste ' + tr });
      b.addEventListener('click', () => {
        b.classList.toggle('on');
        dire('PAD ' + n + ' · NOTE ' + note, 'PISTE ' + tr + ' · ' + role);
      });
      return h('div', { class: 'e16-padwrap' }, b, h('span', {}, n + ' · ' + note + ' · ' + tr));
    });

    const banque = h('div', { class: 'e16-bank' });
    ['A', 'B', 'C', 'D'].forEach((k, i) => {
      const b = bouton(k, i === 0);
      b.addEventListener('click', () => {
        [...banque.querySelectorAll('.e16-btn')].forEach((x) => { if (x.dataset.bank) x.classList.toggle('on', x === b); });
        dire('BANQUE ' + k, '16 PADS · CANAL 10');
      });
      b.dataset.bank = '1';
      banque.append(b);
    });
    banque.append(h('span', { class: 'e16-crans' }), bouton('STEP'), bouton('16 LEVEL'));

    const faders = [1, 2, 3, 4].map((n, i) => h('div', { class: 'e16-fader' },
      h('div', { class: 'e16-rail' }, h('i', { class: 'e16-cap', style: '--y:' + [.72, .58, .44, .66][i] })),
      h('span', {}, 'F' + n)));

    return h('div', { class: 'e16-face' },
      h('div', { class: 'e16-col' },
        h('div', { class: 'e16-knobs' },
          potard(1, 'CC7', 'NIVEAU', -28), potard(2, 'CC74', 'FILTRE', 8), potard(3, 'CC71', 'RÉSO', 44), potard(4, 'CC1', 'MOD', 78)),
        h('div', { class: 'e16-screen' },
          h('div', { class: 'e16-sel' }, h('i'), h('span', {}, 'SELECT')),
          oled,
          h('div', { class: 'e16-menu' }, bouton('MENU'), bouton('OK'), bouton('SET TO'))),
        h('div', { class: 'e16-keys' },
          bouton('SHIFT'), bouton('WIRELESS'), bouton('NOTE REPEAT'), bouton('STEP'),
          bouton('PLAY/STOP'), bouton('REC'), bouton('KNOB BANK'), bouton('SOLO'), bouton('MUTE')),
        h('div', { class: 'e16-sep' }),
        h('div', { class: 'e16-faders' }, ...faders),
        h('div', { class: 'e16-silk' }, h('b', {}, 'EMP-16'), h('span', {}, 'MIDI PAD · 16 PADS · 4 BANQUES · TAMBOUR'))),
      h('div', { class: 'e16-col' },
        banque,
        h('div', { class: 'e16-pads' }, ...pads)));
  }

  function panel(K) {
    const { h, line, btn, toast, ouvrir } = K;
    const pre = h('pre', { class: 'e16-pre' });
    pre.textContent = SURFACE;
    const copier = async () => {
      try { await navigator.clipboard.writeText(SURFACE); toast('SURFACE EMP-16 COPIÉE'); }
      catch (e) { toast('COPIE IMPOSSIBLE ICI · SÉLECTIONNEZ LE TEXTE'); }
    };
    // 16 cases de pads, dans l'ordre du boîtier : PAD 1 → 16
    const cells = PADS.map(([n, note, tr, role]) => h('div', { class: 'e16-cell' },
      h('b', {}, 'PAD ' + n + ' · ' + tr),
      h('i', {}, 'NOTE ' + note),
      h('span', {}, role)));
    return [
      h('p', { class: 'rpara' }, 'LA FAÇADE DE L’EMP-16 ET CE QUE TAMBOUR FAIT DE CHAQUE MESSAGE. RIEN NE SE RÈGLE ICI : C’EST LA FICHE DE RÉFÉRENCE DU BOÎTIER. LES VALEURS INDIQUÉES SONT CELLES QUE TAMBOUR RECONNAÎT SANS APPRENTISSAGE.'),
      faceplate(h),
      line('FAÇADE', btn('TOUT ÉTEINDRE', () => ouvrir('emp16')), btn('OUVRIR MIDI', () => ouvrir('midi')), btn('OUVRIR AFFECTATIONS', () => ouvrir('learn')),
        h('span', { class: 'rnote' }, 'TOUCHEZ UN PAD : SON ÉCRAN INDIQUE LA NOTE ET LA PISTE')),
      h('div', { class: 'rtitle e16-t' }, 'LA MÊME SURFACE EN ASCII'),
      pre,
      line('SURFACE', btn('COPIER L’ASCII', copier),
        h('span', { class: 'rnote' }, 'ASCII 74 COLONNES · DÉFILEMENT HORIZONTAL SI L’ÉCRAN EST ÉTROIT')),
      h('div', { class: 'rtitle e16-t' }, 'CE QUE TAMBOUR COMPREND'),
      h('div', { class: 'maps' }, ...MSG.map(([a, b]) => h('div', { class: 'mrow smc' }, h('span', {}, a), h('span', {}, b)))),
      h('div', { class: 'rtitle e16-t' }, 'LES 16 PADS · CANAL 10'),
      h('div', { class: 'e16-grid' }, ...cells),
      h('p', { class: 'rpara' }, 'T1 À T8 = LES HUIT PISTES DE TAMBOUR. LES NOTES 35 À 51 ALLUMENT LES PISTES 1 À 4, LES NOTES 52 À 55 LES PISTES 5 À 8 : D’USINE, LES PADS 1 À 12 JOUENT DÉJÀ, IL SUFFIT DE METTRE 52 · 53 · 54 · 55 SUR LES PADS 13 À 16.'),
      h('p', { class: 'rpara' }, 'ÉDITION SUR LE BOÎTIER : MENU → Trigger → OK, TAPER LE PAD, ◀ ▶ POUR LES PAGES, TOURNER LE GROS POTARD POUR LA VALEUR, OK POUR SAUVER, PUIS SHIFT + OK (SET TO) → ALL POUR RECOPIER SUR LES BANQUES B, C ET D.'),
      h('div', { class: 'rtitle e16-t' }, 'LE RESTE DU BOÎTIER'),
      h('div', { class: 'maps' }, ...BOITIER.map(([a, b]) => h('div', { class: 'mrow smc' }, h('span', {}, a), h('span', {}, b)))),
      h('p', { class: 'rnote' }, 'LE MIDI DU NAVIGATEUR N’EXISTE QUE SUR ORDINATEUR (CHROME, EDGE, OPERA) ET ANDROID : SUR iPAD, L’EMP-16 NE PILOTE PAS TAMBOUR EN DIRECT.')
    ];
  }

  return { panel, surface: SURFACE, pads: PADS };
})();
