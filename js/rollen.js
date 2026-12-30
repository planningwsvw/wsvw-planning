// ======= ROL-WISSELAAR =======
// Vult de topbar-select met alle rollen van de ingelogde gebruiker.
function updateTopbarRole() {
  var allRoles = [CU.role, ...(CU.extraRoles||[])];
  var sel = document.getElementById('topbar-role-select');
  sel.innerHTML = allRoles.map(r =>
    `<option value="${r}"${r === CU_ACTIVE_ROLE ? ' selected' : ''}>${r}</option>`
  ).join('');
  // Disable als er maar één rol is (geen keuze te maken)
  sel.disabled = allRoles.length <= 1;
  sel.title = allRoles.length > 1 ? 'Klik om van gebruikersrol te wisselen' : allRoles[0] || '';
}

// Wisselt de actieve rol en past meteen de volledige app aan.
function switchRole(role) {
  if (!CU || role === CU_ACTIVE_ROLE) return;
  CU_ACTIVE_ROLE = role;
  updateTopbarRole();
  // Reset calendar and financial selectors on role switch
  var _n = new Date(); calYear = _n.getFullYear(); calMonth = _n.getMonth();
  var calSel = document.getElementById('cal-team-sel');
  if (calSel) calSel.value = '';
  // Reset fin/fac team selectors so UC12 default is applied
  var finSel = document.getElementById('fin-team-sel');
  if (finSel) finSel.value = '';
  var facSel = document.getElementById('fac-team-sel');
  if (facSel) facSel.value = '';
  // Navigatie opnieuw opbouwen (tabs kunnen wijzigen per rol)
  buildNav();
  // Controleer of de pagina nog beschikbaar is voor de nieuwe rol
  var activeTab = document.querySelector('.nav-tab.active');
  var pageId = activeTab ? activeTab.id.replace('tab-', '') : 'kalender';
  // Controleer of de pagina nog beschikbaar is voor de nieuwe rol
  var pageEl = document.getElementById('page-' + pageId);
  var tabEl  = document.getElementById('tab-'  + pageId);
  if (!tabEl) pageId = 'kalender'; // pagina niet meer zichtbaar → terug naar kalender
  // Materiaalbeheerder: primaire tab is Ribs & Trailers
  if (isMaterialbeheerder(CU)) pageId = 'ribs';
  showPage(pageId);
}


function buildNav() {
  var tabs = [{id:'kalender', label:'📅 Kalender'}];
  if ((canSeeAllTeams(CU) || isTM(CU)) && !isJC(CU) && !isTrainer(CU)) tabs.push({id:'activiteiten', label:'Activiteiten'});
  if ((canManageUsers(CU) || isTM(CU)) && !isJC(CU)) tabs.push({id:'gebruikers', label:'Gebruikers'});
  if ((isBasisAdmin(CU) || isTC(CU)) && !isJC(CU)) tabs.push({id:'teams', label:'Teams'});
  // Trainer inzet: Trainer (rw), BA/JC/TC/TM (ro), Teamlid/Ouder: geen
  var r = CU_ACTIVE_ROLE || (CU ? CU.role : '');
  var canSeeTrainerInzet = ['Basis admin','Jeugdcommissaris','Technische commissie','Teammanager','Trainer'].includes(r);
  if (canSeeTrainerInzet) tabs.push({id:'trainerinzet', label:'🏅 Trainer inzet'});
  var canSeeFin2 = !isMaterialbeheerder(CU) && !isTrainer(CU);
  if (canSeeFin2) tabs.push({id:'financieel', label:'💶 Financieel'});
  if (canSeeFin2 && (isBasisAdmin(CU) || isJC(CU) || isTM(CU))) tabs.push({id:'factureren', label:'🧾 Factureren'});
  if (canSeeRibs(CU)) tabs.push({id:'ribs', label:'🚤 Ribs & Trailers'});
  tabs.push({id:'profiel', label:'Mijn profiel'});
  document.getElementById('nav-bar').innerHTML = tabs.map(t =>
    `<div class="nav-tab" id="tab-${t.id}" onclick="showPage('${t.id}')">${t.label}</div>`
  ).join('');
}

function showPage(p) {
  document.querySelectorAll('.page').forEach(x => x.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(x => x.classList.remove('active'));
  var pg = document.getElementById('page-' + p);
  var tb = document.getElementById('tab-' + p);
  if (pg) pg.classList.add('active');
  if (tb) { tb.classList.add('active'); tb.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  if (p === 'kalender') renderCalendar();
  if (p === 'gebruikers') { renderUsers(); setTimeout(applySortable,50); }
  if (p === 'teams') { renderTeams(); setTimeout(applySortable,50); }
  if (p === 'activiteiten') {
    buildActFilterTeamSel();
    // Full reset: clear sort state AND strip existing sort icons from headers
    _sortState = {};
    var actTbl = document.getElementById('act-table-el');
    if (actTbl) {
      actTbl.querySelectorAll('th.sortable').forEach(th => {
        th.classList.remove('sortable');
        var ic = th.querySelector('.sort-icon');
        if (ic) ic.remove();
        th.onclick = null;
      });
    }
    renderActivities();
    setTimeout(applySortable, 50);
  }
  if (p === 'ribs') renderRibs();
  if (p === 'profiel') { loadProfile(); renderJaOverzicht(); renderAgendaExportCard(); }
  if (p === 'trainerinzet') renderTrainerInzet();
  if (p === 'financieel') initFinancial();
  if (p === 'factureren') initFactureren();
}
