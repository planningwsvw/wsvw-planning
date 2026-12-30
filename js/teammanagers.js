// ======= TEAMMANAGER MODAL =======
var tmTeamId = null;

function openTMModal(tid) {
  tmTeamId = tid;
  var team = DB.teams.find(t => t.id === tid);
  document.getElementById('tm-modal-title').textContent = 'Teammanager toewijzen';
  document.getElementById('tm-modal-team').textContent = 'Team: ' + team.name;

  // Populate user dropdown: all active users except basis admin and current TM of this team
  var candidates = DB.users.filter(u =>
    u.status === 'actief' &&
    u.role !== 'Basis admin' &&
    u.role !== 'Technische commissie' &&
    u.role !== 'Ouder'
  );
  var sel = document.getElementById('tm-user-sel');
  sel.innerHTML = '<option value="">— Kies een gebruiker —</option>' +
    candidates.map(u => {
      var teamLabel = u.team ? (' – ' + (DB.teams.find(t => t.id === u.team) || {name:'?'}).name) : '';
      var roleLabel = ' (' + u.role + teamLabel + ')';
      return `<option value="${u.id}">${u.name}${roleLabel}</option>`;
    }).join('');

  sel.onchange = function() { updateTMPreview(); };
  document.getElementById('tm-existing-preview').classList.add('hidden');

  // Highlight current TM if any
  var currentTM = DB.users.find(u => u.team === tid && u.role === 'Teammanager' && u.status === 'actief');
  if (currentTM) sel.value = currentTM.id;
  updateTMPreview();

  // Reset new user form
  ['tm-name','tm-email','tm-contact','tm-phone'].forEach(id => document.getElementById(id).value = '');

  switchTMTab('existing');
  document.getElementById('tm-modal').classList.remove('hidden');
}

function updateTMPreview() {
  var sel = document.getElementById('tm-user-sel');
  var preview = document.getElementById('tm-existing-preview');
  if (!sel.value) { preview.classList.add('hidden'); return; }
  var u = DB.users.find(x => x.id === parseInt(sel.value));
  if (!u) { preview.classList.add('hidden'); return; }
  var currentTeam = u.team ? (DB.teams.find(t => t.id === u.team) || {name:'?'}).name : 'Geen team';
  preview.innerHTML =
    '<strong>' + u.name + '</strong><br>' +
    '📧 ' + u.email + '<br>' +
    '🏷️ Huidige rol: ' + u.role + '<br>' +
    '⛵ Huidig team: ' + currentTeam +
    (u.role !== 'Teammanager' ? '<br><span style="color:var(--amber);font-size:12px">ℹ️ Rol wordt gewijzigd naar Teammanager</span>' : '');
  preview.classList.remove('hidden');
}

function switchTMTab(tab) {
  var isExisting = tab === 'existing';
  document.getElementById('tm-panel-existing').classList.toggle('hidden', !isExisting);
  document.getElementById('tm-panel-new').classList.toggle('hidden', isExisting);
  document.getElementById('tm-tab-existing').style.background = isExisting ? 'var(--navy)' : 'var(--gray-100)';
  document.getElementById('tm-tab-existing').style.color = isExisting ? '#fff' : 'var(--gray-700)';
  document.getElementById('tm-tab-new').style.background = !isExisting ? 'var(--navy)' : 'var(--gray-100)';
  document.getElementById('tm-tab-new').style.color = !isExisting ? '#fff' : 'var(--gray-700)';
}

function saveTMExisting() {
  var uid = parseInt(document.getElementById('tm-user-sel').value);
  if (!uid) { showConfirm('Selecteer gebruiker', 'Selecteer eerst een gebruiker uit de lijst.', 'OK', null, false); return; }
  var u = DB.users.find(x => x.id === uid);
  var team = DB.teams.find(t => t.id === tmTeamId);
  // Close TM modal FIRST so confirm dialog is visible on top
  document.getElementById('tm-modal').classList.add('hidden');
  showConfirm(
    'Teammanager toewijzen',
    '"' + u.name + '" wordt Teammanager van ' + team.name + '. Rol wordt aangepast naar Teammanager en gebruiker wordt aan dit team gekoppeld.',
    'Bevestigen',
    function() {
      u.role = 'Teammanager';
      if (!u.managedTeams) u.managedTeams = [];
      if (!u.managedTeams.includes(tmTeamId)) u.managedTeams.push(tmTeamId);
      if (!u.team) u.team = tmTeamId;
      renderTeams(); renderUsers(); renderCalendar(); renderActivities();
    },
    false
  );
}

function saveTMNew() {
  var name = document.getElementById('tm-name').value.trim();
  var email = document.getElementById('tm-email').value.trim();
  if (!name || !email) { showConfirm('Verplichte velden', 'Naam en e-mailadres zijn verplicht.', 'OK', null, false); return; }
  if (DB.users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
    showConfirm('E-mail al in gebruik', 'Dit e-mailadres is al gekoppeld aan een bestaande gebruiker.', 'OK', null, false); return;
  }
  var newUser = {
    id: DB.nextId.users++,
    name: name,
    email: email,
    role: 'Teammanager',
    team: tmTeamId,
    contact: document.getElementById('tm-contact').value,
    phone: document.getElementById('tm-phone').value,
    status: 'actief',
    linked: [],
    managedTeams: [tmTeamId]
  };
  DB.users.push(newUser);
  document.getElementById('tm-modal').classList.add('hidden');
  renderTeams(); renderUsers(); renderCalendar(); renderActivities();
  bewaar().then(function (gelukt) {
    if (gelukt) showConfirm('Teammanager aangemaakt', '"' + name + '" is aangemaakt als Teammanager van ' + (DB.teams.find(t=>t.id===tmTeamId)||{name:'?'}).name + '. Inloggen kan pas als de beheerder ook een inlogaccount met dit e-mailadres heeft aangemaakt in Supabase.', 'OK', null, false);
  });
}

function setTeamColor(teamId, color) {
  var t = DB.teams.find(x=>x.id===teamId);
  if (t) { t.color = color; renderTeams(); renderCalendar(); bewaar(); }
}
function unlinkTM(uid, teamId) {
  var u = DB.users.find(x => x.id === uid);
  var team = DB.teams.find(t => t.id === teamId);
  if (!u || !team) return;
  showConfirm(
    'Teammanager loskoppelen',
    '"' + u.name + '" loskoppelen van team ' + team.name + '? De gebruiker behoudt zijn/haar account en eventuele andere teamkoppelingen.',
    'Loskoppelen',
    function() {
      u.managedTeams = (u.managedTeams||[]).filter(tid => tid !== teamId);
      // If no more managed teams, clear team if it was this team
      if (u.team === teamId && (u.managedTeams||[]).length === 0) u.team = null;
      renderTeams();
      renderUsers();
    },
    false
  );
}

function closeTMModal(e) {
  if (!e || e.target === document.getElementById('tm-modal'))
    document.getElementById('tm-modal').classList.add('hidden');
}
