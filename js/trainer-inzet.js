// ======= TRAINER INZET TAB =======
function updateTiViewBtns() {
  // JC: hide bezet + verleden buttons
  var hideExtra = isJC(CU) && !isBasisAdmin(CU);
  ['bezet','verleden'].forEach(v => {
    var btn = document.getElementById('ti-btn-' + v);
    if (btn) btn.style.display = hideExtra ? 'none' : '';
  });
}
function switchTiView(view) {
  updateTiViewBtns();
  ['inzet','bezet','verleden'].forEach(v => {
    var el = document.getElementById('ti-view-' + v);
    var btn = document.getElementById('ti-btn-' + v);
    if (el) el.style.display = v === view ? '' : 'none';
    if (btn) {
      btn.className = v === view ? 'btn btn-primary' : 'btn btn-secondary';
      btn.style.fontSize = '12px';
    }
  });
  // Trigger refresh so content is up to date
  renderTrainerInzet();
}

function clearTiFilters() {
  var v=document.getElementById('ti-filter-van'); if(v) v.value='';
  var t=document.getElementById('ti-filter-tot'); if(t) t.value='';
  renderTrainerInzet();
}
function renderTrainerInzet() {
  updateTiViewBtns();
  var today = new Date(); today.setHours(0,0,0,0);
  var todayStr = today.toISOString().slice(0,10);
  var isTrainerView = isTrainer(CU);
  var canWrite = isTrainerView; // only trainer can toggle availability

  // Update trainerLastSeen for the current trainer
  var lastSeenTs = null;
  if (isTrainerView) {
    lastSeenTs = DB.trainerLastSeen[CU.id] || null;
    DB.trainerLastSeen[CU.id] = new Date().toISOString();
  }

  // Populate team filter
  var tiSel = document.getElementById('ti-team-sel');
  var prevVal = tiSel.value || 'all';
  tiSel.innerHTML = '<option value="all">Alle teams</option>' +
    DB.teams.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  tiSel.value = prevVal;
  var filterTeam = tiSel.value === 'all' ? null : parseInt(tiSel.value);

  // Gather upcoming activities (today + future)
  var tiVan = (document.getElementById('ti-filter-van')||{value:''}).value;
  var tiTot = (document.getElementById('ti-filter-tot')||{value:''}).value;
  var acts = DB.activities.filter(a => {
    if (a.trainerNodig === false) return false;
    if (!tiVan && !tiTot && a.startDate < todayStr) return false; // default: upcoming only
    if (tiVan && (a.endDate||a.startDate) < tiVan) return false;
    if (tiTot && a.startDate > tiTot) return false;
    if (!tiVan && a.startDate < todayStr) return false;
    return true;
  });
  if (filterTeam) acts = acts.filter(a => a.team === filterTeam);
  acts.sort((a,b) => a.startDate.localeCompare(b.startDate) || a.startTime.localeCompare(b.startTime));

  // Group by date
  var byDate = {};
  acts.forEach(a => {
    if (!byDate[a.startDate]) byDate[a.startDate] = [];
    byDate[a.startDate].push(a);
  });

  var upcomingEl = document.getElementById('ti-upcoming');
  if (Object.keys(byDate).length === 0) {
    upcomingEl.innerHTML = '<div style="color:var(--gray-500);font-size:13px;padding:12px 0">Geen aankomende activiteiten.</div>';
  } else {
    upcomingEl.innerHTML = Object.keys(byDate).sort().map(dateStr => {
      var dayActs = byDate[dateStr];
      var dayLabel = fmtDateLong(dateStr);
      var rows = dayActs.map(a => buildTiRow(a, dateStr, canWrite, lastSeenTs, isTrainerView)).join('');
      return `<div class="ti-day-block">
        <div class="ti-day-header">📅 ${dayLabel}</div>
        ${rows}
      </div>`;
    }).join('');
  }

  // Bezet card: upcoming activities where this trainer is already coupled
  var bezetCard = document.getElementById('ti-bezet-card');
  var bezetTbody = document.getElementById('ti-bezet-tbody');
  var bezetEmpty = document.getElementById('ti-bezet-empty');
  if (isTrainerView) {
    bezetCard.style.display = '';
    var bezetActs = DB.activities.filter(a =>
      a.startDate >= todayStr && (a.trainers||[]).includes(CU.id)
    );
    if (filterTeam) bezetActs = bezetActs.filter(a => a.team === filterTeam);
    bezetActs.sort((a,b) => a.startDate.localeCompare(b.startDate));
    if (bezetActs.length === 0) {
      bezetTbody.innerHTML = '';
      bezetEmpty.style.display = '';
    } else {
      bezetEmpty.style.display = 'none';
      bezetTbody.innerHTML = bezetActs.map(a => {
        var team = DB.teams.find(t => t.id === a.team) || {name:'?'};
        return `<tr style="border-bottom:1px solid var(--gray-200)">
          <td style="padding:5px 10px">${fmtDate(a.startDate)}</td>
          <td style="padding:5px 10px">${team.name}</td>
          <td style="padding:5px 10px"><strong>${a.name}</strong></td>
          <td style="padding:5px 10px">${a.type === 'wedstrijd' ? '🏁 Wedstrijd' : '⛵ Training'}</td>
          <td style="padding:5px 10px;font-size:12px">${a.startTime} – ${a.endTime}</td>
          <td style="padding:5px 10px;font-size:12px">${a.loc||'WSVW'}</td>
        </tr>`;
      }).join('');
    }
  } else {
    bezetCard.style.display = 'none';
  }

  // Past activities table (trainer only: show activities where this trainer was coupled)
  var pastCard = document.getElementById('ti-past-card');
  var pastTbody = document.getElementById('ti-past-tbody');
  var pastEmpty = document.getElementById('ti-past-empty');
  if (isTrainerView) {
    pastCard.style.display = '';
    var pastActs = DB.activities.filter(a =>
      a.startDate < todayStr && (a.trainers||[]).includes(CU.id)
    );
    if (filterTeam) pastActs = pastActs.filter(a => a.team === filterTeam);
    pastActs.sort((a,b) => b.startDate.localeCompare(a.startDate));
    if (pastActs.length === 0) {
      pastTbody.innerHTML = '';
      pastEmpty.style.display = '';
    } else {
      pastEmpty.style.display = 'none';
      pastTbody.innerHTML = pastActs.map(a => {
        var team = DB.teams.find(t => t.id === a.team) || {name:'?'};
        return `<tr style="border-bottom:1px solid var(--gray-200)">
          <td style="padding:5px 10px">${fmtDate(a.startDate)}</td>
          <td style="padding:5px 10px">${team.name}</td>
          <td style="padding:5px 10px">${a.name}</td>
          <td style="padding:5px 10px">${a.type === 'wedstrijd' ? '🏁 Wedstrijd' : '⛵ Training'}</td>
          <td style="padding:5px 10px;font-size:12px">${a.startTime} – ${a.endTime}</td>
          <td style="padding:5px 10px;font-size:12px">${a.loc||'WSVW'}</td>
        </tr>`;
      }).join('');
    }
  } else {
    pastCard.style.display = 'none';
  }
}

function buildTiRow(act, dateStr, canWrite, lastSeenTs, isTrainerView) {
  var today = new Date(); today.setHours(0,0,0,0);
  var actDate = new Date(dateStr + 'T00:00:00');
  var isPast = actDate < today;
  var team = DB.teams.find(t => t.id === act.team) || {name:'?'};
  var typeLabel = act.type === 'wedstrijd' ? '🏁' : '⛵';
  var trainerNames = (act.trainers||[]).map(tid => (DB.users.find(u=>u.id===tid)||{name:'?'}).name).join(', ');
  var bezetBadge = trainerNames ? `<span class="ti-trainer-badge">👤 ${trainerNames}</span>` : '';

  // Is this activity new since last trainer visit?
  var isNew = isTrainerView && lastSeenTs && act.startDate >= lastSeenTs.slice(0,10) && !isPast;
  var rowClass = isPast ? 'ti-row ti-past' : isNew ? 'ti-row ti-new' : 'ti-row';

  // Availability button (only trainer sees own, others see result)
  var availHtml = '';
  if (isTrainerView && !isPast) {
    var avKey = CU.id + '_' + act.id;
    var avVal = DB.trainerAvailability[avKey] || 'leeg';
    var isBezet = (act.trainers||[]).includes(CU.id);
    if (isBezet) {
      availHtml = `<span class="ti-bezet-pill">Bezet</span>`;
    } else {
      var welClass  = avVal === 'wel'  ? 'wel'  : 'leeg';
      var nietClass = avVal === 'niet' ? 'niet' : 'leeg';
      availHtml = `
        <button class="ti-avail-btn ${welClass}" onclick="setTrainerAvail(${act.id}, 'wel')" title="Beschikbaar">✓ Wel</button>
        <button class="ti-avail-btn ${nietClass}" onclick="setTrainerAvail(${act.id}, 'niet')" title="Niet beschikbaar" style="margin-left:4px">✗ Niet</button>`;
    }
  } else if (!isTrainerView) {
    // Managers/admins: show availability summary
    var trainers = getAllTrainers();
    var welCount = trainers.filter(t => DB.trainerAvailability[t.id+'_'+act.id] === 'wel').length;
    var nietCount = trainers.filter(t => DB.trainerAvailability[t.id+'_'+act.id] === 'niet').length;
    availHtml = `<span style="font-size:11px;color:var(--green)">✓${welCount}</span> <span style="font-size:11px;color:var(--red)">✗${nietCount}</span>`;
  }

  return `<div class="${rowClass}">
    <span style="font-size:16px">${typeLabel}</span>
    <span><strong>${act.name}</strong> <span style="font-size:11px;color:var(--gray-500)">${team.name} · ${act.startTime}–${act.endTime} · ${act.loc||'WSVW'}</span>${bezetBadge ? '<br>'+bezetBadge : ''}</span>
    <span style="font-size:11px;color:var(--gray-500)">${isNew ? '<span style="color:#b45309;font-weight:600">🆕 Nieuw</span>' : ''}</span>
    <span>${availHtml}</span>
    <span></span>
    <span></span>
  </div>`;
}

function setTrainerAvail(actId, val) {
  if (!CU || !isTrainer(CU)) return;
  var act = DB.activities.find(a => a.id === actId);
  if (!act) return;
  var key = CU.id + '_' + actId;
  var current = DB.trainerAvailability[key] || 'leeg';
  // Toggle: clicking the same button again clears the selection
  DB.trainerAvailability[key] = (current === val) ? 'leeg' : val;
  renderTrainerInzet();
}

function fmtDateLong(dateStr) {
  if (!dateStr) return '';
  var d = new Date(dateStr + 'T00:00:00');
  var days = ['Zondag','Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag'];
  var months = ['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december'];
  return days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
}
