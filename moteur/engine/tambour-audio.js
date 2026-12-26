/* FICHIER FABRIQUÉ — moteur audio TAMBOUR isolé (navigateur).
 * Régénérer : node moteur-audio/outils/assembler.js
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
/* FICHIER FABRIQUÉ — catalogue des modules déconstruits. */
(function (G) { G.TB_AUDIO_MODULES = {
  "acid": {
    "id": "acid",
    "nom": "TB-303",
    "court": "303",
    "pistes": "synthe",
    "root": 36,
    "mix": {
      "drive": 0.1,
      "send": 0.12,
      "level": 0.62
    },
    "defauts": {
      "wave": 0,
      "acut": 0.3,
      "ares": 0.72,
      "envm": 0.55,
      "adec": 0.38,
      "acc": 0.65,
      "dist": 0.18,
      "glide": 0.06,
      "vmode": 2,
      "poly": 1,
      "prio": 0,
      "atk": 0.002,
      "dec": 1.8,
      "sus": 0.5,
      "rel": 0.012,
      "vel": 0.2,
      "cut": 20000,
      "res": 0,
      "ftype": 0,
      "gain": 1
    },
    "labels": [
      [
        "wave",
        "acut",
        "ares",
        "envm"
      ],
      [
        "adec",
        "acc",
        "glide",
        "dist"
      ]
    ],
    "alias": {
      "cut": "acut",
      "res": "ares"
    },
    "macros": [
      {
        "n": "CUTOFF",
        "d": [
          [
            "acut",
            0.08,
            0.85
          ]
        ]
      },
      {
        "n": "RÉSO",
        "d": [
          [
            "ares",
            0.2,
            0.96
          ]
        ]
      },
      {
        "n": "ENV",
        "d": [
          [
            "envm",
            0.1,
            1
          ],
          [
            "adec",
            0.15,
            0.7
          ]
        ]
      },
      {
        "n": "DISTO",
        "d": [
          [
            "dist",
            0,
            0.9
          ]
        ]
      }
    ],
    "presets": {
      "ACID 1": {
        "wave": 0,
        "acut": 0.28,
        "ares": 0.78,
        "envm": 0.62,
        "adec": 0.34,
        "acc": 0.7,
        "dist": 0.2
      },
      "SQUELCH": {
        "wave": 0,
        "acut": 0.15,
        "ares": 0.94,
        "envm": 0.88,
        "adec": 0.22,
        "acc": 0.9,
        "dist": 0.32
      },
      "CARRÉ ROND": {
        "wave": 1,
        "acut": 0.36,
        "ares": 0.4,
        "envm": 0.35,
        "adec": 0.6,
        "acc": 0.45,
        "dist": 0.06
      },
      "HARDFLOOR": {
        "wave": 0,
        "acut": 0.22,
        "ares": 0.86,
        "envm": 0.78,
        "adec": 0.44,
        "acc": 0.8,
        "dist": 0.7
      },
      "SOUS-MARIN": {
        "wave": 1,
        "acut": 0.12,
        "ares": 0.7,
        "envm": 0.4,
        "adec": 0.8,
        "acc": 0.5,
        "dist": 0.1
      }
    },
    "styles": {
      "acid": {
        "n": "Acid house"
      },
      "squelch": {
        "n": "Squelch"
      },
      "ronde": {
        "n": "Basse ronde"
      },
      "hard": {
        "n": "Hardfloor"
      },
      "nuit": {
        "n": "Nuit"
      }
    },
    "interface": {
      "ui": true,
      "pages": true,
      "random": true,
      "dsp": true,
      "lecture": false
    }
  },
  "bassline": {
    "id": "bassline",
    "nom": "Bassline",
    "court": "BLN",
    "pistes": "synthe",
    "root": 36,
    "mix": {
      "drive": 0.1,
      "send": 0.12,
      "level": 0.62
    },
    "defauts": {
      "wave": 0,
      "acut": 0.45,
      "ares": 0.6,
      "envm": 0.5,
      "adec": 0.38,
      "pulse_width": 0.5,
      "acc": 0.5,
      "dist": 0.18,
      "glide": 0.06,
      "vmode": 2,
      "poly": 1,
      "prio": 0,
      "atk": 0.002,
      "dec": 1.8,
      "sus": 0.6,
      "rel": 0.02,
      "vel": 0.2,
      "cut": 20000,
      "res": 0,
      "ftype": 0,
      "gain": 1
    },
    "labels": [
      [
        "wave",
        "acut",
        "ares",
        "envm"
      ],
      [
        "adec",
        "pulse_width",
        "glide",
        "dist"
      ]
    ],
    "alias": {
      "cut": "acut",
      "res": "ares"
    },
    "macros": [
      {
        "n": "CUTOFF",
        "d": [
          [
            "acut",
            0.15,
            0.85
          ]
        ]
      },
      {
        "n": "WIDTH",
        "d": [
          [
            "pulse_width",
            0.05,
            0.95
          ]
        ]
      },
      {
        "n": "ENV",
        "d": [
          [
            "envm",
            0.1,
            1
          ],
          [
            "adec",
            0.15,
            0.7
          ]
        ]
      },
      {
        "n": "DISTO",
        "d": [
          [
            "dist",
            0,
            0.9
          ]
        ]
      }
    ],
    "presets": {
      "BASIC": {
        "wave": 0,
        "acut": 0.38,
        "ares": 0.5,
        "envm": 0.4,
        "adec": 0.3,
        "pulse_width": 0.6,
        "dist": 0.1
      },
      "MODULATED": {
        "wave": 1,
        "acut": 0.25,
        "ares": 0.75,
        "envm": 0.8,
        "adec": 0.5,
        "pulse_width": 0.3,
        "dist": 0.2
      },
      "DISTORTED": {
        "wave": 1,
        "acut": 0.3,
        "ares": 0.6,
        "envm": 0.7,
        "adec": 0.4,
        "pulse_width": 0.8,
        "dist": 0.5
      },
      "SUB ROND": {
        "wave": 0,
        "acut": 0.3,
        "ares": 0.2,
        "envm": 0.15,
        "adec": 0.6,
        "pulse_width": 0.5,
        "dist": 0.05
      },
      "PWM FIN": {
        "wave": 1,
        "acut": 0.42,
        "ares": 0.55,
        "envm": 0.5,
        "adec": 0.35,
        "pulse_width": 0.12,
        "dist": 0.15
      }
    },
    "styles": {
      "basic": {
        "n": "Basic"
      },
      "modulated": {
        "n": "Modulated"
      },
      "distorted": {
        "n": "Distorted"
      }
    },
    "interface": {
      "ui": true,
      "pages": true,
      "random": true,
      "dsp": true,
      "lecture": false
    }
  },
  "tts": {
    "id": "tts",
    "nom": "Text to speech",
    "court": "TTS",
    "pistes": "synthe",
    "root": 48,
    "mix": {
      "drive": 0.1,
      "send": 0.25,
      "level": 0.7
    },
    "defauts": {
      "phrase": 1,
      "text": "",
      "buzz": 0.8,
      "breath": 0.15,
      "formant_q": 0.6,
      "decay": 0.4,
      "cons": 0.6,
      "dist": 0.15,
      "atk": 0.005,
      "dec": 0.3,
      "sus": 1,
      "rel": 0.12,
      "vel": 0.3
    },
    "labels": [
      [
        "phrase",
        "buzz",
        "breath",
        "formant_q"
      ],
      [
        "decay",
        "cons",
        "dist",
        "gain"
      ]
    ],
    "alias": null,
    "macros": [
      {
        "n": "DÉBIT",
        "d": [
          [
            "decay",
            0,
            1
          ]
        ]
      },
      {
        "n": "SOUFFLE",
        "d": [
          [
            "breath",
            0,
            1
          ],
          [
            "buzz",
            1,
            0.2
          ]
        ]
      },
      {
        "n": "RÉSO",
        "d": [
          [
            "formant_q",
            0.1,
            0.95
          ]
        ]
      },
      {
        "n": "DISTO",
        "d": [
          [
            "dist",
            0,
            0.9
          ]
        ]
      }
    ],
    "presets": {
      "PAROLE": {
        "phrase": 2,
        "buzz": 0.8,
        "breath": 0.15,
        "formant_q": 0.6,
        "decay": 0.4,
        "cons": 0.6,
        "dist": 0.1
      },
      "ROBOT": {
        "phrase": 5,
        "buzz": 0.95,
        "breath": 0,
        "formant_q": 0.9,
        "decay": 0.25,
        "cons": 0.5,
        "dist": 0.7
      },
      "FANTÔME": {
        "phrase": 7,
        "buzz": 0.15,
        "breath": 0.85,
        "formant_q": 0.5,
        "decay": 0.7,
        "cons": 0.8,
        "dist": 0
      },
      "ALERTE": {
        "phrase": 6,
        "buzz": 0.9,
        "breath": 0.1,
        "formant_q": 0.75,
        "decay": 0.2,
        "cons": 0.7,
        "dist": 0.45
      }
    },
    "styles": {
      "robot": {
        "n": "Robot"
      },
      "chuchote": {
        "n": "Chuchoté"
      },
      "radio": {
        "n": "Radio"
      }
    },
    "interface": {
      "ui": true,
      "pages": true,
      "random": true,
      "dsp": true,
      "lecture": false
    }
  },
  "sample": {
    "id": "sample",
    "nom": "ÉCHANTILLONS",
    "court": "SAMPLES",
    "pistes": "toutes",
    "root": 60,
    "mix": {
      "drive": 0,
      "send": 0.05,
      "level": 0.75
    },
    "defauts": {
      "bank": "",
      "smp": 0,
      "map": 0,
      "mode": 0,
      "start": 0,
      "end": 1,
      "rev": 0,
      "tune": 0,
      "atk": 0.001,
      "dec": 1,
      "sus": 1,
      "rel": 0.08,
      "cut": 20000,
      "res": 0,
      "ftype": 0,
      "vel": 0.7,
      "gain": 1,
      "pan": 0,
      "poly": 8
    },
    "labels": [
      [
        "smp",
        "start",
        "end",
        "tune"
      ],
      [
        "atk",
        "rel",
        "cut",
        "res"
      ]
    ],
    "alias": null,
    "macros": [
      {
        "n": "FILTRE",
        "d": [
          [
            "cut",
            0.3,
            1
          ]
        ]
      },
      {
        "n": "ACCORD",
        "d": [
          [
            "tune",
            0.35,
            0.65
          ]
        ]
      },
      {
        "n": "LONGUEUR",
        "d": [
          [
            "end",
            0.08,
            1
          ]
        ]
      },
      {
        "n": "ESPACE",
        "d": [
          [
            "mix.send",
            0,
            0.8
          ]
        ]
      }
    ],
    "presets": null,
    "styles": {},
    "interface": {
      "ui": true,
      "pages": true,
      "random": true,
      "dsp": false,
      "lecture": true
    }
  }
}; })(globalThis);

/* ===================== noyau/contrat.js ===================== */
/* TAMBOUR — moteur audio isolé · CONTRAT DES BRIQUES
 *
 * Une brique est une unité sonore interchangeable : une source, un traitement, un bus
 * ou une analyse. Le moteur ne connaît que ce contrat ; il ne sait pas ce qu'il y a
 * dedans. Remplacer une réverbération à convolution par une réverbération à réseau,
 * ou un synthé par un module, ne demande donc aucune modification du graphe.
 *
 *   {
 *     id:        'traitement.reverb'          identifiant unique, stable
 *     nom:       'Réverbération'              nom affiché
 *     famille:   'source' | 'traitement' | 'bus' | 'analyse' | 'horloge'
 *     entree:    null | { canaux: 1 | 2 }     null pour une source
 *     sorties:   ['out', ...]                 ports de sortie nommés
 *     params:    { nom: { defaut, min?, max?, unite? } }
 *     processeur:'tb-reverb'                  optionnel : processeur worklet utilisé
 *     creer(ctx, options) -> instance
 *   }
 *
 * Une instance rend obligatoirement :
 *   { entree, sorties: { out: AudioNode, ... }, regler(nom, valeur, t), liberer() }
 * et peut rendre : envoyer(message), etat(), noteOn(...), coup(...).
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const FAMILLES = Object.freeze(['source', 'traitement', 'bus', 'analyse', 'horloge']);
  const registre = new Map();

  class ErreurBrique extends Error {
    constructor(message) { super(message); this.name = 'ErreurBrique'; }
  }

  function estObjet(x) { return x && typeof x === 'object' && !Array.isArray(x); }

  function verifier(b) {
    if (!estObjet(b)) throw new ErreurBrique('une brique doit être un objet');
    if (typeof b.id !== 'string' || !/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(b.id)) {
      throw new ErreurBrique('id invalide (attendu : famille.nom, minuscules) : ' + String(b.id));
    }
    if (typeof b.nom !== 'string' || !b.nom) throw new ErreurBrique(b.id + ' : nom manquant');
    if (!FAMILLES.includes(b.famille)) throw new ErreurBrique(b.id + ' : famille inconnue ' + String(b.famille));
    if (b.famille === 'source') {
      if (b.entree) throw new ErreurBrique(b.id + ' : une source ne doit pas avoir d\'entrée');
    } else if (!estObjet(b.entree) || ![1, 2].includes(b.entree.canaux)) {
      throw new ErreurBrique(b.id + ' : entrée invalide (null pour une source, sinon { canaux: 1|2 })');
    }
    if (b.sorties != null) {
      if (!Array.isArray(b.sorties) || !b.sorties.length || b.sorties.some((s) => typeof s !== 'string')) {
        throw new ErreurBrique(b.id + ' : sorties doit être une liste de noms');
      }
      if (new Set(b.sorties).size !== b.sorties.length) throw new ErreurBrique(b.id + ' : noms de sortie en double');
      if (!b.sorties.includes('out')) throw new ErreurBrique(b.id + ' : la sortie « out » est obligatoire');
    }
    if (b.params != null) {
      if (!estObjet(b.params)) throw new ErreurBrique(b.id + ' : params doit être un objet');
      for (const k in b.params) {
        const p = b.params[k];
        if (!estObjet(p)) throw new ErreurBrique(b.id + '.' + k + ' : description de paramètre invalide');
        if (!('defaut' in p)) throw new ErreurBrique(b.id + '.' + k + ' : defaut manquant');
        if (p.min != null && p.max != null && p.min > p.max) throw new ErreurBrique(b.id + '.' + k + ' : min > max');
      }
    }
    if (typeof b.creer !== 'function') throw new ErreurBrique(b.id + ' : creer() manquant');
    return b;
  }

  function definir(b) {
    verifier(b);
    const ancienne = registre.get(b.id);
    if (ancienne && ancienne !== b) throw new ErreurBrique('brique déjà définie : ' + b.id);
    // valeurs par défaut normalisées, sans muter la définition de l'auteur
    const propre = Object.assign({}, b, {
      sorties: Object.freeze((b.sorties || ['out']).slice()),
      params: Object.freeze(Object.assign({}, b.params || {})),
    });
    Object.freeze(propre);
    registre.set(b.id, propre);
    return propre;
  }

  function obtenir(id) {
    const b = registre.get(id);
    if (!b) throw new ErreurBrique('brique inconnue : ' + id + ' (disponibles : ' + [...registre.keys()].join(', ') + ')');
    return b;
  }

  function lister(famille) {
    const out = [];
    for (const b of registre.values()) if (!famille || b.famille === famille) out.push(b);
    return out;
  }

  function valeursParDefaut(b) {
    const o = {};
    for (const k in b.params) o[k] = b.params[k].defaut;
    return o;
  }

  TA.contrat = Object.freeze({
    FAMILLES,
    verifier,
    definir,
    obtenir,
    lister,
    valeursParDefaut,
    ids: () => [...registre.keys()],
    taille: () => registre.size,
    ErreurBrique,
  });
  // raccourcis d'écriture pour les fichiers de briques
  TA.definir = definir;
  TA.obtenir = obtenir;
})(globalThis);

/* ===================== noyau/parametres.js ===================== */
/* TAMBOUR — moteur audio isolé · OUTILS DE PARAMÈTRES
 *
 * Tous les réglages passent par les mêmes fonctions :
 *  - lisser() reproduit le comportement du moteur d'origine (setTargetAtTime, 12 ms
 *    par défaut, avec mémorisation de la dernière valeur pour ne pas empiler des
 *    événements d'automation identiques) ;
 *  - courbe() fabrique la courbe de saturation (WaveShaper) ;
 *  - les conversions dB / gain et les bornes sont partagées.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const { clamp, dbEnGain, gainEnDb, melange, rampe } = TBX;

  // même contrat que le moteur d'origine : (AudioParam, valeur, constante de temps)
  function lisser(param, valeur, tc, t) {
    if (!param) return;
    tc = tc || 0.012;
    if (param._tv === valeur && param._tc === tc) return;
    param._tv = valeur;
    param._tc = tc;
    if (t == null) t = 0;
    try {
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
      else {
        const x = param.value;
        param.cancelScheduledValues(t);
        param.setValueAtTime(x, t);
      }
    } catch (e) { /* un AudioParam de test peut ne pas tout offrir */ }
    if (param.setTargetAtTime) param.setTargetAtTime(valeur, t, tc);
    else param.value = valeur;
  }

  function poser(param, valeur) {
    if (!param) return;
    if (param.setValueAtTime) param.setValueAtTime(valeur, 0);
    else param.value = valeur;
  }

  // courbe de saturation normalisée : tanh(k·x)/tanh(k)
  function courbe(k) {
    const n = 2048;
    const c = new Float32Array(n);
    const d = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(k * x) / d;
    }
    return c;
  }

  // [COURBE DOUCE] points de passage demandés (course du fader → gain, en %) :
  //   0 → 0 · 10 → 5 · 25 → 15 · 50 → 25 · 75 → 50 · 100 → 100.
  // Interpolation d'Hermite monotone (PCHIP) : la courbe passe exactement par ces points, sans dépassement.
  const DOUCE_X = [0, 0.10, 0.25, 0.50, 0.75, 1.00];
  const DOUCE_Y = [0, 0.05, 0.15, 0.25, 0.50, 1.00];
  const DOUCE_M = [0.4333333333, 0.5660377358, 0.5106382979, 0.5714285714, 1.3333333333, 2.5];
  function courbeDouce(x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let k = 0;
    while (k < DOUCE_X.length - 2 && x > DOUCE_X[k + 1]) k++;
    const h = DOUCE_X[k + 1] - DOUCE_X[k], t = (x - DOUCE_X[k]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * DOUCE_Y[k] + (t3 - 2 * t2 + t) * DOUCE_M[k] * h
      + (-2 * t3 + 3 * t2) * DOUCE_Y[k + 1] + (t3 - t2) * DOUCE_M[k + 1] * h;
  }

  // courbe de fader : 0 = DOUCE (courbe progressive définie ci-dessus, f(0) = 0, f(1) = 1),
  // 1 = SCRATCH (coupure franche aux extrémités : rampe bornée par la largeur de coupure).
  // Le réglage intermédiaire fond les deux lois ; dans tous les cas f(0) = 0 et f(1) = 1.
  function courbeFader(x, c) {
    x = clamp(x == null ? 0 : x, 0, 1);
    c = clamp(c == null ? 0 : c, 0, 1);
    const douce = courbeDouce(x);
    if (c <= 0) return douce;
    const largeur = 0.03 + 0.97 * (1 - c) * (1 - c);
    const scratch = clamp(x / largeur, 0, 1);
    return douce + (scratch - douce) * c;
  }

  // bornes d'un paramètre décrit dans une brique
  function borner(description, valeur) {
    const min = description && description.min != null ? description.min : -Infinity;
    const max = description && description.max != null ? description.max : Infinity;
    return valeur < min ? min : valeur > max ? max : valeur;
  }

  // fusionne des réglages partiels avec des valeurs par défaut, sans muter
  function reglages(defauts, partiel) {
    return Object.assign({}, defauts || {}, partiel || {});
  }

  TA.parametres = Object.freeze({
    clamp, dbEnGain, gainEnDb, melange, rampe, lisser, poser, courbe, courbeFader, borner, reglages,
    TAUX: 0.012,
  });
})(globalThis);
/* ===================== noyau/contexte.js ===================== */
/* TAMBOUR — moteur audio isolé · CONTEXTE AUDIO
 *
 * Un seul endroit décide de la qualité et de la latence. Le reste du moteur reçoit
 * un contexte déjà réglé, exactement comme le faisait init() dans 04-audio.js.
 *
 * Qualités (comme l'application) :
 *   'basse'   → 24 kHz, tampon « playback », drive sans suréchantillonnage,
 *               réverbération courte, 4 voix par synthé (iPad anciens)
 *   'moyenne' → taux natif, tampon « balanced », 8 voix par synthé
 *   'haute'   → taux natif, tampon « balanced »
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const QUALITES = Object.freeze(['basse', 'moyenne', 'haute']);
  const LATENCES = Object.freeze({ min: 0, normale: 'interactive', stable: 'balanced', large: 'playback' });

  function qualite(nom) {
    const i = QUALITES.indexOf(nom);
    return i < 0 ? 'haute' : QUALITES[i];
  }

  function optionsQualite(nom) {
    const q = qualite(nom);
    return {
      nom: q,
      eco: q === 'basse',
      moyenne: q === 'moyenne',
      sampleRate: q === 'basse' ? 24000 : null,
      polyphonieMax: q === 'basse' ? 4 : q === 'moyenne' ? 8 : 0,
      reverberationMax: q === 'basse' ? 1.6 : q === 'moyenne' ? 3 : 0,
      surEchantillonnage: q !== 'basse',
    };
  }

  function creerContexte(opts) {
    opts = opts || {};
    if (opts.contexte) return opts.contexte;
    const AC = G.AudioContext || G.webkitAudioContext;
    if (!AC) throw new Error('AudioContext indisponible : moteur audio impossible');
    const q = optionsQualite(opts.qualite);
    const latence = opts.latenceHint || (LATENCES[opts.latence] != null ? LATENCES[opts.latence] : 'balanced');
    // un taux explicite (panneau AUDIO) prime sur le preset de qualité ; sinon la
    // qualité « basse » garde son 24 kHz historique
    const taux = opts.sampleRate || (q.eco ? q.sampleRate : null);
    const reglages = {};
    if (latence) reglages.latencyHint = latence;
    if (taux) reglages.sampleRate = taux;
    try { return new AC(reglages); }
    catch (e) {
      // certains navigateurs refusent un taux ou une latence : on retombe sur le défaut
      try { return new AC(latence ? { latencyHint: latence } : {}); }
      catch (e2) { return new AC(); }
    }
  }

  function creerContexteHorsLigne(secondes, opts) {
    opts = opts || {};
    const OAC = G.OfflineAudioContext || G.webkitOfflineAudioContext;
    if (!OAC) throw new Error('OfflineAudioContext indisponible : rendu impossible');
    const sr = opts.sampleRate || 48000;
    return new OAC(2, Math.max(1, Math.ceil(secondes * sr)), sr);
  }

  TA.contexte = Object.freeze({
    QUALITES, LATENCES, qualite, optionsQualite, creerContexte, creerContexteHorsLigne,
    estHorsLigne: (c) => !!(G.OfflineAudioContext && c instanceof G.OfflineAudioContext),
  });
})(globalThis);

/* ===================== noyau/worklet.js ===================== */
/* TAMBOUR — moteur audio isolé · CHARGEMENT DU WORKLET
 *
 * Le worklet n'est plus un texte construit à la volée avec Function.toString() :
 * il est assemblé une fois par moteur-audio/outils/assembler.js dans
 * moteur-audio/dist/worklet.js (processeurs + DSP des modules), puis chargé par URL.
 *
 * Trois essais, dans l'ordre, pour les mêmes raisons que le moteur d'origine :
 *   1. l'URL du fichier (fonctionne en http/https et sur une page servie) ;
 *   2. le texte récupéré puis transformé en Blob (politiques qui refusent l'URL) ;
 *   3. le même texte en data: (file://, blob: interdit).
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const prets = new WeakMap();
  let texteEnCache = null;

  const URL_DEFAUT = 'moteur-audio/dist/worklet.js';

  async function lireTexte(url) {
    if (texteEnCache) return texteEnCache;
    if (typeof fetch !== 'function') throw new Error('fetch indisponible pour relire le worklet');
    const r = await fetch(url, { cache: 'force-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status + ' en lisant ' + url);
    texteEnCache = await r.text();
    return texteEnCache;
  }

  function urlBlob(src) {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return null;
    return URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
  }

  async function chargerWorklet(ctx, opts) {
    opts = opts || {};
    if (prets.get(ctx)) return true;
    if (!ctx.audioWorklet) throw new Error('AudioWorklet indisponible (navigateur trop ancien ou page non sécurisée)');
    const url = opts.url || URL_DEFAUT;
    const erreurs = [];
    const source = opts.source || null;

    // 1. source fournie explicitement (fichier unique, page sans URL de worklet) :
    //    Blob puis data:. On ne tente pas l'URL d'abord, qui peut rester en attente
    //    quand la page est ouverte en file://.
    if (source) {
      const b = urlBlob(source);
      if (b) {
        try { await ctx.audioWorklet.addModule(b); prets.set(ctx, 1); URL.revokeObjectURL && URL.revokeObjectURL(b); return true; }
        catch (e) { erreurs.push(e); URL.revokeObjectURL && URL.revokeObjectURL(b); }
      }
      try {
        await ctx.audioWorklet.addModule('data:application/javascript;charset=utf-8,' + encodeURIComponent(source));
        prets.set(ctx, 1);
        return true;
      } catch (e) { erreurs.push(e); }
    }

    // 2. URL directe
    try { await ctx.audioWorklet.addModule(url); prets.set(ctx, 1); return true; }
    catch (e) { erreurs.push(e); }

    // 3. texte récupéré par fetch → Blob → data:
    let texte = source;
    if (!texte) {
      try { texte = await lireTexte(url); }
      catch (e) { erreurs.push(e); }
    }
    if (texte) {
      const b = urlBlob(texte);
      if (b) {
        try { await ctx.audioWorklet.addModule(b); prets.set(ctx, 1); URL.revokeObjectURL && URL.revokeObjectURL(b); return true; }
        catch (e) { erreurs.push(e); URL.revokeObjectURL && URL.revokeObjectURL(b); }
      }
      try {
        await ctx.audioWorklet.addModule('data:application/javascript;charset=utf-8,' + encodeURIComponent(texte));
        prets.set(ctx, 1);
        return true;
      } catch (e) { erreurs.push(e); }
    }

    throw new Error('Chargement du worklet impossible : ' + erreurs.map((e) => e && e.message ? e.message : String(e)).join(' / '));
  }

  async function assurerContexte(ctx, opts) {
    if (ctx.state !== 'running' && ctx.resume) {
      try { await ctx.resume(); } catch (e) { /* certains navigateurs refusent sans geste */ }
    }
    return ctx;
  }

  TA.worklet = Object.freeze({
    URL_DEFAUT,
    chargerWorklet,
    assurerContexte,
    dejaCharge: (ctx) => !!prets.get(ctx),
    oublier: (ctx) => { prets.delete(ctx); texteEnCache = null; },
  });
})(globalThis);

/* ===================== noyau/graphe.js ===================== */
/* TAMBOUR — moteur audio isolé · GRAPHE DE BRIQUES
 *
 * Le graphe n'est plus construit à la main dans buildGraph() : il est décrit par un
 * plan (liste de nœuds + liste de liens) et le moteur l'instancie. Chaque nœud est une
 * brique du registre ; chaque lien va d'un port de sortie nommé vers l'entrée d'un
 * autre nœud. C'est ce plan qui rend les briques interchangeables : remplacer() change
 * une brique sans toucher au reste du câblage.
 *
 *   const m = new TA.Moteur(ctx, { qualite: 'haute' });
 *   m.monter(TA.plan.STANDARD);
 *   m.regler('master.vol', 'gain', 0.7);
 *   m.remplacer('reverb', 'traitement.reverb-reseau', { ... });
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  class ErreurGraphe extends Error {
    constructor(message) { super(message); this.name = 'ErreurGraphe'; }
  }

  const estRefObjet = (r) => r && typeof r === 'object' && !Array.isArray(r);

  function decouper(ref, defaut) {
    if (estRefObjet(ref)) return { id: ref.noeud || ref.id, port: ref.port || defaut };
    if (typeof ref !== 'string' || !ref) throw new ErreurGraphe('référence invalide : ' + String(ref));
    const i = ref.lastIndexOf('.');
    if (i < 0) return { id: ref, port: defaut };
    return { id: ref.slice(0, i), port: ref.slice(i + 1) };
  }

  // RT3 : le plan est un graphe orienté sans cycle. Les boucles de rétroaction
  // restent internes aux briques (BBD, réverbération) ; aucune ne passe par les liens.
  function verifierAcyclique(noeuds, liens) {
    const adj = new Map(noeuds.map((n) => [n.id, []]));
    for (const l of liens) adj.get(l.de.id).push(l.vers.id);
    const etat = new Map(), pile = [];
    const visiter = (id) => {
      const e = etat.get(id);
      if (e === 1) {
        const i = pile.indexOf(id);
        throw new ErreurGraphe('cycle de routage interdit : ' + pile.slice(i).concat(id).join(' → '));
      }
      if (e === 2) return;
      etat.set(id, 1); pile.push(id);
      for (const v of adj.get(id) || []) visiter(v);
      pile.pop(); etat.set(id, 2);
    };
    for (const n of noeuds) if (!etat.get(n.id)) visiter(n.id);
  }

  function normaliser(plan) {
    if (!plan || !Array.isArray(plan.noeuds) || !plan.noeuds.length) {
      throw new ErreurGraphe('plan invalide : « noeuds » doit être une liste non vide');
    }
    const ids = new Set();
    const noeuds = plan.noeuds.map((n) => {
      if (!n || typeof n.id !== 'string' || !n.id) throw new ErreurGraphe('nœud sans id dans le plan');
      if (ids.has(n.id)) throw new ErreurGraphe('nœud en double dans le plan : ' + n.id);
      if (typeof n.brique !== 'string' || !n.brique) throw new ErreurGraphe('nœud ' + n.id + ' : brique manquante');
      ids.add(n.id);
      return { id: n.id, brique: n.brique, opts: n.opts ? Object.assign({}, n.opts) : {}, params: n.params ? Object.assign({}, n.params) : {} };
    });
    const liens = (plan.liens || []).map((l, i) => {
      const brut = Array.isArray(l) ? { de: l[0], vers: l[1] } : l;
      if (!brut || brut.de == null || brut.vers == null) throw new ErreurGraphe('lien ' + i + ' incomplet');
      const de = decouper(brut.de, 'out');
      const vers = decouper(brut.vers, 'entree');
      if (!ids.has(de.id)) throw new ErreurGraphe('lien ' + i + ' : nœud source inconnu ' + de.id);
      if (!ids.has(vers.id)) throw new ErreurGraphe('lien ' + i + ' : nœud destination inconnu ' + vers.id);
      return { de, vers, options: brut.options || null };
    });
    verifierAcyclique(noeuds, liens);
    return { noeuds, liens };
  }

  class Moteur {
    constructor(ctx, opts) {
      if (!ctx) throw new ErreurGraphe('un contexte audio est requis');
      this.ctx = ctx;
      this.opts = Object.assign({}, opts || {});
      this.noeuds = new Map(); // id → instance
      this.defs = new Map();   // id → définition du plan
      this.liens = [];         // { de:{id,port}, vers:{id,port}, audioDe, audioVers }
      this._monte = false;
      this._liberer = false;
      this._crees = 0;
      this._detruits = 0;
      this._remplacements = 0;
    }

    // ---------- montage ----------
    monter(plan) {
      if (this._monte) throw new ErreurGraphe('ce moteur a déjà un graphe ; appeler liberer() d\'abord');
      const p = normaliser(plan);
      this._planBrut = plan;
      for (const def of p.noeuds) {
        const inst = this._creer(def);
        this.noeuds.set(def.id, inst);
        this.defs.set(def.id, def);
      }
      try {
        for (const l of p.liens) this._relier(l);
      } catch (e) {
        // un plan invalide ne doit pas laisser des nœuds orphelins
        for (const l of this.liens) { try { l.audioDe.disconnect(l.audioVers); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e); } }
        for (const n of this.noeuds.values()) { try { n.liberer(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e); } this._detruits++; }
        this.liens.length = 0;
        this.noeuds.clear();
        this.defs.clear();
        throw e;
      }
      this._monte = true;
      return this;
    }

    _instance(id) {
      const n = this.noeuds.get(id);
      if (!n) throw new ErreurGraphe('nœud inconnu : ' + id);
      return n;
    }

    _port(id, port, sens) {
      const n = this._instance(id);
      if (sens === 'entree') {
        if (!n.entree) throw new ErreurGraphe('le nœud ' + id + ' n\'a pas d\'entrée (brique source)');
        return n.entree;
      }
      const sorties = n.sorties || (n.sortie ? { out: n.sortie } : null);
      if (!sorties) throw new ErreurGraphe('le nœud ' + id + ' n\'a aucune sortie');
      const audio = sorties[port];
      if (!audio) throw new ErreurGraphe('le nœud ' + id + ' n\'a pas de sortie « ' + port + ' » (disponibles : ' + Object.keys(sorties).join(', ') + ')');
      return audio;
    }

    _creer(def) {
      const TAcontrat = TA.contrat;
      const brique = TAcontrat.obtenir(def.brique);
      const params = TAcontrat.valeursParDefaut(brique);
      Object.assign(params, def.params);
      const options = Object.assign({}, this.opts, def.opts, { moteur: this, params, qualite: this.opts.qualite || 'haute' });
      let inst;
      try { inst = brique.creer(this.ctx, options); }
      catch (e) { throw new ErreurGraphe('la brique ' + brique.id + ' (nœud ' + def.id + ') n\'a pas pu être créée : ' + (e && e.message ? e.message : e)); }
      if (!inst || typeof inst !== 'object') throw new ErreurGraphe(brique.id + ' : creer() doit rendre une instance');
      if (!inst.sorties && inst.sortie) inst.sorties = { out: inst.sortie };
      if (!inst.sorties || !inst.sorties.out) throw new ErreurGraphe(brique.id + ' : la sortie « out » manque à l\'instance');
      if (brique.famille !== 'source' && !inst.entree) throw new ErreurGraphe(brique.id + ' : l\'entrée manque à l\'instance');
      if (typeof inst.regler !== 'function') throw new ErreurGraphe(brique.id + ' : regler() manquant');
      if (typeof inst.liberer !== 'function') throw new ErreurGraphe(brique.id + ' : liberer() manquant');
      Object.defineProperty(inst, '_brique', { value: brique, enumerable: false });
      Object.defineProperty(inst, '_id', { value: def.id, enumerable: false });
      Object.defineProperty(inst, '_def', { value: def, enumerable: false });
      inst.optionsInitiales = options;
      this._crees++;
      return inst;
    }

    _relier(l) {
      const audioDe = this._port(l.de.id, l.de.port, 'sortie');
      const audioVers = this._port(l.vers.id, l.vers.port, 'entree');
      if (typeof audioDe.connect !== 'function') throw new ErreurGraphe('la sortie ' + l.de.id + '.' + l.de.port + ' n\'est pas un AudioNode');
      audioDe.connect(audioVers, l.options && l.options.sortie, l.options && l.options.entree);
      this.liens.push({ de: { id: l.de.id, port: l.de.port }, vers: { id: l.vers.id, port: l.vers.port }, audioDe, audioVers });
    }

    // ---------- interrogation ----------
    noeud(id) { return this._instance(id); }
    aNoeud(id) { return this.noeuds.has(id); }
    briqueDe(id) { return this._instance(id)._brique; }
    plan() {
      return {
        noeuds: [...this.defs.values()].map((d) => ({ id: d.id, brique: d.brique, opts: Object.assign({}, d.opts), params: Object.assign({}, d.params) })),
        liens: this.liens.map((l) => [l.de.id + '.' + l.de.port, l.vers.id + '.' + l.vers.port]),
      };
    }
    etat() {
      return {
        monte: this._monte,
        libere: this._liberer,
        noeuds: [...this.noeuds.keys()].map((id) => ({ id, brique: this.noeuds.get(id)._brique.id, sorties: Object.keys(this.noeuds.get(id).sorties || {}) })),
        liens: this.liens.length,
        crees: this._crees,
        detruits: this._detruits,
        remplacements: this._remplacements,
        vivants: this.noeuds.size,
      };
    }
    // chemin de nœuds entre deux références (outil de diagnostic et essais) :
    // le premier lien doit partir du port demandé, le dernier doit arriver au port demandé.
    chemin(depuis, vers) {
      const a = decouper(depuis, 'out'), b = decouper(vers, 'entree');
      const departs = this.liens.filter((l) => l.de.id === a.id && l.de.port === a.port);
      const file = [];
      for (const l of departs) {
        file.push({ id: l.vers.id, port: l.vers.port, chemin: [a.id, l.vers.id], vus: new Set([a.id, l.vers.id]) });
      }
      while (file.length) {
        const cur = file.shift();
        if (cur.id === b.id && cur.port === b.port) return cur.chemin;
        for (const l of this.liens) {
          if (l.de.id !== cur.id || cur.vus.has(l.vers.id)) continue;
          const vus = new Set(cur.vus);
          vus.add(l.vers.id);
          file.push({ id: l.vers.id, port: l.vers.port, chemin: cur.chemin.concat(l.vers.id), vus });
        }
      }
      return null;
    }

    // ---------- réglage ----------
    regler(id, nom, valeur, t) {
      const n = this._instance(id);
      if (nom && typeof nom === 'object') {
        for (const k in nom) n.regler(k, nom[k], valeur);
        return this;
      }
      n.regler(nom, valeur, t);
      return this;
    }
    reglerTout(id, valeurs, t) { return this.regler(id, valeurs, t); }
    envoyer(id, message) {
      const n = this._instance(id);
      if (typeof n.envoyer !== 'function') throw new ErreurGraphe('le nœud ' + id + ' n\'accepte pas de messages');
      n.envoyer(message);
      return this;
    }
    etatDe(id) {
      const n = this._instance(id);
      return typeof n.etat === 'function' ? n.etat() : null;
    }

    // ---------- remplacement à chaud ----------
    remplacer(id, briqueId, opts) {
      const ancien = this._instance(id);
      const ancienneDef = this.defs.get(id);
      const nouvelle = TA.contrat.obtenir(briqueId);

      const entrees = this.liens.filter((l) => l.vers.id === id);
      const sorties = this.liens.filter((l) => l.de.id === id);
      const portsUtilises = new Set(sorties.map((l) => l.de.port));
      for (const p of portsUtilises) {
        if (!nouvelle.sorties.includes(p)) {
          throw new ErreurGraphe('remplacement refusé : ' + briqueId + ' ne fournit pas le port « ' + p + ' » utilisé par le câblage');
        }
      }
      if (entrees.length && !nouvelle.entree) throw new ErreurGraphe('remplacement refusé : ' + briqueId + ' n\'a pas d\'entrée');
      if (ancien._brique.famille === 'source' && nouvelle.famille !== 'source') throw new ErreurGraphe('remplacement refusé : une source ne peut être remplacée que par une source');

      const optionsRemploi = Object.assign({}, opts || {});
      const paramsRemploi = optionsRemploi.params || null;
      delete optionsRemploi.params;
      const def = {
        id,
        brique: briqueId,
        opts: Object.assign({}, ancienneDef.opts, optionsRemploi),
        params: Object.assign({}, ancienneDef.params, paramsRemploi || {}),
      };
      const remplacant = this._creer(def);

      // RT2 : on branche le nouveau avant de débrancher l'ancien : pas de trou de son.
      // Si le branchement échoue à mi-chemin, on annule toutes les connexions du nouveau
      // et l'ancien graphe reste intact (transaction).
      try {
        for (const l of entrees) l.audioDe.connect(remplacant.entree);
        for (const l of sorties) remplacant.sorties[l.de.port].connect(l.audioVers);
      } catch (e) {
        for (const l of entrees) { try { l.audioDe.disconnect(remplacant.entree); } catch (e2) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e2); } }
        for (const l of sorties) { try { remplacant.sorties[l.de.port].disconnect(l.audioVers); } catch (e2) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e2); } }
        try { remplacant.liberer(); } catch (e2) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e2); }
        this._detruits++;
        throw new ErreurGraphe('remplacement annulé : ' + (e && e.message ? e.message : e));
      }
      for (const l of entrees) { try { l.audioDe.disconnect(l.audioVers); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e); } l.audioVers = remplacant.entree; }
      for (const l of sorties) { try { l.audioDe.disconnect(l.audioVers); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e); } l.audioDe = remplacant.sorties[l.de.port]; }

      this.noeuds.set(id, remplacant);
      this.defs.set(id, def);
      try { ancien.liberer(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e); }
      this._detruits++;
      this._remplacements++;
      return remplacant;
    }

    // ---------- arrêt ----------
    liberer() {
      if (this._liberer) return;
      for (const l of this.liens) {
        try { l.audioDe.disconnect(l.audioVers); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e); }
      }
      for (const n of this.noeuds.values()) {
        try { n.liberer(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-05-noyau-graphe', e); }
        this._detruits++;
      }
      this.liens.length = 0;
      this.noeuds.clear();
      this.defs.clear();
      this._monte = false;
      this._liberer = true;
    }
  }

  TA.Moteur = Moteur;
  TA.ErreurGraphe = ErreurGraphe;
  TA.normaliserPlan = normaliser;
  TA.creerMoteur = (ctx, opts) => new Moteur(ctx, opts);
  TA.decouperRef = decouper;
})(globalThis);
/* ===================== noyau/analyse.js ===================== */
/* TAMBOUR — moteur audio isolé · ANALYSE
 * VU, forme d'onde et niveau par piste, sans dépendre de l'interface.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const tampon = typeof Float32Array !== 'undefined' ? new Float32Array(2048) : null;

  function creerAnalyse(ctx, opts) {
    opts = opts || {};
    const an = ctx.createAnalyser();
    an.fftSize = opts.fft || 1024;
    if (opts.lissage != null) an.smoothingTimeConstant = opts.lissage;
    return an;
  }

  function niveau(analyser) {
    if (!analyser) return -180;
    const a = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(a);
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * a[i];
    return 10 * Math.log10(s / a.length + 1e-12);
  }

  function forme(analyser, arr) {
    if (!analyser) return null;
    const a = arr || tampon || new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(a);
    return a;
  }

  function crete(analyser) {
    const a = forme(analyser);
    let p = 0;
    if (!a) return 0;
    for (let i = 0; i < a.length; i++) { const v = a[i] < 0 ? -a[i] : a[i]; if (v > p) p = v; }
    return p;
  }

  TA.analyse = Object.freeze({ creerAnalyse, niveau, forme, crete });
})(globalThis);

/* ===================== noyau/rendu.js ===================== */
/* TAMBOUR — moteur audio isolé · RENDU HORS LIGNE
 *
 * Le même plan de briques sert au direct et au rendu (OfflineAudioContext) : c'est le
 * meilleur test d'isolation. Aucun besoin d'interface, aucun état global.
 *
 *   const buf = await TA.rendu.rendre(TA.plan.STANDARD, 8, {
 *     avant: (moteur, ctx) => { moteur.noeud('s5').noteOn(60, 1, 0.1); }
 *   });
 *   const blob = TA.rendu.wav(buf);
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  async function rendre(plan, secondes, opts) {
    opts = opts || {};
    const sec = Math.max(0.01, +secondes || 1);
    const ctx = TA.contexte.creerContexteHorsLigne(sec, { sampleRate: opts.sampleRate || 48000 });
    await TA.worklet.chargerWorklet(ctx, { url: opts.workletUrl, source: opts.workletSource });
    const moteur = new TA.Moteur(ctx, { qualite: opts.qualite || 'haute', horsLigne: true });
    moteur.monter(plan || TA.plan.STANDARD);
    if (typeof opts.avant === 'function') await opts.avant(moteur, ctx);
    let buffer;
    try { buffer = await ctx.startRendering(); }
    finally { moteur.liberer(); }
    return buffer;
  }

  function wav(buffer) {
    const ch = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate;
    const taille = 44 + n * ch * 2;
    const ab = new ArrayBuffer(taille);
    const v = new DataView(ab);
    let o = 0;
    const texte = (s) => { for (let i = 0; i < s.length; i++) v.setUint8(o++, s.charCodeAt(i)); };
    const u32 = (x) => { v.setUint32(o, x, true); o += 4; };
    const u16 = (x) => { v.setUint16(o, x, true); o += 2; };
    texte('RIFF'); u32(36 + n * ch * 2); texte('WAVE'); texte('fmt '); u32(16); u16(1); u16(ch); u32(sr); u32(sr * ch * 2); u16(ch * 2); u16(16); texte('data'); u32(n * ch * 2);
    const D = [...Array(ch)].map((_, k) => buffer.getChannelData(k));
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < ch; k++) {
        const x = Math.max(-1, Math.min(1, D[k][i]));
        v.setInt16(o, x < 0 ? x * 32768 : x * 32767, true); o += 2;
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  function stats(buffer) {
    let crête = 0, s2 = 0, nan = 0, n = 0;
    for (let k = 0; k < buffer.numberOfChannels; k++) {
      const d = buffer.getChannelData(k);
      for (let i = 0; i < d.length; i++) {
        const x = d[i];
        if (x !== x) { nan++; continue; }
        const a = Math.abs(x);
        if (a > crête) crête = a;
        s2 += x * x; n++;
      }
    }
    return { peak: +crête.toFixed(3), rmsDb: +(10 * Math.log10(s2 / Math.max(1, n) + 1e-12)).toFixed(1), nan };
  }

  TA.rendu = Object.freeze({ rendre, wav, stats });
})(globalThis);

/* ===================== briques/traitements/drive.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : DRIVE (saturation)
 *
 * Reprend mkDrive() de sources/moteur/04-audio.js : chaîne sèche parallèle à une
 * branche saturée (WaveShaper suréchantillonné). La branche saturée n'est connectée
 * que lorsque le drive sert : neuf tranches au repos ne calculent rien.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser, courbe } = TA.parametres;

  TA.definir({
    id: 'traitement.drive',
    nom: 'Drive',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: {
      drive: { defaut: 0, min: 0, max: 1, unite: '0..1' },
    },
    creer(ctx, options) {
      const horsLigne = !!(options.horsLigne || (G.OfflineAudioContext && ctx instanceof G.OfflineAudioContext));
      const eco = options.qualite === 'basse' || !!(options.params && options.params.eco);
      const i = ctx.createGain();
      const dry = ctx.createGain();
      const pre = ctx.createGain();
      const sh = ctx.createWaveShaper();
      const wet = ctx.createGain();
      const o = ctx.createGain();

      sh.curve = courbe(3);
      sh.oversample = eco ? 'none' : '2x';
      wet.gain.value = 0;
      i.connect(dry); dry.connect(o);
      pre.connect(sh); sh.connect(wet); wet.connect(o);

      let branche = false;
      let minuterie = 0;
      const set = (d) => {
        if (d > 0.0005) {
          if (minuterie) { clearTimeout(minuterie); minuterie = 0; }
          if (!branche) { branche = true; i.connect(pre); }
        }
        lisser(dry.gain, 1 - d, 0.012, ctx.currentTime);
        lisser(pre.gain, (1 + d * 12) / 3, 0.012, ctx.currentTime);
        lisser(wet.gain, d * 0.8, 0.012, ctx.currentTime);
        if (d <= 0.0005 && branche && !minuterie) {
          if (horsLigne) { branche = false; try { i.disconnect(pre); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-08-traitements-drive', e); } }
          else {
            minuterie = setTimeout(() => {
              minuterie = 0;
              if (branche && wet.gain._tv <= 0.0005 * 0.8) { branche = false; try { i.disconnect(pre); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-08-traitements-drive', e); } }
            }, 300);
          }
        }
      };
      const d0 = options.params.drive;
      if (d0 > 0) { branche = true; i.connect(pre); }
      lisser(dry.gain, 1 - d0, 0.012, ctx.currentTime);
      lisser(pre.gain, (1 + d0 * 12) / 3, 0.012, ctx.currentTime);
      lisser(wet.gain, d0 * 0.8, 0.012, ctx.currentTime);

      return {
        entree: i,
        sorties: { out: o },
        regler(nom, valeur) {
          if (nom === 'drive') set(+valeur);
          else if (nom === 'eco') { sh.oversample = valeur ? 'none' : '2x'; }
        },
        etat() { return { drive: wet.gain._tv || 0, branche }; },
        liberer() {
          if (minuterie) clearTimeout(minuterie);
          try { i.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-08-traitements-drive', e); }
          try { o.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-08-traitements-drive', e); }
        },
      };
    },
  });
})(globalThis);

/* ===================== briques/traitements/dyn.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUES : COMPRESSEUR et LIMITEUR (tb-dyn)
 *
 * Les deux briques partagent le processeur tb-dyn (sans anticipation, latence nulle)
 * mais sont deux briques distinctes : on peut remplacer le compresseur de bus par un
 * compresseur natif du navigateur sans toucher au limiteur de sortie.
 *
 * tb-dyn expose les mêmes AudioParams que DynamicsCompressorNode :
 *   threshold (dB), knee (dB), ratio, attack (s), release (s)
 * et autoMakeup (0/1), qui conserve le rattrapage interne des kits DSP v1. Les kits v2
 * le laissent à 0 et n’utilisent que l’étage makeup explicite du graphe.
 * Le limiteur ajoute clip:true : écrêtage doux au-dessus de -1 dB.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser } = TA.parametres;
  const NOMS = ['threshold', 'knee', 'ratio', 'attack', 'release', 'autoMakeup'];

  function creer(ctx, options, defauts, clip) {
    const params = Object.assign({ autoMakeup: 1 }, defauts, options.params || {});
    const node = new AudioWorkletNode(ctx, 'tb-dyn', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: 'explicit',
      processorOptions: { clip: !!clip, autoMakeup: params.autoMakeup },
    });
    for (const k of NOMS) node[k] = node.parameters.get(k);
    const attente = ctx.createGain(); // gain de rattrapage (make-up)
    node.connect(attente);

    for (const k of NOMS) if (params[k] != null) node[k].value = params[k];
    attente.gain.value = params.makeup == null ? 1 : params.makeup;

    return {
      entree: node,
      sorties: { out: attente },
      regler(nom, valeur, t) {
        if (nom === 'makeup') { lisser(attente.gain, +valeur, 0.02, t == null ? ctx.currentTime : t); return; }
        if (nom === 'reglages' || (nom && typeof nom === 'object')) {
          for (const k in nom) this.regler(k, nom[k], valeur);
          return;
        }
        if (!NOMS.includes(nom)) return;
        if (node[nom]) lisser(node[nom], +valeur, 0.02, t == null ? ctx.currentTime : t);
      },
      etat() {
        const o = { makeup: attente.gain.value };
        for (const k of NOMS) o[k] = node[k] ? node[k].value : null;
        return o;
      },
      liberer() {
        try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-09-traitements-dyn', e); }
        try { attente.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-09-traitements-dyn', e); }
      },
    };
  }

  TA.definir({
    id: 'traitement.compresseur',
    nom: 'Compresseur',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-dyn',
    params: {
      threshold: { defaut: -24, min: -100, max: 0, unite: 'dB' },
      knee: { defaut: 30, min: 0, max: 40, unite: 'dB' },
      ratio: { defaut: 12, min: 1, max: 20 },
      attack: { defaut: 0.003, min: 0, max: 1, unite: 's' },
      release: { defaut: 0.25, min: 0, max: 1, unite: 's' },
      makeup: { defaut: 1, min: 0, max: 8 },
      autoMakeup: { defaut: 1, min: 0, max: 1 },
    },
    creer(ctx, options) {
      return creer(ctx, options, { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25, makeup: 1 }, false);
    },
  });

  TA.definir({
    id: 'traitement.limiteur',
    nom: 'Limiteur',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-dyn',
    params: {
      threshold: { defaut: -1.5, min: -100, max: 0, unite: 'dB' },
      knee: { defaut: 0, min: 0, max: 40, unite: 'dB' },
      ratio: { defaut: 20, min: 1, max: 20 },
      attack: { defaut: 0.002, min: 0, max: 1, unite: 's' },
      release: { defaut: 0.12, min: 0, max: 1, unite: 's' },
      makeup: { defaut: 1, min: 0, max: 8 },
      autoMakeup: { defaut: 1, min: 0, max: 1 },
    },
    creer(ctx, options) {
      return creer(ctx, options, { threshold: -1.5, knee: 0, ratio: 20, attack: 0.002, release: 0.12, makeup: 1 }, true);
    },
  });
})(globalThis);
/* ===================== briques/traitements/bbd.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : BBD STÉRÉO
 *
 * Reprend le retard à seau de bits de 04-audio.js : deux lignes indépendantes
 * (panoramique -0,55 / +0,55), passe-haut 90 Hz, retard, passe-bas, saturation,
 * réinjection, LFO lent en opposition de phase. Le temps suit le tempo quand SYNC
 * est allumé (1/8 → 2 temps), sinon il est libre (10 ms → 2,4 s).
 *
 * C'est une brique d'effet « send » : son entrée reçoit les envois des tranches, sa
 * sortie rejoint le bus des retours. Elle ne touche jamais au signal sec.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser, clamp, courbe } = TA.parametres;
  const BBDDIV = [1 / 8, 1 / 4, 3 / 8, 1 / 2, 3 / 4, 1, 1.5, 2];

  TA.definir({
    id: 'traitement.bbd',
    nom: 'BBD stéréo',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: {
      time: { defaut: 0.45, min: 0, max: 1 },
      fb: { defaut: 0.4, min: 0, max: 1 },
      tone: { defaut: 0.5, min: 0, max: 1 },
      ret: { defaut: 0.6, min: 0, max: 1 },
      mrate: { defaut: 0.3, min: 0, max: 1 },
      mdepth: { defaut: 0.2, min: 0, max: 1 },
      sync: { defaut: 1, min: 0, max: 1 },
      bpm: { defaut: 120, min: 20, max: 420 },
    },
    creer(ctx, options) {
      const p = Object.assign({ time: 0.45, fb: 0.4, tone: 0.5, ret: 0.6, mrate: 0.3, mdepth: 0.2, sync: 1, bpm: 120 }, options.params || {});
      const inG = ctx.createGain();
      const hp = ctx.createBiquadFilter();
      const dl = ctx.createDelay(3);
      const lp = ctx.createBiquadFilter();
      const sat = ctx.createWaveShaper();
      const fb = ctx.createGain();
      const ret = ctx.createGain();
      const pL = ctx.createStereoPanner();
      const out = ctx.createGain();

      const dl2 = ctx.createDelay(3);
      const lp2 = ctx.createBiquadFilter();
      const sat2 = ctx.createWaveShaper();
      const fb2 = ctx.createGain();
      const ret2 = ctx.createGain();
      const pR = ctx.createStereoPanner();

      const lfo = ctx.createOscillator();
      const mg = ctx.createGain();
      const mg2 = ctx.createGain();

      hp.type = 'highpass'; hp.frequency.value = 90;
      lp.type = 'lowpass'; lp2.type = 'lowpass';
      sat.curve = courbe(0.6); sat2.curve = courbe(0.6);
      pL.pan.value = -0.55; pR.pan.value = 0.55;

      inG.connect(hp);
      hp.connect(dl); dl.connect(lp); lp.connect(sat); sat.connect(fb); fb.connect(dl); sat.connect(ret); ret.connect(pL); pL.connect(out);
      hp.connect(dl2); dl2.connect(lp2); lp2.connect(sat2); sat2.connect(fb2); fb2.connect(dl2); sat2.connect(ret2); ret2.connect(pR); pR.connect(out);
      lfo.connect(mg); mg.connect(dl.delayTime);
      lfo.connect(mg2); mg2.connect(dl2.delayTime);
      lfo.start();

      const tempsRetard = () => clamp(p.sync ? BBDDIV[Math.min(7, Math.floor(p.time * 8))] * 60 / p.bpm : 0.02 * Math.pow(100, p.time), 0.01, 2.4);
      const appliquer = () => {
        const t = ctx.currentTime;
        const d = tempsRetard();
        lisser(dl.delayTime, d, 0.012, t);
        lisser(dl2.delayTime, Math.min(2.9, d * 1.012 + 0.013), 0.012, t);
        lisser(fb.gain, p.fb * 0.9, 0.012, t);
        lisser(fb2.gain, p.fb * 0.9, 0.012, t);
        lisser(lp.frequency, 600 * Math.pow(15, p.tone), 0.012, t);
        lisser(lp2.frequency, 600 * Math.pow(15, p.tone) * 0.92, 0.012, t);
        lisser(ret.gain, p.ret * 1.1, 0.012, t);
        lisser(ret2.gain, p.ret * 1.1, 0.012, t);
        lisser(lfo.frequency, 0.05 * Math.pow(160, p.mrate), 0.012, t);
        lisser(mg.gain, p.mdepth * 0.006, 0.012, t);
        lisser(mg2.gain, -p.mdepth * 0.006, 0.012, t);
        lisser(out.gain, 1, 0.012, t);
      };
      appliquer();

      return {
        entree: inG,
        sorties: { out },
        regler(nom, valeur, t) {
          if (nom === 'bpm') { p.bpm = clamp(+valeur, 20, 420); appliquer(); return; }
          if (nom in p) { p[nom] = +valeur; appliquer(); }
        },
        etat() {
          return { temps: tempsRetard(), fb: p.fb, tone: p.tone, ret: p.ret, mdepth: p.mdepth };
        },
        liberer() {
          try { lfo.stop(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-10-traitements-bbd', e); }
          try { inG.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-10-traitements-bbd', e); }
          try { out.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-10-traitements-bbd', e); }
        },
      };
    },
  });
})(globalThis);

/* ===================== briques/traitements/reverb.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : RÉVERBÉRATION À CONVOLUTION
 *
 * Reprend la réverbération de 04-audio.js : passe-haut 120 Hz, pré-retard 0–75 ms,
 * réponse impulsionnelle fabriquée en JS (taille 0,3 → 5,5 s, amortissement), puis
 * convolution. La brique peut être remplacée à chaud par une réverbération à réseau
 * (même entrée, même sortie) sans changer le plan.
 *
 * La fabrication de l'IR est un calcul lourd : elle n'a lieu que lorsque la taille ou
 * l'amortissement changent. En qualité basse/moyenne, la longueur est plafonnée
 * (1,6 s / 3 s) comme dans le moteur d'origine — sauf en rendu hors ligne.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser, clamp } = TA.parametres;

  function longueurRev(size) { return 0.3 + size * size * 5.2; }

  function faireIR(ctx, sampleRate, size, damp, qualite) {
    const horsLigne = !!(G.OfflineAudioContext && ctx instanceof G.OfflineAudioContext);
    let L = longueurRev(size);
    if (!horsLigne) {
      if (qualite === 'basse') L = Math.min(1.6, L);
      else if (qualite === 'moyenne') L = Math.min(3, L);
    }
    const n = Math.ceil(L * sampleRate);
    const b = ctx.createBuffer(2, n, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const a = 0.08 + 0.9 * Math.pow(1 - damp, 0.7) * (1 - t * damp);
        lp += Math.max(0.02, a) * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - t, 2.2 + size * 0.6) * (i < sampleRate * 0.004 ? i / (sampleRate * 0.004) : 1);
      }
    }
    return b;
  }

  TA.definir({
    id: 'traitement.reverb',
    nom: 'Réverbération',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: {
      size: { defaut: 0.45, min: 0, max: 1 },
      damp: { defaut: 0.5, min: 0, max: 1 },
      pre: { defaut: 0.15, min: 0, max: 1 },
      ret: { defaut: 0.35, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ size: 0.45, damp: 0.5, pre: 0.15, ret: 0.35 }, options.params || {});
      const inG = ctx.createGain();
      const hp = ctx.createBiquadFilter();
      const pre = ctx.createDelay(0.5);
      const conv = ctx.createConvolver();
      const ret = ctx.createGain();

      hp.type = 'highpass'; hp.frequency.value = 120;
      inG.connect(hp); hp.connect(pre); pre.connect(conv); conv.connect(ret);

      let cle = '';
      const fabriquer = () => {
        const k = Math.round(p.size * 50) + ',' + Math.round(p.damp * 50);
        if (k === cle && conv.buffer) return;
        cle = k;
        conv.buffer = faireIR(ctx, ctx.sampleRate, p.size, p.damp, options.qualite);
      };
      const appliquer = (recalcul) => {
        const t = ctx.currentTime;
        if (recalcul) fabriquer();
        lisser(pre.delayTime, p.pre * 0.25, 0.012, t);
        lisser(ret.gain, p.ret * p.ret * 1.6, 0.012, t);
      };
      fabriquer();
      appliquer(false);

      return {
        entree: inG,
        sorties: { out: ret },
        regler(nom, valeur) {
          if (!(nom in p)) return;
          const v = clamp(+valeur);
          if (p[nom] === v) return;
          p[nom] = v;
          appliquer(nom === 'size' || nom === 'damp');
        },
        etat() { return { taille: longueurRev(p.size), damp: p.damp, pre: p.pre * 0.25, ret: p.ret * p.ret * 1.6 }; },
        liberer() {
          try { inG.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-11-traitements-reverb', e); }
          try { ret.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-11-traitements-reverb', e); }
          try { conv.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-11-traitements-reverb', e); }
        },
      };
    },
  });
})(globalThis);
/* ===================== briques/traitements/tranche.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : TRANCHE DE PISTE
 *
 * C'est le cœur du routage : une tranche reçoit un instrument (source), applique le
 * filtre de piste (batterie), le drive, l'insert tb-ins (EQ 3 bandes, filtre+LFO,
 * grain, drive, compresseur), puis répartit :
 *
 *   entrée → [filtre] → drive → tb-ins → niveau ─┬→ envoi  (BBD, post-fader, pré-pan)
 *                                                └→ pan ─┬→ out  (sec → bus)
 *                                                        ├→ fx   (mouillé → effets de jeu)
 *                                                        └→ vu   (analyseur, après le pan)
 *
 * « out » et « fx » sont dosés en opposition (jamais 1 tous les deux) : c'est le
 * réglage PFX de la tranche. Le plan décide où vont « out » et « fx » (bus batterie,
 * somme, bus FX) : la tranche ne connaît pas sa destination.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser, clamp, courbeFader } = TA.parametres;
  const FXDEF = { lo: 0, mid: 0, mf: 0.5, hi: 0, flt: 0, res: 0.25, lfr: 0.5, lfd: 0, bits: 0, sr: 0, drv: 0, cmp: 0, crel: 0.35, out: 0.5, dmqf: 1000, dmqg: 0 };

  TA.definir({
    id: 'traitement.tranche',
    nom: 'Tranche de piste',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out', 'fx', 'envoi', 'vu'],
    processeur: 'tb-ins',
    params: {
      drive: { defaut: 0, min: 0, max: 1 },
      send: { defaut: 0, min: 0, max: 1 },
      level: { defaut: 0.7, min: 0, max: 1 },
      fcurve: { defaut: 0, min: 0, max: 1 },
      pan: { defaut: 0, min: -1, max: 1 },
      cutoff: { defaut: 20000, min: 20, max: 22050, unite: 'Hz' },
      filtre: { defaut: 0, min: 0, max: 2 },
      pfx: { defaut: 0, min: 0, max: 1 },
      bpm: { defaut: 120, min: 20, max: 420 },
      fx: { defaut: Object.assign({}, FXDEF) },
    },
    creer(ctx, options) {
      const p = Object.assign({
        drive: 0, send: 0, level: 0.7, fcurve: 0, pan: 0, cutoff: 20000, filtre: 0, pfx: 0, bpm: 120,
        fx: Object.assign({}, FXDEF),
      }, options.params || {});
      const type = options.kind || options.type || 'synthe';
      const estBatterie = type === 'drum';

      const inp = ctx.createGain();
      const flt = estBatterie ? ctx.createBiquadFilter() : null;
      if (flt) { flt.Q.value = 0.707; flt.type = ['lowpass', 'bandpass', 'highpass'][p.filtre | 0] || 'lowpass'; }
      const driveBrique = TA.contrat.obtenir('traitement.drive');
      const drive = driveBrique.creer(ctx, { params: { drive: p.drive }, qualite: options.qualite, horsLigne: options.horsLigne });

      const ins = new AudioWorkletNode(ctx, 'tb-ins', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: { p: Object.assign({}, FXDEF, p.fx), bpm: p.bpm, t0: 0 },
      });
      const send = ctx.createGain();
      const lvl = ctx.createGain();
      const pan = ctx.createStereoPanner();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const vu = ctx.createAnalyser();
      vu.fftSize = 2048;

      if (flt) { inp.connect(flt); flt.connect(drive.entree); } else inp.connect(drive.entree);
      drive.sorties.out.connect(ins);
      // [ENVOI] le départ BBD/réverb est POST-FADER : baisser le fader (ou le mettre à zéro) coupe aussi
      // l'envoi. Avant, il était pré-fader : une piste à 0 % continuait d'alimenter le delay et la réverb.
      ins.connect(lvl);
      lvl.connect(send);
      lvl.connect(pan);
      pan.connect(dry); pan.connect(wet); pan.connect(vu);

      const appliquer = () => {
        const t = ctx.currentTime;
        if (flt) lisser(flt.frequency, Math.min(p.cutoff, ctx.sampleRate * 0.45), 0.012, t);
        lisser(send.gain, p.send * p.send, 0.012, t);
        // [COURBE FADER] le niveau est la position du fader ; la courbe choisie dans RÉGLAGES › DÉVELOPPEUR
        // transforme cette position en gain (DOUCE par défaut, SCRATCH aux extrémités). Le gain vaut exactement
        // le pourcentage de la courbe : 10 % → 0,05 · 25 % → 0,15 · 50 % → 0,25 · 75 % → 0,50 · 100 % → 1.
        lisser(lvl.gain, courbeFader(p.level, p.fcurve), 0.012, t);
        lisser(pan.pan, p.pan, 0.012, t);
        lisser(dry.gain, 1 - p.pfx, 0.012, t);
        lisser(wet.gain, p.pfx, 0.012, t);
      };
      appliquer();
      drive.regler('drive', p.drive);

      return {
        entree: inp,
        pan,   // [DÉMASQUAGE] point d'insertion des cloches : entre pan et dry/wet (dmqPose, moteur.js)
        sorties: { out: dry, fx: wet, envoi: send, vu },
        regler(nom, valeur, t) {
          // un objet { drive, send, level, pan, cutoff, filtre… } règle chaque clé (applyParams l'envoie ainsi)
          if (nom && typeof nom === 'object') { for (const k in nom) this.regler(k, nom[k], t); return; }
          if (nom === 'fx') {
            const nf = Object.assign({}, p.fx, valeur || {});
            let change = false;
            for (const k in nf) if (nf[k] !== p.fx[k]) { change = true; break; }
            p.fx = nf;
            if (change) ins.port.postMessage({ y: 'P', p: p.fx });
            return;
          }
          if (nom === 'bpm') {
            const b = clamp(+valeur, 20, 420);
            if (p.bpm === b) return;
            p.bpm = b;
            ins.port.postMessage({ y: 'clk', bpm: p.bpm });
            return;
          }
          if (nom === 'filtre') {
            p.filtre = clamp(+valeur, 0, 2);
            if (flt) flt.type = ['lowpass', 'bandpass', 'highpass'][p.filtre | 0] || 'lowpass';
            return;
          }
          if (nom === 'drive') { p.drive = clamp(+valeur); drive.regler('drive', p.drive); return; }
          if (!(nom in p)) return;
          p[nom] = +valeur;
          appliquer();
        },
        envoyer(message) { if (message) ins.port.postMessage(message); },
        etat() {
          return {
            type, drive: p.drive, send: p.send, level: p.level, pfx: p.pfx,
            cutoff: flt ? flt.frequency.value : null, pan: p.pan,
          };
        },
        liberer() {
          try { inp.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { dry.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { wet.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { send.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { vu.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { ins.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
          try { drive.liberer(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-12-traitements-tranche', e); }
        },
      };
    },
  });
})(globalThis);
/* ===================== briques/traitements/effets-jeu.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : EFFETS DE JEU (tb-pfx)
 *
 * Les 16 effets de jeu en série (STRAWBERRY 0–7, VANILLA 8–15) restent dans le
 * processeur tb-pfx : c'est du calcul échantillon par échantillon, impossible à
 * exprimer proprement en nœuds Web Audio natifs. La brique ne fait que l'exposer :
 *
 *   activer(k, on)       allume / éteint l'effet k
 *   quantite(k, x)       règle la position du doigt (0..1)
 *   cfg({mix,att,hum})   réglages communs « jeu humain »
 *   horloge({bpm,t0,run,shuf})  cale STUTTER, CUTTER, DUB, TEMPO DELAY sur la grille
 *   kill()               coupe tout
 *
 * Comme c'est une brique, on peut la retirer du plan (le bus FX devient un simple
 * passe-plat) ou la remplacer par un autre processeur d'effets.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp } = TA.parametres;

  TA.definir({
    id: 'traitement.effets-jeu',
    nom: 'Effets de jeu',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-pfx',
    params: {
      mix: { defaut: 0.8, min: 0, max: 1 },
      att: { defaut: 0.35, min: 0, max: 1 },
      hum: { defaut: 0.5, min: 0, max: 1 },
      sw: { defaut: 1, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ mix: 0.8, att: 0.35, hum: 0.5, sw: 1 }, options.params || {});
      const on = Array.from({ length: 16 }, (_, k) => (options.on && options.on[k] ? 1 : 0));
      const x = Array.from({ length: 16 }, (_, k) => (options.x && options.x[k] != null ? options.x[k] : 0.5));
      const node = new AudioWorkletNode(ctx, 'tb-pfx', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: {
          on, x, bpm: options.bpm || 120, run: options.run || 0,
          cf: Object.assign({}, p, { shuf: options.shuf || 0 }),
        },
      });
      const surveillance = TA.surveillance = TA.surveillance || { gaps: 0, blocs: 0 };
      node.port.onmessage = (e) => {
        const m = e.data;
        if (m && m.y === 'gap') {
          surveillance.gaps = Math.max(surveillance.gaps, m.gaps || 0);
          surveillance.blocs = Math.max(surveillance.blocs, m.blocks || 0);
        }
      };

      const posterCfg = () => node.port.postMessage({ y: 'cfg', cf: Object.assign({}, p) });

      return {
        entree: node,
        sorties: { out: node },
        activer(k, allume) {
          k = k | 0;
          if (k < 0 || k > 15) return;
          node.port.postMessage({ y: 'fx', k, on: allume ? 1 : 0 });
          on[k] = allume ? 1 : 0;
        },
        quantite(k, valeur) {
          k = k | 0;
          if (k < 0 || k > 15) return;
          x[k] = clamp(+valeur);
          node.port.postMessage({ y: 'fx', k, x: x[k] });
        },
        cfg(valeurs) {
          Object.assign(p, valeurs || {});
          posterCfg();
        },
        horloge(h) {
          h = h || {};
          node.port.postMessage({
            y: 'clk',
            bpm: h.bpm == null ? 120 : h.bpm,
            t0: h.t0 == null ? 0 : h.t0,
            run: h.run == null ? 0 : h.run,
            shuf: h.shuf == null ? 0 : h.shuf,
          });
        },
        kill() { node.port.postMessage({ y: 'kill' }); on.fill(0); },
        regler(nom, valeur) {
          if (nom === 'cfg') { this.cfg(valeur); return; }
          if (nom in p) { p[nom] = clamp(+valeur); posterCfg(); }
        },
        envoyer(message) { if (message) node.port.postMessage(message); },
        etat() { return { on: on.slice(), x: x.slice(), ...p }; },
        liberer() {
          try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-13-traitements-effets-jeu', e); }
        },
      };
    },
  });
})(globalThis);
/* ===================== briques/traitements/mastering.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : MASTERING INTELLIGENT (tb-mst)
 *
 * Le processeur tb-mst reçoit un jeu de réglages calculé à partir d'un préréglage et
 * de quatre macros (MPRE / mstrParams de 05-mastering.js). La brique garde ce calcul
 * de l'autre côté de la frontière audio : l'interface n'envoie que « préréglage + 4
 * macros », jamais des coefficients.
 *
 *   regler('m0', 0.7)            une macro
 *   regler('params', {...})      le jeu complet (déjà calculé)
 *   ecouter(fn)                  mesures envoyées par le processeur (10 fois/s)
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp } = TA.parametres;

  const MPRE = [
    { n: 'ÉQUILIBRÉ', m: ['INTENSITÉ', 'CHALEUR', 'AIR', 'SONIE'], f: (a, b, c, d) => ({ tB: [1, -1, 0, -5], auto: 0.25 + 0.55 * a, rng: 3 + 4 * a, st: [0, (b - 0.5) * 3, 0, (c - 0.5) * 6], thr: -10 - 12 * a, ra: 1.5 + 1.5 * a, at: 0.02, rl: 0.2, kn: 6, cmix: 0.55 + 0.3 * a, schp: 90, drv: 0.05 + 0.45 * b, smix: 0.6, wid: 1 + 0.3 * (c - 0.5), mono: 120, monoA: 0.8, lu: -16 + 9 * d, ceil: -1, lrl: 0.08 }) },
    { n: 'PUNCH', m: ['PUNCH', 'GRAVE', 'CLAQUE', 'SONIE'], f: (a, b, c, d) => ({ tB: [2, -1.5, 0.5, -6], auto: 0.45, rng: 5, st: [(b - 0.5) * 8, 0, (c - 0.5) * 6, (c - 0.5) * 2], thr: -14 - 8 * a, ra: 2 + 2.5 * a, at: 0.03 + 0.02 * a, rl: 0.12, kn: 4, cmix: 0.5 + 0.35 * a, schp: 110, drv: 0.15 + 0.2 * a, smix: 0.5, wid: 1.05, mono: 130, monoA: 0.9, lu: -16 + 9 * d, ceil: -1, lrl: 0.06 }) },
    { n: 'CLUB', m: ['SUB', 'PRESSION', 'LARGEUR', 'BRILLANCE'], f: (a, b, c, d) => ({ tB: [3, -2, 0, -4], auto: 0.5, rng: 5, st: [(a - 0.5) * 8, -1, 0, (d - 0.5) * 6], thr: -14 - 10 * b, ra: 2.5 + 2.5 * b, at: 0.01, rl: 0.08, kn: 4, cmix: 0.7 + 0.25 * b, schp: 120, drv: 0.1 + 0.3 * d, smix: 0.5, wid: 1 + 0.6 * c, mono: 90 + 110 * a, monoA: 1, lu: -12 + 5 * b, ceil: -0.8, lrl: 0.05 }) },
    { n: 'LO-FI CHAUD', m: ['CHALEUR', 'USURE', 'POMPE', 'SONIE'], f: (a, b, c, d) => ({ tB: [1, 1.5, 0, -10], auto: 0.4, rng: 6, st: [0, 1.5 * b, 0, -10 * b], thr: -16 - 8 * c, ra: 2.5 + 5 * c, at: 0.005, rl: 0.2 + 0.4 * c, kn: 6, cmix: 0.45 + 0.45 * c, schp: 60, drv: 0.3 + 0.6 * a, smix: 0.6 + 0.3 * a, wid: 1 - 0.5 * b, mono: 150, monoA: 0.6 + 0.4 * b, lu: -18 + 9 * d, ceil: -1.2, lrl: 0.12 }) },
    { n: 'AMBIENT', m: ['ESPACE', 'DOUCEUR', 'PROFONDEUR', 'DYNAMIQUE'], f: (a, b, c, d) => ({ tB: [0, -1, -0.5, -4], auto: 0.35, rng: 4, st: [(c - 0.5) * 6, (c - 0.5) * 3, -3 * b, -4 * b], thr: -24 + 8 * d, ra: 1.2 + 1.8 * (1 - d), at: 0.04, rl: 0.35, kn: 10, cmix: 0.3 + 0.5 * (1 - d), schp: 80, drv: 0.05, smix: 0.3, wid: 1 + 0.8 * a, mono: 80, monoA: 0.5, lu: -16 - 4 * d, ceil: -1, lrl: 0.15 }) },
    { n: 'RADIO', m: ['FORCE', 'CLARTÉ', 'GRAVE', 'LIMITE'], f: (a, b, c, d) => ({ tB: [1, -2, 1, -4], auto: 0.55, rng: 5, st: [(c - 0.5) * 6, -2 * b, (b - 0.5) * 6, (b - 0.5) * 3], thr: -16 - 8 * a, ra: 3 + 3 * a, at: 0.008, rl: 0.1, kn: 4, cmix: 0.8 + 0.15 * a, schp: 100, drv: 0.2 + 0.3 * a, smix: 0.6, wid: 1.1, mono: 140, monoA: 0.9, lu: -11 + 4 * d, ceil: -1, lrl: 0.05 }) },
  ];

  function mstrParams(gabarit) {
    const M = Object.assign({ on: 1, pre: 0, m0: 0.5, m1: 0.5, m2: 0.5, m3: 0.5 }, gabarit || {});
    const P = MPRE[M.pre | 0] || MPRE[0];
    const o = P.f(clamp(M.m0), clamp(M.m1), clamp(M.m2), clamp(M.m3));
    o.on = M.on ? 1 : 0;
    o.ag = 1;
    return o;
  }

  TA.definir({
    id: 'traitement.mastering',
    nom: 'Mastering',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-mst',
    params: {
      on: { defaut: 1, min: 0, max: 1 },
      pre: { defaut: 0, min: 0, max: 5 },
      m0: { defaut: 0.5, min: 0, max: 1 },
      m1: { defaut: 0.5, min: 0, max: 1 },
      m2: { defaut: 0.5, min: 0, max: 1 },
      m3: { defaut: 0.5, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const mstr = Object.assign({ on: 1, pre: 0, m0: 0.5, m1: 0.5, m2: 0.5, m3: 0.5 }, options.params || {});
      let dernier = null;
      const node = new AudioWorkletNode(ctx, 'tb-mst', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: { p: mstrParams(mstr) },
      });
      node.port.onmessage = (e) => { if (e && e.data) dernier = e.data; };
      const poster = () => node.port.postMessage({ y: 'P', p: mstrParams(mstr) });

      return {
        entree: node,
        sorties: { out: node },
        parametresDsp: () => mstrParams(mstr),
        regler(nom, valeur) {
          if (nom === 'params') { node.port.postMessage({ y: 'P', p: valeur }); return; }
          if (nom === 'reset') { node.port.postMessage({ y: 'reset' }); return; }
          if (!(nom in mstr)) return;
          mstr[nom] = nom === 'pre' ? clamp(+valeur, 0, 5) : clamp(+valeur);
          poster();
        },
        ecouter(fn) { node.port.onmessage = (e) => { if (e && e.data) { dernier = e.data; fn(e.data); } }; },
        etat() { return dernier || mstrParams(mstr); },
        envoyer(message) { if (message) node.port.postMessage(message); },
        liberer() {
          node.port.onmessage = null;
          try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-14-traitements-mastering', e); }
        },
      };
    },
  });

  TA.MPRE = MPRE;
  TA.mstrParams = mstrParams;
})(globalThis);

/* ===================== briques/traitements/mixeur.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : MIXEUR CONSOLE (tb-mix)
 *
 * Etage stereo a gain lie insere dans le master apres le mastering :
 *   tone 0..1 : tilt BASS/AIGU (0,5 = plat) ; flt 0..1 : 0,5 = neutre, gauche = passe-bas, droite = passe-haut
 *   (même loi que le FILTER STRAWBERRY).
 * Le DSP est dans tb-mix (sources/worklet/12-mixeur.js).
 * Le parametre peut etre change a chaud : le processeur lisse le tilt et la position du filtre (~18 ms).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  TA.definir({
    id: 'traitement.mixeur',
    nom: 'Mixeur console',
    famille: 'traitement',
    entree: { canaux: 2 },
    sorties: ['out'],
    processeur: 'tb-mix',
    params: {
      tone: { defaut: 0.5, min: 0, max: 1 },
      flt: { defaut: 0.5, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ tone: 0.5, flt: 0.5 }, (options && options.params) || {});
      const borne = (x) => Math.max(0, Math.min(1, +x || 0));
      const node = new AudioWorkletNode(ctx, 'tb-mix', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
        processorOptions: { p: { tone: borne(p.tone), flt: borne(p.flt) } },
      });
      const poster = () => node.port.postMessage({ y: 'P', p: { tone: borne(p.tone), flt: borne(p.flt) } });
      return {
        entree: node,
        sorties: { out: node },
        regler(nom, valeur) {
          if (nom === 'params') { Object.assign(p, valeur || {}); poster(); return; }
          if (nom === 'tone') p.tone = borne(valeur);
          else if (nom === 'flt') p.flt = borne(valeur);
          else return;
          poster();
        },
        etat() { return { tone: borne(p.tone), flt: borne(p.flt) }; },
        envoyer(message) { if (message) node.port.postMessage(message); },
        liberer() {
          try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-14a-traitements-mixeur', e); }
        },
      };
    },
  });
})(globalThis);
/* ===================== briques/bus/somme.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : SOMME (bus)
 * Un point de regroupement : autant d'entrées que de liens, une sortie.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser } = TA.parametres;
  TA.definir({
    id: 'bus.somme',
    nom: 'Somme',
    famille: 'bus',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: { gain: { defaut: 1, min: 0, max: 4 } },
    creer(ctx, options) {
      const g = ctx.createGain();
      g.gain.value = options.params.gain;
      return {
        entree: g,
        sorties: { out: g },
        regler(nom, valeur, t) { if (nom === 'gain') lisser(g.gain, +valeur, 0.012, t == null ? ctx.currentTime : t); },
        liberer() { try { g.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-15-bus-somme', e); } },
      };
    },
  });
})(globalThis);
/* ===================== briques/bus/gain.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : GAIN (bus)
 * Un fader de bus avec lissage, sans autre traitement.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser } = TA.parametres;
  TA.definir({
    id: 'bus.gain',
    nom: 'Gain',
    famille: 'bus',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: { gain: { defaut: 0.7, min: 0, max: 4 } },
    creer(ctx, options) {
      const g = ctx.createGain();
      g.gain.value = options.params.gain;
      return {
        entree: g,
        sorties: { out: g },
        regler(nom, valeur, t) { if (nom === 'gain') lisser(g.gain, +valeur, 0.012, t == null ? ctx.currentTime : t); },
        etat() { return { gain: g.gain.value }; },
        liberer() { try { g.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-16-bus-gain', e); } },
      };
    },
  });
})(globalThis);

/* ===================== briques/bus/retours.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : RETOURS (sec / effets)
 *
 * Le bus des retours BBD + réverbération a deux destinations :
 *   out → somme (retour sec)
 *   fx  → bus des effets de jeu (retour mouillé)
 * Les deux gains sont en opposition : le réglage FX des retours bascule l'un vers
 * l'autre. C'est exactement G.retD / G.retF de 04-audio.js.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser } = TA.parametres;
  TA.definir({
    id: 'bus.retours',
    nom: 'Retours',
    famille: 'bus',
    entree: { canaux: 2 },
    sorties: ['out', 'fx'],
    params: {
      gain: { defaut: 1, min: 0, max: 2 },
      fx: { defaut: 0, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ gain: 1, fx: 0 }, options.params || {});
      const inG = ctx.createGain();
      const direct = ctx.createGain();
      const versFx = ctx.createGain();
      inG.connect(direct);
      inG.connect(versFx);
      const appliquer = () => {
        const t = ctx.currentTime;
        lisser(inG.gain, p.gain, 0.012, t);
        lisser(direct.gain, 1 - p.fx, 0.012, t);
        lisser(versFx.gain, p.fx, 0.012, t);
      };
      appliquer();
      return {
        entree: inG,
        sorties: { out: direct, fx: versFx },
        regler(nom, valeur) {
          if (nom in p) { p[nom] = +valeur; appliquer(); }
        },
        liberer() {
          try { inG.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-17-bus-retours', e); }
          try { direct.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-17-bus-retours', e); }
          try { versFx.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-17-bus-retours', e); }
        },
      };
    },
  });
})(globalThis);

/* ===================== briques/bus/sortie.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : SORTIE
 * Dernier gain avant ctx.destination. La brique branche elle-même la destination :
 * le plan n'a pas besoin de connaître le contexte.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { lisser } = TA.parametres;
  TA.definir({
    id: 'bus.sortie',
    nom: 'Sortie',
    famille: 'bus',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: { gain: { defaut: 1, min: 0, max: 2 } },
    creer(ctx, options) {
      const g = ctx.createGain();
      g.gain.value = options.params.gain;
      g.connect(ctx.destination);
      return {
        entree: g,
        sorties: { out: g },
        regler(nom, valeur, t) { if (nom === 'gain') lisser(g.gain, +valeur, 0.012, t == null ? ctx.currentTime : t); },
        etat() { return { gain: g.gain.value, destination: true }; },
        liberer() { try { g.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-18-bus-sortie', e); } },
      };
    },
  });
})(globalThis);

/* ===================== briques/analyse/vu.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : ANALYSEUR
 * Un passe-plat qui mesure : l'analyseur est traversé par le signal (Web Audio).
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  TA.definir({
    id: 'analyse.vu',
    nom: 'VU',
    famille: 'analyse',
    entree: { canaux: 2 },
    sorties: ['out'],
    params: { fft: { defaut: 1024, min: 32, max: 32768 } },
    creer(ctx, options) {
      const an = ctx.createAnalyser();
      an.fftSize = options.params.fft;
      return {
        entree: an,
        sorties: { out: an },
        niveau() { return TA.analyse.niveau(an); },
        crete() { return TA.analyse.crete(an); },
        regler(nom, valeur) { if (nom === 'fft') an.fftSize = +valeur | 0; },
        liberer() { try { an.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-19-analyse-vu', e); } },
      };
    },
  });
})(globalThis);

/* ===================== briques/sources/reglages.js ===================== */
/* TAMBOUR — moteur audio isolé · RÉGLAGES PAR DÉFAUT DES MOTEURS DE SYNTHÈSE
 *
 * Reprend common() et DEFS de sources/moteur/02-defauts.js (VOIX, FM, ANIMAUX,
 * NAPPES). Un moteur de synthèse reçoit TOUS ces réglages, pas seulement ceux de sa
 * page : le processeur tb-synth lit cut, res, env, lfo, matrice… pour chaque voix.
 *
 * Les modules (acid, bassline, tts) ont leurs propres défauts dans leur manifeste
 * déconstruit ; s'ils sont absents, les réglages communs suffisent.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  function commun() {
    return {
      gain: 1, tune: 0, pan: 0, img: 1, vel: 0.8, atk: 0.005, dec: 0.3, sus: 1, rel: 0.3,
      envDest: 0, envAmt: 0, a2: 0.01, d2: 0.4, s2: 0, r2: 0.3,
      lfoRate: 5, lfoWave: 0, lfoMode: 0, lfoFade: 0, lfoDest: 0, lfoDepth: 0, lfoPhase: 0,
      ftype: 0, cut: 18000, res: 0, keytrk: 0,
      vmode: 0, poly: 8, glide: 0, prio: 0, uniN: 4, uniDet: 12,
      mods: [{ src: 0, dst: '', amt: 0 }, { src: 0, dst: '', amt: 0 }],
    };
  }

  const op = (o) => Object.assign({ ratio: 1, lvl: 0.5, d: 0.4, s: 0.3, a: 0.002, r: 0.2, fb: 0, vel: 0, wave: 0, fix: 0, fhz: 0 }, o);

  const DEFS = {
    voix: () => Object.assign(commun(), {
      vowel: 0.45, vowel2: 0.1, talk: 0, shift: 0, buzz: 0.5, breath: 0.1, reso: 0.5, rand: 0.2,
      lang: 0, lyric: 0, text: '', cons: 0.5, pos: 0, artic: 0.7, loop: 0, theme: 0, atk: 0.02, rel: 0.25,
    }),
    animal: () => Object.assign(commun(), {
      mode: 0, press: 0.7, chaos: 0.1, size: 0, sweep: 0, rate: 4, group: 0, temp: 22, touch: 0, couple: 0, cap: 0.25,
      hyst: 0.35, fm: 20, cgroup: 0, click: 1, q: 0.7, detune: 0.1, buzz: 0.5, drift: 0.3, dopplr: 0.3,
      mouth: 0.5, rough: 0.1, air: 0.2, atk: 0.005, rel: 0.12,
    }),
    nappe: () => Object.assign(commun(), {
      eng: 0, chord: 3, inv: 0, spread: 0, uni: 5, det: 16, width: 0.85, sub: 0, mid: 0.2, tex: 0.4,
      evo: 0.3, evoAmt: 0.4, fbreath: 0.25, chorus: 0.3, atk: 0.08, dec: 0.6, sus: 0.9, rel: 0.5,
      cut: 5000, res: 0.15, envAmt: 0.25, poly: 4,
    }),
    fm: () => Object.assign(commun(), {
      alg: 0, bright: 1, ks: 0.3, atk: 0.001, dec: 1, sus: 1, rel: 0.3,
      ops: [
        op({ ratio: 1, lvl: 0.9, d: 0.8, s: 0.5 }),
        op({ ratio: 2, lvl: 0.5, d: 0.3, s: 0.2, vel: 0.6 }),
        op({ ratio: 3, lvl: 0.3, d: 0.4, s: 0.2 }),
        op({ ratio: 1, lvl: 0.25, fb: 0.3, d: 0.3, s: 0.1 }),
      ],
    }),
  };

  const ROOTS = { voix: 57, fm: 48, animal: 72, nappe: 60 };
  const NOMS = { voix: 'VOIX', fm: 'FM', animal: 'ANIMAUX', nappe: 'NAPPES' };

  function pour(kind) {
    if (DEFS[kind]) return DEFS[kind]();
    const catalogue = G.TB_AUDIO_MODULES || {};
    const m = catalogue[kind];
    if (m && m.defauts) return Object.assign(commun(), m.defauts);
    return commun();
  }

  TA.reglagesSynth = Object.freeze({ commun, DEFS, ROOTS, NOMS, pour, op });
})(globalThis);

/* ===================== briques/sources/synthe.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : SYNTHÉ TEMPS RÉEL (tb-synth)
 *
 * Une source polyphonique : le processeur tb-synth contient les moteurs VOIX, FM,
 * ANIMAUX, NAPPES et les modules sonores déconstruits (303, Bassline, TTS). La brique
 * choisit le moteur par « kind » et transmet les notes ; elle ne calcule aucun son.
 *
 *   const s = moteur.noeud('s5');
 *   s.noteOn(60, 1, ctx.currentTime + 0.1);
 *   s.noteOff(60);
 *   s.param('cut', 4000);
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  function creer(ctx, options) {
    const kind = options.kind || options.module || 'fm';
    const defauts = TA.reglagesSynth ? TA.reglagesSynth.pour(kind) : {};
    const reglages = Object.assign(defauts, options.reglages || options.params.reglages || {});
    const node = new AudioWorkletNode(ctx, 'tb-synth', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: {
        kind,
        params: reglages,
        events: options.events || [],
        eco: options.qualite === 'basse',
        maxPoly: options.qualite === 'moyenne' ? 8 : options.maxPoly || 0,
      },
    });
    return {
      entree: null,
      sorties: { out: node },
      noteOn(note, velocite, t) { node.port.postMessage({ y: 'on', n: note, v: velocite == null ? 1 : velocite, t }); },
      noteOff(note, t) { node.port.postMessage({ y: 'off', n: note, t }); },
      param(nom, valeur) { node.port.postMessage({ y: 'p', k: nom, v: valeur }); },
      params(objets) { node.port.postMessage({ y: 'P', p: objets }); },
      ctl(type, valeur) { node.port.postMessage({ y: type, v: valeur }); },
      toutesNotesOff(hard) { node.port.postMessage({ y: 'all', hard: hard ? 1 : 0 }); },
      sommeil(v) { node.port.postMessage({ y: 'sleep', v: v ? 1 : 0 }); },
      envoyer(message) { if (message) node.port.postMessage(message); },
      regler(nom, valeur) {
        if (nom === 'reglages') { node.port.postMessage({ y: 'P', p: valeur }); return; }
        if (nom === 'all') { node.port.postMessage({ y: 'all', hard: 0 }); return; }
        node.port.postMessage({ y: 'p', k: nom, v: valeur });
      },
      etat() { return { kind, parametres: reglages }; },
      liberer() { try { node.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-21-sources-synthe', e); } },
    };
  }

  TA.definir({
    id: 'source.synthe',
    nom: 'Synthé',
    famille: 'source',
    entree: null,
    sorties: ['out'],
    processeur: 'tb-synth',
    params: { reglages: { defaut: {} } },
    creer,
  });
  TA.creerSynthe = creer;
})(globalThis);
/* ===================== briques/sources/batterie.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : BATTERIE (lecteur de one-shots)
 *
 * Le moteur de batterie de TAMBOUR (www/moteur/batterie.js, TB_DRUM_DSP) rend des
 * échantillons hors ligne. Cette brique ne l'embarque pas : elle reçoit une fonction
 * de rendu (« fournisseur ») et se contente de déclencher, empiler, étouffer et
 * panoramiquer les sons. Le fournisseur peut être le moteur d'origine, un sampleur,
 * un serveur… c'est le point d'interchangeabilité.
 *
 *   source.batterie opts: { rendre(note, velocite, options) -> AudioBuffer | Float32Array | {buffer, rate} }
 *   source.coup(note, velocite, t, noteDeBase)
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp, lisser } = TA.parametres;

  function normaliserRendu(r, ctx) {
    if (!r) return null;
    if (G.AudioBuffer && r instanceof G.AudioBuffer) return { buffer: r, rate: 1 };
    if (r.buffer) return { buffer: r.buffer, rate: r.rate || 1 };
    if (r instanceof Float32Array || Array.isArray(r)) {
      const b = ctx.createBuffer(1, Math.max(1, r.length), ctx.sampleRate);
      if (b.copyToChannel) b.copyToChannel(r instanceof Float32Array ? r : Float32Array.from(r), 0);
      else {
        const d = b.getChannelData(0);
        for (let i = 0; i < r.length; i++) d[i] = r[i];
      }
      return { buffer: b, rate: 1 };
    }
    if (typeof r === 'object' && r.length) return { buffer: r, rate: 1 };
    return null;
  }

  TA.definir({
    id: 'source.batterie',
    nom: 'Batterie',
    famille: 'source',
    entree: null,
    sorties: ['out'],
    params: {
      gain: { defaut: 1, min: 0, max: 2 },
      pan: { defaut: 0, min: -1, max: 1 },
      poly: { defaut: 4, min: 1, max: 16 },
    },
    creer(ctx, options) {
      const p = Object.assign({ gain: 1, pan: 0, poly: 4 }, options.params || {});
      const sortie = ctx.createGain();
      const pan = ctx.createStereoPanner();
      pan.pan.value = p.pan;
      sortie.connect(pan);
      let fournisseur = typeof options.rendre === 'function' ? options.rendre : null;
      const actifs = [];

      function couper(entree, rl) {
        try { entree.gain.gain.setTargetAtTime(0, ctx.currentTime, rl || 0.004); } catch (e) { entree.gain.gain.value = 0; }
        try { entree.src.stop(ctx.currentTime + (rl || 0.004) * 8); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-22-sources-batterie', e); }
      }

      return {
        entree: null,
        sorties: { out: pan, gain: sortie },
        brancher(fn) { fournisseur = typeof fn === 'function' ? fn : null; },
        coup(note, velocite, t, noteDeBase) {
          if (!fournisseur) return false;
          const r = normaliserRendu(fournisseur(note, velocite == null ? 1 : velocite, { noteDeBase: noteDeBase || 0 }), ctx);
          if (!r) return false;
          const src = ctx.createBufferSource();
          src.buffer = r.buffer;
          if (r.rate !== 1) src.playbackRate.value = r.rate;
          const g = ctx.createGain();
          g.gain.value = clamp(velocite == null ? 1 : velocite, 0, 1.5) * p.gain;
          src.connect(g);
          g.connect(sortie);
          const quand = Math.max(t == null ? ctx.currentTime : t, ctx.currentTime);
          src.start(quand);
          const entree = { src, gain: g };
          actifs.push(entree);
          while (actifs.length > p.poly) couper(actifs.shift(), 0.004);
          src.onended = () => { const i = actifs.indexOf(entree); if (i >= 0) actifs.splice(i, 1); };
          return true;
        },
        jouer(note, velocite, t, noteDeBase) { return this.coup(note, velocite, t, noteDeBase); },
        toutesNotesOff() { while (actifs.length) couper(actifs.shift(), 0.006); },
        regler(nom, valeur) {
          if (!(nom in p)) return;
          p[nom] = nom === 'pan' ? clamp(+valeur, -1, 1) : +valeur;
          if (nom === 'gain') lisser(sortie.gain, p.gain, 0.012, ctx.currentTime);
          if (nom === 'pan') lisser(pan.pan, p.pan, 0.012, ctx.currentTime);
        },
        etat() { return { actifs: actifs.length, gain: p.gain, pan: p.pan, fournisseur: !!fournisseur }; },
        liberer() {
          this.toutesNotesOff();
          try { sortie.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-22-sources-batterie', e); }
          try { pan.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-22-sources-batterie', e); }
        },
      };
    },
  });
})(globalThis);

/* ===================== briques/sources/echantillons.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : ÉCHANTILLONS
 *
 * Un lecteur d'échantillons simple, interchangeable avec la batterie ou le synthé :
 * même entrée (aucune), même sortie (stéréo). Les tampons sont fournis par l'appelant
 * (banque, enregistrement, import de fichier) ; la brique ne connaît que la note et la
 * vitesse de lecture.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp, lisser } = TA.parametres;

  TA.definir({
    id: 'source.echantillons',
    nom: 'Échantillons',
    famille: 'source',
    entree: null,
    sorties: ['out'],
    params: {
      gain: { defaut: 1, min: 0, max: 2 },
      racine: { defaut: 60, min: 0, max: 127 },
      boucle: { defaut: 0, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ gain: 1, racine: 60, boucle: 0 }, options.params || {});
      const sortie = ctx.createGain();
      sortie.gain.value = p.gain;
      const banque = new Map();
      if (options.buffers) for (const k in options.buffers) banque.set(+k, options.buffers[k]);
      const actifs = [];

      function tamponPour(note) {
        if (banque.has(note)) return { buffer: banque.get(note), note };
        let meilleur = null;
        for (const [k] of banque) if (meilleur == null || Math.abs(k - note) < Math.abs(meilleur - note)) meilleur = k;
        return meilleur == null ? null : { buffer: banque.get(meilleur), note: meilleur };
      }

      return {
        entree: null,
        sorties: { out: sortie },
        charger(note, buffer) { banque.set(+note, buffer); },
        retirer(note) { banque.delete(+note); },
        joue(note, velocite, t) {
          const c = tamponPour(note);
          if (!c) return false;
          const src = ctx.createBufferSource();
          src.buffer = c.buffer;
          src.playbackRate.value = Math.pow(2, (note - c.note) / 12);
          if (p.boucle) src.loop = true;
          const g = ctx.createGain();
          g.gain.value = clamp(velocite == null ? 1 : velocite, 0, 1.5) * p.gain;
          src.connect(g); g.connect(sortie);
          src.start(Math.max(t == null ? ctx.currentTime : t, ctx.currentTime));
          const e = { src, gain: g };
          actifs.push(e);
          src.onended = () => { const i = actifs.indexOf(e); if (i >= 0) actifs.splice(i, 1); };
          return true;
        },
        toutesNotesOff() { for (const e of actifs.splice(0)) { try { e.src.stop(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-23-sources-echantillons', e); } } },
        regler(nom, valeur) {
          if (!(nom in p)) return;
          p[nom] = +valeur;
          if (nom === 'gain') lisser(sortie.gain, p.gain, 0.012, ctx.currentTime);
        },
        etat() { return { tampons: banque.size, actifs: actifs.length, gain: p.gain }; },
        liberer() {
          this.toutesNotesOff();
          try { sortie.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-23-sources-echantillons', e); }
        },
      };
    },
  });
})(globalThis);
/* ===================== briques/sources/platine.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : PLATINE (lecteur DJ simplifié)
 *
 * Version isolée et minimale d'une platine : lecture d'un tampon stéréo à vitesse
 * variable, boucle, deux sorties (sec / effets) en opposition, comme le croisement
 * dry/fx de la platine tb-deck. Le timecode vinyle, la PLL de phase et le DVS restent
 * dans le processeur tb-deck d'origine (voir docs/MODULES.md) : cette brique montre
 * comment le plan DJ accueille une platine sans rien changer au reste.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};
  const { clamp, lisser } = TA.parametres;

  TA.definir({
    id: 'source.platine',
    nom: 'Platine',
    famille: 'source',
    entree: null,
    sorties: ['out', 'fx'],
    params: {
      gain: { defaut: 1, min: 0, max: 2 },
      vitesse: { defaut: 1, min: 0.25, max: 4 },
      fx: { defaut: 0, min: 0, max: 1 },
      boucle: { defaut: 0, min: 0, max: 1 },
    },
    creer(ctx, options) {
      const p = Object.assign({ gain: 1, vitesse: 1, fx: 0, boucle: 0 }, options.params || {});
      const inG = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      inG.connect(dry); inG.connect(wet);
      let buffer = options.buffer || null;
      let src = null;
      let debut = 0;

      function brancher() {
        if (src) return;
        if (!buffer) return;
        src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = p.vitesse;
        src.loop = !!p.boucle;
        src.connect(inG);
      }
      function appliquer() {
        const t = ctx.currentTime;
        lisser(inG.gain, p.gain, 0.012, t);
        lisser(dry.gain, 1 - p.fx, 0.012, t);
        lisser(wet.gain, p.fx, 0.012, t);
        if (src) lisser(src.playbackRate, p.vitesse, 0.02, t);
      }
      appliquer();

      return {
        entree: null,
        sorties: { out: dry, fx: wet },
        charger(b) { buffer = b; if (src) { try { src.stop(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); } src = null; } },
        jouer(t) {
          brancher();
          if (!src) return false;
          try { src.start(Math.max(t == null ? ctx.currentTime : t, ctx.currentTime)); } catch (e) { return false; }
          debut = t == null ? ctx.currentTime : t;
          return true;
        },
        arreter() { if (src) { try { src.stop(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); } src = null; } },
        position() { return src ? Math.max(0, ctx.currentTime - debut) * p.vitesse : 0; },
        regler(nom, valeur) {
          if (nom === 'vitesse') { p.vitesse = clamp(+valeur, 0.25, 4); appliquer(); return; }
          if (!(nom in p)) return;
          p[nom] = nom === 'boucle' ? (valeur ? 1 : 0) : nom === 'fx' ? clamp(+valeur) : +valeur;
          if (src && nom === 'boucle') src.loop = !!p.boucle;
          appliquer();
        },
        etat() { return { charge: !!buffer, joue: !!src, vitesse: p.vitesse, fx: p.fx }; },
        liberer() {
          this.arreter();
          try { inG.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); }
          try { dry.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); }
          try { wet.disconnect(); } catch (e) { if (globalThis.journal && globalThis.journal.grave) globalThis.journal.grave('audio-24-sources-platine', e); }
        },
      };
    },
  });
})(globalThis);

/* ===================== briques/sources/module.js ===================== */
/* TAMBOUR — moteur audio isolé · BRIQUE : MODULE SONORE
 *
 * Un module déconstruit (briques/sources/modules/<id>/) se branche comme n'importe
 * quelle source : c'est un synthé dont le moteur est le DSP du module. Le manifeste
 * fournit les réglages par défaut, les presets et les noms de paramètres ; la brique
 * ne fait que les transmettre au processeur tb-synth.
 *
 *   { brique: 'source.module', opts: { module: 'acid' } }
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  TA.definir({
    id: 'source.module',
    nom: 'Module sonore',
    famille: 'source',
    entree: null,
    sorties: ['out'],
    processeur: 'tb-synth',
    params: { reglages: { defaut: {} } },
    creer(ctx, options) {
      const id = options.module;
      if (!id) throw new Error('source.module : option « module » manquante');
      const catalogue = G.TB_AUDIO_MODULES || {};
      const manifeste = catalogue[id] || null;
      const reglages = Object.assign({}, (manifeste && manifeste.defauts) || {}, options.params.reglages || {});
      const synth = TA.creerSynthe(ctx, {
        kind: id,
        reglages,
        events: options.events || [],
        qualite: options.qualite,
        maxPoly: options.maxPoly,
      });
      return {
        entree: null,
        sorties: synth.sorties,
        manifeste,
        noteOn: synth.noteOn,
        noteOff: synth.noteOff,
        param: synth.param,
        params: synth.params,
        ctl: synth.ctl,
        toutesNotesOff: synth.toutesNotesOff,
        sommeil: synth.sommeil,
        envoyer: synth.envoyer,
        regler(nom, valeur) {
          if (nom === 'reglages') { synth.params(valeur); return; }
          synth.param(nom, valeur);
        },
        etat() { return { module: id, manifeste: manifeste ? manifeste.nom : id }; },
        liberer: synth.liberer,
      };
    },
  });
})(globalThis);

/* ===================== plan/standard.js ===================== */
/* TAMBOUR — moteur audio isolé · PLAN DE ROUTAGE STANDARD
 *
 * Le plan est la partition du graphe : il ne contient aucun calcul, seulement des
 * nœuds (id + brique + réglages) et des liens (port de sortie → entrée). C'est la
 * transposition exacte de buildGraph() de sources/moteur/04-audio.js :
 *
 *   8 tranches ─┬─ sec batterie ─→ bus batterie ─→ comp batterie ─┐
 *               ├─ sec synthés  ──────────────────────────────────┤
 *               ├─ effets       ─→ bus FX batterie / bus FX ─→ tb-pfx ─┐
 *               └─ envoi        ─→ BBD / réverb ─→ retours ───────────┤
 *                                                                     ▼
 *              somme ─→ comp master ─→ mk ─→ drive ─→ mastering ─→ vol ─→ limiteur ─→ VU ─→ sortie
 *
 * Les valeurs par défaut reprennent le kit de démonstration de 02-defauts.js.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  const PANS = [0, -0.22, 0.06, 0.28, 0, 0, 0, 0];
  const KINDS = ['drum', 'drum', 'drum', 'drum', 'voix', 'fm', 'animal', 'nappe'];
  // batterie : réglages du kit de démonstration (p.drive/p.send/p.level/p.cutoff)
  const BATTERIE = [
    { drive: 0.2, send: 0, level: 0.85, cutoff: 20000 },
    { drive: 0.1, send: 0.3, level: 0.7, cutoff: 10000 },
    { drive: 0.15, send: 0.15, level: 0.75, cutoff: 20000 },
    { drive: 0, send: 0.1, level: 0.6, cutoff: 900 },
  ];
  const SYNTHES = [
    { drive: 0, send: 0.3, level: 0.65 },
    { drive: 0.25, send: 0.05, level: 0.7 },
    { drive: 0, send: 0.35, level: 0.55 },
    { drive: 0, send: 0.4, level: 0.5 },
  ];

  function standard(role) {
    // [BUNDLE] le plan suit le rôle : une seule et même usine audio, mais les 8 tranches rejoignent
    // le bus batterie (RYTHME) ou le chemin synthé (SYNTHÉ). Sans rôle (historique) : T1–T4 / T5–T8.
    role = role || (TA.plan && TA.plan.role) || 'tout';
    const parRole = role === 'rythme' || role === 'synthe';
    const noeuds = [];
    const liens = [];

    // ---- sources (interchangeables) ----
    for (let i = 0; i < 4; i++) noeuds.push({ id: 's' + (i + 1), brique: 'source.batterie', params: { gain: 1, pan: 0 } });
    for (let i = 4; i < 8; i++) noeuds.push({ id: 's' + (i + 1), brique: 'source.synthe', opts: { kind: KINDS[i] } });

    // ---- tranches ----
    for (let i = 0; i < 8; i++) {
      const batterie = i < 4;
      const r = batterie ? BATTERIE[i] : SYNTHES[i - 4];
      noeuds.push({
        id: 't' + (i + 1),
        brique: 'traitement.tranche',
        opts: { kind: batterie ? 'drum' : 'synthe' },
        params: {
          drive: r.drive, send: r.send, level: r.level, pan: PANS[i],
          cutoff: r.cutoff == null ? 20000 : r.cutoff,
          filtre: i === 3 ? 2 : 0,
          pfx: 1, // comme le kit : tout passe par le bus des effets de jeu
        },
      });
      liens.push(['s' + (i + 1) + '.out', 't' + (i + 1) + '.entree']);
    }

    // ---- bus batterie et bus FX batterie ----
    noeuds.push({ id: 'bus.batterie', brique: 'bus.somme' });
    noeuds.push({ id: 'bus.batterie.fx', brique: 'bus.somme' });
    noeuds.push({
      id: 'comp.batterie', brique: 'traitement.compresseur',
      params: { threshold: -9, knee: 4, ratio: 3.1, attack: 0.006, release: 0.12, makeup: 1.32, autoMakeup: 0 },
    });
    noeuds.push({
      id: 'comp.batterie.fx', brique: 'traitement.compresseur',
      params: { threshold: -9, knee: 4, ratio: 3.1, attack: 0.006, release: 0.12, makeup: 1.32, autoMakeup: 0 },
    });
    noeuds.push({ id: 'bus.fx', brique: 'bus.somme' });
    noeuds.push({ id: 'fx.jeu', brique: 'traitement.effets-jeu', params: { mix: 0.8, att: 0.35, hum: 0.5, sw: 1 } });

    // ---- retours ----
    noeuds.push({ id: 'bus.envoi', brique: 'bus.somme' });
    noeuds.push({ id: 'bbd', brique: 'traitement.bbd', params: { time: 0.45, fb: 0.4, tone: 0.5, ret: 0.6, mrate: 0.3, mdepth: 0.2, sync: 1, bpm: 120 } });
    noeuds.push({ id: 'reverb', brique: 'traitement.reverb', params: { size: 0.45, damp: 0.5, pre: 0.15, ret: 0.35 } });
    noeuds.push({ id: 'retours', brique: 'bus.retours', params: { gain: 1, fx: 1 } });

    // ---- master ----
    noeuds.push({ id: 'somme', brique: 'bus.somme' });
    noeuds.push({
      id: 'comp.master', brique: 'traitement.compresseur',
      params: { threshold: -12, knee: 8, ratio: 4.85, attack: 0.015, release: 0.35, makeup: 1.64, autoMakeup: 0 },
    });
    noeuds.push({ id: 'master.mk', brique: 'bus.gain', params: { gain: 1 } });
    noeuds.push({ id: 'master.drive', brique: 'traitement.drive', params: { drive: 0.1 } });
    noeuds.push({ id: 'master.mst', brique: 'traitement.mastering', params: { on: 1, pre: 0, m0: 0.5, m1: 0.5, m2: 0.5, m3: 0.5 } });
    noeuds.push({ id: 'mixeur', brique: 'traitement.mixeur', params: { tone: 0.5, flt: 0.5 } });
    noeuds.push({ id: 'master.vol', brique: 'bus.gain', params: { gain: 0.704 } });
    noeuds.push({ id: 'master.lim', brique: 'traitement.limiteur', params: { autoMakeup: 0 } });
    noeuds.push({ id: 'master.vu', brique: 'analyse.vu', params: { fft: 1024 } });
    noeuds.push({ id: 'sortie', brique: 'bus.sortie', params: { gain: 1 } });

    // ---- liens : tranches → bus ----
    for (let i = 0; i < 8; i++) {
      const versBatterie = parRole ? role === 'rythme' : i < 4;
      if (versBatterie) {
        liens.push(['t' + (i + 1) + '.out', 'bus.batterie.entree']);
        liens.push(['t' + (i + 1) + '.fx', 'bus.batterie.fx.entree']);
      } else {
        liens.push(['t' + (i + 1) + '.out', 'somme.entree']);
        liens.push(['t' + (i + 1) + '.fx', 'bus.fx.entree']);
      }
    }
    for (let i = 0; i < 8; i++) liens.push(['t' + (i + 1) + '.envoi', 'bus.envoi.entree']);

    // ---- bus batterie → compresseurs ----
    liens.push(['bus.batterie.out', 'comp.batterie.entree']);
    liens.push(['comp.batterie.out', 'somme.entree']);
    liens.push(['bus.batterie.fx.out', 'comp.batterie.fx.entree']);
    liens.push(['comp.batterie.fx.out', 'bus.fx.entree']);

    // ---- retours ----
    liens.push(['bus.envoi.out', 'bbd.entree']);
    liens.push(['bus.envoi.out', 'reverb.entree']);
    liens.push(['bbd.out', 'retours.entree']);
    liens.push(['reverb.out', 'retours.entree']);
    liens.push(['retours.out', 'somme.entree']);
    liens.push(['retours.fx', 'bus.fx.entree']);

    // ---- bus FX → tb-pfx → master ----
    liens.push(['bus.fx.out', 'fx.jeu.entree']);
    liens.push(['fx.jeu.out', 'master.mk.entree']);

    // ---- chaîne master ----
    liens.push(['somme.out', 'comp.master.entree']);
    liens.push(['comp.master.out', 'master.mk.entree']);
    liens.push(['master.mk.out', 'master.drive.entree']);
    liens.push(['master.drive.out', 'master.mst.entree']);
    liens.push(['master.mst.out', 'mixeur.entree']);
    liens.push(['mixeur.out', 'master.vol.entree']);
    liens.push(['master.vol.out', 'master.lim.entree']);
    liens.push(['master.lim.out', 'master.vu.entree']);
    liens.push(['master.vu.out', 'sortie.entree']);

    return { noeuds, liens };
  }

  TA.plan = TA.plan || {};
  TA.plan.role = TA.plan.role || 'tout';
  TA.plan.standard = standard;
  TA.plan.STANDARD = standard();
  TA.plan.KINDS = KINDS;
  TA.plan.PANS = PANS;
})(globalThis);
/* ===================== plan/dj.js ===================== */
/* TAMBOUR — moteur audio isolé · EXTENSION DJ DU PLAN
 *
 * Le module DJ n'est pas un autre moteur : c'est un aiguillage inséré entre le mk de
 * TAMBOUR et le drive master. Le plan standard est conservé ; on remplace seulement
 * le lien mk → drive par :
 *
 *   mk ─→ tam ─┬→ tdry ───────────────────────────────┐
 *              └→ tfx ─→ tb-pfx DJ ─→ djb ───────────────┤
 *   platines ─→ decks ───────────────────→ djb ──────────┤
 *   platines ─→ (fx) ─→ tb-pfx DJ ───────→ djb ──────────┘
 *                                                       ▼
 *                                                    drive → mastering…
 *
 * C'est exactement G.tam / G.tdry / G.tfx / G.djfx / G.djb de 04-audio.js.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  function avecDJ(role) {
    const p = TA.plan.standard(role);
    p.noeuds.push({ id: 'dj.tam', brique: 'bus.gain', params: { gain: 1 } });
    p.noeuds.push({ id: 'dj.tdry', brique: 'bus.gain', params: { gain: 1 } });
    p.noeuds.push({ id: 'dj.tfx', brique: 'bus.gain', params: { gain: 0 } });
    p.noeuds.push({ id: 'dj.fx', brique: 'traitement.effets-jeu', params: { mix: 0.8, att: 0.35, hum: 0.5, sw: 1 } });
    p.noeuds.push({ id: 'dj.djb', brique: 'bus.gain', params: { gain: 1 } });
    p.noeuds.push({ id: 'dj.decks', brique: 'bus.somme' });
    p.noeuds.push({ id: 'dj.d1', brique: 'source.platine', params: { gain: 1, vitesse: 1, fx: 0, boucle: 0 } });
    p.noeuds.push({ id: 'dj.d2', brique: 'source.platine', params: { gain: 1, vitesse: 1, fx: 0, boucle: 0 } });

    // on retire le lien direct mk → drive, remplacé par l'aiguillage
    p.liens = p.liens.filter(([de, vers]) => !(de === 'master.mk.out' && vers === 'master.drive.entree'));
    p.liens.push(['master.mk.out', 'dj.tam.entree']);
    p.liens.push(['dj.tam.out', 'dj.tdry.entree']);
    p.liens.push(['dj.tdry.out', 'master.drive.entree']);
    p.liens.push(['dj.tam.out', 'dj.tfx.entree']);
    p.liens.push(['dj.tfx.out', 'dj.fx.entree']);
    p.liens.push(['dj.fx.out', 'dj.djb.entree']);
    p.liens.push(['dj.d1.out', 'dj.decks.entree']);
    p.liens.push(['dj.d2.out', 'dj.decks.entree']);
    p.liens.push(['dj.d1.fx', 'dj.fx.entree']);
    p.liens.push(['dj.d2.fx', 'dj.fx.entree']);
    p.liens.push(['dj.decks.out', 'dj.djb.entree']);
    p.liens.push(['dj.djb.out', 'master.drive.entree']);
    return p;
  }

  TA.plan = TA.plan || {};
  TA.plan.avecDJ = avecDJ;
  TA.plan.DJ = avecDJ();
})(globalThis);
/* ===================== index.js ===================== */
/* TAMBOUR — MOTEUR AUDIO ISOLÉ · POINT D'ENTRÉE
 *
 *   const TA = require('./moteur-audio');           // Node
 *   <script src="moteur-audio/dist/tambour-audio.js"></script>   // navigateur
 *
 *   const { ctx, moteur } = await TA.creer({ qualite: 'haute' });
 *   moteur.noeud('s5').noteOn(60, 1, ctx.currentTime + 0.1);
 *
 * Le paquet ne dépend ni de l'interface, ni de l'état S du moteur d'origine, ni d'un
 * bundler. Les fichiers de briques s'enregistrent dans le registre au chargement.
 *
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
(function (G) {
  'use strict';
  const TA = G.TB_AUDIO = G.TB_AUDIO || {};

  // En Node, on charge les sources dans l'ordre des dépendances. Dans le navigateur,
  // dist/tambour-audio.js est déjà assemblé : ces require n'existent pas.
  if (typeof module !== 'undefined' && module.exports && !TA.contrat) {
    const chemins = [
      './noyau/contrat.js',
      './noyau/parametres.js',
      './noyau/contexte.js',
      './noyau/worklet.js',
      './noyau/graphe.js',
      './noyau/analyse.js',
      './noyau/rendu.js',
      './briques/traitements/drive.js',
      './briques/traitements/dyn.js',
      './briques/traitements/bbd.js',
      './briques/traitements/reverb.js',
      './briques/traitements/tranche.js',
      './briques/traitements/effets-jeu.js',
      './briques/traitements/mastering.js',
      './briques/bus/somme.js',
      './briques/bus/gain.js',
      './briques/bus/retours.js',
      './briques/bus/sortie.js',
      './briques/analyse/vu.js',
      './briques/sources/reglages.js',
      './briques/sources/synthe.js',
      './briques/sources/batterie.js',
      './briques/sources/echantillons.js',
      './briques/sources/platine.js',
      './briques/sources/module.js',
      './plan/standard.js',
      './plan/dj.js',
    ];
    for (const c of chemins) require(c);
    // manifestes déconstruits (catalogue de modules)
    try {
      const fs = require('fs');
      const path = require('path');
      const base = path.join(__dirname, 'briques', 'sources', 'modules');
      const catalogue = JSON.parse(fs.readFileSync(path.join(base, 'index.json'), 'utf8'));
      const modules = {};
      for (const m of catalogue.modules) {
        modules[m.id] = JSON.parse(fs.readFileSync(path.join(base, m.id, 'manifeste.json'), 'utf8'));
      }
      G.TB_AUDIO_MODULES = modules;
    } catch (e) { /* le paquet peut fonctionner sans catalogue (DSP embarqué dans le worklet) */ }
  }

  TA.version = '1.0.0-phase1';
  TA.FXDEF = Object.freeze({ lo: 0, mid: 0, mf: 0.5, hi: 0, flt: 0, res: 0.25, lfr: 0.5, lfd: 0, bits: 0, sr: 0, drv: 0, cmp: 0, crel: 0.35, out: 0.5, dmqf: 1000, dmqg: 0 });

  // Fabrique un contexte + un moteur monté. C'est le seul point qui connaît à la fois
  // le contexte, le worklet et le plan : les briques n'en savent rien.
  TA.creer = async function (opts) {
    opts = opts || {};
    const ctx = TA.contexte.creerContexte(opts);
    await TA.worklet.chargerWorklet(ctx, opts);
    const moteur = new TA.Moteur(ctx, {
      qualite: opts.qualite || 'haute',
      latence: opts.latence,
      horsLigne: false,
    });
    moteur.monter(opts.plan || TA.plan.standard());
    if (opts.demarrer !== false) await TA.worklet.assurerContexte(ctx, opts);
    return { ctx, moteur };
  };

  TA.liste = (famille) => TA.contrat.lister(famille).map((b) => ({
    id: b.id, nom: b.nom, famille: b.famille, entree: b.entree, sorties: b.sorties,
    params: Object.keys(b.params), processeur: b.processeur || null,
  }));

  TA.verifierContrat = (brique) => TA.contrat.verifier(brique);

  if (typeof module !== 'undefined' && module.exports) module.exports = TA;
})(globalThis);
