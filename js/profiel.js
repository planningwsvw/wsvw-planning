// ======= PROFILE =======

// ══════════════════════════════════════════════════════════════
// AGENDA EXPORT (ICS)
// ══════════════════════════════════════════════════════════════
function icsDate(dateStr, timeStr) {
  // Returns YYYYMMDDTHHmmss (local) for ICS
  var d = (dateStr||'').replace(/-/g,'');
  if (!timeStr) return d;
  var t = (timeStr||'10:00').replace(':','') + '00';
  return d + 'T' + t + '00';
}

function icsEscape(s) {
  return (s||'').replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
}

function icsUid(prefix, id) {
  return prefix + '-' + id + '-wsvw@jaarkalender';
}

function buildIcsEvents(events) {
  // events: [{uid, summary, description, dtstart, dtend, location}]
  var lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//WSVW Jaarkalender//NL','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  events.forEach(ev => {
    lines.push('BEGIN:VEVENT');
    lines.push('UID:' + ev.uid);
    lines.push('DTSTAMP:' + icsDate(new Date().toISOString().slice(0,10), new Date().toTimeString().slice(0,5)));
    lines.push('DTSTART:' + ev.dtstart);
    lines.push('DTEND:' + ev.dtend);
    lines.push('SUMMARY:' + icsEscape(ev.summary));
    if (ev.description) lines.push('DESCRIPTION:' + icsEscape(ev.description));
    if (ev.location)    lines.push('LOCATION:' + icsEscape(ev.location));
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function downloadIcs(filename, icsContent) {
  var blob = new Blob([icsContent], {type:'text/calendar;charset=utf-8'});
  var url  = URL.createObjectURL(blob);
  var a    = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(function(){ document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
}

function getIcsEventsForUser(u, type) {
  // type: 'ja' | 'trainer-wel' | 'trainer-bezet'
  var events = [];
  var today  = new Date().toISOString().slice(0,10);

  if (type === 'ja') {
    // Collect activities where u has 'ja' (own or as guest)
    DB.activities.forEach(act => {
      if ((act.attendance[u.id]||'??') !== 'ja') return;
      var team = DB.teams.find(t=>t.id===act.team)||{name:'WSVW'};
      var isGuest = (act.guests||[]).some(g=>g.userId===u.id);
      var guestTag = isGuest ? ' [gast]' : '';
      var dtstart = icsDate(act.startDate, act.startTime);
      var endDate = act.endDate||act.startDate;
      var dtend   = icsDate(endDate, act.endTime||'18:00');
      events.push({
        uid: icsUid('ja', act.id+'-'+u.id),
        summary: '⛵ ' + act.name + guestTag + ' (' + team.name + ')',
        description: 'Team: ' + team.name + '\\nType: ' + (act.type==='wedstrijd'?'Wedstrijd':'Training') + '\\nLocatie: ' + (act.loc||'WSVW') + (isGuest?'\\n[Als gast-teamlid]':''),
        dtstart, dtend,
        location: act.loc||'WSVW'
      });
    });
    // Also for children (Ouder)
    if (isOuder(u)) {
      (u.linked||[]).forEach(childId => {
        var child = DB.users.find(x=>x.id===childId);
        if (!child) return;
        DB.activities.forEach(act => {
          if ((act.attendance[childId]||'??') !== 'ja') return;
          var team = DB.teams.find(t=>t.id===act.team)||{name:'WSVW'};
          var dtstart = icsDate(act.startDate, act.startTime);
          var dtend   = icsDate(act.endDate||act.startDate, act.endTime||'18:00');
          events.push({
            uid: icsUid('ja-kind', act.id+'-'+childId),
            summary: '⛵ ' + act.name + ' (' + team.name + ') – ' + child.name,
            description: 'Kind: ' + child.name + '\\nTeam: ' + team.name + '\\nLocatie: ' + (act.loc||'WSVW'),
            dtstart, dtend, location: act.loc||'WSVW'
          });
        });
      });
    }

  } else if (type === 'trainer-wel') {
    DB.activities.forEach(act => {
      if (act.trainerNodig === false) return;
      var key = u.id + '_' + act.id;
      if (DB.trainerAvailability[key] !== 'wel') return;
      var team = DB.teams.find(t=>t.id===act.team)||{name:'WSVW'};
      var dtstart = icsDate(act.startDate, act.startTime);
      var dtend   = icsDate(act.endDate||act.startDate, act.endTime||'18:00');
      events.push({
        uid: icsUid('wel', act.id+'-'+u.id),
        summary: '🟢 Beschikbaar: ' + act.name + ' (' + team.name + ')',
        description: 'Beschikbaarheid opgegeven: Wel\\nTeam: ' + team.name + '\\nLocatie: ' + (act.loc||'WSVW'),
        dtstart, dtend, location: act.loc||'WSVW'
      });
    });

  } else if (type === 'trainer-bezet') {
    DB.activities.forEach(act => {
      if (!(act.trainers||[]).includes(u.id)) return;
      var team = DB.teams.find(t=>t.id===act.team)||{name:'WSVW'};
      var dtstart = icsDate(act.startDate, act.startTime);
      var dtend   = icsDate(act.endDate||act.startDate, act.endTime||'18:00');
      events.push({
        uid: icsUid('bezet', act.id+'-'+u.id),
        summary: '✅ Ingepland: ' + act.name + ' (' + team.name + ')',
        description: 'Trainer ingepland als: ' + (CU.kwalificatie||'trainer') + '\\nTeam: ' + team.name + '\\nLocatie: ' + (act.loc||'WSVW'),
        dtstart, dtend, location: act.loc||'WSVW'
      });
    });
  }

  if (type === 'tm-activiteiten') {
    DB.activities.forEach(act => {
      if (!(CU.managedTeams||[]).includes(act.team)) return;
      var team = DB.teams.find(t=>t.id===act.team)||{name:'WSVW'};
      var dtstart = icsDate(act.startDate, act.startTime);
      var dtend   = icsDate(act.endDate||act.startDate, act.endTime||'18:00');
      var c = attCounts(act);
      events.push({
        uid: icsUid('tm', act.id+'-'+u.id),
        summary: '👔 ' + act.name + ' (' + team.name + ')',
        description: 'Team: '+team.name+'\nJa:'+c.yes+' Nee:'+c.no+' ??:'+c.q+'\nLocatie: '+(act.loc||'WSVW'),
        dtstart, dtend, location: act.loc||'WSVW'
      });
    });
  }

  return events;
}

function exportAgenda(type) {
  var events = getIcsEventsForUser(CU, type);
  if (events.length === 0) {
    showConfirm('Geen activiteiten', 'Er zijn geen activiteiten om te exporteren voor dit overzicht.', 'OK', null, false);
    return;
  }
  var labels = {'ja':'aanwezigheid','trainer-wel':'beschikbaarheid-wel','trainer-bezet':'ingepland-bezet'};
  var filename = 'WSVW-' + labels[type] + '-' + CU.name.replace(/\s+/g,'-') + '.ics';
  downloadIcs(filename, buildIcsEvents(events));
}

function renderAgendaExportCard() {
  var card  = document.getElementById('agenda-export-card');
  var btns  = document.getElementById('agenda-export-btns');
  var instr = document.getElementById('agenda-import-instructions');
  if (!card || !btns) return;

  var pref = CU.agendaPref || '';
  var canUseAgenda = isTeamlid(CU)||isOuder(CU)||isTrainer(CU)||isTM(CU);
  var showCard = canUseAgenda && pref;
  card.style.display = showCard ? '' : 'none';
  if (!showCard) return;

  // Export buttons based on role
  var exportItems = [];
  if (isTeamlid(CU) || isOuder(CU)) {
    exportItems.push({type:'ja', label:'📥 Mijn aanwezigheid (.ics)'});
  }
  if (isTM(CU)) {
    exportItems.push({type:'tm-activiteiten', label:'📥 Mijn teamactiviteiten (.ics)'});
  }
  if (isTrainer(CU)) {
    exportItems.push({type:'trainer-wel',   label:'📥 Beschikbaarheid – Wel (.ics)'});
    exportItems.push({type:'trainer-bezet', label:'📥 Ingepland – Bezet (.ics)'});
  }

  btns.innerHTML = exportItems.map(it =>
    `<button class="btn btn-primary" style="font-size:12px" onclick="exportAgenda('${it.type}')">${it.label}</button>`
  ).join('');

  // Platform-specific instructions
  var instrMap = {
    ios: `<strong>Apple Agenda (iOS / macOS)</strong><br>
1. Download het .ics-bestand via de knop hierboven.<br>
2. Open het bestand op je iPhone/iPad – tik op "Voeg toe aan Agenda".<br>
3. Op macOS: dubbelklik op het bestand, kies de doelkalender.<br>
<em>Tip: herhaal dit na een wijziging in de tool voor een bijgewerkte versie.</em>`,
    google: `<strong>Google Agenda (Android)</strong><br>
1. Download het .ics-bestand via de knop hierboven.<br>
2. Ga naar <a href="https://calendar.google.com" target="_blank">calendar.google.com</a> op je computer.<br>
3. Klik op het tandwiel (⚙) → Instellingen → Agenda importeren → kies het .ics-bestand.<br>
4. Op Android synchroniseert Google Agenda automatisch na de import.<br>
<em>Tip: herhaal dit na een wijziging in de tool voor een bijgewerkte versie.</em>`,
    outlook: `<strong>Outlook / Windows Agenda</strong><br>
1. Download het .ics-bestand via de knop hierboven.<br>
2. Dubbelklik op het bestand → Outlook opent automatisch → klik "Importeren".<br>
3. In Outlook Web: Ga naar Agenda → Kalender toevoegen → Uit bestand.<br>
<em>Tip: herhaal dit na een wijziging in de tool voor een bijgewerkte versie.</em>`
  };

  instr.innerHTML = instrMap[pref] || '';
}

var _jaOvToonVerleden = false;

function toggleJaOverzichtVerleden() {
  _jaOvToonVerleden = !_jaOvToonVerleden;
  var btn = document.getElementById('ja-ov-verleden-btn');
  if (btn) btn.textContent = _jaOvToonVerleden ? '🔼 Verberg verleden' : '📜 Toon verleden';
  renderJaOverzicht();
}

function renderJaOverzicht() {
  var wrap = document.getElementById('ja-overzicht-wrap');
  var tbody = document.getElementById('ja-overzicht-tbody');
  var empty = document.getElementById('ja-overzicht-empty');
  var childCol = document.getElementById('ja-ov-child-col');
  if (!wrap || !tbody) return;

  // Collect pairs where attendance is 'ja'
  var pairs = [];
  // Fix: isOuderView = active role is Ouder, regardless of extra roles
  var isOuderView = isOuder(CU) && !isBasisAdmin(CU) && !isTC(CU);

  if (isOuderView) {
    if (childCol) childCol.textContent = 'Kind';
    wrap.style.display = '';
    // Collect linked children; also include self if CU also has Teamlid role
    var childIds = [...(CU.linked||[])];
    if (isTeamlid(CU) || CU.role === 'Teamlid' || (CU.extraRoles||[]).includes('Teamlid')) {
      if (!childIds.includes(CU.id)) childIds.push(CU.id);
    }
    var children = childIds.map(lid => DB.users.find(u => u.id === lid)).filter(Boolean);
    DB.activities.forEach(act => {
      children.forEach(child => {
        // Reguliere aanwezigheid
        if ((act.attendance[child.id]||'??') === 'ja')
          pairs.push({uid: child.id, act, childName: child.id === CU.id ? '(eigen)' : child.name, isGuest: false});
        // Als gast-teamlid toegevoegd
        if ((act.guestMembers||[]).includes(child.id))
          pairs.push({uid: child.id, act, childName: child.id === CU.id ? '(eigen)' : child.name, isGuest: true});
      });
    });
  } else if (isTeamlid(CU)) {
    if (childCol) childCol.textContent = 'Gast?';
    wrap.style.display = '';
    DB.activities.forEach(act => {
      if ((act.attendance[CU.id]||'??') === 'ja')
        pairs.push({uid: CU.id, act, childName: '', isGuest: false});
      // Als gast-teamlid
      if ((act.guestMembers||[]).includes(CU.id))
        pairs.push({uid: CU.id, act, childName: 'Gast', isGuest: true});
    });
  } else {
    wrap.style.display = 'none';
    return;
  }

  // Altijd zichtbaar voor Teamlid / Ouder
  wrap.style.display = '';

  var todayStr = new Date().toISOString().slice(0,10);
  pairs.sort((a,b) => a.act.startDate.localeCompare(b.act.startDate));

  // Standaard: alleen vandaag en toekomst; verleden achter de knop
  var visiblePairs = _jaOvToonVerleden ? pairs : pairs.filter(p => p.act.startDate >= todayStr);

  if (visiblePairs.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = '';
    empty.textContent = _jaOvToonVerleden
      ? 'Geen activiteiten met aanwezigheid Ja gevonden.'
      : 'Geen aankomende activiteiten met aanwezigheid Ja. Gebruik "Toon verleden" om eerdere activiteiten te zien.';
  } else {
    empty.style.display = 'none';
    tbody.innerHTML = visiblePairs.map((p, i) => {
      var team = DB.teams.find(t => t.id === p.act.team) || {name:'?'};
      var isPast = p.act.startDate < todayStr;
      var rowStyle = isPast
        ? 'opacity:0.6;background:#f5f5f5;'
        : (i%2===0 ? 'background:#fff;' : 'background:#f8f9fa;');
      var pastBadge = isPast ? '<span style="font-size:10px;color:var(--gray-500);margin-left:4px">(verleden)</span>' : '';
      var guestBadge = p.isGuest ? ' <span style="font-size:10px;background:var(--amber-light);color:var(--amber);padding:1px 6px;border-radius:8px">gast</span>' : '';
      return `<tr style="border-bottom:1px solid var(--gray-200);${rowStyle}">
        <td style="padding:5px 10px">${fmtDate(p.act.startDate)}${pastBadge}</td>
        <td style="padding:5px 10px"><strong>${p.act.name}</strong>${guestBadge}</td>
        <td style="padding:5px 10px">${team.name}</td>
        <td style="padding:5px 10px">${p.act.startTime}–${p.act.endTime}</td>
        <td style="padding:5px 10px">${p.act.loc||'WSVW'}</td>
        <td style="padding:5px 10px">${p.childName||''}</td>
      </tr>`;
    }).join('');
  }
}

function loadProfile() {
  document.getElementById('pp-name').value = CU.name;
  document.getElementById('pp-email').value = CU.email;
  var prefSel = document.getElementById('pp-agenda-pref');
  if (prefSel) prefSel.value = CU.agendaPref || '';
  document.getElementById('pp-pass').value = '';
  var showContact = CU.requireContact !== false; // default show if not set
  document.getElementById('pp-contact-section').style.display = showContact ? '' : 'none';
  if (showContact) {
    document.getElementById('pp-contact').value = CU.contact || '';
    document.getElementById('pp-phone').value = CU.phone || '';
  }
}

async function saveProfile() {
  var np = document.getElementById('pp-pass').value;
  if (np && np.length < 8) { showConfirm('Wachtwoord te kort', 'Kies een wachtwoord van minstens 8 tekens.', 'OK', null, false); return; }
  CU.name = document.getElementById('pp-name').value.trim() || CU.name;
  var prefSel = document.getElementById('pp-agenda-pref');
  if (prefSel) CU.agendaPref = prefSel.value;
  if (document.getElementById('pp-contact-section').style.display !== 'none') {
    CU.contact = document.getElementById('pp-contact').value.trim();
    CU.phone = document.getElementById('pp-phone').value.trim();
  }
  document.getElementById('topbar-user').textContent = CU.name;
  if (!await bewaar()) return;
  if (np) {
    var res = await sb.auth.updateUser({ password: np });
    if (res.error) { showConfirm('Wachtwoord niet gewijzigd', wachtwoordFout(res.error), 'OK', null, false); return; }
    document.getElementById('pp-pass').value = '';
  }
  var msg = document.getElementById('profile-saved');
  msg.textContent = np ? '✓ Profiel en nieuw wachtwoord opgeslagen' : '✓ Profiel opgeslagen';
  msg.classList.remove('hidden');
  setTimeout(() => msg.classList.add('hidden'), 4000);
  renderAgendaExportCard();
}

function wachtwoordFout(f) {
  if (f.code === 'same_password') return 'Dit is al je huidige wachtwoord.';
  if (f.code === 'weak_password') return 'Dit wachtwoord is te eenvoudig. Kies een langer wachtwoord.';
  if (f.code === 'reauthentication_needed') return 'Log eerst uit en opnieuw in, en probeer het dan nog eens.';
  return 'Het wijzigen is niet gelukt: ' + f.message;
}
