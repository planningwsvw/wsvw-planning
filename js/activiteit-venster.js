// ======= MODAL =======
function openModal(actId) {
  var act = DB.activities.find(a => a.id === actId);
  if (!act) return;
  currentActId = actId;

  var teamName = (DB.teams.find(t => t.id === act.team) || {name:'?'}).name;
  document.getElementById('modal-title').textContent = act.name;

  var typeBadge = act.type === 'wedstrijd'
    ? '<span class="type-badge type-wedstrijd">🏁 Wedstrijd</span>'
    : '<span class="type-badge type-training">⛵ Training</span>';
  document.getElementById('modal-type-badge').innerHTML = typeBadge;

  var dateStr = fmtDate(act.startDate);
  if (act.endDate) dateStr += ' t/m ' + fmtDate(act.endDate);
  var trainerNames = (act.trainers||[]).map(tid => (DB.users.find(u=>u.id===tid)||{name:'?'}).name).join(', ');
  var trainerLine = trainerNames ? `<br>👤 Trainer(s): <strong>${trainerNames}</strong>` : '';
  // Show all TMs assigned to this team
  var teamManagers = DB.users.filter(u => u.status === 'actief' && (u.managedTeams||[]).includes(act.team));
  var tmLine = teamManagers.length ? `<br>👔 Teammanager(s): <strong>${teamManagers.map(u=>u.name).join(', ')}</strong>` : '';
  // Rib(s) coupled to this activity
  var ribLabel = getRibLabelForActivity(act.id, null);
  var ribLine = act.geenRibNodig
    ? '<br>⚪ Rib: <span style="color:var(--gray-500)">Geen rib gereserveerd</span>'
    : (ribLabel ? `<br>🚤 Rib: <strong>${ribLabel}</strong>` : '');
  document.getElementById('modal-meta').innerHTML =
    `📅 ${dateStr}<br>🕐 ${act.startTime} – ${act.endTime}<br>📍 ${act.loc || 'WSVW'}<br>🏆 ${teamName}${tmLine}${trainerLine}${ribLine}`;

  // Rib – only TM can edit
  var ribSec = document.getElementById('modal-rib-section');
  if (act.loc && act.loc.toLowerCase() !== 'wsvw') {
    ribSec.classList.remove('hidden');
    var heen = document.getElementById('modal-rib-heen');
    var terug = document.getElementById('modal-rib-terug');
    heen.value = act.ribHeen || '';
    terug.value = act.ribTerug || '';
    var canEditRib = isTM(CU) && (CU.managedTeams||[]).includes(act.team);
    heen.readOnly = !canEditRib;
    terug.readOnly = !canEditRib;
    heen.style.background = canEditRib ? '' : 'var(--gray-50)';
    terug.style.background = canEditRib ? '' : 'var(--gray-50)';
    // Use direct property assignment so each openModal() fully overwrites previous handlers
    var ribWarnMsg = 'Rib transport invullen is alleen mogelijk met teammanager rechten.';
    if (canEditRib) {
      heen.onclick = null;
      terug.onclick = null;
      heen.onfocus = null;
      terug.onfocus = null;
    } else {
      heen.onfocus = function() { this.blur(); showConfirm('Alleen teammanager', ribWarnMsg, 'OK', null, false); };
      terug.onfocus = function() { this.blur(); showConfirm('Alleen teammanager', ribWarnMsg, 'OK', null, false); };
      heen.onclick = function() { showConfirm('Alleen teammanager', ribWarnMsg, 'OK', null, false); };
      terug.onclick = function() { showConfirm('Alleen teammanager', ribWarnMsg, 'OK', null, false); };
    }
    updateRibIndicators(act);
  } else {
    ribSec.classList.add('hidden');
  }

  // Members
  var members = DB.users.filter(u => u.role === 'Teamlid' && userWasInTeamOn(u, act.team, act.startDate) && u.status === 'actief');
  var canSeeNames = !isTeamlid(CU) && !isOuder(CU); // Trainer also sees names (read-only)
  // TM can mutate attendance up to 7 days after the activity (or last day of multiday)
  var actLastDate = act.endDate || act.startDate;
  var cutoffDate = new Date(actLastDate + 'T00:00:00');
  cutoffDate.setDate(cutoffDate.getDate() + 7);
  var today0 = new Date(); today0.setHours(0,0,0,0);
  var tmCanMutate = isTM(CU) && (CU.managedTeams||[]).includes(act.team) && today0 <= cutoffDate;
  var canSeeOwnTeam = CU.team === act.team || isOuder(CU);

  var html = '';
  if (canSeeNames) {
    var team = DB.teams.find(t => t.id === act.team);
    members.forEach(m => {
      var att = act.attendance[m.id] || '??';
      var cls = att === 'ja' ? 'att-yes' : att === 'nee' ? 'att-no' : 'att-q';
      var partnerTag = '';
      if (team && team.bootType === 'tweemans' && m.bootpartner) {
        var bp = DB.users.find(u => u.id === m.bootpartner);
        if (bp) partnerTag = ` <span style="font-size:10px;color:var(--gray-500);background:var(--gray-100);padding:1px 5px;border-radius:8px">boot: ${bp.name}</span>`;
      }
      var tmBtns = tmCanMutate
        ? `<span style="display:inline-flex;gap:3px;margin-left:8px">
             <button class="att-btn att-k-ja att-btn-uid-${m.id} ${att==='ja'?'active-ja':''}" onclick="setAttFor(${m.id},'ja')" style="font-size:10px;padding:2px 6px;border-radius:4px">Ja</button>
             <button class="att-btn att-k-nee att-btn-uid-${m.id} ${att==='nee'?'active-nee':''}" onclick="setAttFor(${m.id},'nee')" style="font-size:10px;padding:2px 6px;border-radius:4px">Nee</button>
             <button class="att-btn att-k-q att-btn-uid-${m.id} ${att==='??'?'active-q':''}" onclick="setAttFor(${m.id},'??')" style="font-size:10px;padding:2px 6px;border-radius:4px">??</button>
           </span>` : '';
      html += `<div class="member-row"><span>${m.name}${partnerTag}</span><span class="att-label ${cls}">${att}</span>${tmBtns}</div>`;
    });
    // Ouders linked
    DB.users.filter(u => isOuder(u) && (u.linked||[]).some(lid => members.find(m => m.id === lid))).forEach(o => {
      html += `<div class="member-row" style="font-size:12px;color:var(--gray-500)"><span>👤 ${o.name} (ouder)</span></div>`;
    });
  } else {
    var c = attCounts(act);
    html = `<div class="att-mini" style="gap:8px;font-size:13px">
      <span class="att-mini-pill att-yes" style="font-size:12px;padding:4px 10px">✓ Aanwezig: ${c.yes}</span>
      <span class="att-mini-pill att-no" style="font-size:12px;padding:4px 10px">✗ Afwezig: ${c.no}</span>
      <span class="att-mini-pill att-q" style="font-size:12px;padding:4px 10px">?? Onbekend: ${c.q}</span>
    </div>`;
  }
  document.getElementById('modal-members').innerHTML = html;
  populateGuestSection(act);

  // Own attendance: show if teamlid in this team, or ouder with linked member(s) in this team
  var attUserIds = [];
  if (isTeamlid(CU) && userWasInTeamOn(CU, act.team, act.startDate)) { attUserIds = [CU.id]; }
  if (isOuder(CU)) {
    var linkedInTeam = (CU.linked||[]).filter(lid => {
      var m = DB.users.find(x => x.id === lid);
      return m && userWasInTeamOn(m, act.team, act.startDate) && m.status === 'actief';
    });
    attUserIds = linkedInTeam;
  }

  // Lock attendance for past activities (non-admin/TM)
  if (isPastDate(act.startDate) && !isBasisAdmin(CU) && !isTM(CU)) attUserIds = [];

  var ownSec = document.getElementById('modal-own-att');
  var rowsEl = document.getElementById('modal-own-att-rows');
  if (attUserIds.length > 0) {
    ownSec.classList.remove('hidden');
    var multiChild = attUserIds.length > 1;
    rowsEl.innerHTML = attUserIds.map(uid => {
      var member = DB.users.find(u => u.id === uid);
      var cur = act.attendance[uid] || '??';
      var label = multiChild ? `<div style="font-size:12px;color:var(--gray-700);font-weight:500;margin-bottom:4px">${member ? member.name : ''}</div>` : '<div style="font-size:12px;color:var(--gray-500);margin-bottom:4px">Jouw aanwezigheid:</div>';
      return `<div style="margin-bottom:${multiChild ? '10px' : '0'}">
        ${label}
        <div class="att-btns">
          <button class="att-btn att-btn-uid-${uid} att-k-ja${cur === 'ja' ? ' active-ja' : ''}" onclick="setAttFor(${uid},'ja')">✓ Ja</button>
          <button class="att-btn att-btn-uid-${uid} att-k-nee${cur === 'nee' ? ' active-nee' : ''}" onclick="setAttFor(${uid},'nee')">✗ Nee</button>
          <button class="att-btn att-btn-uid-${uid} att-k-q${cur === '??' ? ' active-q' : ''}" onclick="setAttFor(${uid},'??')">? ??</button>
        </div>
      </div>`;
    }).join('');
  } else {
    ownSec.classList.add('hidden');
    rowsEl.innerHTML = '';
  }

  document.getElementById('act-modal').classList.remove('hidden');
}

function updateRibIndicators(act) {
  document.getElementById('rib-heen-ind').innerHTML = act.ribHeen
    ? `<span class="rib-ok">✓ ingevuld</span>` : `<span class="rib-missing">⚠ leeg</span>`;
  document.getElementById('rib-terug-ind').innerHTML = act.ribTerug
    ? `<span class="rib-ok">✓ ingevuld</span>` : `<span class="rib-missing">⚠ leeg</span>`;
}

function saveRib() {
  var act = DB.activities.find(a => a.id === currentActId);
  if (!act) return;
  act.ribHeen = document.getElementById('modal-rib-heen').value;
  act.ribTerug = document.getElementById('modal-rib-terug').value;
  updateRibIndicators(act);
}

function setAttFor(uid, val) {
  var act = DB.activities.find(a => a.id === currentActId);
  if (!act) return;

  // Double-booking check for Teamlid (only warn when setting to 'ja')
  if (val === 'ja') {
    var sameDay = DB.activities.filter(a =>
      a.id !== currentActId &&
      a.startDate === act.startDate &&
      (a.attendance[uid] || '??') === 'ja'
    );
    if (sameDay.length > 0) {
      var names = sameDay.map(a => a.name).join(', ');
      showConfirm(
        'Dubbele deelname',
        'Dit teamlid staat al op "Ja" bij: ' + names + ' op dezelfde dag (' + fmtDate(act.startDate) + '). Wil je toch doorgaan?',
        'Ja, doorgaan',
        function() {
          act.attendance[uid] = val;
          _refreshAttButtons(uid, val);
          renderCalendar(); renderActivities(); renderJaOverzicht();
        },
        false
      );
      return;
    }
  }

  act.attendance[uid] = val;
  // Update button states for this child only
  _refreshAttButtons(uid, val);
  renderCalendar();
  renderActivities();
  renderJaOverzicht();
}

function _refreshAttButtons(uid, val) {
  document.querySelectorAll('.att-btn-uid-' + uid).forEach(btn => {
    btn.className = btn.className.replace(/ active-(ja|nee|q)/g, '');
  });
  var activeClass = val === 'ja' ? ' active-ja' : val === 'nee' ? ' active-nee' : ' active-q';
  var kClass = val === 'ja' ? 'att-k-ja' : val === 'nee' ? 'att-k-nee' : 'att-k-q';
  var btn = document.querySelector('.att-btn-uid-' + uid + '.' + kClass);
  if (btn) btn.className += activeClass;
}




// ══════════════════════════════════════════════════════════════════════════
// RIBS & TRAILERS
// ══════════════════════════════════════════════════════════════════════════


var _ribEditId  = null;
var _ribCalYear = new Date().getFullYear();
var _ribCalMonth= new Date().getMonth(); // 0-based
var _ribAssignRibId = null;
var _ribAssignActId = null;
var _ribAssignDayDate = null; // pre-set day when opening from calendar

// ── View switcher ─────────────────────────────────────────────────────────
function showRibView(view) {
  ['beheer','beschikbaar','toewijzing','shortlist','mbact'].forEach(v => {
    var el  = document.getElementById('rib-view-'  + v);
    var btn = document.getElementById('rib-btn-'   + v);
    if (el)  el.style.display  = v === view ? '' : 'none';
    if (btn) { btn.className = 'btn ' + (v === view ? 'btn-primary' : 'btn-secondary'); btn.style.fontSize='12px'; }
  });
  var shortlistBtn = document.getElementById('rib-btn-shortlist');
  if (shortlistBtn) shortlistBtn.style.display = canSeeRibs(CU) ? '' : 'none';
  var addBtn = document.getElementById('rib-add-btn');
  if (addBtn) addBtn.style.display = (canManageRibs(CU) && view !== 'mbact') ? '' : 'none';
  // Show herzien toggle only for managers, on beschikbaar view
  var hz = document.getElementById('rib-herzien-btn');
  if (hz) hz.style.display = (canManageRibs(CU) && view==='beschikbaar') ? '' : 'none';
  // Show export buttons only on mbact view for MB
  var expBtns = document.getElementById('mb-export-btns');
  if (expBtns) expBtns.style.display = (isMaterialbeheerder(CU) && view==='mbact') ? '' : 'none';
  // Show MB activiteiten button only for MB
  var mbBtn = document.getElementById('rib-btn-mbact');
  if (mbBtn) mbBtn.style.display = isMaterialbeheerder(CU) ? '' : 'none';
  if (view === 'beheer')      renderRibBeheer();
  if (view === 'beschikbaar') renderRibBeschikbaar();
  if (view === 'toewijzing')  renderRibToewijzing();
  if (view === 'shortlist')   renderRibShortlist();
  if (view === 'mbact')       renderMbActTable();
}

function renderRibs() {
  // Knoppen zichtbaarheid initialiseren
  var mbBtn = document.getElementById('rib-btn-mbact');
  if (mbBtn) mbBtn.style.display = isMaterialbeheerder(CU) ? '' : 'none';
  var shortlistBtn = document.getElementById('rib-btn-shortlist');
  if (shortlistBtn) shortlistBtn.style.display = canSeeRibs(CU) ? '' : 'none';
  if (isMaterialbeheerder(CU)) showRibView('shortlist');
  else showRibView('beschikbaar');
}

// ── Status helpers ────────────────────────────────────────────────────────
function getRibStatus(rib) {
  if (rib.status === 'in onderhoud' || rib.status === 'defect') return rib.status;
  // Rib is 'toegewezen' only if it has future or current-day assignments
  var today = new Date().toISOString().slice(0,10);
  var assigned = DB.ribAssignments.some(a => a.ribId === rib.id && (a.dayDate||'9999') >= today);
  // Ook MB-activiteiten tellen mee voor toegewezen status
  if (!assigned) assigned = (DB.mbActivities||[]).some(a => (a.ribs||[]).includes(rib.id) && (a.endDate||a.startDate) >= today);
  return assigned ? 'toegewezen' : 'beschikbaar';
}

function ribStatusBadge(status) {
  var map = { 'beschikbaar':['#1a7a3b','#e8f5ed'], 'toegewezen':['#1971C2','#dbe4ff'],
              'in onderhoud':['#b45309','#fef3c7'], 'defect':['#991b1b','#fee2e2'] };
  var c = map[status] || ['#555','#eee'];
  return `<span style="font-size:11px;font-weight:600;padding:2px 8px;border-radius:10px;color:${c[0]};background:${c[1]}">${status}</span>`;
}

// ── Calendar navigation ───────────────────────────────────────────────────
function ribCalPrev()  { _ribCalMonth--; if (_ribCalMonth<0){_ribCalMonth=11;_ribCalYear--;} renderRibBeschikbaar(); }
function ribCalNext()  { _ribCalMonth++; if (_ribCalMonth>11){_ribCalMonth=0; _ribCalYear++;} renderRibBeschikbaar(); }
function ribCalToday() { var n=new Date(); _ribCalYear=n.getFullYear(); _ribCalMonth=n.getMonth(); renderRibBeschikbaar(); }

// ── Rib Inzet Kalender ────────────────────────────────────────────────────
function renderRibBeschikbaar() {
  var el    = document.getElementById('rib-beschikbaar-table');
  var lbl   = document.getElementById('rib-cal-label');
  var herzien = document.getElementById('rib-herzien-toggle') && document.getElementById('rib-herzien-toggle').checked;
  var editable = canManageRibs(CU);

  // Month header
  var mNames = ['Januari','Februari','Maart','April','Mei','Juni','Juli','Augustus','September','Oktober','November','December'];
  if (lbl) lbl.textContent = mNames[_ribCalMonth] + ' ' + _ribCalYear;

  // Build list of days in this month that have activities needing ribs
  var monthStart = new Date(_ribCalYear, _ribCalMonth, 1);
  var monthEnd   = new Date(_ribCalYear, _ribCalMonth + 1, 0);
  var today = new Date().toISOString().slice(0,10);

  // Expand all activities to individual days within this month
  var _beschTeamFilter = window._beschTeam || 'all';
  var dayMap = {}; // dayDate → {acts:[], mbActs:[]}
  DB.activities.forEach(act => {
    if (_beschTeamFilter !== 'all' && String(act.team) !== String(_beschTeamFilter)) return;
    var days = getDaysForAct(act);
    days.forEach(d => {
      if (d < monthStart.toISOString().slice(0,10)) return;
      if (d > monthEnd.toISOString().slice(0,10)) return;
      if (!dayMap[d]) dayMap[d] = {acts:[], mbActs:[]};
      dayMap[d].acts.push(act);
    });
  });
  // MB-activiteiten toevoegen (bij teamfilter 'all' of altijd tonen)
  if (isMbActVisibleOnCal(CU)) {
    (DB.mbActivities||[]).forEach(mba => {
      var days = [];
      if (mba.startDate) {
        var d = new Date(mba.startDate), eDate = mba.endDate ? new Date(mba.endDate) : new Date(mba.startDate);
        while (d <= eDate) { days.push(d.toISOString().slice(0,10)); d.setDate(d.getDate()+1); }
      }
      days.forEach(d => {
        if (d < monthStart.toISOString().slice(0,10)) return;
        if (d > monthEnd.toISOString().slice(0,10)) return;
        if (!dayMap[d]) dayMap[d] = {acts:[], mbActs:[]};
        dayMap[d].mbActs.push(mba);
      });
    });
  }

  var sortedDays = Object.keys(dayMap).sort();
  if (!sortedDays.length) {
    el.innerHTML = '<div style="color:var(--gray-500);font-size:13px;padding:16px">Geen activiteiten in deze maand.</div>';
    return;
  }
  // Available ribs (not in onderhoud/defect)
  var allActiveRibs = DB.ribs.filter(r => r.status !== 'in onderhoud' && r.status !== 'defect');

  // Team filter for beschikbaarheid
  var visible = teamsVisibleFor(CU);
  var _besch_team = window._beschTeam || 'all';
  var teamFilterHtml = '<div style="display:flex;align-items:center;gap:8px;font-size:12px;margin-bottom:8px"><label style="font-weight:600">Team:</label>'
    +'<select id="rib-besch-team-sel" onchange="window._beschTeam=this.value;renderRibBeschikbaar()" style="padding:4px 8px;border:1px solid var(--gray-300);border-radius:var(--radius-sm);font-size:12px">'
    +'<option value="all">Alle teams</option>'
    +visible.map(t=>'<option value="'+t.id+'"'+(String(_besch_team)===String(t.id)?' selected':'')+'>' + t.name+'</option>').join('')
    +'</select></div>';

  var html = teamFilterHtml + '<table class="fin-table" style="width:100%;min-width:700px;table-layout:auto"><thead><tr>'
    + '<th style="text-align:left;min-width:110px">Datum</th>'
    + '<th style="text-align:left;min-width:320px">Activiteit → Rib-koppeling</th>'
    + '<th style="text-align:left">Vrije ribs</th>'
    + (editable ? '<th style="min-width:130px">Acties</th>' : '')
    + '</tr></thead><tbody>';

  sortedDays.forEach((d, ri) => {
    var isPast = d < today;
    // Skip past days unless herzien is enabled
    if (isPast && !herzien) return;

    var acts   = dayMap[d].acts;
    var mbActs = dayMap[d].mbActs || [];
    var bg = ri%2===0 ? '#fff' : '#f8f9fa';
    if (isPast) bg = '#f0f0f0';

    // Ribs assigned on this day
    var assignedOnDay = DB.ribAssignments
      .filter(a => (a.dayDate===d) || (!a.dayDate && getDaysForAct(DB.activities.find(x=>x.id===a.activityId)||{startDate:'',endDate:''}).includes(d)))
      .map(a => ({ ...a, rib: DB.ribs.find(r=>r.id===a.ribId), act: DB.activities.find(x=>x.id===a.activityId) }))
      .filter(a => a.rib && a.act);

    var assignedRibIds = new Set(assignedOnDay.map(a=>a.ribId));
    var freeRibs = allActiveRibs.filter(r => !assignedRibIds.has(r.id));

    // Per activiteit: welke rib is gekoppeld, of nog niet
    var actRows = acts.map(a => {
      var team = DB.teams.find(t=>t.id===a.team)||{name:'?'};
      var ribsForAct = assignedOnDay.filter(r=>r.activityId===a.id);
      var hasRib = ribsForAct.length > 0;
      var statusIcon = hasRib ? '🟢' : (a.geenRibNodig ? '⚪' : '🔴');
      var ribLabel = hasRib
        ? ribsForAct.map(r=>'<strong>'+r.rib.nummer+' – '+r.rib.naam+'</strong>'
            +(editable&&(d>=today||herzien)?
              ' <button class="btn btn-secondary" style="font-size:9px;padding:1px 4px" onclick="uncoupleRibAssign('+r.ribId+','+a.id+',\''+d+'\')">✕</button>':'')
          ).join(', ')
        : (a.geenRibNodig ? '<em style="color:var(--gray-500);font-size:10px">Geen rib nodig</em>'
            : '<em style="color:var(--red);font-size:10px">Nog geen rib</em>');
      return '<div style="display:flex;align-items:baseline;gap:6px;padding:3px 0;border-bottom:1px dotted var(--gray-200)">'
        +'<span style="font-size:13px;min-width:18px">'+statusIcon+'</span>'
        +'<div style="font-size:11px"><span style="font-weight:600">'+a.name+'</span>'
        +' <span style="color:var(--gray-500);font-size:10px">'+team.name+'</span><br>'+ribLabel+'</div></div>';
    }).join('');

    // MB-activiteiten toevoegen aan de dag
    var mbRows = mbActs.map(mba => {
      var ribNames = (mba.ribs||[]).map(rid => {
        var r = DB.ribs.find(x=>x.id===rid);
        return r ? '<strong>'+r.nummer+' – '+r.naam+'</strong>' : '?';
      }).join(', ');
      var mbStatusIcon = (mba.ribs||[]).length ? '🟢' : '🔴';
      var mbRibLabel = (mba.ribs||[]).length ? ribNames : '<em style="color:var(--red);font-size:10px">Nog geen rib</em>';
      return '<div style="display:flex;align-items:baseline;gap:6px;padding:3px 0;border-bottom:1px dotted var(--amber-light);background:#fff9e8">'
        +'<span style="font-size:13px;min-width:18px">'+mbStatusIcon+'</span>'
        +'<div style="font-size:11px"><span style="font-weight:600">'+mba.name+'</span>'
        +' <span style="font-size:9px;background:var(--amber-light);color:var(--amber);padding:1px 5px;border-radius:8px">overig</span>'
        +' <span style="color:var(--gray-500);font-size:10px">'+mba.label+'</span><br>'+mbRibLabel+'</div></div>';
    }).join('');

    var actNames = actRows + mbRows;
    var coupledHtml = ''; // merged into actNames column

    var freeHtml = freeRibs.length
      ? '<span style="font-size:11px;color:var(--green)">'+freeRibs.length+' beschikbaar</span>'
      : '<span style="font-size:11px;color:var(--red)">Geen vrij</span>';

    var actBtns = '';
    if (editable && (d>=today || herzien)) {
      actBtns = acts.filter(a=>!a.geenRibNodig&&!assignedOnDay.find(r=>r.activityId===a.id)).map(act =>
        '<button class="btn btn-primary" style="font-size:10px;padding:2px 7px;margin-bottom:2px" onclick="openRibAssignFromCal('+act.id+',\''+d+'\')">+ Rib → '+act.name.substring(0,14)+'</button>'
      ).join('<br>');
    }

    html += '<tr style="background:'+bg+(isPast?';opacity:0.75':'')+'"><td style="font-size:12px;white-space:nowrap">'
      + new Date(d+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'})
      + (isPast ? '<br><span style="font-size:10px;color:var(--amber)">verleden</span>' : '')
      + '</td><td>'+actNames+'</td><td>'+freeHtml+'</td>'
      + (editable ? '<td>'+actBtns+'</td>' : '')
      + '</tr>';
  });

  if (!html.includes('<tr ')) {
    html += `<tr><td colspan="${editable?5:4}" style="color:var(--gray-500);font-size:13px;padding:16px;text-align:center">
      ${herzien||!canManageRibs(CU) ? 'Geen activiteiten in deze maand.' : 'Geen aankomende activiteiten. Activeer "Herzien toewijzing verleden" om ook verleden dagen te tonen.'}
    </td></tr>`;
  }
  html += '</tbody></table>';
  el.innerHTML = html;
}

// Open assign modal pre-set to a specific activity + day
function openRibAssignFromCal(actId, dayDate) {
  _ribAssignActId  = actId;
  _ribAssignRibId  = null;
  _ribAssignDayDate = dayDate;
  var act = DB.activities.find(x=>x.id===actId);
  document.getElementById('rib-assign-title').textContent = 'Rib koppelen – ' + (act?act.name:'?') + ' (' + new Date(dayDate+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'}) + ')';
  populateRibAssignTeamFilter();
  renderRibAssignBody();
  document.getElementById('rib-assign-modal').classList.remove('hidden');
}

// ── Assign modal helpers ──────────────────────────────────────────────────
function populateRibAssignTeamFilter() {
  var sel = document.getElementById('rib-assign-filter-team');
  if (!sel) return;
  var cur = sel.value;
  sel.innerHTML = '<option value="">🏆 Alle teams</option>' +
    DB.teams.map(t=>`<option value="${t.id}">${t.name}</option>`).join('');
  if (cur) sel.value = cur;
}

function clearRibAssignFilters() {
  var sel = document.getElementById('rib-assign-filter-team');
  if (sel) sel.value='';
  var van = document.getElementById('rib-assign-filter-van');
  if (van) van.value='';
  var tot = document.getElementById('rib-assign-filter-tot');
  if (tot) tot.value='';
  renderRibAssignBody();
}

function openRibAssign(ribId) {
  _ribAssignRibId  = ribId;
  _ribAssignActId  = null;
  _ribAssignDayDate= null;
  var r = DB.ribs.find(x=>x.id===ribId);
  document.getElementById('rib-assign-title').textContent = 'Koppel ' + r.nummer + ' – ' + r.naam + ' aan activiteit';
  populateRibAssignTeamFilter();
  renderRibAssignBody();
  document.getElementById('rib-assign-modal').classList.remove('hidden');
}

function openRibAssignByAct(actId) {
  _ribAssignActId  = actId;
  _ribAssignRibId  = null;
  _ribAssignDayDate= null;
  var act = DB.activities.find(x=>x.id===actId);
  document.getElementById('rib-assign-title').textContent = 'Rib koppelen aan: ' + act.name;
  populateRibAssignTeamFilter();
  renderRibAssignBody();
  document.getElementById('rib-assign-modal').classList.remove('hidden');
}

function closeRibAssign(e) {
  if (!e || e.target===document.getElementById('rib-assign-modal'))
    document.getElementById('rib-assign-modal').classList.add('hidden');
}

function renderRibAssignBody() {
  var body = document.getElementById('rib-assign-body');
  var filterTeam = parseInt((document.getElementById('rib-assign-filter-team')||{value:''}).value)||null;
  var filterVan  = (document.getElementById('rib-assign-filter-van')||{value:''}).value;
  var filterTot  = (document.getElementById('rib-assign-filter-tot')||{value:''}).value;
  var herzien = document.getElementById('rib-herzien-toggle') && document.getElementById('rib-herzien-toggle').checked;
  var today = new Date().toISOString().slice(0,10);

  // If pre-set day (from calendar): just show rib selector for that activity+day
  if (_ribAssignActId && _ribAssignDayDate) {
    var act = DB.activities.find(x=>x.id===_ribAssignActId);
    var d   = _ribAssignDayDate;
    var assignedRibIdsOnDay = new Set(DB.ribAssignments
      .filter(a => (a.dayDate===d) || (!a.dayDate && getDaysForAct(DB.activities.find(x=>x.id===a.activityId)||{}).includes(d)))
      .map(a=>a.ribId));
    var avRibs = DB.ribs.filter(r => r.status !== 'in onderhoud' && r.status !== 'defect' && !assignedRibIdsOnDay.has(r.id));
    var alreadyForAct = DB.ribAssignments.find(a => a.activityId===_ribAssignActId && (a.dayDate===d||(!a.dayDate&&getDaysForAct(act||{}).length===1)));
    var html = '';
    if (alreadyForAct) {
      var ar = DB.ribs.find(r=>r.id===alreadyForAct.ribId);
      html += `<div style="margin-bottom:10px;font-size:12px;color:var(--blue)">Al gekoppeld: <strong>${ar?ar.nummer+' – '+ar.naam:'?'}</strong>
        <button class="btn btn-secondary" style="font-size:10px;padding:1px 7px;margin-left:8px" onclick="uncoupleRibAssign(${alreadyForAct.ribId},${_ribAssignActId},'${d}');renderRibAssignBody()">Loskoppelen</button>
      </div>`;
    }
    if (!avRibs.length) { html += '<p style="color:var(--red);font-size:13px">Geen beschikbare ribs voor deze dag.</p>'; }
    else {
      html += '<div style="font-size:12px;font-weight:600;color:var(--gray-700);margin-bottom:6px">Kies een rib:</div>';
      avRibs.forEach(r => {
        html += `<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--gray-100)">
          <span style="flex:1;font-size:12px"><strong>${r.nummer} – ${r.naam}</strong> <small style="color:var(--gray-500)">${r.type||''}</small></span>
          <button class="btn btn-primary" style="font-size:11px;padding:3px 10px" onclick="doRibAssign(${r.id},${_ribAssignActId},'${d}')">Koppelen</button>
        </div>`;
      });
    }
    // Geen rib optie
    html += `<div style="margin-top:10px;padding:8px;border-top:2px solid var(--gray-200)">
      <button class="btn btn-secondary" style="width:100%;font-size:12px;color:var(--gray-600)" onclick="setGeenRibForAct(${_ribAssignActId})">
        ⚪ Geen rib — activiteit markeren als "geen rib nodig"
      </button>
    </div>`;
    body.innerHTML = html;
    return;
  }

  if (_ribAssignRibId) {
    // Picking activity for a rib
    var r = DB.ribs.find(x=>x.id===_ribAssignRibId);
    var acts = DB.activities
      .filter(a => {
        if (!herzien && a.startDate < today) return false;
        if (filterTeam && a.team!==filterTeam) return false;
        if (filterVan && (a.endDate||a.startDate) < filterVan) return false;
        if (filterTot && a.startDate > filterTot) return false;
        return true;
      })
      .sort((a,b)=>a.startDate.localeCompare(b.startDate));
    if (!acts.length) { body.innerHTML='<p style="font-size:13px;color:var(--gray-500)">Geen activiteiten gevonden (pas filters aan).</p>'; return; }
    var html = `<div style="font-size:12px;color:var(--gray-600);margin-bottom:8px">${acts.length} activiteit(en). Selecteer een activiteit:</div>`;
    acts.forEach(act => {
      var team = DB.teams.find(t=>t.id===act.team)||{name:'?'};
      var days = getDaysForAct(act);
      html += `<div style="border:1px solid var(--gray-200);border-radius:6px;margin-bottom:6px;padding:8px">
        <div style="font-weight:600;font-size:12px;margin-bottom:4px">${act.name} <small style="color:var(--gray-500)">– ${team.name} · ${fmtDate(act.startDate)}</small></div>`;
      if (days.length > 1) {
        days.forEach(d => {
          var assignedRibIdsOnDay = new Set(DB.ribAssignments.filter(a2=>(a2.dayDate===d)||(!a2.dayDate&&getDaysForAct(DB.activities.find(x=>x.id===a2.activityId)||{}).includes(d))).map(a2=>a2.ribId));
          var dayAvail = !assignedRibIdsOnDay.has(_ribAssignRibId);
          var label = new Date(d+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'});
          var alr = DB.ribAssignments.find(a2=>a2.ribId===_ribAssignRibId&&a2.activityId===act.id&&a2.dayDate===d);
          html += `<div style="display:flex;align-items:center;gap:6px;padding:3px 4px">
            <span style="width:110px;font-size:11px">${label}</span>
            ${alr ? `<span style="font-size:11px;color:var(--blue)">Gekoppeld</span><button class="btn btn-secondary" style="font-size:9px;padding:1px 5px" onclick="uncoupleRibAssign(${_ribAssignRibId},${act.id},'${d}');renderRibAssignBody()">✕</button>` :
              dayAvail ? `<button class="btn btn-primary" style="font-size:10px;padding:2px 8px" onclick="doRibAssign(${_ribAssignRibId},${act.id},'${d}')">Koppelen</button>` :
              `<span style="font-size:10px;color:var(--red)">Rib al bezet op deze dag</span>`}
          </div>`;
        });
      } else {
        var alr = DB.ribAssignments.find(a2=>a2.ribId===_ribAssignRibId&&a2.activityId===act.id);
        html += alr
          ? `<span style="font-size:11px;color:var(--blue)">Gekoppeld</span> <button class="btn btn-secondary" style="font-size:9px;padding:1px 5px" onclick="uncoupleRibAssign(${_ribAssignRibId},${act.id},'');renderRibAssignBody()">✕</button>`
          : `<button class="btn btn-primary" style="font-size:10px;padding:2px 8px" onclick="doRibAssign(${_ribAssignRibId},${act.id},null)">Koppelen</button>`;
      }
      html += `</div>`;
    });
    body.innerHTML = html;
    return;
  }

  if (_ribAssignActId) {
    // Picking rib for this activity
    var act = DB.activities.find(x=>x.id===_ribAssignActId);
    var team = DB.teams.find(t=>t.id===act.team)||{name:'?'};
    var days = getDaysForAct(act);
    var html = `<div style="font-size:12px;color:var(--gray-700);margin-bottom:10px">Activiteit: <strong>${act.name}</strong> – ${team.name}</div>`;
    days.forEach((d, di) => {
      var isPast = d < today;
      if (isPast && !herzien) return;
      var assignedRibIdsOnDay = new Set(DB.ribAssignments
        .filter(a=>(a.dayDate===d)||(!a.dayDate&&getDaysForAct(DB.activities.find(x=>x.id===a.activityId)||{}).includes(d)))
        .map(a=>a.ribId));
      var avRibs = DB.ribs.filter(r=>r.status!=='in onderhoud'&&r.status!=='defect'&&!assignedRibIdsOnDay.has(r.id));
      var alreadyForDay = DB.ribAssignments.filter(a=>a.activityId===_ribAssignActId&&(a.dayDate===d||(!a.dayDate&&days.length===1)));
      var label = days.length>1 ? new Date(d+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'short'}) : '';
      if (label) html += `<div style="font-weight:600;font-size:12px;padding:6px 0 2px;border-top:1px solid var(--gray-100);margin-top:4px">${label}${isPast?' <span style="font-size:10px;color:var(--amber)">(verleden)</span>':''}</div>`;
      alreadyForDay.forEach(a => {
        var ar = DB.ribs.find(r=>r.id===a.ribId);
        html += `<div style="font-size:11px;color:var(--blue);margin-bottom:4px">Gekoppeld: <strong>${ar?ar.nummer+' – '+ar.naam:'?'}</strong>
          <button class="btn btn-secondary" style="font-size:9px;padding:1px 5px;margin-left:6px" onclick="uncoupleRibAssign(${a.ribId},${_ribAssignActId},'${d}');renderRibAssignBody()">Loskoppelen</button>
        </div>`;
      });
      if (!avRibs.length) { html+='<p style="color:var(--red);font-size:11px">Geen vrije ribs voor deze dag.</p>'; return; }
      avRibs.forEach(r => {
        html += `<div style="display:flex;align-items:center;gap:6px;padding:4px 6px;background:#f8f9fa;border-radius:4px;margin-bottom:2px">
          <span style="flex:1;font-size:11px"><strong>${r.nummer} – ${r.naam}</strong> <small style="color:var(--gray-500)">${r.type||''}</small></span>
          <button class="btn btn-primary" style="font-size:10px;padding:2px 7px" onclick="doRibAssign(${r.id},${_ribAssignActId},'${d}')">Koppelen</button>
        </div>`;
      });
    });
    body.innerHTML = (html || '<p style="color:var(--gray-500);font-size:12px">Geen (aankomende) dagen. Gebruik "Herzien toewijzing verleden" voor past days.</p>')
      + `<div style="margin-top:12px;padding:8px;border-top:2px solid var(--gray-200)">
          <button class="btn btn-secondary" style="width:100%;font-size:12px;color:var(--gray-600)" onclick="setGeenRibForAct(${_ribAssignActId})">
            ⚪ Geen rib — activiteit markeren als "geen rib nodig"
          </button>
        </div>`;
    return;
  }
}

// ── Beheertabel ───────────────────────────────────────────────────────────
var _ribBeheerSort = {col: 'nummer', dir: 1};

function sortRibBeheer(col) {
  if (_ribBeheerSort.col === col) _ribBeheerSort.dir *= -1;
  else { _ribBeheerSort.col = col; _ribBeheerSort.dir = 1; }
  renderRibBeheer();
}

function renderRibBeheer() {
  var el = document.getElementById('rib-beheer-table');
  var editable = canManageRibs(CU);

  var ribs = [...DB.ribs].sort((a,b) => {
    var col = _ribBeheerSort.col, dir = _ribBeheerSort.dir;
    var va = col==='nummer' ? a.nummer : (a[col]||'');
    var vb = col==='nummer' ? b.nummer : (b[col]||'');
    if (typeof va === 'number') return dir*(va-vb);
    return dir*(String(va).localeCompare(String(vb),'nl'));
  });

  function thS(col, label) {
    var active = _ribBeheerSort.col === col;
    var arrow = active ? (_ribBeheerSort.dir===1?' \u25b2':' \u25bc') : ' \u21c5';
    return '<th style="cursor:pointer;user-select:none;white-space:nowrap" onclick="sortRibBeheer(&apos;'+col+'&apos;)">'+label+'<span style="font-size:10px;opacity:0.6"> '+arrow+'</span></th>';
  }

  var html = '<table class="fin-table" style="width:100%"><thead><tr>'
    + thS('nummer','Nr') + thS('naam','Naam') + thS('type','Type')
    + thS('motor','Motor') + thS('vermogen','Vermogen') + thS('wegtrailer','Wegtrailer')
    + '<th>Inzetten</th>'
    + (editable ? '<th></th>' : '') + '</tr></thead><tbody>';

  ribs.forEach((r,i) => {
    var st = getRibStatus(r);
    var bg = i%2===0 ? '#fff' : '#f8f9fa';
    var assignments = DB.ribAssignments.filter(a=>a.ribId===r.id);
    // Tel ook MB-activiteiten mee waar deze rib aan gekoppeld is
    var mbInzetten = (DB.mbActivities||[]).filter(a=>(a.ribs||[]).includes(r.id));
    var inzetten = assignments.length + mbInzetten.length;
    
    html += '<tr style="background:'+bg+'">'
      + '<td style="text-align:center;font-weight:600">'+r.nummer+'</td>'
      + '<td><strong>'+r.naam+'</strong></td>'
      + '<td style="font-size:12px">'+(r.type||'\u2013')+'</td>'
      + '<td style="font-size:12px">'+(r.motor||'\u2013')+'</td>'
      + '<td style="font-size:12px">'+(r.vermogen||'\u2013')+'</td>'
      + '<td style="text-align:center;font-size:12px">'+(r.wegtrailer||'\u2013')+'</td>'
      + '<td style="text-align:center"><span style="font-size:12px;font-weight:600">'+inzetten+'</span>'
      + (inzetten>0&&editable ? ' <button class="btn btn-secondary" style="font-size:10px;padding:1px 6px;margin-left:4px" onclick="openRibHistory('+r.id+')">\u{1f4cb}</button>' : '')
      + '</td>'

      + (editable ? '<td style="white-space:nowrap"><button class="btn btn-secondary" style="font-size:10px;padding:2px 6px" onclick="openRibForm('+r.id+')">\u270f</button>'
        + (st==='beschikbaar' ? ' <button class="btn btn-danger" style="font-size:10px;padding:2px 6px;margin-left:3px" onclick="deleteRib('+r.id+')">\u00d7</button>' : '')
        + '</td>' : '')
      + '</tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

// ── Rib history modal + export ────────────────────────────────────────────
var _ribHistoryId = null;
function openRibHistory(ribId) {
  _ribHistoryId = ribId;
  var r = DB.ribs.find(x=>x.id===ribId);
  // Build a modal dynamically
  var existing = document.getElementById('rib-history-modal');
  if (!existing) {
    var div = document.createElement('div');
    div.id = 'rib-history-modal';
    div.className = 'overlay';
    div.style.background = 'rgba(0,0,0,0.6)';
    div.onclick = function(e){ if(e.target===div) div.classList.add('hidden'); };
    div.innerHTML = `<div class="modal-box" style="max-width:640px;max-height:85vh;display:flex;flex-direction:column" onclick="event.stopPropagation()">
      <div class="modal-header" style="flex-shrink:0">
        <span class="modal-title" id="rib-hist-title"></span>
        <button class="modal-close" onclick="document.getElementById('rib-history-modal').classList.add('hidden')">×</button>
      </div>
      <div style="padding:10px 16px;background:#f8f9fa;border-bottom:1px solid var(--gray-200);flex-shrink:0;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <input type="date" id="rh-van" style="padding:4px 7px;border:1px solid var(--gray-300);border-radius:4px;font-size:12px" placeholder="Van" oninput="renderRibHistory()">
        <span style="font-size:11px;color:var(--gray-500)">t/m</span>
        <input type="date" id="rh-tot" style="padding:4px 7px;border:1px solid var(--gray-300);border-radius:4px;font-size:12px" placeholder="Tot" oninput="renderRibHistory()">
        <button class="btn btn-secondary" style="font-size:11px;padding:3px 8px" onclick="document.getElementById('rh-van').value='';document.getElementById('rh-tot').value='';renderRibHistory()">✕ Wis</button>
        <button class="btn btn-secondary" style="font-size:11px;padding:3px 8px" onclick="exportRibHistoryXlsx()">⬇ Excel</button>
        <button class="btn btn-secondary" style="font-size:11px;padding:3px 8px" onclick="exportRibHistoryPdf()">⬇ PDF</button>
      </div>
      <div style="overflow-y:auto;flex:1;padding:12px 16px" id="rib-hist-body"></div>
    </div>`;
    document.body.appendChild(div);
    existing = div;
  }
  existing.classList.remove('hidden');
  document.getElementById('rib-hist-title').textContent = 'Inzethistorie: ' + r.nummer + ' – ' + r.naam;
  document.getElementById('rh-van').value = '';
  document.getElementById('rh-tot').value = '';
  renderRibHistory();
}

function getRibHistoryRows(ribId) {
  var van = document.getElementById('rh-van')?.value||'';
  var tot = document.getElementById('rh-tot')?.value||'';
  // Reguliere activiteiten via ribAssignments
  var regular = DB.ribAssignments
    .filter(a => a.ribId===ribId)
    .map(a => {
      var act  = DB.activities.find(x=>x.id===a.activityId);
      var team = act ? (DB.teams.find(t=>t.id===act.team)||{name:'?'}) : {name:'?'};
      var d = a.dayDate || (act?act.startDate:'');
      return {act, team, dayDate:d, isMb:false, mbAct:null};
    });
  // MB-activiteiten waar deze rib aan gekoppeld is
  var mbRows = (DB.mbActivities||[])
    .filter(a => (a.ribs||[]).includes(ribId))
    .map(a => ({act:null, team:{name:'MB / '+a.label}, dayDate:a.startDate, isMb:true, mbAct:a}));
  var all = regular.concat(mbRows)
    .filter(row => {
      if (van && row.dayDate < van) return false;
      if (tot && row.dayDate > tot) return false;
      return true;
    })
    .sort((a,b)=>a.dayDate.localeCompare(b.dayDate));
  return all;
}

function renderRibHistory() {
  var ribId = _ribHistoryId;
  var rows  = getRibHistoryRows(ribId);
  var body  = document.getElementById('rib-hist-body');
  if (!rows.length) { body.innerHTML='<div style="color:var(--gray-500);font-size:13px;padding:8px">Geen inzetten gevonden voor deze periode.</div>'; return; }
  var html = `<table class="fin-table" style="width:100%">
    <thead><tr><th>Datum</th><th>Activiteit</th><th>Team</th><th>Locatie</th></tr></thead><tbody>`;
  rows.forEach((row,i) => {
    var bg = i%2===0?'#fff':'#f8f9fa';
    var mbBadge = row.isMb ? ' <span style="font-size:10px;background:var(--amber-light);color:var(--amber);padding:1px 5px;border-radius:8px">overig</span>' : '';
    var actName = row.isMb ? ('<strong>'+row.mbAct.name+'</strong>'+mbBadge) : (row.act?'<strong>'+row.act.name+'</strong>':'?');
    var locName = row.isMb ? (row.mbAct.locatie||row.mbAct.label||'–') : (row.act?(row.act.loc||'WSVW'):'–');
    html += '<tr style="background:'+bg+'">'
      + '<td style="font-size:12px">' + (row.dayDate ? new Date(row.dayDate+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short',year:'numeric'}) : '–') + '</td>'
      + '<td style="font-size:12px">' + actName + '</td>'
      + '<td style="font-size:12px">' + row.team.name + '</td>'
      + '<td style="font-size:12px">' + locName + '</td></tr>';
  });
  html += `<tr style="background:var(--navy-pale)"><td colspan="4" style="font-size:12px;font-weight:600;padding:7px 10px">Totaal: ${rows.length} inzet(ten)</td></tr>`;
  html += '</tbody></table>';
  body.innerHTML = html;
}

function exportRibHistoryXlsx() {
  if (typeof XLSX === 'undefined') { showConfirm('','Excel lib laadt nog, probeer opnieuw.','OK',null,false); return; }
  var r    = DB.ribs.find(x=>x.id===_ribHistoryId);
  var rows = getRibHistoryRows(_ribHistoryId);
  var data = [['Datum','Activiteit','Team','Locatie']];
  rows.forEach(row => data.push([
    row.dayDate ? new Date(row.dayDate+'T00:00:00').toLocaleDateString('nl-NL') : '',
    row.isMb ? (row.mbAct.name+' [Overig]') : (row.act ? row.act.name : '?'),
    row.team.name,
    row.isMb ? (row.mbAct.locatie||row.mbAct.label||'–') : (row.act ? (row.act.loc||'WSVW') : '')
  ]));
  data.push([]);
  data.push(['Totaal inzetten: '+rows.length]);
  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, 'Inzethistorie');
  XLSX.writeFile(wb, 'WSVW-Rib'+r.nummer+'-'+r.naam+'-historie.xlsx');
}

function exportRibHistoryPdf() {
  var r    = DB.ribs.find(x=>x.id===_ribHistoryId);
  var rows = getRibHistoryRows(_ribHistoryId);
  var printDate = new Date().toLocaleDateString('nl-NL',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  var van = document.getElementById('rh-van')?.value||'';
  var tot = document.getElementById('rh-tot')?.value||'';
  var period = (van||tot) ? ((van?new Date(van+'T00:00:00').toLocaleDateString('nl-NL'):'...')+' t/m '+(tot?new Date(tot+'T00:00:00').toLocaleDateString('nl-NL'):'...')) : 'Alle periodes';
  var rowsHtml = rows.map((row,i) =>
    '<tr style="background:'+(i%2===0?'#fff':'#f5f5f5')+'">'
    +'<td>'+(row.dayDate?new Date(row.dayDate+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'')+'</td>'
    +'<td>'+(row.isMb?(row.mbAct.name+' <em>[Overig]</em>'):(row.act?row.act.name:'?'))+'</td>'
    +'<td>'+row.team.name+'</td>'
    +'<td>'+(row.isMb?(row.mbAct.locatie||row.mbAct.label||'–'):(row.act?(row.act.loc||'WSVW'):'–'))+'</td></tr>'
  ).join('');
  var html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Inzethistorie ${r.nummer}–${r.naam}</title>
  <style>body{font-family:Arial,sans-serif;font-size:12px;padding:16px}h2{color:#003366;margin:0 0 4px}
  .sub{color:#666;font-size:11px;margin-bottom:14px}table{border-collapse:collapse;width:100%}
  th{background:#003366;color:#fff;padding:6px 10px;text-align:left}td{padding:5px 10px;border:1px solid #dee2e6}
  .tot{background:#eaf0f8;font-weight:600}@media print{@page{margin:15mm}body{padding:0}}</style></head><body>
  <h2>WSVW – Inzethistorie Rib ${r.nummer} – ${r.naam}</h2>
  <div class="sub">Periode: ${period} | Afdrukdatum: ${printDate}</div>
  <table><thead><tr><th>Datum</th><th>Activiteit</th><th>Team</th><th>Locatie</th></tr></thead>
  <tbody>${rowsHtml}<tr class="tot"><td colspan="4">Totaal inzetten: ${rows.length}</td></tr></tbody></table>
  </body></html>`;
  var w = window.open('','_blank','width=900,height=600');
  w.document.write(html); w.document.close(); w.focus();
  setTimeout(()=>w.print(), 400);
}

// ── Toewijzingsoverzicht ──────────────────────────────────────────────────
var _ribToewSort = {col:'datum', dir:1};
var _ribToewTeam = 'all';

function sortRibToewijzing(col) {
  if (_ribToewSort.col===col) _ribToewSort.dir*=-1; else {_ribToewSort.col=col;_ribToewSort.dir=1;}
  renderRibToewijzing();
}

function renderRibToewijzing() {
  var el = document.getElementById('rib-toewijzing-table');
  if (!el) return;

  var visible = teamsVisibleFor(CU);
  var teamSel = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:12px">'
    + '<label style="font-weight:600">Team:</label>'
    + '<select id="rib-toew-team-sel" onchange="_ribToewTeam=this.value;renderRibToewijzing()" style="padding:4px 8px;border:1px solid var(--gray-300);border-radius:var(--radius-sm);font-size:12px">'
    + '<option value="all">Alle teams</option>'
    + visible.map(t=>'<option value="'+t.id+'"'+(String(_ribToewTeam)===String(t.id)?' selected':'')+'>' + t.name+'</option>').join('')
    + '</select></div>';

  // Flatten assignments into rows (regulier + MB)
  var rows = [];
  DB.ribAssignments.forEach(ra => {
    var rib  = DB.ribs.find(r=>r.id===ra.ribId);
    var act  = DB.activities.find(x=>x.id===ra.activityId);
    if (!rib || !act) return;
    var team = DB.teams.find(t=>t.id===act.team)||{name:'?'};
    if (_ribToewTeam !== 'all' && String(act.team) !== String(_ribToewTeam)) return;
    rows.push({rib, act, team, ra, isMb:false});
  });
  // MB-activiteiten met gekoppelde ribs
  (DB.mbActivities||[]).forEach(mba => {
    if (_ribToewTeam !== 'all') return; // MB-acts hebben geen team; toon bij 'Alle teams'
    (mba.ribs||[]).forEach(ribId => {
      var rib = DB.ribs.find(r=>r.id===ribId);
      if (!rib) return;
      rows.push({rib, act:{name:mba.name, startDate:mba.startDate, endDate:mba.endDate, loc:mba.locatie||mba.label}, team:{name:'🚣 '+mba.label}, ra:{dayDate:mba.startDate}, isMb:true, mba});
    });
  });

  // Sort
  rows.sort((a,b) => {
    var col = _ribToewSort.col, dir = _ribToewSort.dir;
    var va, vb;
    if (col==='rib')       { va=a.rib.nummer; vb=b.rib.nummer; }
    else if (col==='act')  { va=a.act.name; vb=b.act.name; }
    else if (col==='team') { va=a.team.name; vb=b.team.name; }
    else                   { va=a.ra.dayDate||a.act.startDate; vb=b.ra.dayDate||b.act.startDate; }
    if (typeof va==='number') return dir*(va-vb);
    return dir*String(va).localeCompare(String(vb),'nl');
  });

  if (!rows.length) { el.innerHTML = teamSel+'<div style="color:var(--gray-500);font-size:13px;padding:12px">Geen ribs gekoppeld aan activiteiten.</div>'; return; }

  function thT(col, label) {
    var a = _ribToewSort.col===col, arrow = a?(_ribToewSort.dir===1?'▲':'▼'):'⇅';
    return '<th style="cursor:pointer;user-select:none" onclick="sortRibToewijzing(&apos;'+col+'&apos;)">' + label + '<span style="font-size:10px;opacity:0.6"> '+arrow+'</span></th>';
  }

  var html = '<table class="fin-table" style="width:100%"><thead><tr>'
    + thT('rib','Rib') + thT('act','Activiteit') + thT('team','Team') + thT('datum','Datum') + '<th>Dag</th>'
    + (canManageRibs(CU)?'<th></th>':'') + '</tr></thead><tbody>';
  rows.forEach((row,i) => {
    var dayLabel = row.ra.dayDate ? new Date(row.ra.dayDate+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'}) : '–';
    var mbBadge = row.isMb ? ' <span style="font-size:9px;background:var(--amber-light);color:var(--amber);padding:1px 5px;border-radius:8px">overig</span>' : '';
    var bg = row.isMb ? '#fff9e8' : (i%2===0?'#fff':'#f8f9fa');
    var uncoupleBtn = row.isMb
      ? '<button class="btn btn-secondary" style="font-size:10px;padding:2px 6px" onclick="removeMbRib('+row.rib.id+','+(row.mba?row.mba.id:'null')+')">Loskoppelen</button>'
      : '<button class="btn btn-secondary" style="font-size:10px;padding:2px 6px" onclick="uncoupleRibAssign('+row.rib.id+','+row.act.id+',&apos;'+(row.ra.dayDate||'')+'&apos;)">Loskoppelen</button>';
    html += '<tr style="background:'+bg+'">'
      + '<td style="font-weight:600;white-space:nowrap">'+row.rib.nummer+' – '+row.rib.naam+'</td>'
      + '<td>'+row.act.name+mbBadge+'</td><td>'+row.team.name+'</td>'
      + '<td style="font-size:11px">'+fmtDate(row.act.startDate)+'</td>'
      + '<td style="font-size:11px">'+dayLabel+'</td>'
      + (canManageRibs(CU)?'<td>'+uncoupleBtn+'</td>':'')
      + '</tr>';
  });
  html += '</tbody></table>';
  el.innerHTML = teamSel + html;
}

// ── Shortlist ─────────────────────────────────────────────────────────────
var _shortlistToonVerleden = false;
var _shortlistTeam = 'all';
var _shortlistSort = {col:'datum', dir:1};

function sortShortlist(col) {
  if (_shortlistSort.col===col) _shortlistSort.dir*=-1; else {_shortlistSort.col=col;_shortlistSort.dir=1;}
  renderRibShortlist();
}

function toggleShortlistVerleden() {
  _shortlistToonVerleden = !_shortlistToonVerleden;
  var btn = document.getElementById('shortlist-verleden-btn');
  if (btn) btn.textContent = _shortlistToonVerleden ? '🔼 Verberg verleden' : '📜 Toon verleden';
  renderRibShortlist();
}

function renderRibShortlist() {
  var el = document.getElementById('rib-shortlist-table');
  var today = new Date().toISOString().slice(0,10);
  // Standaard: alleen vandaag en toekomst; verleden achter knop
  // Criteria: externe locatie (niet WSVW), geenRibNodig is niet aangevinkt,
  // en voor tenminste één dag nog geen rib gekoppeld
  var allNeeds = DB.activities.filter(act => {
    if (act.geenRibNodig) return false;                      // expliciet geen rib nodig
    var days = getDaysForAct(act);
    // Minstens 1 dag zonder rib-koppeling
    return days.some(d => !DB.ribAssignments.find(a =>
      a.activityId === act.id && (a.dayDate === d || (!a.dayDate && days.length === 1))
    ));
  }).sort((a,b) => a.startDate.localeCompare(b.startDate));

  var dateFiltered = _shortlistToonVerleden ? allNeeds : allNeeds.filter(a => a.startDate >= today);
  var needs = _shortlistTeam==='all' ? dateFiltered : dateFiltered.filter(a=>String(a.team)===String(_shortlistTeam));

  // Sortering
  needs = [...needs].sort((a,b) => {
    var col=_shortlistSort.col, dir=_shortlistSort.dir;
    var teamA=DB.teams.find(t=>t.id===a.team)||{name:'?'}, teamB=DB.teams.find(t=>t.id===b.team)||{name:'?'};
    var va = col==='team'?teamA.name : col==='act'?a.name : a.startDate;
    var vb = col==='team'?teamB.name : col==='act'?b.name : b.startDate;
    return dir*String(va).localeCompare(String(vb),'nl');
  });

  function thSL(col,label){var ac=_shortlistSort.col===col,ar=ac?(_shortlistSort.dir===1?'▲':'▼'):'⇅'; return '<th style="cursor:pointer;user-select:none" onclick="sortShortlist(&apos;'+col+'&apos;)">'+label+'<span style="font-size:10px;opacity:0.6"> '+ar+'</span></th>';}

  // Teamfilter dropdown
  var visible = teamsVisibleFor(CU);
  var teamFilter = '<div style="display:flex;align-items:center;gap:8px;font-size:12px;margin-bottom:6px"><label style="font-weight:600">Team:</label>'
    +'<select onchange="_shortlistTeam=this.value;renderRibShortlist()" style="padding:4px 8px;border:1px solid var(--gray-300);border-radius:var(--radius-sm);font-size:12px">'
    +'<option value="all">Alle teams</option>'
    +visible.map(t=>'<option value="'+t.id+'"'+(String(_shortlistTeam)===String(t.id)?' selected':'')+'>' + t.name+'</option>').join('')
    +'</select></div>';

  var verlendenBtn = '<button class="btn btn-secondary" style="font-size:11px;padding:3px 10px" id="shortlist-verleden-btn" onclick="toggleShortlistVerleden()">'
    + (_shortlistToonVerleden ? '🔼 Verberg verleden' : '📜 Toon verleden') + '</button>';
  var header = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">'
    + '<span style="font-size:12px;color:var(--gray-600)">Toont '+(needs.length)+' activiteit(en)</span>'
    + verlendenBtn + '</div>';

  if (!needs.length) { el.innerHTML = header + '<div style="color:var(--green);font-size:13px;padding:12px">✓ Geen openstaande rib-koppelingen'+ (!_shortlistToonVerleden?' (vandaag en toekomst)':'')+' gevonden.</div>'; return; }
  var html = teamFilter + header + '<table class="fin-table" style="width:100%"><thead><tr>'
    + thSL('act','Activiteit') + thSL('team','Team') + thSL('datum','Datum')
    + '<th>Locatie</th><th>Rib heen</th><th>Rib terug</th><th>Status</th>'
    + (canManageRibs(CU)?'<th></th>':'') + '</tr></thead><tbody>';
  needs.forEach((act,i) => {
    var team = DB.teams.find(t=>t.id===act.team)||{name:'?'};
    var days = getDaysForAct(act);
    var gekoppeld = DB.ribAssignments.filter(a=>a.activityId===act.id).length;
    var status = gekoppeld === 0
      ? '<span style="color:var(--red);font-size:11px;font-weight:600">❌ Geen rib</span>'
      : `<span style="color:var(--amber);font-size:11px;font-weight:600">⚠️ ${gekoppeld}/${days.length} dag(en)</span>`;
    html += `<tr style="background:${i%2===0?'#fff':'#fff8e8'}">
      <td><strong>${act.name}</strong></td><td>${team.name}</td>
      <td style="font-size:11px">${fmtDate(act.startDate)}${act.endDate?' – '+fmtDate(act.endDate):''}</td>
      <td style="font-size:11px">${act.loc||'–'}</td>
      <td style="font-size:11px">${act.ribHeen||'–'}</td>
      <td style="font-size:11px">${act.ribTerug||'–'}</td>
      <td>${status}</td>
      ${canManageRibs(CU)?`<td><button class="btn btn-primary" style="font-size:10px;padding:2px 6px" onclick="openRibAssignByAct(${act.id})">Rib koppelen</button></td>`:''}
    </tr>`;
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

// ── MB Activiteiten (door materiaalbeheerder aangemaakt) ───────────────────
var _mbActEditId = null;

function renderMbActTable() {
  var el = document.getElementById('mb-act-table');
  if (!el) return;
  var list = DB.mbActivities || [];
  if (!list.length) {
    el.innerHTML = '<div style="color:var(--gray-500);font-size:13px;padding:12px">Nog geen activiteiten aangemaakt.</div>';
    return;
  }
  var html = `<table class="fin-table" style="width:100%">
    <thead><tr>
      <th>Label</th><th>Omschrijving</th><th>Startdatum</th><th>Einddatum</th>
      <th>Locatie</th><th>Contactpersoon</th><th>E-mail</th><th>Telefoon</th><th>Ribs</th>
      ${isMaterialbeheerder(CU)?'<th></th>':''}
    </tr></thead><tbody>`;
  list.forEach((a,i) => {
    var ribNames = (a.ribs||[]).map(rid => { var r=DB.ribs.find(x=>x.id===rid); return r?r.naam:'?'; }).join(', ') || '–';
    html += `<tr style="background:${i%2===0?'#fff':'#f8f9fa'}">
      <td style="font-size:12px"><span style="padding:2px 8px;border-radius:10px;background:var(--navy-pale);color:var(--navy);font-size:11px;font-weight:600">${a.label||''}</span></td>
      <td><strong>${a.name}</strong></td>
      <td style="font-size:12px">${a.startDate?fmtDate(a.startDate):''}</td>
      <td style="font-size:12px">${a.endDate?fmtDate(a.endDate):'–'}</td>
      <td style="font-size:12px">${a.locatie||'–'}</td>
      <td style="font-size:12px">${a.contactPersoon||'–'}</td>
      <td style="font-size:12px">${a.email||'–'}</td>
      <td style="font-size:12px">${a.telefoon||'–'}</td>
      <td style="font-size:12px">${ribNames}</td>
      ${isMaterialbeheerder(CU)?`<td style="white-space:nowrap">
        <button class="btn btn-secondary" style="font-size:10px;padding:2px 6px" onclick="openMbActForm(${a.id})">✏</button>
        <button class="btn btn-danger" style="font-size:10px;padding:2px 6px;margin-left:3px" onclick="deleteMbAct(${a.id})">✕</button>
      </td>`:''}
    </tr>`;
  });
  html += '</tbody></table>';
  el.innerHTML = html;
}

var _mbActInfoId = null;
function openMbActInfoModal(id) {
  _mbActInfoId = id;
  var a = (DB.mbActivities||[]).find(x=>x.id===id);
  if (!a) return;
  document.getElementById('mbai-title').textContent = a.name;
  var ribs = (a.ribs||[]).map(rid=>{var r=DB.ribs.find(x=>x.id===rid);return r?r.nummer+' – '+r.naam:'?';}).join(', ')||'–';
  var dateStr = a.startDate ? fmtDate(a.startDate) : '–';
  if (a.endDate) dateStr += ' t/m ' + fmtDate(a.endDate);
  document.getElementById('mbai-body').innerHTML =
    `<div>🏷 <strong>Label:</strong> ${a.label||'–'}</div>`+
    `<div>📅 <strong>Datum:</strong> ${dateStr}</div>`+
    `<div>📍 <strong>Locatie:</strong> ${a.locatie||'–'}</div>`+
    `<div>👤 <strong>Contactpersoon:</strong> ${a.contactPersoon||'–'}</div>`+
    (a.email ? `<div>✉ <strong>E-mail:</strong> ${a.email}</div>` : '')+
    (a.telefoon ? `<div>📞 <strong>Telefoon:</strong> ${a.telefoon}</div>` : '')+
    `<div>🚤 <strong>Rib(s):</strong> ${ribs}</div>`;
  // Bewerken-knop alleen zichtbaar voor MB
  var editBtn = document.getElementById('mbai-edit-btn');
  if (editBtn) editBtn.style.display = isMaterialbeheerder(CU) ? '' : 'none';
  document.getElementById('mb-act-info-modal').classList.remove('hidden');
}
function openMbActFormFromInfo() {
  document.getElementById('mb-act-info-modal').classList.add('hidden');
  openMbActForm(_mbActInfoId);
}

function refreshMbaRibPicks() {
  // Herbereken beschikbare ribs na datumwijziging
  var a = _mbActEditId ? ((DB.mbActivities||[]).find(x=>x.id===_mbActEditId)||{}) : {};
  var startVal = document.getElementById('mba-startdate').value;
  var endVal   = document.getElementById('mba-enddate').value;
  var selected = a.ribs || [...document.querySelectorAll('#mba-rib-picks input:checked')].map(cb=>parseInt(cb.value));
  var mbDays = [];
  if (startVal) {
    var d = new Date(startVal), eDate = endVal ? new Date(endVal) : new Date(startVal);
    while (d <= eDate) { mbDays.push(d.toISOString().slice(0,10)); d.setDate(d.getDate()+1); }
  }
  var blockedRibIds = new Set();
  DB.ribAssignments.forEach(function(ra) {
    if (!ra.dayDate || !mbDays.includes(ra.dayDate)) return;
    blockedRibIds.add(ra.ribId);
  });
  var ribPicks = document.getElementById('mba-rib-picks');
  if (!ribPicks) return;
  ribPicks.innerHTML = DB.ribs.map(r => {
    var isBlocked = blockedRibIds.has(r.id) && !selected.includes(r.id);
    return `<label style="display:flex;align-items:center;gap:4px;font-size:12px;background:${isBlocked?'#f5e5e5':'var(--gray-100)'};padding:4px 8px;border-radius:6px;cursor:${isBlocked?'not-allowed':'pointer'};opacity:${isBlocked?'0.5':'1'}">
      <input type="checkbox" value="${r.id}" ${selected.includes(r.id)?'checked':''} ${isBlocked?'disabled':''}> ${r.nummer} – ${r.naam}${isBlocked?' <em style="font-size:10px;color:var(--red)">(bezet)</em>':''}
    </label>`;
  }).join('');
}

function openMbActForm(id) {
  _mbActEditId = id || null;
  var a = id ? (DB.mbActivities||[]).find(x=>x.id===id) : {};
  document.getElementById('mb-act-modal-title').textContent = id ? 'Activiteit bewerken' : 'Activiteit toevoegen';
  document.getElementById('mba-label').value      = a.label      || 'wsvw-JC';
  document.getElementById('mba-name').value       = a.name       || '';
  document.getElementById('mba-startdate').value  = a.startDate  || '';
  document.getElementById('mba-enddate').value    = a.endDate    || '';
  document.getElementById('mba-contact').value    = a.contactPersoon || '';
  document.getElementById('mba-locatie').value    = a.locatie      || '';
  document.getElementById('mba-email').value      = a.email      || '';
  document.getElementById('mba-telefoon').value   = a.telefoon   || '';
  // Rib checkboxes — ribs die al gekoppeld zijn aan een activiteit op de geselecteerde dag(en) zijn niet beschikbaar
  var ribPicks = document.getElementById('mba-rib-picks');
  var selected = a.ribs || [];
  var startVal = document.getElementById('mba-startdate').value;
  var endVal   = document.getElementById('mba-enddate').value;
  // Bepaal dagen van deze MB-activiteit
  var mbDays = [];
  if (startVal) {
    var d = new Date(startVal);
    var eDate = endVal ? new Date(endVal) : new Date(startVal);
    while (d <= eDate) { mbDays.push(d.toISOString().slice(0,10)); d.setDate(d.getDate()+1); }
  }
  // Welke ribs zijn al gekoppeld via ribAssignments op dezelfde dag(en)?
  var blockedRibIds = new Set();
  DB.ribAssignments.forEach(function(ra) {
    if (!ra.dayDate || !mbDays.includes(ra.dayDate)) return;
    // Alleen blokkeren als het NIET de huidige MB-activiteit is
    blockedRibIds.add(ra.ribId);
  });
  ribPicks.innerHTML = DB.ribs.map(r => {
    var isBlocked = blockedRibIds.has(r.id) && !selected.includes(r.id);
    return `<label style="display:flex;align-items:center;gap:4px;font-size:12px;background:${isBlocked?'#f5e5e5':'var(--gray-100)'};padding:4px 8px;border-radius:6px;cursor:${isBlocked?'not-allowed':'pointer'};opacity:${isBlocked?'0.5':'1'}" title="${isBlocked?'Al ingezet op deze dag':''}">
      <input type="checkbox" value="${r.id}" ${selected.includes(r.id)?'checked':''} ${isBlocked?'disabled':''}> ${r.nummer} – ${r.naam}${isBlocked?' <em style="font-size:10px;color:var(--red)">(bezet)</em>':''}
    </label>`;
  }).join('');
  document.getElementById('mb-act-modal').classList.remove('hidden');
}

function closeMbActForm(e) {
  if (!e || e.target === document.getElementById('mb-act-modal'))
    document.getElementById('mb-act-modal').classList.add('hidden');
}

function saveMbAct() {
  var contact = document.getElementById('mba-contact').value.trim();
  var locatie = document.getElementById('mba-locatie').value.trim();
  var name    = document.getElementById('mba-name').value.trim();
  var start   = document.getElementById('mba-startdate').value;
  if (!contact) { showConfirm('Verplicht','Contactpersoon is een verplicht veld.','OK',null,false); return; }
  if (!locatie) { showConfirm('Verplicht','Locatie is een verplicht veld.','OK',null,false); return; }
  if (!name || !start) { showConfirm('Verplicht','Omschrijving en startdatum zijn verplicht.','OK',null,false); return; }
  var selectedRibs = [...document.querySelectorAll('#mba-rib-picks input[type=checkbox]:checked')].map(cb=>parseInt(cb.value));
  var data = {
    label: document.getElementById('mba-label').value,
    name, startDate: start,
    endDate: document.getElementById('mba-enddate').value,
    locatie,
    contactPersoon: contact,
    email: document.getElementById('mba-email').value.trim(),
    telefoon: document.getElementById('mba-telefoon').value.trim(),
    ribs: selectedRibs,
    createdBy: CU.id
  };
  if (!DB.mbActivities) DB.mbActivities = [];
  if (_mbActEditId) {
    var existing = DB.mbActivities.find(x=>x.id===_mbActEditId);
    if (existing) Object.assign(existing, data);
  } else {
    DB.mbActivities.push({ id: DB.nextMbActId++, ...data });
  }
  document.getElementById('mb-act-modal').classList.add('hidden');
  renderMbActTable();
}

function deleteMbAct(id) {
  showConfirm('Verwijderen','Weet je zeker dat je deze activiteit wilt verwijderen?','Verwijderen', function(){
    DB.mbActivities = (DB.mbActivities||[]).filter(x=>x.id!==id);
    renderMbActTable();
  }, true);
}

function exportMbActXlsx() {
  if (typeof XLSX === 'undefined') { showConfirm('','Excel lib laadt nog, probeer opnieuw.','OK',null,false); return; }
  var list = DB.mbActivities || [];
  var data = [['Label','Omschrijving','Startdatum','Einddatum','Contactpersoon','E-mail','Telefoon','Ribs']];
  list.forEach(a => {
    var ribNames = (a.ribs||[]).map(rid=>{var r=DB.ribs.find(x=>x.id===rid);return r?r.naam:'?';}).join(', ');
    data.push([a.label||'', a.name, a.startDate||'', a.endDate||'', a.contactPersoon||'', a.email||'', a.telefoon||'', ribNames]);
  });
  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, 'MB Activiteiten');
  XLSX.writeFile(wb, 'WSVW-MB-Activiteiten.xlsx');
}

function exportMbActPdf() {
  var list = DB.mbActivities || [];
  var printDate = new Date().toLocaleDateString('nl-NL',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  var rowsHtml = list.map((a,i) => {
    var ribNames = (a.ribs||[]).map(rid=>{var r=DB.ribs.find(x=>x.id===rid);return r?r.naam:'?';}).join(', ')||'–';
    return `<tr style="background:${i%2===0?'#fff':'#f5f5f5'}">
      <td>${a.label||''}</td><td>${a.name}</td><td>${a.startDate||''}</td><td>${a.endDate||'–'}</td>
      <td>${a.contactPersoon||'–'}</td><td>${a.email||'–'}</td><td>${a.telefoon||'–'}</td><td>${ribNames}</td>
    </tr>`;
  }).join('');
  var html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>WSVW MB Activiteiten</title>
  <style>body{font-family:Arial,sans-serif;font-size:12px;padding:16px}h2{color:#003366;margin:0 0 4px}
  .sub{color:#666;font-size:11px;margin-bottom:14px}table{border-collapse:collapse;width:100%}
  th{background:#003366;color:#fff;padding:6px 10px;text-align:left;font-size:11px}td{padding:5px 10px;border:1px solid #dee2e6;font-size:11px}
  @media print{@page{margin:15mm;size:A4 landscape}body{padding:0}}</style></head><body>
  <h2>WSVW – Activiteiten Materiaalbeheerder</h2>
  <div class="sub">Afdrukdatum: ${printDate}</div>
  <table><thead><tr><th>Label</th><th>Omschrijving</th><th>Startdatum</th><th>Einddatum</th><th>Contactpersoon</th><th>E-mail</th><th>Telefoon</th><th>Ribs</th></tr></thead>
  <tbody>${rowsHtml}</tbody></table></body></html>`;
  var w = window.open('','_blank','width=1100,height=700');
  w.document.write(html); w.document.close(); w.focus(); setTimeout(()=>w.print(), 400);
}

// Geeft terug of een MB-activiteit zichtbaar is op de kalender voor de huidige gebruiker
function isMbActVisibleOnCal(u) {
  var r = getEffectiveRole(u);
  return ['Materiaalbeheerder','Haventeam','Jeugdcommissaris','Technische commissie','Basis admin'].includes(r);
}

// ── Rib form ──────────────────────────────────────────────────────────────
function openRibForm(ribId) {
  _ribEditId = ribId || null;
  document.getElementById('rib-form-title').textContent = ribId ? 'Rib bewerken' : 'Rib toevoegen';
  var r = ribId ? DB.ribs.find(x=>x.id===ribId) : {};
  document.getElementById('rf-nummer').value   = r.nummer  !== undefined ? r.nummer  : '';
  document.getElementById('rf-naam').value     = r.naam    || '';
  document.getElementById('rf-type').value     = r.type    || '';
  document.getElementById('rf-motor').value    = r.motor   || '';
  document.getElementById('rf-vermogen').value = r.vermogen|| '';
  document.getElementById('rf-wegtrailer').value = r.wegtrailer||'';
  document.getElementById('rib-form-modal').classList.remove('hidden');
}
function closeRibForm(e) {
  if (!e || e.target===document.getElementById('rib-form-modal'))
    document.getElementById('rib-form-modal').classList.add('hidden');
}
function saveRibForm() {
  var nummer = parseInt(document.getElementById('rf-nummer').value);
  var naam   = document.getElementById('rf-naam').value.trim();
  if (isNaN(nummer)||!naam) { showConfirm('Verplicht','Bootnummer en naam zijn verplicht.','OK',null,false); return; }
  if (_ribEditId) {
    var r = DB.ribs.find(x=>x.id===_ribEditId);
    r.nummer=nummer; r.naam=naam;
    r.type=document.getElementById('rf-type').value.trim();
    r.motor=document.getElementById('rf-motor').value.trim();
    r.vermogen=document.getElementById('rf-vermogen').value.trim();
    r.wegtrailer=document.getElementById('rf-wegtrailer').value;
  } else {
    DB.ribs.push({id:DB.nextRibId++,nummer,naam,
      type:document.getElementById('rf-type').value.trim(),
      motor:document.getElementById('rf-motor').value.trim(),
      vermogen:document.getElementById('rf-vermogen').value.trim(),
      wegtrailer:document.getElementById('rf-wegtrailer').value, status:'beschikbaar'});
  }
  document.getElementById('rib-form-modal').classList.add('hidden');
  renderRibBeheer();
}
function deleteRib(ribId) {
  showConfirm('Rib verwijderen','Weet je zeker dat je deze rib wilt verwijderen?','Verwijderen',function(){
    DB.ribs=DB.ribs.filter(r=>r.id!==ribId);
    DB.ribAssignments=DB.ribAssignments.filter(a=>a.ribId!==ribId);
    renderRibBeheer();
  },false);
}

// ── Status management ─────────────────────────────────────────────────────
function setRibStatus(ribId, newStatus) {
  var r = DB.ribs.find(x=>x.id===ribId);
  if (!r) return;
  if ((newStatus==='in onderhoud'||newStatus==='defect') && getRibStatus(r)==='toegewezen') {
    var coupled = DB.ribAssignments.filter(a=>a.ribId===ribId);
    if (coupled.length) {
      var names=[...new Set(coupled.map(a=>{var act=DB.activities.find(x=>x.id===a.activityId);return act?act.name:'?'}))].join(', ');
      showConfirm('Rib loskoppelen & status wijzigen','Rib wordt losgekoppeld van: '+names+' en krijgt status "'+newStatus+'".','Bevestigen',function(){
        DB.ribAssignments=DB.ribAssignments.filter(a=>a.ribId!==ribId);
        r.status=newStatus; renderRibBeschikbaar();
      },false); return;
    }
  }
  r.status=newStatus; renderRibBeschikbaar();
}

// ── Assign / uncouple ─────────────────────────────────────────────────────
function setGeenRibForAct(actId) {
  var act = DB.activities.find(x=>x.id===actId);
  if (!act) return;
  act.geenRibNodig = true;
  document.getElementById('rib-assign-modal').classList.add('hidden');
  // Refresh views
  renderCalendar();
  renderRibShortlist();
  renderRibBeschikbaar();
  renderRibToewijzing();
}

function doRibAssign(ribId, actId, dayDate) {
  var d = dayDate||null;
  // Prevent same rib on same day twice
  var days = getDaysForAct(DB.activities.find(x=>x.id===actId)||{});
  var effectiveDay = d || (days.length===1 ? days[0] : null);
  if (effectiveDay) {
    var dayConflict = DB.ribAssignments.find(a =>
      a.ribId===ribId &&
      (a.dayDate===effectiveDay || (!a.dayDate && getDaysForAct(DB.activities.find(x=>x.id===a.activityId)||{}).includes(effectiveDay)))
    );
    if (dayConflict && dayConflict.activityId===actId) { showConfirm('Al gekoppeld','Deze rib is al gekoppeld aan deze activiteit op deze dag.','OK',null,false); return; }
    if (dayConflict) { showConfirm('Rib al bezet','Deze rib is al gekoppeld aan een andere activiteit op '+effectiveDay+'.','OK',null,false); return; }
  }
  DB.ribAssignments.push({ribId, activityId:actId, dayDate:d});
  renderRibAssignBody();
  renderRibBeschikbaar();
  renderRibShortlist();
  renderCalendar(); renderActivities();
}
function uncoupleRib(ribId) {
  DB.ribAssignments=DB.ribAssignments.filter(a=>a.ribId!==ribId);
  renderRibBeschikbaar(); renderRibToewijzing();
}
function removeMbRib(ribId, mbActId) {
  var mba = (DB.mbActivities||[]).find(x=>x.id===mbActId);
  if (!mba) return;
  showConfirm('Loskoppelen','Rib loskoppelen van deze overige rib inzet?','Loskoppelen', function(){
    mba.ribs = (mba.ribs||[]).filter(id=>id!==ribId);
    renderRibToewijzing();
    renderRibBeheer();
  }, true);
}

function uncoupleRibAssign(ribId, actId, dayDate) {
  DB.ribAssignments=DB.ribAssignments.filter(a=>!(a.ribId===ribId&&a.activityId===actId&&(a.dayDate||'')===(dayDate||'')));
  if (document.getElementById('rib-assign-modal') && !document.getElementById('rib-assign-modal').classList.contains('hidden')) renderRibAssignBody();
  renderRibBeschikbaar(); renderRibToewijzing(); renderRibShortlist();
  renderCalendar(); renderActivities();
}
function releaseRibsForActivity(actId) {
  DB.ribAssignments=DB.ribAssignments.filter(a=>a.activityId!==actId);
}
function getRibLabelForActivity(actId, dayDate) {
  var assigns = DB.ribAssignments.filter(a=>a.activityId===actId&&(!dayDate||a.dayDate===dayDate||!a.dayDate));
  if (!assigns.length) return '';
  return assigns.map(a=>{var r=DB.ribs.find(x=>x.id===a.ribId);return r?r.nummer+' – '+r.naam:'';}).filter(Boolean).join(', ');
}
function getDaysForAct(act) {
  if (!act||!act.startDate) return [];
  if (!act.endDate||act.endDate<=act.startDate) return [act.startDate];
  var days=[],cur=new Date(act.startDate+'T00:00:00'),last=new Date(act.endDate+'T00:00:00');
  while(cur<=last){days.push(cur.toISOString().slice(0,10));cur.setDate(cur.getDate()+1);}
  return days;
}



// ── PDF Export functies ────────────────────────────────────────────────────
function openPdfModal() {
  var sel = document.getElementById('pdf-team-sel');
  var teams = isBasisAdmin(CU)||isTC(CU)||isJC(CU) ? DB.teams : DB.teams.filter(t=>(CU.managedTeams||[]).includes(t.id));
  sel.innerHTML = teams.map(t=>`<option value="${t.id}">${t.name}</option>`).join('');
  // Default: today – 3 months ... today + 3 months
  var now = new Date();
  var van = new Date(now); van.setMonth(van.getMonth()-3);
  var tot = new Date(now); tot.setMonth(tot.getMonth()+3);
  document.getElementById('pdf-van').value = van.toISOString().slice(0,10);
  document.getElementById('pdf-tot').value = tot.toISOString().slice(0,10);
  document.getElementById('pdf-modal').classList.remove('hidden');
}

function closePdfModal(e) {
  if (!e || e.target === document.getElementById('pdf-modal'))
    document.getElementById('pdf-modal').classList.add('hidden');
}

function generatePdf() {
  var teamId = parseInt(document.getElementById('pdf-team-sel').value);
  var van    = document.getElementById('pdf-van').value;
  var tot    = document.getElementById('pdf-tot').value;
  if (!teamId || !van || !tot) { showConfirm('Veld(en) leeg','Vul team, van- en tot-datum in.','OK',null,false); return; }

  var team  = DB.teams.find(t=>t.id===teamId)||{name:'?'};
  var acts  = DB.activities
    .filter(a=>a.team===teamId && a.startDate>=van && a.startDate<=tot)
    .sort((a,b)=>a.startDate.localeCompare(b.startDate));
  var members = DB.users.filter(u=>
    (u.role==='Teamlid'||(u.extraRoles||[]).includes('Teamlid')) &&
    u.status==='actief' && u.team===teamId
  ).sort((a,b)=>a.name.localeCompare(b.name,'nl'));

  var printDate = new Date().toLocaleDateString('nl-NL',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  var vanDisp   = new Date(van+'T00:00:00').toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric'});
  var totDisp   = new Date(tot+'T00:00:00').toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric'});

  // Build HTML table
  var colsAct = acts.map(a => {
    var dateStr = new Date(a.startDate+'T00:00:00').toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
    if (a.endDate) dateStr += '–'+new Date(a.endDate+'T00:00:00').toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
    var loc = a.loc && a.loc.toLowerCase()!=='wsvw' ? `<br><small>${a.loc.split(' ')[0]}</small>` : '';
    return `<th style="min-width:72px;text-align:center;font-size:10px;padding:6px 4px">${a.type==='wedstrijd'?'🏁':'⛵'}<br>${a.name.substring(0,14)}<br>${dateStr}${loc}</th>`;
  }).join('');

  var dataRows = members.map((m,mi) => {
    var bg = mi%2===0?'#fff':'#f4f6f8';
    var cells = acts.map(a=>{
      var att = act_att_effective(a,m.id);
      var col = att==='ja'?'#1a7a3b':att==='nee'?'#991b1b':'#555';
      var bg2 = att==='ja'?'#e8f5ed':att==='nee'?'#fee2e2':'#f9f9f9';
      return `<td style="text-align:center;background:${bg2};color:${col};font-weight:600;font-size:12px;padding:5px 4px">${att==='ja'?'Ja':att==='nee'?'Nee':'??'}</td>`;
    }).join('');
    return `<tr style="background:${bg}"><td style="padding:5px 8px;font-size:12px;white-space:nowrap">${m.name}</td>${cells}</tr>`;
  }).join('');

  // Guests row
  var allGuests = new Set();
  acts.forEach(a=>(a.guests||[]).forEach(g=>allGuests.add(g.userId)));
  var guestRows = [...allGuests].map(gid=>{
    var gu = DB.users.find(u=>u.id===gid)||{name:'?', team:null};
    var gTeam = gu.team ? (DB.teams.find(t=>t.id===gu.team)||{name:'?'}).name : '–';
    var cells = acts.map(a=>{
      var isGuest = (a.guests||[]).find(g=>g.userId===gid);
      if (!isGuest) return '<td style="text-align:center;color:#ccc;font-size:11px">–</td>';
      var att = act_att_effective(a,gid);
      var col = att==='ja'?'#b45309':att==='nee'?'#991b1b':'#888';
      var bg2 = att==='ja'?'#fef3c7':att==='nee'?'#fee2e2':'#f9f9f9';
      return `<td style="text-align:center;background:${bg2};color:${col};font-weight:600;font-size:12px;padding:5px 4px">${att==='ja'?'Ja':att==='nee'?'Nee':'??'} <span style="font-size:9px">G</span></td>`;
    }).join('');
    return `<tr style="background:#fffbeb"><td style="padding:5px 8px;font-size:11px;white-space:nowrap;color:#b45309">${gu.name} <em>(gast – ${gTeam})</em></td>${cells}</tr>`;
  }).join('');

  var html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<title>WSVW – ${team.name} – Aanwezigheidsoverzicht</title>
<style>
  * { box-sizing:border-box; }
  body { font-family:Arial,sans-serif; font-size:12px; color:#212529; margin:0; padding:16px; }
  h1 { font-size:18px; color:#003366; margin:0 0 4px; }
  .sub { color:#666; font-size:11px; margin-bottom:16px; }
  table { border-collapse:collapse; width:100%; }
  th { background:#003366; color:#fff; padding:6px 4px; font-size:10px; }
  th:first-child { text-align:left; min-width:140px; }
  td { border:1px solid #dee2e6; }
  td:first-child { border-left:2px solid #003366; }
  .legend { margin-top:14px; font-size:10px; color:#666; }
  .legend span { margin-right:14px; }
  @media print {
    @page { margin:15mm; size:A4 landscape; }
    body { padding:0; }
  }
</style>
</head><body>
<h1>WSVW – ${team.name} – Aanwezigheidsoverzicht</h1>
<div class="sub">Periode: ${vanDisp} t/m ${totDisp} &nbsp;|&nbsp; Afdrukdatum: ${printDate} &nbsp;|&nbsp; Teammanager: ${CU.name}</div>
<table>
  <thead><tr><th style="text-align:left;min-width:140px">Teamlid</th>${colsAct}</tr></thead>
  <tbody>${dataRows}${guestRows}</tbody>
</table>
<div class="legend">
  <span style="color:#1a7a3b;font-weight:600">■ Ja</span>
  <span style="color:#991b1b;font-weight:600">■ Nee</span>
  <span style="color:#555;font-weight:600">■ ??</span>
  <span style="color:#b45309">G = Gast-teamlid</span>
</div>
</body></html>`;

  var w = window.open('','_blank','width=1100,height=700');
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(function(){ w.print(); }, 400);
  document.getElementById('pdf-modal').classList.add('hidden');
}

function act_att_effective(act, uid) {
  return act.attendance[uid] || '??';
}

// ── Guest-teamlid functies ────────────────────────────────────────────────
function populateGuestSection(act) {
  var sec = document.getElementById('modal-guest-section');
  var listEl = document.getElementById('modal-guest-list');
  var sel = document.getElementById('modal-guest-sel');
  if (!sec || !isTM(CU)) { if(sec) sec.style.display='none'; return; }
  // Only TM of this team
  if (!(CU.managedTeams||[]).includes(act.team)) { sec.style.display='none'; return; }
  // Same 7-day window as regular attendance mutation
  var actLastDateG = act.endDate || act.startDate;
  var cutoffG = new Date(actLastDateG + 'T00:00:00');
  cutoffG.setDate(cutoffG.getDate() + 7);
  var today0G = new Date(); today0G.setHours(0,0,0,0);
  var guestCanMutate = today0G <= cutoffG;
  sec.style.display='';
  if (!act.guests) act.guests = [];
  // Render current guests
  listEl.innerHTML = act.guests.length === 0
    ? '<div style="font-size:12px;color:var(--gray-500);padding:4px 0">Geen gasten toegevoegd.</div>'
    : act.guests.map(g => {
        var u = DB.users.find(x=>x.id===g.userId)||{name:'?'};
        var att = act.attendance[g.userId] || 'ja';
        var cls = att==='ja'?'att-yes':att==='nee'?'att-no':'att-q';
        var guestBtns = guestCanMutate
          ? `<span style="display:inline-flex;gap:3px;margin-left:6px">
               <button class="att-btn att-k-ja att-btn-uid-${g.userId} ${att==='ja'?'active-ja':''}" onclick="setAttFor(${g.userId},'ja')" style="font-size:10px;padding:2px 5px;border-radius:4px">Ja</button>
               <button class="att-btn att-k-nee att-btn-uid-${g.userId} ${att==='nee'?'active-nee':''}" onclick="setAttFor(${g.userId},'nee')" style="font-size:10px;padding:2px 5px;border-radius:4px">Nee</button>
               <button onclick="removeGuestFromAct(${g.userId})" style="font-size:10px;padding:2px 5px;border-radius:4px;background:var(--red-light,#fee2e2);color:var(--red);border:1px solid var(--red);cursor:pointer">✕</button>
             </span>`
          : '';
        return `<div class="member-row" style="font-size:12px">
          <span>${u.name} <span style="font-size:10px;color:var(--amber)">gast</span></span>
          <span class="att-label ${cls}">${att}</span>${guestBtns}
        </div>`;
      }).join('');
  // Hide the add-row when the mutation window has passed
  var addRow = sec.querySelector('div[style*="display:flex"]');
  if (addRow) addRow.style.display = guestCanMutate ? '' : 'none';
  if (!guestCanMutate && act.guests.length === 0) {
    // Nothing to show and can't add → hide section entirely
    sec.style.display = 'none'; return;
  }

  // Populate dropdown with all Teamlid users NOT already in team or guests
  var existingIds = new Set([
    ...DB.users.filter(u => userWasInTeamOn(u, act.team, act.startDate) && u.status==='actief').map(u=>u.id),
    ...act.guests.map(g=>g.userId)
  ]);
  var candidates = DB.users.filter(u =>
    (u.role==='Teamlid'||(u.extraRoles||[]).includes('Teamlid')) &&
    u.status==='actief' && !existingIds.has(u.id)
  );
  sel.innerHTML = '<option value="">+ Teamlid als gast toevoegen...</option>' +
    candidates.map(u=>`<option value="${u.id}">${u.name}${u.team?(DB.teams.find(t=>t.id===u.team)||{name:''}).name?' ('+( DB.teams.find(t=>t.id===u.team)||{name:''}).name+')':''  :''}</option>`).join('');
}

function addGuestToAct() {
  var act = DB.activities.find(a=>a.id===currentActId);
  if (!act) return;
  var uid = parseInt(document.getElementById('modal-guest-sel').value);
  if (!uid) return;
  if (!act.guests) act.guests = [];
  if (act.guests.find(g=>g.userId===uid)) return;
  act.guests.push({userId:uid, addedBy:CU.id, addedOn:new Date().toISOString().slice(0,10)});
  act.attendance[uid] = 'ja'; // default ja
  populateGuestSection(act);
  renderCalendar(); renderActivities();
}

function removeGuestFromAct(uid) {
  var act = DB.activities.find(a=>a.id===currentActId);
  if (!act) return;
  act.guests = (act.guests||[]).filter(g=>g.userId!==uid);
  delete act.attendance[uid];
  populateGuestSection(act);
  renderCalendar(); renderActivities();
}

function closeModal(e) {
  if (!e || e.target === document.getElementById('act-modal')) {
    document.getElementById('act-modal').classList.add('hidden');
    renderCalendar();
    renderActivities();
    renderTrainerInzet();
  }
}
