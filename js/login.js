// ======= LOGIN =======
// Inloggen met e-mailadres en een eenmalige code of inloglink (Supabase Auth).
// Alleen wie een uitnodiging heeft gehad, kan inloggen.

function toonLoginStap(stap) {
  document.getElementById('login-stap-email').classList.toggle('hidden', stap !== 'email');
  document.getElementById('login-stap-code').classList.toggle('hidden', stap !== 'code');
  document.getElementById('login-stap-laden').classList.toggle('hidden', stap !== 'laden');
}

function toonLoginFout(tekst) {
  var el = document.getElementById('login-error');
  el.textContent = tekst;
  el.classList.toggle('hidden', !tekst);
}

async function vraagCodeAan() {
  var email = document.getElementById('login-email').value.trim().toLowerCase();
  toonLoginFout('');
  if (!email || email.indexOf('@') < 1) { toonLoginFout('Vul een geldig e-mailadres in.'); return; }
  var knop = document.getElementById('login-knop-code');
  knop.disabled = true;
  var res = await sb.auth.signInWithOtp({
    email: email,
    options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + window.location.pathname }
  });
  knop.disabled = false;
  if (res.error) {
    toonLoginFout(res.error.message.indexOf('not allowed') >= 0 || res.error.message.indexOf('Signups') >= 0
      ? 'Dit e-mailadres is (nog) niet uitgenodigd. Neem contact op met de jeugdcommissie.'
      : 'Versturen lukte niet: ' + res.error.message);
    return;
  }
  document.getElementById('login-code-email').textContent = email;
  toonLoginStap('code');
}

async function controleerCode() {
  var email = document.getElementById('login-email').value.trim().toLowerCase();
  var code = document.getElementById('login-code').value.replace(/\s/g, '');
  toonLoginFout('');
  if (!code) { toonLoginFout('Vul de code uit de e-mail in.'); return; }
  var res = await sb.auth.verifyOtp({ email: email, token: code, type: 'email' });
  if (res.error) { toonLoginFout('Deze code klopt niet of is verlopen. Vraag een nieuwe code aan.'); return; }
  // startNaInloggen wordt aangeroepen via onAuthStateChange
}

var _bezigMetStarten = false;
async function startNaInloggen() {
  if (_bezigMetStarten || CU) return;
  _bezigMetStarten = true;
  toonLoginStap('laden');
  try {
    await laadGegevens();
    var mijnId = await sb.rpc('mijn_profiel_id');
    var u = DB.users.find(function (x) { return x._uuid === mijnId.data; });
    if (!u) {
      await sb.auth.signOut();
      toonLoginStap('email');
      document.getElementById('inactive-msg').classList.remove('hidden');
      return;
    }
    CU = u;
    CU_ACTIVE_ROLE = u.role; // start met de hoofdrol
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('main-screen').style.display = 'flex';
    document.getElementById('topbar-user').textContent = u.name;
    updateTopbarRole();
    buildNav();
    // Materiaalbeheerder: primaire tab is Ribs & Trailers
    if (isMaterialbeheerder(CU)) showPage('ribs');
    else showPage('kalender');
  } catch (e) {
    console.error(e);
    toonLoginStap('email');
    toonLoginFout('Gegevens laden mislukt: ' + e.message);
  } finally {
    _bezigMetStarten = false;
  }
}

// Oude naam uit de mockup blijft werken
function doLogin() { vraagCodeAan(); }

async function doLogout() {
  await sb.auth.signOut();
  CU = null;
  CU_ACTIVE_ROLE = null;
  document.getElementById('main-screen').style.display = 'none';
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('login-code').value = '';
  toonLoginStap('email');
}

document.getElementById('login-email').addEventListener('keydown', function (e) { if (e.key === 'Enter') vraagCodeAan(); });
document.getElementById('login-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') controleerCode(); });

