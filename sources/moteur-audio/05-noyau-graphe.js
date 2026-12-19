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
