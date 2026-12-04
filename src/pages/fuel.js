/* ===== pages/fuel.js ===== */
/* 加油录入页：结构 + 逻辑都在这个文件里 */
'use strict';

definePage('fuel', {
  html: `
    <style>
      .data-table .fuel-cost {
        color: var(--ink);
        cursor: text;
        min-width: 100px;
        white-space: nowrap;
      }
      .fuel-table input.inline-edit {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid var(--primary);
        border-radius: 4px;
        padding: 2px 6px;
        font-size: inherit;
        color: var(--ink);
        outline: none;
        background: #fff;
        text-align: center;
      }
      .data-table .fuel-date {
        cursor: text;
        white-space: nowrap;
      }
      .data-table .fuel-liters {
        cursor: text;
        white-space: nowrap;
      }
      .data-table .fuel-liters.is-pump {
        color: var(--danger);
      }
      .pump-row {
        display: flex;
        gap: 8px;
      }
      .pump-row input {
        width: 96px;
      }
      .data-table .fuel-note {
        color: var(--ink);
        cursor: text;
        min-width: 120px;
        max-width: 220px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .data-table .fuel-note:empty::before {
        content: '—';
        color: #ccc;
      }
      /* 与趟次录入表一致：每个单元格都有竖向框线 */
      .fuel-table th,
      .fuel-table td {
        border-right: 1px solid #e8edf5;
      }
      /* 加油表格所有列统一居中 */
      .data-table.fuel-table th,
      .data-table.fuel-table td {
        text-align: center;
      }
      .fuel-table th {
        border-right-color: #dde5f1;
      }
    </style>
    <div class="page-head">
      <div>
        <h2>加油录入</h2>
        <p class="sub">加油站和仓库的油都计入实际加油量，一起参与节油计算。</p>
      </div>
      <div class="page-tools"></div>
    </div>

    <form class="entry-card" id="fuelForm">
      <div class="field">
        <label for="fuelDate">日期</label>
        <input type="date" id="fuelDate" required>
      </div>
      <div class="field">
        <label for="fuelDriver">司机</label>
        <select id="fuelDriver" required></select>
      </div>
      <div class="field">
        <label for="fuelPlace">加油地点</label>
        <select id="fuelPlace" required>
          <option value="加油站">加油站</option>
          <option value="仓库">仓库</option>
        </select>
      </div>
      <div class="field">
        <label for="fuelLiters">加油升数（升）</label>
        <input type="number" id="fuelLiters" step="0.01" min="0.01" placeholder="0.00" required>
      </div>
      <div class="field">
        <label for="fuelCost">费用（元）</label>
        <input type="number" id="fuelCost" step="0.01" min="0" placeholder="可不填">
      </div>
      <div class="field">
        <label for="fuelNote">备注</label>
        <input type="text" id="fuelNote" maxlength="60" placeholder="可选">
      </div>
      <div class="field field-submit">
        <button type="submit" class="btn btn-primary">保存加油</button>
      </div>
      <div class="field">
        <label for="fuelPumpLiters">抽油升数（升）</label>
        <div class="pump-row">
          <input type="number" id="fuelPumpLiters" step="0.01" min="0.01" placeholder="0.00">
          <button type="button" class="btn" id="fuelPumpSave">保存抽油</button>
        </div>
      </div>
    </form>

    <div class="table-card">
      <div class="table-head">
        <h3>本月加油记录</h3>
        <span class="table-sum" id="fuelSummary"></span>
      </div>
      <div class="table-scroll">
        <table class="data-table fuel-table">
          <thead>
            <tr>
              <th>日期</th>
              <th>司机</th>
              <th>地点</th>
              <th class="num">升数（升）</th>
              <th>费用</th>
              <th>备注</th>
              <th>更新人</th>
              <th>更新时间</th>
              <th class="op"></th>
            </tr>
          </thead>
          <tbody id="fuelRows"></tbody>
        </table>
      </div>
    </div>
  `,

  init: function () {
    $('fuelForm').addEventListener('submit', saveFuel);
    // 抽油：共用表单里的日期和司机，地点固定仓库
    $('fuelPumpSave').addEventListener('click', savePumpFuel);
    // 选司机 = 只看这个司机的加油；不选 = 当月全部
    $('fuelDriver').addEventListener('change', renderFuel);
    // 双击单元格 → 内联编辑（日期 / 费用 / 备注）
    $('fuelRows').addEventListener('dblclick', function (event) {
      var dateCell = event.target.closest('.fuel-date[data-fuel]');
      if (dateCell) {
        event.preventDefault();
        editFuelDate(dateCell);
        return;
      }
      var noteCell = event.target.closest('.fuel-note[data-fuel]');
      if (noteCell) {
        event.preventDefault();
        editFuelNote(noteCell);
        return;
      }
      var litersCell = event.target.closest('.fuel-liters[data-fuel]');
      if (litersCell) {
        event.preventDefault();
        editFuelLiters(litersCell);
        return;
      }
      var cell = event.target.closest('.fuel-cost[data-fuel]');
      if (!cell) return;
      event.preventDefault();
      editFuelCost(cell);
    });
  },
});

function saveFuel(event) {
  event.preventDefault();
  try {
    var record = addFuel({
      date: $('fuelDate').value,
      driver_id: $('fuelDriver').value,
      place: $('fuelPlace').value,
      liters: $('fuelLiters').value,
      cost: $('fuelCost').value,
      note: $('fuelNote').value,
    });
    ensureMonth(record.date);
    toast('加油记录已保存');
    $('fuelLiters').value = '';
    $('fuelCost').value = '';
    $('fuelNote').value = '';
    renderPage();
    $('fuelLiters').focus();
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* 保存抽油：日期和司机沿用表单，地点固定仓库，升数按负值计入实际加油量 */
function savePumpFuel() {
  try {
    var record = addFuel({
      date: $('fuelDate').value,
      driver_id: $('fuelDriver').value,
      place: '仓库',
      liters: $('fuelPumpLiters').value,
      pump: true,
    });
    ensureMonth(record.date);
    toast('抽油记录已保存');
    $('fuelPumpLiters').value = '';
    renderPage();
    $('fuelPumpLiters').focus();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function renderFuel() {
  var month = state.month;
  var driverId = $('fuelDriver').value;
  var allRows = db.fuel.filter(function (item) {
    return String(item.date).slice(0, 7) === month;
  });
  var rows = driverId
    ? allRows.filter(function (item) {
        return String(item.driver_id) === String(driverId);
      })
    : allRows;
  rows = rows.sort(function (a, b) {
    return b.date.localeCompare(a.date) || b.id - a.id;
  });

  var tbody = $('fuelRows');
  if (!rows.length) {
    var hint = driverId
      ? '本月这个司机还没有加油记录'
      : db.fuel.length
        ? '本月还没有加油记录 · 试试切换月份（共有 ' + db.fuel.length + ' 笔历史数据）'
        : '还没有加油记录';
    tbody.innerHTML = '<tr><td colspan="9" class="empty-cell">' + hint + '</td></tr>';
    $('fuelSummary').textContent = '共 0 笔';
    return;
  }

  tbody.innerHTML = rows
    .map(function (item) {
      var driver = db.drivers.find(function (driverItem) {
        return driverItem.id === item.driver_id;
      });
      return (
        '<tr><td class="fuel-date" data-fuel="' + item.id + '" title="双击编辑日期">' +
        esc(item.date) + '</td>' +
        '<td>' + esc(driver ? driver.name : '—') + '</td>' +
        '<td>' + esc(fuelPlaceLabel(item)) + '</td>' +
        '<td class="num fuel-liters' + (item.is_pump ? ' is-pump' : '') +
        '" data-fuel="' + item.id + '" title="双击编辑升数">' +
        fmt2(item.liters) + '</td>' +
        '<td class="fuel-cost" data-fuel="' + item.id + '">' +
        yuanInt(item.cost) + '</td>' +
        '<td class="fuel-note" data-fuel="' + item.id + '" title="双击编辑备注">' +
        esc(item.note || '') + '</td>' +
        '<td>' + esc(item.updated_by || '—') + '</td>' +
        '<td>' + esc(item.updated_at || '—') + '</td>' +
        '<td class="op"><button type="button" class="link-danger" data-del-fuel="' +
        item.id + '">删除</button></td></tr>'
      );
    })
    .join('');

  function sumBy(filter) {
    return rows
      .filter(filter)
      .reduce(function (sum, item) {
        return sum + Math.abs(Number(item.liters) || 0);
      }, 0);
  }
  var station = sumBy(function (item) {
    return !item.is_pump && item.place === '加油站';
  });
  var depot = sumBy(function (item) {
    return !item.is_pump && item.place === '仓库';
  });
  var pump = sumBy(function (item) {
    return !!item.is_pump;
  });
  var total = station + depot - pump;
  $('fuelSummary').innerHTML =
    '共 <b>' + rows.length + '</b> 笔 · 合计 ' + fmt2(total) + ' L' +
    '（加油站 ' + fmt2(station) + ' L / 仓库 ' + fmt2(depot) + ' L / 抽油 ' +
    fmt2(pump) + ' L）';
}

/** 地点展示：抽油记录固定显示仓库（抽油） */
function fuelPlaceLabel(item) {
  return item.is_pump ? '仓库（抽油）' : item.place;
}

/* 双击日期单元格 → 内联改日期（跨月自动切换月份） */
function editFuelDate(cell) {
  var record = findFuelRecord(cell);
  if (!record) return;

  var oldDate = String(record.date || '');
  var input = document.createElement('input');
  input.type = 'date';
  input.value = oldDate;
  input.className = 'inline-edit';

  cell.innerHTML = '';
  cell.appendChild(input);
  input.focus();

  var done = false;
  var pending = null;
  function finish(save) {
    if (done) return;
    if (pending) { clearTimeout(pending); pending = null; }
    done = true;
    var value = input.value;
    if (!save || !value || !validDate(value) || value === oldDate) {
      renderFuel();
      return;
    }
    record.date = value;
    record.updated_by = operatorName();
    record.updated_at = nowStamp();
    saveLocal();
    ensureMonth(value);
    renderPage();
    toast('日期已改为 ' + value);
  }
  /** 点原生日历弹层会触发假失焦，延迟一点，焦点回来就取消 */
  function scheduleFinish() {
    if (done) return;
    if (pending) clearTimeout(pending);
    pending = setTimeout(function () {
      pending = null;
      if (document.activeElement === input) return;
      finish(true);
    }, 200);
  }
  input.addEventListener('change', function () {
    finish(true);
  });
  input.addEventListener('blur', scheduleFinish);
  input.addEventListener('focus', function () {
    if (pending) { clearTimeout(pending); pending = null; }
  });
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      finish(true);
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      finish(false);
    }
  });
}

/* 双击备注单元格 → 内联编辑，回车/失焦保存，Esc 取消 */
function editFuelNote(cell) {
  var record = findFuelRecord(cell);
  if (!record) return;

  var oldNote = String(record.note || '');
  var input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 60;
  input.value = oldNote;
  input.className = 'inline-edit';
  input.placeholder = '备注';

  cell.innerHTML = '';
  cell.appendChild(input);
  input.focus();
  input.select();

  var done = false;
  function finish() {
    if (done) return;
    done = true;
    var value = input.value.trim();
    if (value !== oldNote) {
      record.note = value;
      record.updated_by = operatorName();
      record.updated_at = nowStamp();
      saveLocal();
    }
    renderFuel();
  }
  input.addEventListener('blur', finish);
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.blur();
    }
    if (event.key === 'Escape') {
      done = true;
      renderFuel();
    }
  });
}

/* 双击升数单元格 → 内联改升数（必须大于 0），回车/失焦保存，Esc 取消 */
function editFuelLiters(cell) {
  var record = findFuelRecord(cell);
  if (!record) return;

  // 抽油记录升数存负值，编辑时按正数输入
  var isPump = !!record.is_pump;
  var oldValue = Math.abs(Number(record.liters) || 0);
  var input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.value = String(oldValue);
  input.className = 'inline-edit';
  input.placeholder = '升数';

  cell.innerHTML = '';
  cell.appendChild(input);
  input.focus();
  input.select();

  var done = false;
  function finish() {
    if (done) return;
    done = true;
    var raw = input.value.replace(/[^0-9.]/g, '');
    var value = raw === '' ? 0 : Number(raw);
    if (isNaN(value) || value <= 0) {
      renderFuel();
      toast('升数必须大于 0', 'error');
      return;
    }
    value = round2(value);
    if (value !== oldValue) {
      record.liters = isPump ? -value : value;
      record.updated_by = operatorName();
      record.updated_at = nowStamp();
      saveLocal();
    }
    renderFuel();
  }
  input.addEventListener('blur', finish);
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.blur();
    }
    if (event.key === 'Escape') {
      done = true;
      renderFuel();
    }
  });
}

function findFuelRecord(cell) {
  var recordId = Number(cell.dataset.fuel);
  return db.fuel.find(function (item) {
    return item.id === recordId;
  });
}

/* 双击费用单元格 → 内联填数字（留空视为 0），回车/失焦保存，Esc 取消 */
function editFuelCost(cell) {
  var record = findFuelRecord(cell);
  if (!record) return;

  var oldValue = Number(record.cost) || 0;
  var input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.value = String(oldValue);
  input.className = 'inline-edit';
  input.placeholder = '费用';

  cell.innerHTML = '';
  cell.appendChild(input);
  input.focus();
  input.select();

  var done = false;
  function finish() {
    if (done) return;
    done = true;
    var raw = input.value.replace(/[^0-9.\-]/g, '');
    var value = raw === '' ? 0 : Number(raw);
    if (isNaN(value)) value = 0;
    value = round2(value);
    if (value !== oldValue) {
      record.cost = value;
      record.updated_by = operatorName();
      record.updated_at = nowStamp();
      saveLocal();
    }
    renderFuel();
  }
  input.addEventListener('blur', finish);
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.blur();
    }
    if (event.key === 'Escape') {
      done = true;
      renderFuel();
    }
  });
}

