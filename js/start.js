// ======= START =======
// Dit bestand wordt als laatste geladen, zodat alle onderdelen klaarstaan.
// Ingelogd via code, via de link in de mail, of nog ingelogd van een vorige keer
sb.auth.onAuthStateChange(function (event, session) {
  if (session && !CU) setTimeout(startNaInloggen, 0);
});
