// ======= ACTIVITIES =======
document.addEventListener('DOMContentLoaded', () => {});

function buildActTeamSel() {
  var sel = document.getElementById('fa-team');
  if (!sel) return;
  var allowed = isTM(CU) ? DB.teams.filter(t => (CU.managedTeams||[]).includes(t.id)) : teamsVisibleFor(CU);
  sel.innerHTML = '<option value="">— Selecteer team —</option>' +
    allowed.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
}

function buildActFilterTeamSel() {
  var sel = document.getElementById('act-filter-team');
  if (!sel) return;
  var allowed = isTM(CU) ? DB.teams.filter(t => (CU.managedTeams||[]).includes(t.id)) : DB.teams;
  var curVal = sel.value;
  sel.innerHTML = '<option value="">🏆 Alle teams</option>' +
    allowed.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  if (curVal) sel.value = curVal;
}

var _actShowVerleden = false;

function toggleActVerleden() {
  _actShowVerleden = !_actShowVerleden;
  var btn = document.getElementById('btn-toon-verleden');
  if (btn) {
    btn.textContent = _actShowVerleden ? '🕐 Verberg verleden' : '🕐 Toon verleden';
    btn.style.background = _actShowVerleden ? 'var(--navy-pale)' : '';
    btn.style.color       = _actShowVerleden ? 'var(--navy)'      : '';
    btn.style.fontWeight  = _actShowVerleden ? '600'              : '';
  }
  renderActivities();
}

function clearActFilters() {
  var st = document.getElementById('act-filter-team');
  var van = document.getElementById('act-filter-van');
  var tot = document.getElementById('act-filter-tot');
  if (st) st.value = '';
  if (van) van.value = '';
  if (tot) tot.value = '';
  renderActivities();
}

function renderActivities() {
  // Show PDF export button for TM (and BA/TC/JC who manage teams)
  var pdfBtn = document.getElementById('btn-pdf-export');
  if (pdfBtn) {
    var canExportPdf = isTM(CU) || isBasisAdmin(CU) || isTC(CU) || isJC(CU);
    pdfBtn.style.display = canExportPdf ? '' : 'none';
  }
  buildActTeamSel();
  buildActFilterTeamSel();
  buildActFilterTeamSel();
  var filterTeam = parseInt((document.getElementById('act-filter-team')||{value:''}).value) || null;
  var filterVan  = (document.getElementById('act-filter-van')||{value:''}).value;
  var filterTot  = (document.getElementById('act-filter-tot')||{value:''}).value;
  var todayStr = new Date().toISOString().slice(0,10);
  var acts = isTM(CU)
    ? DB.activities.filter(a => (CU.managedTeams||[]).includes(a.team))
    : DB.activities;
  // Default: hide past activities unless toggle is on
  if (!_actShowVerleden) acts = acts.filter(a => a.startDate >= todayStr);
  if (filterTeam) acts = acts.filter(a => a.team === filterTeam);
  if (filterVan)  acts = acts.filter(a => a.startDate >= filterVan);
  if (filterTot)  acts = acts.filter(a => a.startDate <= filterTot);
  acts = acts.slice().sort((a, b) => a.startDate.localeCompare(b.startDate));

  _sortState = {};
  document.getElementById('act-tbody').innerHTML = acts.map(a => {
    var team = (DB.teams.find(t => t.id === a.team) || {name:'?'}).name;
    var c = attCounts(a);
    var typeIcon = a.type === 'wedstrijd' ? '🏁' : '⛵';
    var dateStr = a.startDate + (a.endDate ? ' t/m ' + a.endDate : '');
    var isPast = a.startDate < todayStr;
    var rowStyle = isPast ? 'opacity:0.55;background:#f5f5f5;' : '';
    var pastLabel = isPast ? '<span style="font-size:10px;color:var(--gray-500);background:var(--gray-100);padding:1px 5px;border-radius:8px;margin-left:4px">verleden</span>' : '';
    return `<tr style="${rowStyle}">
      <td>${dateStr}${pastLabel}</td>
      <td>${team}</td>
      <td>${typeIcon} ${a.type}</td>
      <td>${a.name}${a.geenVerrekening ? '<span style="margin-left:5px;font-size:10px;background:var(--amber-light);color:var(--amber);padding:1px 6px;border-radius:8px;font-weight:600">Geen verrekening</span>' : ''}</td>
      <td style="font-size:12px">${a.startTime}–${a.endTime}</td>
      <td style="font-size:12px">${a.loc || 'WSVW'}</td>
      <td style="font-size:12px">${(() => {
        var assignedTrainers = (a.trainers||[]).map(tid => (DB.users.find(u=>u.id===tid)||{name:'?'}).name);
        if (assignedTrainers.length > 0) {
          return '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--gray-500);margin-right:5px;vertical-align:middle"></span>' + assignedTrainers.join(', ');
        }
        // Check if any trainer indicated availability for this activity
        var allTrainers = DB.users.filter(u => (u.role==='Trainer'||(u.extraRoles||[]).includes('Trainer')) && u.status==='actief');
        var hasWel = allTrainers.some(t => DB.trainerAvailability[t.id+'_'+a.id] === 'wel');
        var hasNiet = allTrainers.some(t => DB.trainerAvailability[t.id+'_'+a.id] === 'niet');
        // Only show green when trainers with 'wel' can actually be coupled (not already bezet elsewhere)
        var selectableWel = allTrainers.filter(t => DB.trainerAvailability[t.id+'_'+a.id] === 'wel' &&
          !DB.activities.some(other => other.id !== a.id && other.startDate === a.startDate && (other.trainers||[]).includes(t.id)));
        if (selectableWel.length > 0) return '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--green);margin-right:5px;vertical-align:middle"></span><span style="color:var(--gray-500)">' + selectableWel.length + ' beschikbaar</span>';
        if (hasNiet) return '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--red);margin-right:5px;vertical-align:middle"></span><span style="color:var(--gray-500)">Niet beschikbaar</span>';
        return '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--red);margin-right:5px;vertical-align:middle"></span><span style="color:var(--gray-500)">—</span>';
      })()}</td>
      <td><span class="att-mini-pill att-yes">✓${c.yes}</span></td>
      <td><span class="att-mini-pill att-no">✗${c.no}</span></td>
      <td><span class="att-mini-pill att-q">??${c.q}</span></td>
      <td style="text-align:center">${
        a.geenRibNodig
          ? '<span title="Geen rib gereserveerd" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--gray-400)"></span>'
          : DB.ribAssignments.some(ra=>ra.activityId===a.id)
            ? '<span title="Rib toegewezen" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--green)"></span>'
            : '<span title="Geen rib" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--red)"></span>'
      }</td>
      <td>
        ${(isTM(CU)||canManageUsers(CU)) ? (isPastDate(a.startDate) && !isBasisAdmin(CU) ? '<span style="font-size:11px;color:var(--gray-500)">Verleden</span>' : `<button class="btn btn-secondary" style="font-size:11px;padding:4px 8px;margin-right:3px" onclick="editActivity(${a.id}, event)">Wijzigen</button>`) : ''}
        ${!isMaterialbeheerder(CU) ? `<button class="btn btn-danger" style="font-size:11px;padding:4px 8px" onclick="deleteActivity(${a.id})">Verwijderen</button>` : ''}
      </td>
    </tr>`;
  }).join('');
}

function toggleTrainerNodigForm(prefix) {
  var cb    = document.getElementById(prefix + '-trainer-nodig');
  var badge = document.getElementById(prefix + '-trainer-nodig-badge');
  var wrap  = document.getElementById(prefix + '-trainer-select-wrap');
  if (!cb) return;
  var nodig = cb.checked;
  if (wrap)  wrap.style.display = nodig ? '' : 'none';
  if (badge) {
    badge.textContent = nodig ? (prefix === 'fa' ? 'Trainer vereist' : 'Vereist') : 'Geen trainer';
    badge.style.background = nodig ? 'var(--green-light)' : 'var(--gray-100)';
    badge.style.color       = nodig ? 'var(--green)'      : 'var(--gray-500)';
  }
}

function openActForm(prefDate, prefTeam) {
  document.getElementById('act-form-wrap').classList.remove('hidden');
  if (prefDate) document.getElementById('fa-startdate').value = prefDate;
  buildActTeamSel();
  if (prefTeam) document.getElementById('fa-team').value = prefTeam;
  // Default tijden
  document.getElementById('fa-starttime').value = '10:00';
  document.getElementById('fa-endtime').value   = '16:00';
  document.getElementById('fa-enddate').value   = '';
  // Default: trainer nodig = ja
  var tncb = document.getElementById('fa-trainer-nodig');
  if (tncb) { tncb.checked = true; toggleTrainerNodigForm('fa'); }
  updateFaRibType();
  document.getElementById('fa-loc').value = 'WSVW';
  // rib-form-wrap is altijd zichtbaar; details worden bijgewerkt via updateRibDetailsVisibility
  var rtWrap = document.getElementById('fa-rib-type-wrap'); if (rtWrap) rtWrap.style.display='none';
  initTrainerSelect('fa', prefDate||'', null, []);
  document.getElementById('fa-rib-tonnetjes').checked = false;
  document.getElementById('fa-geen-verrekening').checked = false;
  updateVerrekeningStyle();
  // Reset geen rib nodig
  var geenRibCb = document.getElementById('fa-geen-rib-nodig');
  if (geenRibCb) geenRibCb.checked = false;
  updateRibDetailsVisibility();
  document.getElementById('fa-loc').oninput = updateRibDetailsVisibility;
  // Re-init trainers when start/end date changes (multiday support)
  function refreshFaTrainerDay() {
    var start = document.getElementById('fa-startdate').value;
    var end   = document.getElementById('fa-enddate').value;
    var dayRow = document.getElementById('fa-trainer-day-row');
    var daySel = document.getElementById('fa-trainer-day-sel');
    if (end && end > start) {
      // Populate day selector with each date in range
      dayRow.style.display = '';
      var days = [];
      var cur = new Date(start + 'T00:00:00');
      var last = new Date(end + 'T00:00:00');
      while (cur <= last) {
        var ds = lokaleDatum(cur);
        days.push(ds);
        cur.setDate(cur.getDate()+1);
      }
      var prevDay = daySel.value;
      daySel.innerHTML = days.map(d => {
        var label = new Date(d+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'});
        return `<option value="${d}">${label}</option>`;
      }).join('');
      if (days.includes(prevDay)) daySel.value = prevDay;
      initTrainerSelect('fa', daySel.value, null, getSelectedTrainers('fa'));
    } else {
      dayRow.style.display = 'none';
      initTrainerSelect('fa', start, null, getSelectedTrainers('fa'));
    }
  }
  document.getElementById('fa-startdate').onchange = refreshFaTrainerDay;
  document.getElementById('fa-enddate').onchange   = refreshFaTrainerDay;
  document.getElementById('fa-type').onchange = toggleRibTonnetjesVisibility;
  toggleRibTonnetjesVisibility();

}

function updateVerrekeningStyle() {
  var cb = document.getElementById('fa-geen-verrekening');
  var badge = document.getElementById('fa-verrekening-badge');
  if (!cb || !badge) return;
  if (cb.checked) {
    badge.textContent = 'Geen verrekening';
    badge.style.background = 'var(--amber-light)';
    badge.style.color = 'var(--amber)';
  } else {
    badge.textContent = 'Verrekening actief';
    badge.style.background = 'var(--green-light)';
    badge.style.color = 'var(--green)';
  }
}

function toggleGeenRibNodig() {
  updateRibDetailsVisibility();
}

// Rib-details (heen/terug velden) verbergen als locatie WSVW én geen-rib-nodig NIET aangevinkt
// De wrapper zelf (incl. checkbox) is altijd zichtbaar voor TM
function updateRibDetailsVisibility() {
  var loc      = (document.getElementById('fa-loc') ? document.getElementById('fa-loc').value.trim() : '');
  var geenRib  = document.getElementById('fa-geen-rib-nodig');
  var details  = document.getElementById('fa-rib-details-wrap');
  if (!details) return;
  // Toon rib-heen/terug als: locatie niet-WSVW OF geen-rib-nodig staat UIT
  var isWsvw   = !loc || loc.toLowerCase() === 'wsvw';
  var geenRibChecked = geenRib && geenRib.checked;
  details.style.display = (isWsvw || geenRibChecked) ? 'none' : '';
}

function toggleRibForm() {
  updateRibDetailsVisibility();
}

function updateFaRibType() {
  var loc = (document.getElementById('fa-loc')||{value:'WSVW'}).value.trim();
  var isExt = loc && loc.toLowerCase() !== 'wsvw';
  var typeWrap = document.getElementById('fa-rib-type-wrap');
  if (typeWrap) typeWrap.style.display = isExt ? '' : 'none';
  // Also show/hide rib transport heen/terug form
  var ribFormWrap = document.getElementById('rib-form-wrap');
  if (ribFormWrap) ribFormWrap.classList.toggle('hidden', !isExt);
}
function updateEmRibType() {
  var loc = (document.getElementById('em-loc')||{value:'WSVW'}).value.trim();
  var isExt = loc && loc.toLowerCase() !== 'wsvw';
  var wrap = document.getElementById('em-rib-type-wrap');
  if (wrap) wrap.style.display = isExt ? '' : 'none';
  var heenWrap = document.getElementById('em-rib-heen-wrap');
  if (heenWrap) heenWrap.style.display = isExt ? '' : 'none';
}
function updateRibTonnetjesLabel() {}
function toggleRibTonnetjesVisibility() {
  var type = document.getElementById('fa-type').value;
  var wrap = document.getElementById('fa-rib-tonnetjes').closest('.form-grid');
  if (wrap) wrap.style.display = type === 'wedstrijd' ? '' : 'none';
  if (type !== 'wedstrijd') document.getElementById('fa-rib-tonnetjes').checked = false;
}

function closeActForm() { document.getElementById('act-form-wrap').classList.add('hidden'); delete document.getElementById('act-form-wrap').dataset.editId; document.querySelector('#act-form-wrap .card-title').textContent='Activiteit toevoegen'; }

function saveActivity() {
  var team = parseInt(document.getElementById('fa-team').value) || 0;
  var startDate = document.getElementById('fa-startdate').value;
  if (!team) { showConfirm('Team verplicht', 'Selecteer een team voordat je de activiteit opslaat.', 'OK', null, false); return; }
  var endDate = document.getElementById('fa-enddate').value;
  var name = document.getElementById('fa-name').value.trim();
  var type = document.getElementById('fa-type').value;
  if (!startDate || !name) { showConfirm('Verplichte velden', 'Datum en omschrijving zijn verplicht.', 'OK', null, false); return; }
  var loc = document.getElementById('fa-loc').value.trim() || 'WSVW';
  var editId = document.getElementById('act-form-wrap').dataset.editId;
  var actData = {
    team, type, name, startDate, endDate,
    startTime: document.getElementById('fa-starttime').value,
    endTime: document.getElementById('fa-endtime').value,
    loc, ribHeen: document.getElementById('fa-rib-heen').value,
    ribTerug: document.getElementById('fa-rib-terug').value,
    trainers: getSelectedTrainers('fa'),
    ribTrailerType: (document.getElementById('fa-rib-type-wrap')&&document.getElementById('fa-rib-type-wrap').style.display!=='none') ? (document.getElementById('fa-rib-type')||{value:'zonder_trailer'}).value : null,
    trainerNodig: document.getElementById('fa-trainer-nodig') ? document.getElementById('fa-trainer-nodig').checked : true,
    ribTonnetjes: type === 'wedstrijd' && document.getElementById('fa-rib-tonnetjes').checked,
    geenVerrekening: document.getElementById('fa-geen-verrekening').checked,
    geenRibNodig: (document.getElementById('fa-geen-rib-nodig') && document.getElementById('fa-geen-rib-nodig').checked) ? true : false,
  };
  if (editId) {
    var existing = DB.activities.find(a => a.id == editId);
    if (existing) Object.assign(existing, actData);
    delete document.getElementById('act-form-wrap').dataset.editId;
  } else {
    DB.activities.push({ id: DB.nextId.activities++, ...actData, attendance: {} });
  }
  // Mark trainerLastSeen as stale so trainers see the new/changed activity highlighted
  DB.trainerLastSeen = {};
  document.querySelector('#act-form-wrap .card-title').textContent = 'Activiteit toevoegen';
  closeActForm(); renderActivities(); renderCalendar();
  bewaar();
}

var _actEditId = null;

function editActivity(aid, event) {
  var act = DB.activities.find(a => a.id === aid);
  if (!act) return;
  // Guard: past-date for non-admin
  if (isPastDate(act.startDate) && !isBasisAdmin(CU)) {
    showConfirm('Niet toegestaan', 'Activiteiten in het verleden kunnen alleen door de Basis admin worden gewijzigd.', 'OK', null, false);
    return;
  }
  _actEditId = aid;
  // Fill popup fields
  var sel = document.getElementById('em-team');
  sel.innerHTML = (isTM(CU) ? DB.teams.filter(t => (CU.managedTeams||[]).includes(t.id)) : teamsVisibleFor(CU))
    .map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  sel.value = act.team;
  document.getElementById('em-type').value = act.type;
  document.getElementById('em-startdate').value = act.startDate;
  document.getElementById('em-enddate').value = act.endDate || '';
  document.getElementById('em-starttime').value = act.startTime;
  document.getElementById('em-endtime').value = act.endTime;
  document.getElementById('em-name').value = act.name;
  document.getElementById('em-loc').value = act.loc || 'WSVW';
  initTrainerSelect('em', act.startDate, act.id, act.trainers||[]);
  document.getElementById('em-rib-tonnetjes').checked = !!act.ribTonnetjes;
  document.getElementById('em-geen-verrekening').checked = !!act.geenVerrekening;
  // Load trainerNodig (default true for old activities without the field)
  var emTnCb = document.getElementById('em-trainer-nodig');
  if (emTnCb) { emTnCb.checked = act.trainerNodig !== false; toggleTrainerNodigForm('em'); }
  // Load ribTrailerType
  updateEmRibType();
  var emRibType = document.getElementById('em-rib-type');
  if (emRibType && act.ribTrailerType) emRibType.value = act.ribTrailerType;
  // Load rib heen/terug transport fields
  var emRibHeenWrap = document.getElementById('em-rib-heen-wrap');
  // Altijd zichtbaar — details worden verborgen via geen-rib-nodig + locatie
  if (emRibHeenWrap) emRibHeenWrap.style.display = '';
  var emRibHeenEl  = document.getElementById('em-rib-heen');
  var emRibTerugEl = document.getElementById('em-rib-terug');
  if (emRibHeenEl)  emRibHeenEl.value  = act.ribHeen  || '';
  if (emRibTerugEl) emRibTerugEl.value = act.ribTerug || '';
  // Load geenRibNodig; verberg rib-details-inner als locatie WSVW of geen-rib-nodig aan
  var geenRibCb = document.getElementById('em-geen-rib-nodig');
  if (geenRibCb) {
    geenRibCb.checked = !!act.geenRibNodig;
    // Toon rib-details-inner als: locatie niet-WSVW én geen-rib-nodig uit
    var emLoc = document.getElementById('em-loc');
    var emLocVal = emLoc ? emLoc.value.trim().toLowerCase() : '';
    var inner = document.getElementById('em-rib-details-inner');
    if (inner) inner.style.display = (act.geenRibNodig || !emLocVal || emLocVal === 'wsvw') ? 'none' : '';
    // Koppel locatieveld aan visibility-update
    if (emLoc) emLoc.oninput = function() {
      var cb = document.getElementById('em-geen-rib-nodig');
      var inn = document.getElementById('em-rib-details-inner');
      if (inn) inn.style.display = (!this.value.trim() || this.value.trim().toLowerCase() === 'wsvw' || (cb && cb.checked)) ? 'none' : '';
    };
  }
  updateEditVerrekeningStyle();
  toggleEditRibTonnetjes();
  document.getElementById('act-edit-modal-title').textContent = 'Activiteit wijzigen: ' + act.name;

  // Position modal near the button/row
  var modal = document.getElementById('act-edit-modal');
  var overlay = document.getElementById('act-edit-overlay');
  modal.style.display = 'block';
  overlay.style.display = 'block';

  // Calculate position based on click event or row
  var rect = event && event.currentTarget ? event.currentTarget.getBoundingClientRect() : null;
  var mh = Math.min(window.innerHeight * 0.8, 520);
  var mt = rect ? (rect.bottom + 8) : (window.innerHeight / 2 - mh/2);
  // Clamp to viewport
  mt = Math.max(10, Math.min(mt, window.innerHeight - mh - 10));
  var ml = Math.max(10, Math.min(rect ? rect.left : 200, window.innerWidth - 540));
  modal.style.top = mt + 'px';
  modal.style.left = ml + 'px';
}

function closeActEditModal() {
  document.getElementById('act-edit-modal').style.display = 'none';
  document.getElementById('act-edit-overlay').style.display = 'none';
  _actEditId = null;
}

function updateEditVerrekeningStyle() {
  var cb = document.getElementById('em-geen-verrekening');
  var badge = document.getElementById('em-verrekening-badge');
  if (!badge) return;
  if (cb.checked) { badge.textContent = 'Geen verrekening'; badge.style.background = 'var(--amber-light)'; badge.style.color = 'var(--amber)'; }
  else { badge.textContent = 'Verrekening actief'; badge.style.background = 'var(--green-light)'; badge.style.color = 'var(--green)'; }
}

function toggleEditRibTonnetjes() {
  var type = document.getElementById('em-type').value;
  document.getElementById('em-rib-tonnetjes-wrap').style.display = type === 'wedstrijd' ? '' : 'none';
  if (type !== 'wedstrijd') document.getElementById('em-rib-tonnetjes').checked = false;
}

function saveActEdit() {
  var act = DB.activities.find(a => a.id === _actEditId);
  if (!act) return;
  if (!document.getElementById('em-startdate').value || !document.getElementById('em-name').value.trim()) {
    showConfirm('Verplichte velden', 'Datum en omschrijving zijn verplicht.', 'OK', null, false); return;
  }
  var type = document.getElementById('em-type').value;
  act.team = parseInt(document.getElementById('em-team').value);
  act.type = type;
  act.startDate = document.getElementById('em-startdate').value;
  act.endDate = document.getElementById('em-enddate').value;
  act.startTime = document.getElementById('em-starttime').value;
  act.endTime = document.getElementById('em-endtime').value;
  act.name = document.getElementById('em-name').value.trim();
  act.loc = document.getElementById('em-loc').value.trim() || 'WSVW';
  act.trainers = getSelectedTrainers('em');
  act.ribTrailerType = (document.getElementById('em-rib-type-wrap')&&document.getElementById('em-rib-type-wrap').style.display!=='none') ? (document.getElementById('em-rib-type')||{value:'zonder_trailer'}).value : null;
  act.trainerNodig = document.getElementById('em-trainer-nodig') ? document.getElementById('em-trainer-nodig').checked : true;
  act.ribTonnetjes = type === 'wedstrijd' && document.getElementById('em-rib-tonnetjes').checked;
  act.geenVerrekening = document.getElementById('em-geen-verrekening').checked;
  act.geenRibNodig = (document.getElementById('em-geen-rib-nodig') && document.getElementById('em-geen-rib-nodig').checked) ? true : false;
  // Save rib transport fields
  var emH = document.getElementById('em-rib-heen');
  var emT = document.getElementById('em-rib-terug');
  act.ribHeen  = emH ? emH.value.trim() : (act.ribHeen||'');
  act.ribTerug = emT ? emT.value.trim() : (act.ribTerug||'');
  DB.trainerLastSeen = {}; // force highlight for trainers
  closeActEditModal();
  renderActivities();
  renderCalendar();
  bewaar();
}

function deleteActivity(aid) {
  showConfirm('Activiteit verwijderen', 'Weet je zeker dat je deze activiteit wilt verwijderen? Ook de ingevulde aanwezigheid verdwijnt.', 'Verwijderen', function() {
    releaseRibsForActivity(aid);
    DB.activities = DB.activities.filter(a => a.id !== aid);
    DB.trainerLastSeen = {};
    renderActivities();
  }, true);
}

function quickAddAct(dateStr, teamId) {
  showPage('activiteiten');
  openActForm(dateStr, teamId);
}
