// ======= FINANCIAL =======
var finYear = 2026, finMonth = 3; // April (0-indexed)
var finPickerYear = 2026;
var finOverrideActId = null;

function initFinancial() {
  var today = new Date();
  finYear = today.getFullYear();
  finMonth = today.getMonth();
  // Show rates section for BA and JC
  var ratesSec = document.getElementById('fin-rates-section');
  if (isBasisAdmin(CU) || isJC(CU)) {  // JC can view and edit rates too
    ratesSec.classList.remove('hidden');
    // Pre-fill ingangsdatum with today
  var rateDate = document.getElementById('rate-ingangsdatum');
  if (rateDate && !rateDate.value) rateDate.value = new Date().toISOString().slice(0,10);
  document.getElementById('rate-eenmans-haven').value = DB.rates.eenmansHaven.toFixed(2);
    document.getElementById('rate-eenmans-buiten').value = DB.rates.eenmansBuiten.toFixed(2);
    document.getElementById('rate-tweemans-haven').value = DB.rates.tweemansHaven.toFixed(2);
    document.getElementById('rate-tweemans-buiten').value = DB.rates.tweemansBuiten.toFixed(2);
    document.getElementById('rate-rib').value = DB.rates.ribGebruik.toFixed(2);
  } else {
    ratesSec.classList.add('hidden');
  }
  buildTeamSel('fin-team-sel', true);
  // Export knoppen zichtbaar voor TM, BA, TC, JC
  var finExpBtns = document.getElementById('fin-export-btns');
  if (finExpBtns) finExpBtns.style.display = (isTM(CU)||isBasisAdmin(CU)||isTC(CU)||isJC(CU)) ? 'flex' : 'none';
  // UC12: TM sees only managed teams in financial selector
  if (isTM(CU) && !isBasisAdmin(CU) && !isTC(CU) && !isJC(CU)) {
    var finSel2 = document.getElementById('fin-team-sel');
    var tmTeams2 = DB.teams.filter(t=>(CU.managedTeams||[]).includes(t.id));
    if (finSel2 && tmTeams2.length) {
      finSel2.innerHTML = tmTeams2.map(t=>`<option value="${t.id}">${t.name}</option>`).join('');
      finSel2.value = tmTeams2[0].id;
    }
  }
  renderFinancial();
  document.getElementById('fin-month-btn').textContent = MONTHS[finMonth] + ' ' + finYear;
}

function saveRates() {
  DB.rates.eenmansHaven = parseFloat(document.getElementById('rate-eenmans-haven').value) || 21;
  DB.rates.eenmansBuiten = parseFloat(document.getElementById('rate-eenmans-buiten').value) || 17.50;
  DB.rates.tweemansHaven = parseFloat(document.getElementById('rate-tweemans-haven').value) || 15.75;
  DB.rates.tweemansBuiten = parseFloat(document.getElementById('rate-tweemans-buiten').value) || 13.25;
  DB.rates.ribGebruik = parseFloat(document.getElementById('rate-rib').value) || 10;
  var inEl = document.getElementById('rate-ingangsdatum');
  var today = (inEl && inEl.value) ? inEl.value : new Date().toISOString().slice(0,10);
  DB.rateHistory = DB.rateHistory.filter(r => r.changedOn !== today); // zelfde datum: vervangen
  DB.rateHistory.unshift({
    eenmansHaven: DB.rates.eenmansHaven,
    eenmansBuiten: DB.rates.eenmansBuiten,
    tweemansHaven: DB.rates.tweemansHaven,
    tweemansBuiten: DB.rates.tweemansBuiten,
    ribGebruik: DB.rates.ribGebruik,
    changedBy: CU.name,
    changedOn: today
  });
  DB.rateHistory.sort((a, b) => b.changedOn.localeCompare(a.changedOn));
  bewaar().then(function (gelukt) { if (gelukt) showConfirm('Tarieven opgeslagen', 'Tarieven bijgewerkt door ' + CU.name + '. Ingangsdatum: ' + today + '. Activiteiten vanaf deze datum gebruiken de nieuwe tarieven; eerdere activiteiten behouden het tarief dat op dat moment gold.', 'OK', null, false); });
}

function showRateHistory() {
  var list = document.getElementById('rate-history-list');
  list.innerHTML = DB.rateHistory.map((r, i) =>
    `<div style="padding:10px 0;border-bottom:1px solid var(--gray-200)">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
        <span style="font-weight:500;font-size:13px">${i===0?'<span class="badge badge-active">Huidig</span> ':''} ${r.changedOn}</span>
        <span style="font-size:12px;color:var(--gray-500)">Gewijzigd door: <strong>${r.changedBy}</strong></span>
      </div>
      <div style="font-size:11px;display:flex;gap:12px;flex-wrap:wrap">
        <span>⛵ Haven: <strong>€ ${(r.eenmansHaven||r.trainingHaven||21).toFixed(2)}</strong></span>
        <span>⛵ Buiten: <strong>€ ${(r.eenmansBuiten||r.trainingBuiten||17.5).toFixed(2)}</strong></span>
        <span>⛵⛵ Haven: <strong>€ ${(r.tweemansHaven||15.75).toFixed(2)}</strong></span>
        <span>⛵⛵ Buiten: <strong>€ ${(r.tweemansBuiten||13.25).toFixed(2)}</strong></span>
        <span>Rib: <strong>€ ${r.ribGebruik.toFixed(2)}</strong></span>
      </div>
    </div>`
  ).join('');
  document.getElementById('rate-history-modal').classList.remove('hidden');
}

function getRatesForAct(act) {
  if (act.rateOverride) {
    // rateOverride stores generic haven/buiten (set per-activity by TM)
    var ov = act.rateOverride;
    return {
      haven: ov.haven !== undefined ? ov.haven : (ov.trainingHaven || 21),
      buiten: ov.buiten !== undefined ? ov.buiten : (ov.trainingBuiten || 17.5),
      ribGebruik: ov.ribGebruik || 10
    };
  }
  // Determine which rate entry was valid on the activity's date
  var actDate = act.startDate; // YYYY-MM-DD
  var applicable = null;
  for (var i = 0; i < DB.rateHistory.length; i++) {
    var entry = DB.rateHistory[i];
    // changedOn may be YYYY-MM-DD or DD-MM-YYYY; normalise
    var co = entry.changedOn;
    if (co && co.indexOf('-') > 0) {
      var parts = co.split('-');
      if (parts[0].length === 2) co = parts[2]+'-'+parts[1]+'-'+parts[0]; // DD-MM-YYYY → YYYY-MM-DD
    }
    if (co <= actDate) { applicable = entry; break; }
  }
  // If no entry covers the activity date (activity predates all rate records),
  // use the OLDEST entry (last in the newest-first array), not the current rates.
  var r = applicable || DB.rateHistory[DB.rateHistory.length - 1] || DB.rates;
  var team = DB.teams.find(t => t.id === act.team);
  var isTwee = team && team.bootType === 'tweemans';
  return {
    haven: isTwee ? (r.tweemansHaven||15.75) : (r.eenmansHaven||r.trainingHaven||21),
    buiten: isTwee ? (r.tweemansBuiten||13.25) : (r.eenmansBuiten||r.trainingBuiten||17.5),
    ribGebruik: r.ribGebruik || 10
  };
}

function actDays(act) {
  if (!act.endDate) return 1;
  var s = new Date(act.startDate + 'T00:00:00');
  var e = new Date(act.endDate + 'T00:00:00');
  var diff = Math.round((e - s) / 86400000) + 1;
  return diff > 0 ? diff : 1;
}

// Calculate amount for a single day of an activity (for multiday expansion)
function calcAmountOneDay(act, memberId) {
  var att = act.attendance[memberId] || '??';
  if (att !== 'ja') return 0;
  if (act.geenVerrekening) return 0;
  var r = getRatesForAct(act);
  if (act.ribTonnetjes) return r.ribGebruik;
  var isExternal = act.loc && act.loc.toLowerCase() !== 'wsvw';
  return isExternal ? r.buiten : r.haven;
}

function calcAmount(act, memberId) {
  var att = act.attendance[memberId] || '??';
  if (att !== 'ja') return 0;
  if (act.geenVerrekening) return 0;  // no billing for this activity
  var r = getRatesForAct(act);
  var days = actDays(act);
  if (act.ribTonnetjes) {
    // Only rib rate applies, regardless of location
    return r.ribGebruik * days;
  }
  // No rib usage: location determines rate, rib NOT added
  var isExternal = act.loc && act.loc.toLowerCase() !== 'wsvw';
  var base = isExternal ? r.buiten : r.haven;
  return base * days;
}

function fmtEur(n) {
  return '€ ' + n.toFixed(2).replace('.', ',');
}

function renderFinancial() {
  document.getElementById('fin-month-btn').textContent = MONTHS[finMonth] + ' ' + finYear;
  var sel = document.getElementById('fin-team-sel');
  var teamFilter = sel.value;

  var output = document.getElementById('fin-output');
  var html = '';

  var teamsToShow = teamFilter === 'all'
    ? teamsVisibleFor(CU)
    : teamsVisibleFor(CU).filter(t => t.id == teamFilter);

  // Always show exactly two consecutive months, regardless of activities
  [0, 1].forEach(offset => {
    var m = (finMonth + offset) % 12;
    var y = finYear + Math.floor((finMonth + offset) / 12);
    html += renderFinMonth(y, m, teamsToShow);
  });

  output.innerHTML = html;
}

function renderFinMonth(year, month, teams) {
  var monthStart = year + '-' + String(month+1).padStart(2,'0') + '-01';
  var monthEnd = year + '-' + String(month+1).padStart(2,'0') + '-' + new Date(year, month+1, 0).getDate().toString().padStart(2,'0');
  var today = new Date(); today.setHours(0,0,0,0);

  var html = '';

  // Month section heading (shown once per month above all teams)
  html += `<div style="font-size:16px;font-weight:600;color:var(--navy);margin:20px 0 10px;padding-bottom:6px;border-bottom:2px solid var(--navy-pale)">${MONTHS[month]} ${year}</div>`;

  teams.forEach(team => {
    // Role-based team filtering
    if (isTeamlid(CU) && !isOuder(CU) && CU.team !== team.id) return;
    if (isTM(CU) && !isOuder(CU) && !isBasisAdmin(CU) && !isJC(CU) && !isTC(CU) && !(CU.managedTeams||[]).includes(team.id)) return;

    var acts = DB.activities.filter(a =>
      a.team === team.id &&
      a.startDate >= monthStart && a.startDate <= monthEnd
    ).sort((a,b) => a.startDate.localeCompare(b.startDate));

    var hasActivities = acts.length > 0;

    // Collect all members who were in this team on ANY activity date in this month.
    // This ensures members who transferred mid-month still appear for their pre-transfer activities.
    var memberIdSet = new Set();
    acts.forEach(function(act) {
      DB.users.forEach(function(u) {
        if ((u.role === 'Teamlid' || (u.extraRoles||[]).includes('Teamlid')) &&
            u.status === 'actief' &&
            userWasInTeamOn(u, team.id, act.startDate)) {
          memberIdSet.add(u.id);
        }
      });
    });
    // Fall back to monthStart if no activities (empty month)
    if (memberIdSet.size === 0) {
      DB.users.forEach(function(u) {
        if ((u.role === 'Teamlid' || (u.extraRoles||[]).includes('Teamlid')) &&
            u.status === 'actief' &&
            userWasInTeamOn(u, team.id, monthStart)) {
          memberIdSet.add(u.id);
        }
      });
    }
    var members = DB.users.filter(u => memberIdSet.has(u.id))
                          .sort((a,b) => a.name.localeCompare(b.name, 'nl'));

    // Collect guest members: users who appear in guestMembers of any activity in this team+month
    var guestIdSet = new Set();
    acts.forEach(function(act) {
      (act.guestMembers||[]).forEach(function(uid) {
        if (!memberIdSet.has(uid)) guestIdSet.add(uid);
      });
    });
    var guestMembers = DB.users.filter(u => guestIdSet.has(u.id))
                               .sort((a,b) => a.name.localeCompare(b.name, 'nl'));
    // Combine: reguliere leden + gast-leden
    var allMembers = members.concat(guestMembers.map(u => ({...u, _isGuest: true})));

    if (isTeamlid(CU) && !isOuder(CU)) {
      allMembers = allMembers.filter(m => m.id === CU.id || (m._isGuest && m.id === CU.id));
    }
    // Ouder sees only their children in this team
    if (isOuder(CU) && !isBasisAdmin(CU) && !isJC(CU) && !isTC(CU) && !isTM(CU)) {
      var myKids = CU.linked || [];
      allMembers = allMembers.filter(m => myKids.includes(m.id));
    }
    var members = allMembers;

    var cc = teamColorBg(team.id);
    var tcc = getTeamTextColor(team.id);

    // Count member columns: 1 per member regardless of boot type
    var memberColCount = members.length;
    var totalCols = 3 + memberColCount + 1 + (isTM(CU) ? 1 : 0); // act+date+loc + members + total + [tm]

    html += `<div class="card" style="margin-bottom:14px;overflow:visible">`;

    // Card header: team name + boottype badge + month label
    html += `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
      <div>
        <span style="font-weight:600;font-size:14px">${team.name}</span>
        <span style="margin-left:8px;background:${cc};color:${tcc};padding:2px 8px;border-radius:10px;font-size:11px">${team.bootType==='tweemans'?'⛵⛵ Tweemans':'⛵ Éénmans'}</span>
      </div>
    </div>`;

    html += '<div class="fin-matrix"><table class="fin-table">';

    // ── TABLE HEADER ──────────────────────────────────────────────────────────
    html += '<thead><tr>';
    html += '<th class="act-col" style="text-align:left">Activiteit</th>';
    html += '<th style="text-align:left">Datum</th>';
    html += '<th style="text-align:left">Loc.</th>';

    // Header: 1 column per member regardless of boot type (regular + guest)
    members.forEach(m => {
      var lid = m.lidNummer ? '<br><span style="font-size:10px;font-weight:400;opacity:0.8">'+(m.lidType==='jeugd'?'J':'')+m.lidNummer+'</span>' : '';
      var bpLabel = (team.bootType === 'tweemans' && m.bootpartner) ? ' <span style="font-size:10px;font-weight:400;opacity:0.7">(2-mans)</span>' : '';
      var guestTag = m._isGuest ? '<br><span style="font-size:9px;background:var(--amber-light);color:var(--amber);padding:1px 5px;border-radius:8px">gast</span>' : '';
      html += '<th style="text-align:center">'+m.name+lid+bpLabel+guestTag+'</th>';
    });
    html += '<th style="text-align:right">Totaal</th>';
    if (isTM(CU)) html += '<th></th>';
    html += '</tr></thead><tbody>';

    // ── ACTIVITY ROWS or EMPTY ROW ────────────────────────────────────────────
    var memberTotals = {};
    members.forEach(m => memberTotals[m.id] = 0);
    var grandTotal = 0;

    if (!hasActivities) {
      // Empty placeholder row
      html += `<tr><td colspan="${totalCols}" style="text-align:center;color:var(--gray-500);font-size:12px;font-style:italic;padding:12px">Geen activiteiten gepland in ${MONTHS[month]} ${year}</td></tr>`;
    } else {
      var rowIdx = 0;
      acts.forEach(act => {
        var typeIcon = act.type === 'wedstrijd' ? '🏁 ' : '⛵ ';
        var locShort = act.loc && act.loc.toLowerCase() !== 'wsvw' ? act.loc.split(' ')[0] : 'WSVW';
        // Activity name suffix labels
        var nameSuffix = '';
        if (act.geenVerrekening) nameSuffix += ' <span style="font-size:10px;font-weight:600;color:var(--amber);background:var(--amber-light);padding:1px 5px;border-radius:8px">niet verrekend</span>';
        if (act.ribTonnetjes)    nameSuffix += ' <span style="font-size:10px;font-weight:600;color:var(--blue);background:var(--blue-light,#dbe4ff);padding:1px 5px;border-radius:8px">tonnenboot</span>';
        var _tn = (act.trainers||[]).map(tid=>(DB.users.find(u=>u.id===tid)||{name:'?'}).name).join(', ');
        var trainerLine = _tn ? `<br><span style="font-size:10px;color:var(--gray-500)">👤 ${_tn}</span>` : '';

        // Expand multiday: build list of day-dates within this month
        var dayDates = [];
        if (act.endDate && act.endDate > act.startDate) {
          var cur = new Date(act.startDate + 'T00:00:00');
          var last = new Date(act.endDate + 'T00:00:00');
          var mStart = new Date(monthStart + 'T00:00:00');
          var mEnd = new Date(monthEnd + 'T00:00:00');
          while (cur <= last) {
            if (cur >= mStart && cur <= mEnd) dayDates.push(lokaleDatum(cur));
            cur.setDate(cur.getDate()+1);
          }
        } else {
          dayDates = [act.startDate];
        }

        dayDates.forEach((dayDate, di) => {
          var bg = rowIdx % 2 === 0 ? '#fff' : '#f8f9fa';
          var dateDisp = new Date(dayDate+'T00:00:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'});
          var rowTotal = 0;
          html += `<tr style="background:${bg}">`;
          // Activity name cell: only on first day row for multiday
          if (di === 0) {
            var rowspan = dayDates.length > 1 ? ` rowspan="${dayDates.length}"` : '';
            html += `<td${rowspan}><span style="font-size:11px">${typeIcon}</span>${act.name}${nameSuffix}${trainerLine}</td>`;
          }
          html += `<td style="font-size:11px">${dateDisp}</td>`;
          if (di === 0) {
            html += `<td${dayDates.length>1?` rowspan="${dayDates.length}"`:''}  style="font-size:11px">${locShort}</td>`;
          }

          // Member amounts – 1 per member (regular + guest)
          members.forEach(m => {
            var isGuestForAct = m._isGuest && (act.guestMembers||[]).includes(m.id);
            var amt = isGuestForAct ? calcAmountOneDay(act, m.id) : (m._isGuest ? 0 : calcAmountOneDay(act, m.id));
            memberTotals[m.id] = (memberTotals[m.id]||0) + amt;
            rowTotal += amt;
            var att_m = act.attendance[m.id] || '??';
            var cellBg = (act.geenVerrekening && att_m === 'ja') ? 'background:#fffbe6;' : (m._isGuest && isGuestForAct ? 'background:#fff9e8;' : '');
            var guestMark = (m._isGuest && isGuestForAct) ? '<span title="gast" style="font-size:9px;opacity:0.6"> g</span>' : '';
            html += '<td class="amt '+(amt>0?'positive':'zero')+'" style="'+cellBg+'">'+(act.geenVerrekening&&att_m==='ja'?'∅':amt>0?fmtEur(amt)+'':'–')+guestMark+'</td>';
          });

          grandTotal += rowTotal;
          html += `<td class="amt" style="font-weight:600">${rowTotal>0?fmtEur(rowTotal):'–'}</td>`;

          if (isTM(CU) && di === 0) {
            var overrideLabel = act.rateOverride ? '<span style="color:var(--amber);font-size:10px">★ eigen tarief</span>' : '';
            html += `<td${dayDates.length>1?` rowspan="${dayDates.length}"`:''}  style="white-space:nowrap">${overrideLabel} <button class="btn btn-secondary" style="font-size:10px;padding:3px 7px" onclick="openFINOverride(${act.id})">Tarieven</button></td>`;
          } else if (isTM(CU) && di > 0) {
            // already covered by rowspan
          }
          html += '</tr>';
          rowIdx++;
        });
      });
    }

    // ── TOTALS ROW ────────────────────────────────────────────────────────────
    // When no activities: show label only, no member amounts, no grand total
    html += '<tr class="total-row"><td colspan="3"><strong>Maandtotaal</strong></td>';
    if (hasActivities) {
      members.forEach(m => {
        html += `<td class="amt positive" style="font-weight:600">${fmtEur(memberTotals[m.id]||0)}</td>`;
      });
      html += `<td class="amt positive" style="font-weight:600">${fmtEur(grandTotal)}</td>`;
    } else {
      // No activities: fill member columns and total column with empty cells
      for (var ei = 0; ei < memberColCount + 1; ei++) {
        html += '<td class="amt" style="color:var(--gray-400)">–</td>';
      }
    }
    if (isTM(CU)) html += '<td></td>';
    html += '</tr></tbody></table></div></div>';
  });

  return html;
}

function exportFinXlsx() {
  if (typeof XLSX === 'undefined') { alert('Excel bibliotheek laadt nog, probeer opnieuw.'); return; }
  var sel = document.getElementById('fin-team-sel');
  var teamFilter = sel ? sel.value : 'all';
  var teamsToShow = teamFilter === 'all' ? teamsVisibleFor(CU) : teamsVisibleFor(CU).filter(t => t.id == teamFilter);
  var wb = XLSX.utils.book_new();

  [0,1].forEach(offset => {
    var m = (finMonth + offset) % 12;
    var y = finYear + Math.floor((finMonth + offset) / 12);
    var monthStart = y+'-'+String(m+1).padStart(2,'0')+'-01';
    var monthEnd   = y+'-'+String(m+1).padStart(2,'0')+'-'+new Date(y,m+1,0).getDate().toString().padStart(2,'0');

    teamsToShow.forEach(team => {
      var acts = DB.activities.filter(a => a.team===team.id && a.startDate>=monthStart && a.startDate<=monthEnd && !a.geenVerrekening);
      if (!acts.length) return;
      var memberIdSet = new Set();
      acts.forEach(act => { Object.keys(act.attendance||{}).forEach(id => memberIdSet.add(parseInt(id))); });
      var members = DB.users.filter(u => memberIdSet.has(u.id)).sort((a,b)=>a.name.localeCompare(b.name,'nl'));
      var guestIds = new Set();
      acts.forEach(act => { (act.guestMembers||[]).forEach(uid => { if(!memberIdSet.has(uid)) guestIds.add(uid); }); });
      var guests = DB.users.filter(u=>guestIds.has(u.id)).map(u=>({...u,_isGuest:true}));
      var allM = members.concat(guests);

      var header = ['Datum','Activiteit','Locatie'].concat(allM.map(m=>m.name+(m._isGuest?' (gast)':'')),['Totaal']);
      var rows = [header];
      acts.forEach(act => {
        var rowTotal = 0;
        var cells = allM.map(m => {
          var isGuestForAct = m._isGuest && (act.guestMembers||[]).includes(m.id);
          var amt = isGuestForAct ? calcAmountOneDay(act,m.id) : (m._isGuest ? 0 : calcAmountOneDay(act,m.id));
          rowTotal += amt;
          return amt > 0 ? amt : '';
        });
        rows.push([fmtDate(act.startDate), act.name, act.loc||'WSVW', ...cells, rowTotal||'']);
      });
      // Totaalrij
      var totRow = ['','Totaal',''].concat(allM.map(m => {
        return acts.reduce((s,act) => {
          var isG = m._isGuest && (act.guestMembers||[]).includes(m.id);
          return s + (isG ? calcAmountOneDay(act,m.id) : (m._isGuest ? 0 : calcAmountOneDay(act,m.id)));
        }, 0) || '';
      }), ['']);
      rows.push(totRow);

      var ws = XLSX.utils.aoa_to_sheet(rows);
      var sheetName = (MONTHS[m].substring(0,3)+' '+y+' '+team.name).substring(0,31);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    });
  });

  if (!wb.SheetNames.length) { alert('Geen data om te exporteren.'); return; }
  XLSX.writeFile(wb, 'WSVW-Financieel-'+MONTHS[finMonth]+'-'+finYear+'.xlsx');
}

function exportFinPdf() {
  var sel = document.getElementById('fin-team-sel');
  var teamFilter = sel ? sel.value : 'all';
  var teamsToShow = teamFilter === 'all' ? teamsVisibleFor(CU) : teamsVisibleFor(CU).filter(t => t.id == teamFilter);
  var printDate = new Date().toLocaleDateString('nl-NL',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  var sections = '';

  [0,1].forEach(offset => {
    var m = (finMonth + offset) % 12;
    var y = finYear + Math.floor((finMonth + offset) / 12);
    var monthStart = y+'-'+String(m+1).padStart(2,'0')+'-01';
    var monthEnd   = y+'-'+String(m+1).padStart(2,'0')+'-'+new Date(y,m+1,0).getDate().toString().padStart(2,'0');

    teamsToShow.forEach(team => {
      var acts = DB.activities.filter(a => a.team===team.id && a.startDate>=monthStart && a.startDate<=monthEnd && !a.geenVerrekening);
      if (!acts.length) return;
      var memberIdSet = new Set();
      acts.forEach(act => { Object.keys(act.attendance||{}).forEach(id => memberIdSet.add(parseInt(id))); });
      var members = DB.users.filter(u => memberIdSet.has(u.id)).sort((a,b)=>a.name.localeCompare(b.name,'nl'));
      var guestIds = new Set();
      acts.forEach(act => { (act.guestMembers||[]).forEach(uid => { if(!memberIdSet.has(uid)) guestIds.add(uid); }); });
      var guests = DB.users.filter(u=>guestIds.has(u.id)).map(u=>({...u,_isGuest:true}));
      var allM = members.concat(guests);

      var headerCells = '<th>Datum</th><th>Activiteit</th><th>Locatie</th>'
        + allM.map(m=>'<th>'+(m._isGuest?'<em>':'')+m.name+(m._isGuest?' (gast)</em>':'')+'</th>').join('')
        + '<th>Totaal</th>';
      var bodyRows = acts.map((act,i) => {
        var rowTotal = 0;
        var cells = allM.map(m => {
          var isG = m._isGuest && (act.guestMembers||[]).includes(m.id);
          var amt = isG ? calcAmountOneDay(act,m.id) : (m._isGuest ? 0 : calcAmountOneDay(act,m.id));
          rowTotal += amt;
          return '<td style="text-align:right">'+(amt>0?fmtEur(amt):'–')+'</td>';
        }).join('');
        return '<tr style="background:'+(i%2===0?'#fff':'#f5f5f5')+'"><td>'+fmtDate(act.startDate)+'</td><td>'+act.name+'</td><td>'+(act.loc||'WSVW')+'</td>'+cells+'<td style="text-align:right;font-weight:600">'+(rowTotal>0?fmtEur(rowTotal):'–')+'</td></tr>';
      }).join('');
      var totals = allM.map(m => {
        var tot = acts.reduce((s,act) => {
          var isG = m._isGuest && (act.guestMembers||[]).includes(m.id);
          return s + (isG ? calcAmountOneDay(act,m.id) : (m._isGuest ? 0 : calcAmountOneDay(act,m.id)));
        }, 0);
        return '<td style="text-align:right;font-weight:600;border-top:2px solid #333">'+(tot>0?fmtEur(tot):'–')+'</td>';
      }).join('');
      sections += '<h3 style="color:#003366;margin:20px 0 6px">'+MONTHS[m]+' '+y+' — '+team.name+'</h3>'
        +'<table><thead><tr>'+headerCells+'</tr></thead><tbody>'+bodyRows
        +'<tr><td colspan="3" style="font-weight:600;border-top:2px solid #333">Totaal</td>'+totals+'<td style="border-top:2px solid #333"></td></tr>'
        +'</tbody></table>';
    });
  });

  if (!sections) { alert('Geen data om te exporteren.'); return; }
  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>WSVW Financieel</title>'
    +'<style>body{font-family:Arial,sans-serif;font-size:11px;padding:16px}h2{color:#003366;margin:0 0 4px}'
    +'.sub{color:#666;font-size:11px;margin-bottom:14px}table{border-collapse:collapse;width:100%;margin-bottom:16px}'
    +'th{background:#003366;color:#fff;padding:5px 8px;text-align:left;font-size:10px}'
    +'td{padding:4px 8px;border:1px solid #dee2e6;font-size:10px}'
    +'@media print{@page{margin:12mm;size:A4 landscape}body{padding:0}}</style></head><body>'
    +'<h2>WSVW – Financieel overzicht</h2><div class="sub">Afdrukdatum: '+printDate+'</div>'
    +sections+'</body></html>';
  var w = window.open('','_blank','width=1200,height=750');
  w.document.write(html); w.document.close(); w.focus(); setTimeout(()=>w.print(),500);
}

function finPrevMonth() { finMonth--; if(finMonth<0){finMonth=11;finYear--;} renderFinancial(); }
function finNextMonth() { finMonth++; if(finMonth>11){finMonth=0;finYear++;} renderFinancial(); }

function toggleFinMonthPicker() {
  var mp = document.getElementById('fin-month-picker');
  if (mp.classList.contains('hidden')) { buildFinMonthPicker(); mp.classList.remove('hidden'); }
  else mp.classList.add('hidden');
}

function buildFinMonthPicker() {
  var mp = document.getElementById('fin-month-picker');
  mp.innerHTML = `<div class="mp-year-nav">
    <button onclick="finPickerYear--;buildFinMonthPicker()">&#8592;</button>
    <span class="mp-year">${finPickerYear}</span>
    <button onclick="finPickerYear++;buildFinMonthPicker()">&#8594;</button>
  </div>
  <div class="mp-months">
    ${MONTHS.map((m,i)=>`<button class="mp-month" onclick="selectFinMonth(${i},${finPickerYear})">${m.slice(0,3)}</button>`).join('')}
  </div>`;
}

function selectFinMonth(m, y) {
  finMonth = m; finYear = y; finPickerYear = y;
  document.getElementById('fin-month-picker').classList.add('hidden');
  renderFinancial();
}

document.addEventListener('click', e => {
  var mp2 = document.getElementById('fin-month-picker');
  var btn2 = document.getElementById('fin-month-btn');
  if (mp2 && !mp2.classList.contains('hidden') && !mp2.contains(e.target) && e.target !== btn2)
    mp2.classList.add('hidden');
});

// TM rate override modal
function openFINOverride(actId) {
  var act = DB.activities.find(a => a.id === actId);
  if (!act) return;
  finOverrideActId = actId;
  var stdR = getRatesForAct(act);
  var r = act.rateOverride ? getRatesForAct(act) : stdR;
  var team = DB.teams.find(t=>t.id===act.team)||{name:'',bootType:'eenmans'};
  var btLabel = team.bootType==='tweemans'?'⛵⛵ Tweemans':'⛵ Éénmans';
  document.getElementById('fin-modal-title').textContent = 'Tarieven aanpassen: ' + act.name;
  document.getElementById('fin-modal-sub').textContent = fmtDate(act.startDate) + ' | ' + team.name + ' (' + btLabel + ')';
  var hl = document.getElementById('fin-ov-haven-label'); if(hl) hl.textContent = 'Training haven – '+btLabel+' (€)';
  var bl = document.getElementById('fin-ov-buiten-label'); if(bl) bl.textContent = 'Training buiten – '+btLabel+' (€)';
  document.getElementById('fin-ov-haven').value = r.haven.toFixed(2);
  document.getElementById('fin-ov-buiten').value = r.buiten.toFixed(2);
  document.getElementById('fin-ov-rib').value = r.ribGebruik.toFixed(2);
  document.getElementById('fin-override-modal').classList.remove('hidden');
}

function closeFINModal(e) {
  if (!e || e.target === document.getElementById('fin-override-modal'))
    document.getElementById('fin-override-modal').classList.add('hidden');
}

function saveFINOverride() {
  var act = DB.activities.find(a => a.id === finOverrideActId);
  if (!act) return;
  var stdR = getRatesForAct(act);
  act.rateOverride = {
    haven: parseFloat(document.getElementById('fin-ov-haven').value) || stdR.haven,
    buiten: parseFloat(document.getElementById('fin-ov-buiten').value) || stdR.buiten,
    ribGebruik: parseFloat(document.getElementById('fin-ov-rib').value) || stdR.ribGebruik,
  };
  closeFINModal();
  renderFinancial();
  bewaar();
}

function resetFINOverride() {
  var act = DB.activities.find(a => a.id === finOverrideActId);
  if (act) delete act.rateOverride;
  closeFINModal();
  renderFinancial();
  bewaar();
}

// Apply sortable to tables after render
function applySortable() {
  makeSortable('users-table-el', [
    {i:0,t:'str'},{i:1,t:'str'},{i:2,t:'str'},{i:3,t:'str'},{i:4,t:'str'},{i:5,t:'str'}
  ]);
  makeSortable('teams-table-el', [
    {i:1,t:'str'},{i:2,t:'str'},{i:3,t:'num'},{i:4,t:'str'}
  ]);
  makeSortable('act-table-el', [
    {i:0,t:'str'},{i:1,t:'str'},{i:2,t:'str'},{i:3,t:'str'},{i:4,t:'str'},{i:5,t:'str'},{i:6,t:'str'},{i:7,t:'num'},{i:8,t:'num'},{i:9,t:'num'}
  ]);
}
