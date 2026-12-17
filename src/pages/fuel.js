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

      /* ---------- 导入表格弹窗 ---------- */
      .modal-fuel-import { width: 660px; }
      .fuel-imp-hint { margin: 0 0 10px; font-size: 12.5px; color: var(--muted); line-height: 1.7; }
      .fuel-imp-tools { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; font-size: 12.5px; color: var(--ink-soft); }
      .fuel-imp-tools label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
      .fuel-imp-scroll { max-height: 46vh; border: 1px solid var(--line); border-radius: 9px; }
      .fuel-imp-scroll table { font-size: 12.5px; }
      .fuel-imp-scroll th,
      .fuel-imp-scroll td { padding: 8px 10px; white-space: nowrap; }
      .fuel-imp-check { width: 40px; text-align: center; }
      .fuel-imp-check input { width: 15px; height: 15px; cursor: pointer; accent-color: var(--primary); }
      .fuel-imp-scroll tr.is-dim td { color: #b6c0cd; }
      .fuel-imp-badge { display: inline-block; padding: 0 7px; border-radius: 9px; font-size: 11px; white-space: nowrap; }
      .fuel-imp-badge.ok { background: rgba(10, 143, 92, 0.12); color: #0a8f5c; }
      .fuel-imp-badge.info { background: #f5f3ff; color: #7c3aed; }
      .fuel-imp-badge.warn { background: #fff1f0; color: #c2410c; }

      /* ---------- 解析进度遮罩 ---------- */
      .fuel-loading { position: fixed; inset: 0; z-index: 85; display: flex; align-items: center; justify-content: center; background: rgba(17, 24, 39, 0.28); }
      .fuel-loading-card { width: 330px; max-width: 88vw; background: #fff; border-radius: 14px; padding: 22px 24px 20px; text-align: center; box-shadow: 0 20px 46px rgba(15, 23, 42, 0.22); }
      .fuel-spinner { width: 30px; height: 30px; margin: 0 auto 13px; border: 3px solid #e5e7eb; border-top-color: var(--primary); border-radius: 50%; animation: fuel-spin 0.8s linear infinite; }
      @keyframes fuel-spin { to { transform: rotate(360deg); } }
      .fuel-loading-text { font-size: 14px; font-weight: 600; color: #111827; }
      .fuel-loading-sub { margin-top: 6px; min-height: 16px; font-size: 12px; color: #6b7280; word-break: break-all; }
      .fuel-bar { height: 6px; margin-top: 14px; border-radius: 99px; background: #eef1f6; overflow: hidden; }
      .fuel-bar > i { display: block; height: 100%; width: 0; border-radius: 99px; background: var(--primary); transition: width 0.2s ease; }
      .fuel-bar-pct { margin-top: 6px; font-size: 12px; font-weight: 600; color: var(--primary); font-variant-numeric: tabular-nums; }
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
        <div class="table-tools">
          <button type="button" class="btn btn-ghost" id="fuelImportBtn">导入表格</button>
          <input type="file" id="fuelImportFile" accept=".xlsx,.xls,.csv" hidden>
          <span class="table-sum" id="fuelSummary"></span>
        </div>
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

    <!-- 导入加油表格：识别司机 / 升数 / 日期，勾选后批量添加 -->
    <div class="modal-mask is-hidden" id="fuelImportModal">
      <div class="modal modal-fuel-import">
        <div class="modal-head">
          <h3>导入加油记录</h3>
          <button type="button" class="modal-close" id="fuelImportClose">×</button>
        </div>
        <div class="modal-body">
          <p class="fuel-imp-hint" id="fuelImportHint"></p>
          <div class="fuel-imp-tools">
            <label><input type="checkbox" id="fuelImportAll"> 全选可添加的</label>
            <span id="fuelImportCount"></span>
          </div>
          <div class="table-scroll fuel-imp-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="fuel-imp-check"></th>
                  <th>日期</th>
                  <th>司机</th>
                  <th>车牌</th>
                  <th class="num">升数（升）</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody id="fuelImportRows"></tbody>
            </table>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost" id="fuelImportCancel">取消</button>
          <button type="button" class="btn btn-primary" id="fuelImportSave">添加所选</button>
        </div>
      </div>
    </div>

    <!-- 解析进度 -->
    <div class="fuel-loading is-hidden" id="fuelLoading">
      <div class="fuel-loading-card">
        <div class="fuel-spinner"></div>
        <div class="fuel-loading-text" id="fuelLoadingText">正在解析…</div>
        <div class="fuel-loading-sub" id="fuelLoadingSub"></div>
        <div class="fuel-bar"><i id="fuelBarFill"></i></div>
        <div class="fuel-bar-pct" id="fuelBarPct">0%</div>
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

    // 导入表格：选文件 → 解析预览 → 勾选添加
    $('fuelImportBtn').addEventListener('click', function () {
      $('fuelImportFile').click();
    });
    $('fuelImportFile').addEventListener('change', onFuelImportFile);
    $('fuelImportClose').addEventListener('click', closeFuelImport);
    $('fuelImportCancel').addEventListener('click', closeFuelImport);
    $('fuelImportSave').addEventListener('click', saveFuelImport);
    $('fuelImportModal').addEventListener('click', function (event) {
      if (event.target.id === 'fuelImportModal') closeFuelImport();
    });
    $('fuelImportAll').addEventListener('change', function () {
      var boxes = $('fuelImportRows').querySelectorAll('input[data-row]');
      Array.prototype.forEach.call(boxes, function (box) {
        if (box.disabled) return;
        box.checked = $('fuelImportAll').checked;
      });
      updateFuelImportCount();
    });
    $('fuelImportRows').addEventListener('change', updateFuelImportCount);
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if ($('fuelImportModal').classList.contains('is-hidden')) return;
      event.preventDefault();
      closeFuelImport();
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

/* ================= 导入表格 ================= */

var fuelImpRows = [];
var fuelXlsxPromise = null;

/** 按需加载 SheetJS（与箱号核对页同一份 vendor 文件） */
function fuelLoadXlsx() {
  if (window.XLSX) return Promise.resolve();
  if (fuelXlsxPromise) return fuelXlsxPromise;
  fuelXlsxPromise = new Promise(function (resolve, reject) {
    var script = document.createElement('script');
    script.src = './vendor/xlsx.full.min.js';
    script.onload = function () { resolve(); };
    script.onerror = function () {
      fuelXlsxPromise = null;
      reject(new Error('解析组件加载失败，请检查网络'));
    };
    document.head.appendChild(script);
  });
  return fuelXlsxPromise;
}

function fuelShowProgress(percent, text, sub) {
  $('fuelLoading').classList.remove('is-hidden');
  $('fuelLoadingText').textContent = text || '正在解析…';
  $('fuelLoadingSub').textContent = sub || '';
  $('fuelBarFill').style.width = percent + '%';
  $('fuelBarPct').textContent = Math.round(percent) + '%';
}

function fuelHideProgress() {
  $('fuelLoading').classList.add('is-hidden');
}

function onFuelImportFile() {
  var input = $('fuelImportFile');
  var file = input.files && input.files[0];
  input.value = '';
  if (!file) return;

  var btn = $('fuelImportBtn');
  btn.disabled = true;
  btn.textContent = '解析中…';

  fuelShowProgress(4, '正在加载解析组件…', file.name);

  fuelLoadXlsx()
    .then(function () {
      fuelShowProgress(15, '正在读取文件…', file.name);
      return file.arrayBuffer();
    })
    .then(function (buffer) {
      fuelShowProgress(25, '正在解析工作簿…', file.name);
      // 先让遮罩绘制出来，再做同步解析
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          try {
            resolve(XLSX.read(new Uint8Array(buffer), { type: 'array' }));
          } catch (error) {
            reject(new Error('表格格式无法识别'));
          }
        }, 40);
      });
    })
    .then(fuelCollectSheets)
    .then(function (rows) {
      if (!rows.length) throw new Error('没识别到「司机 / 加油量 / 日期」这类数据');
      fuelImpRows = rows;
      fuelShowProgress(100, '解析完成', '共 ' + rows.length + ' 条记录');
      return new Promise(function (resolve) {
        setTimeout(resolve, 260);
      });
    })
    .then(function () {
      fuelHideProgress();
      openFuelImport();
    })
    .catch(function (error) {
      fuelHideProgress();
      toast(error && error.message ? error.message : '表格解析失败', 'error');
    })
    .then(function () {
      btn.disabled = false;
      btn.textContent = '导入表格';
    });
}

/** 只遍历真实存在的单元格（不看 !ref 宣称的范围），避免空表被当成百万行解析 */
function fuelCollectSheets(wb) {
  return new Promise(function (resolve) {
    var names = wb.SheetNames.slice();
    var all = [];
    var sheetIndex = 0;

    function nextSheet() {
      if (sheetIndex >= names.length) {
        resolve(all);
        return;
      }
      var name = names[sheetIndex];
      var sheet = wb.Sheets[name];
      sheetIndex += 1;
      if (!sheet || !sheet['!ref']) {
        nextSheet();
        return;
      }

      var keys = Object.keys(sheet);
      if (keys.length <= 1) {
        nextSheet();
        return;
      }

      var rowMap = {};
      var minCol = Infinity;
      var ptr = 0;

      function readChunk() {
        var end = Math.min(keys.length, ptr + 4000);
        for (; ptr < end; ptr += 1) {
          var key = keys[ptr];
          if (key.charAt(0) === '!') continue;
          var cell = sheet[key];
          if (!cell || cell.v == null) continue;
          var addr = XLSX.utils.decode_cell(key);
          var row = rowMap[addr.r] || (rowMap[addr.r] = []);
          row[addr.c] = cell.v;
          if (addr.c < minCol) minCol = addr.c;
        }
        fuelShowProgress(
          25 + Math.round((ptr / keys.length) * 55),
          '正在读取 ' + name,
          '已处理 ' + ptr + ' / ' + keys.length + ' 个单元格'
        );
        if (ptr < keys.length) {
          setTimeout(readChunk, 0);
          return;
        }

        // 只组装真实有数据的行，稀疏空行不展开
        var rowIndexes = Object.keys(rowMap).map(Number).sort(function (a, b) {
          return a - b;
        });
        var rows = rowIndexes.map(function (r) {
          var cells = rowMap[r];
          var rowMax = minCol;
          Object.keys(cells).forEach(function (c) {
            if (Number(c) > rowMax) rowMax = Number(c);
          });
          var out = [];
          for (var c = minCol; c <= rowMax; c += 1) {
            out.push(cells[c] == null ? '' : cells[c]);
          }
          return out;
        });

        all = all.concat(fuelParseSheet(rows));
        nextSheet();
      }

      readChunk();
    }

    nextSheet();
  });
}

/** 在前 10 行里找表头，返回列位置 */
function fuelFindHeader(rows) {
  for (var r = 0; r < Math.min(rows.length, 10); r++) {
    var cols = { name: -1, plate: -1, liters: -1, date: -1 };
    (rows[r] || []).forEach(function (cell, i) {
      var text = String(cell == null ? '' : cell).replace(/\s/g, '');
      if (!text) return;
      if (cols.name < 0 && /司机|姓名/.test(text)) cols.name = i;
      if (cols.plate < 0 && /车牌/.test(text)) cols.plate = i;
      if (cols.liters < 0 && /加油量|升数|油量/.test(text)) cols.liters = i;
      if (cols.date < 0 && /日期|时间/.test(text)) cols.date = i;
    });
    if (cols.name >= 0 && cols.liters >= 0 && cols.date >= 0) {
      return { row: r, cols: cols };
    }
  }
  return null;
}

function fuelPad2(n) {
  return n < 10 ? '0' + n : String(n);
}

/** 日期 → YYYY-MM-DD：支持 Date / Excel 序列号 / 2026年12月16日 / 2026-12-16 */
function fuelDateValue(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.getFullYear() + '-' + fuelPad2(value.getMonth() + 1) + '-' + fuelPad2(value.getDate());
  }
  if (typeof value === 'number' && value > 20000 && value < 80000 && window.XLSX) {
    var code = XLSX.SSF.parse_date_code(value);
    if (code) return code.y + '-' + fuelPad2(code.m) + '-' + fuelPad2(code.d);
  }
  var text = String(value == null ? '' : value).trim();
  var matched = text.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (matched) {
    return matched[1] + '-' + fuelPad2(Number(matched[2])) + '-' + fuelPad2(Number(matched[3]));
  }
  return '';
}

function fuelNumberValue(value) {
  if (typeof value === 'number') return value;
  var text = String(value == null ? '' : value).replace(/[^\d.]/g, '');
  if (!text) return NaN;
  var num = Number(text);
  return isNaN(num) ? NaN : num;
}

/** 按车牌优先、姓名其次找司机 */
function fuelMatchDriver(name, plate) {
  var plateText = String(plate || '').trim().toUpperCase();
  if (plateText) {
    var byPlate = db.drivers.find(function (driver) {
      return String(driver.plate || '').trim().toUpperCase() === plateText;
    });
    if (byPlate) return byPlate;
  }
  var nameText = String(name || '').trim();
  if (!nameText) return null;
  return db.drivers.find(function (driver) {
    return String(driver.name || '').trim() === nameText;
  }) || null;
}

function fuelExists(driverId, date, liters) {
  var target = round2(liters);
  return db.fuel.some(function (item) {
    return Number(item.driver_id) === Number(driverId) &&
      String(item.date) === date &&
      Math.abs(Math.abs(Number(item.liters) || 0) - target) < 1e-6;
  });
}

/** 解析一个 sheet，返回待预览的行 */
function fuelParseSheet(rows) {
  var head = fuelFindHeader(rows);
  if (!head) return [];
  var cols = head.cols;
  var list = [];

  for (var r = head.row + 1; r < rows.length; r++) {
    var row = rows[r] || [];
    var name = String(row[cols.name] == null ? '' : row[cols.name]).trim();
    var plate = cols.plate >= 0 ? String(row[cols.plate] == null ? '' : row[cols.plate]).trim() : '';
    var date = fuelDateValue(row[cols.date]);
    var liters = fuelNumberValue(row[cols.liters]);
    if (!name && !plate && !date && isNaN(liters)) continue;

    var driver = fuelMatchDriver(name, plate);
    var status = 'ok';
    if (!driver) status = 'no-driver';
    else if (!date || isNaN(liters) || liters <= 0) status = 'bad';

    list.push({
      date: date,
      liters: isNaN(liters) ? 0 : round2(liters),
      name: name,
      plate: plate,
      driverId: driver ? driver.id : null,
      status: status,
      dup: status === 'ok' ? fuelExists(driver.id, date, liters) : false,
    });
  }
  return list;
}

function openFuelImport() {
  var addable = fuelImpRows.filter(function (row) {
    return row.status === 'ok' && !row.dup;
  }).length;
  var dupCount = fuelImpRows.filter(function (row) {
    return row.dup;
  }).length;
  $('fuelImportHint').innerHTML =
    '共识别 <b>' + fuelImpRows.length + '</b> 条，可添加 <b>' + addable + '</b> 条' +
    (dupCount ? '，<b>' + dupCount + '</b> 条疑似已存在（默认不勾选）' : '') +
    '。地点统一记为「加油站」。';
  renderFuelImport();
  $('fuelImportModal').classList.remove('is-hidden');
}

function closeFuelImport() {
  $('fuelImportModal').classList.add('is-hidden');
  fuelImpRows = [];
  $('fuelImportRows').innerHTML = '';
}

function renderFuelImport() {
  var tbody = $('fuelImportRows');
  if (!fuelImpRows.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">没有可导入的数据</td></tr>';
    updateFuelImportCount();
    return;
  }
  tbody.innerHTML = fuelImpRows
    .map(function (row, index) {
      var badge = '';
      var dim = '';
      var disabled = '';
      if (row.status === 'no-driver') {
        badge = '<span class="fuel-imp-badge warn">未找到司机</span>';
        dim = ' class="is-dim"';
        disabled = ' disabled';
      } else if (row.status === 'bad') {
        badge = '<span class="fuel-imp-badge warn">数据不完整</span>';
        dim = ' class="is-dim"';
        disabled = ' disabled';
      } else if (row.dup) {
        badge = '<span class="fuel-imp-badge info">疑似已存在</span>';
      } else {
        badge = '<span class="fuel-imp-badge ok">可添加</span>';
      }
      var checked = row.status === 'ok' && !row.dup ? ' checked' : '';
      return (
        '<tr' + dim + '>' +
        '<td class="fuel-imp-check"><input type="checkbox" data-row="' + index + '"' +
        checked + disabled + '></td>' +
        '<td>' + esc(row.date || '—') + '</td>' +
        '<td>' + esc(row.name || '—') + '</td>' +
        '<td>' + esc(row.plate || '—') + '</td>' +
        '<td class="num">' + (row.liters > 0 ? fmt2(row.liters) : '—') + '</td>' +
        '<td>' + badge + '</td>' +
        '</tr>'
      );
    })
    .join('');
  updateFuelImportCount();
}

function updateFuelImportCount() {
  var boxes = $('fuelImportRows').querySelectorAll('input[data-row]');
  var selected = 0;
  Array.prototype.forEach.call(boxes, function (box) {
    if (box.checked) selected += 1;
  });
  $('fuelImportCount').textContent = '已选 ' + selected + ' 条';
  $('fuelImportSave').disabled = selected === 0;
}

function saveFuelImport() {
  var boxes = $('fuelImportRows').querySelectorAll('input[data-row]');
  var added = 0;
  var failed = 0;
  Array.prototype.forEach.call(boxes, function (box) {
    if (!box.checked) return;
    var row = fuelImpRows[Number(box.dataset.row)];
    if (!row || row.status !== 'ok') return;
    try {
      addFuel({
        date: row.date,
        driver_id: row.driverId,
        place: '加油站',
        liters: row.liters,
        note: '',
      });
      added += 1;
    } catch (error) {
      failed += 1;
    }
  });

  if (!added && !failed) {
    toast('没有勾选任何记录', 'error');
    return;
  }

  var months = fuelImpRows
    .filter(function (row) {
      return row.status === 'ok' && row.date;
    })
    .map(function (row) {
      return row.date.slice(0, 7);
    })
    .sort();
  var latestMonth = months.length ? months[months.length - 1] : '';

  closeFuelImport();
  if (latestMonth && latestMonth !== state.month) {
    ensureMonth(latestMonth + '-01');
  } else {
    renderPage();
  }
  toast('已添加 ' + added + ' 条加油记录' + (failed ? '，' + failed + ' 条失败' : ''));
}

