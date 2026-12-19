/* TAMBOUR·5 — moteur temps réel des pistes 5 à 8 (AudioWorklet)
 *   VOIX     : architecture du moteur VOICE de JIANT (formants à la Klatt, d'après klattsch) :
 *              pages VOWELS (VOWEL, VOWEL2, TALK, SHIFT) et SOURCE (BUZZ, BREATH, RESO, RAND),
 *              page WORDS (LANG, LYRIC, CONS, POS, ARTIC, LOOP), vibrato 5,5 Hz ±20 ct après 0,3 s,
 *              glissé en S, chœur (toutes les voix chantent la même syllabe).
 *   ANIMAUX  : architecture du moteur ANIMAL de JIANT : MODE CMOS, PULSE, WHSTL, WING, GLOTT,
 *              CREATURE (MODE, PRESS, CHAOS, SIZE) et HABITS (SWEEP, RATE, GROUP, TEMP),
 *              boutons renommés selon le mode, rythme d'appel, loi de Dolbear, fondu de mode en 0,6 s.
 *   NAPPES   : supersaw, cordes PWM, cristal, drone ; accords, unisson, sub, filtre lent, chorus.
 *   FM       : 4 opérateurs, 8 algorithmes, enveloppe et feedback par opérateur, vélocité → index.
 * Pages communes (comme sur JIANT) : FILTER (LP, HP, BP, COMB, COMB-, MS20, LP24 · CUT, RES, KEY TRK),
 * ENV (ATK, DEC, SUS, REL + destination), ENV 2, LFO (RATE, WAVE, MODE TRIG/FREE, FADE),
 * modes de voix POLY, MONO, LEG, UNI, GLIDE, PRIO, VEL, matrice de modulation.
 * Le code est réécrit : il reprend le comportement décrit dans le manuel de JIANT, pas son code source.
 * Licence : GPL-3.0. Crédits : JIANT (juanjiant-bit), Felucca (Hügelton Instruments), klattsch (Tony Gies, MIT),
 * données de formants Klatt (1980) et Hillenbrand et al. (1995). Voir CREDITS.md.
 */
