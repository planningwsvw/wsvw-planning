// ======= LOGIN =======
// Twee manieren van inloggen (Supabase Auth), op hetzelfde beginscherm:
//  1. e-mailadres + wachtwoord
//  2. e-mailadres + eenmalige code per mail
// Alleen wie door de beheerder is toegevoegd, kan inloggen.

// Welke manier staat voorop? Zet dit op 'code' zodra het mailen werkt.
var LOGIN_STANDAARD = 'wachtwoord';
var loginManier = LOGIN_STANDAARD;

// Voegt het wachtwoordveld en de knoppen toe aan het bestaande inlogscherm.
function bouwWachtwoordLogin() {
  var email = document.getElementById('login-email');
  var knopCode = document.getElementById('login-knop-code');
  email.setAttribute('autocomplete', 'username');

  var ww = document.createElement('input');
  ww.type = 'password';
  ww.id = 'login-wachtwoord';
  ww.className = email.className;
  ww.style.cssText = email.style.cssText;
  ww.style.marginTop = '10px';
  ww.placeholder = 'Wachtwoord';
  ww.setAttribute('aria-label', 'Wachtwoord');
  ww.setAttribute('autocomplete', 'current-password');
  ww.addEventListener('keydown', function (e) { if (e.key === 'Enter') logInMetWachtwoord(); });
  email.insertAdjacentElement('afterend', ww);

  var knop = document.createElement('button');
  knop.type = 'button';
  knop.id = 'login-knop-wachtwoord';
  knop.className = knopCode.className;
  knop.style.cssText = knopCode.style.cssText;
  knop.textContent = 'Inloggen';
  knop.addEventListener('click', logInMetWachtwoord);
  knopCode.insertAdjacentElement('beforebegin', knop);

  var wissel = document.createElement('button');
  wissel.type = 'button';
  wissel.id = 'login-wissel';
  wissel.style.cssText = 'display:block;margin:14px auto 0;background:none;border:0;padding:4px;color:inherit;font:inherit;text-decoration:underline;cursor:pointer';
  wissel.addEventListener('click', function () {
    kiesLoginManier(loginManier === 'wachtwoord' ? 'code' : 'wachtwoord');
  });
  knopCode.insertAdjacentElement('afterend', wissel);

  kiesLoginManier(LOGIN_STANDAARD);
}

function kiesLoginManier(manier) {
  loginManier = manier;
  var metWw = manier === 'wachtwoord';
  document.getElementById('login-wachtwoord').style.display = metWw ? '' : 'none';
  document.getElementById('login-knop-wachtwoord').style.display = metWw ? '' : 'none';
  document.getElementById('login-knop-code').style.display = metWw ? 'none' : '';
  document.getElementById('login-wissel').textContent = metWw ? 'Liever een code per e-mail' : 'Inloggen met wachtwoord';
  toonLoginFout('');
}

async function logInMetWachtwoord() {
  var email = document.getElementById('login-email').value.trim().toLowerCase();
  var veld = document.getElementById('login-wachtwoord');
  toonLoginFout('');
  document.getElementById('inactive-msg').classList.add('hidden');
  if (!email || email.indexOf('@') < 1) { toonLoginFout('Vul een geldig e-mailadres in.'); return; }
  if (!veld.value) { toonLoginFout('Vul je wachtwoord in.'); return; }
  var knop = document.getElementById('login-knop-wachtwoord');
  if (knop.disabled) return;
  knop.disabled = true;
  try {
    var res = await sb.auth.signInWithPassword({ email: email, password: veld.value });
    if (res.error) {
      toonLoginFout(res.error.code === 'invalid_credentials' || /invalid login/i.test(res.error.message)
        ? 'E-mailadres of wachtwoord klopt niet.'
        : 'Inloggen lukte niet: ' + res.error.message);
      return;
    }
    veld.value = '';
    // startNaInloggen wordt aangeroepen via onAuthStateChange
  } finally {
    knop.disabled = false;
  }
}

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
function doLogin() { if (loginManier === 'wachtwoord') logInMetWachtwoord(); else vraagCodeAan(); }

async function doLogout() {
  await sb.auth.signOut();
  CU = null;
  CU_ACTIVE_ROLE = null;
  document.getElementById('main-screen').style.display = 'none';
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('login-code').value = '';
  document.getElementById('login-wachtwoord').value = '';
  toonLoginStap('email');
}

document.getElementById('login-email').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
document.getElementById('login-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') controleerCode(); });
bouwWachtwoordLogin();
