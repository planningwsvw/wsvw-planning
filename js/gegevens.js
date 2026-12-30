// =====================================================================
// GEGEVENS: koppeling tussen Supabase en het DB-object van de mockup
// ---------------------------------------------------------------------
// - laadGegevens() haalt alles op waar de ingelogde gebruiker recht op
//   heeft (de database bepaalt dat) en zet het in DB, in dezelfde vorm
//   als de mockup gebruikte.
// - Aanwezigheid en trainer-beschikbaarheid worden hier direct opgeslagen.
//   Alle andere wijzigingen lopen via js/bewaren.js.
// =====================================================================

var sb = supabase.createClient(WSVW_CONFIG.supabaseUrl, WSVW_CONFIG.supabaseKey);

var ROL_NAAR_SCHERM = {
  basis_admin: 'Basis admin', technische_commissie: 'Technische commissie',
  teammanager: 'Teammanager', jeugdcommissaris: 'Jeugdcommissaris', trainer: 'Trainer',
  materiaalbeheerder: 'Materiaalbeheerder', haventeam: 'Haventeam', ouder: 'Ouder', teamlid: 'Teamlid'
};

// De schermen gebruiken getallen als id voor personen (in knoppen en lijsten);
// de database gebruikt lange codes (uuid). Deze tabellen vertalen heen en terug.
var PERSOON_NR = new Map();    // uuid -> nummer
var PERSOON_UUID = new Map();  // nummer -> uuid

function persoonNr(uuid) {
  if (!uuid) return null;
  if (!PERSOON_NR.has(uuid)) {
    var nr = PERSOON_NR.size + 1;
    PERSOON_NR.set(uuid, nr);
    PERSOON_UUID.set(nr, uuid);
  }
  return PERSOON_NR.get(uuid);
}

function tijd(t) { return t ? String(t).slice(0, 5) : ''; }

// Supabase geeft per keer een beperkt aantal rijen terug (standaard 1000). Daarom
// halen we een tabel in delen op, in vaste volgorde, tot alles binnen is.
var VOLGORDE = {
  extra_rollen: ['profiel_id', 'rol'], team_managers: ['profiel_id', 'team_id'], ouder_kind: ['ouder_id', 'kind_id'],
  aanwezigheid: ['activiteit_id', 'profiel_id'], activiteit_trainers: ['activiteit_id', 'trainer_id'],
  trainer_beschikbaarheid: ['trainer_id', 'activiteit_id']
};

async function haal(tabel) {
  var rijen = [], totaal = null;
  do {
    var vraag = sb.from(tabel).select('*', { count: 'exact' });
    (VOLGORDE[tabel] || ['id']).forEach(function (k) { vraag = vraag.order(k); });
    var res = await vraag.range(rijen.length, rijen.length + 999);
    if (res.error) throw new Error(tabel + ': ' + res.error.message);
    if (!res.data.length) break;
    rijen = rijen.concat(res.data);
    totaal = res.count;
  } while (rijen.length < totaal);
  return rijen;
}

async function laadGegevens() {
  var r = await Promise.all([
    haal('teams'), haal('profielen'), haal('extra_rollen'), haal('team_managers'),
    haal('ouder_kind'), haal('teamhistorie'), haal('activiteiten'), haal('aanwezigheid'),
    haal('gasten'), haal('activiteit_trainers'), haal('trainer_beschikbaarheid'),
    haal('ribs'), haal('rib_toewijzingen'), haal('mb_activiteiten'), haal('tarieven')
  ]);
  var teams = r[0], profielen = r[1], extra = r[2], tm = r[3], ouderKind = r[4], historie = r[5],
      acts = r[6], aanw = r[7], gasten = r[8], actTrainers = r[9], beschikbaar = r[10],
      ribs = r[11], ribToew = r[12], mbActs = r[13], tarieven = r[14];

  profielen.sort(function (a, b) { return a.naam.localeCompare(b.naam); });
  profielen.forEach(function (p) { persoonNr(p.id); });

  DB.teams = teams.sort(function (a, b) { return a.id - b.id; }).map(function (t) {
    return { id: t.id, color: t.kleur, name: t.naam, bootType: t.boottype };
  });

  DB.users = profielen.map(function (p) {
    var nr = persoonNr(p.id);
    return {
      id: nr, _uuid: p.id, name: p.naam, email: p.email,
      role: ROL_NAAR_SCHERM[p.hoofdrol], team: p.team_id,
      contact: p.contactpersoon || '', phone: p.telefoon || '', status: p.status,
      linked: ouderKind.filter(function (o) { return o.ouder_id === p.id; }).map(function (o) { return persoonNr(o.kind_id); }),
      managedTeams: tm.filter(function (x) { return x.profiel_id === p.id; }).map(function (x) { return x.team_id; }),
      extraRoles: extra.filter(function (x) { return x.profiel_id === p.id; }).map(function (x) { return ROL_NAAR_SCHERM[x.rol]; }),
      extraTeams: (p.extra_team_ids || []).filter(function (t) { return teams.some(function (x) { return x.id === t; }); }),
      requireContact: p.contact_verplicht === null ? undefined : p.contact_verplicht,
      deactivatedOn: p.gedeactiveerd_op || undefined,
      teamHistory: historie.filter(function (h) { return h.profiel_id === p.id; })
        .map(function (h) { return { teamId: h.team_id, from: h.van, to: h.tot }; }),
      bootpartner: p.bootpartner_id ? persoonNr(p.bootpartner_id) : undefined,
      lidType: p.lid_type || undefined, lidNummer: p.lidnummer || undefined,
      kwalificatie: p.kwalificatie || undefined, agendaPref: p.agenda_voorkeur || undefined
    };
  });

  DB.activities = acts.sort(function (a, b) {
    return (a.startdatum + tijd(a.starttijd)).localeCompare(b.startdatum + tijd(b.starttijd));
  }).map(function (a) {
    var att = {};
    aanw.filter(function (x) { return x.activiteit_id === a.id; })
        .forEach(function (x) { att[persoonNr(x.profiel_id)] = x.status; });
    var g = gasten.filter(function (x) { return x.activiteit_id === a.id && x.profiel_id; });
    var act = {
      id: a.id, team: a.team_id, type: a.soort, name: a.naam,
      startDate: a.startdatum, endDate: a.einddatum || '',
      startTime: tijd(a.starttijd), endTime: tijd(a.eindtijd), loc: a.locatie || '',
      ribHeen: a.rib_heen || '', ribTerug: a.rib_terug || '', ribTrailerType: a.rib_trailer_type || undefined,
      trainers: actTrainers.filter(function (x) { return x.activiteit_id === a.id; }).map(function (x) { return persoonNr(x.trainer_id); }),
      ribTonnetjes: a.rib_tonnetjes, geenRibNodig: a.geen_rib_nodig, trainerNodig: a.trainer_nodig,
      geenVerrekening: a.geen_verrekening, rateOverride: a.tarief_afwijking || undefined,
      guests: g.map(function (x) { return { userId: persoonNr(x.profiel_id) }; }),
      guestMembers: g.map(function (x) { return persoonNr(x.profiel_id); })
    };
    act.attendance = maakAanwezigheid(act, att);
    act._aanwezigheidGekoppeld = true;
    return act;
  });

  DB.ribs = ribs.sort(function (a, b) { return a.id - b.id; }).map(function (x) {
    return { id: x.id, nummer: x.nummer, naam: x.naam, type: x.type || '', motor: x.motor || '',
             vermogen: x.vermogen || '', wegtrailer: x.wegtrailer || '', status: x.status };
  });
  DB.ribAssignments = ribToew.map(function (x) {
    return { ribId: x.rib_id, activityId: x.activiteit_id, mbActivityId: x.mb_activiteit_id, dayDate: x.dag };
  });
  DB.mbActivities = mbActs.map(function (x) {
    return { id: x.id, name: x.naam, label: x.label || '', locatie: x.locatie || '', startDate: x.startdatum, endDate: x.einddatum || '',
             contactPersoon: x.contactpersoon || '', email: x.email || '', telefoon: x.telefoon || '',
             ribs: ribToew.filter(function (t) { return t.mb_activiteit_id === x.id; }).map(function (t) { return t.rib_id; }) };
  });

  var ta = {};
  beschikbaar.forEach(function (x) { ta[persoonNr(x.trainer_id) + '_' + x.activiteit_id] = x.status; });
  DB.trainerAvailability = maakBeschikbaarheid(ta);

  // Tarieven: nieuwste eerst, zoals de mockup verwacht
  tarieven.sort(function (a, b) { return b.geldig_vanaf.localeCompare(a.geldig_vanaf); });
  DB.rateHistory = tarieven.map(function (t) {
    var p = profielen.find(function (x) { return x.id === t.gewijzigd_door; });
    return { eenmansHaven: +t.eenmans_haven, eenmansBuiten: +t.eenmans_buiten, tweemansHaven: +t.tweemans_haven,
             tweemansBuiten: +t.tweemans_buiten, ribGebruik: +t.rib_gebruik,
             changedBy: p ? p.naam : '', changedOn: t.geldig_vanaf };
  });
  if (DB.rateHistory.length) {
    var h = DB.rateHistory[0];
    DB.rates = { eenmansHaven: h.eenmansHaven, eenmansBuiten: h.eenmansBuiten, tweemansHaven: h.tweemansHaven,
                 tweemansBuiten: h.tweemansBuiten, ribGebruik: h.ribGebruik };
  }

  // Nieuwe items die lokaal worden aangemaakt krijgen een vrij nummer
  DB.nextId = {
    users: PERSOON_NR.size + 1,
    activities: Math.max(0, ...DB.activities.map(function (a) { return a.id; })) + 100000,
    teams: Math.max(0, ...DB.teams.map(function (t) { return t.id; })) + 1
  };
  DB.nextRibId = Math.max(0, ...DB.ribs.map(function (x) { return x.id; })) + 1;
  DB.nextMbActId = Math.max(0, ...DB.mbActivities.map(function (x) { return x.id; })) + 1;

  zetBasis(); // vanaf hier tellen verschillen als wijziging
}

// ---------- Opslaan: aanwezigheid ----------
// De aanwezigheid van een activiteit is een "slim" object: elke wijziging
// (ja / nee / ?? of verwijderen) wordt meteen naar de database gestuurd.
function maakAanwezigheid(act, start) {
  return new Proxy(start, {
    set: function (doel, sleutel, waarde) {
      var oud = doel[sleutel];
      doel[sleutel] = waarde;
      if (oud !== waarde) slaAanwezigheidOp(act, +sleutel, waarde);
      return true;
    },
    deleteProperty: function (doel, sleutel) {
      delete doel[sleutel];
      verwijderAanwezigheid(act, +sleutel);
      return true;
    }
  });
}

async function slaAanwezigheidOp(act, nr, status) {
  var uuid = PERSOON_UUID.get(nr);
  if (!uuid) return;
  await inWachtrij(async function () {
    verwerk(await sb.from('aanwezigheid').upsert({
      activiteit_id: echtId('activiteiten', act.id), profiel_id: uuid, status: status,
      gewijzigd_door: CU ? CU._uuid : null, gewijzigd_op: new Date().toISOString()
    }), 'Aanwezigheid');
  });
}

async function verwijderAanwezigheid(act, nr) {
  var uuid = PERSOON_UUID.get(nr);
  if (!uuid) return;
  await inWachtrij(async function () {
    verwerk(await sb.from('aanwezigheid').delete().eq('activiteit_id', echtId('activiteiten', act.id)).eq('profiel_id', uuid), 'Aanwezigheid');
  });
}

// ---------- Opslaan: beschikbaarheid trainers ----------
function maakBeschikbaarheid(start) {
  return new Proxy(start, {
    set: function (doel, sleutel, waarde) {
      var oud = doel[sleutel];
      doel[sleutel] = waarde;
      if (oud !== waarde) slaBeschikbaarheidOp(sleutel, waarde);
      return true;
    },
    deleteProperty: function (doel, sleutel) {
      delete doel[sleutel];
      slaBeschikbaarheidOp(sleutel, null);
      return true;
    }
  });
}

async function slaBeschikbaarheidOp(sleutel, status) {
  var delen = String(sleutel).split('_');
  var uuid = PERSOON_UUID.get(+delen[0]), actId = +delen[1];
  if (!uuid || !actId) return;
  await inWachtrij(async function () {
  actId = echtId('activiteiten', actId);
  verwerk(status === 'wel' || status === 'niet'
    ? await sb.from('trainer_beschikbaarheid').upsert({ trainer_id: uuid, activiteit_id: actId, status: status, gewijzigd_op: new Date().toISOString() })
    : await sb.from('trainer_beschikbaarheid').delete().eq('trainer_id', uuid).eq('activiteit_id', actId), 'Beschikbaarheid');
  });
}

// Gelukt: melding. Mislukt: uitleg en de bewaarde stand terugzetten.
function verwerk(res, wat) {
  if (res.error) { console.error(wat, res.error); zetTerug(res.error); }
  else meldOpslag(null, wat);
}

// ---------- Melding bij opslaan ----------
function meldOpslag(fout, wat) {
  var el = document.getElementById('opslag-melding');
  if (!el) return;
  el.textContent = fout ? (wat + ' niet opgeslagen: ' + fout.message) : (wat + ' opgeslagen');
  el.className = 'opslag-melding ' + (fout ? 'fout' : 'ok');
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.className = 'opslag-melding'; }, fout ? 8000 : 2000);
  if (fout) console.error(wat, fout);
}
