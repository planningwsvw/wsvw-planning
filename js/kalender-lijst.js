// ======= KALENDER ALS LIJST (telefoon) =======
// Komende activiteiten onder elkaar, met Ja / Nee / ?? er direct bij.
// Alleen zichtbaar op smalle schermen (zie css/mobiel.css).

var LIJST_STAP = 15;
var _lijstAantal = LIJST_STAP;

function kiesKalWeergave(w) {
  document.getElementById('page-kalender').classList.toggle('toont-lijst', w === 'lijst');
  document.getElementById('kal-knop-lijst').setAttribute('aria-pressed', w === 'lijst');
  document.getElementById('kal-knop-maand').setAttribute('aria-pressed', w !== 'lijst');
}

function lokaleDatum(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function lijstTekst(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderKalenderLijst() {
  var el = document.getElementById('kal-lijst');
  if (!el || !CU) return;
  var vandaag = lokaleDatum(new Date());
  var filter = document.getElementById('cal-team-sel').value || 'all';
  var teams = teamsVisibleFor(CU).map(function (t) { return t.id; });

  var items = DB.activities.filter(function (a) {
    return teams.includes(a.team) && (filter === 'all' || a.team == filter) && (a.endDate || a.startDate) >= vandaag;
  }).map(function (a) { return { datum: a.startDate, tijd: a.startTime, act: a }; });
  if (isMbActVisibleOnCal(CU)) (DB.mbActivities || []).forEach(function (m) {
    if (m.startDate && (m.endDate || m.startDate) >= vandaag) items.push({ datum: m.startDate, tijd: '', mb: m });
  });
  items.sort(function (x, y) { return (x.datum + x.tijd).localeCompare(y.datum + y.tijd); });

  if (!items.length) {
    el.innerHTML = '<div class="lijst-leeg">Er staan geen komende activiteiten gepland.</div>';
    return;
  }
  var html = '', maand = '';
  items.slice(0, _lijstAantal).forEach(function (it) {
    var d = new Date(it.datum + 'T00:00:00');
    var m = MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    if (m !== maand) { html += '<div class="lijst-maand">' + m + '</div>'; maand = m; }
    html += it.act ? lijstActiviteit(it.act, d) : lijstMbActiviteit(it.mb, d);
  });
  if (items.length > _lijstAantal) {
    html += '<button class="btn btn-secondary lijst-meer" onclick="_lijstAantal+=LIJST_STAP;renderKalenderLijst()">Toon meer (nog ' + (items.length - _lijstAantal) + ')</button>';
  }
  el.innerHTML = html;
}

function lijstDatum(d) {
  return '<span class="lijst-datum">' + DAYS[(d.getDay() + 6) % 7] + '<b>' + d.getDate() + '</b></span>';
}

function lijstTotEnMet(einde, start) {
  if (!einde || einde === start) return '';
  var e = new Date(einde + 'T00:00:00');
  return 't/m ' + e.getDate() + ' ' + MONTHS[e.getMonth()].toLowerCase() + ' · ';
}

function lijstActiviteit(a, d) {
  var team = DB.teams.find(function (t) { return t.id === a.team; }) || { name: '?' };
  var c = attCounts(a);
  var html = '<div class="lijst-kaart" style="border-left-color:' + getTeamTextColor(a.team) + '">' +
    '<button class="lijst-kop" onclick="openModal(' + a.id + ')">' + lijstDatum(d) +
    '<span class="lijst-info"><span class="lijst-naam">' + (a.type === 'wedstrijd' ? '🏁 ' : '') + lijstTekst(a.name) + '</span>' +
    '<span class="lijst-sub">' + lijstTekst(team.name) + ' · ' + lijstTotEnMet(a.endDate, a.startDate) +
      a.startTime + '–' + a.endTime + '</span>' +
    '<span class="lijst-sub">📍 ' + lijstTekst(a.loc || 'WSVW') + '</span>' +
    // Ouders en teamleden mogen alleen hun eigen aanwezigheid zien, dus een telling zou voor hen niet kloppen
    (isOuder(CU) || isTeamlid(CU) ? '' :
      '<span class="lijst-telling"><span class="att-mini-pill att-yes">✓ ' + c.yes + '</span>' +
      '<span class="att-mini-pill att-no">✗ ' + c.no + '</span><span class="att-mini-pill att-q">?? ' + c.q + '</span></span>') +
    '</span></button>';
  eigenAanwezigheidIds(a).forEach(function (uid) {
    var lid = DB.users.find(function (u) { return u.id === uid; });
    var nu = a.attendance[uid] || '??';
    function knop(waarde, tekst, klasse) {
      return '<button class="att-btn' + (nu === waarde ? ' ' + klasse : '') + '" aria-pressed="' + (nu === waarde) +
        '" onclick="lijstAanwezig(' + a.id + ',' + uid + ',\'' + waarde + '\')">' + tekst + '</button>';
    }
    html += '<div class="lijst-aanw">' +
      (uid !== CU.id && lid ? '<div class="lijst-kind">' + lijstTekst(lid.name) + '</div>' : '') +
      '<div class="att-btns">' + knop('ja', '✓ Ja', 'active-ja') + knop('nee', '✗ Nee', 'active-nee') + knop('??', '??', 'active-q') + '</div></div>';
  });
  return html + '</div>';
}

function lijstMbActiviteit(m, d) {
  return '<div class="lijst-kaart" style="border-left-color:var(--amber)"><button class="lijst-kop" onclick="openMbActInfoModal(' + m.id + ')">' +
    lijstDatum(d) + '<span class="lijst-info"><span class="lijst-naam">🚣 ' + lijstTekst(m.name) + '</span><span class="lijst-sub">' +
    lijstTotEnMet(m.endDate, m.startDate) + lijstTekst(m.label || 'Overige rib inzet') + '</span></span></button></div>';
}

function lijstAanwezig(actId, uid, waarde) {
  currentActId = actId;
  setAttFor(uid, waarde); // slaat op en tekent de kalender en deze lijst opnieuw
}

kiesKalWeergave('lijst');
