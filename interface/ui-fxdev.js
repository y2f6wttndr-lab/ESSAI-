/* TAMBOUR·5 — DÉVELOPPEUR : réglages des FX DJ STRAWBERRY / VANILLA.
 * Deux pages de 8 cases : effet, marche/arrêt, intensité, HOLD, COUPER.
 * Licence : GPL-3.0. */
const FXDEV = (() => {
  'use strict';
  function panel(K) {
    const h = UI.h;
    const box = h('div', { class: 'fxdev-box' });
    const N = (typeof TB !== 'undefined' && TB.pfx && TB.pfx.names) ? TB.pfx.names : [];
    const F = () => (typeof TB !== 'undefined' && TB.dj && TB.dj.FX) ? TB.dj.FX : null;
    const syncs = [];
    const page = (b) => {
      const f = F(); if (!f) return h('div', { class: 'fxdev-n' }, 'MOTEUR DJ ABSENT');
      const wrap = h('div', { class: 'fxdev-page ' + (b ? 'van' : 'str') });
      wrap.append(h('div', { class: 'fxdev-t' }, b ? 'VANILLA' : 'STRAWBERRY'));
      for (let j = 0; j < 8; j++) {
        const k = b * 8 + j;
        const sel = h('select', { class: 'fxdev-sel', 'aria-label': 'Effet de la case ' + (j + 1) });
        sel.append(h('option', { value: '-1' }, '— VIDE —'));
        N.forEach((n, e) => sel.append(h('option', { value: String(e) }, n)));
        const on = h('input', { type: 'checkbox', class: 'fxdev-on', 'aria-label': 'Allumer la case ' + (j + 1) });
        const xs = h('input', { type: 'range', min: '0', max: '100', step: '1', class: 'fxdev-x', 'aria-label': 'Intensité case ' + (j + 1) });
        const val = h('span', { class: 'fxdev-v' }, '0');
        const setOn = () => { f.set(k, on.checked, (+xs.value) / 100); TB.save(); };
        sel.addEventListener('change', () => { f.place(k, +sel.value); on.checked = false; xs.value = '0'; TB.save(); sync(); });
        on.addEventListener('change', setOn);
        xs.addEventListener('input', () => { val.textContent = xs.value; setOn(); });
        wrap.append(h('div', { class: 'fxdev-row' }, h('b', { class: 'fxdev-k' }, 'S' + (j + 1)), sel, on, xs, val));
        syncs.push(() => {
          const s = f.slot[k] == null ? -1 : f.slot[k];
          if (+sel.value !== s) sel.value = String(s);
          on.checked = !!f.on[k]; xs.value = String(Math.round((f.x[k] || 0) * 100)); val.textContent = xs.value;
        });
      }
      return wrap;
    };
    const hold = h('input', { type: 'checkbox', class: 'fxdev-hold' });
    hold.addEventListener('change', () => { const f = F(); if (f) { f.setHold(hold.checked); TB.save(); } });
    const kill = h('button', { class: 'fxdev-kill' }, 'TOUT COUPER');
    kill.addEventListener('click', () => { const f = F(); if (f) { f.kill(); TB.save(); sync(); } });
    function sync() { for (const f of syncs) f(); const f = F(); if (f) hold.checked = !!f.hold; }
    box.append(page(0), page(1), h('div', { class: 'fxdev-foot' }, h('label', { class: 'fxdev-lab' }, hold, 'HOLD'), kill));
    sync();
    return [K.line('FX DJ', box)];
  }
  return { panel };
})();
