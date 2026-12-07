// ======= SORTABLE TABLES =======
var _sortState = {};
function sortTable(tableId, colIndex, type) {
  var key = tableId + '_' + colIndex;
  var asc = _sortState[key] !== true;
  _sortState[key] = asc;
  var table = document.getElementById(tableId);
  if (!table) return;
  var tbody = table.querySelector('tbody');
  var rows = Array.from(tbody.querySelectorAll('tr'));
  rows.sort((a, b) => {
    var av = (a.cells[colIndex]||{}).innerText || '';
    var bv = (b.cells[colIndex]||{}).innerText || '';
    if (type === 'num') {
      av = parseFloat(av.replace(/[^0-9,.-]/g,'').replace(',','.')) || 0;
      bv = parseFloat(bv.replace(/[^0-9,.-]/g,'').replace(',','.')) || 0;
      return asc ? av - bv : bv - av;
    }
    return asc ? av.localeCompare(bv,'nl') : bv.localeCompare(av,'nl');
  });
  rows.forEach(r => tbody.appendChild(r));
  // Update sort icons: reset all, set active one
  table.querySelectorAll('th.sortable .sort-icon').forEach(ic => { ic.textContent = '⇅'; ic.classList.remove('active'); });
  var th = table.querySelectorAll('th')[colIndex];
  if (th) { var ic = th.querySelector('.sort-icon'); if(ic){ic.textContent = asc?'▲':'▼'; ic.classList.add('active');} }
}

function makeSortable(tableId, cols) {
  var table = document.getElementById(tableId);
  if (!table) return;
  var ths = table.querySelectorAll('th');
  cols.forEach(c => {
    var th = ths[c.i];
    if (!th) return;
    th.classList.add('sortable');
    if (!th.querySelector('.sort-icon')) {
      th.innerHTML += '<span class="sort-icon">⇅</span>';
    }
    th.onclick = () => sortTable(tableId, c.i, c.t||'str');
  });
}
