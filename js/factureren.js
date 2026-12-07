// ======= FACTUREREN =======
var facSelectedMonths = new Set();

function initFactureren() {
  buildTeamSel('fac-team-sel', true);
  // Export knoppen zichtbaar voor TM, BA, TC, JC
  var facExpBtns = document.getElementById('fac-export-btns');
  if (facExpBtns) facExpBtns.style.display = (isTM(CU)||isBasisAdmin(CU)||isTC(CU)||isJC(CU)) ? 'flex' : 'none';
  // UC12: TM sees only managed teams in factureren selector
  if (isTM(CU) && !isBasisAdmin(CU) && !isTC(CU) && !isJC(CU)) {
    var facSel2 = document.getElementById('fac-team-sel');
    var tmTeams3 = DB.teams.filter(t=>(CU.managedTeams||[]).includes(t.id));
    if (facSel2 && tmTeams3.length) {
      facSel2.innerHTML = tmTeams3.map(t=>`<option value="${t.id}">${t.name}</option>`).join('');
      facSel2.value = tmTeams3[0].id;
    }
  }
  buildFacMonthBar();
  renderFactureren();
}

function buildFacMonthBar() {
  var today = new Date();
  var bar = document.getElementById('fac-month-bar');
  var months = [];
  for (var i = 1; i <= 12; i++) {
    var d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    months.push({ year: d.getFullYear(), month: d.getMonth(), label: MONTHS[d.getMonth()] + ' ' + d.getFullYear() });
  }
  // Default: select last month
  if (facSelectedMonths.size === 0 && months.length > 0) {
    facSelectedMonths.add(months[0].year + '-' + months[0].month);
  }
  bar.innerHTML = months.map(m => {
    var key = m.year + '-' + m.month;
    var sel = facSelectedMonths.has(key);
    return `<div class="fac-month-chip${sel?' selected':''}" onclick="toggleFacMonth('${key}','${m.label}')" data-key="${key}">${m.label}</div>`;
  }).join('');
}

function toggleFacMonth(key) {
  if (facSelectedMonths.has(key)) {
    if (facSelectedMonths.size > 1) facSelectedMonths.delete(key);
  } else {
    facSelectedMonths.add(key);
  }
  buildFacMonthBar();
  renderFactureren();
}

function renderFactureren() {
  var sel = document.getElementById('fac-team-sel');
  var teamFilter = sel ? sel.value : 'all';
  var teamsToShow = teamFilter === 'all'
    ? teamsVisibleFor(CU)
    : teamsVisibleFor(CU).filter(t => t.id == teamFilter);
  if (isTM(CU) && !isBasisAdmin(CU) && !isJC(CU)) {
    teamsToShow = teamsToShow.filter(t => (CU.managedTeams||[]).includes(t.id));
  }

  // Gather all selected month ranges
  var periods = Array.from(facSelectedMonths).map(key => {
    var parts = key.split('-');
    var y = parseInt(parts[0]), m = parseInt(parts[1]);
    var start = y + '-' + String(m+1).padStart(2,'0') + '-01';
    var end = y + '-' + String(m+1).padStart(2,'0') + '-' + new Date(y, m+1, 0).getDate().toString().padStart(2,'0');
    return { year: y, month: m, start, end };
  }).sort((a,b) => b.start.localeCompare(a.start)); // newest first

  var output = document.getElementById('fac-output');
  if (!output) return;

  var allActs = [];
  teamsToShow.forEach(team => {
    periods.forEach(p => {
      DB.activities.filter(a => a.team === team.id && a.startDate >= p.start && a.startDate <= p.end)
        .forEach(a => { if (!allActs.find(x=>x.id===a.id)) allActs.push(a); });
    });
  });
  allActs.sort((a,b) => b.startDate.localeCompare(a.startDate));

  if (allActs.length === 0) {
    output.innerHTML = '<div class="card" style="color:var(--gray-500);padding:20px;text-align:center">Geen activiteiten gevonden voor de geselecteerde periode en team(s).</div>';
    return;
  }

  // Build per team table
  var tablesHtml = '';
  teamsToShow.forEach(team => {
    var teamActs = allActs.filter(a => a.team === team.id).sort((a,b) => b.startDate.localeCompare(a.startDate));
    if (teamActs.length === 0) return;

    // Collect members who were in this team on ANY activity date in the selected period.
    var facMemberIds = new Set();
    teamActs.forEach(function(act) {
      DB.users.forEach(function(u) {
        if ((u.role==='Teamlid'||(u.extraRoles||[]).includes('Teamlid')) &&
            u.status==='actief' &&
            userWasInTeamOn(u, team.id, act.startDate)) {
          facMemberIds.add(u.id);
        }
      });
    });
    var members = DB.users.filter(u => facMemberIds.has(u.id))
                          .sort((a,b) => a.name.localeCompare(b.name, 'nl'));
    // Voeg gast-teamleden toe voor dit team in deze periode
    var facGuestIds = new Set();
    teamActs.forEach(function(act) {
      (act.guestMembers||[]).forEach(function(uid) {
        if (!facMemberIds.has(uid)) facGuestIds.add(uid);
      });
    });
    var facGuestMembers = DB.users.filter(u => facGuestIds.has(u.id))
                                  .sort((a,b) => a.name.localeCompare(b.name,'nl'))
                                  .map(u => ({...u, _isGuest: true}));
    var members = members.concat(facGuestMembers);
    var cc = teamColorBg(team.id);
    var tcc = getTeamTextColor(team.id);

    tablesHtml += `<div class="card" style="margin-bottom:20px;overflow:visible" id="fac-table-${team.id}">`;
    tablesHtml += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <span style="font-weight:600;font-size:15px">${team.name}</span>
      <span style="background:${cc};color:${tcc};padding:2px 8px;border-radius:10px;font-size:11px">${team.bootType==='tweemans'?'⛵⛵ Tweemans':'⛵ Éénmans'}</span>
    </div>`;
    tablesHtml += '<div class="fin-matrix"><table class="fin-table" id="fac-tbl-' + team.id + '">';
    tablesHtml += '<thead><tr><th class="act-col" style="text-align:left">Activiteit</th><th>Datum</th><th>Type</th><th>Locatie</th><th>Trainer</th>';
    members.forEach(m => {
      var lid = m.lidNummer ? '<br><span style="font-size:10px;opacity:0.8">'+(m.lidType==='jeugd'?'J':'')+m.lidNummer+'</span>' : '';
      var guestTag = m._isGuest ? '<br><span style="font-size:9px;background:var(--amber-light);color:var(--amber);padding:1px 5px;border-radius:8px">gast</span>' : '';
      tablesHtml += '<th>'+m.name+lid+guestTag+'</th>';
    });
    tablesHtml += '<th style="text-align:right">Totaal</th></tr></thead><tbody>';

    var memberTotals = {};
    members.forEach(m => memberTotals[m.id] = 0);
    var grandTotal = 0;

    teamActs.forEach((act, ai) => {
      var dateDisp = new Date(act.startDate+'T00:00:00').toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'});
      if (act.endDate) dateDisp += ' – '+new Date(act.endDate+'T00:00:00').toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
      var typeIcon = act.type==='wedstrijd'?'🏁':'⛵';
      var rowTotal = 0;

      tablesHtml += `<tr style="background:${ai%2===0?'#fff':'#f8f9fa'}">`;
      tablesHtml += `<td>${act.name}${act.ribTonnetjes?'<span style="margin-left:4px;font-size:10px;background:var(--amber-light);color:var(--amber);padding:1px 5px;border-radius:8px">tonnetjesboot</span>':''}${act.geenVerrekening?'<span style="margin-left:4px;font-size:10px;background:#ffe8cc;color:#b45309;padding:1px 5px;border-radius:8px;font-weight:600">Geen verrekening</span>':''}</td>`;
      tablesHtml += `<td style="font-size:11px;white-space:nowrap">${dateDisp}</td>`;
      tablesHtml += `<td>${typeIcon}</td>`;
      tablesHtml += `<td style="font-size:11px">${act.loc||'WSVW'}</td>`;
      tablesHtml += `<td style="font-size:11px">${(act.trainers||[]).map(tid=>(DB.users.find(u=>u.id===tid)||{name:'?'}).name).join(', ')||'—'}</td>`;

      members.forEach(m => {
        var isGuestForAct = m._isGuest && (act.guestMembers||[]).includes(m.id);
        var amt = isGuestForAct ? calcAmount(act, m.id) : (m._isGuest ? 0 : calcAmount(act, m.id));
        memberTotals[m.id] = (memberTotals[m.id]||0) + amt;
        rowTotal += amt;
        var guestMark = (m._isGuest && isGuestForAct) ? '<span title="gast" style="font-size:9px;opacity:0.6"> g</span>' : '';
        tablesHtml += '<td class="amt '+(amt>0?'positive':'zero')+'">'+(amt>0?fmtEur(amt):'–')+guestMark+'</td>';
      });

      grandTotal += rowTotal;
      tablesHtml += `<td class="amt" style="font-weight:600">${rowTotal>0?fmtEur(rowTotal):'–'}</td></tr>`;
    });

    // Totaal row
    tablesHtml += '<tr class="total-row"><td colspan="5"><strong>Totaal geselecteerde periode</strong></td>';
    members.forEach(m => { tablesHtml += `<td class="amt positive" style="font-weight:600">${fmtEur(memberTotals[m.id])}</td>`; });
    tablesHtml += `<td class="amt positive" style="font-weight:600">${fmtEur(grandTotal)}</td>`;
    tablesHtml += '</tr></tbody></table></div>';
    tablesHtml += `<div class="fac-export-btns">
      <button class="btn-pdf" onclick="exportFacPDF(${team.id})">⬇ Exporteer PDF</button>
      <button class="btn-xlsx" onclick="exportFacXLSX(${team.id})">⬇ Exporteer Excel</button>
    </div></div>`;
  });

  output.innerHTML = tablesHtml;
}

function getFacFilename(teamId, ext) {
  var team = DB.teams.find(t => t.id === teamId) || {name:'Team'};
  var sortedMonths = Array.from(facSelectedMonths).sort();
  var firstKey = sortedMonths[0].split('-');
  var lastKey = sortedMonths[sortedMonths.length-1].split('-');
  var from = String(parseInt(firstKey[1])+1).padStart(2,'0') + '-' + String(firstKey[0]).slice(2);
  var to = String(parseInt(lastKey[1])+1).padStart(2,'0') + '-' + String(lastKey[0]).slice(2);
  var range = sortedMonths.length === 1 ? from : from + 'tm' + to;
  var name = team.name.replace(/\s+/g, '_') + '_' + range + '_' + CU.name.replace(/\s+/g, '_');
  return name + '.' + ext;
}

function exportFacXlsx() {
  var sel = document.getElementById('fac-team-sel');
  var teamFilter = sel ? sel.value : 'all';
  var teamsToExport = teamFilter === 'all' ? teamsVisibleFor(CU) : teamsVisibleFor(CU).filter(t=>t.id==teamFilter);
  if (!teamsToExport.length) { alert('Geen teams geselecteerd.'); return; }
  // Export eerste team via bestaande functie; meerdere teams: loop
  teamsToExport.forEach(t => exportFacXLSX(t.id));
}

function exportFacPdf() {
  var sel = document.getElementById('fac-team-sel');
  var teamFilter = sel ? sel.value : 'all';
  var teamsToExport = teamFilter === 'all' ? teamsVisibleFor(CU) : teamsVisibleFor(CU).filter(t=>t.id==teamFilter);
  if (!teamsToExport.length) { alert('Geen teams geselecteerd.'); return; }
  teamsToExport.forEach(t => exportFacPDF(t.id));
}

function exportFacPDF(teamId) {
  var tbl = document.getElementById('fac-tbl-' + teamId);
  if (!tbl) return;
  var team = DB.teams.find(t => t.id === teamId)||{name:''};
  var filename = getFacFilename(teamId, 'pdf');
  var win = window.open('', '_blank');
  var style = '<style>body{font-family:Arial,sans-serif;font-size:12px}table{border-collapse:collapse;width:100%}th{background:#003366;color:#fff;padding:6px 8px;text-align:left;font-size:11px}td{padding:5px 8px;border:1px solid #ddd;font-size:11px}tr:nth-child(even)td{background:#f9f9f9}.total-row td{background:#e6eef7;font-weight:700}.amt{text-align:right}.positive{color:#2f9e44}.zero{color:#868e96}h2{color:#003366}</style>';
  win.document.write('<html><head><title>' + filename + '</title>' + style + '</head><body>');
  win.document.write('<h2>WV Wolphaartsdijk – Facturatie overzicht</h2>');
  win.document.write('<p><strong>Team:</strong> ' + team.name + ' &nbsp;|&nbsp; <strong>Periode:</strong> ' + Array.from(facSelectedMonths).map(k=>{var p=k.split('-');return MONTHS[parseInt(p[1])]+' '+p[0];}).join(', ') + '</p>');
  win.document.write('<p><strong>Gegenereerd door:</strong> ' + CU.name + ' &nbsp;|&nbsp; <strong>Datum:</strong> ' + new Date().toLocaleDateString('nl-NL') + '</p><br>');
  win.document.write(tbl.outerHTML);
  win.document.write('</body></html>');
  win.document.close();
  win.print();
}

function exportFacXLSX(teamId) {
  var tbl = document.getElementById('fac-tbl-' + teamId);
  if (!tbl) return;
  var filename = getFacFilename(teamId, 'xlsx');
  var team = DB.teams.find(t => t.id === teamId) || {name: ''};

  if (typeof XLSX === 'undefined') {
    showConfirm('Bibliotheek laden', 'De Excel-bibliotheek wordt nog geladen. Probeer het over enkele seconden opnieuw.', 'OK', null, false);
    return;
  }

  // Build data matrix from table
  var data = [];

  // Meta rows
  data.push(['WV Wolphaartsdijk – Facturatie overzicht']);
  data.push(['Team: ' + team.name]);
  var periodeLabel = Array.from(facSelectedMonths).sort().map(k => {
    var p = k.split('-'); return MONTHS[parseInt(p[1])] + ' ' + p[0];
  }).join(', ');
  data.push(['Periode: ' + periodeLabel]);
  data.push(['Gegenereerd door: ' + CU.name + '   Datum: ' + new Date().toLocaleDateString('nl-NL')]);
  data.push([]); // empty row

  // Header row: clean text from th elements (strip HTML/newlines)
  var headers = Array.from(tbl.querySelectorAll('thead th')).map(th => th.innerText.replace(/\n/g, ' ').trim());
  data.push(headers);

  // Data rows
  tbl.querySelectorAll('tbody tr').forEach(tr => {
    var cells = Array.from(tr.querySelectorAll('td')).map(td => {
      var txt = td.innerText.trim();
      // Convert currency strings to numbers
      var clean = txt.replace(/€\s*/g, '').replace(',', '.').trim();
      if (clean !== '–' && clean !== '' && !isNaN(parseFloat(clean)) && clean !== txt.replace(/€\s*/g,'').trim().slice(0,1).match(/[a-zA-Z]/)) {
        var num = parseFloat(clean);
        return isNaN(num) ? txt : num;
      }
      return txt === '–' ? '' : txt;
    });
    data.push(cells);
  });

  // Create workbook
  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(data);

  // Column widths
  var colWidths = headers.map((h, i) => ({ wch: Math.max(h.length, i < 4 ? 20 : 12) }));
  ws['!cols'] = colWidths;

  // Style header row (row index 5, 0-based)
  var hdrRowIdx = 5;
  headers.forEach((h, ci) => {
    var cellRef = XLSX.utils.encode_cell({r: hdrRowIdx, c: ci});
    if (!ws[cellRef]) return;
    ws[cellRef].s = { font: {bold: true, color: {rgb: 'FFFFFF'}}, fill: {fgColor: {rgb: '003366'}}, alignment: {horizontal: 'center'} };
  });

  XLSX.utils.book_append_sheet(wb, ws, team.name.slice(0, 31));
  XLSX.writeFile(wb, filename);
}
