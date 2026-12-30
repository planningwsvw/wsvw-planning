// ======= EXCEL IMPORT / TEMPLATE =======
function downloadActTemplate() {
  if (typeof XLSX === 'undefined') {
    showConfirm('Wacht even', 'Excel bibliotheek wordt geladen. Probeer opnieuw.', 'OK', null, false);
    return;
  }
  var wb = XLSX.utils.book_new();
  var headers = ['Datum','Team','Type','Activiteit','Van','Tot','Locatie','Trainer nodig (ja/nee)','Geen verrekening (ja/nee)','Rib als tonnetjesboot (ja/nee)','Rib type (zonder_trailer/met_trailer)'];
  var example = ['2026-06-15','Splash A','training','Zaterdagtraining','10:00','12:00','WSVW','ja','nee','nee','zonder_trailer'];
  var ws = XLSX.utils.aoa_to_sheet([headers, example]);
  // Column widths
  ws['!cols'] = headers.map((h,i) => ({wch: i===3?25:i===0?12:14}));
  // Data validation for Type column (C = index 2)
  ws['!dataValidations'] = [{
    sqref: 'C2:C1000',
    type: 'list',
    formula1: '"training,wedstrijd"',
    showDropDown: false
  }];
  XLSX.utils.book_append_sheet(wb, ws, 'Activiteiten');
  XLSX.writeFile(wb, 'WSVW_Activiteiten_Template.xlsx');
}

function importActExcel(input) {
  var file = input.files[0];
  if (!file) return;
  if (typeof XLSX === 'undefined') {
    showConfirm('Fout', 'Excel bibliotheek niet geladen.', 'OK', null, false);
    return;
  }
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var wb = XLSX.read(e.target.result, {type:'binary', cellDates:true});
      var ws = wb.Sheets[wb.SheetNames[0]];
      var rows = XLSX.utils.sheet_to_json(ws, {defval:'', raw:false});
      var added = 0, errors = [];
      rows.forEach((row, idx) => {
        // Normalise column names (case-insensitive, trim)
        var r = {};
        Object.keys(row).forEach(k => r[k.trim().toLowerCase()] = String(row[k]).trim());
        var datum = r['datum'] || r['date'] || '';
        var teamName = r['team'] || '';
        var type = (r['type']||'').toLowerCase().trim();
        var naam = r['activiteit'] || r['name'] || r['naam'] || '';
        var van = r['van'] || r['start'] || '10:00';
        var tot = r['tot'] || r['end'] || '12:00';
        var loc = r['locatie'] || r['location'] || 'WSVW';
        var trainer = r['trainer'] || '';

        if (!datum || !naam) { errors.push('Rij ' + (idx+2) + ': datum en activiteit zijn verplicht'); return; }

        // Parse date: accept YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY
        var dateStr = '';
        var dm = datum.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (dm) { dateStr = dm[1]+'-'+dm[2].padStart(2,'0')+'-'+dm[3].padStart(2,'0'); }
        else {
          var dm2 = datum.match(/^(\d{1,2})[\-\/](\d{1,2})[\-\/](\d{4})$/);
          if (dm2) dateStr = dm2[3]+'-'+dm2[2].padStart(2,'0')+'-'+dm2[1].padStart(2,'0');
          else { errors.push('Rij ' + (idx+2) + ': datum formaat niet herkend: ' + datum); return; }
        }

        // Find team by name (case-insensitive)
        var team = DB.teams.find(t => t.name.toLowerCase() === teamName.toLowerCase());
        if (!team) { errors.push('Rij ' + (idx+2) + ': team niet gevonden: ' + teamName); return; }

        // Validate type
        var actType = (type === 'wedstrijd') ? 'wedstrijd' : 'training';

        // Normalise times
        var cleanTime = (t) => { if(!t||t==='nan') return '10:00'; var m=t.match(/^(\d{1,2}):(\d{2})/); return m?m[1].padStart(2,'0')+':'+m[2]:'10:00'; };
        van = cleanTime(van); tot = cleanTime(tot);

        DB.activities.push({
          id: DB.nextId.activities++,
          team: team.id, type: actType, name: naam,
          startDate: dateStr, endDate: '',
          startTime: van, endTime: tot,
          loc: loc||'WSVW', ribHeen:'', ribTerug:'',
          trainer: trainer, ribTonnetjes: false,
          geenVerrekening: false, attendance: {}
        });
        added++;
      });

      input.value = '';
      renderActivities();
      renderCalendar();
      bewaar();
      var msg = added + ' activiteiten geïmporteerd.';
      if (errors.length) msg += '\n\nWaarschuwingen:\n' + errors.slice(0,5).join('\n') + (errors.length>5?' (+' + (errors.length-5) + ' meer)':'');
      showConfirm('Import voltooid', msg, 'OK', null, false);
    } catch(err) {
      input.value = '';
      showConfirm('Importfout', 'Kan bestand niet lezen: ' + err.message, 'OK', null, false);
    }
  };
  reader.readAsBinaryString(file);
}
