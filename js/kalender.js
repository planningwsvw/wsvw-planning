// ======= CALENDAR =======
function buildTeamSel(selId, allOpt, addNone) {
  var sel = document.getElementById(selId);
  var visible = teamsVisibleFor(CU);
  sel.innerHTML = '';
  if (addNone) sel.innerHTML = '<option value="">— Geen team —</option>';
  if (allOpt && visible.length > 1) {
    sel.innerHTML += '<option value="all">Alle teams</option>';
  }
  visible.forEach(t => {
    sel.innerHTML += `<option value="${t.id}">${t.name}</option>`;
  });
}

function renderCalendar() {
  // Preserve current selection before rebuilding dropdown
  var calSel = document.getElementById('cal-team-sel');
  var savedFilter = calSel ? calSel.value : null;
  buildTeamSel('cal-team-sel', true);
  if (isJC(CU)) {
    // JC: default 'all', but preserve explicit team selection
    if (calSel) {
      if (savedFilter && savedFilter !== '') {
        calSel.value = savedFilter;
        if (!calSel.value) calSel.value = 'all'; // revert if invalid
      } else {
        calSel.value = 'all';
      }
    }
  } else if (savedFilter && savedFilter !== 'all' && savedFilter !== '') {
    // Preserve explicit user selection
    if (calSel) { calSel.value = savedFilter; if (!calSel.value) calSel.value = 'all'; }
  } else if (!savedFilter || savedFilter === '') {
    // First render: default team per rol
    var defaultTeam = null;
    if (isTeamlid(CU) && !isOuder(CU) && CU.team) defaultTeam = CU.team; // Teamlid → eigen team
    if (isOuder(CU)) {
      // Collect unique active teams of all linked children
      var childTeams = [...new Set(
        (CU.linked||[])
          .map(lid => DB.users.find(u => u.id === lid))
          .filter(u => u && u.status === 'actief' && u.team)
          .map(u => u.team)
      )];
      if (childTeams.length === 1) {
        // All children in same team → select that team
        defaultTeam = childTeams[0];
      }
      // Multiple teams or no children → defaultTeam stays null → 'all'
    }
    if (calSel && defaultTeam) { calSel.value = defaultTeam; if (!calSel.value) calSel.value = 'all'; }
    else if (calSel) calSel.value = 'all';
  } else {
    if (calSel) { calSel.value = savedFilter || 'all'; if (!calSel.value) calSel.value = 'all'; }
  }

  // Legend: show only selected team(s) in legend
  var activeFilter = calSel ? calSel.value : 'all';
  var legendTeams = activeFilter === 'all' ? teamsVisibleFor(CU) : teamsVisibleFor(CU).filter(t => t.id == activeFilter);
  var legend = document.getElementById('cal-legend');
  legend.innerHTML = legendTeams.map(t => {
    var cc = teamColorBg(t.id);
    return `<span class="legend-item"><span class="legend-chip" style="background:${cc}"></span>${t.name}</span>`;
  }).join('') + '<span class="legend-item"><span style="font-size:12px">🏁</span> Wedstrijd</span>';

  renderMonth(calYear, calMonth, 'cal-month1');
  var m2 = calMonth + 1, y2 = calYear;
  if (m2 > 11) { m2 = 0; y2++; }
  renderMonth(y2, m2, 'cal-month2');

  document.getElementById('cal-month-btn').textContent = MONTHS[calMonth] + ' ' + calYear;
  renderKalenderLijst();
}

function renderMonth(year, month, containerId) {
  var sel = document.getElementById('cal-team-sel');
  var teamFilter = sel ? sel.value : 'all';
  var today = new Date();
  var firstDay = new Date(year, month, 1);
  var startDow = (firstDay.getDay() + 6) % 7;
  var daysInMonth = new Date(year, month + 1, 0).getDate();

  var html = `<div class="cal-month-wrap">
    <div class="cal-month-title">${MONTHS[month]} ${year}</div>
    <div class="cal-grid">`;

  DAYS.forEach(d => html += `<div class="cal-dow">${d}</div>`);

  for (var i = 0; i < startDow; i++) html += '<div class="cal-cell other-month"></div>';

  for (var d = 1; d <= daysInMonth; d++) {
    var dateStr = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    var isToday = (today.getFullYear() === year && today.getMonth() === month && today.getDate() === d);
    var dow = (new Date(year, month, d).getDay());
    var isWeekend = dow === 0 || dow === 6;
    html += `<div class="cal-cell${isToday ? ' today' : ''}${isWeekend ? ' cal-weekend' : ''}">`;
    html += `<div class="cal-day-num">${d}</div>`;

    // Find activities for this date
    var dayActs = DB.activities.filter(a => {
      var visible = teamsVisibleFor(CU).map(t => t.id);
      if (!visible.includes(a.team)) return false;
      if (teamFilter !== 'all' && a.team != teamFilter) return false;
      // Multi-day
      if (a.endDate) {
        return dateStr >= a.startDate && dateStr <= a.endDate;
      }
      return a.startDate === dateStr;
    });

    dayActs.forEach(a => {
      var cc = teamColorBg(a.team);
      var tcc = getTeamTextColor(a.team);
      var counts = attCounts(a);
      var whistle = a.type === 'wedstrijd' ? '<span class="whistle">🏁</span>' : '';
      // Rib indicator
      var ribStatus = '';
      if (a.geenRibNodig) {
        ribStatus = ' <span style="font-size:10px;opacity:0.7">⚪</span>'; // grijs = geen rib gereserveerd
      } else if (a.loc && a.loc !== 'WSVW') {
        ribStatus = (!a.ribHeen || !a.ribTerug) ? ' 🔴' : ' 🟢';
      }
      var geenVerrTag = a.geenVerrekening ? '<span style="font-size:8px;opacity:0.8"> ∅</span>' : '';
      var trainerBadge = (a.trainers||[]).length > 0
        ? `<span style="font-size:9px;opacity:0.85"> 👤${(a.trainers||[]).length}</span>` : '';
      html += `<span class="act-chip" style="background:${cc};color:${tcc}${a.geenVerrekening?';opacity:0.75':''}" onclick="openModal(${a.id})">${whistle}${a.name}${ribStatus}${geenVerrTag}${trainerBadge}</span>`;
      html += `<div class="att-mini">
        <span class="att-mini-pill att-yes">✓${counts.yes}</span>
        <span class="att-mini-pill att-no">✗${counts.no}</span>
        <span class="att-mini-pill att-q">??${counts.q}</span>
      </div>`;
    });

    // MB activiteiten op kalender (alleen voor specifieke rollen)
    if (isMbActVisibleOnCal(CU)) {
      (DB.mbActivities||[]).filter(a => {
        if (!a.startDate) return false;
        if (a.endDate) return dateStr >= a.startDate && dateStr <= a.endDate;
        return a.startDate === dateStr;
      }).forEach(a => {
        html += `<span class="act-chip" style="background:var(--amber-light);color:var(--amber);border:1px solid var(--amber);cursor:pointer" onclick="openMbActInfoModal(${a.id})" title="MB-activiteit: ${a.label||''}">🚣 ${a.name}</span>`;
      });
    }

    // + activiteit removed: use Activiteiten tab instead

    html += '</div>';
  }

  html += '</div></div>';
  document.getElementById(containerId).innerHTML = html;
}

function getTeamTextColor(teamId) {
  var t = DB.teams.find(x=>x.id===teamId);
  if (t && t.color) return t.color;
  var colors = ['#1864ab','#2b8a3e','#c92a2a','#5f3dc4','#b37400','#0b7285'];
  var idx = DB.teams.findIndex(x => x.id === teamId);
  return colors[idx % colors.length];
}

function prevMonth() { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); }
function nextMonth() { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); }

function toggleMonthPicker() {
  var mp = document.getElementById('month-picker');
  if (mp.classList.contains('hidden')) { buildMonthPicker(); mp.classList.remove('hidden'); }
  else mp.classList.add('hidden');
}

function buildMonthPicker() {
  var mp = document.getElementById('month-picker');
  mp.innerHTML = `<div class="mp-year-nav">
    <button onclick="pickerYear--;buildMonthPicker()">&#8592;</button>
    <span class="mp-year">${pickerYear}</span>
    <button onclick="pickerYear++;buildMonthPicker()">&#8594;</button>
  </div>
  <div class="mp-months">
    ${MONTHS.map((m, i) => `<button class="mp-month" onclick="selectMonth(${i},${pickerYear})">${m.slice(0,3)}</button>`).join('')}
  </div>`;
}

function selectMonth(m, y) {
  calMonth = m; calYear = y;
  document.getElementById('month-picker').classList.add('hidden');
  renderCalendar();
}

// Close month picker on outside click
document.addEventListener('click', e => {
  var mp = document.getElementById('month-picker');
  var btn = document.getElementById('cal-month-btn');
  if (mp && !mp.contains(e.target) && e.target !== btn) mp.classList.add('hidden');
});
