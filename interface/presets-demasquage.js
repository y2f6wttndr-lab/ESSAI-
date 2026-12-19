/* TAMBOUR·5 — interface : presets de démasquage orientés mixage par type de musique.
 * Un preset règle en une seule opération annulable :
 *   - le démasquage (marche) et sa QTÉ ;
 *   - la priorité des 8 pistes, d'après leur famille ;
 *   - la cloche manuelle de chaque piste (fréquence + gain), pour creuser les rôles
 *     de fond là où ils masquent le plus souvent la voix, la basse ou la batterie.
 * Les pistes ne sont pas supposées fixes : la famille est lue dans le moteur de chaque
 * piste (BATTERIE → grosse caisse, caisse, cymbale… ; BASSLINE / TB-303 → basse ;
 * VOIX / TTS / ANIMAUX → voix ; NAPPES → nappe ; FM / ACOUSTIQUE → clavier).
 * Les réglages manuels restent ensuite modifiables : le preset n'est qu'un point de départ.
 * Licence : GPL-3.0 (voir CREDITS.md).
 */
const DMQPRESETS = (() => {
  'use strict';
  // Familles de coloration utilisées pour orienter priorités et cloches manuelles.
  const ROLES = ['kick', 'basse', 'caisse', 'clap', 'cymbale', 'tom', 'perc', 'voix', 'nappe', 'clavier', 'autre'];
  // Fréquence par défaut de la cloche d'une famille (sert aussi de couleur à la fente du fader).
  const FREQ = { kick: 63, basse: 125, caisse: 250, clap: 1000, cymbale: 2500, tom: 250, perc: 500, voix: 1000, nappe: 2500, clavier: 500, autre: 1000 };
  // Priorité neutre : la grosse caisse reste en tête, la voix et la caisse claire juste derrière.
  const BASE = { kick: 5, basse: 4, caisse: 4, clap: 3, cymbale: 2, tom: 2, perc: 2, voix: 4, nappe: 3, clavier: 3, autre: 2 };
  // cloches : famille → [fréquence Hz, gain dB]. L'absence de cloche laisse le démasquage
  // automatique travailler seul sur cette famille ; un gain nul ne creuse rien.
  const PROFILS = [
    { id: 'pop', n: 'POP', desc: 'Voix et grosse caisse en avant ; nappes et claviers creusés pour la voix.', q: .55,
      prio: { voix: 5, kick: 5, nappe: 2 }, cloches: { nappe: [1000, -2], clavier: [500, -1.5] } },
    { id: 'rock', n: 'ROCK', desc: 'Batterie et voix protégées ; guitares et nappes reculées dans le médium.', q: .60,
      prio: { voix: 5, kick: 5, caisse: 5, nappe: 2 }, cloches: { nappe: [500, -2], clavier: [1000, -2.5] } },
    { id: 'hiphop', n: 'HIP-HOP', desc: '808 et voix au premier plan ; caisse et claviers laissent la place.', q: .65,
      prio: { kick: 5, basse: 5, voix: 5, caisse: 4, clap: 4, nappe: 2 }, cloches: { caisse: [250, -1.5], clavier: [1000, -1.5] } },
    { id: 'electro', n: 'ÉLECTRO', desc: 'Grosse caisse et basse tenues ; nappes et cymbales allégées.', q: .60,
      prio: { kick: 5, basse: 5, voix: 4, clap: 4, nappe: 2 }, cloches: { nappe: [500, -2], cymbale: [2500, -1.5] } },
    { id: 'techno', n: 'TECHNO', desc: 'Grosse caisse et basse prioritaires ; nappes et percussions creusées.', q: .70,
      prio: { kick: 5, basse: 5, perc: 3, clap: 3, voix: 3, nappe: 2, clavier: 2 }, cloches: { nappe: [1000, -2], perc: [500, -1.5] } },
    { id: 'dnb', n: 'DNB', desc: 'Grosse caisse et sub protégés ; nappes et claviers reculés.', q: .65,
      prio: { kick: 5, basse: 5, caisse: 4, voix: 3, nappe: 2, clavier: 2 }, cloches: { nappe: [500, -2], clavier: [1000, -1.5] } },
    { id: 'metal', n: 'MÉTAL', desc: 'Voix, grosse caisse et caisse claire protégées ; médiums des guitares creusés.', q: .55,
      prio: { voix: 5, kick: 5, caisse: 5, nappe: 2 }, cloches: { clavier: [500, -3], nappe: [1000, -2] } },
    { id: 'jazz', n: 'JAZZ', desc: 'Grande douceur : contrebasse, caisse claire et voix protégées.', q: .40,
      prio: { voix: 5, basse: 5, caisse: 5, clavier: 4, kick: 3, nappe: 2 }, cloches: { nappe: [250, -1.5], clavier: [500, -1] } },
    { id: 'classique', n: 'CLASSIQUE', desc: 'Démasquage léger pour orchestre et cordes ; nappes et claviers adoucis.', q: .35,
      prio: { voix: 5, nappe: 5, clavier: 4, basse: 4, caisse: 3, kick: 3, perc: 2 }, cloches: { nappe: [500, -1.5], clavier: [1000, -1] } },
    { id: 'reggae', n: 'REGGAE', desc: 'Basse et voix protégées ; claviers et nappes laissent passer le groove.', q: .50,
      prio: { basse: 5, kick: 5, voix: 5, caisse: 3, clavier: 3, nappe: 2 }, cloches: { clavier: [500, -2], nappe: [1000, -2] } },
    { id: 'lofi', n: 'LO-FI', desc: 'Démasquage très doux, chaud et discret ; nappes légèrement reculées.', q: .35,
      prio: { voix: 5, clavier: 5, kick: 4, basse: 4, caisse: 3, nappe: 3 }, cloches: { nappe: [500, -1.5] } },
    { id: 'neutre', n: 'NEUTRE', desc: 'Retour à un démasquage automatique sans cloche manuelle.', q: .60,
      prio: {}, cloches: {} }
  ];

  function parId(id) { return PROFILS.find((p) => p.id === id) || null; }

  // Famille d'une piste, lue dans son moteur et, pour la BATTERIE, dans la famille de son algorithme.
  function famille(kv) {
    if (!kv) return 'autre';
    if (kv.type === 'drum') {
      const A = TB.ALGOS && TB.ALGOS[kv.algo | 0], fam = A && A.fam;
      return ({ kick: 'kick', snare: 'caisse', slap: 'caisse', hat: 'cymbale', clap: 'clap', snap: 'clap', tom: 'tom' })[fam] || 'perc';
    }
    if (kv.type === 'bassline' || kv.type === 'acid') return 'basse';
    if (kv.type === 'voix' || kv.type === 'tts' || kv.type === 'animal') return 'voix';
    if (kv.type === 'nappe') return 'nappe';
    if (kv.type === 'fm' || kv.type === 'acoustique') return 'clavier';
    return 'autre';
  }
  const roleOf = (i) => famille(typeof ETAT !== 'undefined' && ETAT.kit && ETAT.kit.v && ETAT.kit.v[i]);

  // Configuration complète à passer à TB.dmq.set : { on, q, prio[8], pistes[8] }.
  function construire(id) {
    const p = parId(id);
    if (!p || typeof ETAT === 'undefined' || !ETAT.kit || !Array.isArray(ETAT.kit.v)) return null;
    const v = ETAT.kit.v, roles = Array.from({ length: 8 }, (_, i) => famille(v[i]));
    const prio = roles.map((r) => {
      const x = p.prio && p.prio[r] != null ? p.prio[r] : BASE[r];
      return Math.max(1, Math.min(5, Math.round(x)));
    });
    const pistes = roles.map((r) => {
      const c = p.cloches && p.cloches[r];
      return { f: c ? c[0] : FREQ[r], g: c ? c[1] : 0 };
    });
    return { on: 1, q: p.q, prio, pistes };
  }

  // Applique un preset : un seul pas d'historique (TB.dmq.set passe par act), puis sauvegarde.
  function appliquer(id) {
    const p = parId(id), cfg = construire(id);
    if (!p || !cfg || typeof TB === 'undefined' || !TB.dmq || typeof TB.dmq.set !== 'function') return null;
    TB.dmq.set(cfg);
    if (typeof TB.save === 'function') TB.save();
    return { id: p.id, n: p.n, q: cfg.q, cloches: cfg.pistes.filter((x) => x.g !== 0).length };
  }

  return {
    ROLES, FREQ, BASE, roleOf, construire, appliquer,
    liste: PROFILS.map((p) => ({ id: p.id, n: p.n, desc: p.desc, q: p.q }))
  };
})();
