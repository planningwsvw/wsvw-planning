// ======= BEWAREN =======
// Slaat wijzigingen op in Supabase.
//
// Hoe het werkt: de schermen wijzigen gewoon het DB-object en roepen daarna
// bewaar() aan. Die vergelijkt DB met de laatst bewaarde stand (_basis) en
// stuurt alleen de verschillen naar de database.
// Lukt iets niet (bijvoorbeeld geen rechten), dan verschijnt een melding en
// wordt de laatst bewaarde stand teruggezet.
//
// Aanwezigheid en beschikbaarheid van trainers lopen apart, via gegevens.js.

var SCHERM_NAAR_ROL = {};
Object.keys(ROL_NAAR_SCHERM).forEach(function (k) { SCHERM_NAAR_ROL[ROL_NAAR_SCHERM[k]] = k; });

// Nieuwe teams, activiteiten, ribs en mb-activiteiten hebben op het scherm een
// tijdelijk nummer. De database geeft het echte nummer; deze tabel vertaalt.
var ECHT_ID = { teams: new Map(), activiteiten: new Map(), ribs: new Map(), mb_activiteiten: new Map() };
function echtId(tabel, id) { return ECHT_ID[tabel].has(id) ? ECHT_ID[tabel].get(id) : id; }

var VERWIJST_NAAR = { team_id: 'teams', activiteit_id: 'activiteiten', rib_id: 'ribs', mb_activiteit_id: 'mb_activiteiten' };

// Volgorde is belangrijk: eerst waar andere tabellen naar verwijzen.
var HOOFDTABELLEN = ['teams', 'profielen', 'ribs', 'activiteiten', 'mb_activiteiten', 'tarieven', 'teamhistorie'];
var KOPPELTABELLEN = ['extra_rollen', 'team_managers', 'ouder_kind', 'gasten', 'activiteit_trainers', 'rib_toewijzingen'];

function leegNull(v) { return v === undefined || v === '' ? null : v; }

// Zet DB om naar rijen per tabel: { tabel: Map(sleutel -> rij) }
function rijenUitDB() {
  var r = {};
  HOOFDTABELLEN.concat(KOPPELTABELLEN).forEach(function (t) { r[t] = new Map(); });
  function koppel(tabel, rij) { r[tabel].set(Object.values(rij).join('|'), rij); }

  DB.teams.forEach(function (t) {
    r.teams.set(t.id, { naam: t.name, kleur: t.color || '#003366', boottype: t.bootType || 'eenmans' });
  });

  DB.users.forEach(function (u) {
    if (!u._uuid) { // nieuw in dit scherm
      u._uuid = crypto.randomUUID();
      PERSOON_NR.set(u._uuid, u.id);
      PERSOON_UUID.set(u.id, u._uuid);
    }
  });
  DB.users.forEach(function (u) {
    var geenLid = !u.lidType || u.lidType === 'geen';
    r.profielen.set(u._uuid, {
      naam: u.name, email: (u.email || '').trim().toLowerCase(), telefoon: leegNull(u.phone),
      hoofdrol: SCHERM_NAAR_ROL[u.role], team_id: u.team || null, status: u.status,
      lid_type: leegNull(u.lidType), lidnummer: geenLid ? null : leegNull(u.lidNummer),
      kwalificatie: leegNull(u.kwalificatie), contactpersoon: leegNull(u.contact),
      contact_verplicht: u.requireContact === undefined ? null : u.requireContact,
      bootpartner_id: (u.bootpartner && PERSOON_UUID.get(u.bootpartner)) || null,
      agenda_voorkeur: leegNull(u.agendaPref), extra_team_ids: u.extraTeams || [],
      gedeactiveerd_op: u.status === 'inactief' ? leegNull(u.deactivatedOn) : null
    });
    (u.extraRoles || []).forEach(function (rol) { koppel('extra_rollen', { profiel_id: u._uuid, rol: SCHERM_NAAR_ROL[rol] }); });
    (u.managedTeams || []).forEach(function (t) { koppel('team_managers', { profiel_id: u._uuid, team_id: t }); });
    (u.linked || []).forEach(function (k) {
      if (PERSOON_UUID.has(k)) koppel('ouder_kind', { ouder_id: u._uuid, kind_id: PERSOON_UUID.get(k) });
    });
    (u.teamHistory || []).forEach(function (h) {
      var rij = { profiel_id: u._uuid, team_id: h.teamId, van: h.from, tot: h.to || null };
      r.teamhistorie.set([rij.profiel_id, rij.team_id, rij.van].join('|'), rij);
    });
  });

  DB.ribs.forEach(function (x) {
    r.ribs.set(x.id, { nummer: x.nummer, naam: x.naam, type: leegNull(x.type), motor: leegNull(x.motor),
      vermogen: leegNull(x.vermogen), wegtrailer: x.wegtrailer || '', status: x.status });
  });

  DB.activities.forEach(function (a) {
    r.activiteiten.set(a.id, {
      team_id: a.team, soort: a.type, naam: a.name, startdatum: leegNull(a.startDate), einddatum: leegNull(a.endDate),
      starttijd: leegNull(a.startTime), eindtijd: leegNull(a.endTime), locatie: leegNull(a.loc),
      rib_heen: leegNull(a.ribHeen), rib_terug: leegNull(a.ribTerug), rib_trailer_type: leegNull(a.ribTrailerType),
      rib_tonnetjes: !!a.ribTonnetjes, geen_rib_nodig: !!a.geenRibNodig,
      trainer_nodig: a.trainerNodig === undefined ? true : !!a.trainerNodig,
      geen_verrekening: !!a.geenVerrekening, tarief_afwijking: a.rateOverride || null
    });
    (a.guests || []).forEach(function (g) {
      if (PERSOON_UUID.has(g.userId)) koppel('gasten', { activiteit_id: a.id, profiel_id: PERSOON_UUID.get(g.userId) });
    });
    (a.trainers || []).forEach(function (t) {
      if (PERSOON_UUID.has(t)) koppel('activiteit_trainers', { activiteit_id: a.id, trainer_id: PERSOON_UUID.get(t) });
    });
  });

  (DB.mbActivities || []).forEach(function (m) {
    r.mb_activiteiten.set(m.id, { naam: m.name, label: leegNull(m.label), locatie: leegNull(m.locatie),
      startdatum: leegNull(m.startDate), einddatum: leegNull(m.endDate), contactpersoon: leegNull(m.contactPersoon),
      email: leegNull(m.email), telefoon: leegNull(m.telefoon) });
    (m.ribs || []).forEach(function (rib) {
      koppel('rib_toewijzingen', { rib_id: rib, activiteit_id: null, mb_activiteit_id: m.id, dag: null });
    });
  });
  DB.ribAssignments.forEach(function (x) {
    if (x.activityId) koppel('rib_toewijzingen', { rib_id: x.ribId, activiteit_id: x.activityId, mb_activiteit_id: null, dag: x.dayDate || null });
  });

  DB.rateHistory.forEach(function (t) {
    r.tarieven.set(t.changedOn, { geldig_vanaf: t.changedOn, eenmans_haven: t.eenmansHaven, eenmans_buiten: t.eenmansBuiten,
      tweemans_haven: t.tweemansHaven, tweemans_buiten: t.tweemansBuiten, rib_gebruik: t.ribGebruik });
  });
  return r;
}

// Tijdelijke nummers vervangen door de echte
function naarDatabase(rij) {
  var uit = {};
  Object.keys(rij).forEach(function (k) {
    var v = rij[k];
    if (VERWIJST_NAAR[k] && v !== null) v = echtId(VERWIJST_NAAR[k], v);
    if (k === 'extra_team_ids') v = v.map(function (t) { return echtId('teams', t); });
    uit[k] = v;
  });
  return uit;
}

var _basis = null;               // laatst bewaarde stand
var _wachtrij = Promise.resolve(); // alles netjes na elkaar
var _nogBezig = 0;
var _bewaarTimer = null;

function kopie(rijen) { return JSON.parse(JSON.stringify(rijen)); }

// Aanroepen na het laden: vanaf hier tellen verschillen als wijziging
function zetBasis() {
  Object.values(ECHT_ID).forEach(function (m) { m.clear(); });
  var r = rijenUitDB();
  _basis = {};
  Object.keys(r).forEach(function (t) {
    _basis[t] = new Map();
    r[t].forEach(function (rij, sleutel) { _basis[t].set(sleutel, kopie(rij)); });
  });
}

// Aanroepen na elke wijziging. Geeft true terug als alles bewaard is.
function bewaar() {
  clearTimeout(_bewaarTimer);
  // Nieuwe activiteiten: aanwezigheid ook direct laten opslaan
  DB.activities.forEach(function (a) {
    if (!a._aanwezigheidGekoppeld) {
      a.attendance = maakAanwezigheid(a, a.attendance || {});
      a._aanwezigheidGekoppeld = true;
    }
  });
  return inWachtrij(bewaarNu);
}

// Voor velden waarin iemand nog aan het typen is
function bewaarStraks() {
  clearTimeout(_bewaarTimer);
  _bewaarTimer = setTimeout(function () { _bewaarTimer = null; bewaar(); }, 800);
}

function inWachtrij(taak) {
  _nogBezig++;
  var klaar = _wachtrij.then(taak);
  _wachtrij = klaar.catch(function () {}).then(function () { _nogBezig--; });
  return klaar;
}

async function bewaarNu() {
  if (!CU || !_basis) return false;
  try {
    var aantal = await stuurVerschillen(rijenUitDB());
    if (aantal) meldOpslag(null, 'Wijziging');
    return true;
  } catch (fout) {
    console.error('Bewaren mislukt', fout);
    await zetTerug(fout);
    return false;
  }
}

// Een fout uit de database gooien, ook als er stilletjes niets is gewijzigd
function controleer(res, moetRaken) {
  if (res.error) throw res.error;
  if (moetRaken && (!res.data || !res.data.length)) throw { code: '42501', message: 'geen rechten' };
  return res.data;
}

async function perGroep(lijst, grootte, doe) {
  for (var i = 0; i < lijst.length; i += grootte) await Promise.all(lijst.slice(i, i + grootte).map(doe));
}

function filterOp(vraag, sleutelRij) {
  Object.keys(sleutelRij).forEach(function (k) {
    vraag = sleutelRij[k] === null ? vraag.is(k, null) : vraag.eq(k, sleutelRij[k]);
  });
  return vraag;
}

// Waarmee vinden we een bestaande rij terug?
function sleutelVoor(tabel, sleutel, rij) {
  if (tabel === 'profielen') return { id: sleutel };
  if (tabel === 'tarieven') return { geldig_vanaf: sleutel };
  if (tabel === 'teamhistorie') return naarDatabase({ profiel_id: rij.profiel_id, team_id: rij.team_id, van: rij.van });
  return { id: echtId(tabel, sleutel) };
}

async function stuurVerschillen(nu) {
  var aantal = 0;

  // 1. Nieuwe en gewijzigde rijen in de hoofdtabellen
  for (var tabel of HOOFDTABELLEN) {
    var oud = _basis[tabel], nieuw = [], anders = [];
    nu[tabel].forEach(function (rij, sleutel) {
      if (!oud.has(sleutel)) { nieuw.push([sleutel, rij]); return; }
      var vorige = oud.get(sleutel), verschil = {};
      Object.keys(rij).forEach(function (k) {
        if (JSON.stringify(rij[k]) !== JSON.stringify(vorige[k])) verschil[k] = rij[k];
      });
      if (Object.keys(verschil).length) anders.push([sleutel, rij, verschil]);
    });

    await perGroep(nieuw, 8, async function (n) {
      var sleutel = n[0], rij = naarDatabase(n[1]);
      if (tabel === 'profielen') rij.id = sleutel;
      if (tabel === 'activiteiten') rij.aangemaakt_door = CU._uuid;
      if (tabel === 'tarieven') rij.gewijzigd_door = CU._uuid;
      var data = controleer(await sb.from(tabel).insert(rij).select('id'), true);
      if (ECHT_ID[tabel]) ECHT_ID[tabel].set(sleutel, data[0].id);
      oud.set(sleutel, kopie(n[1]));
    });
    await perGroep(anders, 8, async function (a) {
      var wijziging = naarDatabase(a[2]);
      if (tabel === 'tarieven') wijziging.gewijzigd_door = CU._uuid;
      controleer(await filterOp(sb.from(tabel).update(wijziging), sleutelVoor(tabel, a[0], a[1])).select('id'), true);
      oud.set(a[0], kopie(a[1]));
    });
    aantal += nieuw.length + anders.length;
  }

  // Koppelingen van iets dat zelf verdwijnt, ruimt de database op
  function ouderWeg(rij) {
    return (rij.activiteit_id && !nu.activiteiten.has(rij.activiteit_id)) ||
      (rij.mb_activiteit_id && !nu.mb_activiteiten.has(rij.mb_activiteit_id)) ||
      (rij.rib_id && !nu.ribs.has(rij.rib_id)) || (rij.team_id && !nu.teams.has(rij.team_id)) ||
      ['profiel_id', 'ouder_id', 'kind_id', 'trainer_id'].some(function (k) { return rij[k] && !nu.profielen.has(rij[k]); });
  }

  // 2. Koppelingen: eerst weg, dan erbij
  for (var kt of KOPPELTABELLEN) {
    var was = _basis[kt], weg = [], erbij = [];
    was.forEach(function (rij, sleutel) { if (!nu[kt].has(sleutel)) weg.push([sleutel, rij]); });
    nu[kt].forEach(function (rij, sleutel) { if (!was.has(sleutel) && !ouderWeg(rij)) erbij.push([sleutel, rij]); });
    await perGroep(weg, 8, async function (w) {
      if (!ouderWeg(w[1])) controleer(await filterOp(sb.from(kt).delete(), naarDatabase(w[1])).select(), true);
      was.delete(w[0]);
    });
    if (erbij.length) {
      controleer(await sb.from(kt).insert(erbij.map(function (e) { return naarDatabase(e[1]); })));
      erbij.forEach(function (e) { was.set(e[0], kopie(e[1])); });
    }
    aantal += weg.length + erbij.length;
  }

  // 3. Verwijderde rijen, in omgekeerde volgorde
  for (var vt of HOOFDTABELLEN.slice().reverse()) {
    var stand = _basis[vt], verwijderd = [];
    stand.forEach(function (rij, sleutel) { if (!nu[vt].has(sleutel)) verwijderd.push([sleutel, rij]); });
    await perGroep(verwijderd, 8, async function (v) {
      if (vt !== 'teamhistorie' || !ouderWeg(v[1])) {
        controleer(await filterOp(sb.from(vt).delete(), sleutelVoor(vt, v[0], v[1])).select('id'), true);
      }
      stand.delete(v[0]);
    });
    aantal += verwijderd.length;
  }
  return aantal;
}

// ---------- Als het misgaat ----------
function foutInGewoneTaal(f) {
  var m = (f && f.message) || String(f);
  if (f && f.code === '42501' || /row-level security/.test(m)) return 'Je hebt geen rechten voor deze wijziging.';
  if (f && f.code === '23505') {
    if (/email/.test(m)) return 'Dit e-mailadres is al in gebruik.';
    if (/lidnummer/.test(m)) return 'Dit lidnummer is al in gebruik.';
    if (/teams_naam/.test(m)) return 'Er bestaat al een team met deze naam.';
    return 'Dit bestaat al.';
  }
  if (f && (f.code === '23514' || f.code === '23502' || f.code === '22007')) return 'Niet alle velden zijn goed ingevuld. Controleer vooral de datums.';
  return m;
}

function isVerbindingsfout(f) { return !(f && f.code) && /fetch|network|load failed/i.test((f && f.message) || ''); }

async function zetTerug(fout) {
  if (isVerbindingsfout(fout)) {
    showConfirm('Geen verbinding', 'Je wijziging is nog niet bewaard. Controleer je internetverbinding en klik op Opnieuw.', 'Opnieuw', function () { bewaar(); }, false);
    return;
  }
  var melding = foutInGewoneTaal(fout);
  try {
    await laadGegevens();
    var ik = DB.users.find(function (u) { return u._uuid === CU._uuid; });
    if (ik) CU = ik;
    var tab = document.querySelector('.nav-tab.active');
    if (tab) showPage(tab.id.replace('tab-', ''));
  } catch (e) { console.error(e); }
  showConfirm('Niet opgeslagen', melding + ' De laatst bewaarde gegevens staan weer op het scherm.', 'OK', null, false);
}

window.addEventListener('beforeunload', function (e) {
  if (_nogBezig || _bewaarTimer) { e.preventDefault(); e.returnValue = ''; }
});
