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

