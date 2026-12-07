// ======= TRAINER MULTI-SELECT WIDGET =======
// prefix = 'fa' (add form) or 'em' (edit modal)
// dateStr = activity date, actId = current activity id (null for new), selectedIds = array of user ids
function onTrainerDayChange(prefix) {
  var daySel = document.getElementById(prefix + '-trainer-day-sel');
  var dateStr = daySel ? daySel.value : '';
  initTrainerSelect(prefix, dateStr, null, getSelectedTrainers(prefix));
}

function initTrainerSelect(prefix, dateStr, actId, selectedIds) {
  var sel = selectedIds ? selectedIds.slice() : [];
  // Store selections in element dataset
  var tagsEl = document.getElementById(prefix + '-trainer-tags');
  var optsEl = document.getElementById(prefix + '-trainer-options');
  var searchEl = document.getElementById(prefix + '-trainer-search');
  if (!tagsEl || !optsEl) return;
  tagsEl._selectedIds = sel;
  if (searchEl) searchEl.value = '';
  renderTrainerWidget(prefix, dateStr, actId);
}

function renderTrainerWidget(prefix, dateStr, actId) {
  var tagsEl = document.getElementById(prefix + '-trainer-tags');
  var optsEl = document.getElementById(prefix + '-trainer-options');
  var searchEl = document.getElementById(prefix + '-trainer-search');
  if (!tagsEl || !optsEl) return;
  var sel = tagsEl._selectedIds || [];
  var searchVal = (searchEl ? searchEl.value : '').toLowerCase().trim();

  // Determine which trainers to show:
  // TM: only trainers who said 'wel' on this date (and not bezet elsewhere)
  // BA/TC: all trainers
  var trainers = getAllTrainers();
  var canFilter = !!dateStr; // always filter on availability when date is known
  if (canFilter) {
    trainers = getAvailableTrainersOn(dateStr, actId);
    // But always keep already-selected trainers visible
    sel.forEach(id => {
      if (!trainers.find(t => t.id === id)) {
        var u = DB.users.find(u => u.id === id);
        if (u) trainers.push(u);
      }
    });
    trainers.sort((a,b) => a.name.localeCompare(b.name,'nl'));
  }

  if (searchVal) trainers = trainers.filter(t => t.name.toLowerCase().includes(searchVal));

  optsEl.innerHTML = trainers.length === 0
    ? `<div style="font-size:12px;color:var(--gray-500);padding:4px 6px">${canFilter ? 'Geen beschikbare trainers op deze datum.' : 'Geen trainers gevonden.'}</div>`
    : trainers.map(t => {
        var checked = sel.includes(t.id);
        var isBezet = (actId !== null && actId !== undefined)
          ? DB.activities.some(a => a.id !== actId && a.startDate === dateStr && (a.trainers||[]).includes(t.id))
          : false;
        var kwLabel = t.kwalificatie ? ` <span style="font-size:10px;color:var(--gray-500)">(${kwalificatieLabel(t.kwalificatie)})</span>` : '';
        var bezetLabel = isBezet ? ' <span style="font-size:10px;color:var(--red);font-weight:600">bezet</span>' : '';
        return `<label class="trainer-option">
          <input type="checkbox" value="${t.id}" ${checked?'checked':''} ${isBezet&&!checked?'disabled':''} onchange="toggleTrainerSel('${prefix}','${dateStr}',${actId===null?'null':actId},${t.id},this.checked)">
          ${t.name}${kwLabel}${bezetLabel}
        </label>`;
      }).join('');

  // Render selected tags
  tagsEl.innerHTML = sel.map(id => {
    var u = DB.users.find(u => u.id === id);
    var nm = u ? u.name : '?';
    return `<span class="trainer-tag">${nm}<span class="remove-tag" onclick="toggleTrainerSel('${prefix}','${dateStr}',${actId===null?'null':actId},${id},false)">×</span></span>`;
  }).join('');
}

function toggleTrainerSel(prefix, dateStr, actId, uid, add) {
  uid = parseInt(uid);
  var tagsEl = document.getElementById(prefix + '-trainer-tags');
  if (!tagsEl) return;
  tagsEl._selectedIds = tagsEl._selectedIds || [];
  if (add) {
    if (!tagsEl._selectedIds.includes(uid)) tagsEl._selectedIds.push(uid);
  } else {
    tagsEl._selectedIds = tagsEl._selectedIds.filter(x => x !== uid);
  }
  renderTrainerWidget(prefix, dateStr, actId === 'null' ? null : actId);
}

function filterTrainerOptions(prefix) {
  // Get date from the relevant date input
  var dateStr = '';
  var actId = null;
  if (prefix === 'fa') {
    var di = document.getElementById('fa-startdate');
    dateStr = di ? di.value : '';
  } else if (prefix === 'em') {
    var di = document.getElementById('em-startdate');
    dateStr = di ? di.value : '';
    actId = _actEditId;
  }
  renderTrainerWidget(prefix, dateStr, actId);
}

function getSelectedTrainers(prefix) {
  var tagsEl = document.getElementById(prefix + '-trainer-tags');
  return tagsEl && tagsEl._selectedIds ? tagsEl._selectedIds.slice() : [];
}
