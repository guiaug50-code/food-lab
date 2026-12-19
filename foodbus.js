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
    return !!(file && file.source_app === 'athlete_performance' && Array.isArray(file.records));
  }
  // Séances d'AP regroupées par jour, puis traduites en statut Food Lab.
  function sportDays(file, todayKey, planning) {
    const out = {};
    if (!validSport(file)) return out;
    const from = addDays(todayKey, -SPAN),
      to = addDays(todayKey, SPAN),
      by = {};
    for (const r of file.records) {
      if (!r || r.category !== 'activity.session' || !r.payload) continue;
      if (r.payload.sport === 'recovery') continue;
      const p = paris(r.occurred_at);
      if (!p || p.date < from || p.date > to) continue;
      (by[p.date] = by[p.date] || []).push({ state: r.state, act: ACT[r.payload.sport] || 'perso', h: p.time });
    }
    for (const [date, list] of Object.entries(by)) {
      const best = (state) =>
        list.filter((x) => x.state === state).sort((a, b) => RANK[b.act] - RANK[a.act] || a.h.localeCompare(b.h))[0];
      const done = best('actual'),
        planned = best('planned'),
        cancelled = best('cancelled');
      const pl = planning && planning[weekday(date)];
      const hasPlan = !!(pl && pl.act && pl.act !== 'repos');
      if (done) out[date] = { st: 'fait', act: done.act, h: done.h };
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
  return { paris, addDays, sportDays, applySport, lastNight, sleepRule, SPAN };
});
