/* Relevé de leçon — écrans. Les calculs et les textes copiés sont dans engine.js. */
(function () {
  'use strict';
  const { S, esc, cd, objOf, lc, norm } = R;
  const $app = document.getElementById('app');
  const $ = (s, p) => (p || document).querySelector(s);

  // ---------- Petits outils d'affichage ----------
  const ICONS = {
    back: '<path d="M15 18l-6-6 6-6"/>', next: '<path d="M9 18l6-6-6-6"/>', down: '<path d="M6 9l6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', check: '<path d="M5 12.5l5 5L19 7"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4"/>',
    lecon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M3.5 10.5L9.6 11.4M20.5 10.5l-6.1.9M12 14.5V21"/>',
    eleves: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 5a3.5 3.5 0 010 6.5M18.5 14.5c1.8 1 2.7 3 3 5.5"/>',
    fiches: '<path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/>',
    reglages: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'
  };
  const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
  // Bâtons de comptage : 4 traits, le 5e barre les autres
  function tally(n) {
    if (!n) return '';
    if (n > 10) return `<span class="ta">${n}</span>`;
    let s = '';
    for (let k = n; k > 0; k -= 5) { const c = Math.min(k, 5), m = Math.min(c, 4), w = c === 5 ? 27 : m * 6; let p = ''; for (let i = 0; i < m; i++) { const x = (c === 5 ? 4.5 : 2) + i * 6; p += `M${x} 3V19`; } if (c === 5) p += 'M1.5 16.500L25.5 5.5'; s += `<svg viewBox="0 0 ${w} 22" aria-hidden="true"><path d="${p}"/></svg>`; }
    return `<span class="ta">${s}</span>`;
  }
  const fam = (o) => String(o).split('-')[0];
  const code = (o) => (o ? `<span class="co ${fam(o)}">${cd(o)}</span>` : '');
  const pl = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
  const jour = (t, o) => new Date(t).toLocaleDateString('fr-FR', o || { weekday: 'long', day: 'numeric', month: 'long' });
  const heure = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
  const quand = (t) => { const d = new Date(), j = new Date(t); const n = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(j.getFullYear(), j.getMonth(), j.getDate())) / 864e5); return n === 0 ? `aujourd'hui, ${heure(t)}` : n === 1 ? `hier, ${heure(t)}` : jour(t, { day: 'numeric', month: 'long', ...(d.getFullYear() !== j.getFullYear() ? { year: 'numeric' } : {}) }); };
  const MODES = [[null, 'Leçon'], ['exam', 'Examen blanc'], ['inter', 'Bilan intermédiaire'], ['final', 'Bilan final']];
  const modeName = (m) => (MODES.find((x) => x[0] === (m || null)) || MODES[0])[1];
  const who = (l) => l.eleve || 'Sans élève';
  const buzz = (p) => { if (navigator.vibrate) navigator.vibrate(p); };

  let toastT;
  function toast(msg, ms) {
    let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 1800);
  }
  R.onFail(() => toast('Enregistrement impossible : la mémoire du téléphone est pleine. Copie ton texte maintenant.', 6000));
  async function copy(txt, msg) {
    try { await navigator.clipboard.writeText(txt); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* */ } ta.remove(); if (!ok) { toast('Copie impossible'); return false; } }
    toast(msg); return true;
  }

  // ---------- Feuille du bas (le bouton retour d'Android la ferme) ----------
  let sheetEl = null, afterPop = null;
  function sheet(title, html, mount) {
    if (!sheetEl) { sheetEl = document.createElement('div'); sheetEl.className = 'ov'; document.body.appendChild(sheetEl); history.pushState({ sheet: 1 }, ''); sheetEl.addEventListener('click', (e) => { if (e.target === sheetEl) closeSheet(); }); }
    sheetEl.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="h"><h2>${esc(title)}</h2><button class="i" data-a="close" aria-label="Fermer">${ic('x')}</button></div><div class="c">${html}</div></div>`;
    if (mount) mount(sheetEl);
  }
  function dropSheet() { if (sheetEl) { sheetEl.remove(); sheetEl = null; } }
  function closeSheet(cb) {
    if (!sheetEl) { if (cb) cb(); return; }
    dropSheet(); let done = false; afterPop = () => { if (done) return; done = true; afterPop = null; if (cb) cb(); };
    const f = afterPop; history.back(); setTimeout(f, 200);
  }
  window.addEventListener('popstate', () => { dropSheet(); if (afterPop) afterPop(); });
  function ask(title, text, yes, fn, danger) {
    sheet(title, `<p>${esc(text)}</p><div class="two"><button class="b" data-a="close">Annuler</button><button class="b ${danger ? 'del' : 'p'}" id="yes">${esc(yes)}</button></div>`,
      (el) => $('#yes', el).addEventListener('click', () => closeSheet(fn)));
  }

  // ---------- Navigation ----------
  const ui = { eleve: '', mode: null, tab: 'freq', q: '', open: new Set(), comp: 'C1', obj: null, sel: null, past: null, prec: null, fopen: null, note: '' };
  try { Object.assign(ui, JSON.parse(sessionStorage.getItem('releve.ui') || '{}')); } catch (e) { /* */ }
  const keepUi = () => { try { sessionStorage.setItem('releve.ui', JSON.stringify({ sel: ui.sel, past: ui.past })); } catch (e) { /* */ } };
  const go = (h, replace) => { if (location.hash.slice(1) === h) return route(); if (replace) location.replace('#' + h); else location.hash = h; };
  const NAV = [['accueil', 'lecon', 'Leçon'], ['eleves', 'eleves', 'Élèves'], ['fiches', 'fiches', 'Fiches'], ['reglages', 'reglages', 'Réglages']];
  const nav = (cur) => `<nav aria-label="Navigation">${NAV.map(([h, i, t]) => `<a href="#${h}" ${h === cur ? 'aria-current="page"' : ''}><span>${ic(i)}</span>${t}</a>`).join('')}</nav>`;
  const top = (title, back, sub, right) => `<header><a class="i" href="#${back}" aria-label="Retour">${ic('back')}</a><div class="t"><h1>${esc(title)}</h1>${sub ? `<div class="mut sm">${sub}</div>` : ''}</div>${right || ''}</header>`;
  function draw(cls, html, keep) { const m = $('main', $app), y = keep && m ? m.scrollTop : 0; $app.className = cls; $app.innerHTML = html; const n = $('main', $app); if (n) n.scrollTop = y; }

  // ---------- Accueil ----------
  function vHome(keep) {
    const l = S.lesson && !R.isEmpty(S.lesson) ? S.lesson : null, el = R.eleves(), last = R.hist().slice(0, 5);
    const known = el.slice(0, 7); if (ui.eleve && !known.some((e) => e.nom === ui.eleve)) known.unshift({ nom: ui.eleve });
    const next = [...R.byObj(ui.eleve ? R.nextFor(ui.eleve) : [])].map(([o]) => o), rec = ui.eleve ? R.recurring(ui.eleve).slice(0, 3) : [];
    draw('', `<header class="big"><div class="t"><h1>Relevé</h1></div><div class="mut">${esc(jour(Date.now()))}</div></header>
      <main>
      ${l ? `<section class="now"><div class="r"><div class="g"><div class="mut sm">${modeName(l.mode)} en cours depuis ${heure(l.start)}</div><h2>${esc(who(l))}</h2></div>${tally(R.total(l))}</div>
        <div class="two"><button class="b" data-a="toBilan" style="background:none;border-color:#565D66">Bilan</button><a class="b" href="#lecon" style="background:#fff;color:#15181C">Reprendre</a></div></section>` : ''}
      <section class="box"><h2>Nouvelle leçon</h2>
        <div class="chips" role="group" aria-label="Élève"><button class="chip" data-a="pick" data-v="" aria-pressed="${!ui.eleve}">Sans élève</button>${known.map((e) => `<button class="chip" data-a="pick" data-v="${esc(e.nom)}" aria-pressed="${ui.eleve === e.nom}">${esc(e.nom)}</button>`).join('')}<button class="chip" data-a="newEleve">${ic('plus')}Élève</button></div>
        ${next.length || rec.length ? `<div class="hint">${next.length ? `<div><b>Prévu la dernière fois</b></div>${next.slice(0, 4).map((o) => `<div class="r">${code(o)}<span class="g">${esc(R.OBJ_BY[o].titre)}</span></div>`).join('')}${next.length > 4 ? `<div class="mut">et ${next.length - 4} de plus</div>` : ''}` : ''}${rec.length ? `<div><b>Revient le plus</b> : ${rec.map((r) => esc(lc(short(r.e)))).join(', ')}</div>` : ''}</div>` : ''}
        <div class="seg" role="group" aria-label="Type de leçon">${MODES.map(([k, t]) => `<button data-a="mode" data-v="${k || ''}" aria-pressed="${ui.mode === k}">${t}</button>`).join('')}</div>
        <button class="b go" data-a="start">Commencer</button></section>
      ${last.length ? `<section><h2 style="margin:0 0 10px 4px">Dernières leçons</h2><div class="list">${last.map(lessonRow).join('')}</div></section>` : ''}
      </main>${nav('accueil')}`, keep);
  }
  const lessonRow = (h, solo) => `<button class="li" data-a="past" data-v="${esc(h.id)}"><span class="g"><b>${esc(solo === true ? jour(h.start, { weekday: 'short', day: 'numeric', month: 'long' }) : who(h))}</b><span class="mut sm" style="display:block">${solo === true ? modeName(h.mode) : esc(quand(h.start)) + (h.mode ? ' · ' + modeName(h.mode) : '')}</span></span>${tally(R.total(h)) || '<span class="mut sm">sans erreur</span>'}${ic('next')}</button>`;
  function start(eleve, mode) {
    const old = S.lesson, named = old && !R.isEmpty(old) ? who(old) : null;
    if (named && !R.archive()) return;
    S.lesson = R.newLesson(eleve, mode); R.save(); ui.eleve = ''; ui.mode = null; ui.tab = 'freq'; ui.q = ''; ui.prec = null; ui.note = ''; ui.open.clear();
    if (named) toast(`Leçon précédente rangée (${named})`, 2600);
    go('lecon');
  }
  function askEleve(title, cb) {
    sheet(title, `<form id="fe" class="r"><input class="f g" id="fen" maxlength="24" autocomplete="off" autocapitalize="words" placeholder="Prénom ou initiales" aria-label="Prénom ou initiales"><button class="b p">Ajouter</button></form><p class="mut sm">Le nom reste sur ce téléphone.</p>`, (el) => {
      $('#fen', el).focus(); $('#fe', el).addEventListener('submit', (e) => { e.preventDefault(); const n = R.addEleve($('#fen', el).value); if (n) closeSheet(() => cb(n)); });
    });
  }

  // ---------- Leçon ----------
  // Toutes les erreurs, rangées en onglets : un toucher pour l'onglet, un toucher pour l'erreur
  const TABS = [
    ['freq', 'Fréquentes'],
    ['cmd', 'Commandes', ['calage', 'embray', 'rapport', 'levier', 'volant', 'accel', 'frein', 'arret', 'cote', 'inst']],
    ['reg', 'Regard', ['angle', 'retro', 'cligno', 'cligno2', 'regard', 'inter', 'indice', 'anticip']],
    ['pla', 'Placement', ['placement', 'voie', 'tourner', 'giratoire', 'virage', 'insertion', 'depass', 'itin']],
    ['all', 'Allure', ['vite', 'lent', 'limit', 'distance', 'lateral', 'stationne', 'obstacle']],
    ['pri', 'Priorités', ['prio', 'cedez', 'stop', 'feu', 'panneau', 'ligne', 'priotourne']],
    ['man', 'Manœuvres', ['creneau', 'epi', 'bataille', 'mar']],
    ['q', 'Chercher']
  ];
  const TAB_GRILLE = { inst: 'cmd', cmd: 'cmd', info: 'reg', comm: 'reg', analyse: 'reg', chaussee: 'pla', autonome: 'pla', allure: 'all', espaces: 'all', regl: 'pri' };
  const SHORT = { cligno2: 'Clignotant tardif ou mauvais', cote: 'Démarrage en côte', giratoire: 'Giratoire', insertion: 'Insertion ou sortie VR', lateral: 'Distance latérale', distance: 'Distance devant', stationne: 'Distance véh. garés', obstacle: 'Distance obstacle', indice: 'Indice informel ignoré', embray: 'Embrayage', itin: 'Itinéraire non suivi', vite: 'Trop vite', placement: 'Placement', mar: 'Marche arrière, demi-tour', depass: 'Dépassement', priotourne: 'Priorité en tournant', iv_volant: 'Volant', iv_pedales: 'Pédales', iv_verbale: 'Verbale' };
  const short = (e) => SHORT[e.id] || e.label;
  const placed = new Set(TABS.flatMap((t) => t[2] || []));
  let freq = {}; // ordre figé pendant la leçon : les boutons ne changent pas de place
  const tabErrs = (k) => { if (k === 'freq') { const id = S.lesson.start; if (freq.id !== id) freq = { id, l: R.topFreq(10).map((e) => e.id) }; return freq.l.map(R.err).filter(Boolean); } const t = TABS.find((x) => x[0] === k); return (t[2] || []).map(R.err).concat(R.all().filter((e) => !placed.has(e.id) && !e.inter && !e.plus && (TAB_GRILLE[e.grille] || 'man') === k)).filter(Boolean); };
  const search = (q) => { const w = norm(q).split(' ').filter(Boolean); return w.length ? R.all().filter((e) => !e.plus && !e.inter && w.every((x) => norm(e.label + ' ' + (R.SYN[e.id] || []).join(' ')).includes(x))) : []; };
  const tile = (e, iv) => { const n = R.nOf(e.id); return `<button class="tile ${n ? 'on' : ''}" data-a="err" data-v="${esc(e.id)}" aria-label="${esc(e.label)}, ${n} fois"><span class="n">${esc(short(e))}</span><span class="d">${iv ? '' : e.elim ? '<span class="el">Éliminatoire</span>' : code(objOf(e))}${tally(n)}</span></button>`; };
  const grid = () => { const arr = ui.tab === 'q' ? search(ui.q) : tabErrs(ui.tab); return arr.map((e) => tile(e)).join('') || (ui.tab === 'q' && ui.q ? '<p class="mut" style="grid-column:1/3">Aucune erreur ne correspond.</p>' : ''); };
  let precT;
  function footLecon() {
    const l = S.lesson, i = R.lastIdx(), x = l.log[i], e = x && R.err(x.id);
    if (ui.prec && e && ui.prec === l.log.length) {
      const opts = PRECISIONS[e.id] || e.precisions || SITUATIONS, f = R.ficheOf(e.id), d = S.sitDur == null ? 30 : S.sitDur;
      return `<div class="foot prec">${d ? `<div class="time"><i style="animation-duration:${d}s"></i></div>` : ''}<div class="last"><b class="g">${esc(short(e))}</b>${f ? `<a class="b" href="${esc(R.toolUrl(f.url))}">Fiche</a>` : ''}<button class="b" data-a="undo">Annuler</button><button class="i" data-a="noprec" aria-label="Fermer les précisions">${ic('x')}</button></div>
        <div class="chips">${opts.map((o) => `<button class="chip" data-a="prec" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`;
    }
    return `<div class="foot"><div class="last">${e ? `<button class="g" data-a="reprec"><b>${esc(short(e))}</b>${x.sit ? ', ' + esc(lc(x.sit)) : ''}</button><button class="b" data-a="undo">${ic('undo')}Annuler</button>` : '<span class="g mut">Touche une erreur pour la noter.</span>'}<button class="b" data-a="note">${ic('pen')}Note${l.comments.length ? ' ' + l.comments.length : ''}</button></div>
      <div class="tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-a="tab" data-v="${k}" aria-selected="${ui.tab === k}">${t}</button>`).join('')}</div></div>`;
  }
  function vLecon(keep) {
    const l = S.lesson; if (!l) return go('accueil', true);
    clearTimeout(precT);
    draw('lec', `<header><a class="i" href="#accueil" aria-label="Accueil">${ic('back')}</a><button class="t" data-a="infos" aria-label="Changer l'élève ou le type de leçon"><h1>${esc(who(l))}</h1><span class="mut sm">${modeName(l.mode)}</span></button>
        <button class="count" data-a="noted" aria-label="${pl(R.total(l), 'erreur')}, voir la liste">${R.total(l)}</button><a class="b p" href="#bilan">Bilan</a></header>
      <main>${ui.tab === 'q' ? `<input class="f" id="q" type="search" autocomplete="off" placeholder="Rétro, stop, cycliste…" aria-label="Chercher une erreur" value="${esc(ui.q)}">` : ''}
        <div class="grid" id="grid">${grid()}</div>
        <div><div class="lab">J'interviens</div><div class="iv">${R.all().filter((e) => e.inter).map((e) => tile(e, true)).join('')}</div></div></main>${footLecon()}`, keep);
    const q = $('#q'); if (q) q.addEventListener('input', () => { ui.q = q.value; $('#grid').innerHTML = grid(); });
    const d = S.sitDur == null ? 30 : S.sitDur;
    if (ui.prec && d) precT = setTimeout(() => { ui.prec = null; if (location.hash === '#lecon' && !sheetEl) vLecon(true); }, d * 1000);
  }
  function note(id) {
    R.count(id); buzz(35); ui.prec = S.sit === false ? null : S.lesson.log.length;
    vLecon(true); const t = $(`[data-a=err][data-v="${CSS.escape(id)}"]`); if (t) t.classList.add('hit');
  }
  // liste des erreurs avec + et − (leçon et bilan)
  function errRows() {
    const l = S.lesson, m = new Map();
    l.log.forEach((x, i) => { const e = R.err(x.id); if (!e || x.kind === 'ok') return; const r = m.get(x.id) || { e, n: 0, s: {}, i: 0 }; r.n++; r.i = i; if (x.sit) r.s[x.sit] = (r.s[x.sit] || 0) + 1; m.set(x.id, r); });
    return [...m.values()].sort((a, b) => b.i - a.i).map((r) => `<div class="er"><div class="g"><b>${esc(r.e.label)}</b> ${code(objOf(r.e))}${r.e.elim ? ' <span class="el">Éliminatoire</span>' : ''}${Object.keys(r.s).length ? `<div class="mut sm">${Object.entries(r.s).map(([s, n]) => esc(lc(s)) + (n > 1 ? ` (${n})` : '')).join(', ')}</div>` : ''}</div>
      <button class="st" data-a="minus" data-v="${esc(r.e.id)}" aria-label="Retirer une fois">−</button><span class="q">${r.n}</span><button class="st" data-a="more" data-v="${esc(r.e.id)}" aria-label="Ajouter une fois">+</button></div>`).join('') || '<p class="mut">Aucune erreur notée.</p>';
  }
  const noted = () => sheet('Erreurs notées', `<div>${errRows()}</div>`);
  const comments = () => S.lesson.comments.map((c, i) => `<div class="er"><span class="g sel">${esc(c)}</span><button class="i" data-a="delCom" data-v="${i}" aria-label="Supprimer la note">${ic('x')}</button></div>`).join('');
  function noteSheet() {
    sheet('Notes de la leçon', `<form id="fc" style="display:flex;flex-direction:column;gap:10px"><textarea class="f" id="fct" rows="3" aria-label="Note" placeholder="Ex. penser au rétro intérieur avant de freiner">${esc(ui.note)}</textarea><button class="b p">Ajouter</button></form><div>${comments()}</div>`, (el) => {
      const t = $('#fct', el); t.focus(); t.addEventListener('input', () => { ui.note = t.value; });
      $('#fc', el).addEventListener('submit', (e) => { e.preventDefault(); if (addCom(t.value)) { ui.note = ''; closeSheet(() => { toast('Note ajoutée'); route(true); }); } });
    });
  }
  const addCom = (t) => { t = t.trim(); if (!t) return false; S.lesson.comments.push(t); return R.save(); };
  function infos() {
    const l = S.lesson, nx = [...R.byObj(R.nextFor(l.eleve))].map(([o]) => o);
    sheet('Cette leçon', `<div class="chips"><button class="chip" data-a="setEleve" data-v="" aria-pressed="${!l.eleve}">Sans élève</button>${R.eleves().slice(0, 12).map((e) => `<button class="chip" data-a="setEleve" data-v="${esc(e.nom)}" aria-pressed="${l.eleve === e.nom}">${esc(e.nom)}</button>`).join('')}<button class="chip" data-a="addToLesson">${ic('plus')}Élève</button></div>
      <div class="seg">${MODES.map(([k, t]) => `<button data-a="setMode" data-v="${k || ''}" aria-pressed="${(l.mode || null) === k}">${t}</button>`).join('')}</div>
      ${l.eleve && nx.length ? `<div class="hint"><b>Prévu la dernière fois</b>${nx.map((o) => `<div class="r">${code(o)}<span class="g">${esc(R.OBJ_BY[o].titre)}</span></div>`).join('')}</div>` : ''}`);
  }

  // ---------- Bilan ----------
  const acc = (k, title, sub, body) => `<details class="acc" data-k="${k}" ${ui.open.has(k) ? 'open' : ''}><summary><span class="g"><h2>${title}</h2>${sub ? `<span class="mut sm">${sub}</span>` : ''}</span>${ic('down')}</summary><div class="in">${body}</div></details>`;
  const link = (h, title, keys, none) => { const m = [...R.byObj(keys)]; return `<a class="li" href="#${h}" style="border:0"><span class="g"><h2>${title}</h2><span class="sm ${m.length ? '' : 'mut'}">${m.length ? m.map(([o]) => code(o)).join(' ') : none}</span></span>${ic('next')}</a>`; };
  function examBox() {
    const r = R.examResult(), l = S.lesson;
    return `<section class="box"><h2>Examen blanc</h2><div class="verdict ${r.ok ? 'ok' : 'ko'}"><strong>${r.total} / 31</strong>${r.ok ? 'Favorable' : 'Défavorable'}${r.elims.length ? '. Éliminatoire : ' + esc(r.elims.join(', ')) : r.ok ? '' : '. Il faut 20 points.'}${r.verifMissing ? '<div>Vérifications pas encore notées.</div>' : ''}</div>
      <p class="mut sm">Points proposés d'après les erreurs. Touche pour corriger.</p>
      ${R.EXAM.map((it) => { const v = R.examVal(it), n = R.examErrs(it).n; return `<div class="row"><div>${esc(it.t)}${n && !it.manual ? ` <span class="mut">${pl(n, 'erreur')}</span>` : ''}</div><div class="pts">${(it.manual ? [] : ['E']).concat([...Array(it.max + 1).keys()]).map((p) => `<button data-a="ex" data-v="${it.k}|${p}" class="${p === 'E' ? 'e' : ''}" aria-pressed="${String(v) === String(p)}">${p}</button>`).join('')}</div></div>`; }).join('')}
      ${l.exam ? '<button class="b" data-a="exReset">Revenir aux points proposés</button>' : ''}</section>`;
  }
  function bilBox() {
    const l = S.lesson, B = R.BIL[l.mode], hp = R.hoursProp();
    return `<section class="box"><h2>${B.titre}</h2><p class="mut sm">Mêmes lignes que Suivi Drive. 0 ou 1 erreur : acquis. 2 ou plus, ou une éliminatoire : en cours. Touche pour corriger.</p>
      ${B.rows.map((it) => { const v = R.interVal(it), er = R.interErrs(it); return `${it.g ? `<h3 class="gt">${esc(it.g)}</h3>` : ''}<div class="row"><div>${esc(it.t)}${er.n ? ` <span class="mut">${pl(er.n, 'erreur')}</span>` : ''}${er.elim ? ' <span class="el">Éliminatoire</span>' : ''}</div><div class="lv">${R.IN2.map((x) => `<button data-a="lv" data-v="${it.k}|${esc(x)}" class="${x === R.IN_AC ? 'ac' : 'ec'}" aria-pressed="${v === x}">${x === R.IN_AC ? 'Acquis' : 'En cours'}</button>`).join('')}</div></div>`; }).join('')}
      <div class="row"><div class="r"><label for="inh" class="g"><b>Heures à prévoir</b></label><button class="st" data-a="h" data-v="-1" aria-label="Une heure de moins">−</button><input id="inh" class="f" style="width:76px;text-align:center;font-weight:800" inputmode="numeric" value="${R.hoursVal()}"><button class="st" data-a="h" data-v="1" aria-label="Une heure de plus">+</button></div><p class="mut sm">Proposé : ${hp.h} h. ${esc(hp.why)}</p></div>
      ${l[R.manKey()] || l.interH != null ? '<button class="b" data-a="lvReset">Revenir aux niveaux proposés</button>' : ''}</section>`;
  }
  function vBilan(keep) {
    const l = S.lesson; if (!l) return go('accueil', true);
    const n = R.total(l), ws = R.workedSel();
    draw('', `${top('Bilan', 'lecon', `${esc(who(l))}, ${lc(modeName(l.mode))}`)}
      <main>
      ${l.mode === 'exam' ? examBox() : R.BIL[l.mode] ? bilBox() : ''}
      ${acc('err', 'Erreurs', pl(n, 'notée').replace(/^0 notée$/, 'aucune'), errRows())}
      <div class="list">${link('travaille', 'Travaillé aujourd\'hui', ws, 'Rien de coché')}<div style="border-top:1px solid var(--line)">${link('prochaine', 'Prochaine leçon', R.nextSel(), 'Rien de prévu')}</div></div>
      ${acc('com', 'Notes', l.comments.length ? pl(l.comments.length, 'note') : 'aucune', `${l.comments.length ? `<div>${comments()}</div>` : ''}<button class="b" data-a="note">${ic('pen')}Écrire une note</button>`)}
      <section class="box"><div><h2>Texte pour Suivi Drive</h2>${l.recap != null ? '<p class="sm" style="color:var(--acc-t);margin-top:4px">Modifié à la main : il ne suit plus le bilan.</p>' : ''}</div>
        <textarea class="f" id="recap" rows="5" aria-label="Texte pour Suivi Drive">${esc(l.recap != null ? l.recap : R.textPro())}</textarea>
        ${l.recap != null ? '<button class="b" data-a="recReset">Refaire le texte depuis le bilan</button>' : ''}
        ${navigator.share ? `<button class="b" data-a="share">${ic('share')}Envoyer vers la tablette</button>` : ''}
        <button class="b" data-a="copyEleve">${ic('copy')}Copier le message pour l'élève</button></section>
      </main><div class="foot two"><button class="b" data-a="copyPro">${ic('copy')}Copier</button><button class="b p" data-a="end">${ic('check')}Terminer</button></div>`, keep);
    $app.querySelectorAll('.acc').forEach((d) => d.addEventListener('toggle', () => { ui.open[d.open ? 'add' : 'delete'](d.dataset.k); }));
    const t = $('#recap'), fit = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; }; fit();
    t.addEventListener('input', () => { l.recap = t.value; R.save(); fit(); });
    t.addEventListener('change', () => { if (!sheetEl && location.hash === '#bilan') setTimeout(() => { if (location.hash === '#bilan') vBilan(true); }, 250); });
    const h = $('#inh'); if (h) h.addEventListener('change', () => { setH(parseInt(h.value, 10)); });
  }
  const setH = (n) => { S.lesson.interH = n >= 0 && n < 200 && n !== R.hoursProp().h ? n : null; R.save(); vBilan(true); };

  // ---------- Choix des compétences (travaillé / prochaine leçon) ----------
  function vComp(kind, keep) {
    const l = S.lesson; if (!l) return go('accueil', true);
    const isW = kind === 'travaille', sel = isW ? R.workedSel() : R.nextSel(), prev = isW ? R.nextFor(l.eleve) : [];
    draw('', `${top(isW ? 'Travaillé aujourd\'hui' : 'Prochaine leçon', 'bilan', isW ? 'Coche la compétence, ou touche son nom pour le détail.' : (l.nsel2 ? 'Choisi à la main.' : 'Proposé d\'après les erreurs.'))}
      <div class="ctabs" role="tablist">${Object.keys(REF).map((c) => { const n = [...R.byObj(sel.filter((k) => fam(k) === c)).keys()].length; return `<button class="${c}" role="tab" data-a="ctab" data-v="${c}" aria-selected="${ui.comp === c}">${c}${n ? ' (' + n + ')' : ''}</button>`; }).join('')}</div>
      <main>
      ${isW && prev.length && !sel.length ? `<button class="b" data-a="takePrev">Cocher ce qui était prévu (${[...R.byObj(prev).keys()].map(cd).join(', ')})</button>` : ''}
      <p class="mut sm" style="padding:0 4px">${esc(REF[ui.comp].titre)}</p>
      <div class="list ${ui.comp}">${R.OBJ.filter((o) => o.comp === ui.comp).map((o) => { const all = sel.includes(o.id), n = sel.filter((k) => k.startsWith(o.id + ':')).length, op = ui.obj === o.id;
        return `<div><div class="cp"><button class="ck" data-a="ck" data-v="${kind}|${o.id}" aria-pressed="${all}" aria-label="Toute la compétence ${cd(o.id)}"><span class="sq">${ic('check')}</span></button><button class="o" data-a="obj" data-v="${kind}|${o.id}" aria-expanded="${op}"><span class="co">${cd(o.id)}</span><span class="g">${esc(o.titre)}${n ? ` <b class="co">${pl(n, 'détail')}</b>` : ''}</span><span class="mut">${ic(op ? 'x' : 'down')}</span></button></div>
          ${op ? o.savoirs.map((t, i) => `<button class="sv" data-a="ck" data-v="${kind}|${o.id}:${i + 1}" aria-pressed="${sel.includes(o.id + ':' + (i + 1))}"><span class="sq">${ic('check')}</span><span>${esc(t)}</span></button>`).join('') : ''}</div>`; }).join('')}</div>
      ${isW ? '' : `<div><label class="l" for="pln">Note pour la prochaine fois</label><textarea class="f" id="pln" rows="2" placeholder="Ex. giratoire 2 voies">${esc(l.plNote)}</textarea></div>`}
      ${isW ? (sel.length ? '<button class="b" data-a="clearW">Tout décocher</button>' : '') : l.nsel2 ? '<button class="b" data-a="resetN">Revenir à la proposition</button>' : ''}
      </main><div class="foot"><a class="b p full" href="#bilan">Valider</a></div>`, keep);
    const p = $('#pln'); if (p) p.addEventListener('input', () => { l.plNote = p.value; R.save(); });
  }

  // ---------- Élèves ----------
  function vEleves() {
    const el = R.eleves();
    draw('', `<header class="big"><div class="t"><h1>Élèves</h1></div><button class="b" data-a="addEleve">${ic('plus')}Ajouter</button></header><main>
      ${el.length ? `<div class="list">${el.map((e) => `<button class="li" data-a="eleve" data-v="${esc(e.nom)}"><span class="g"><b>${esc(e.nom)}</b><span class="mut sm" style="display:block">${e.n ? pl(e.n, 'leçon') + ', ' + esc(quand(R.hist(e.nom)[0].start)) : 'pas encore de leçon terminée'}</span></span>${ic('next')}</button>`).join('')}</div>` : '<div class="empty">Ajoute un élève, ou choisis-le en commençant une leçon. Tu retrouveras ici ses leçons et ce qui revient.</div>'}
      ${R.hist('').length ? `<button class="li" data-a="eleve" data-v="" style="background:var(--card);border-radius:18px;border:0"><span class="g"><b>Leçons sans élève</b><span class="mut sm" style="display:block">${pl(R.hist('').length, 'leçon')}</span></span>${ic('next')}</button>` : ''}</main>${nav('eleves')}`);
  }
  function vEleve() {
    const n = ui.sel; if (n == null || (n && !R.eleves().some((e) => e.nom === n))) return go('eleves', true);
    const h = R.hist(n), rec = n ? R.recurring(n).slice(0, 6) : [], nx = n ? [...R.byObj(R.nextFor(n))].map(([o]) => o) : [], k = Math.min(5, h.length);
    draw('', `${top(n || 'Sans élève', 'eleves', pl(h.length, 'leçon'))}<main>
      ${n ? `<button class="b go" data-a="startFor">Commencer une leçon</button>` : ''}
      ${nx.length ? `<section class="box"><h2>Prévu pour la prochaine</h2>${nx.map((o) => `<div class="r">${code(o)}<span class="g">${esc(R.OBJ_BY[o].titre)}</span></div>`).join('')}</section>` : ''}
      ${rec.length ? `<section class="box" style="gap:0"><h2>Ce qui revient</h2><p class="mut sm" style="margin:2px 0 8px">${k > 1 ? `Sur les ${k} dernières leçons` : 'Sur la dernière leçon'}</p>${rec.map((r) => `<div class="er" style="min-height:48px"><span class="g"><b>${esc(short(r.e))}</b>${k > 1 ? `<span class="mut sm" style="display:block">${pl(r.lec, 'leçon')} sur ${k}</span>` : ''}</span>${tally(r.n)}</div>`).join('')}</section>` : ''}
      ${h.length ? `<section><h2 style="margin:0 0 10px 4px">Leçons</h2><div class="list">${h.map((x) => lessonRow(x, true)).join('')}</div></section>` : '<div class="empty">Pas encore de leçon terminée.</div>'}
      ${n ? `<div class="two"><button class="b" data-a="rename">Renommer</button><button class="b del" data-a="delEleve">Supprimer</button></div>` : ''}</main>`);
  }
  function vPast() {
    const h = R.hist().find((x) => x.id === ui.past); if (!h) return go('accueil', true);
    const names = R.eleves().map((e) => e.nom);
    draw('', `${top(who(h), ui.sel != null && ui.sel === h.eleve ? 'eleve' : 'accueil', `${esc(jour(h.start))}, ${heure(h.start)}`)}<main>
      <section class="box"><h2>Texte pour Suivi Drive</h2><p class="sel" style="white-space:pre-line;overflow-wrap:anywhere">${esc(h.text)}</p><button class="b p" data-a="copyPast">${ic('copy')}Copier</button><button class="b" data-a="copyPastE">${ic('copy')}Copier le message pour l'élève</button></section>
      <section class="box"><div><label class="l" for="pe">Élève</label><select class="f" id="pe"><option value="">Sans élève</option>${names.map((x) => `<option ${x === h.eleve ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div></section>
      <div class="two"><button class="b" data-a="reopen">Rouvrir</button><button class="b del" data-a="delPast">Supprimer</button></div></main>`);
    $('#pe').addEventListener('change', (e) => { h.eleve = e.target.value; R.saveHist(); vPast(); toast('Leçon rangée chez ' + who(h)); });
  }

  // ---------- Fiches ----------
  function vFiches(keep) {
    const first = (f) => (f.code || '').slice(0, 2), it = Object.entries(FICHES);
    draw('', `<header class="big"><div class="t"><h1>Fiches</h1></div><button class="b" data-a="copyLink" data-v="${esc(FICHES_LISTE)}">${ic('copy')}Lien élève</button></header><main>
      ${Object.keys(REF).map((c) => { const l = it.filter(([, f]) => first(f) === c).sort((a, b) => a[1].code.localeCompare(b[1].code)); return l.length ? `<section><p class="mut sm" style="margin:0 4px 8px">${esc(REF[c].titre)}</p><div class="list ${c}">${l.map(([k, f]) => { const op = ui.fopen === k; return `<div style="border-top:1px solid var(--line);margin-top:-1px"><button class="li" data-a="fopen" data-v="${esc(k)}" aria-expanded="${op}"><span class="g"><b>${esc(f.titre)}</b></span><span class="co">${esc(f.code.split(' ')[0])}</span>${ic('down')}</button>${op ? `<div class="chips" style="padding:0 16px 16px">${(f.parts || [['Ouvrir', '']]).map(([t, h]) => `<a class="chip" style="text-decoration:none" href="${esc(R.toolUrl(f.url + h))}">${esc(t)}</a>`).join('')}<button class="chip" data-a="copyLink" data-v="${esc(R.ficheUrl(f))}">${ic('copy')}Lien</button></div>` : ''}</div>`; }).join('')}</div></section>` : ''; }).join('')}
      </main>${nav('fiches')}`, keep);
  }

  // ---------- Réglages ----------
  function vReglages(keep) {
    const d = S.sitDur == null ? 30 : S.sitDur;
    draw('', `<header class="big"><div class="t"><h1>Réglages</h1></div></header><main>
      <div class="list"><div class="sw"><label for="sit"><b>Précision après une erreur</b><span class="mut sm" style="display:block">Propose « changement de voie », « giratoire »…</span></label><input type="checkbox" id="sit" ${S.sit === false ? '' : 'checked'}></div>
        <div class="sw"><label for="sitd"><b>Temps pour choisir</b></label><select class="f" id="sitd" style="width:auto">${[[15, '15 s'], [30, '30 s'], [60, '1 min'], [0, 'Sans limite']].map(([v, t]) => `<option value="${v}" ${d === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <div class="list"><a class="li" href="#perso"><span class="g"><b>Mes erreurs</b><span class="mut sm" style="display:block">${S.custom.length ? pl(S.custom.length, 'ajoutée') : 'Ajouter une erreur à la liste'}</span></span>${ic('next')}</a></div>
      <section class="box"><div><h2>Sauvegarde</h2><p class="mut sm" style="margin-top:4px">Tout est gardé sur ce téléphone seulement : ${pl(R.hist().length, 'leçon')}, ${pl(R.eleves().length, 'élève')}. Une sauvegarde permet de changer de téléphone.</p></div>
        <div class="two"><button class="b" data-a="backup">Sauvegarder</button><label class="b" for="imp" style="cursor:pointer">Restaurer</label></div><input type="file" id="imp" accept=".json,application/json" hidden></section>
      <p style="text-align:center"><a class="mut sm" href="mentions-legales.html">Mentions légales</a></p></main>${nav('reglages')}`, keep);
    $('#sit').addEventListener('change', (e) => { S.sit = e.target.checked; R.save(); });
    $('#sitd').addEventListener('change', (e) => { S.sitDur = +e.target.value; R.save(); });
    $('#imp').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { const n = R.restore(await f.text()); vReglages(true); toast(n ? pl(n, 'leçon') + ' ajoutée' + (n > 1 ? 's' : '') : 'Rien de nouveau dans ce fichier', 2600); } catch (x) { toast('Ce fichier n\'est pas une sauvegarde de Relevé', 3000); } });
  }
  async function backup() {
    const name = `releve-sauvegarde-${new Date().toLocaleDateString('fr-CA')}.json`, f = new File([R.backup()], name, { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Sauvegarde dans tes téléchargements', 2600);
  }
  function vPerso() {
    draw('', `${top('Mes erreurs', 'reglages')}<main>
      ${S.custom.length ? `<div class="list">${S.custom.map((e) => `<div class="li"><span class="g"><b>${esc(e.label)}</b></span>${code(objOf(e))}<button class="i" data-a="delPerso" data-v="${esc(e.id)}" aria-label="Supprimer ${esc(e.label)}">${ic('x')}</button></div>`).join('')}</div>` : ''}
      <form class="box" id="fp"><h2>Ajouter une erreur</h2>
        <div><label class="l" for="pl">Nom</label><input class="f" id="pl" maxlength="40" autocomplete="off" placeholder="Ex. frein à main oublié"></div>
        <div><label class="l" for="po">Compétence</label><select class="f" id="po">${Object.keys(REF).map((c) => `<optgroup label="${c}">${R.OBJ.filter((o) => o.comp === c).map((o) => `<option value="${o.id}">${cd(o.id)} ${esc(o.titre)}</option>`).join('')}</optgroup>`).join('')}</select></div>
        <div><label class="l" for="pg">Case de la grille d'examen</label><select class="f" id="pg">${Object.entries(GRILLE).filter(([k]) => k !== 'bonus').map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div>
        <div><label class="l" for="pp">Précisions, séparées par des virgules</label><input class="f" id="pp" maxlength="200" autocomplete="off" placeholder="Facultatif"></div>
        <div class="sw" style="padding:0;border:0"><label for="pel"><b>Éliminatoire à l'examen</b></label><input type="checkbox" id="pel"></div>
        <button class="b p">Ajouter</button></form></main>`);
    $('#fp').addEventListener('submit', (ev) => {
      ev.preventDefault(); const label = $('#pl').value.trim(); if (!label) return $('#pl').focus();
      const e = { id: 'u' + Date.now(), label, liens: [[$('#po').value, 0]], grille: $('#pg').value, custom: true };
      if ($('#pel').checked) e.elim = true; const pr = $('#pp').value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12); if (pr.length) e.precisions = pr;
      S.custom.push(e); R.save(); R.rebuild(); vPerso(); toast('Erreur ajoutée');
    });
  }

  // ---------- Actions (un seul écouteur pour tous les boutons) ----------
  const recapNow = () => { const t = $('#recap'); return t ? t.value : S.lesson.recap != null ? S.lesson.recap : R.textPro(); };
  const past = () => R.hist().find((x) => x.id === ui.past);
  const refreshErr = () => { const inSheet = !!sheetEl; route(true); if (inSheet) noted(); };
  const A = {
    close: () => closeSheet(),
    pick: (v) => { ui.eleve = v; vHome(true); }, mode: (v) => { ui.mode = v || null; vHome(true); },
    newEleve: () => askEleve('Nouvel élève', (n) => { ui.eleve = n; vHome(true); }),
    start: () => start(ui.eleve, ui.mode), toBilan: () => go('bilan'),
    err: note, tab: (v) => { ui.tab = v; ui.prec = null; vLecon(); if (v === 'q') $('#q').focus(); },
    undo: () => { const i = R.lastIdx(); if (i < 0) return; const x = R.removeAt(i); ui.prec = null; buzz(15); vLecon(true); toast('Annulé : ' + (R.err(x.id) || { label: '' }).label); },
    prec: (v) => { const x = S.lesson.log[S.lesson.log.length - 1]; if (x) x.sit = v; R.save(); ui.prec = null; vLecon(true); },
    noprec: () => { ui.prec = null; vLecon(true); }, reprec: () => { if (R.lastIdx() !== S.lesson.log.length - 1) return; ui.prec = S.lesson.log.length; vLecon(true); },
    note: noteSheet, noted, infos,
    more: (v) => { R.count(v); ui.prec = null; refreshErr(); }, minus: (v) => { const i = R.lastIdx(v); if (i >= 0) R.removeAt(i); ui.prec = null; refreshErr(); },
    delCom: (v) => { S.lesson.comments.splice(+v, 1); R.save(); route(true); if (sheetEl) noteSheet(); },
    setEleve: (v) => { S.lesson.eleve = v; R.save(); closeSheet(() => route(true)); }, setMode: (v) => { S.lesson.mode = v || null; R.save(); closeSheet(() => route(true)); },
    addToLesson: () => askEleve('Nouvel élève', (n) => { S.lesson.eleve = n; R.save(); route(true); }),
    ex: (v) => { const [k, p] = v.split('|'), l = S.lesson; l.exam = l.exam || {}; l.exam[k] = p === 'E' ? 'E' : +p; R.save(); vBilan(true); }, exReset: () => { S.lesson.exam = null; R.save(); vBilan(true); },
    lv: (v) => { const l = S.lesson, i = v.indexOf('|'), k = v.slice(0, i), x = v.slice(i + 1), it = R.BIL[l.mode].rows.find((y) => y.k === k), m = R.manKey(); const cur = R.interVal(it); l[m] = l[m] || {}; l[m][k] = cur === x ? '' : x; R.save(); vBilan(true); },
    lvReset: () => { S.lesson[R.manKey()] = null; S.lesson.interH = null; R.save(); vBilan(true); }, h: (v) => setH(Math.max(0, R.hoursVal() + +v)),
    recReset: () => { S.lesson.recap = null; R.save(); vBilan(true); }, copyPro: () => copy(recapNow(), 'Texte copié pour Suivi Drive'), copyEleve: () => copy(R.textEleve(), 'Message élève copié'),
    share: async () => { const t = recapNow(); try { await navigator.share({ text: t }); } catch (x) { if (x && x.name !== 'AbortError') copy(t, 'Texte copié'); } },
    end: () => { const l = S.lesson; if (R.isEmpty(l)) return ask('Leçon vide', 'Rien n\'a été noté. La leçon ne sera pas gardée.', 'Fermer la leçon', () => { S.lesson = null; R.save(); go('accueil', true); });
      const n = who(l); if (R.archive()) { go('accueil', true); toast(l.eleve ? `Leçon de ${n} rangée` : 'Leçon rangée'); } },
    ctab: (v) => { ui.comp = v; ui.obj = null; vComp(location.hash.slice(1)); }, obj: (v) => { const [k, o] = v.split('|'); ui.obj = ui.obj === o ? null : o; vComp(k, true); },
    ck: (v) => { const [k, key] = v.split('|'), l = S.lesson; if (k === 'travaille') l.wsel2 = R.toggleKey(R.workedSel(), key); else l.nsel2 = R.toggleKey(R.nextSel(), key); R.save(); vComp(k, true); },
    takePrev: () => { S.lesson.wsel2 = R.nextFor(S.lesson.eleve); R.save(); vComp('travaille'); }, clearW: () => { S.lesson.wsel2 = []; R.save(); vComp('travaille', true); }, resetN: () => { S.lesson.nsel2 = null; R.save(); vComp('prochaine', true); },
    addEleve: () => askEleve('Nouvel élève', () => vEleves()), eleve: (v) => { ui.sel = v; keepUi(); go('eleve'); }, startFor: () => start(ui.sel, null),
    past: (v) => { ui.past = v; if (location.hash !== '#eleve') ui.sel = null; keepUi(); go('passee'); },
    rename: () => sheet('Renommer', `<form id="fr" class="r"><input class="f g" id="frn" maxlength="24" autocomplete="off" aria-label="Nouveau nom" value="${esc(ui.sel)}"><button class="b p">Valider</button></form>`, (el) => { $('#fr', el).addEventListener('submit', (e) => { e.preventDefault(); const n = $('#frn', el).value.trim(); if (!n) return; if (n !== ui.sel && R.eleves().some((x) => x.nom === n)) return toast('Ce nom existe déjà'); closeSheet(() => { R.renameEleve(ui.sel, n); ui.sel = n; keepUi(); vEleve(); }); }); }),
    delEleve: () => ask('Supprimer ' + ui.sel, `Ses ${pl(R.hist(ui.sel).length, 'leçon')} seront effacées de ce téléphone. C'est définitif.`, 'Supprimer', () => { R.removeEleve(ui.sel); ui.sel = null; go('eleves', true); }, true),
    copyPast: () => copy(past().text, 'Texte copié pour Suivi Drive'), copyPastE: () => copy(R.withLesson(past(), R.textEleve), 'Message élève copié'),
    delPast: () => ask('Supprimer cette leçon', 'Elle sera effacée de ce téléphone. C\'est définitif.', 'Supprimer', () => { R.removeLesson(ui.past); go(ui.sel != null ? 'eleve' : 'accueil', true); }, true),
    reopen: () => { const h = past(); if (S.lesson && !R.isEmpty(S.lesson)) return toast('Termine d\'abord la leçon en cours', 2600); R.reopen(h.id); ui.prec = null; go('lecon'); },
    fopen: (v) => { ui.fopen = ui.fopen === v ? null : v; vFiches(true); }, copyLink: (v) => copy(v, 'Lien copié'), backup,
    delPerso: (v) => ask('Supprimer cette erreur', 'Elle disparaîtra aussi du compte des leçons où tu l\'as notée.', 'Supprimer', () => { S.custom = S.custom.filter((e) => e.id !== v); R.rebuild(); if (S.lesson) { S.lesson.log = S.lesson.log.filter((x) => x.id !== v); delete S.lesson.counts[v]; } R.save(); vPerso(); }, true)
  };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v); });

  const ROUTES = { accueil: vHome, lecon: vLecon, bilan: vBilan, travaille: (k) => vComp('travaille', k), prochaine: (k) => vComp('prochaine', k), eleves: vEleves, eleve: vEleve, passee: vPast, fiches: vFiches, reglages: vReglages, perso: vPerso };
  function route(keep) { if (!keep) { dropSheet(); ui.prec = null; } (ROUTES[location.hash.slice(1)] || vHome)(keep === true); }
  window.addEventListener('hashchange', () => route());
  // Leçon entamée il y a moins de 3 h : on y revient directement (appli fermée par erreur)
  const l0 = S.lesson; if (!location.hash && l0 && !R.isEmpty(l0) && Date.now() - l0.start < 108e5) history.replaceState(null, '', '#lecon');
  route();

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { /* */ });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller; let done = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !done) { done = true; location.reload(); } });
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => { /* */ }); });
  }
})();
