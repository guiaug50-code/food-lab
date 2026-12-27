'use strict';
// Food Lab ← boîte aux lettres : séances d'Athlete Performance et nuits de Sleep Lab (19/12/2026).
// Règle : une saisie faite à la main dans Food Lab n'est jamais remplacée. Seuls les jours vides
// ou déjà remplis par la boîte (src:'ap') sont mis à jour.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FoodBus = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SPAN = 14; // jours avant et après aujourd'hui
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  // « 2026-12-19T20:30:00+01:00 » → { date: '2026-12-19', time: '20:30' } à l'heure de Paris.
  function paris(iso) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return null;
    const s = fmt.format(new Date(t)).replace(',', '');
    const [date, time] = s.split(' ');
    return { date, time: time.slice(0, 5) };
  }
  function addDays(key, n) {
    const [y, m, d] = key.split('-').map(Number);
    const x = new Date(Date.UTC(y, m - 1, d + n));
    return x.toISOString().slice(0, 10);
  }
  const weekday = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  };
  const ACT = { basketball: 'basket', match: 'match' }; // récupération ignorée, le reste = séance perso
  const RANK = { match: 3, basket: 2, perso: 1 };

  function validSport(file) {
    return !!(file && file.source_app === 'athlete_performance' && (Array.isArray(file.records) || validFood(file.food)));
  }
  // Bloc facultatif « food » de sport.json (v2.2) : séances avec heure réelle ou null, charge, pauses basket.
  // Absent ou d'une autre version (ancienne appli Sport) : on lit records[] comme avant.
  function validFood(f) {
    return !!(f && typeof f === 'object' && f.v === 1 && Array.isArray(f.days));
  }
  const isDay = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(Date.parse(k + 'T00:00:00Z')) && addDays(k, 0) === k;
  const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);
  const REST = /recup|recovery/;
  const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function measure(minutes, rpe, load) {
    const m = num(minutes, 1, 1440),
      r = num(rpe, 0, 10);
    return { min: m == null ? null : Math.round(m), load: m != null && r != null ? Math.round(m * r) : num(load, 0, 14400) };
  }
  // Lecture commune : { src, pauses, list: [{ date, h, act, state, min, load }] }, valeurs douteuses écartées.
  function readSport(file, todayKey) {
    if (!validSport(file)) return null;
    const from = addDays(todayKey, -SPAN),
      to = addDays(todayKey, SPAN),
      food = validFood(file.food) ? file.food : null,
      list = [];
    for (const r of Array.isArray(file.records) ? file.records : []) {
      if (!r || r.category !== 'activity.session' || !r.payload) continue;
      if (r.payload.sport === 'recovery') continue;
      if (food && r.state !== 'cancelled') continue; // « food » ne dit pas les annulations : elles restent lues ici
      const p = paris(r.occurred_at);
      if (!p || p.date < from || p.date > to) continue;
      const h = r.uncertainty === 'time_unknown' ? '' : p.time;
      list.push({ date: p.date, h, act: ACT[r.payload.sport] || 'perso', state: r.state, ...measure(r.payload.duration, r.payload.intensity, null) });
    }
    if (!food) return { src: 'records', pauses: [], list };
    const pauses = (Array.isArray(food.pauses) ? food.pauses : [])
      .filter((p) => p && isDay(p.start) && isDay(p.end) && p.start <= p.end)
      .slice(0, 20)
      .map((p) => ({ start: p.start, end: p.end }));
    for (const d of food.days.slice(0, 300)) {
      if (!d || !isDay(d.date) || d.date < from || d.date > to) continue;
      if (!RANK[d.act] || (d.state !== 'planned' && d.state !== 'actual') || REST.test(plain(d.kind))) continue;
      if (d.state === 'planned' && d.act === 'basket' && inPause(pauses, d.date)) continue;
      const h = typeof d.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(d.time) ? d.time : '';
      list.push({ date: d.date, h, act: d.act, state: d.state, ...measure(d.minutes, d.rpe, d.load) });
    }
    return { src: 'food', pauses, list };
  }
  const inPause = (pauses, date) => (Array.isArray(pauses) ? pauses : []).find((p) => p && p.start <= date && date <= p.end) || null;
  const byDay = (list) => {
    const by = {};
    for (const x of list) (by[x.date] = by[x.date] || []).push(x);
    return by;
  };
  const isClub = (act) => act === 'basket' || act === 'match';
  // Aujourd'hui : une séance prévue plus importante que celle déjà faite reste à venir (perso le matin, basket le soir).
  const stillTo = (list, today) => {
    const done = list.filter((x) => x.state === 'actual');
    return list.filter((x) => x.state === 'planned' && today && !done.some((y) => RANK[y.act] >= RANK[x.act]));
  };

  // ---------- CHARGE (durée × difficulté ressentie) : trois mots simples, jamais de calories.
  const DAY = [240, 480],
    WEEK = [900, 1800];
  const level = (v, [a, b]) => (v < a ? 'légère' : v < b ? 'moyenne' : 'grosse');
  // Charges par jour, gardées sur le téléphone : { src, pauses, days: { date: { acts, n, min, load, inc, plan } } }.
  function sportInfo(file, todayKey) {
    const r = readSport(file, todayKey);
    if (!r) return null;
    const days = {};
    for (const [date, all] of Object.entries(byDay(r.list))) {
      const done = all.filter((x) => x.state === 'actual'),
        plan = date > todayKey || (date === todayKey && !done.length) ? all.filter((x) => x.state === 'planned') : r.src === 'food' ? stillTo(all, date === todayKey) : [];
      const l = [...done, ...plan];
      if (!l.length) continue;
      const sum = (k) => l.reduce((a, x) => a + (x[k] || 0), 0);
      days[date] = { acts: [...new Set(l.map((x) => x.act))], n: l.length, min: l.some((x) => x.min == null) ? null : sum('min'), load: sum('load'), inc: l.filter((x) => x.load == null).length, plan: plan.length > 0 };
    }
    return { src: r.src, pauses: r.pauses, days };
  }
  // act : activité retenue par Food Lab ce jour-là (la saisie à la main gagne) ; e : charge reçue de Sport.
  function dayLoad(act, e) {
    if (!act || act === 'repos') return { lvl: 'repos', load: 0, min: null };
    if (!e || !Array.isArray(e.acts) || !e.acts.includes(act)) return { lvl: 'inconnue', load: 0, min: null };
    if (e.inc >= e.n) return { lvl: 'inconnue', load: 0, min: e.min, plan: !!e.plan };
    return { lvl: level(e.load, DAY), load: e.load, min: e.min, part: e.inc > 0, plan: !!e.plan };
  }
  // 7 derniers jours : « part » si une séance n'a pas de charge connue (le total est alors un minimum).
  function weekLoad(list) {
    const ses = list.filter((x) => x.lvl !== 'repos'),
      known = ses.filter((x) => x.lvl !== 'inconnue');
    if (!ses.length) return { lvl: 'repos', n: 0 };
    if (!known.length) return { lvl: 'inconnue', n: ses.length };
    return { lvl: level(known.reduce((a, x) => a + x.load, 0), WEEK), n: ses.length, part: known.length < ses.length || known.some((x) => x.part) };
  }
  const loadTxt = (l) => (l.part ? 'au moins ' : '') + l.lvl;
  // Consigne pour l'IA : des mots, pas de chiffres de calories ; une charge inconnue est dite telle quelle.
  function loadRule(day, week, yesterday) {
    const p = [`CHARGE SPORTIVE (durée × difficulté ressentie, d'après l'appli Sport) : aujourd'hui ${day.lvl === 'repos' ? 'repos' : loadTxt(day) + (day.min ? ` (${day.min} min${day.plan ? ', prévue' : ''})` : '')} ; hier ${loadTxt(yesterday)} ; 7 derniers jours ${week.lvl === 'repos' ? 'sans séance' : `${loadTxt(week)} (${week.n} séance${week.n > 1 ? 's' : ''})`}.`];
    if (day.lvl === 'grosse' || yesterday.lvl === 'grosse') p.push('Grosse journée (aujourd’hui ou hier) : accompagnement plus riche en féculents et bonne source de protéine pour récupérer après la séance.');
    else if (day.lvl === 'repos') p.push('Jour de repos : accompagnement plus léger, plus de légumes, protéine normale.');
    else if (day.lvl === 'légère') p.push('Petite séance : portions habituelles, sans forcer sur les féculents.');
    else if (day.lvl === 'moyenne') p.push('Séance moyenne : féculents présents, protéine à chaque repas.');
    if (week.lvl === 'grosse') p.push('Semaine chargée : soigne la récupération (protéines, féculents, fruits et légumes variés).');
    if ([day.lvl, yesterday.lvl, week.lvl].includes('inconnue')) p.push('Quand la charge est inconnue, ne l’invente pas : adapte seulement au type de séance.');
    return p.join(' ') + '\n';
  }
  // Séances d'AP regroupées par jour, puis traduites en statut Food Lab.
  function sportDays(file, todayKey, planning) {
    const out = {};
    const r = readSport(file, todayKey);
    if (!r) return out;
    const by = byDay(r.list);
    for (const [date, list] of Object.entries(by)) {
      const best = (state) =>
        list.filter((x) => x.state === state).sort((a, b) => RANK[b.act] - RANK[a.act] || a.h.localeCompare(b.h))[0];
      const done = best('actual'),
        planned = best('planned'),
        cancelled = best('cancelled');
      const pl = planning && planning[weekday(date)];
      const hasPlan = !!(pl && pl.act && pl.act !== 'repos') && !(isClub(pl.act) && inPause(r.pauses, date));
      const rest = r.src === 'food' ? stillTo(list, date === todayKey).sort((a, b) => RANK[b.act] - RANK[a.act])[0] : null;
      if (done && rest) out[date] = { st: hasPlan ? 'prevu' : 'rattrapage', act: rest.act, h: rest.h };
      else if (done) out[date] = { st: 'fait', act: done.act, h: done.h };
      else if (planned)
        out[date] =
          date < todayKey
            ? { st: 'saute', act: planned.act, h: planned.h }
            : { st: hasPlan ? 'prevu' : 'rattrapage', act: planned.act, h: planned.h };
      else if (cancelled) out[date] = { st: 'annule', act: cancelled.act, h: cancelled.h };
    }
    return out;
  }
  // Fusion dans les jours de Food Lab. Rend { days, changed } ; « days » est un nouvel objet.
  function applySport(days, planning, file, todayKey, stamp) {
    if (!validSport(file)) return { days, changed: [] };
    const next = { ...days },
      changed = [],
      from = addDays(todayKey, -SPAN),
      to = addDays(todayKey, SPAN),
      fresh = sportDays(file, todayKey, planning);
    for (const [k, v] of Object.entries(fresh)) {
      const cur = next[k];
      if (cur && cur.st && cur.src !== 'ap') continue; // saisie manuelle : on n'y touche pas
      if (cur && cur.st === v.st && cur.act === v.act && cur.h === v.h) continue;
      next[k] = { ...v, src: 'ap', upd: stamp };
      changed.push(k);
    }
    // Séance supprimée dans AP : le jour rempli par la boîte redevient libre.
    for (const k of Object.keys(next))
      if (next[k] && next[k].src === 'ap' && k >= from && k <= to && !fresh[k]) {
        delete next[k];
        changed.push(k);
      }
    return { days: next, changed };
  }
  // Nuit du matin « todayKey » envoyée par Sleep Lab, avec les mêmes repères que Sleep Lab et AP.
  function lastNight(file, todayKey) {
    if (!file || file.source_app !== 'sleep_lab' || !Array.isArray(file.records)) return null;
    const r = file.records
      .filter((x) => x && x.category === 'sleep.summary' && x.payload)
      .map((x) => ({ x, p: paris(x.occurred_at) }))
      .filter((o) => o.p && o.p.date === todayKey)
      .sort((a, b) => (b.x.revision || 0) - (a.x.revision || 0))[0];
    if (!r) return null;
    const p = r.x.payload,
      reasons = [];
    if (p.duration != null && p.duration < 360) reasons.push('moins de 6 h de sommeil');
    if (p.quality != null && p.quality <= 2) reasons.push('qualité ' + p.quality + '/5');
    const lat = /endormissement (\d+) min/.exec(p.recovery || '');
    if (lat && Number(lat[1]) >= 60) reasons.push('plus d’1 h pour s’endormir');
    return { date: todayKey, bad: reasons.length > 0, reasons, duration: p.duration, energy: p.energy };
  }
  // Consigne ajoutée à la demande de recettes quand la nuit a été difficile.
  function sleepRule(n) {
    if (!n || !n.bad) return '';
    return (
      'NUIT DIFFICILE la nuit dernière (' +
      n.reasons.join(', ') +
      ', d’après Sleep Lab) : privilégie une énergie régulière sur la journée (féculents complets, protéine à chaque repas, ' +
      'fruits et légumes), une bonne hydratation, et un dîner digeste pas trop tardif pour mieux dormir ce soir. Rien de lourd ni de très sucré d’un coup.\n'
    );
  }
  return { paris, addDays, sportDays, sportInfo, inPause, isClub, dayLoad, weekLoad, loadTxt, loadRule, applySport, lastNight, sleepRule, SPAN };
});
