// ======= TEAMS =======
function renderTeams() {
  document.getElementById('teams-tbody').innerHTML = DB.teams.map((t, idx) => {
    var cc = TEAM_COLORS_HEX_BG[idx % TEAM_COLORS_HEX_BG.length];
    var members = DB.users.filter(u => u.team === t.id && u.status === 'actief').length;
    var tms = DB.users.filter(u => (u.managedTeams||[]).includes(t.id) && u.status === 'actief');
    var btLabel = t.bootType === 'tweemans'
      ? '<span style="background:#e5dbff;color:#5f3dc4;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:500">⛵⛵ Tweemans</span>'
      : '<span style="background:#dbe4ff;color:#1864ab;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:500">⛵ Éénmans</span>';
    var colorSwatch = `<span style="display:inline-block;width:14px;height:14px;border-radius:3px;background:${t.color||'#003366'};vertical-align:middle;margin-right:4px;border:1px solid rgba(0,0,0,0.15)"></span>`;
    var colorPicker = (isBasisAdmin(CU)||isTC(CU)) ? `<input type="color" value="${t.color||'#003366'}" style="width:28px;height:22px;border:none;padding:0;cursor:pointer;vertical-align:middle;margin-left:6px" title="Teamkleur wijzigen" onchange="setTeamColor(${t.id},this.value)">` : '';
    var tmCell = tms.length
      ? tms.map(u => `<span style="font-weight:500;font-size:13px;margin-right:4px">${u.name}</span><button class="btn btn-danger" style="font-size:10px;padding:2px 6px;margin-right:6px" onclick="unlinkTM(${u.id},${t.id})" title="Loskoppelen">✕</button>`).join('') +
        `<button class="btn btn-secondary" style="font-size:10px;padding:3px 7px" onclick="openTMModal(${t.id})">+ Toevoegen</button>`
      : `<span style="color:var(--red);font-size:12px;font-weight:500">Niet toegewezen</span> <button class="btn btn-primary" style="font-size:10px;padding:3px 7px;margin-left:6px" onclick="openTMModal(${t.id})">Toewijzen</button>`;
    return `<tr>
      <td style="white-space:nowrap">
        <span style="display:inline-block;width:20px;height:20px;border-radius:4px;background:${t.color||cc};border:1px solid rgba(0,0,0,0.1);vertical-align:middle"></span>
        ${(isBasisAdmin(CU)||isTC(CU))?`<input type="color" value="${t.color||'#003366'}" style="width:28px;height:22px;border:none;padding:0;cursor:pointer;vertical-align:middle;margin-left:4px" title="Wijzig teamkleur" onchange="setTeamColor(${t.id},this.value)">`:''}</td>
      <td><strong>${t.name}</strong></td>
      <td>${btLabel}</td>
      <td>${members}</td>
      <td>${tmCell}</td>
      <td>
        <button class="btn btn-secondary" style="font-size:11px;padding:4px 8px;margin-right:3px" onclick="openTeamForm(${t.id})">Naam wijzigen</button>
        ${isBasisAdmin(CU) ? `<button class="btn btn-danger" style="font-size:11px;padding:4px 8px" onclick="deleteTeam(${t.id})">Verwijderen</button>` : ''}
      </td>
    </tr>`;
  }).join('');
}

function openTeamForm(tid) {
  editTeamId = tid || null;
  var t = tid ? DB.teams.find(x => x.id === tid) : null;
  document.getElementById('team-form-title').textContent = tid ? 'Team wijzigen' : 'Team invoeren';
  document.getElementById('ft-name').value = t ? t.name : '';
  document.getElementById('ft-boottype').value = t ? (t.bootType || 'eenmans') : 'eenmans';
  document.getElementById('team-form-wrap').classList.remove('hidden');
}

function closeTeamForm() { document.getElementById('team-form-wrap').classList.add('hidden'); editTeamId = null; }

function saveTeam() {
  var name = document.getElementById('ft-name').value.trim();
  var bootType = document.getElementById('ft-boottype').value;
  if (!name) { showConfirm('Verplicht veld', 'Teamnaam is verplicht.', 'OK', null, false); return; }
  if (editTeamId) {
    var t = DB.teams.find(x => x.id === editTeamId);
    t.name = name; t.bootType = bootType;
  } else {
    DB.teams.push({id: DB.nextId.teams++, name, bootType, color: '#003366'});
  }
  closeTeamForm(); renderTeams();
  bewaar();
}

function deleteTeam(tid) {
  // Met een team verdwijnen ook alle activiteiten en aanwezigheid; daarom alleen een leeg team
  if (DB.activities.some(a => a.team === tid) || DB.users.some(u => u.team === tid)) {
    showConfirm('Team is nog in gebruik', 'Dit team heeft nog activiteiten of leden. Verplaats de leden en verwijder eerst de activiteiten.', 'OK', null, false);
    return;
  }
  showConfirm('Team verwijderen', 'Weet je zeker dat je dit team wilt verwijderen?', 'Verwijderen', function() {
    DB.teams = DB.teams.filter(t => t.id !== tid); renderTeams();
  }, true);
}
