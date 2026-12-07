const MONTHS = ['Januari','Februari','Maart','April','Mei','Juni','Juli','Augustus','September','Oktober','November','December'];
const DAYS = ['Ma','Di','Wo','Do','Vr','Za','Zo'];
const TEAM_COLORS = ['tc0','tc1','tc2','tc3','tc4','tc5'];
const TEAM_COLORS_HEX_BG = ['#dbe4ff','#d3f9d8','#ffe3e3','#e5dbff','#fff3bf','#c5f6fa'];

// Alle gegevens komen uit Supabase (zie js/gegevens.js). De structuur is gelijk
// gebleven aan de mockup, zodat de rest van de code ongewijzigd werkt.
var DB = {
  teams: [], users: [], activities: [], nextId: {users: 1, activities: 1, teams: 1},
  ribs: [], ribAssignments: [], nextRibId: 1, mbActivities: [], nextMbActId: 1,
  trainerAvailability: {}, trainerLastSeen: {},
  rates: { eenmansHaven: 0, eenmansBuiten: 0, tweemansHaven: 0, tweemansBuiten: 0, ribGebruik: 0 },
  rateHistory: []
};

var CU = null; // currentUser
var CU_ACTIVE_ROLE = null; // actieve gebruikersrol (kan afwijken van CU.role)
var _today = new Date();
var calYear = _today.getFullYear(), calMonth = _today.getMonth(); // always start at current month
var pickerYear = 2026;
var currentActId = null;
var editUserId = null;
var editTeamId = null;
