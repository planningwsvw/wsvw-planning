// ======= HELPERS =======
function teamColorClass(teamId) {
  var idx = DB.teams.findIndex(t => t.id === teamId);
  return TEAM_COLORS[idx % TEAM_COLORS.length];
}

function teamColorBg(teamId) {
  var t = DB.teams.find(x=>x.id===teamId);
  if (t && t.color) {
    // Convert hex to light pastel background
    var hex = t.color.replace('#','');
    var r=parseInt(hex.substr(0,2),16), g=parseInt(hex.substr(2,2),16), b=parseInt(hex.substr(4,2),16);
    return `rgba(${r},${g},${b},0.15)`;
  }
  var idx = DB.teams.findIndex(x => x.id === teamId);
  return TEAM_COLORS_HEX_BG[idx % TEAM_COLORS_HEX_BG.length];
}

// Geeft de effectieve rol van een gebruiker terug:
// voor de ingelogde gebruiker (CU) wordt de actieve rol gebruikt,
// voor andere gebruikers de vaste primaire rol.
function getEffectiveRole(u) {
  return (u === CU && CU_ACTIVE_ROLE) ? CU_ACTIVE_ROLE : u.role;
}

function canManageUsers(u) { return ['Basis admin','Technische commissie'].includes(getEffectiveRole(u)); }
function isTrainer(u) {
  if (u === CU) return CU_ACTIVE_ROLE === 'Trainer';
  return u.role === 'Trainer' || (u.extraRoles||[]).includes('Trainer');
}
function kwalificatieLabel(k) {
  return k === 'niveau2' ? 'Trainer/instructeur niveau 2'
       : k === 'niveau3' ? 'TrainerCoach/instructeur niveau 3'
       : k === 'niveau4' ? 'TrainerCoach/instructeur niveau 4' : '';
}
function getAllTrainers() {
  return DB.users.filter(u => u.status === 'actief' && (u.role === 'Trainer' || (u.extraRoles||[]).includes('Trainer')))
                 .sort((a,b) => a.name.localeCompare(b.name,'nl'));
}
function getAvailableTrainersOn(dateStr, excludeActId) {
  return getAllTrainers().filter(u => {
    var acts = DB.activities.filter(a => a.startDate === dateStr);
    var hasWel = acts.some(a => DB.trainerAvailability[u.id + '_' + a.id] === 'wel');
    if (!hasWel) return false;
    var bezet = acts.some(a => a.id !== excludeActId && (a.trainers||[]).includes(u.id));
    return !bezet;
  });
}
function isBasisAdmin(u) { return getEffectiveRole(u) === 'Basis admin'; }
function isTC(u) { return getEffectiveRole(u) === 'Technische commissie'; }
function isMaterialbeheerder(u) {
  if (u === CU) return CU_ACTIVE_ROLE === 'Materiaalbeheerder';
  return (u.role === 'Materiaalbeheerder' || (u.extraRoles||[]).includes('Materiaalbeheerder'));
}
function isHaventeam(u) {
  if (u === CU) return CU_ACTIVE_ROLE === 'Haventeam';
  return (u.role === 'Haventeam' || (u.extraRoles||[]).includes('Haventeam'));
}
function canSeeRibs(u) {
  return isBasisAdmin(u) || isMaterialbeheerder(u) || isHaventeam(u) || isJC(u) || isTC(u) || isTM(u);
}
function canManageRibs(u) {
  return isBasisAdmin(u) || isMaterialbeheerder(u);
}
function isTM(u) {
  if (u === CU) return CU_ACTIVE_ROLE === 'Teammanager';
  return u.role === 'Teammanager' || (u.extraRoles||[]).includes('Teammanager');
}
function isTeamlid(u) {
  if (u === CU) return CU_ACTIVE_ROLE === 'Teamlid';
  return u.role === 'Teamlid' || (u.extraRoles||[]).includes('Teamlid');
}
function isOuder(u) {
  if (u === CU) return CU_ACTIVE_ROLE === 'Ouder';
  return u.role === 'Ouder' || (u.extraRoles||[]).includes('Ouder');
}
function isJC(u) {
  if (u === CU) return CU_ACTIVE_ROLE === 'Jeugdcommissaris';
  return u.role === 'Jeugdcommissaris';
}
function canSeeAllTeams(u) {
  var r = getEffectiveRole(u);
  return ['Basis admin','Technische commissie','Teammanager','Jeugdcommissaris','Trainer','Materiaalbeheerder'].includes(r);
}
function userAllTeams(u) {
  // All team ids a user belongs to (primary + extra)
  var teams = new Set();
  if (u.team) teams.add(u.team);
  (u.extraTeams||[]).forEach(t => teams.add(t));
  return [...teams];
}
function userManagedTeams(u) {
  return (u.managedTeams||[]);
}

// Returns the teamId a user belonged to on a specific date (uses teamHistory if available).
// Falls back to u.team for users without history.
function userTeamOn(u, dateStr) {
  if (!u.teamHistory || u.teamHistory.length === 0) return u.team;
  // Find the entry whose range covers dateStr
  var entry = u.teamHistory.find(h => {
    var afterFrom = !h.from || dateStr >= h.from;
    var beforeTo  = !h.to   || dateStr <  h.to;
    return afterFrom && beforeTo;
  });
  return entry ? entry.teamId : u.team;
}

// Returns true if user was in a given team on a specific date
function userWasInTeamOn(u, teamId, dateStr) {
  return userTeamOn(u, dateStr) === teamId;
}

function isPastDate(dateStr) {
  if (!dateStr) return false;
  var today = new Date(); today.setHours(0,0,0,0);
  return new Date(dateStr + 'T00:00:00') < today;
}

function canEditActivity(act) {
  if (!CU) return false;
  if (isBasisAdmin(CU) || isTM(CU)) return true;
  if (isPastDate(act.startDate)) return false;
  return canManageUsers(CU);
}

function teamsVisibleFor(u) {
  if (canSeeAllTeams(u)) return DB.teams;
  var tids = new Set();
  // Primary + extra teams
  if (u.team) tids.add(u.team);
  (u.extraTeams||[]).forEach(t => tids.add(t));
  // If also Ouder (primary or extra): add children's current AND historical teams
  if (isOuder(u)) {
    (u.linked||[]).forEach(lid => {
      var lm = DB.users.find(x => x.id === lid);
      if (!lm) return;
      // Current team
      if (lm.team) tids.add(lm.team);
      // All historical teams (teamHistory)
      (lm.teamHistory||[]).forEach(h => { if (h.teamId) tids.add(h.teamId); });
    });
  }
  // If Teamlid: also add own historical teams so their own fin overview is complete
  if (isTeamlid(u)) {
    (u.teamHistory||[]).forEach(h => { if (h.teamId) tids.add(h.teamId); });
  }
  if (tids.size > 0) return DB.teams.filter(t => tids.has(t.id));
  return [];
}

function fmtDate(ds) {
  if (!ds) return '';
  var d = new Date(ds + 'T00:00:00');
  return d.toLocaleDateString('nl-NL', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
}

function attCounts(act) {
  var members = DB.users.filter(u => {
    if (!act) return false;
    if (isOuder(u)) return false;
    if (u.role === 'Teamlid' && userWasInTeamOn(u, act.team, act.startDate) && u.status === 'actief') return true;
    return false;
  });
  var yes = 0, no = 0;
  members.forEach(m => {
    var v = act.attendance[m.id] || '??';
    if (v === 'ja') yes++;
    else if (v === 'nee') no++;
  });
  return {yes, no, q: members.length - yes - no, total: members.length};
}

// Mag de ingelogde gebruiker aanwezigheid, gasten en ribtransport van dit team beheren?
// (teammanager van het team, of basis admin; de database hanteert dezelfde regel)
function beheertTeam(teamId) {
  return isBasisAdmin(CU) || (isTM(CU) && (CU.managedTeams||[]).includes(teamId));
}

// Voor wie mag de ingelogde gebruiker zelf Ja / Nee invullen bij deze activiteit?
// Teamlid: zichzelf. Ouder: zijn kinderen in dit team. Verleden: niet meer.
function eigenAanwezigheidIds(act) {
  if (isPastDate(act.startDate) && !isBasisAdmin(CU) && !isTM(CU)) return [];
  if (isOuder(CU)) {
    return (CU.linked||[]).filter(lid => {
      var m = DB.users.find(x => x.id === lid);
      return m && userWasInTeamOn(m, act.team, act.startDate) && m.status === 'actief';
    });
  }
  if (isTeamlid(CU) && userWasInTeamOn(CU, act.team, act.startDate)) return [CU.id];
  return [];
}
