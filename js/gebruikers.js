// ======= USERS =======
function isUserComplete(u) {
  if (!u.requireContact) return true;
  return u.contact && u.contact.trim() && u.phone && u.phone.trim();
}

// Een basis admin kan alleen door een basis admin worden beheerd
function magBeheren(u) {
  return canManageUsers(CU) && (u.role !== 'Basis admin' || isBasisAdmin(CU));
}

function renderUsers() {
  // TM: hide import/template/add buttons (gebruikers tab)
  var tmMode = isTM(CU) && !isBasisAdmin(CU) && !isTC(CU);
  ['btn-import-users','btn-template-users','btn-add-user'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.style.display = tmMode ? 'none' : '';
  });

  var searchVal = (document.getElementById('user-search')||{value:''}).value.toLowerCase().trim();
  var searchLid = (document.getElementById('user-search-lid')||{value:''}).value.trim();
  var searchRol = (document.getElementById('user-search-rol')||{value:''}).value.trim();
  var rows = DB.users.filter(u => {
    if (u.status !== 'actief') return false;
    if (!isBasisAdmin(CU) && u.role === 'Basis admin') return false;
    if (isTM(CU) && !isBasisAdmin(CU) && !isTC(CU)) {
      var myTeams = userManagedTeams(CU);
      return myTeams.includes(u.team) && u.role === 'Teamlid';
    }
    return true;
  });
  if (searchVal) rows = rows.filter(u => u.name.toLowerCase().includes(searchVal));
  if (searchLid) rows = rows.filter(u => (u.lidNummer||'').includes(searchLid));
  if (searchRol) rows = rows.filter(u => {
    var allRoles = [u.role, ...(u.extraRoles||[])];
    return allRoles.some(r => r === searchRol);
  });
  rows = rows.slice().sort((a,b) => a.name.localeCompare(b.name,'nl'));

  _sortState = {};
  document.getElementById('users-tbody').innerHTML = rows.map(u => {
    var teams = userAllTeams(u).map(tid => (DB.teams.find(t=>t.id===tid)||{name:'-'}).name).join(', ') || '-';
    var allRoles = [u.role, ...(u.extraRoles||[])].join(', ');
    var kwInfo = u.kwalificatie ? `<span style="font-size:10px;color:var(--gray-500);display:block">${kwalificatieLabel(u.kwalificatie)}</span>` : '';
    var incomplete = !isUserComplete(u);
    var nameStyle = incomplete ? 'class="user-name-incomplete"' : '';
    var canEdit = magBeheren(u) || (isTM(CU) && userAllTeams(CU).includes(u.team));
    var canDeactivate = magBeheren(u) && u.id !== CU.id;
    var canMove = (isBasisAdmin(CU) || isTC(CU)) && u.role === 'Teamlid';

    var acts = '';
    if (canEdit) acts += `<button class="btn btn-secondary" style="font-size:11px;padding:4px 8px;margin-right:3px" onclick="openUserForm(${u.id})">Wijzigen</button>`;
    if (canDeactivate) acts += `<button class="btn btn-danger" style="font-size:11px;padding:4px 8px;margin-right:3px" onclick="deactivateUser(${u.id})">Deactiveren</button>`;
    if (canMove) acts += `<button class="btn btn-secondary" style="font-size:11px;padding:4px 8px;margin-right:3px" onclick="moveUser(${u.id})">Verplaatsen</button>`;

    var lidInfo = u.lidNummer ? `<span style="font-size:10px;color:var(--gray-500)">${u.lidType==='jeugd'?'J':''}${u.lidNummer}</span>` : '';
    return `<tr>
      <td><strong ${nameStyle}>${u.name}</strong>${incomplete?'<span title="Contactvelden niet volledig ingevuld" style="color:var(--red);margin-left:4px;font-size:11px">⚠</span>':''}${lidInfo?' '+lidInfo:''}</td>
      <td style="font-size:12px">${u.email}</td>
      <td><span class="badge badge-role">${allRoles}</span>${kwInfo}</td>
      <td>${teams}</td>
      <td style="font-size:12px">${u.contact || '—'}</td>
      <td><span class="badge badge-actief">actief</span></td>
      <td>${acts}</td>
    </tr>`;
  }).join('');
}

function showDeactivated() {
  var deactUsers = DB.users.filter(u => u.status === 'inactief' && magBeheren(u));
  var tbody = document.getElementById('deact-tbody');
  tbody.innerHTML = deactUsers.map(u => `<tr>
    <td><strong>${u.name}</strong></td>
    <td style="font-size:12px">${u.email}</td>
    <td>${u.role}</td>
    <td style="font-size:12px">${u.deactivatedOn ? new Date(u.deactivatedOn + 'T00:00:00').toLocaleDateString('nl-NL') : '—'}</td>
    <td>
      <button class="btn btn-success" style="font-size:11px;padding:4px 8px;margin-right:3px" onclick="activateUser(${u.id})">Activeren</button>
      <button class="btn btn-danger" style="font-size:11px;padding:4px 8px" onclick="deleteUserPermanent(${u.id})">Verwijderen</button>
    </td>
  </tr>`).join('');
  document.getElementById('deactivated-wrap').classList.remove('hidden');
}

function hideDeactivated() {
  document.getElementById('deactivated-wrap').classList.add('hidden');
}

function deleteUserPermanent(uid) {
  showConfirm('Gebruiker definitief verwijderen', 'De gebruiker wordt permanent verwijderd, met alle ingevulde aanwezigheid. Daardoor veranderen ook eerdere kostenoverzichten. Dit kan niet ongedaan worden gemaakt.', 'Verwijderen', function() {
    DB.users = DB.users.filter(u => u.id !== uid);
    renderUsers(); showDeactivated();
  }, true);
}

function updateContactFields() {
  var checked = document.getElementById('fu-require-contact').checked;
  document.getElementById('fu-contact-fields').style.display = checked ? '' : 'none';
}

function openUserForm(uid) {
  editUserId = uid || null;
  buildTeamSel('fu-team', false, true);
  // Build extra teams select
  var etSel = document.getElementById('fu-extra-teams');
  etSel.innerHTML = DB.teams.map(t => `<option value="${t.id}">${t.name}</option>`).join('');

  if (isTM(CU)) {
    document.getElementById('fu-role').innerHTML = '<option value="Teamlid">Teamlid</option>';
    document.getElementById('fu-team').value = CU.team; // bij wijzigen hieronder: het team van het lid zelf
    document.getElementById('fu-team').disabled = true;
  } else {
    document.getElementById('fu-team').disabled = false;
    document.getElementById('fu-role').innerHTML = `
      <option value="Teamlid">Teamlid</option>
      <option value="Ouder">Ouder</option>
      <option value="Teammanager">Teammanager</option>
      <option value="Technische commissie">Technische commissie</option>
      <option value="Trainer">Trainer</option>
      <option value="Materiaalbeheerder">Materiaalbeheerder</option>
      <option value="Haventeam">Haventeam</option>
      <option value="Jeugdcommissaris">Jeugdcommissaris</option>
      ${isBasisAdmin(CU) ? '<option value="Basis admin">Basis admin</option>' : ''}
    `;
  document.getElementById('fu-team').onchange = function() { updateRoleFields(); };
  }

  if (uid) {
    var u = DB.users.find(x => x.id === uid);
    document.getElementById('user-form-title').textContent = 'Gebruiker wijzigen';
    document.getElementById('fu-role').value = u.role;
    document.getElementById('fu-team').value = u.team || '';
    document.getElementById('fu-name').value = u.name;
    document.getElementById('fu-email').value = u.email;
    document.getElementById('fu-contact').value = u.contact || '';
    document.getElementById('fu-phone').value = u.phone || '';
    if (document.getElementById('fu-lid-type')) {
      document.getElementById('fu-lid-type').value = u.lidType || 'jeugd';
      document.getElementById('fu-lid-num').value = u.lidNummer || '';
      updateLidnummerFields();
    }
    // Extra roles checkboxes
    document.getElementById('fu-xr-ouder').checked = (u.extraRoles||[]).includes('Ouder');
    document.getElementById('fu-xr-tm').checked = (u.extraRoles||[]).includes('Teammanager');
    document.getElementById('fu-xr-tl').checked = (u.extraRoles||[]).includes('Teamlid');
    document.getElementById('fu-xr-tc').checked = (u.extraRoles||[]).includes('Technische commissie');
    document.getElementById('fu-xr-jc').checked = (u.extraRoles||[]).includes('Jeugdcommissaris');
    document.getElementById('fu-xr-trainer').checked = (u.extraRoles||[]).includes('Trainer');
    if (document.getElementById('fu-kwalificatie')) document.getElementById('fu-kwalificatie').value = u.kwalificatie || '';
    // Extra teams
    Array.from(etSel.options).forEach(o => { o.selected = (u.extraTeams||[]).includes(parseInt(o.value)); });
    // requireContact
    document.getElementById('fu-require-contact').checked = !!(u.requireContact || u.contact || u.phone);
    // bootpartner: set after updateRoleFields so select is populated
    setTimeout(function() {
      var bpSel = document.getElementById('fu-bootpartner');
      if (bpSel && u.bootpartner) bpSel.value = u.bootpartner;
    }, 0);
  } else {
    document.getElementById('user-form-title').textContent = 'Nieuwe gebruiker';
    document.getElementById('fu-name').value = '';
    document.getElementById('fu-email').value = '';
    document.getElementById('fu-contact').value = '';
    document.getElementById('fu-phone').value = '';
    document.getElementById('fu-xr-ouder').checked = false;
    document.getElementById('fu-xr-tm').checked = false;
    document.getElementById('fu-xr-tl').checked = false;
    document.getElementById('fu-xr-tc').checked = false;
    document.getElementById('fu-xr-jc').checked = false;
    document.getElementById('fu-xr-trainer').checked = false;
    if (document.getElementById('fu-kwalificatie')) document.getElementById('fu-kwalificatie').value = '';
    document.getElementById('fu-require-contact').checked = false;
    Array.from(etSel.options).forEach(o => o.selected = false);
  }
  updateContactFields();
  updateRoleFields();
  document.getElementById('user-form-wrap').classList.remove('hidden');
}

function updateRoleFields() {
  var role = document.getElementById('fu-role').value;
  var xrOuder = document.getElementById('fu-xr-ouder').checked;
  var ouderWrap = document.getElementById('ouder-koppel-wrap');
  // Hide extra role that matches primary
  document.getElementById('fu-xr-ouder').closest('label').style.display = role === 'Ouder' ? 'none' : '';
  document.getElementById('fu-xr-tm').closest('label').style.display = role === 'Teammanager' ? 'none' : '';
  document.getElementById('fu-xr-tl').closest('label').style.display = role === 'Teamlid' ? 'none' : '';
  document.getElementById('fu-xr-tc').closest('label').style.display = role === 'Technische commissie' ? 'none' : '';
  document.getElementById('fu-xr-jc').closest('label').style.display = role === 'Jeugdcommissaris' ? 'none' : '';
  document.getElementById('fu-xr-trainer').closest('label').style.display = role === 'Trainer' ? 'none' : '';
  // Kwalificatie veld: toon als primaire rol Trainer is OF extra rol Trainer aangevinkt
  var xrTrainer = document.getElementById('fu-xr-trainer') && document.getElementById('fu-xr-trainer').checked;
  var kwWrap = document.getElementById('fu-kwalificatie-wrap');
  if (kwWrap) kwWrap.style.display = (role === 'Trainer' || xrTrainer) ? '' : 'none';

  if (role === 'Ouder' || xrOuder) {
    ouderWrap.classList.remove('hidden');
    var teamleden = DB.users.filter(u => (u.role === 'Teamlid' || (u.extraRoles||[]).includes('Teamlid')) && u.status === 'actief');
    var sel = document.getElementById('fu-linked');
    sel.innerHTML = teamleden.map(m => `<option value="${m.id}">${m.name} (${(DB.teams.find(t=>t.id===m.team)||{name:'?'}).name})</option>`).join('');
    if (editUserId) {
      var eu = DB.users.find(x => x.id === editUserId);
      if (eu && eu.linked) {
        Array.from(sel.options).forEach(o => { if ((eu.linked).includes(parseInt(o.value))) o.selected = true; });
      }
    }
  } else {
    ouderWrap.classList.add('hidden');
  }
  // Show lidmaatschapsnummer for Teamlid OR Trainer role
  var lidWrap = document.getElementById('fu-lidnummer-wrap');
  var isLid = role === 'Teamlid' || (document.getElementById('fu-xr-tl') && document.getElementById('fu-xr-tl').checked);
  var isTrainerLid = role === 'Trainer' || (document.getElementById('fu-xr-trainer') && document.getElementById('fu-xr-trainer').checked);
  if (lidWrap) {
    lidWrap.style.display = (isLid || isTrainerLid) ? '' : 'none';
    if ((isLid || isTrainerLid) && !document.getElementById('fu-lid-type').value) {
      document.getElementById('fu-lid-type').value = 'jeugd';
      updateLidnummerFields();
    }
  }
  // Show bootpartner selector for Teamlid in a tweemans team
  var bpWrap = document.getElementById('fu-bootpartner-wrap');
  var bpSel  = document.getElementById('fu-bootpartner');
  if (bpWrap && bpSel) {
    var teamId = parseInt(document.getElementById('fu-team').value) || null;
    var team = teamId ? DB.teams.find(t => t.id === teamId) : null;
    var showBp = isLid && team && team.bootType === 'tweemans';
    bpWrap.style.display = showBp ? '' : 'none';
    if (showBp) {
      // Populate with teamgenoten (excl. self)
      var teamleden = DB.users.filter(u =>
        u.team === teamId && u.status === 'actief' &&
        (u.role === 'Teamlid' || (u.extraRoles||[]).includes('Teamlid')) &&
        u.id !== editUserId
      );
      bpSel.innerHTML = '<option value="">— Geen bootpartner —</option>' +
        teamleden.map(u => `<option value="${u.id}">${u.name}</option>`).join('');
      // Set current partner if editing
      if (editUserId) {
        var eu = DB.users.find(x => x.id === editUserId);
        if (eu && eu.bootpartner) bpSel.value = eu.bootpartner;
      }
    }
  }
}

function updateLidnummerFields() {
  var type = document.getElementById('fu-lid-type').value;
  var numWrap = document.getElementById('fu-lid-num-wrap');
  if (type === 'geen') {
    numWrap.style.display = 'none';
    document.getElementById('fu-lid-num').value = '0000';
  } else {
    numWrap.style.display = '';
  }
}

function closeUserForm() { document.getElementById('user-form-wrap').classList.add('hidden'); editUserId = null; }


function saveUser() {
  var name = document.getElementById('fu-name').value.trim();
  var email = document.getElementById('fu-email').value.trim().toLowerCase();
  if (!name || !email) { showConfirm('Verplichte velden', 'Naam en e-mailadres zijn verplicht.', 'OK', null, false); return; }
  var role = document.getElementById('fu-role').value;
  if (DB.users.some(u => u.id !== editUserId && (u.email||'').toLowerCase() === email)) {
    showConfirm('E-mail al in gebruik', 'Dit e-mailadres is al gekoppeld aan een andere gebruiker.', 'OK', null, false); return;
  }
  if (editUserId === CU.id && role !== CU.role) {
    showConfirm('Niet toegestaan', 'Je kunt je eigen hoofdrol niet wijzigen. Vraag dit aan een andere beheerder.', 'OK', null, false); return;
  }
  var team = parseInt(document.getElementById('fu-team').value) || null;
  var requireContact = document.getElementById('fu-require-contact').checked;
  var extraRoles = [];
  if (document.getElementById('fu-xr-ouder').checked) extraRoles.push('Ouder');
  if (document.getElementById('fu-xr-tm').checked) extraRoles.push('Teammanager');
  if (document.getElementById('fu-xr-tl').checked) extraRoles.push('Teamlid');
  if (document.getElementById('fu-xr-tc').checked) extraRoles.push('Technische commissie');
  if (document.getElementById('fu-xr-jc').checked) extraRoles.push('Jeugdcommissaris');
  if (document.getElementById('fu-xr-trainer').checked) extraRoles.push('Trainer');
  var isTrainerRole = role === 'Trainer' || extraRoles.includes('Trainer');
  var kwalificatie = isTrainerRole && document.getElementById('fu-kwalificatie') ? document.getElementById('fu-kwalificatie').value : '';
  var extraTeams = Array.from(document.getElementById('fu-extra-teams').selectedOptions).map(o => parseInt(o.value));
  var linked = [];
  if (role === 'Ouder' || extraRoles.includes('Ouder')) {
    linked = Array.from(document.getElementById('fu-linked').selectedOptions).map(o => parseInt(o.value));
  }
  var contact = requireContact ? document.getElementById('fu-contact').value : '';
  var phone = requireContact ? document.getElementById('fu-phone').value : '';
  var isLidRole = role === 'Teamlid' || extraRoles.includes('Teamlid') || role === 'Trainer' || extraRoles.includes('Trainer');
  var lidType = isLidRole && document.getElementById('fu-lid-type') ? document.getElementById('fu-lid-type').value : null;
  var lidNummer = isLidRole && document.getElementById('fu-lid-num') ? document.getElementById('fu-lid-num').value.trim() : '';
  if (lidType === 'geen') lidNummer = '0000';
  // Uniqueness check for jeugdlidnummer
  if (lidType === 'jeugd' && lidNummer) {
    var dup = DB.users.find(u => u.lidType === 'jeugd' && u.lidNummer === lidNummer && u.id !== editUserId);
    if (dup) { showConfirm('Lidnummer al in gebruik', 'Dit jeugdlidmaatschapsnummer is al gekoppeld aan ' + dup.name + '. Kies een ander nummer.', 'OK', null, false); return; }
  }

  // Bootpartner
  var bpWrap = document.getElementById('fu-bootpartner-wrap');
  var newBpId = (bpWrap && bpWrap.style.display !== 'none')
    ? (parseInt(document.getElementById('fu-bootpartner').value) || null)
    : null;

  if (editUserId) {
    var u = DB.users.find(x => x.id === editUserId);
    // Clear old partner link if partner changed
    if (u.bootpartner && u.bootpartner !== newBpId) {
      var oldBp = DB.users.find(x => x.id === u.bootpartner);
      if (oldBp) oldBp.bootpartner = null;
    }
    u.name = name; u.email = email;
    u.role = role; u.team = team; u.extraRoles = extraRoles; u.extraTeams = extraTeams;
    u.contact = contact; u.phone = phone; u.linked = linked; u.requireContact = requireContact;
    if (isLidRole) { u.lidType = lidType; u.lidNummer = lidNummer; }
    if (isTrainerRole) u.kwalificatie = kwalificatie; else delete u.kwalificatie;
    u.bootpartner = newBpId;
    // Sync partner's bootpartner to point back
    if (newBpId) { var bp = DB.users.find(x => x.id === newBpId); if (bp) bp.bootpartner = editUserId; }
  } else {
    var newId = DB.nextId.users++;
    DB.users.push({
      id: newId, name, email,
      role, team, extraRoles, extraTeams,
      contact, phone, status: 'actief', linked,
      managedTeams: [], requireContact,
      lidType: isLidRole ? lidType : null,
      lidNummer: isLidRole ? lidNummer : '',
      kwalificatie: isTrainerRole ? kwalificatie : '',
      bootpartner: newBpId
    });
    if (newBpId) { var bp = DB.users.find(x => x.id === newBpId); if (bp) bp.bootpartner = newId; }
  }
  var isNieuw = !editUserId;
  closeUserForm(); renderUsers(); renderCalendar();
  bewaar().then(function (gelukt) {
    if (gelukt && isNieuw) showConfirm('Gebruiker toegevoegd', '"' + name + '" is bewaard. Inloggen kan pas als de beheerder ook een inlogaccount met dit e-mailadres heeft aangemaakt in Supabase.', 'OK', null, false);
  });
}

var confirmCallback = null;
function showConfirm(title, text, btnLabel, cb, danger) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-text').textContent = text;
  var btn = document.getElementById('confirm-ok-btn');
  btn.textContent = btnLabel || 'Bevestigen';
  btn.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
  confirmCallback = cb;
  document.getElementById('confirm-modal').classList.remove('hidden');
}
function closeConfirmModal() {
  document.getElementById('confirm-modal').classList.add('hidden');
  confirmCallback = null;
}
document.getElementById('confirm-ok-btn').onclick = function() {
  var cb = confirmCallback;
  closeConfirmModal();
  if (cb) { cb(); if (CU) bewaar(); } // bevestigde wijziging meteen bewaren
};

function deactivateUser(uid) {
  var u = DB.users.find(x => x.id === uid);
  showConfirm('Gebruiker deactiveren', '"' + u.name + '" krijgt de status inactief en kan niet meer inloggen.', 'Deactiveren', function() {
    var u2 = DB.users.find(x => x.id === uid);
    u2.status = 'inactief';
    u2.deactivatedOn = lokaleDatum(new Date());
    renderUsers();
  }, true);
}

function activateUser(uid) { var u=DB.users.find(x=>x.id===uid); u.status='actief'; delete u.deactivatedOn; bewaar(); renderUsers(); if(!document.getElementById('deactivated-wrap').classList.contains('hidden')) showDeactivated(); }

var moveUserId = null;
function moveUser(uid) {
  moveUserId = uid;
  var u = DB.users.find(x => x.id === uid);
  document.getElementById('move-user-label').textContent = 'Gebruiker: ' + u.name + (u.team ? ' (huidig team: ' + (DB.teams.find(t=>t.id===u.team)||{name:'?'}).name + ')' : '');
  var sel = document.getElementById('move-team-sel');
  sel.innerHTML = DB.teams.map(t => `<option value="${t.id}"${u.team===t.id?' selected':''}>${t.name}</option>`).join('');
  // Pre-fill today's date
  var today = new Date();
  var dd = String(today.getDate()).padStart(2,'0');
  var mm = String(today.getMonth()+1).padStart(2,'0');
  document.getElementById('move-date').value = `${today.getFullYear()}-${mm}-${dd}`;
  document.getElementById('move-modal').classList.remove('hidden');
}
function closeMoveModal(e) {
  if (!e || e.target === document.getElementById('move-modal')) document.getElementById('move-modal').classList.add('hidden');
}
function confirmMove() {
  var newTeam = parseInt(document.getElementById('move-team-sel').value);
  var transferDate = document.getElementById('move-date').value;
  var u = DB.users.find(x => x.id === moveUserId);
  if (!u) { document.getElementById('move-modal').classList.add('hidden'); return; }
  if (!transferDate) { showConfirm('Datum verplicht', 'Vul een verplaatsingsdatum in.', 'OK', null, false); return; }
  if (u.team === newTeam) { document.getElementById('move-modal').classList.add('hidden'); return; }
  // Record history: [{teamId, from, to}]
  if (!u.teamHistory) u.teamHistory = [];
  // Close out the current team entry
  if (u.team) {
    // Find the open entry (no 'to') or create one
    var open = u.teamHistory.find(h => h.teamId === u.team && !h.to);
    if (open) {
      open.to = transferDate;
    } else {
      // Add a historical entry from the beginning until transfer date
      u.teamHistory.push({ teamId: u.team, from: '2000-01-01', to: transferDate });
    }
  }
  // Open new entry for the new team
  u.teamHistory.push({ teamId: newTeam, from: transferDate, to: null });
  u.team = newTeam;

  // Clear future 'ja' attendance in old team activities on/after transferDate
  var cancelledActs = [];
  DB.activities.forEach(act => {
    // Only activities in the OLD team, starting on/after transferDate
    if (act.team === parseInt(document.getElementById('move-team-sel').value) || !act) return; // new team, skip
    // Check: was it the old team?  We stored old team before changing u.team above,
    // so we need to look at history. The activity must be in the team just left.
    if ((act.attendance[u.id] === 'ja') && act.startDate >= transferDate) {
      // Find activities belonging to any of the user's old teams
    }
  });
  // Use the teamId from history (the one we just closed out)
  var oldTeamId = u.teamHistory.find(h => h.to === transferDate)?.teamId;
  if (oldTeamId) {
    DB.activities.forEach(act => {
      if (act.team !== oldTeamId) return;
      var actDate = act.endDate || act.startDate;
      if (actDate >= transferDate && act.attendance[u.id] === 'ja') {
        delete act.attendance[u.id];  // reset to '??' (not set)
        cancelledActs.push(act.name);
      }
    });
  }

  document.getElementById('move-modal').classList.add('hidden');
  renderUsers(); renderCalendar(); renderActivities();
  bewaar();

  var extraMsg = cancelledActs.length
    ? '\n\nAanwezigheid verwijderd voor ' + cancelledActs.length + ' toekomstige activiteit(en): ' + cancelledActs.slice(0,3).join(', ') + (cancelledActs.length>3?' ...':'') + '.'
    : '';
  showConfirm('Teamlid verplaatst',
    u.name + ' is verplaatst naar ' + (DB.teams.find(t=>t.id===newTeam)||{name:'?'}).name + ' per ' + transferDate + '.' + extraMsg,
    'OK', null, false);
}
