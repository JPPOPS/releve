/* Relevé de leçon — compteur d'erreurs et de réussites pour le moniteur.
   Rien n'est envoyé. La leçon en cours est gardée sur le téléphone (en cas de fermeture
   accidentelle) et effacée à la « Nouvelle leçon ». Seuls tes réglages et tes erreurs
   personnalisées sont conservés. */
(function () {
  'use strict';
  const KEY = 'releve.v2';
  const MAX_DU_JOUR = 3;
  const $app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Référentiel ----------
  const OBJ = [];
  Object.keys(REF).forEach((c) => REF[c].objectifs.forEach(([titre, savoirs], i) => OBJ.push({ id: `${c}-${i + 1}`, comp: c, n: i + 1, titre, savoirs })));
  const OBJ_BY = Object.fromEntries(OBJ.map((o, i) => [o.id, Object.assign(o, { idx: i })]));
  const cd = (id) => String(id).replace('-', '.');
  const COLORS = { C1: '#0F8F8F', C2: '#D4116B', C3: '#5E8A12', C4: '#C46F00' };
  const savoirTxt = (l) => OBJ_BY[l[0]].savoirs[l[1] - 1] || OBJ_BY[l[0]].titre;
  // Niveau réel de l'élève, coché en fin de leçon : il trie les erreurs
  const LEVELS = ['Non vu', 'Abordé', 'En cours', 'Acquis'];
  const objOf = (e) => (e && e.liens && e.liens.length ? e.liens[0][0] : null);

  // ---------- État ----------
  let S;
  function fresh() { return { hide: false, sit: true, sitDur: 30, custom: [], lesson: null, voice: true, lv: {} }; }
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { S = fresh(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* */ } }
  const L = () => S.lesson;
  // anciennes erreurs renommées ou supprimées : on convertit, sinon on retire (évite tout plantage)
  const RENOMMEES = { rangement: 'creneau' };
  function cleanLesson(l) {
    const fix = (id) => (ERR_BY[id] ? id : RENOMMEES[id] && ERR_BY[RENOMMEES[id]] ? RENOMMEES[id] : null);
    l.log = (l.log || []).map((x) => ({ ...x, id: fix(x.id) })).filter((x) => x.id);
    if (l.feed) l.feed = l.feed.filter((x) => x.kind === 'exp' || (x.id = fix(x.id)));
    ['counts', 'ok', 'off'].forEach((k) => { const o = {}; Object.entries(l[k] || {}).forEach(([id, n]) => { const f = fix(id); if (f) o[f] = (o[f] || 0) + n; }); l[k] = o; });
    if (l.pending) l.pending.forEach((p) => { p.cands = (p.cands || []).map(fix).filter(Boolean); });
    if (S.freq) Object.keys(S.freq).forEach((id) => { const f = fix(id); if (f !== id) { if (f) S.freq[f] = (S.freq[f] || 0) + S.freq[id]; delete S.freq[id]; } });
  }
  function ensure() { const l = L(); if (!l) return; if (!l._clean70) { cleanLesson(l); l._clean70 = true; } l.themes = l.themes || {}; l.pl = l.pl || []; if (l.plNote == null) l.plNote = ''; l.levels = l.levels || {}; l.pending = l.pending || []; l.notes = l.notes || []; l.explained = l.explained || {}; l.comments = l.comments || []; l.feed = l.feed || []; l.added = l.added || []; }
  const newAuto = () => ({ auto: true, initials: '', worked: [], today: [], counts: {}, ok: {}, off: {}, log: [], start: Date.now() });
  const micMode = () => !!(SR && S.voice !== false);
  const TH_BY = Object.fromEntries(THEMES.map((t) => [t.id, t]));
  const ficheOf = (id) => {
    const k = window.FICHE_DE && FICHE_DE[id]; if (!k) return null;
    const [key, h] = k.split('#'), f = FICHES[key]; if (!f) return null;
    const part = h && f.parts ? f.parts.find((p) => p[1] === '#' + h) : null;
    return { titre: f.titre + (part ? ' — ' + part[0].toLowerCase() : ''), url: f.url + (h ? '#' + h : '') };
  };
  const playBtn = (id) => { const f = ficheOf(id); return f ? `<a class="play" href="${toolUrl(f.url)}" aria-label="Fiche : ${esc(f.titre)}">▶</a>` : ''; };
  const ficheUrl = (f) => new URL(f.url, location.href.split('#')[0]).href; // lien élève : sans accès à l'outil
  const toolUrl = (u) => u.replace(/(#|$)/, '?o=1$1'); // ouverture depuis l'outil : le retour ramène à l'outil
  const tabs = (cur) => { const l = L(), n = Object.keys(l.themes || {}).length; return `<div class="seg tabs" role="tablist"><a href="#lecon" role="tab" aria-selected="${cur === 'lecon'}">Erreurs</a><a href="#travail" role="tab" aria-selected="${cur === 'travail'}">Travaillé${n ? ' (' + n + ')' : ''}</a></div>`; };
  let ALL = [], ERR_BY = {};
  function rebuild() { ALL = ERREURS.concat(S.custom); ERR_BY = Object.fromEntries(ALL.map((e) => [e.id, e])); }
  rebuild();

  function isActive(e) {
    const l = L();
    if (l.auto || e.toujours || !e.liens.length) return true;
    return e.liens.some((x) => l.worked.includes(x[0]) || l.today.includes(x[0]));
  }
  function bigList() {
    const l = L(), out = [];
    const push = (e) => { if (e && !out.includes(e) && !e.plus && !e.inter && isActive(e)) out.push(e); };
    if (l.today.length) ALL.filter((e) => e.liens.some((x) => l.today.includes(x[0]))).forEach(push);
    else {
      const last3 = l.worked.slice().sort((a, b) => OBJ_BY[b].idx - OBJ_BY[a].idx).slice(0, 3);
      ALL.filter((e) => e.liens.length && last3.includes(e.liens[0][0])).forEach(push);
    }
    PRIORITE.forEach((id) => { if (out.length < 6) push(ERR_BY[id]); });
    return out.slice(0, 8);
  }

  // ---------- Toast & situation ----------
  let toastT = null, sitT = null;
  function toast(msg) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, 1400);
  }
  function hideSit() { const b = document.querySelector('.sitbar'); if (b) b.remove(); document.body.classList.remove('has-sit'); clearTimeout(sitT); }
  function askSituation(force) {
    hideSit(); if (!S.sit && !force) return;
    const l = L(), last = l.log[l.log.length - 1]; if (!last) return;
    const dur = S.sitDur || 0;
    const bar = document.createElement('div'); bar.className = 'sitbar';
    bar.innerHTML = `<div class="row between"><div class="small" style="font-weight:700">Précision : ${esc(ERR_BY[last.id].label)} <span class="muted" style="font-weight:400">(facultatif)</span></div><button class="icon-btn" id="sitx" aria-label="Fermer" style="width:40px;height:40px">✕</button></div>
      ${dur ? `<div class="sitprog"><div style="animation-duration:${dur}s"></div></div>` : ''}
      <div class="sitgrid">${(PRECISIONS[last.id] || ERR_BY[last.id].precisions || SITUATIONS).map((s2) => `<button data-s="${esc(s2)}" ${last.sit === s2 ? 'aria-pressed="true"' : ''}>${esc(s2)}</button>`).join('')}</div>`;
    document.body.appendChild(bar); document.body.classList.add('has-sit');
    bar.querySelector('#sitx').addEventListener('click', hideSit);
    bar.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => {
      last.sit = b.dataset.s; save(); hideSit(); toast(`${ERR_BY[last.id].label} · ${last.sit}`); if (location.hash !== '#bilan') vLecon();
    }));
    if (dur) sitT = setTimeout(hideSit, dur * 1000);
  }

  // ---------- Compter ----------
  function bag(kind) { const l = L(); return kind === 'ok' ? l.ok : kind === 'off' ? l.off : l.counts; }
  // fréquence de chaque erreur sur toutes les leçons (sur ce téléphone)
  function bumpFreq(id) { S.freq = S.freq || {}; S.freq[id] = (S.freq[id] || 0) + 1; }
  function topFreq(n) {
    const f = S.freq || {}, ids = Object.keys(f).filter((id) => ERR_BY[id] && !ERR_BY[id].inter && !ERR_BY[id].plus).sort((a, b) => f[b] - f[a]);
    PRIORITE.forEach((id) => { if (!ids.includes(id) && ERR_BY[id]) ids.push(id); });
    return ids.slice(0, n).map((id) => ERR_BY[id]);
  }
  function count(id, kind) {
    const l = L(), b = bag(kind);
    b[id] = (b[id] || 0) + 1; l.log.push({ id, kind }); if (l.feed) feed({ kind, id }); if (kind !== 'ok') bumpFreq(id); save();
    if (navigator.vibrate) navigator.vibrate(kind === 'ok' ? [20, 40, 20] : kind === 'off' ? [30, 60, 30] : 35);
    const e = ERR_BY[id];
    toast(kind === 'ok' ? `✓ ${e.bien}` : `+1 ${e.label}${kind === 'off' ? ' (non travaillé)' : ''}`);
    vLecon(id, kind);
    if (kind === 'err' && !e.plus) askSituation(); else hideSit();
  }
  function undo() {
    const l = L();
    if (l.feed && l.feed.length) {
      const f = l.feed.pop();
      if (f.kind === 'exp') { f.o.forEach((o) => { l.explained[o] = Math.max(0, (l.explained[o] || 1) - 1); if (!l.explained[o]) delete l.explained[o]; }); save(); toast('Annulé : ' + f.txt); return vLecon(); }
    }
    const last = l.log.pop(); if (!last) return;
    const b = bag(last.kind); b[last.id] = Math.max(0, (b[last.id] || 0) - 1); if (!b[last.id]) delete b[last.id];
    save(); hideSit(); if (navigator.vibrate) navigator.vibrate(15); toast(`Annulé : ${last.kind === 'ok' ? ERR_BY[last.id].bien : ERR_BY[last.id].label}`); vLecon();
  }

  // ---------- Dictée vocale (essai) ----------
  // Appui maintenu sur le micro, une phrase courte (« angle mort changement de voie », « bien rétro »,
  // « travaillé créneau »). Reconnaissance par mots-clés, sans intelligence artificielle.
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const norm = (s) => String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’-]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const STOPW = new Set('le la les un une des de du d l a au aux en et ou sur pour par avec sans pas ne non il elle on a fait trop mal tres bon bonne est c ca ce cette son sa ses lui je j me m oublie oubliee oublies'.split(' '));
  const stem = (w) => (w.length > 5 ? w.slice(0, 5) : w.replace(/s$/, ''));
  const toks = (s) => norm(s).split(' ').filter((w) => w.length > 1 && !STOPW.has(w)).map(stem);
  // Expressions parlées → erreur (en plus des mots du libellé)
  const SYN = {
    angle: ['angle mort', 'angles morts', 'epaule', 'coup d oeil'], retro: ['retro', 'retroviseur', 'retroviseurs', 'retros', 'dans les retros', 'dans le retro', 'dans ses retros', 'regard dans les retros', 'miroir'],
    cligno: ['clignotant', 'cligno', 'pas de clignotant'], cligno2: ['clignotant tard', 'clignotant trop tard', 'mauvais clignotant', 'clignotant pas annule', 'clignotant non annule', 'clignotant reste'],
    calage: ['demarrage', 'bon demarrage', 'cale', 'cales', 'caler', 'calee', 'calage', 'il a cale', 'elle a cale', 'tu as cale'], cote: ['en cote', 'recul en cote', 'recule en cote', 'demarrage en cote'],
    arret: ['arret', 'arrete', 'arret imprecis'], accel: ['accelere', 'acceleration', 'a coup', 'gaz'],
    frein: ['freine', 'freinage', 'frein', 'pile'], rapport: ['rapport', 'mauvais rapport', 'se trompe de rapport', 'trompe de rapport', 'trompes de rapport', 'trompe de vitesse', 'trompes de vitesse', 'de rapport', 'encore de vitesse', 'trompe encore de vitesse', 'mauvaise vitesse', 'sous regime', 'sur regime', 'retrograde', 'retrogradage'],
    embray: ['embrayage', 'l embrayage', 'patinage', 'point de patinage', 'pedale d embrayage', 'lache l embrayage', 'lache trop vite', 'pied sur l embrayage', 'debraye', 'debrayer', 'embraye', 'embrayer'],
    levier: ['levier', 'regarde le levier', 'regarde la boite'], volant: ['volant', 'trajectoire', 'louvoie', 'zigzag', 'tenue des mains', 'mains croisees', 'croise les bras', 'croise les mains', 'une main', 'une seule main', 'lache le volant', 'glisse le volant', 'tourne le volant'],
    regard: ['regard', 'regarde trop pres', 'regardes trop pres', 'regard trop pres', 'regarde pas loin', 'regardes pas loin', 'regarde plus loin', 'regarder plus loin', 'capot', 'devant le capot', 'regarde le capot', 'regardes le capot', 'yeux'], mar: ['marche arriere', 'demi tour'],
    creneau: ['creneau', 'un creneau', 'ton creneau', 'faire un creneau'], epi: ['epi', 'en epi', 'ton epi'], bataille: ['bataille', 'en bataille', 'ta bataille'], panneau: ['panneau', 'indice formel', 'marquage', 'sens interdit', 'panneau non vu'],
    indice: ['indice informel', 'pieton', 'velo', 'trottinette', 'moto', 'bus', 'enfant', 'ballon', 'portiere'],
    inter: ['intersection', 'carrefour'], vite: ['trop vite', 'vite', 'vitesse excessive', 'allure'], lent: ['trop lent', 'lent', 'hesite', 'hesitant', 'hesitation'],
    virage: ['virage', 'courbe'], limit: ['limitation', 'limite', 'km h', 'kilometre heure'], stop: ['stop'],
    prio: ['priorite', 'priorite a droite', 'refus de priorite', 'vient de droite', 'venait de droite'], cedez: ['cedez', 'cedez le passage', 'ceder le passage', 'cede le passage', 'cedes le passage', 'cedez passage', 'triangle'], feu: ['feu rouge', 'feu orange', 'grille le feu'],
    ligne: ['ligne continue', 'ligne blanche'], priotourne: ['priorite en tournant', 'en tournant'],
    placement: ['placement', 'trop a droite', 'trop a gauche', 'au milieu', 'mal place'], voie: ['mauvaise voie', 'choix de voie', 'preselection'],
    tourner: ['placement pour tourner', 'pas au centre', 'tourne large', 'coupe le virage a gauche'], giratoire: ['giratoire', 'rond point', 'rondpoint'],
    insertion: ['insertion', 'insere', 'voie rapide', 'bretelle', 'voie d insertion'], depass: ['depassement', 'depasse', 'rabattement', 'rabat'],
    distance: ['distance', 'trop pres', 'colle', 'colles', 'coller', 'voiture devant', 'vehicule devant', 'distance de securite'], lateral: ['ecart lateral', 'lateral', 'distance laterale', 'distance laterale de securite', 'croise trop pres', 'croises trop pres', 'trop pres en croisant', 'depasse trop pres', 'trop pres en depassant', 'trop pres du camion', 'trop pres du bus', 'trop pres de la voiture en face', 'frole', 'frole le cycliste', 'trop pres du cycliste', 'trop pres du velo', 'trop pres du pieton', 'trop pres de la trottinette'], stationne: ['vehicule stationne', 'vehicules stationnes', 'voiture garee', 'voitures garees', 'voiture stationnee', 'voitures stationnees', 'trop pres des voitures', 'voitures en stationnement', 'vehicules en stationnement', 'stationnement', 'en stationnement'], obstacle: ['obstacle', 'obstacles', 'plot', 'plots', 'travaux', 'poubelle', 'poubelles', 'trottoir', 'trop pres du trottoir', 'bordure', 'ilot', 'terre plein', 'double file'],
    anticip: ['anticipation', 'anticipe', 'pas anticipe'], itin: ['direction', 'itineraire', 'gps', 'sortie ratee'],
    inst: ['installation', 'siege', 'ceinture', 'reglage'], iv_volant: ['intervention volant', 'je reprends le volant', 'coup de volant'],
    iv_pedales: ['intervention pedale', 'intervention pedales', 'double commande', 'freine pour lui', 'freine pour elle'], iv_verbale: ['intervention verbale'],
    courtoisie: ['courtoisie', 'courtois'], eco: ['eco conduite', 'econome', 'economique']
  };
  const OK_WORDS = ['bien', 'bravo', 'reussi', 'reussie', 'super', 'nickel', 'parfait', 'correct'];
  const TH_WORDS = { travaille: 'Vu', vu: 'Vu', revu: 'Revu', continue: 'Continué', aborde: 'Abordé' };
  const hasPhrase = (txt, p) => (' ' + txt + ' ').includes(' ' + norm(p) + ' ');
  function scoreItem(txt, tk, phrases, label) {
    let s = 0, ph = '';
    // une expression reconnue vaut plus si elle est longue et dite en premier (« calage, en côte » : l'erreur d'abord, la précision ensuite)
    phrases.forEach((p) => { const np = norm(p); if (!hasPhrase(txt, np)) return; const i = (' ' + txt + ' ').indexOf(' ' + np + ' '); const v = 1 + np.split(' ').length + 1.5 * Math.max(0, 1 - i / Math.max(1, txt.length)); if (v > s) { s = v; ph = np; } });
    const used = toks(ph), lt = toks(label); let hit = 0; lt.forEach((w) => { if (tk.includes(w) && !used.includes(w)) hit++; });
    return { s: s + hit * (s ? .3 : .6), ph };
  }
  function bestPrecision(e, txt) {
    const opts = PRECISIONS[e.id] || e.precisions || []; const tk = toks(txt);
    let best = null, bs = 0;
    opts.forEach((o) => { const ot = toks(o); if (!ot.length) return; const hit = ot.filter((w) => tk.includes(w)).length; const sc = hit / ot.length + (hasPhrase(txt, o) ? 1 : 0); if (hit && sc > bs && sc >= .5) { bs = sc; best = o; } });
    return best;
  }
  function parseVoice(raw, allErr) {
    const txt = norm(raw), first = txt.split(' ')[0];
    S.vl = S.vl || {};
    // 1. thème travaillé
    if (!allErr && TH_WORDS[first]) {
      const rest = txt.split(' ').slice(1).join(' '), tk = toks(rest);
      const ranked = THEMES.map((t) => ({ t, s: scoreItem(rest, tk, [t.label], t.label).s })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
      return { type: 'theme', kind: TH_WORDS[first], ranked, txt };
    }
    // 2. réussite ou erreur
    const okKind = !allErr && OK_WORDS.some((w) => (' ' + txt + ' ').includes(' ' + w + ' '));
    const clean = OK_WORDS.reduce((t, w) => (' ' + t + ' ').replace(' ' + w + ' ', ' ').trim(), txt);
    const tk = toks(clean);
    const lesson = L();
    const ranked = ALL.filter((e) => !okKind || e.bien).map((e) => {
      const r0 = scoreItem(clean, tk, (SYN[e.id] || []).concat(e.syn || []), e.label + ' ' + (e.bien || '')); let s = r0.s;
      const rest = r0.ph ? (' ' + clean + ' ').replace(' ' + r0.ph + ' ', ' ').trim() : clean;
      if (s > 0 && !okKind && rest && bestPrecision(e, rest)) s += 1; // le reste de la phrase correspond à une précision de cette erreur
      if (s > 0 && lesson && isActive(e)) s += .5; // priorité aux compétences du jour
      return { e, s };
    }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
    const learned = S.vl[clean] && ERR_BY[S.vl[clean]];
    return { type: okKind ? 'ok' : 'err', ranked, txt: clean, learned };
  }
  // retire de la phrase les mots qui ont servi à trouver l'erreur, pour que la précision vienne du reste
  function stripSyn(e, txt) {
    let t = ' ' + (txt || '') + ' ';
    (SYN[e.id] || []).concat(e.syn || []).map(norm).sort((a, b) => b.length - a.length).forEach((p) => { if (p && t.includes(' ' + p + ' ')) t = t.replace(' ' + p + ' ', ' '); });
    return t.trim();
  }
  function recordVoice(e, kind, txt, quiet) {
    const l = L(); const act = isActive(e);
    const k = kind === 'ok' ? 'ok' : (act ? 'err' : 'off');
    const b = bag(k); b[e.id] = (b[e.id] || 0) + 1;
    const entry = { id: e.id, kind: k, voice: true }; const sit = k !== 'ok' ? (bestPrecision(e, stripSyn(e, txt)) || (['prio', 'cedez'].includes(e.id) ? null : bestPrecision(e, txt))) : null; if (sit) entry.sit = sit;
    l.log.push(entry); if (l.feed) feed({ kind: k, id: e.id, sit }); if (k !== 'ok') bumpFreq(e.id); save();
    if (navigator.vibrate) navigator.vibrate(k === 'ok' ? [20, 40, 20] : 35);
    const code = objOf(e) ? ' · ' + cd(objOf(e)) : '';
    if (!quiet) toast(`🎙 ${k === 'ok' ? '✓ ' + e.bien : '+1 ' + e.label}${sit ? ' · ' + sit : ''}${code}`);
    if (quiet) return;
    if (location.hash === '#travail') vTravail(); else vLecon(e.id, k === 'ok' ? 'ok' : 'err');
    if (k === 'err' && !sit && !e.plus && !micMode()) askSituation();
  }
  // Mots qui signalent une erreur (« tu as oublié… », « trop vite », « attention »). Sans eux, une phrase longue est une explication.
  const ERR_MARK = ['oublie', 'oublies', 'oublier', 'oubli', 'trop', 'attention', 'pas', 'encore', 'mauvais', 'mauvaise', 'mal', 'tard', 'non', 'rate', 'manque', 'manques', 'faute', 'erreur', 'toujours pas', 'jamais', 'trompe', 'trompes', 'trompee', 'frole', 'froles', 'restes', 'tu as', 't as', 't es', 'tu t es', 'lache', 'laches', 'gere', 'geres', 'oublies', 'cale', 'cales', 'stop', 'stoppe', 'aie', 'ouh', 'hop', 'danger'];
  const TH_SYN = { t_vif: ['vif', 'verifier informer faire', 'verification', 'angle mort', 'angles morts', 'retroviseur', 'retro'], t_pp: ['patinage', 'point de patinage'], t_install: ['installation', 'siege', 'reglage', 'reglages', 'ceinture'], t_chaine: ['embrayage', 'chaine cinematique'], t_volant: ['volant', 'tenue du volant', 'mains'], t_regard: ['regarder loin', 'regarde loin', 'regarder plus loin', 'regarde plus loin', 'plus loin', 'loin devant', 'regard', 'loin et large'], t_traj: ['trajectoire', 'trajectoires'], t_bvstat: ['boite de vitesse', 'boite de vitesses', 'vitesses'], t_retro: ['retrograder', 'retrogradage', 'retrograde'], t_freinmoteur: ['frein moteur'], t_dosage: ['freinage', 'freiner', 'accelerer', 'acceleration', 'doser'], t_lente: ['allure lente', 'au pas'], t_arret: ['arret', 's arreter'], t_tournerd: ['tourner a droite', 'a droite'], t_tournerg: ['tourner a gauche', 'a gauche'], t_priod: ['priorite a droite'], t_stop: ['stop', 'cedez le passage'], t_girs: ['giratoire', 'rond point'], t_placement: ['placement', 'position sur la route', 'milieu de la voie'], t_allure: ['vitesse adaptee', 'adapter la vitesse', 'allure'], t_mald: ['marche arriere'], t_dt: ['demi tour'], t_creneau: ['creneau'], t_bataille: ['bataille'], t_epi: ['epi'], t_vi: ['insertion', 'voie d insertion'], t_chgvoie: ['changement de voie', 'changer de voie', 'se decaler'], t_depass: ['depasser', 'depassement'], t_dist: ['distance de securite', 'distances de securite'], t_vuln: ['pieton', 'pietons', 'cycliste', 'velo'], t_formels: ['panneau', 'panneaux', 'feu rouge', 'marquage'], t_virages: ['virage', 'virages'], t_eco: ['eco conduite', 'ecoconduite'] };
  function matchThemes(txt) {
    const tk = toks(txt);
    return THEMES.filter((t) => t.obj.length).map((t) => ({ t, s: scoreItem(txt, tk, [t.label].concat(TH_SYN[t.id] || []), t.label).s })).filter((x) => x.s >= 1.5).sort((a, b) => b.s - a.s);
  }
  const hasMark = (txt) => ERR_MARK.some((w) => hasPhrase(txt, w));
  function feed(item) { const l = L(); l.feed.push(item); if (l.feed.length > 30) l.feed.shift(); }
  function recordExplain(raw, txt, ranked) {
    const l = L(); ensure();
    const th = matchThemes(txt).slice(0, 2), objs = new Set();
    th.forEach((x) => { x.t.obj.forEach((o) => objs.add(o)); if (!l.themes[x.t.id] || !l.themes[x.t.id].kind) l.themes[x.t.id] = Object.assign(l.themes[x.t.id] || {}, { kind: 'Abordé' }); });
    if (!objs.size && ranked[0] && ranked[0].s >= 2 && objOf(ranked[0].e)) objs.add(objOf(ranked[0].e));
    if (!objs.size) return false;
    objs.forEach((o) => { l.explained[o] = (l.explained[o] || 0) + 1; });
    const lab = th.length ? th.map((x) => lc(x.t.label.replace(/ \(.*\)/, ''))).join(', ') : OBJ_BY[[...objs][0]].titre;
    feed({ kind: 'exp', txt: lab, o: [...objs] });
    save(); toast('📘 Expliqué : ' + lab + ' · ' + [...objs].map(cd).join(' ')); vLecon(); return true;
  }
  // Mode micro : la phrase peut contenir plusieurs remarques ; ce qui est douteux est gardé « à trier » en fin de leçon
  // Mode micro : tout ce qui est dit est une erreur ; l'appli choisit la bonne case
  // Mot-clé seul (« clignotant », « giratoire ») : toutes les erreurs concernées, à cocher
  const EXTRA_STOP = new Set('ton ta tes ton mon ma attention encore trop bien'.split(' '));
  // mots courants du moniteur -> familles d'erreurs (en tête de liste)
  const KEY_GROUPS = {
    controle: ['angle', 'retro', 'cligno', 'cligno2', 'regard'], vif: ['angle', 'retro', 'cligno', 'cligno2', 'regard'], verification: ['angle', 'retro', 'cligno'],
    regard: ['regard', 'angle', 'retro'], regarder: ['regard', 'angle', 'retro'],
    vitesse: ['rapport', 'levier', 'vite', 'lent', 'limit'], boite: ['rapport', 'levier'], rapport: ['rapport', 'levier'],
    retrograder: ['rapport'], retrogradage: ['rapport'], retrograde: ['rapport'], levier: ['levier', 'rapport'],
    pedale: ['accel', 'frein', 'embray', 'iv_pedales'], accelerateur: ['accel'], accelerer: ['accel'], gaz: ['accel'], frein: ['frein'], freiner: ['frein'],
    allure: ['vite', 'lent', 'limit', 'anticip'], vite: ['vite', 'limit'], lent: ['lent'],
    priorite: ['prio', 'cedez', 'priotourne', 'stop'], intersection: ['inter', 'prio', 'cedez', 'stop'], carrefour: ['inter', 'prio', 'cedez', 'stop'],
    tourner: ['tourner', 'priotourne', 'cligno', 'angle'], tourne: ['tourner', 'priotourne', 'cligno', 'angle'],
    manoeuvre: ['mar', 'creneau', 'epi', 'bataille'], garer: ['creneau', 'epi', 'bataille', 'stationne'], stationnement: ['creneau', 'epi', 'bataille', 'stationne'], rangement: ['creneau', 'epi', 'bataille'], ranger: ['creneau', 'epi', 'bataille'],
    placement: ['placement', 'tourner', 'voie'], trajectoire: ['volant', 'placement', 'virage'], volant: ['volant', 'iv_volant'], mains: ['volant'],
    demarrage: ['calage', 'embray', 'cote', 'accel'], demarrer: ['calage', 'embray', 'cote'], arret: ['arret', 'stop', 'frein'], arreter: ['arret', 'stop'],
    distance: ['distance', 'lateral', 'stationne', 'obstacle'], securite: ['distance', 'lateral'],
    signalisation: ['panneau', 'feu', 'ligne', 'stop'], indice: ['panneau', 'indice', 'anticip'], intervention: ['iv_volant', 'iv_pedales', 'iv_verbale']
  };
  function familyCands(words) {
    const has = (txt, w) => { const t = ' ' + norm(txt) + ' '; return t.includes(' ' + w + ' ') || t.includes(' ' + w + 's ') || t.includes(' ' + w + 'x '); };
    const sing = (w) => w.replace(/(s|x)$/, '');
    const ws = words.map((w) => (KEY_GROUPS[w] || !KEY_GROUPS[sing(w)] ? w : sing(w))).map((w) => (has(w, w) ? w : w));
    const grp = []; ws.forEach((w) => (KEY_GROUPS[w] || KEY_GROUPS[sing(w)] || []).forEach((id) => { if (!grp.includes(id)) grp.push(id); }));
    const out = [];
    ALL.filter((e) => !e.plus).forEach((e) => {
      const base = [e.label].concat(SYN[e.id] || [], e.syn || []).join(' ');
      const precs = (PRECISIONS[e.id] || e.precisions || []).filter((p) => ws.every((w) => has(p, w) || has(p, sing(w))));
      const inGrp = grp.indexOf(e.id);
      const label = ws.every((w) => has(e.label, w) || has(e.label, sing(w)));
      const direct = ws.every((w) => has(base, w) || has(base, sing(w)));
      if (inGrp >= 0 || direct || precs.length) out.push({ e, direct: direct || inGrp >= 0, precs, rank: label && ws.length > 1 ? 200 : inGrp >= 0 ? 100 - inGrp : label ? 50 : direct ? 40 : 0 });
    });
    return out.sort((a, b) => (b.rank - a.rank) || (b.precs.length - a.precs.length)).slice(0, 10);
  }
  function multiSheet(raw, cands) {
    hideSit();
    const pick = new Map(); // id -> Set(précisions)
    const bar = document.createElement('div'); bar.className = 'sitbar msheet';
    const draw = () => {
      bar.innerHTML = `<div class="row between"><div class="small" style="font-weight:700">« ${esc(raw)} » : coche ce qui s'applique</div><button class="icon-btn" id="sitx" aria-label="Fermer" style="width:40px;height:40px">✕</button></div>
      <div class="mlist">${cands.map(({ e, precs }) => { const on = pick.has(e.id), ps = pick.get(e.id) || new Set(); const all = PRECISIONS[e.id] || e.precisions || [];
        const order = precs.concat(all.filter((p) => !precs.includes(p)));
        return `<div class="mrow ${on ? 'on' : ''}"><button class="mhead" data-me="${e.id}"><span class="box">${on ? '✓' : ''}</span><span>${esc(e.label)}</span>${e.liens.length ? `<i style="background:${COLORS[e.liens[0][0].split('-')[0]]}">${cd(e.liens[0][0])}</i>` : ''}</button>
          ${order.length ? `<div class="mprec">${order.map((p) => `<button data-mp="${e.id}|${esc(p)}" aria-pressed="${ps.has(p)}" class="${precs.includes(p) ? 'match' : ''}">${esc(p)}</button>`).join('')}</div>` : ''}</div>`; }).join('')}</div>
      <div class="row" style="gap:8px"><button class="btn btn-light" id="mcancel" style="min-height:48px">Annuler</button><button class="btn btn-primary" id="mok" style="min-height:48px" ${pick.size ? '' : 'disabled'}>Valider${pick.size ? ' (' + [...pick.values()].reduce((t, ps) => t + Math.max(1, ps.size), 0) + ')' : ''}</button></div>`;
      bar.querySelector('#sitx').onclick = hideSit; bar.querySelector('#mcancel').onclick = hideSit;
      bar.querySelectorAll('[data-me]').forEach((x) => { x.onclick = () => { const id = x.dataset.me; if (pick.has(id)) pick.delete(id); else pick.set(id, new Set()); draw(); }; });
      bar.querySelectorAll('[data-mp]').forEach((x) => { x.onclick = () => { const [id, p] = x.dataset.mp.split('|'); const ps = pick.get(id) || new Set(); if (ps.has(p)) ps.delete(p); else ps.add(p); pick.set(id, ps); draw(); }; });
      bar.querySelector('#mok').onclick = () => {
        const l = L(); let n = 0;
        pick.forEach((ps, id) => { const sits = ps.size ? [...ps] : [null]; sits.forEach((sit) => { const e = ERR_BY[id], k = isActive(e) ? 'err' : 'off', b = bag(k); b[id] = (b[id] || 0) + 1; const entry = { id, kind: k, voice: true }; if (sit) entry.sit = sit; l.log.push(entry); if (l.feed) feed({ kind: k, id, sit }); bumpFreq(id); n++; }); });
        save(); hideSit(); if (navigator.vibrate) navigator.vibrate(35); toast(`+${n} erreur${n > 1 ? 's' : ''}`); vLecon();
      };
    };
    draw(); document.body.appendChild(bar); document.body.classList.add('has-sit');
  }
  function handleVoiceFree(raw) {
    const l = L(); ensure();
    const r = parseVoice(raw, true);
    if (r.learned) { recordVoice(r.learned, 'err', r.txt); return; }
    // un ou deux mots seulement : on propose toutes les erreurs concernées
    const words = r.txt.split(' ').filter((w) => w.length > 2 && !STOPW.has(w) && !EXTRA_STOP.has(w));
    if (words.length && words.length <= 2 && r.txt.split(' ').length <= 3) { const c = familyCands(words); if (c.length > 0) return multiSheet(raw, c); }
    const [a, b] = r.ranked, got = [];
    if (a && a.s >= 1.5 && (!b || a.s - b.s >= .5 || b.s >= 2)) {
      got.push(a.e);
      // deuxième erreur dans la même phrase (« angle mort et clignotant »)
      if (b && b.s >= 2 && b.e.id !== a.e.id && objOf(b.e) !== null && / (et|puis|aussi|plus|ni) /.test(' ' + r.txt + ' ') && !(a.e.id === 'vite' || b.e.id === 'vite')) got.push(b.e);
    }
    if (got.length) {
      got.forEach((e, i) => recordVoice(e, 'err', r.txt, i < got.length - 1));
      if (got.length > 1) toast('🎙 ' + got.map((e) => '+1 ' + e.label).join(' · '));
      return;
    }
    // pas assez sûr : on garde les erreurs les plus proches, plus celles de la compétence évoquée (« giratoire », « créneau »…)
    const cands = r.ranked.slice(0, 4).map((x) => x.e.id);
    matchThemes(r.txt).slice(0, 2).forEach((x) => x.t.obj.forEach((o) => ALL.forEach((e) => { if (objOf(e) === o && !e.plus && !e.inter && !cands.includes(e.id) && cands.length < 6) cands.push(e.id); })));
    if (cands.length) { l.pending.push({ raw, type: 'err', txt: r.txt, cands }); save(); toast('🎙 À trier en fin de leçon'); if (navigator.vibrate) navigator.vibrate([15, 30, 15]); return vLecon(); }
    l.notes.push(raw); save(); toast('🎙 Pas reconnu : gardé en note'); vLecon();
  }
  function recordTheme(t, kind) {
    const l = L(); ensure(); const x = (l.themes[t.id] = l.themes[t.id] || {}); x.kind = kind; save();
    toast(`🎙 ${kind} ${t.label}`); if (location.hash === '#travail') vTravail(); else vLecon();
  }
  function addNote(raw) { const l = L(); l.notes = l.notes || []; l.notes.push(raw); save(); toast('🎙 Gardé en note : ' + raw); }
  function handleVoice(raw) {
    if (!L() || !raw) return;
    if (micMode() && location.hash !== '#travail') return handleVoiceFree(raw);
    const r = parseVoice(raw);
    if (r.type === 'theme') {
      const [a, b] = r.ranked;
      if (a && a.s >= 1.2 && (!b || b.s < a.s * .8)) return recordTheme(a.t, r.kind);
      return voiceSheet(raw, r);
    }
    if (r.learned) return recordVoice(r.learned, r.type, r.txt);
    const [a, b] = r.ranked;
    if (a && a.s >= 2 && (!b || a.s - b.s >= 1.2)) return recordVoice(a.e, r.type, r.txt);
    voiceSheet(raw, r);
  }
  // Pas compris : on propose les erreurs les plus proches, puis celles des compétences du jour
  function voiceSheet(raw, r) {
    hideSit();
    const l = L(); let cands, title;
    if (r.type === 'theme') {
      cands = r.ranked.slice(0, 5).map((x) => ({ id: x.t.id, lab: x.t.label, code: x.t.obj && x.t.obj[0] }));
      if (!cands.length) cands = THEMES.filter((t) => t.obj.some((o) => l.worked.includes(o) || l.today.includes(o))).slice(0, 6).map((t) => ({ id: t.id, lab: t.label, code: t.obj[0] }));
      title = 'Quel thème ?';
    } else {
      const seen = new Set(); cands = [];
      const push = (e) => { if (e && !seen.has(e.id) && (r.type !== 'ok' || e.bien)) { seen.add(e.id); cands.push({ id: e.id, lab: r.type === 'ok' ? e.bien : e.label, code: e.liens.length ? e.liens[0][0] : '' }); } };
      r.ranked.slice(0, 4).forEach((x) => push(x.e));
      bigList().forEach((e) => { if (cands.length < 7) push(e); });
      title = r.ranked.length ? 'Tu voulais dire ?' : 'Pas compris. Compétences du jour :';
    }
    const bar = document.createElement('div'); bar.className = 'sitbar';
    bar.innerHTML = `<div class="row between"><div class="small" style="font-weight:700">${esc(title)} <span class="muted" style="font-weight:400">« ${esc(raw)} »</span></div><button class="icon-btn" id="sitx" aria-label="Fermer" style="width:40px;height:40px">✕</button></div>
      <div class="vcands">${cands.map((c) => `<button data-v="${c.id}"><span>${esc(c.lab)}</span>${c.code ? `<i style="background:${COLORS[c.code.split('-')[0]] || '#5A5F6B'}">${cd(c.code)}</i>` : ''}</button>`).join('')}</div>
      <button class="btn btn-light" id="vnote" style="min-height:44px">Garder en note libre</button>`;
    document.body.appendChild(bar); document.body.classList.add('has-sit');
    bar.querySelector('#sitx').addEventListener('click', hideSit);
    bar.querySelector('#vnote').addEventListener('click', () => { hideSit(); addNote(raw); });
    bar.querySelectorAll('[data-v]').forEach((x) => x.addEventListener('click', () => {
      hideSit(); const id = x.dataset.v;
      if (r.type === 'theme') return recordTheme(TH_BY[id], r.kind);
      if (r.txt && r.txt.split(' ').length <= 6) { S.vl = S.vl || {}; S.vl[r.txt] = id; } // retenu pour la prochaine fois
      recordVoice(ERR_BY[id], r.type, r.txt);
    }));
  }
  // Bouton micro : appui maintenu pour parler
  let rec = null, heard = '', live = null;
  function attachMic(m) {
    const start = (ev) => {
      ev.preventDefault(); if (rec) return; heard = '';
      try { rec = new SR(); } catch (x) { toast('Dictée indisponible'); return; }
      rec.lang = 'fr-FR'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
      rec.onresult = (e2) => { heard = Array.from(e2.results).map((x) => x[0].transcript).join(' '); if (live) live.textContent = heard || '…'; };
      rec.onerror = (e2) => { if (e2.error === 'not-allowed' || e2.error === 'service-not-allowed') toast('Micro refusé : autorise-le dans Chrome'); else if (e2.error === 'network') toast('Dictée : pas de réseau'); };
      rec.onend = () => { m.classList.remove('on'); if (live) { live.remove(); live = null; } rec = null; const t = heard.trim(); if (t) handleVoice(t); };
      try { rec.start(); } catch (x) { rec = null; return; }
      m.classList.add('on'); if (navigator.vibrate) navigator.vibrate(15);
      live = document.createElement('div'); live.className = 'vlive'; live.textContent = 'J\'écoute…'; document.body.appendChild(live);
    };
    const stop = () => { if (rec) setTimeout(() => { try { rec.stop(); } catch (x) { /* */ } }, 350); };
    m.addEventListener('pointerdown', start); m.addEventListener('pointerup', stop); m.addEventListener('pointercancel', stop); m.addEventListener('pointerleave', stop);
    m.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function micUI() {
    let m = document.getElementById('mic');
    const h = location.hash.replace('#', '');
    const show = false && micMode() && L() && (h === 'travail' || (['lecon', ''].includes(h) && !document.getElementById('bigmic')));
    if (!show) { if (m) m.remove(); return; }
    if (m) return;
    m = document.createElement('button'); m.id = 'mic'; m.setAttribute('aria-label', 'Dicter (appui maintenu)');
    m.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
    document.body.appendChild(m); attachMic(m);
  }

  // ---------- Navigation ----------
  function go(h) { if (location.hash === h) route(); else location.hash = h; }
  window.addEventListener('hashchange', route);
  function route() {
    hideSit();
    const h = location.hash.replace('#', '');
    setTimeout(micUI, 0);
    if (h === 'perso') return vPerso();
    if (h === 'fiches') return vFiches();
    if (micMode() && h !== 'setup') {
      if (!L()) { S.lesson = newAuto(); save(); }
      else if (!L().auto && !L().log.length && !Object.keys(L().themes || {}).length) { L().auto = true; save(); }
    }
    if (!L() || h === 'setup') return vSetup();
    ensure();
    if (h === 'bilan') return vBilan();
    if (h === 'travail') return vTravail();
    vLecon();
  }
  let keepScroll = false;
  function render(html) { const y = window.scrollY; $app.innerHTML = html; window.scrollTo(0, keepScroll ? y : 0); keepScroll = false; }
  const back = (to) => `<a class="icon-btn" href="${to}" aria-label="Retour"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></a>`;

  // ---------- Écran : préparer la leçon ----------
  let draft = null;
  function vSetup() {
    keepScroll = !!draft;
    const cur = L();
    if (!draft) draft = { initials: cur ? cur.initials : '', worked: cur ? cur.worked.slice() : [], today: cur ? cur.today.slice() : [], mode: cur && cur.worked.length ? 'one' : 'upto', info: '' };
    const d = draft;
    if (!d.open) { const hi = d.worked.length ? OBJ_BY[d.worked.slice().sort((x, y) => OBJ_BY[y].idx - OBJ_BY[x].idx)[0]].comp : 'C1'; d.open = { [hi]: true }; }
    const grid = Object.keys(REF).map((c) => {
      const list = OBJ.filter((o) => o.comp === c), n = list.filter((o) => d.worked.includes(o.id)).length;
      return `<section class="comp" style="--cc:${COLORS[c]}">
        <button class="comphead" data-c="${c}" aria-expanded="${!!d.open[c]}"><span class="cbadge">${c}</span><span class="ctitle">${esc(REF[c].titre)}</span><span class="ccount">${n}/${list.length}</span></button>
        ${d.open[c] ? `<div class="objlines">${list.map((o) => `<button class="objline ${d.worked.includes(o.id) ? 'on' : ''}" data-o="${o.id}" aria-pressed="${d.worked.includes(o.id)}"><span class="box" aria-hidden="true">${d.worked.includes(o.id) ? '✓' : ''}</span><span class="otxt"><b>${o.n}.</b> ${esc(o.titre)}</span></button>`).join('')}</div>` : ''}
      </section>`;
    }).join('');
    const objChecks = Object.keys(REF).map((c) => `<div class="sect" style="margin:10px 0 0">${c}</div>${OBJ.filter((o) => o.comp === c).map((o) => `<label><input type="checkbox" value="${o.id}" ${d.today.includes(o.id) ? 'checked' : ''}><span><b>${cd(o.id)}</b> ${esc(o.titre)}</span></label>`).join('')}`).join('');
    render(`
      <div class="row between"><div class="brand">Relevé de leçon</div>${cur ? '<a class="pill" href="#lecon">Reprendre</a>' : ''}</div>
      <div class="field"><label for="ini">Élève (initiales, facultatif)</label><input id="ini" class="input" maxlength="5" autocomplete="off" value="${esc(d.initials)}" placeholder="ex. AC"></div>
      <div class="card stack" style="gap:10px">
        <div class="row between"><b>Objectifs déjà travaillés</b><span class="small muted">${d.worked.length} / ${OBJ.length}</span></div>
        <div class="seg" role="group" aria-label="Mode de sélection">
          <button data-m="upto" aria-pressed="${d.mode === 'upto'}">Jusqu'à…</button><button data-m="one" aria-pressed="${d.mode === 'one'}">Un par un</button></div>
        <div class="small muted">${d.mode === 'upto' ? 'Touche le dernier objectif travaillé : tout ce qui précède est coché, la suite décochée.' : 'Touche un objectif pour l\'ajouter ou l\'enlever.'}</div>
        ${grid}
        <div class="small" style="min-height:36px;color:var(--ink2)">${esc(d.info)}</div>
        <div class="row"><button class="btn btn-light" id="all" style="min-height:44px;font-size:14px">Tout</button><button class="btn btn-light" id="none" style="min-height:44px;font-size:14px">Rien</button></div>
      </div>
      <details class="card" ${d.today.length ? 'open' : ''}><summary>Leçon ciblée (facultatif)</summary>
        <span class="small muted">Jusqu'à ${MAX_DU_JOUR} objectifs du jour : leurs erreurs passent en gros boutons et sont actives même s'ils ne sont pas cochés plus haut.</span>
        <div class="objlist" id="today">${objChecks}</div></details>
      <div class="card stack" style="gap:4px">
        <div class="switch"><label for="hide" style="font-weight:700">Masquer les erreurs non travaillées</label><input type="checkbox" id="hide" ${S.hide ? 'checked' : ''}></div>
        <div class="switch"><label for="sit" style="font-weight:700">Proposer une précision après une erreur</label><input type="checkbox" id="sit" ${S.sit ? 'checked' : ''}></div>
        <div class="switch"><label for="sitd" style="font-weight:700">Temps pour choisir la précision</label><select id="sitd" class="input" style="width:auto;min-height:44px">${[[15, '15 s'], [30, '30 s'], [60, '1 min'], [0, 'Jusqu\'à fermeture']].map(([v, t]) => `<option value="${v}" ${(S.sitDur ?? 30) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="switch"><label for="voice" style="font-weight:700">Mode micro<span class="small muted" style="display:block;font-weight:400">${SR ? 'Gros bouton micro pendant la leçon : appui maintenu, tu parles à l\'élève, l\'appli reconnaît l\'erreur et la compétence. La reconnaissance de Chrome passe par les serveurs de Google.' : 'Non disponible sur ce navigateur : utilise Chrome.'}</span></label><input type="checkbox" id="voice" ${micMode() ? 'checked' : ''} ${SR ? '' : 'disabled'}></div>
        <a class="pill" href="#perso" style="justify-content:space-between;margin-top:6px">Mes erreurs personnalisées (${S.custom.length}) <span aria-hidden="true">›</span></a>
        <a class="pill" href="#fiches" style="justify-content:space-between;margin-top:6px">▶ Fiches explicatives (${Object.keys(FICHES).length}) <span aria-hidden="true">›</span></a>
      </div>
      <div class="spacer stack">
        ${cur ? '<button class="btn btn-primary" id="keep">Appliquer et reprendre la leçon</button>' : ''}
        <button class="btn ${cur ? 'btn-light' : 'btn-primary'}" id="go" ${d.worked.length || d.today.length ? '' : 'disabled'}>${cur ? 'Nouvelle leçon (remise à zéro)' : 'Commencer la leçon'}</button>
        ${d.worked.length || d.today.length ? '' : '<div class="small muted" style="text-align:center">Coche au moins un objectif travaillé.</div>'}
      </div>
      <p class="footer">Rien n'est envoyé ni conservé après la remise à zéro. · <a href="mentions-legales.html">Mentions légales</a></p>`);
    const sync = () => { d.initials = $app.querySelector('#ini').value.trim().toUpperCase(); d.today = [...$app.querySelectorAll('#today input')].filter((b) => b.checked).map((b) => b.value); };
    $app.querySelector('#ini').addEventListener('input', sync);
    $app.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { sync(); d.mode = b.dataset.m; vSetup(); }));
    $app.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { sync(); d.open[b.dataset.c] = !d.open[b.dataset.c]; vSetup(); }));
    $app.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => {
      sync(); const o = OBJ_BY[b.dataset.o];
      if (d.mode === 'upto') { d.worked = OBJ.filter((x) => x.idx <= o.idx).map((x) => x.id); d.mode = 'one'; d.info = `Coché jusqu'à ${cd(o.id)}. Ajuste au besoin.`; }
      else if (d.worked.includes(o.id)) { d.worked = d.worked.filter((x) => x !== o.id); d.info = `Retiré : ${cd(o.id)}`; }
      else { d.worked.push(o.id); d.info = `Ajouté : ${cd(o.id)}`; }
      vSetup();
    }));
    $app.querySelector('#all').addEventListener('click', () => { sync(); d.worked = OBJ.map((x) => x.id); d.info = 'Tout le programme est coché (fin de formation).'; vSetup(); });
    $app.querySelector('#none').addEventListener('click', () => { sync(); d.worked = []; d.mode = 'upto'; d.info = ''; vSetup(); });
    const boxes = () => [...$app.querySelectorAll('#today input')];
    const limit = () => { const n = boxes().filter((b) => b.checked).length; boxes().forEach((b) => { b.disabled = !b.checked && n >= MAX_DU_JOUR; }); };
    boxes().forEach((b) => b.addEventListener('change', () => { limit(); sync(); const g = $app.querySelector('#go'); if (g) g.disabled = !(d.worked.length || d.today.length); }));
    limit();
    $app.querySelector('#hide').addEventListener('change', (e) => { S.hide = e.target.checked; save(); });
    $app.querySelector('#sit').addEventListener('change', (e) => { S.sit = e.target.checked; save(); });
    $app.querySelector('#sitd').addEventListener('change', (e) => { S.sitDur = parseInt(e.target.value, 10); save(); });
    $app.querySelector('#voice').addEventListener('change', (e) => { S.voice = e.target.checked; save(); toast(S.voice ? 'Mode micro activé' : 'Mode micro désactivé : boutons seulement'); });
    $app.querySelector('#go').addEventListener('click', () => {
      sync();
      if (cur && cur.log.length && !confirm('Remettre tous les compteurs à zéro ?')) return;
      S.lesson = { initials: d.initials, worked: d.worked.slice(), today: d.today.slice(), counts: {}, ok: {}, off: {}, log: [], start: Date.now() };
      save(); draft = null; go('#lecon');
    });
    const keep = $app.querySelector('#keep');
    if (keep) keep.addEventListener('click', () => { sync(); Object.assign(S.lesson, { initials: d.initials, worked: d.worked.slice(), today: d.today.slice() }); save(); draft = null; go('#lecon'); });
  }

  // ---------- Écran : erreurs personnalisées ----------
  function vFiches() {
    const items = Object.values(FICHES).map((f) => `<div class="card stack" style="gap:8px">
        <div><div class="small muted" style="font-weight:700">${esc(f.code || '')}</div><h2 style="font-size:20px">${esc(f.titre)}</h2></div>
        ${(f.parts || [['Ouvrir la fiche', '']]).map(([t, h]) => `<a class="pill" href="${toolUrl(f.url + h)}" style="justify-content:space-between">▶ ${esc(t)} <span aria-hidden="true">›</span></a>`).join('')}
        <button class="btn btn-light" data-share="${ficheUrl(f)}">Copier le lien pour l'élève</button></div>`).join('');
    render(`<div class="row">${back('#setup')}<h1 style="font-size:26px;font-weight:800">Fiches explicatives</h1></div>
      <p class="muted" style="margin:0">À montrer en leçon ou à envoyer à l'élève pour réviser. Elles s'ouvrent aussi avec le bouton ▶ pendant la leçon.</p>
      <button class="btn btn-light" data-share="${FICHES_LISTE}">Copier le lien de toutes les fiches</button>
      ${items}`);
    $app.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', () => { navigator.clipboard && navigator.clipboard.writeText(b.dataset.share).then(() => toast('Lien copié'), () => toast(b.dataset.share)); }));
  }
  function vPerso() {
    const opts = Object.keys(REF).map((c) => `<optgroup label="${c}">${OBJ.filter((o) => o.comp === c).map((o) => `<option value="${o.id}">${cd(o.id)} · ${esc(o.titre)}</option>`).join('')}</optgroup>`).join('');
    const gopts = Object.entries(GRILLE).filter(([k]) => !['bonus'].includes(k)).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
    render(`<div class="row">${back('#setup')}<h1 style="font-size:24px;font-weight:800">Mes erreurs</h1></div>
      <div class="small muted">Elles s'ajoutent à la liste, sont rattachées à l'objectif choisi et restent enregistrées sur ce téléphone.</div>
      ${S.custom.length ? `<div class="list">${S.custom.map((e) => `<div class="row-tap" style="cursor:default"><span class="lab">${esc(e.label)}<span class="ref">${cd(e.liens[0][0])} · ${esc(GRILLE[e.grille])}${e.bien ? ' · ✓ ' + esc(e.bien) : ''}</span></span><button class="icon-btn" data-del="${e.id}" aria-label="Supprimer ${esc(e.label)}">✕</button></div>`).join('')}</div>` : ''}
      <div class="card stack">
        <b>Ajouter une erreur</b>
        <div class="field"><label for="pl">Intitulé de l'erreur</label><input id="pl" class="input" maxlength="40" placeholder="ex. Frein à main oublié"></div>
        <div class="field"><label for="pb">Intitulé de la réussite (facultatif)</label><input id="pb" class="input" maxlength="40" placeholder="ex. Frein à main desserré"></div>
        <div class="field"><label for="pp">Précisions proposées (facultatif, séparées par des virgules)</label><input id="pp" class="input" maxlength="200" placeholder="ex. Démarrage, Stationnement en côte"></div>
        <div class="field"><label for="po">Objectif du livret</label><select id="po" class="input">${opts}</select></div>
        <div class="field"><label for="pg">Case de la grille</label><select id="pg" class="input">${gopts}</select></div>
        <div class="check"><input type="checkbox" id="pe"><label for="pe" style="font-weight:400">Éliminatoire à l'examen</label></div>
        <button class="btn btn-primary" id="add">Ajouter</button>
      </div>`);
    $app.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      if (!confirm('Supprimer cette erreur ?')) return;
      S.custom = S.custom.filter((e) => e.id !== b.dataset.del); save(); rebuild(); vPerso();
    }));
    $app.querySelector('#add').addEventListener('click', () => {
      const label = $app.querySelector('#pl').value.trim(); if (!label) { $app.querySelector('#pl').focus(); return; }
      const bien = $app.querySelector('#pb').value.trim();
      const e = { id: 'u' + Date.now(), label, liens: [[$app.querySelector('#po').value, 0]], grille: $app.querySelector('#pg').value, custom: true };
      if (bien) e.bien = bien; if ($app.querySelector('#pe').checked) e.elim = true;
      const pr = $app.querySelector('#pp').value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12); if (pr.length) e.precisions = pr;
      S.custom.push(e); save(); rebuild(); toast('Erreur ajoutée'); vPerso();
    });
  }

  // ---------- Écran : leçon en cours ----------
  let cmtDraft = '';
  let eSearch = '';
  const feedItems = () => { const l = L(); return l.feed && l.feed.length ? l.feed.filter((x) => x.kind === 'exp' || ERR_BY[x.id]) : l.log.filter((x) => ERR_BY[x.id]); };
  // Mode micro : gros boutons rangés par famille d'erreurs
  const FAMILLES = [
    ['Commandes', ['volant', 'calage', 'embray', 'rapport', 'accel', 'frein', 'arret', 'cote']],
    ['Regard et contrôles', ['angle', 'retro', 'cligno', 'regard']],
    ['Placement et allure', ['placement', 'vite', 'lent', 'tourner', 'giratoire', 'distance', 'lateral', 'stationne', 'obstacle']],
    ['Priorités et signalisation', ['prio', 'cedez', 'stop', 'feu', 'panneau', 'indice', 'ligne']],
    ['Manœuvres et installation', ['creneau', 'epi', 'bataille', 'mar', 'inst']]
  ];
  // bouton « Autre erreur… » : les erreurs qui n'ont pas de gros bouton
  function otherSheet() {
    hideSit();
    const inBig = new Set(FAMILLES.flatMap((f) => f[1]));
    const list = ALL.filter((e) => !inBig.has(e.id) && !e.inter && !e.plus).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
    const bar = document.createElement('div'); bar.className = 'sitbar';
    bar.innerHTML = `<div class="row between"><div class="small" style="font-weight:700">Autre erreur</div><button class="icon-btn" id="sitx" aria-label="Fermer" style="width:40px;height:40px">✕</button></div>
      <div class="vcands">${list.map((e) => `<button data-o="${e.id}"><span>${esc(e.label)}</span>${e.liens.length ? `<i style="background:${COLORS[e.liens[0][0].split('-')[0]]}">${cd(e.liens[0][0])}</i>` : ''}</button>`).join('')}</div>`;
    document.body.appendChild(bar); document.body.classList.add('has-sit');
    bar.querySelector('#sitx').addEventListener('click', hideSit);
    bar.querySelectorAll('[data-o]').forEach((x) => x.addEventListener('click', () => { hideSit(); count(x.dataset.o, 'err'); }));
  }
  // erreurs de la leçon regroupées (la plus récente en haut), pour les retirer une par une
  function errAgg() {
    const l = L(), m = new Map();
    l.log.forEach((x, i) => { const e = ERR_BY[x.id]; if (!e || x.kind === 'ok') return; const r = m.get(x.id) || { e, n: 0, first: i }; r.n++; m.set(x.id, r); });
    return [...m.values()].sort((a, b) => b.first - a.first);
  }
  function removeOne(id) {
    const l = L(); let i = -1; for (let k = l.log.length - 1; k >= 0; k--) if (l.log[k].id === id && l.log[k].kind !== 'ok') { i = k; break; }
    if (i < 0) return;
    const x = l.log.splice(i, 1)[0], b = bag(x.kind); b[id] = Math.max(0, (b[id] || 0) - 1); if (!b[id]) delete b[id];
    if (l.feed) for (let k = l.feed.length - 1; k >= 0; k--) if (l.feed[k].id === id) { l.feed.splice(k, 1); break; }
    save(); hideSit(); if (navigator.vibrate) navigator.vibrate(15); toast('−1 ' + ERR_BY[id].label); vLecon();
  }
  function vLecon(hitId, hitKind) {
    const l = L(); if (!l) return vSetup();
    keepScroll = !!$app.querySelector('.big');
    const total = Object.values(l.counts).reduce((a, b) => a + b, 0);
    const totalOk = Object.values(l.ok).reduce((a, b) => a + b, 0);
    const big = L() && L().auto ? FAMILLES.flatMap((f) => f[1]).map((id) => ERR_BY[id]).filter(Boolean) : bigList();
    const last = l.log[l.log.length - 1];
    const lastTxt = last ? (last.kind === 'ok' ? '✓ ' + ERR_BY[last.id].bien : ERR_BY[last.id].label) + (last.sit ? ' · ' + last.sit : '') : '';
    const okBtn = (e, cls) => e.bien && !l.auto ? `<button class="${cls}" data-ok="${e.id}" aria-label="Bien : ${esc(e.bien)}"><span aria-hidden="true">✓</span><b>${l.ok[e.id] || 0}</b></button>` : '';
    const tile = (e) => {
      const n = l.counts[e.id] || 0, cc = e.liens.length ? COLORS[e.liens[0][0].split('-')[0]] : '#5A5F6B';
      return `<div class="tile2 ${e.elim ? 'elim' : ''} ${n ? 'has' : ''} ${hitId === e.id ? 'hit-' + hitKind : ''}" style="--cc:${cc}" data-q="${esc(norm(e.label + ' ' + (SYN[e.id] || []).join(' ')))}">
        <button class="tap-err" data-id="${e.id}"><span class="lab">${esc(e.label)}</span><span class="foot"><span class="ref">${esc(e.liens.length ? cd(e.liens[0][0]) : (e.elim ? 'Éliminatoire' : 'Hors grille'))}</span><span class="cnt ${n ? '' : 'zero'}">${n}</span></span></button>
        ${okBtn(e, 'tap-ok')}</div>`;
    };
    const groups = {};
    ALL.forEach((e) => { if (big.includes(e) || e.inter) return; const k = e.plus ? 'bonus' : e.grille; (groups[k] = groups[k] || []).push(e); });
    const rows = Object.keys(GRILLE).filter((k) => groups[k]).map((k) => {
      const items = groups[k].filter((e) => isActive(e) || !S.hide || l.off[e.id]);
      if (!items.length) return '';
      return `<div class="sect">${esc(GRILLE[k])}</div><div class="list">${items.map((e) => {
        const act = isActive(e), n = act ? (l.counts[e.id] || 0) : (l.off[e.id] || 0);
        return `<div class="row2 ${act ? '' : 'off'} ${!act && n ? 'hasoff' : ''}"><button class="row-tap" data-id="${e.id}" ${act ? '' : 'data-off="1"'}><span class="lab">${e.elim ? '⚠ ' : ''}${e.plus ? '✚ ' : ''}${esc(e.label)}<span class="ref">${esc(e.liens.length ? cd(e.liens[0][0]) : '')}${act ? '' : ' · non travaillé · appui long'}</span></span><span class="cnt ${n ? '' : 'zero'}">${n}</span></button>${ficheOf(e.id) ? playBtn(e.id).replace('class="play"', 'class="play row-play"') : ''}${act && !e.plus ? okBtn(e, 'row-ok') : ''}</div>`;
      }).join('')}</div>`;
    }).join('');
    render(`
      <div class="bar-top">${l.auto ? `<a class="icon-btn" href="#setup" aria-label="Réglages"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></a>` : `<a class="pill" href="#setup">${l.initials ? esc(l.initials) + ' · ' : ''}${l.worked.length} obj.${l.today.length ? ' · ciblée' : ''}</a>`}
        <span class="total" aria-label="${total} erreurs, ${totalOk} réussites"><span style="color:var(--orange-d)">✗${total}</span>${l.auto ? '' : ` <span style="color:var(--blue-d)">✓${totalOk}</span>`}</span>
        <a class="btn btn-dark" href="#bilan" style="width:auto;min-height:44px;padding:0 16px;font-size:15px">Bilan</a></div>
      ${l.auto ? '' : tabs('lecon')}
      ${l.auto ? `<div class="modes"><button data-mode="exam" aria-pressed="${l.mode === 'exam'}">📝 Examen blanc</button><button data-mode="inter" aria-pressed="${l.mode === 'inter'}">📊 Bilan intermédiaire</button><button data-mode="final" aria-pressed="${l.mode === 'final'}">🏁 Bilan final</button></div>${l.mode ? `<div class="modeban">${l.mode === 'exam' ? 'Mode examen blanc : relève les erreurs comme d\'habitude, la grille sur 31 points se remplit dans le Bilan.' : l.mode === 'final' ? 'Mode bilan final : relève les erreurs, les lignes du bilan de compétences de Suivi Drive se remplissent dans le Bilan.' : 'Mode bilan intermédiaire : relève les erreurs, les 6 lignes de Suivi Drive se remplissent dans le Bilan.'}</div>` : ''}` : ''}
      ${micMode() ? `<div class="micbox"><div class="recent">${l.auto ? (() => { const agg = errAgg(); return agg.length ? `<div class="small muted" style="margin-bottom:-2px">${agg.reduce((t, r) => t + r.n, 0)} erreur${agg.reduce((t, r) => t + r.n, 0) > 1 ? 's' : ''} · touche une ligne pour +1 · ✕ retire 1</div>` + agg.map((r) => `<div class="rc err"><button class="rcinc" data-inc="${r.e.id}" aria-label="Encore une : ${esc(r.e.label)}">${esc(r.e.label)}</button><span class="row" style="gap:8px;flex-shrink:0">${objOf(r.e) ? `<i style="background:${COLORS[objOf(r.e).split('-')[0]]}">${cd(objOf(r.e))}</i>` : ''}<b class="rcn">×${r.n}</b><button class="rcx" data-rm="${r.e.id}" aria-label="Retirer une erreur ${esc(r.e.label)}">✕</button></span></div>`).join('') : ''; })() : feedItems().slice(-5).reverse().map((x) => `<div class="rc ${x.kind}"><span>${x.kind === 'ok' ? '✓ ' + esc(ERR_BY[x.id].bien) : esc(ERR_BY[x.id].label)}</span></div>`).join('')}
        ${l.auto ? `<form id="cmtf" class="cmtf"><input id="cmtin" class="input" autocomplete="off" placeholder="✎ Écrire un commentaire…" value="${esc(cmtDraft)}"><button class="btn btn-dark" type="submit">Ajouter</button></form>${(l.comments || []).length ? `<div class="small muted">${l.comments.length} commentaire${l.comments.length > 1 ? 's' : ''} écrit${l.comments.length > 1 ? 's' : ''} · dans le bilan</div>` : ''}` : ''}
        ${(l.pending || []).length ? `<div class="small" style="color:var(--orange-d);font-weight:700">${l.pending.length} remarque${l.pending.length > 1 ? 's' : ''} à trier dans le bilan</div>` : ''}</div></div>` : ''}
      ${l.auto && !feedItems().length ? '<button id="undo" hidden></button>' : `<div class="undo"><span>${l.auto ? 'Mal compris ? Annule le dernier.' : last ? 'Dernier : ' + esc(lastTxt) : 'Gauche : erreur · Droite : ✓ réussite'}</span><span class="row" style="gap:6px">${!l.auto && last && last.kind === 'err' && !ERR_BY[last.id].plus ? '<button id="sitbtn">Préciser</button>' : ''}<button id="undo" ${last || feedItems().length ? '' : 'disabled'}>Annuler</button></span></div>`}
      ${l.auto ? `<div class="fams">
        <div class="famnav"><input id="esearch" class="input" type="search" autocomplete="off" placeholder="🔍 Chercher une erreur…" value="${esc(eSearch)}"><div class="famchips">${['Fréquentes'].concat(FAMILLES.map((f) => f[0].split(' ')[0])).concat(['Interventions']).map((t, i) => `<button data-jump="fam${i}">${esc(t)}</button>`).join('')}</div></div>
        <div class="famsec" id="fam0"><div class="sect">Mes plus fréquentes</div><div class="big small">${topFreq(6).map(tile).join('')}</div></div>
        <div class="famsec" id="famq" hidden><div class="sect">Résultats</div><div class="big small">${ALL.filter((e) => !e.plus).map(tile).join('')}</div><div class="small muted" id="enone" hidden>Aucune erreur ne correspond.</div></div>
        ${FAMILLES.map(([t, ids], fi) => `<div class="famsec" id="fam${fi + 1}"><div class="sect">${esc(t)}</div><div class="big small">${ids.map((id) => ERR_BY[id]).filter(Boolean).map(tile).join('')}${t.startsWith('Manœuvres') ? '<div class="tile2 other"><button class="tap-err" id="otherbtn"><span class="lab">Autre erreur…</span><span class="foot"><span class="ref">Les erreurs plus rares</span></span></button></div>' : ''}</div></div>`).join('')}<div class="famsec" id="fam${FAMILLES.length + 1}"><div class="sect">Interventions</div><div class="big small">${ALL.filter((e) => e.inter).map(tile).join('')}</div></div></div>` : `<div class="big">${big.map(tile).join('')}${ALL.filter((e) => e.inter).map(tile).join('')}</div>`}
      <details ${S.openOthers ? 'open' : ''} id="others" ${l.auto ? 'hidden' : ''}><summary>Autres erreurs et points positifs</summary><div class="stack" style="gap:12px">${rows}</div></details>
      `);
    const bm = $app.querySelector('#bigmic'); if (bm) { attachMic(bm); const fm = document.getElementById('mic'); if (fm) fm.remove(); }
    $app.querySelectorAll('[data-rm]').forEach((x) => x.addEventListener('click', () => removeOne(x.dataset.rm)));
    $app.querySelectorAll('[data-inc]').forEach((x) => x.addEventListener('click', () => count(x.dataset.inc, 'err')));
    $app.querySelectorAll('[data-jump]').forEach((x) => x.addEventListener('click', () => { const t = document.getElementById(x.dataset.jump); if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - ($app.querySelector('.famnav').offsetHeight + 8), behavior: 'smooth' }); }));
    const es = $app.querySelector('#esearch');
    if (es) { const apply = () => { eSearch = es.value; const q = norm(es.value); const on = q.length > 0;
        $app.querySelectorAll('.famsec').forEach((d) => { d.hidden = d.id === 'famq' ? !on : on; });
        let shown = 0; $app.querySelectorAll('#famq .tile2').forEach((t) => { const ok = on && q.split(' ').every((w) => t.dataset.q.includes(w)); t.hidden = !ok; if (ok) shown++; });
        const no = $app.querySelector('#enone'); if (no) no.hidden = !on || shown > 0; };
      es.addEventListener('input', apply); apply(); }
    const ob = $app.querySelector('#otherbtn'); if (ob) ob.addEventListener('click', otherSheet);
    $app.querySelectorAll('[data-mode]').forEach((x) => x.addEventListener('click', () => { const m = x.dataset.mode; l.mode = l.mode === m ? null : m; l.recap = null; save(); toast(l.mode ? (m === 'exam' ? 'Mode examen blanc' : m === 'final' ? 'Mode bilan final' : 'Mode bilan intermédiaire') : 'Leçon normale'); vLecon(); }));
    const cf = $app.querySelector('#cmtf');
    if (cf) { const ci = cf.querySelector('#cmtin'); ci.addEventListener('input', () => { cmtDraft = ci.value; });
      cf.addEventListener('submit', (e) => { e.preventDefault(); const t = ci.value.trim(); if (!t) return; ensure(); l.comments.push(t); cmtDraft = ''; save(); toast('✎ Commentaire ajouté'); vLecon(); }); }
    const bt = $app.querySelector('#btns'); if (bt) bt.addEventListener('toggle', (e) => { S.openBtns = e.target.open; save(); });
    $app.querySelector('#undo').addEventListener('click', undo);
    const sb = $app.querySelector('#sitbtn'); if (sb) sb.addEventListener('click', () => askSituation(true));
    $app.querySelector('#others').addEventListener('toggle', (e) => { S.openOthers = e.target.open; save(); });
    $app.querySelectorAll('[data-ok]').forEach((b) => b.addEventListener('click', () => count(b.dataset.ok, 'ok')));
    $app.querySelectorAll('[data-id]').forEach((b) => {
      const id = b.dataset.id;
      if (!b.dataset.off) { b.addEventListener('click', () => count(id, 'err')); return; }
      let t = null, fired = false;
      const start = () => { fired = false; t = setTimeout(() => { fired = true; count(id, 'off'); }, 550); };
      const stop = () => clearTimeout(t);
      b.addEventListener('pointerdown', start); b.addEventListener('pointerup', stop); b.addEventListener('pointerleave', stop); b.addEventListener('pointercancel', stop);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      b.addEventListener('click', () => { if (!fired) toast('Non travaillé : appui long pour noter'); });
    });
  }

  // ---------- Écran : travaillé aujourd'hui ----------
  const themeText = (t, st) => {
    let txt = t.label;
    if (t.opts && st.opts) {
      const o = st.opts, parts = [];
      if (o.niveau) parts.push(o.niveau); if (o.sens) parts.push(o.sens); if (o.cote) parts.push(o.cote);
      if (parts.length) txt += ' ' + parts.join(' ');
      if (o.veh) txt += ', ' + o.veh;
    }
    if (st.how && st.how.length) txt += ' (' + st.how.join(', ') + ')';
    return txt;
  };
  function vTravail() {
    const l = L(); if (!l) return vSetup();
    keepScroll = !!$app.querySelector('.thg');
    S.openG = S.openG || { 0: true };
    const row = (t) => {
      const st = l.themes[t.id] || {}, on = !!st.kind, p = st.plus || 0;
      const opts = t.opts ? Object.entries(t.opts).map(([k, vals]) => `<div class="optrow"><span class="small muted">${esc(OPT_LABELS[k])}</span>${vals.map((v) => `<button data-opt="${t.id}|${k}|${esc(v)}" aria-pressed="${!!(st.opts && st.opts[k] === v)}">${esc(v)}</button>`).join('')}</div>`).join('') : '';
      return `<div class="th ${on ? 'on' : ''}">
        <div class="th-top"><span class="th-lab">${esc(t.label.replace(/^./, (c) => c.toUpperCase()))}</span>
          <span class="row" style="gap:4px">${playBtn(t.id)}${p ? `<button class="th-minus" data-minus="${t.id}" aria-label="Retirer un plus">−</button>` : ''}<button class="th-plus ${p ? 'has' : ''}" data-plus="${t.id}" aria-label="Point positif">${p ? '+'.repeat(Math.min(p, 5)) : '+'}</button></span></div>
        <div class="kinds">${KINDS.map((k) => `<button data-kind="${t.id}|${k}" aria-pressed="${st.kind === k}">${k}</button>`).join('')}</div>
        ${on ? `<div class="hows">${HOWS.map((h) => `<button data-how="${t.id}|${esc(h)}" aria-pressed="${!!(st.how && st.how.includes(h))}">${esc(h)}</button>`).join('')}</div>${opts}` : ''}
      </div>`;
    };
    const groups = THEME_GROUPS.map((g, i) => {
      const list = THEMES.filter((t) => t.g === i), n = list.filter((t) => l.themes[t.id]).length;
      return `<section class="thg"><button class="thg-head" data-g="${i}" aria-expanded="${!!S.openG[i]}"><span>${esc(g)}</span><span class="small muted">${n ? n + ' noté' + (n > 1 ? 's' : '') : ''}</span></button>${S.openG[i] ? `<div class="thg-list">${list.map(row).join('')}</div>` : ''}</section>`;
    }).join('');
    render(`
      <div class="bar-top"><a class="pill" href="#setup">${l.initials ? esc(l.initials) + ' · ' : ''}${l.worked.length} obj.</a><span class="total"></span>
        <a class="btn btn-dark" href="#bilan" style="width:auto;min-height:44px;padding:0 16px;font-size:15px">Bilan</a></div>
      ${tabs('travail')}
      <div class="small muted">Touche Vu, Revu, Continué ou Abordé, puis précise comment. Le « + » valorise un progrès.</div>
      <div class="stack" style="gap:10px">${groups}</div>`);
    const st = (id) => (l.themes[id] = l.themes[id] || {});
    const clean = (id) => { const x = l.themes[id]; if (x && !x.kind && !x.plus) delete l.themes[id]; };
    const done = () => { save(); vTravail(); };
    $app.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => { S.openG[b.dataset.g] = !S.openG[b.dataset.g]; done(); }));
    $app.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => { const [id, k] = b.dataset.kind.split('|'); const x = st(id); x.kind = x.kind === k ? null : k; clean(id); done(); }));
    $app.querySelectorAll('[data-how]').forEach((b) => b.addEventListener('click', () => { const [id, h] = b.dataset.how.split('|'); const x = st(id); x.how = x.how || []; x.how = x.how.includes(h) ? x.how.filter((y) => y !== h) : x.how.concat(h); done(); }));
    $app.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => { const [id, k, v] = b.dataset.opt.split('|'); const x = st(id); x.opts = x.opts || {}; x.opts[k] = x.opts[k] === v ? undefined : v; done(); }));
    $app.querySelectorAll('[data-plus]').forEach((b) => b.addEventListener('click', () => { const x = st(b.dataset.plus); x.plus = (x.plus || 0) + 1; if (navigator.vibrate) navigator.vibrate([20, 40, 20]); done(); }));
    $app.querySelectorAll('[data-minus]').forEach((b) => b.addEventListener('click', () => { const x = st(b.dataset.minus); x.plus = Math.max(0, (x.plus || 0) - 1); clean(b.dataset.minus); done(); }));
  }

  // ---------- Bilan ----------
  // sous-compétence visée : selon la précision si elle est connue, sinon le lien principal de l'erreur
  const savoirFor = (e, sit) => (sit && window.PREC_SAVOIR && PREC_SAVOIR[e.id] && PREC_SAVOIR[e.id][sit]) || e.liens[0] || null;
  const detail = (e, sit) => { const s = savoirFor(e, sit); return s ? `${cd(s[0])} · ${savoirTxt(s)}` : ''; };
  const lc = (t) => t.replace(/^./, (c) => c.toLowerCase());
  const uc = (t) => t.replace(/^./, (c) => c.toUpperCase());
  function sitText(id, kind) {
    const m = {}; L().log.filter((x) => x.id === id && x.kind === kind && x.sit).forEach((x) => { m[x.sit] = (m[x.sit] || 0) + 1; });
    const p = Object.entries(m).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${n} ${s.toLowerCase()}`);
    return p.length ? `dont ${p.join(', ')}` : '';
  }
  // erreurs regroupées par précision : « Angle mort oublié — changement de voie ×2 »
  function errLines(kind, filter) {
    const m = new Map();
    L().log.filter((x) => x.kind === kind && ERR_BY[x.id] && filter(ERR_BY[x.id])).forEach((x) => {
      const k = x.id + '|' + (x.sit || ''); m.set(k, (m.get(k) || 0) + 1);
    });
    return [...m.entries()].map(([k, n]) => { const [id, sit] = k.split('|'); return { e: ERR_BY[id], sit, n }; })
      .sort((a, b) => b.n - a.n || a.e.label.localeCompare(b.e.label))
      .map((r) => ({ ...r, txt: `${r.e.label}${r.sit ? ' — ' + lc(r.sit) : ''} ×${r.n}` }));
  }
  // compétences touchées pendant la leçon, avec leur niveau (coché, sinon retenu pour cet élève, sinon déduit)
  function evid(o) {
    const l = L(); let e = 0, k = 0;
    ALL.forEach((x) => { if (objOf(x) !== o) return; e += (l.counts[x.id] || 0) + (l.off[x.id] || 0); k += l.ok[x.id] || 0; });
    let x = (l.explained || {})[o] || 0; Object.keys(l.themes).forEach((id) => { const t = TH_BY[id]; if (t && l.themes[id].kind && t.obj.includes(o)) x = Math.max(x, 1); });
    return { e, k, x };
  }
  // niveau deviné d'après la leçon : expliqué sans réussite = abordé ; réussites nettement majoritaires = acquis ; sinon en cours
  const lastLevel = (o) => { const l = L(); return (l.initials && S.lv && S.lv[l.initials] && S.lv[l.initials][o]) || null; };
  function guessLevel(o) {
    const l = L(), v = evid(o), last = lastLevel(o);
    if (!l.auto && !(v.e || v.k || v.x)) return last || ((l.worked.includes(o) || l.today.includes(o)) ? 'En cours' : 'Non vu');
    // avec l'historique de l'élève (initiales) : un acquis reste acquis sauf grosse rechute, un en-cours réussi sans erreur passe acquis
    if (last === 'Acquis') return v.e >= 3 && v.e > v.k ? 'En cours' : 'Acquis';
    if ((last === 'En cours' || last === 'Abordé') && v.k >= 2 && v.e === 0) return 'Acquis';
    if (last === 'Abordé' && !v.x) return 'En cours';
    if (last === 'En cours' && !(v.k >= 2 && v.k >= 2 * v.e)) return 'En cours';
    if (v.k >= 3 && v.e === 0 && !v.x) return 'Acquis';
    if (v.x && v.k === 0) return 'Abordé';
    if (v.x && v.e === 0) return 'Abordé';
    return 'En cours';
  }
  function levelOf(o) { const l = L(); return l.levels[o] || guessLevel(o); }
  // garde les niveaux de la leçon pour cet élève (à la copie et à la remise à zéro)
  function rememberLevels() { const l = L(); if (!l || !l.initials) return; S.lv = S.lv || {}; const m = (S.lv[l.initials] = S.lv[l.initials] || {}); touched().forEach((o) => { const v = levelOf(o); if (v !== 'Non vu') m[o] = v; }); save(); }
  function touched() {
    const l = L(), set = new Set();
    l.log.forEach((x) => { const o = objOf(ERR_BY[x.id]); if (o) set.add(o); });
    Object.keys(l.themes).forEach((id) => { const t = TH_BY[id]; if (t && l.themes[id].kind) t.obj.forEach((o) => set.add(o)); });
    Object.keys(l.explained || {}).forEach((o) => set.add(o)); (l.added || []).forEach((o) => set.add(o));
    return [...set].filter((o) => OBJ_BY[o]).sort((a, b) => OBJ_BY[a].idx - OBJ_BY[b].idx);
  }
  function buildBilan() {
    const l = L();
    const ids = new Set(Object.keys(l.counts).concat(Object.keys(l.ok)));
    const rows = [...ids].map((id) => ({ e: ERR_BY[id], n: l.counts[id] || 0, ok: l.ok[id] || 0 })).filter((r) => r.e);
    const errs = rows.filter((r) => r.n && !r.e.plus && !r.e.elim && !r.e.inter).sort((a, b) => b.n - a.n || a.ok - b.ok);
    const plus = rows.filter((r) => r.n && r.e.plus);
    const strong = rows.filter((r) => r.ok && r.ok > r.n && !r.e.plus).sort((a, b) => (b.ok - b.n) - (a.ok - a.n));
    const worked = Object.keys(l.themes).map((id) => TH_BY[id]).filter((t) => t && l.themes[t.id].kind); // ordre de saisie = déroulé de la leçon
    const thPlus = THEMES.filter((t) => l.themes[t.id] && l.themes[t.id].plus);
    const eAll = errLines('err', (e) => !e.plus && !e.elim && !e.inter).concat(errLines('off', (e) => !e.plus && !e.elim && !e.inter));
    const byLv = (lv) => { const m = new Map(); eAll.filter((r) => levelOf(objOf(r.e)) === lv || (!objOf(r.e) && lv === 'En cours')).forEach((r) => { const k = r.e.id + '|' + (r.sit || ''); const p = m.get(k); if (p) { p.n += r.n; p.txt = p.txt.replace(/×\d+$/, '×' + p.n); } else m.set(k, { ...r }); }); return [...m.values()].sort((x, y) => y.n - x.n); };
    const cours = byLv('En cours'), rechute = byLv('Acquis'), decouv = byLv('Abordé'), nonvu = byLv('Non vu');
    const eLines = cours.concat(rechute);
    const iLines = errLines('err', (e) => e.inter);
    const elLines = errLines('err', (e) => e.elim && !e.inter);
    const later = nonvu;
    // aide « à cocher dans Suivi Drive »
    const check = touched().filter((o) => levelOf(o) !== 'Non vu').map((o) => [o, new Set([levelOf(o).toLowerCase()])]);
    return { l, errs, plus, strong, worked, thPlus, eLines, iLines, elLines, later, check, cours, rechute, decouv, nonvu, eAll };
  }
  function positives(b) {
    return b.thPlus.map((t) => `${lc(t.label)} ${'+'.repeat(b.l.themes[t.id].plus)}`)
      .concat(b.strong.map((r) => `${lc(r.e.bien)} ×${r.ok}`))
      .concat(b.plus.map((r) => lc(r.e.label)));
  }
  function plText(l) {
    const p = l.pl.map((id) => TH_BY[id] && TH_BY[id].label).filter(Boolean);
    return p.concat(l.plNote.trim() ? [l.plNote.trim()] : []).join(' / ');
  }
  // compétences à travailler, déduites des erreurs (les plus fréquentes d'abord)
  function byError(rows) {
    const m = new Map();
    rows.forEach((r) => { const x = m.get(r.e.id) || { e: r.e, n: 0, sits: new Map() }; x.n += r.n; if (r.sit) x.sits.set(r.sit, (x.sits.get(r.sit) || 0) + r.n); m.set(r.e.id, x); });
    return [...m.values()].sort((a, c) => c.n - a.n || a.e.label.localeCompare(c.e.label));
  }
  const xN = (n) => (n > 1 ? ' ×' + n : '');
  // compétence évoquée par un commentaire écrit (sans le compter comme erreur)
  function commentObj(c) {
    const txt = norm(c), r = parseVoice(c, true), [a, b] = r.ranked;
    if (a && a.s >= 1.5 && (!b || a.s - b.s >= .5) && objOf(a.e)) return objOf(a.e);
    const th = matchThemes(txt)[0]; return th && th.t.obj[0] ? th.t.obj[0] : null;
  }
  // sous-compétence évoquée par un commentaire écrit
  function commentSv(c) {
    const txt = norm(c), r = parseVoice(c, true), [a, b] = r.ranked;
    if (a && a.s >= 1.5 && (!b || a.s - b.s >= .5) && objOf(a.e)) return savoirFor(a.e, null);
    const th = matchThemes(txt)[0]; return th && th.t.obj[0] ? [th.t.obj[0], 1] : null;
  }
  function toWork(b) {
    const m = new Map();
    byError(b.eAll.concat(b.elLines)).forEach((r) => {
      const sv = []; if (r.sits.size) r.sits.forEach((n, t) => sv.push(savoirFor(r.e, t))); if (!r.sits.size || [...r.sits.values()].reduce((a, c) => a + c, 0) < r.n) sv.push(savoirFor(r.e, null));
      sv.filter(Boolean).forEach((s, i) => { const o = s[0]; if (!OBJ_BY[o]) return; const x = m.get(o) || { o, n: 0, errs: [], sv: new Set(), sk: new Set() }; if (i === 0 || !x.errs.some((t) => t.startsWith(lc(r.e.label)))) { x.n += r.n; x.errs.push(lc(r.e.label) + xN(r.n)); } x.sv.add(savoirTxt(s)); x.sk.add(o + ':' + s[1]); m.set(o, x); });
    });
    (b.l.comments || []).forEach((c) => { const sv = commentSv(c); if (!sv || !OBJ_BY[sv[0]]) return; const o = sv[0]; const x = m.get(o) || { o, n: 0, errs: [], sv: new Set(), sk: new Set() }; x.n += 1; x.errs.push('« ' + c + ' »'); x.sv.add(savoirTxt(sv)); x.sk.add(o + ':' + sv[1]); m.set(o, x); });
    return [...m.values()].sort((a, c) => c.n - a.n || OBJ_BY[a.o].idx - OBJ_BY[c.o].idx);
  }
  // Compétences travaillées : celles des erreurs et commentaires, plus celles qui vont presque toujours avec
  const LIEES = {
    'C1-3': ['C1-7'], 'C1-7': ['C1-3'], 'C1-4': ['C1-5', 'C1-6', 'C1-8'], 'C1-6': ['C1-5'], 'C1-9': ['C1-4', 'C1-8'],
    'C2-3': ['C1-5'], 'C2-4': ['C1-8', 'C2-3'], 'C2-5': ['C2-1', 'C2-3', 'C1-8'], 'C2-6': ['C2-2', 'C2-3', 'C1-8'],
    'C2-7': ['C1-9', 'C1-8'], 'C3-2': ['C1-8', 'C3-1'], 'C3-5': ['C1-8', 'C3-1']
  };
  const keyOk = (k) => { const [o, n] = String(k).split(':'); return !!(OBJ_BY[o] && (n === undefined || OBJ_BY[o].savoirs[+n - 1])); };
  const sortKeys = (ks) => [...new Set(ks)].filter(keyOk).sort((a, b) => { const [oa, na] = a.split(':'), [ob, nb] = b.split(':'); return OBJ_BY[oa].idx - OBJ_BY[ob].idx || (na || 0) - (nb || 0); });
  const manual = (arr) => Array.isArray(arr) ? arr : null;
  function suggestedWorked() {
    const l = L(), set = [];
    l.log.forEach((x) => { const e = ERR_BY[x.id]; if (!e || x.kind === 'ok' || e.plus) return; const s = savoirFor(e, x.sit); if (s) set.push(s[0] + ':' + s[1]); });
    (l.comments || []).forEach((c) => { const s = commentSv(c); if (s) set.push(s[0] + ':' + s[1]); });
    return sortKeys(set);
  }
  const nextSel = (b) => { const l = L(); return sortKeys(manual(l.nsel2) || toWork(b || buildBilan()).slice(0, 8).flatMap((x) => [...x.sk])); };
  // liste des compétences comme dans Suivi Drive : C1 à C4 dépliables, une case par compétence
  const cpkOpen = new Set();
  const compPicker = (attr, sel) => Object.keys(REF).map((c) => {
    const n = new Set(sel.filter((k) => k.startsWith(c + '-')).map((k) => k.split(':')[0])).size;
    return `<details class="cpk" data-cpk="${attr}-${c}" ${n || cpkOpen.has(attr + '-' + c) ? 'open' : ''}><summary><span class="cbadge2" style="background:${COLORS[c]}">${c}</span> ${esc(REF[c].titre)}${n ? ` <b>(${n})</b>` : ''}</summary>${OBJ.filter((o) => o.comp === c).map((o) => {
      const all = sel.includes(o.id), k = sel.filter((x) => x.startsWith(o.id + ':')).length;
      return `<div class="cpkobj"><button class="cpkbox" data-${attr}="${o.id}" aria-pressed="${all}" aria-label="Toute la compétence ${cd(o.id)}"><span class="box">${all ? '✓' : ''}</span></button><details class="cpk2" data-cpk="${attr}-${o.id}" ${k || cpkOpen.has(attr + '-' + o.id) ? 'open' : ''}><summary><b>${cd(o.id)}</b> ${esc(o.titre)}${k ? ` <b class="cpkn">(${k})</b>` : ''}</summary>${o.savoirs.map((t, i) => { const key = o.id + ':' + (i + 1), on = sel.includes(key); return `<button class="cpkrow" data-${attr}="${key}" aria-pressed="${on}"><span class="box">${on ? '✓' : ''}</span><span>${esc(t)}</span></button>`; }).join('')}</details></div>`;
    }).join('')}</details>`; }).join('');
  // ---------- Modes : examen blanc et bilan intermédiaire ----------
  // Grille de l'épreuve pratique B : 31 points, réussite à 20 sans faute éliminatoire
  const EXAM = [
    { k: 'inst', t: 'Installation au poste de conduite', max: 2, g: ['inst'] },
    { k: 'verif', t: 'Vérifications / questions', max: 3, g: [], manual: true },
    { k: 'cmd', t: 'Connaître et utiliser les commandes', max: 3, g: ['cmd'] },
    { k: 'info', t: 'Prendre l\'information', max: 3, g: ['info'] },
    { k: 'allure', t: 'Adapter son allure', max: 3, g: ['allure'] },
    { k: 'regl', t: 'Appliquer la réglementation', max: 3, g: ['regl'] },
    { k: 'comm', t: 'Communiquer avec les autres usagers', max: 3, g: ['comm'] },
    { k: 'chaussee', t: 'Partager la chaussée', max: 3, g: ['chaussee'] },
    { k: 'espaces', t: 'Maintenir les espaces de sécurité', max: 3, g: ['espaces'] },
    { k: 'auto', t: 'Autonomie et conscience du risque', max: 3, g: ['analyse', 'autonome'] },
    { k: 'court', t: 'Bonus : courtoisie', max: 1, g: [], manual: true },
    { k: 'eco', t: 'Bonus : conduite économe', max: 1, g: [], manual: true }
  ];
  function examErrs(item) { const l = L(); let n = 0, elim = null; l.log.forEach((x) => { const e = ERR_BY[x.id]; if (!e || x.kind === 'ok' || !item.g.includes(e.grille)) return; n++; if (e.elim) elim = e.label; }); return { n, elim }; }
  function examSuggest(item) { if (item.manual) return item.k === 'verif' ? null : 0; const { n, elim } = examErrs(item); if (elim) return 'E'; return Math.max(0, item.max - (n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : item.max)); }
  const examVal = (item) => { const l = L(); return l.exam && l.exam[item.k] !== undefined ? l.exam[item.k] : examSuggest(item); };
  function examResult() {
    const l = L(); let total = 0; const elims = [];
    EXAM.forEach((it) => { const v = examVal(it); if (v === 'E') { const er = examErrs(it).elim; elims.push(er || it.t); } else total += v || 0; });
    l.log.forEach((x) => { const e = ERR_BY[x.id]; if (e && e.inter && e.elim && !elims.includes(e.label)) elims.push(e.label); });
    return { total, elims, ok: total >= 20 && !elims.length, verifMissing: examVal(EXAM[1]) === null };
  }
  const INTER_LV = ['Non vu', 'Abordé', 'En cours', 'Acquis'];
  // Bilan intermédiaire : les 6 lignes de Suivi Drive, 2 niveaux. Rattachement aux compétences REMC choisi le 19/12/2026 (pas officiel).
  // Règle validée par Jonathan : 0 ou 1 erreur = Acquis ; 2 erreurs ou plus, ou une éliminatoire = En cours d'acquisition ; ligne pas vue = vide.
  const IN_EC = 'En cours d\'acquisition', IN_AC = 'Acquis', IN2 = [IN_EC, IN_AC];
  const INTER = [
    { k: 'organes', t: 'Connaître les principaux organes et commandes du véhicule et savoir s\'installer', c: 'Organes, installation', o: ['C1-1', 'C1-2'] },
    { k: 'manip', t: 'Manipuler le véhicule et ses commandes', c: 'Manipuler', o: ['C1-3', 'C1-4', 'C1-5', 'C1-6'] },
    { k: 'regard', t: 'Regarder autour de soi, avertir et diriger le véhicule', c: 'Regarder, avertir, diriger', o: ['C1-7', 'C1-8'] },
    { k: 'signal', t: 'Connaître la signalisation, les différentes priorités et savoir les respecter', c: 'Signal., prio', o: ['C2-1', 'C2-5', 'C2-6'] },
    { k: 'allure', t: 'Adapter allure et placement, anticiper et changer de direction', c: 'Allure, plac., direction', o: ['C2-2', 'C2-3', 'C2-4'] },
    { k: 'manoeuvres', t: 'Réaliser les manœuvres en sécurité', c: 'Manœ.', o: ['C1-9', 'C2-7'] }
  ];
  // Bilan final : les lignes de Suivi Drive, regroupées par thème. Rattachement par erreur (e) et par compétence (o) choisi le 19/12/2026 (pas officiel).
  // tj : ligne toujours évaluée (vue à chaque leçon). Une erreur peut compter sur plusieurs lignes (« tout est lié », Jonathan 19/12).
  const FINAL = [
    { g: 'Automatiser la manipulation des commandes', k: 'f_traj', t: 'Manipuler les commandes et maintenir la trajectoire', c: 'Commandes, traj.', e: ['volant', 'inst'], o: ['C1-3', 'C1-7'] },
    { k: 'f_pedales', t: 'Doser les pédales, démarrer et s\'arrêter', c: 'Pédales, Dém, arrêt', e: ['calage', 'embray', 'cote', 'arret', 'accel', 'frein'], o: ['C1-4', 'C1-5'] },
    { k: 'f_bv', t: 'Utiliser la boîte de vitesses', c: 'BV', e: ['rapport', 'levier'], o: ['C1-6'] },
    { g: 'Regarder vers l\'avant, autour de soi et derrière', k: 'f_loin', t: 'Regarder loin devant et contrôler les intersections', c: 'Regard loin, intersec.', e: ['regard', 'inter', 'stop', 'prio', 'cedez', 'priotourne'], o: ['C2-5'] },
    { k: 'f_retro', t: 'Utiliser les rétroviseurs et contrôler dans les angles morts', c: 'Rétro, AM', e: ['angle', 'retro', 'cligno', 'cligno2'], o: ['C1-8'] },
    { g: 'Rechercher et prendre en compte la signalisation', k: 'f_signal', t: 'Panneaux, marquages au sol, feux', c: 'Panneaux, marquages, feux', e: ['panneau', 'feu', 'ligne', 'stop', 'prio', 'cedez', 'priotourne', 'limit'], o: ['C2-1'] },
    { g: 'Anticiper les situations de conduite', k: 'f_indices', t: 'Percevoir les indices utiles', c: 'Indices', e: ['indice'], o: ['C2-1'] },
    { k: 'f_decider', t: 'Prévoir l\'évolution des situations, décider, agir', c: 'Prévoir, décider, agir', e: ['anticip', 'iv_volant', 'iv_pedales', 'iv_verbale', 'stop', 'prio', 'cedez', 'priotourne'], o: [], tj: true },
    { g: 'Se placer sur la chaussée', k: 'f_place', t: 'En ligne droite, en tournant à droite et à gauche', c: 'Plac. ligne droite, TàD, TàG', e: ['placement', 'tourner', 'virage'], o: ['C2-2', 'C2-4'] },
    { k: 'f_gir', t: 'Sur un carrefour à sens giratoire', c: 'GIR', e: ['giratoire'], o: ['C2-6'] },
    { k: 'f_voies', t: 'Sur des voies affectées à des sens de circulation', c: 'Voies affectées', e: ['voie', 'depass'], o: [] },
    { k: 'f_crois', t: 'Lors des croisements', c: 'Croisements', e: ['depass'], o: ['C3-2'] },
    { g: 'Adapter l\'allure en fonction des situations', k: 'f_agglo', t: 'En agglomération (circulation fluide et dense)', c: 'Allure agglo', e: ['vite', 'lent', 'limit', 'virage'], o: ['C2-3', 'C3-6'] },
    { k: 'f_vr', t: 'Sur voies rapides (entrée, circulation, sortie)', c: 'Allure VR', e: ['insertion'], o: ['C3-5'] },
    { g: 'Manœuvrer et stationner', k: 'f_manoeuvre', t: 'Manœuvrer (créneau, épi, bataille…)', c: 'Manœ.', e: ['creneau', 'epi', 'bataille', 'mar'], o: ['C1-9', 'C2-7'] },
    { g: 'Évaluer et maintenir les distances de sécurité', k: 'f_ds', t: 'Vers l\'avant, latéralement, à l\'arrêt', c: 'DS', e: ['distance', 'lateral', 'stationne', 'obstacle'], o: ['C3-1'] },
    { g: 'Se comporter avec les autres catégories d\'usagers', k: 'f_courtois', t: 'Faire preuve de courtoisie au volant et de tolérance', c: 'Courtoisie', e: ['cligno', 'cligno2'], o: ['C3-4'] },
    { g: 'Suivre un itinéraire', k: 'f_itin', t: 'En autonomie', c: 'Itinéraire autonome', e: ['itin'], o: ['C4-1'] }
  ];
  const BIL = { inter: { titre: 'Bilan intermédiaire', rows: INTER }, final: { titre: 'Bilan final', rows: FINAL } };
  const BL = () => BIL[L().mode];
  function interErrs(it) {
    const l = L(); let n = 0, elim = null;
    l.log.forEach((x) => { const e = ERR_BY[x.id]; if (!e || x.kind === 'ok' || e.plus) return;
      if (it.e) { if (!it.e.includes(e.id)) return; } else { const s = savoirFor(e, x.sit); if (!s || !it.o.includes(s[0])) return; }
      n++; if (e.elim) elim = e.label; });
    return { n, elim };
  }
  const interSeen = (it) => it.tj || touched().concat(workedSel().map((k) => k.split(':')[0])).some((o) => it.o.includes(o));
  function interSuggest(it) { const { n, elim } = interErrs(it); if (elim || n >= 2) return IN_EC; return n || interSeen(it) ? IN_AC : ''; }
  // Volume d'heures proposé (règle validée par Jonathan le 19/12/2026, aucun barème officiel) :
  // par ligne « En cours » 2 h (intermédiaire) ou 1 h (final), +1 h si 4 erreurs ou plus ; +2 h par erreur éliminatoire.
  function hoursProp() {
    const per = L().mode === 'final' ? 1 : 2, parts = []; let h = 0;
    BL().rows.forEach((it) => { if (interVal(it) !== IN_EC) return; const n = interErrs(it).n, x = per + (n >= 4 ? 1 : 0); h += x; parts.push(`${it.c}${n ? ' ' + n + ' err.' : ''} → ${x} h`); });
    const el = {}; L().log.forEach((x) => { const e = ERR_BY[x.id]; if (e && e.elim && x.kind !== 'ok') el[e.label] = (el[e.label] || 0) + 1; });
    Object.entries(el).forEach(([t, n]) => { h += 2 * n; parts.push(`${abr(t)} élim.${n > 1 ? ' ×' + n : ''} → ${2 * n} h`); });
    return { h, why: parts.length ? parts.join(' ; ') : 'tout acquis, prêt pour l\'examen' };
  }
  const hoursVal = () => (L().interH != null ? L().interH : hoursProp().h);
  const manKey = () => (L().mode === 'final' ? 'final2' : 'inter2');
  const interVal = (it) => { const m = L()[manKey()]; return m && m[it.k] !== undefined ? m[it.k] : interSuggest(it); };
  const workedSel = () => sortKeys(manual(L().wsel2) || []); // rien de pré-coché : c'est le moniteur qui décide
  // regroupe par compétence : 'all' si la grande case est cochée, sinon la liste des sous-cases
  const byObj = (keys) => { const m = new Map(); keys.forEach((k) => { const [o, n] = k.split(':'); if (n === undefined) m.set(o, 'all'); else if (m.get(o) !== 'all') (m.get(o) || m.set(o, []).get(o)).push(+n); }); return m; };
  // coche/décoche : la grande case remplace le détail, le détail remplace la grande case
  const toggleKey = (cur, key) => { const [o, n] = key.split(':'); if (cur.includes(key)) return cur.filter((k) => k !== key);
    return n === undefined ? cur.filter((k) => k.split(':')[0] !== o).concat(key) : cur.filter((k) => k !== o).concat(key); };
  // Abréviations du texte pour Suivi Drive (choisies par Jonathan le 19/12/2026). Le texte pour l'élève et l'écran ne changent pas.
  const NL = '(?<!\\p{L})', NR = '(?!\\p{L})';
  const ABR = [
    ['carrefours? à sens giratoire|ronds?-points?|giratoires?', 'GIR'], ['marches? arrières?', 'M.AR'], ['demi-tours?', 'DT'],
    ['créneau droit', 'CRD'], ['créneau gauche', 'CRG'], [NL + 'épis?' + NR, 'EPI'], [NL + 'batailles?' + NR, 'BAT'],
    ['tourne-à-droite', 'TàD'], ['tourne-à-gauche', 'TàG'], ['voies? rapides?', 'VR'], ['changements? de voies?', 'chgt voie'],
    ['distances? de sécurité', 'DS'], ['passages? piétons?', 'PP'], ['cédez-le-passage', 'CDP'], ['usagers vulnérables', 'UV'],
    [NL + 'boîtes?( de vitesses?)?' + NR, 'BV'], ['angles? morts?', 'AM'], ['rétroviseurs?|' + NL + 'rétros' + NR, 'rétro'],
    ['véhicules?', 'véh.'], ['trajectoires?', 'traj.'], ['priorités?', 'prio'], ['clignotants?', 'Cli'], ['intersections?', 'intersec.'],
    ['manœuvres?', 'manœ.'], ['dépassements?', 'dépass.'], ['circulation', 'circu.'], ['agglomérations?', 'agglo'],
    ['présignalisation', 'présignal.'], [NL + 'signalisation', 'signal.'], ['démarrages?', 'Dém'], ['accélérations?', 'accél.'],
    ['embrayages?', 'Emb'], ['stationnements?', 'station.'], ['informations?', 'info'], ['réglementations?', 'régl.'],
    ['franchissements?|franchir', 'franch.'], ['visibilité', 'visi.'],
    ['rétro(viseur)?s? intérieurs?', 'RI'],
    ['rétro(viseur)?s? (extérieurs?|droits?|gauches?)', 'RE'],
    ['(?<=RI et )extérieurs?', 'RE'],
    // symboles (19/12)
    [NL + 'oublié(e)?s?' + NR, '⚠'], [NL + 'non respecté(e)?s?' + NR, '🛑'], ['(?<=(limitation|ligne) )dépassée', '⚠'],
    [NL + 'interventions?' + NR, 'Interv'], [NL + 'distances?' + NR, 'Dist.'], [NL + 'regard(e|er)?' + NR, '👀'],
    [NL + '(freinage|freine)' + NR, 'Frein'], [NL + 'placement' + NR, 'Plac.']
  ].map(([r, t]) => [new RegExp(r, 'giu'), t]);
  const abr = (t) => ABR.reduce((x, [r, to]) => x.replace(r, (m) => (/^\p{Lu}/u.test(m) && /^\p{Ll}/u.test(to) ? uc(to) : to)), String(t)).replace(/GIR et (les |un )?GIR/g, 'GIR');
  // commentaires tapés : « penser au rétroviseur » devient « rétro 👀 », puis mêmes abréviations
  const abrCom = (t) => uc(abr(String(t).replace(/penser (?:à la |à l['’]|au |aux |à )([\p{L}-]+(?: intérieurs?| extérieurs?)?)/giu, '$1 👀')));
  const abrSv = (t) => uc(abr(String(t).replace(/^((savoir|connaître)\s+(et\s+)?)+/i, '')));
  const compLine = (o, n) => `- ${cd(o)} ${n === 'all' ? abrSv(OBJ_BY[o].titre) : abrSv(OBJ_BY[o].savoirs[n - 1])}`;
  function textPro() {
    const b = buildBilan(), l = b.l, out = [];
    if (l.auto) {
      if (l.mode === 'exam') { const r = examResult(); out.push(`Examen blanc : ${r.total}/31 — ${r.ok ? 'FAVORABLE' : 'DÉFAVORABLE'}${r.elims.length ? ' (éliminatoire : ' + r.elims.join(', ') + ')' : !r.ok ? ' (moins de 20 points)' : ''}`); EXAM.forEach((it) => { const v = examVal(it); out.push(`- ${abr(it.t)} : ${v === null ? '—' : v}${v === 'E' ? '' : '/' + it.max}`); }); out.push(''); }
      if (BIL[l.mode]) { const rows = BL().rows.filter((it) => interVal(it)); if (rows.length || l.interH != null) { out.push(BL().titre + ' :'); IN2.forEach((v) => { const r = rows.filter((it) => interVal(it) === v); if (r.length) out.push(v + ' : ' + r.map((it) => it.c).join(' / ')); }); const hp = hoursProp(), hv = hoursVal(); out.push(`Volume ${hv} h${hv !== hp.h ? ' (proposé ' + hp.h + ' h)' : ''} : ${hp.why}`); out.push(''); } }
      // Format court (19/12) : Suivi Drive affiche déjà les compétences cochées, donc les codes seuls suffisent
      // Obj et Po : code + intitulé abrégé sans petits mots ; une ligne vide entre Obj, erreurs et Po (19/12)
      const court = (t) => uc(abr(t).replace(new RegExp(NL + "(le|la|les|un|une|des|de|du|à|au|aux|en) ", 'giu'), '').replace(/(?<!\p{L})[ld]['’]/giu, '').replace(/\s{2,}/g, ' ').trim());
      const items = (m) => [...m.entries()].map(([o, ns2]) => cd(o) + ' ' + (ns2 === 'all' ? court(abrSv(OBJ_BY[o].titre)) : ns2.map((n) => court(abrSv(OBJ_BY[o].savoirs[n - 1]))).join(' ; ')));
      const ws = byObj(workedSel()); if (ws.size) out.push('Obj : ' + items(ws).join(' / '), '');
      const sitT = (t) => lc(t).replace(/\s*\(([^)]*)\)/g, ' $1');
      const fmt = (r) => { const lab = abr(r.sits.size ? r.e.label.replace(/\s*\([^)]*\)$/, '') : r.e.label), sits = [...r.sits].filter(([t]) => lc(abr(sitT(t))) !== lc(lab));
        const nb = (n) => (n > 1 ? ' (' + n + ')' : '');
        return `${lab}${nb(r.n)}${sits.length ? ' : ' + sits.map(([t, n]) => abr(sitT(t)) + nb(n)).join(', ') : ''}`; };
      const list = byError(b.eAll).map(fmt);
      if (list.length) out.push(list.join('. ') + '.');
      const sev = byError(b.elLines).map((r) => fmt(r) + ' (élim. exam)').concat(byError(b.iLines).map(fmt));
      if (sev.length) out.push('Interv : ' + sev.join('. ') + '.');
      (l.comments || []).forEach((c) => out.push(abrCom(c)));
      if ((l.notes || []).length) out.push('Notes : ' + l.notes.map(abrCom).join(' ; '));
      const ns = byObj(nextSel(b)), note = (l.plNote || '').trim();
      const poItems = items(ns);
      if (note) poItems.push(court(note));
      if (poItems.length) out.push('', 'Po : ' + poItems.join(' / '));
      return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() || 'Aucune erreur relevée.';
    }
    b.worked.forEach((t) => out.push(abr(`${l.themes[t.id].kind} ${themeText(t, l.themes[t.id])}`)));
    if (l.auto && b.check.length) { if (out.length) out.push(''); out.push('Compétences :', ...b.check.map(([o, set]) => `${cd(o)} ${abrSv(OBJ_BY[o].titre)} : ${[...set][0]}`)); }
    const sec = (title, arr) => { if (arr.length) { if (out.length) out.push(''); out.push(title, ...arr.map((r) => abr(r.txt))); } };
    sec('À travailler :', b.cours);
    sec('Rechutes (compétences acquises) :', b.rechute);
    sec('Interv :', b.elLines.map((r) => ({ txt: r.txt + ' (élim. exam)' })).concat(b.iLines));
    if (b.decouv.length) out.push('', 'En découverte (normal à ce stade) : ' + b.decouv.map((r) => lc(abr(r.txt))).join(', '));
    if (b.later.length) out.push('', 'Repéré, pas encore vu : ' + b.later.map((r) => lc(abr(r.txt))).join(', '));
    const pos = positives(b);
    if (pos.length) out.push('', 'Points positifs : ' + pos.map(abr).join(', '));
    if ((l.notes || []).length) out.push('', 'Notes : ' + l.notes.join(' ; '));
    const pl = l.pl.map((id) => TH_BY[id] && abr(TH_BY[id].label)).filter(Boolean).concat(l.plNote.trim() ? [l.plNote.trim()] : []).join(' / ');
    if (pl) out.push('', 'PO : ' + pl);
    return out.join('\n').trim() || 'Rien de noté pour cette leçon.';
  }
  function textEleve() {
    const b = buildBilan(), l = b.l, out = ['Bilan de ta leçon :'];
    if (b.worked.length) out.push('', 'Aujourd\'hui : ' + b.worked.map((t) => themeText(t, { opts: l.themes[t.id].opts })).join(', ') + '.');
    const pos = positives(b);
    out.push('', pos.length ? 'Ce qui va bien : ' + pos.slice(0, 4).join(', ') + '.' : 'Merci pour ta leçon, on continue à progresser ensemble.');
    const top = b.eLines.slice(0, 3);
    if (top.length) { out.push('', 'À travailler :'); top.forEach((r, i) => out.push(`${i + 1}. ${r.txt.replace(/ ×(\d+)$/, ' ($1 fois)')}`)); }
    if (b.elLines.length) out.push('', 'Attention : ' + b.elLines.map((r) => lc(r.e.label)).join(', ') + '. À l\'examen, c\'est éliminatoire : on le retravaille en priorité.');
    const fs = [];
    const addF = (f) => { if (f && !fs.some((x) => x.url === f.url)) fs.push(f); };
    b.eLines.concat(b.elLines).forEach((r) => addF(ficheOf(r.e.id)));
    b.worked.forEach((t) => addF(ficheOf(t.id)));
    if (fs.length) { out.push('', 'Pour réviser :'); fs.forEach((f) => out.push(`• ${f.titre} : ${ficheUrl(f)}`)); }
    const pl = plText(l);
    if (pl) out.push('', 'Prochaine leçon : ' + pl + '.');
    out.push('', 'Bonne continuation !');
    return out.join('\n');
  }
  async function copy(txt, msg) {
    try { await navigator.clipboard.writeText(txt); toast(msg); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(msg); } catch (x) { toast('Copie impossible'); } ta.remove(); }
  }
  function vBilan() {
    const b = buildBilan(), l = b.l;
    keepScroll = keepScroll || !!$app.querySelector('#pl-box');
    const plChips = THEME_GROUPS.map((g, i) => `<div class="sect" style="margin:8px 0 2px">${esc(g)}</div><div class="plchips">${THEMES.filter((t) => t.g === i).map((t) => `<button data-pl="${t.id}" aria-pressed="${l.pl.includes(t.id)}">${esc(uc(t.label))}</button>`).join('')}</div>`).join('');
    const lines = (arr) => arr.map((r) => `<div class="res"><div class="h"><span>${esc(r.e.label)}${r.sit ? ' — ' + esc(lc(r.sit)) : ''}</span><span class="row" style="gap:8px">${playBtn(r.e.id)}<b>×${r.n}</b></span></div>${r.e.liens.length ? `<div class="s">${esc(detail(r.e, r.sit))}</div>` : ''}</div>`).join('');
    const pos = positives(b);
    render(`
      <div class="row">${back('#lecon')}<div><h1 style="font-size:24px;font-weight:800">Bilan de leçon</h1><div class="small muted">${l.auto ? 'Relevé d\'erreurs à la voix' : (l.initials ? esc(l.initials) + ' · ' : '') + l.worked.length + ' objectifs travaillés'}</div></div></div>
      ${l.auto && l.mode === 'exam' ? (() => { const r = examResult(); return `<div class="card stack" style="gap:8px;border:2px solid ${r.ok ? '#2E9E6A' : '#C62828'}" id="ex-box"><h2>Examen blanc</h2>
        <div class="exres ${r.ok ? 'ok' : 'ko'}"><b>${r.total}/31</b> — ${r.ok ? 'FAVORABLE' : 'DÉFAVORABLE'}${r.elims.length ? '<div class="small">Éliminatoire : ' + esc(r.elims.join(', ')) + '</div>' : !r.ok ? '<div class="small">Il faut 20 points sans faute éliminatoire.</div>' : ''}</div>
        <div class="small muted">Notes proposées d'après les erreurs relevées. Touche pour corriger.${r.verifMissing ? ' <b>Pense à noter les vérifications.</b>' : ''}</div>
        ${EXAM.map((it) => { const v = examVal(it), er = examErrs(it); return `<div class="exrow"><div class="exlab">${esc(it.t)}${!it.manual && er.n ? ` <span class="muted">(${er.n} erreur${er.n > 1 ? 's' : ''})</span>` : ''}</div><div class="exseg">${(it.manual ? [] : ['E']).concat([...Array(it.max + 1).keys()]).map((p) => `<button data-ex="${it.k}|${p}" aria-pressed="${String(v) === String(p)}" class="${p === 'E' ? 'e' : ''}">${p}</button>`).join('')}</div></div>`; }).join('')}
        ${l.exam ? '<button class="btn btn-light" id="exreset" style="min-height:44px;font-size:14px">↺ Revenir aux notes proposées</button>' : ''}</div>`; })() : ''}
      ${l.auto && BIL[l.mode] ? `<div class="card stack" style="gap:8px" id="in-box"><h2>${BL().titre}</h2><div class="small muted">Comme dans Suivi Drive. Niveaux proposés d'après les erreurs : 0 ou 1 erreur = acquis, 2 ou plus (ou une éliminatoire) = en cours. Ligne pas vue = vide. Touche pour corriger.</div>
        ${BL().rows.map((it) => { const v = interVal(it), er = interErrs(it); return `${it.g ? `<div class="ingrp">${esc(it.g)}</div>` : ''}<div class="inrow"><div class="small">${esc(it.t)}${it.e ? '' : ` <span class="muted">(${it.o.map(cd).join(', ')})</span>`}${er.n ? ` <span style="color:var(--orange-d);font-weight:700">· ${er.n} erreur${er.n > 1 ? 's' : ''}</span>` : ''}${er.elim ? ' <b style="color:#C62828">· éliminatoire</b>' : ''}</div><div class="exseg in2">${IN2.map((x) => `<button data-in2="${it.k}|${x}" aria-pressed="${v === x}" class="${x === IN_AC ? 'ac' : 'ec'}">${x}</button>`).join('')}</div></div>`; }).join('')}
        <div class="row" style="gap:8px;align-items:center"><label for="inh" class="small" style="font-weight:700">Volume d'heures</label><input id="inh" class="input" type="number" inputmode="numeric" min="0" max="199" value="${hoursVal()}" style="min-height:44px;width:90px"><span class="small">h</span></div>
        <div class="small muted">${l.interH != null && l.interH !== hoursProp().h ? '<b>Modifié à la main.</b> ' : ''}Proposé ${hoursProp().h} h : ${esc(hoursProp().why)}</div>
        ${l[manKey()] || l.interH != null ? '<button class="btn btn-light" id="inreset" style="min-height:44px;font-size:14px">↺ Revenir aux niveaux proposés</button>' : ''}</div>` : ''}
      ${l.auto ? (() => { const ws = workedSel(); return `<div class="card stack" style="gap:8px" id="ws-box"><h2>Compétences travaillées</h2><div class="small muted">Coche ce que tu as travaillé aujourd'hui : la grande case pour toute la compétence, ou ouvre-la et coche seulement le détail.</div>
        ${(S.lastNext || []).length && !ws.length ? `<button class="btn btn-light" id="wsprev" style="min-height:44px;font-size:14px">Reprendre ce qui était prévu à la dernière leçon (${byObj(sortKeys(S.lastNext)).size})</button>` : ''}
        ${compPicker('ws', ws)}
        ${ws.length ? '<button class="btn btn-light" id="wsreset" style="min-height:44px;font-size:14px">Tout décocher</button>' : ''}</div>`; })() : ''}
      ${l.auto ? (() => { const tw = toWork(b), ns = nextSel(b); return `<div class="card stack" style="gap:8px;border:2px solid var(--orange)" id="ns-box"><h2 style="color:var(--orange-d)">À travailler prochaine leçon</h2><div class="small muted">${l.nsel2 ? 'Choisies à la main.' : 'Pré-cochées d\'après les erreurs.'} Coche la grande case pour toute la compétence, ou ouvre-la et coche seulement le détail.</div>
          ${compPicker('ns', ns)}
          ${ns.length ? '' : '<div class="small muted">Aucune compétence choisie.</div>'}
          ${l.nsel2 ? '<button class="btn btn-light" id="nsreset" style="min-height:44px;font-size:14px">↺ Revenir à la suggestion</button>' : ''}
          <label for="pln" class="small muted">Note libre</label><textarea id="pln" class="input" rows="2" style="padding:10px 14px;min-height:64px">${esc(l.plNote)}</textarea></div>`; })() : ''}
      <div class="card stack" style="gap:8px"><h2>Texte pour Suivi Drive</h2><div class="small muted">C'est exactement ce qui sera copié. Touche le texte pour le modifier.${l.recap != null ? ' <b>Modifié à la main : il ne suit plus les changements faits plus haut.</b>' : ''}</div>
        <textarea id="recap" class="input" style="padding:12px 14px;line-height:1.45;font-size:15px;min-height:160px;resize:vertical">${esc(l.recap != null ? l.recap : textPro())}</textarea>
        <button class="btn btn-light" id="rcreset" ${l.recap != null ? '' : 'hidden'} style="min-height:44px;font-size:14px">↺ Refaire le texte depuis le bilan</button>
        <button class="btn btn-primary" id="cpro">Copier pour Suivi Drive</button>
        ${navigator.share ? '<button class="btn btn-light" id="spro">Envoyer vers la tablette…</button>' : ''}</div>
      ${l.auto ? '' : b.worked.length ? `<div class="card"><h2>Travaillé</h2>${b.worked.map((t) => `<div class="res"><div class="h"><span>${esc(l.themes[t.id].kind)} ${esc(themeText(t, l.themes[t.id]))}</span></div></div>`).join('')}</div>` : l.auto ? '' : `<a class="card" href="#travail" style="text-decoration:none;color:inherit">Rien de noté dans « Travaillé ». <b style="color:var(--blue-d)">Ajouter</b></a>`}
      ${l.auto ? '' : pos.length ? `<div class="card" style="border:2px solid var(--blue)"><h2 style="color:var(--blue-d)">Points positifs</h2><div>${pos.map(esc).join(' · ')}</div></div>` : ''}
      ${(l.pending || []).length ? `<div class="card" style="border:2px solid var(--orange)"><h2 style="color:var(--orange-d)">À trier (${l.pending.length})</h2><div class="small muted">Remarques dictées que l'appli n'a pas su classer. Touche la bonne erreur, ou garde-la en note.</div>${l.pending.map((p, i) => `<div class="res"><div class="h"><span>« ${esc(p.raw)} »</span></div><div class="pcands">${p.cands.filter((id) => ERR_BY[id]).map((id) => `<button data-pend="${i}|${id}">${esc(p.type === 'ok' ? ERR_BY[id].bien || ERR_BY[id].label : ERR_BY[id].label)}${objOf(ERR_BY[id]) ? ' · ' + cd(objOf(ERR_BY[id])) : ''}</button>`).join('')}<button data-pnote="${i}">Garder en note</button></div></div>`).join('')}</div>` : ''}
      ${!l.auto && touched().length ? `<div class="card" id="lv-box"><h2>Compétences à cocher</h2><div class="small muted">Niveau deviné d'après ce que tu as dit${l.initials ? ' et les leçons précédentes de ' + esc(l.initials) : ''}. Corrige d'un clic : les erreurs se trient toutes seules. « Non vu » = pas à cocher.</div>
        <div class="row" style="gap:8px;align-items:center;margin:10px 0 4px"><label for="bini" class="small" style="font-weight:700;white-space:nowrap">Élève</label><input id="bini" class="input" maxlength="5" autocomplete="off" placeholder="initiales" value="${esc(l.initials || '')}" style="min-height:44px;width:110px"><span class="small muted">${l.initials && S.lv && S.lv[l.initials] ? Object.values(S.lv[l.initials]).filter((x) => x === 'Acquis').length + ' acquis en mémoire' : 'pour retenir ses acquis'}</span></div>
        ${touched().map((o) => { const v = evid(o), last = lastLevel(o); return `<div class="lvrow"><div class="lvlab"><i style="background:${COLORS[o.split('-')[0]]}">${cd(o)}</i> ${esc(OBJ_BY[o].titre)}</div><div class="small muted" style="margin:-4px 0 6px">${[v.x ? 'expliqué' : '', v.e ? v.e + ' erreur' + (v.e > 1 ? 's' : '') : '', v.k ? v.k + ' réussite' + (v.k > 1 ? 's' : '') : ''].filter(Boolean).join(' · ') || 'ajouté à la main'}${l.levels[o] ? '' : ' · <b>deviné</b>'}${last ? ' · la dernière fois : ' + esc(lc(last)) : ''}</div><div class="lvseg">${LEVELS.map((v) => `<button data-lv="${o}|${v}" aria-pressed="${levelOf(o) === v}">${v}</button>`).join('')}</div></div>`; }).join('')}
        <select id="addobj" class="input" style="margin-top:10px"><option value="">+ Ajouter une compétence</option>${OBJ.filter((o) => !touched().includes(o.id)).map((o) => `<option value="${o.id}">${cd(o.id)} ${esc(o.titre)}</option>`).join('')}</select></div>` : ''}
      ${l.auto ? '' : b.cours.length ? `<div class="card"><h2>À travailler</h2><div class="small muted">Erreurs sur des compétences en cours : priorité pour la suite.</div>${lines(b.cours)}</div>` : ''}
      ${l.auto ? '' : b.rechute.length ? `<div class="card" style="border:2px solid #C46F00"><h2 style="color:#8A4E00">Rechutes</h2><div class="small muted">Erreurs sur des compétences acquises : à surveiller.</div>${lines(b.rechute)}</div>` : ''}
      ${l.auto ? '' : b.decouv.length ? `<div class="card" style="opacity:.9"><h2>En découverte</h2><div class="small muted">Compétences juste abordées : normal de se tromper.</div>${lines(b.decouv)}</div>` : ''}
      ${l.auto ? (() => { const all = b.eAll.reduce((m, r) => { const k2 = r.e.id + '|' + (r.sit || ''); const p = m.get(k2); if (p) p.n += r.n; else m.set(k2, { ...r }); return m; }, new Map()); const arr = [...all.values()].sort((x, y) => y.n - x.n); const tw = toWork(b);
        return (arr.length ? `<div class="card"><h2>Erreurs relevées</h2>${lines(arr)}</div>` : '<div class="card"><h2>Erreurs relevées</h2><div class="muted">Aucune erreur relevée.</div></div>')
; })() : ''}
      ${b.elLines.length || b.iLines.length ? `<div class="card" style="border:2px solid var(--orange)"><h2 style="color:var(--orange-d)">Interventions et éliminatoires</h2>${lines(b.elLines.concat(b.iLines))}</div>` : ''}
      ${l.auto ? '' : b.later.length ? `<div class="card" style="opacity:.85"><h2>Pas encore vu</h2><div class="small muted">Ne compte pas contre l'élève.</div>${lines(b.later)}</div>` : ''}
      ${l.auto ? `<div class="card stack" style="gap:8px"><h2>Commentaires</h2>${l.comments.map((c, i) => `<div class="res"><div class="h"><span>${esc(c)}</span><button class="icon-btn" data-dc="${i}" aria-label="Supprimer le commentaire" style="width:36px;height:36px">✕</button></div></div>`).join('')}
        <form id="bcmtf" class="cmtf"><input id="bcmtin" class="input" autocomplete="off" placeholder="✎ Écrire un commentaire…"><button class="btn btn-dark" type="submit">Ajouter</button></form></div>` : ''}
      ${(l.notes || []).length ? `<div class="card"><h2>Notes dictées</h2><div class="small muted">Non reconnues : à reclasser ou à garder telles quelles. Elles sont copiées pour Suivi Drive.</div>${l.notes.map((n, i) => `<div class="res"><div class="h"><span>${esc(n)}</span><button class="icon-btn" data-dn="${i}" aria-label="Supprimer la note" style="width:36px;height:36px">✕</button></div></div>`).join('')}</div>` : ''}
      ${l.auto ? '' : `<div class="card stack" id="pl-box"><h2>Prochaine leçon</h2>
        <details ${l.pl.length ? 'open' : ''}><summary>Choisir des thèmes${l.pl.length ? ' (' + l.pl.length + ')' : ''}</summary>${plChips}</details>
        <label for="pln" class="small muted">Note libre</label><textarea id="pln" class="input" rows="2" style="padding:10px 14px;min-height:64px">${esc(l.plNote)}</textarea></div>`}

      <div class="spacer stack">
        <button class="btn btn-light" id="celv">Copier le message pour l'élève</button>
        <button class="btn btn-light" id="new" style="border-color:var(--orange);color:var(--orange-d)">Nouvelle leçon (remise à zéro)</button>
      </div>`);
    $app.querySelectorAll('[data-pl]').forEach((x) => x.addEventListener('click', () => { const id = x.dataset.pl; l.pl = l.pl.includes(id) ? l.pl.filter((y) => y !== id) : l.pl.concat(id); save(); vBilan(); }));
    $app.querySelector('#pln').addEventListener('input', (e) => { l.plNote = e.target.value; save(); if (l.recap == null) { const r = $app.querySelector('#recap'); r.value = textPro(); r.dispatchEvent(new Event('fit')); } });
    $app.querySelectorAll('[data-lv]').forEach((x) => x.addEventListener('click', () => {
      const [o, v] = x.dataset.lv.split('|'); l.levels[o] = v;
      save(); keepScroll = true; vBilan();
    }));
    const bi = $app.querySelector('#bini'); if (bi) bi.addEventListener('change', () => { l.initials = bi.value.trim().toUpperCase(); save(); keepScroll = true; vBilan(); });
    $app.querySelectorAll('[data-ws]').forEach((x) => x.addEventListener('click', () => {
      l.wsel2 = toggleKey(workedSel(), x.dataset.ws); save(); keepScroll = true; vBilan();
    }));
    $app.querySelectorAll('[data-cpk]').forEach((d) => d.addEventListener('toggle', () => { if (d.open) cpkOpen.add(d.dataset.cpk); else cpkOpen.delete(d.dataset.cpk); }));
    $app.querySelectorAll('[data-ns]').forEach((x) => x.addEventListener('click', () => {
      l.nsel2 = toggleKey(nextSel(), x.dataset.ns); save(); keepScroll = true; vBilan();
    }));
    const nr = $app.querySelector('#nsreset'); if (nr) nr.addEventListener('click', () => { l.nsel2 = null; save(); keepScroll = true; vBilan(); });
    $app.querySelectorAll('[data-ex]').forEach((x) => x.addEventListener('click', () => { const [k, p] = x.dataset.ex.split('|'); l.exam = l.exam || {}; l.exam[k] = p === 'E' ? 'E' : +p; save(); keepScroll = true; vBilan(); }));
    const xr = $app.querySelector('#exreset'); if (xr) xr.addEventListener('click', () => { l.exam = null; save(); keepScroll = true; vBilan(); });
    $app.querySelectorAll('[data-in2]').forEach((x) => x.addEventListener('click', () => { const [k, v] = x.dataset.in2.split('|'); const it = BL().rows.find((y) => y.k === k), mk = manKey(); l[mk] = l[mk] || {}; l[mk][k] = interVal(it) === v ? '' : v; save(); keepScroll = true; vBilan(); }));
    const ir = $app.querySelector('#inreset'); if (ir) ir.addEventListener('click', () => { l[manKey()] = null; l.interH = null; save(); keepScroll = true; vBilan(); });
    const ih = $app.querySelector('#inh'); if (ih) ih.addEventListener('change', () => { const n = parseInt(ih.value, 10); l.interH = n >= 0 && n !== hoursProp().h ? n : null; save(); keepScroll = true; vBilan(); });
    const wr = $app.querySelector('#wsreset'); if (wr) wr.addEventListener('click', () => { l.wsel2 = []; save(); keepScroll = true; vBilan(); });
    const wp = $app.querySelector('#wsprev'); if (wp) wp.addEventListener('click', () => { l.wsel2 = sortKeys(S.lastNext || []); save(); keepScroll = true; vBilan(); });
    const rc = $app.querySelector('#recap'), fit = () => { rc.style.height = 'auto'; rc.style.height = rc.scrollHeight + 4 + 'px'; };
    fit(); rc.addEventListener('fit', fit); rc.addEventListener('input', () => { l.recap = rc.value; save(); fit(); const r = $app.querySelector('#rcreset'); if (r) r.hidden = false; });
    $app.querySelector('#rcreset').addEventListener('click', () => { l.recap = null; save(); keepScroll = true; vBilan(); });
    const ao = $app.querySelector('#addobj'); if (ao) ao.addEventListener('change', () => { if (!ao.value) return; l.added.push(ao.value); l.levels[ao.value] = l.levels[ao.value] || 'Abordé'; save(); keepScroll = true; vBilan(); });
    $app.querySelectorAll('[data-pend]').forEach((x) => x.addEventListener('click', () => {
      const [i, id] = x.dataset.pend.split('|'); const p = l.pending[+i]; if (!p) return;
      l.pending.splice(+i, 1); if (p.txt && p.txt.split(' ').length <= 8) { S.vl = S.vl || {}; S.vl[p.txt] = id; }
      recordVoice(ERR_BY[id], p.type, p.txt, true); save(); keepScroll = true; vBilan();
    }));
    $app.querySelectorAll('[data-pnote]').forEach((x) => x.addEventListener('click', () => { const p = l.pending.splice(+x.dataset.pnote, 1)[0]; if (p) l.notes.push(p.raw); save(); keepScroll = true; vBilan(); }));
    $app.querySelectorAll('[data-dc]').forEach((x) => x.addEventListener('click', () => { l.comments.splice(+x.dataset.dc, 1); save(); keepScroll = true; vBilan(); }));
    const bcf = $app.querySelector('#bcmtf'); if (bcf) bcf.addEventListener('submit', (e) => { e.preventDefault(); const t = bcf.querySelector('#bcmtin').value.trim(); if (!t) return; l.comments.push(t); save(); keepScroll = true; vBilan(); });
    $app.querySelectorAll('[data-dn]').forEach((x) => x.addEventListener('click', () => { l.notes.splice(+x.dataset.dn, 1); save(); vBilan(); }));
    $app.querySelector('#cpro').addEventListener('click', () => { rememberLevels(); copy($app.querySelector('#recap').value, 'Bilan copié'); });
    const sp = $app.querySelector('#spro'); if (sp) sp.addEventListener('click', async () => { rememberLevels(); const t = $app.querySelector('#recap').value; try { await navigator.share({ text: t }); } catch (x) { if (x && x.name !== 'AbortError') copy(t, 'Bilan copié'); } });
    $app.querySelector('#celv').addEventListener('click', () => copy(textEleve(), 'Message élève copié'));
    $app.querySelector('#new').addEventListener('click', () => {
      if (!confirm('Remettre à zéro et préparer une nouvelle leçon ?')) return;
      rememberLevels();
      if (l.auto) { const nx = nextSel(); if (nx.length) S.lastNext = nx; } // « à travailler » gardé pour la leçon suivante
      S.lesson = micMode() ? newAuto() : null; save(); draft = null; go(micMode() ? '#lecon' : '#setup');
    });
  }

  window.__releve = { textPro, textEleve };
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const hadCtrl = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl && !reloaded) { reloaded = true; location.reload(); } });
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => { /* */ }); });
  }
})();
