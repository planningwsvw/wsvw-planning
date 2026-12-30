// ======= GEBRUIKERS EXCEL TEMPLATE + IMPORT =======
function downloadUserTemplate() {
  if (typeof XLSX === 'undefined') {
    showConfirm('Wacht even', 'Excel bibliotheek wordt geladen. Probeer opnieuw.', 'OK', null, false);
    return;
  }
  var headers = [
    'Naam',
    'E-mailadres',
    'Primaire rol',
    'Extra rollen (kommagescheiden)',
    'Team (primair)',
    'Trainer kwalificatie',
    'Type lidmaatschap',
    'Lidmaatschapsnummer',
    'Contactpersoon verplicht (ja/nee)',
    'Naam contactpersoon',
    'Telefoonnummer contactpersoon'
  ];
  var example1 = [
    'Piet Janssen', 'piet.janssen@wsvw.com',
    'Teamlid', '', 'Splash A',
    '', 'jeugd', '1234',
    'ja', 'Jan Janssen', '06-12345678'
  ];
  var example2 = [
    'Lisa Trainer', 'lisa.trainer@wsvw.com',
    'Trainer', 'Teamlid', 'Optimist A',
    'niveau3', 'geen', '',
    'nee', '', ''
  ];
  var example3 = [
    'Sandra Ouder', 'sandra.ouder@wsvw.com',
    'Ouder', '', '',
    '', 'ouder', '5678',
    'nee', '', ''
  ];
  var notes = [
    '* Primaire rol: Teamlid | Ouder | Teammanager | Technische commissie | Trainer | Jeugdcommissaris | Basis admin',
    '* Extra rollen: meerdere rollen kommagescheiden, bv. "Teamlid, Ouder"',
    '* Team: exacte teamnaam zoals in de app, leeg laten indien niet van toepassing',
    '* Trainer kwalificatie: niveau2 | niveau3 | niveau4 | leeg',
    '* Type lidmaatschap: jeugd | ouder | geen',
    '* Contactpersoon verplicht: ja | nee'
  ];

  var wb = XLSX.utils.book_new();

  // Sheet 1: Template
  var wsData = [headers, example1, example2, example3, [], ...notes.map(n => [n])];
  var ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!cols'] = [
    {wch:22},{wch:28},{wch:22},{wch:30},{wch:16},
    {wch:20},{wch:20},{wch:20},{wch:28},{wch:24},{wch:28}
  ];
  // Style header row bold (SheetJS CE supports basic cell formatting via s property with xlsx-style; basic col width always works)
  XLSX.utils.book_append_sheet(wb, ws, 'Gebruikers');

  // Sheet 2: Geldige waarden referentie
  var wsRef = XLSX.utils.aoa_to_sheet([
    ['Veld','Geldige waarden'],
    ['Primaire rol','Teamlid, Ouder, Teammanager, Technische commissie, Trainer, Jeugdcommissaris, Basis admin'],
    ['Extra rollen','Combinatie van bovenstaande rollen, kommagescheiden'],
    ['Team (primair)', ...DB.teams.map(t=>t.name).join(', ')].concat()
  ].concat(
    [['Team (primair)', DB.teams.map(t=>t.name).join(', ')]],
    [['Trainer kwalificatie','niveau2, niveau3, niveau4, of leeg laten']],
    [['Type lidmaatschap','jeugd, ouder, geen']],
    [['Contactpersoon verplicht','ja, nee']]
  ).slice(0,8));
  wsRef['!cols'] = [{wch:26},{wch:70}];
  XLSX.utils.book_append_sheet(wb, wsRef, 'Geldige waarden');

  XLSX.writeFile(wb, 'WSVW_Gebruikers_Template.xlsx');
}

// Zoekt een rol op naam, ongeacht hoofdletters; onbekend = leeg
function rolOpNaam(naam) {
  return Object.keys(SCHERM_NAAR_ROL).find(r => r.toLowerCase() === String(naam).trim().toLowerCase()) || '';
}

function importUsersExcel(input) {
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

      var added = 0, skipped = 0, errors = [];

      rows.forEach((row, idx) => {
        // Skip comment rows (start with *)
        var firstVal = String(Object.values(row)[0]||'').trim();
        if (!firstVal || firstVal.startsWith('*')) return;

        // Normalise keys
        var r = {};
        Object.keys(row).forEach(k => r[k.trim().toLowerCase()] = String(row[k]).trim());

        var naam     = r['naam'] || r['name'] || '';
        var email    = r['e-mailadres'] || r['email'] || r['e-mail'] || '';
        var role     = r['primaire rol'] || r['rol'] || r['role'] || '';
        var extraStr = r['extra rollen (kommagescheiden)'] || r['extra rollen'] || r['extra roles'] || '';
        var teamName = r['team (primair)'] || r['team'] || '';
        var kwal     = (r['trainer kwalificatie'] || r['kwalificatie'] || '').toLowerCase().trim();
        var lidType  = (r['type lidmaatschap'] || r['lid type'] || '').toLowerCase().trim();
        var lidNr    = r['lidmaatschapsnummer'] || r['lidnummer'] || '';
        var reqCont  = (r['contactpersoon verplicht (ja/nee)'] || r['contactpersoon verplicht'] || 'nee').toLowerCase() === 'ja';
        var contact  = r['naam contactpersoon'] || r['contactpersoon'] || '';
        var phone    = r['telefoonnummer contactpersoon'] || r['telefoon'] || '';

        if (!naam || !email) { errors.push('Rij ' + (idx+2) + ': naam en e-mailadres zijn verplicht'); return; }
        if (!role)           { errors.push('Rij ' + (idx+2) + ': primaire rol is verplicht'); return; }
        role = rolOpNaam(role);
        if (!role) { errors.push('Rij ' + (idx+2) + ': onbekende primaire rol'); return; }
        if (role === 'Basis admin' && !isBasisAdmin(CU)) { errors.push('Rij ' + (idx+2) + ': alleen een basis admin kan een basis admin toevoegen'); return; }

        // Check for duplicate email
        if (DB.users.find(u => u.email.toLowerCase() === email.toLowerCase())) {
          skipped++;
          errors.push('Rij ' + (idx+2) + ': e-mail al in gebruik (' + email + '), overgeslagen');
          return;
        }

        // Resolve team
        var teamObj = teamName ? DB.teams.find(t => t.name.toLowerCase() === teamName.toLowerCase()) : null;
        var teamId  = teamObj ? teamObj.id : null;

        // Extra roles
        var extraRoles = extraStr
          ? extraStr.split(',').map(s => rolOpNaam(s)).filter(s => s && s !== role && (s !== 'Basis admin' || isBasisAdmin(CU)))
          : [];

        // Kwalificatie validatie
        var kwalValid = ['niveau2','niveau3','niveau4'];
        var kwalFinal = kwalValid.includes(kwal) ? kwal : '';

        // Lidmaatschap
        var lidTypeValid = ['jeugd','ouder','geen'];
        var lidTypeFinal = lidTypeValid.includes(lidType) ? lidType : null;
        var lidNrFinal   = lidTypeFinal === 'geen' ? '0000' : (lidNr || '');

        // Uniqueness check jeugdlidnummer
        if (lidTypeFinal === 'jeugd' && lidNrFinal) {
          if (DB.users.find(u => u.lidType === 'jeugd' && u.lidNummer === lidNrFinal)) {
            errors.push('Rij ' + (idx+2) + ': jeugdlidnummer ' + lidNrFinal + ' al in gebruik');
            return;
          }
        }

        DB.users.push({
          id: DB.nextId.users++,
          name: naam, email: email,
          role: role,
          team: teamId,
          extraRoles: extraRoles,
          extraTeams: [],
          contact: reqCont ? contact : '',
          phone: reqCont ? phone : '',
          status: 'actief',
          linked: [],
          managedTeams: [],
          requireContact: reqCont,
          lidType: lidTypeFinal,
          lidNummer: lidNrFinal,
          kwalificatie: kwalFinal || undefined
        });
        added++;
      });

      input.value = '';
      renderUsers();
      bewaar();
      var msg = added + ' gebruiker(s) geïmporteerd.';
      if (skipped) msg += '\n' + skipped + ' overgeslagen (e-mail al in gebruik).';
      if (errors.length) msg += '\n\nMeldingen:\n' + errors.slice(0,8).join('\n') + (errors.length > 8 ? '\n(+' + (errors.length-8) + ' meer)' : '');
      showConfirm('Import voltooid', msg, 'OK', null, false);
    } catch(err) {
      input.value = '';
      showConfirm('Importfout', 'Kan bestand niet lezen: ' + err.message, 'OK', null, false);
    }
  };
  reader.readAsBinaryString(file);
}
