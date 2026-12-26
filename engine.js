/* Relevé de leçon — moteur : compétences, erreurs, bilans et textes copiés.
   Aucun affichage ici (voir app.js). Rien n'est envoyé : tout reste sur le téléphone. */
window.R = (function () {
  'use strict';
  const KEY = 'releve.v2';        // réglages et leçon en cours. Ne jamais renommer : c'est là que sont les données existantes.
  const KEY_H = 'releve.hist.v1'; // leçons terminées

  // ---------- Référentiel ----------
  const OBJ = [];
  Object.keys(REF).forEach((c) => REF[c].objectifs.forEach(([titre, savoirs], i) => OBJ.push({ id: `${c}-${i + 1}`, comp: c, n: i + 1, titre, savoirs })));
  const OBJ_BY = Object.fromEntries(OBJ.map((o, i) => [o.id, Object.assign(o, { idx: i })]));
  const cd = (id) => String(id).replace('-', '.');
  const COLORS = { C1: '#0F8F8F', C2: '#D4116B', C3: '#5E8A12', C4: '#C46F00' };
  const savoirTxt = (l) => OBJ_BY[l[0]].savoirs[l[1] - 1] || OBJ_BY[l[0]].titre;
  const objOf = (e) => (e && e.liens && e.liens.length ? e.liens[0][0] : null);

  // ---------- État ----------
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const S = Object.assign({ sit: true, sitDur: 30, custom: [], lesson: null, eleves: [] }, store.get(KEY));
  if (!Array.isArray(S.custom)) S.custom = [];
  if (!Array.isArray(S.eleves)) S.eleves = [];
  let H = store.get(KEY_H); if (!Array.isArray(H)) H = [];
  let onFail = () => {};
  const save = () => { const ok = store.set(KEY, S); if (!ok) onFail(); return ok; };
  const saveH = () => { const ok = store.set(KEY_H, H); if (!ok) onFail(); return ok; };
  // Leçon regardée : celle en cours, ou une ancienne le temps d'un calcul (voir withLesson)
  let CUR = null;
  const L = () => CUR || S.lesson;
  function withLesson(l, fn) { const prev = CUR; CUR = l; try { return fn(); } finally { CUR = prev; } }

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
  function ensure(l) {
    if (!l) return l;
    ['themes', 'counts'].forEach((k) => { l[k] = l[k] || {}; });
    ['log', 'comments', 'notes', 'pl'].forEach((k) => { l[k] = l[k] || []; });
    if (l.plNote == null) l.plNote = '';
    if (!l._clean70) { cleanLesson(l); l._clean70 = true; }
    l.auto = true;
    return l;
  }
  const newLesson = (eleve, mode) => ({ id: 'l' + Date.now().toString(36), auto: true, _clean70: true, eleve: eleve || '', initials: '', worked: [], today: [], counts: {}, ok: {}, off: {}, log: [], comments: [], notes: [], themes: {}, pl: [], plNote: '', mode: mode || null, start: Date.now() });

  const TH_BY = Object.fromEntries(THEMES.map((t) => [t.id, t]));
  const ficheOf = (id) => {
    const k = window.FICHE_DE && FICHE_DE[id]; if (!k) return null;
    const [key, h] = k.split('#'), f = FICHES[key]; if (!f) return null;
    const part = h && f.parts ? f.parts.find((p) => p[1] === '#' + h) : null;
    return { titre: f.titre + (part ? ' — ' + part[0].toLowerCase() : ''), url: f.url + (h ? '#' + h : '') };
  };
  const ficheUrl = (f) => new URL(f.url, location.href.split('#')[0]).href; // lien élève : sans accès à l'outil
  const toolUrl = (u) => u.replace(/(#|$)/, '?o=1$1'); // ouverture depuis l'outil : le retour ramène à l'outil
  let ALL = [], ERR_BY = {};
  function rebuild() { ALL = ERREURS.concat(S.custom); ERR_BY = Object.fromEntries(ALL.map((e) => [e.id, e])); }
  rebuild();
  // ---------- Compter ----------
  function count(id) { const l = L(); l.counts[id] = (l.counts[id] || 0) + 1; const x = { id, kind: 'err' }; l.log.push(x); S.freq = S.freq || {}; S.freq[id] = (S.freq[id] || 0) + 1; save(); return x; }
  function removeAt(i) {
    const l = L(), x = l.log.splice(i, 1)[0]; if (!x) return null;
    const b = x.kind === 'off' ? l.off : l.counts; b[x.id] = Math.max(0, (b[x.id] || 0) - 1); if (!b[x.id]) delete b[x.id];
    if (S.freq && S.freq[x.id]) S.freq[x.id]--;
    save(); return x;
  }
  const lastIdx = (id) => { const g = L().log; for (let i = g.length - 1; i >= 0; i--) if (g[i].kind !== 'ok' && (!id || g[i].id === id)) return i; return -1; };
  const total = (l) => l.log.filter((x) => x.kind !== 'ok').length;
  const nOf = (id) => L().log.filter((x) => x.id === id && x.kind !== 'ok').length;
  function topFreq(n) {
    const f = S.freq || {}, ids = Object.keys(f).filter((id) => f[id] && ERR_BY[id] && !ERR_BY[id].inter && !ERR_BY[id].plus).sort((a, b) => f[b] - f[a]);
    PRIORITE.forEach((id) => { if (!ids.includes(id) && ERR_BY[id]) ids.push(id); });
    return ids.slice(0, n).map((id) => ERR_BY[id]);
  }

  // ---------- Reconnaissance des mots d'un commentaire (par mots-clés) ----------
  const norm = (s) => String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’-]/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const STOPW = new Set('le la les un une des de du d l a au aux en et ou sur pour par avec sans pas ne non il elle on a fait trop mal tres bon bonne est c ca ce cette son sa ses lui je j me m oublie oubliee oublies'.split(' '));
  const stem = (w) => (w.length > 5 ? w.slice(0, 5) : w.replace(/s$/, ''));
  const toks = (s) => norm(s).split(' ').filter((w) => w.length > 1 && !STOPW.has(w)).map(stem);
  // Mots courants → erreur (recherche, et compétence évoquée par un commentaire)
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
  function rank(raw) {
    const txt = norm(raw), tk = toks(txt);
    return ALL.map((e) => {
      const r0 = scoreItem(txt, tk, (SYN[e.id] || []).concat(e.syn || []), e.label + ' ' + (e.bien || '')); let s = r0.s;
      const rest = r0.ph ? (' ' + txt + ' ').replace(' ' + r0.ph + ' ', ' ').trim() : txt;
      if (s > 0 && rest && bestPrecision(e, rest)) s += 1;
      if (s > 0) s += .5;
      return { e, s };
    }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  }
  const TH_SYN = { t_vif: ['vif', 'verifier informer faire', 'verification', 'angle mort', 'angles morts', 'retroviseur', 'retro'], t_pp: ['patinage', 'point de patinage'], t_install: ['installation', 'siege', 'reglage', 'reglages', 'ceinture'], t_chaine: ['embrayage', 'chaine cinematique'], t_volant: ['volant', 'tenue du volant', 'mains'], t_regard: ['regarder loin', 'regarde loin', 'regarder plus loin', 'regarde plus loin', 'plus loin', 'loin devant', 'regard', 'loin et large'], t_traj: ['trajectoire', 'trajectoires'], t_bvstat: ['boite de vitesse', 'boite de vitesses', 'vitesses'], t_retro: ['retrograder', 'retrogradage', 'retrograde'], t_freinmoteur: ['frein moteur'], t_dosage: ['freinage', 'freiner', 'accelerer', 'acceleration', 'doser'], t_lente: ['allure lente', 'au pas'], t_arret: ['arret', 's arreter'], t_tournerd: ['tourner a droite', 'a droite'], t_tournerg: ['tourner a gauche', 'a gauche'], t_priod: ['priorite a droite'], t_stop: ['stop', 'cedez le passage'], t_girs: ['giratoire', 'rond point'], t_placement: ['placement', 'position sur la route', 'milieu de la voie'], t_allure: ['vitesse adaptee', 'adapter la vitesse', 'allure'], t_mald: ['marche arriere'], t_dt: ['demi tour'], t_creneau: ['creneau'], t_bataille: ['bataille'], t_epi: ['epi'], t_vi: ['insertion', 'voie d insertion'], t_chgvoie: ['changement de voie', 'changer de voie', 'se decaler'], t_depass: ['depasser', 'depassement'], t_dist: ['distance de securite', 'distances de securite'], t_vuln: ['pieton', 'pietons', 'cycliste', 'velo'], t_formels: ['panneau', 'panneaux', 'feu rouge', 'marquage'], t_virages: ['virage', 'virages'], t_eco: ['eco conduite', 'ecoconduite'] };
  function matchThemes(txt) {
    const tk = toks(txt);
    return THEMES.filter((t) => t.obj.length).map((t) => ({ t, s: scoreItem(txt, tk, [t.label].concat(TH_SYN[t.id] || []), t.label).s })).filter((x) => x.s >= 1.5).sort((a, b) => b.s - a.s);
  }

  // ---------- Bilan ----------
  const savoirFor = (e, sit) => (sit && window.PREC_SAVOIR && PREC_SAVOIR[e.id] && PREC_SAVOIR[e.id][sit]) || e.liens[0] || null;
  const detail = (e, sit) => { const s = savoirFor(e, sit); return s ? `${cd(s[0])} · ${savoirTxt(s)}` : ''; };
  const lc = (t) => t.replace(/^./, (c) => c.toLowerCase());
  const uc = (t) => t.replace(/^./, (c) => c.toUpperCase());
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
  const touched = () => { const set = new Set(); L().log.forEach((x) => { const o = objOf(ERR_BY[x.id]); if (o) set.add(o); }); return [...set]; };
  function buildBilan() {
    const l = L(), m = new Map();
    const simple = (e) => !e.plus && !e.elim && !e.inter;
    errLines('err', simple).concat(errLines('off', simple)).forEach((r) => { const k = r.e.id + '|' + r.sit, p = m.get(k); if (p) { p.n += r.n; p.txt = p.txt.replace(/×\d+$/, '×' + p.n); } else m.set(k, { ...r }); });
    return { l, eAll: [...m.values()].sort((x, y) => y.n - x.n), iLines: errLines('err', (e) => e.inter), elLines: errLines('err', (e) => e.elim && !e.inter) };
  }
  function byError(rows) {
    const m = new Map();
    rows.forEach((r) => { const x = m.get(r.e.id) || { e: r.e, n: 0, sits: new Map() }; x.n += r.n; if (r.sit) x.sits.set(r.sit, (x.sits.get(r.sit) || 0) + r.n); m.set(r.e.id, x); });
    return [...m.values()].sort((a, c) => c.n - a.n || a.e.label.localeCompare(c.e.label));
  }
  const xN = (n) => (n > 1 ? ' ×' + n : '');
  // sous-compétence évoquée par un commentaire écrit
  function commentSv(c) {
    const txt = norm(c), [a, b] = rank(c);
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
  const keyOk = (k) => { const [o, n] = String(k).split(':'); return !!(OBJ_BY[o] && (n === undefined || OBJ_BY[o].savoirs[+n - 1])); };
  const sortKeys = (ks) => [...new Set(ks)].filter(keyOk).sort((a, b) => { const [oa, na] = a.split(':'), [ob, nb] = b.split(':'); return OBJ_BY[oa].idx - OBJ_BY[ob].idx || (na || 0) - (nb || 0); });
  const manual = (arr) => Array.isArray(arr) ? arr : null;
  const nextSel = (b) => { const l = L(); return sortKeys(manual(l.nsel2) || toWork(b || buildBilan()).slice(0, 8).flatMap((x) => [...x.sk])); };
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
  function textPro() {
    const b = buildBilan(), l = b.l, out = [];
    // Examen blanc : rien dans le texte copié, Suivi Drive a déjà la grille et les notes (25/12)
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
  function textEleve() {
    const b = buildBilan(), l = b.l, out = ['Bilan de ta leçon :', '', 'Merci pour ta leçon, on continue à progresser ensemble.'];
    const top = b.eAll.slice(0, 3);
    if (top.length) { out.push('', 'À travailler :'); top.forEach((r, i) => out.push(`${i + 1}. ${r.txt.replace(/ ×(\d+)$/, ' ($1 fois)')}`)); }
    if (b.elLines.length) out.push('', 'Attention : ' + b.elLines.map((r) => lc(r.e.label)).join(', ') + '. À l\'examen, c\'est éliminatoire : on le retravaille en priorité.');
    const fs = [];
    b.eAll.concat(b.elLines).forEach((r) => { const f = ficheOf(r.e.id); if (f && !fs.some((x) => x.url === f.url)) fs.push(f); });
    if (fs.length) { out.push('', 'Pour réviser :'); fs.forEach((f) => out.push(`• ${f.titre} : ${ficheUrl(f)}`)); }
    const pl = l.pl.map((id) => TH_BY[id] && TH_BY[id].label).filter(Boolean).concat(l.plNote.trim() ? [l.plNote.trim()] : []).join(' / ');
    if (pl) out.push('', 'Prochaine leçon : ' + pl + '.');
    out.push('', 'Bonne continuation !');
    return out.join('\n');
  }

  // ---------- Leçons terminées et élèves ----------
  const isEmpty = (l) => !l || (!l.log.length && !l.comments.length && !l.notes.length && !(l.wsel2 || []).length && !l.nsel2 && !l.plNote.trim() && l.recap == null && !l.exam && !l.inter2 && !l.final2 && l.interH == null);
  // Range la leçon en cours dans l'historique ; le texte copié et le « à travailler » sont figés avec elle.
  // La leçon n'est retirée que si l'historique a bien été écrit.
  function archive() {
    const l = S.lesson; if (!l) return null;
    ensure(l);
    if (isEmpty(l)) { S.lesson = null; save(); return null; }
    l.id = l.id || 'l' + (l.start || Date.now()).toString(36);
    const rec = { ...l, end: Date.now(), text: l.recap != null ? l.recap : textPro(), next: nextSel() };
    ['_clean70', 'feed', 'pending', 'worked', 'today', 'levels', 'explained', 'added'].forEach((k) => delete rec[k]);
    H = H.filter((x) => x.id !== rec.id).concat(rec);
    if (!saveH()) { H = H.filter((x) => x !== rec); return null; }
    if (rec.next.length) S.lastNext = rec.next;
    S.lesson = null; save(); return rec;
  }
  const hist = (eleve) => H.filter((x) => eleve == null || x.eleve === eleve).sort((a, b) => b.start - a.start);
  // élèves, du plus récemment vu au plus ancien
  function eleves() {
    const last = {}; S.eleves.forEach((n) => { last[n] = 0; });
    H.forEach((x) => { if (x.eleve) last[x.eleve] = Math.max(last[x.eleve] || 0, x.start); });
    if (S.lesson && S.lesson.eleve) last[S.lesson.eleve] = Date.now();
    return Object.keys(last).sort((a, b) => last[b] - last[a] || a.localeCompare(b, 'fr')).map((nom) => ({ nom, last: last[nom], n: H.filter((x) => x.eleve === nom).length }));
  }
  // même élève écrit autrement (« lea », « Léa ») : on garde le nom déjà connu
  function addEleve(nom) {
    nom = String(nom || '').trim().replace(/\s+/g, ' ').slice(0, 24); if (!nom) return '';
    const known = eleves().find((e) => norm(e.nom) === norm(nom)); if (known) return known.nom;
    S.eleves.push(nom); save(); return nom;
  }
  function renameEleve(a, b) {
    H.forEach((x) => { if (x.eleve === a) x.eleve = b; }); if (S.lesson && S.lesson.eleve === a) S.lesson.eleve = b;
    S.eleves = [...new Set(S.eleves.map((n) => (n === a ? b : n)))]; saveH(); save();
  }
  function removeEleve(nom) { H = H.filter((x) => x.eleve !== nom); S.eleves = S.eleves.filter((n) => n !== nom); if (S.lesson && S.lesson.eleve === nom) S.lesson.eleve = ''; saveH(); save(); }
  function removeLesson(id) { H = H.filter((x) => x.id !== id); saveH(); }
  // remet une leçon rangée en leçon en cours
  function reopen(id) { const h = H.find((x) => x.id === id); if (!h) return; const l = JSON.parse(JSON.stringify(h)); ['end', 'text', 'next'].forEach((k) => delete l[k]); S.lesson = ensure(l); if (save()) { H = H.filter((x) => x.id !== id); saveH(); } }
  const nextFor = (eleve) => { if (!eleve) return sortKeys(S.lastNext || []); const h = hist(eleve)[0]; return h ? sortKeys(h.next || []) : []; };
  // erreurs qui reviennent : nombre de leçons concernées parmi les 5 dernières, puis total
  function recurring(eleve) {
    const m = {}; hist(eleve).slice(0, 5).forEach((h) => { const seen = new Set(); h.log.forEach((x) => { const e = ERR_BY[x.id]; if (!e || x.kind === 'ok') return; const r = m[x.id] = m[x.id] || { e, n: 0, lec: 0 }; r.n++; if (!seen.has(x.id)) { seen.add(x.id); r.lec++; } }); });
    return Object.values(m).sort((a, b) => b.lec - a.lec || b.n - a.n);
  }

  // ---------- Sauvegarde ----------
  const backup = () => JSON.stringify({ appli: 'releve', v: 1, date: new Date().toISOString(), S, H });
  // Ajoute ce qui manque, sans écraser ce qui est déjà sur ce téléphone
  function restore(txt) {
    const d = JSON.parse(txt); if (!d || d.appli !== 'releve' || !Array.isArray(d.H) || !d.S) throw new Error('format');
    const ids = new Set(H.map((x) => x.id)), add = d.H.filter((x) => x && typeof x.id === 'string' && !ids.has(x.id) && Array.isArray(x.log) && Array.isArray(x.comments) && Number.isFinite(x.start));
    H = H.concat(add);
    (Array.isArray(d.S.eleves) ? d.S.eleves : []).forEach((n) => { if (typeof n === 'string' && !S.eleves.includes(n)) S.eleves.push(n); });
    (Array.isArray(d.S.custom) ? d.S.custom : []).forEach((c) => { if (c && c.id && c.label && Array.isArray(c.liens) && c.liens[0] && OBJ_BY[c.liens[0][0]] && !S.custom.some((x) => x.id === c.id)) S.custom.push(c); });
    if (!S.freq && d.S.freq) S.freq = d.S.freq;
    if (!S.lesson && d.S.lesson && Array.isArray(d.S.lesson.log)) S.lesson = d.S.lesson;
    rebuild(); if (S.lesson) ensure(S.lesson); saveH(); save(); return add.length;
  }

  if (S.lesson) ensure(S.lesson);
  return {
    S, L, save, OBJ, OBJ_BY, COLORS, SYN, cd, objOf, norm, lc, uc, esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    all: () => ALL, err: (id) => ERR_BY[id], rebuild, onFail: (f) => { onFail = f; }, newLesson, withLesson,
    count, removeAt, lastIdx, total, nOf, topFreq, ficheOf, ficheUrl, toolUrl,
    buildBilan, byError, sortKeys, nextSel, workedSel, byObj, toggleKey, EXAM, examErrs, examVal, examResult,
    BIL, IN2, IN_AC, interErrs, interVal, manKey, hoursProp, hoursVal, textPro, textEleve, abrSv,
    isEmpty, archive, hist, eleves, addEleve, renameEleve, removeEleve, removeLesson, reopen, saveHist: saveH, nextFor, recurring, backup, restore
  };
})();
