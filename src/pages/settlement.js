/* ===== pages/settlement.js ===== */
/* 月度结算页：结构 + 样式 + 逻辑（含 Excel 导出、数据备份）都在这个文件里 */
'use strict';

definePage('settlement', {
  html: `
    <div class="page-head">
      <div>
        <h2>月度结算</h2>
        <p class="sub" id="settleHint">按月自动汇总每位司机的工资</p>
      </div>
      <div class="page-tools">
        <div class="page-actions">
          <button type="button" class="btn btn-ghost" id="driversBtn">司机管理</button>
          <button type="button" class="btn btn-ghost" id="backupBtn" title="数据只保存在这台电脑的浏览器里，换电脑前请先导出备份">导出备份</button>
          <button type="button" class="btn btn-ghost" id="restoreBtn" title="恢复备份会覆盖当前全部数据">恢复备份</button>
          <input type="file" id="restoreFile" accept=".json,application/json" hidden>
          <button type="button" class="btn btn-primary" id="exportBtn">导出 Excel</button>
        </div>
      </div>
    </div>
    <div class="rule-bar" id="ruleBar"></div>
    <div class="driver-grid" id="settleList"></div>
  `,

  css: `
/* ---------- 司机结算卡片 ---------- */
.driver-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(540px, 1fr));
  gap: 18px;
  align-items: stretch;
}

.driver-card {
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.03), 0 14px 32px -28px rgba(16, 24, 40, 0.4);
  overflow: hidden;
}

.dc-head {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 18px 20px 15px;
}

.avatar {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 17px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dc-id {
  flex: 1;
  min-width: 0;
}

.dc-id h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
}

.dc-id p {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--muted);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.dc-id .dot {
  color: #c3cee0;
}

.dc-pay {
  text-align: right;
  flex-shrink: 0;
}

.dc-pay span {
  display: block;
  font-size: 11.5px;
  color: var(--muted);
}

.dc-pay strong {
  display: block;
  margin-top: 1px;
  font-size: 23px;
  font-weight: 600;
  color: var(--primary);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.2px;
}

/* 实发工资进位后的原值：灰色小字附在蓝色工资下面 */
.dc-pay .pay-origin {
  display: block;
  margin-top: 2px;
  font-size: 11.5px;
  font-style: normal;
  font-weight: 400;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  background: var(--line);
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}

.stat {
  background: #fbfcfe;
  padding: 11px 14px;
}

.stat label {
  display: block;
  font-size: 11px;
  color: var(--muted);
  letter-spacing: 0.2px;
}

.stat strong {
  display: block;
  margin-top: 3px;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.stat.warn strong {
  color: var(--warn);
}

/* 可手动覆盖的统计项（双击编辑） */
.stat-edit {
  cursor: pointer;
  border-radius: 8px;
}

.stat-edit:hover {
  outline: 1px dashed var(--primary);
  outline-offset: -1px;
}

/* 出勤工资：双击打开出勤登记弹窗 */
.stat-att {
  cursor: pointer;
  border-radius: 8px;
}

.stat-att:hover {
  outline: 1px dashed var(--primary);
  outline-offset: -1px;
}

.manual-tag {
  font-style: normal;
  margin-left: 4px;
  padding: 0 4px;
  border-radius: 4px;
  font-size: 10px;
  color: var(--primary);
  background: var(--primary-soft);
}

.stat-input {
  display: block;
  width: 100%;
  margin-top: 3px;
  padding: 1px 6px;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ink);
  border: 1px solid var(--primary);
  border-radius: 6px;
  outline: none;
  background: #fff;
}

.stat.good strong {
  color: var(--good);
}

/* ---------- 窄屏 ---------- */
@media (max-width: 1180px) {
  .driver-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .stat-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .dc-head {
    padding: 14px;
    gap: 10px;
  }

  .dc-pay strong {
    font-size: 20px;
  }

  .stat {
    padding: 10px 12px;
  }
}
  `,

  init: function () {
    $('exportBtn').addEventListener('click', exportExcel);

    $('driversBtn').addEventListener('click', openDriversModal);

    $('backupBtn').addEventListener('click', exportBackup);
    $('restoreBtn').addEventListener('click', function () {
      $('restoreFile').click();
    });
    $('restoreFile').addEventListener('change', importBackup);

    $('settleList').addEventListener('dblclick', onSettleEditDblClick);

    window.addEventListener('resize', applyDriverGridCols);
  },
});

/* 卡片列数按司机人数均分，避免 4 个司机排成 3+1 这种不整齐的布局 */
function applyDriverGridCols() {
  var list = $('settleList');
  if (!list) return;
  var count = list.children.length;
  if (!count) return;
  var gap = 18;
  var minCard = 540;
  var width = list.clientWidth || (list.parentNode && list.parentNode.clientWidth) || 0;
  if (!width) return; // 页面不可见时拿不到宽度，保持 CSS 默认排布
  var maxCols = Math.max(1, Math.floor((width + gap) / (minCard + gap)));
  maxCols = Math.min(maxCols, count);
  var cols = maxCols;
  for (var c = maxCols; c >= 2; c--) {
    if (count % c === 0) {
      cols = c;
      break;
    }
  }
  list.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))';
}

/* ================= 结算计算 ================= */
function computeSettlement(month) {
  var drivers = db.drivers.map(function (driver) {
    var trips = db.trips
      .filter(function (item) {
        return item.driver_id === driver.id && String(item.date).slice(0, 7) === month;
      })
      .sort(function (a, b) {
        return a.date.localeCompare(b.date) || a.id - b.id;
      });
    var fuelRows = db.fuel
      .filter(function (item) {
        return item.driver_id === driver.id && String(item.date).slice(0, 7) === month;
      })
      .sort(function (a, b) {
        return a.date.localeCompare(b.date) || a.id - b.id;
      });

    var days = {};
    trips.forEach(function (item) {
      days[dateOnly(item.date)] = true;
    });
    // 出勤登记：本月该司机的全部记录（上班/休息/台风/修车）
    var attAll = db.attendance
      .filter(function (a) {
        return a.driver_id === driver.id && String(a.date).slice(0, 7) === month;
      })
      .sort(function (a, b) {
        return String(a.date).localeCompare(String(b.date));
      });
    var attRows = attAll.filter(function (a) {
      return a.status === 'work';
    });
    var restDays = attAll.filter(function (a) {
      return a.status === 'rest';
    }).length;
    var weatherDays = attAll.filter(function (a) {
      return a.status === 'weather';
    }).length;
    var repairDays = attAll.filter(function (a) {
      return a.status === 'repair';
    }).length;
    // 上班天数：优先从 attendance 取，没有登记时才 fallback 到 trips
    var dayCount = attRows.length ? attRows.length : Object.keys(days).length;
    var tripKm = round2(
      trips.reduce(function (sum, item) {
        return sum + Number(item.km);
      }, 0)
    );
    var tripCommission = round2(
      trips.reduce(function (sum, item) {
        return sum + Number(item.commission);
      }, 0)
    );
    // 手动值（没有趟次录入时使用），有值时优先覆盖趟次汇总
    var manual = (db.settle_manual || {})[driver.id + '|' + month] || {};
    var manualKm = typeof manual.km === 'number';
    var manualCommission = typeof manual.commission === 'number';
    var manualDays = typeof manual.days === 'number';
    var manualFuel = typeof manual.actual_fuel === 'number';
    var km = manualKm ? round2(manual.km) : tripKm;
    var commission = manualCommission ? round2(manual.commission) : tripCommission;
    var days = manualDays ? round2(manual.days) : dayCount;
    var actualFuel = manualFuel
      ? round2(manual.actual_fuel)
      : trunc2(
          fuelRows.reduce(function (sum, item) {
            return sum + Number(item.liters);
          }, 0)
        );
    var expectedFuel = round2(km * FUEL_PER_KM);
    var savedFuel = round2(expectedFuel - actualFuel);
    var savingAmount = round2(savedFuel * SAVING_PRICE);
    var salary = round2(days * DAILY_WAGE + commission + savingAmount);

    return {
      id: driver.id,
      name: driver.name,
      plate: driver.plate,
      phone: driver.phone,
      days: days,
      rest_days: restDays,
      weather_days: weatherDays,
      repair_days: repairDays,
      km: km,
      commission: commission,
      manual_km: manualKm,
      manual_commission: manualCommission,
      manual_days: manualDays,
      manual_fuel: manualFuel,
      expected_fuel: expectedFuel,
      actual_fuel: actualFuel,
      saved_fuel: savedFuel,
      saving_amount: savingAmount,
      salary: salary,
      trips: trips,
      fuel: fuelRows,
      attendance: attAll,
    };
  });

  function total(key) {
    return round2(
      drivers.reduce(function (sum, item) {
        return sum + Number(item[key]);
      }, 0)
    );
  }

  return {
    month: month,
    drivers: drivers,
    totals: {
      days: drivers.reduce(function (sum, item) {
        return sum + item.days;
      }, 0),
      rest_days: drivers.reduce(function (sum, item) {
        return sum + item.rest_days;
      }, 0),
      weather_days: drivers.reduce(function (sum, item) {
        return sum + item.weather_days;
      }, 0),
      repair_days: drivers.reduce(function (sum, item) {
        return sum + item.repair_days;
      }, 0),
      km: total('km'),
      commission: total('commission'),
      expected_fuel: total('expected_fuel'),
      actual_fuel: total('actual_fuel'),
      saved_fuel: total('saved_fuel'),
      saving_amount: total('saving_amount'),
      salary: total('salary'),
    },
  };
}

/* ================= 月度结算 ================= */
function renderSettlement() {
  var data = computeSettlement(state.month);
  $('settleHint').innerHTML =
    monthLabel(state.month) +
    ' · ' +
    data.drivers.length +
    ' 位司机 · 工资合计 <b>' +
    yuan(data.totals.salary) +
    '</b>';

  $('ruleBar').innerHTML = [
    '工资 = 上班天数 × ' + DAILY_WAGE + ' + 提成合计 + 节油',
    '应加油量 = 总公里数 × ' + FUEL_PER_KM,
    '节油 =（应加油量 − 实际加油量）× ' + SAVING_PRICE,
  ]
    .map(function (text) {
      return '<span>' + esc(text) + '</span>';
    })
    .join('');

  var list = $('settleList');
  if (!data.drivers.length) {
    list.innerHTML = '<div class="empty">还没有司机，请先到「司机信息」添加</div>';
    return;
  }
  list.innerHTML = data.drivers
    .map(function (driver) {
      return driverCard(driver);
    })
    .join('');
  applyDriverGridCols();
}

function stat(label, value, className) {
  return (
    '<div class="stat ' +
    (className || '') +
    '"><label>' +
    label +
    '</label><strong>' +
    value +
    '</strong></div>'
  );
}

/** 可手动覆盖的统计项：双击数值直接输入，清空恢复自动汇总 */
function editStat(label, value, field, manual) {
  return (
    '<div class="stat stat-edit" data-edit="' +
    field +
    '" title="双击可手动输入，清空后恢复自动汇总">' +
    '<label>' +
    label +
    (manual ? '<em class="manual-tag">手动</em>' : '') +
    '</label><strong>' +
    value +
    '</strong></div>'
  );
}

function driverCard(driver) {
  var negative = Number(driver.saved_fuel) < 0;
  var dayWage = Number(driver.days) * DAILY_WAGE;
  // 实发工资向上取整（发钱不会给小数），原值用灰色小字附在下面
  var salary = round2(Number(driver.salary) || 0);
  var payout = Math.ceil(salary - 1e-9);
  var payStrong =
    '<strong>' + yuan(payout) + '</strong>' +
    (payout !== salary ? '<em class="pay-origin">实际 ' + yuan(salary) + '</em>' : '');
  return (
    '<article class="driver-card" data-driver-id="' + driver.id + '">' +
    '<div class="dc-head">' +
    '<div class="avatar">' + esc((driver.name || '?').slice(0, 1)) + '</div>' +
    '<div class="dc-id"><h3>' + esc(driver.name) + '</h3><p>' +
    '<span class="plate">' + esc(driver.plate) + '</span>' +
    (driver.phone ? '<span class="dot">·</span>' + esc(driver.phone) : '') +
    '</p></div>' +
    '<div class="dc-pay"><span>本月工资</span>' + payStrong + '</div>' +
    '</div>' +
    '<div class="stat-grid">' +
    editStat('上班天数', driver.days + ' 天', 'days', driver.manual_days) +
    '<div class="stat stat-att" data-att="1" title="双击登记该司机本月出勤"><label>出勤工资</label><strong>' +
    yuan0(dayWage) + '</strong></div>' +
    editStat('提成合计', yuan0(driver.commission), 'commission', driver.manual_commission) +
    editStat('总公里数', fmt0(driver.km) + ' km', 'km', driver.manual_km) +
    stat('应加油量', fmt2(driver.expected_fuel) + ' L') +
    editStat('实际加油量', fmt2(driver.actual_fuel) + ' L', 'actual_fuel', driver.manual_fuel) +
    stat('节油量', fmt2(driver.saved_fuel) + ' L', negative ? 'warn' : '') +
    stat('节油奖励', yuan(driver.saving_amount), negative ? 'warn' : 'good') +
    '</div>' +
    '</article>'
  );
}

/** 双击卡片上的「总公里数 / 提成合计」进入手动输入 */
function onSettleEditDblClick(event) {
  var attCell = event.target.closest('[data-att]');
  if (attCell) {
    var attCard = attCell.closest('[data-driver-id]');
    if (attCard) openAttendanceModal(Number(attCard.dataset.driverId), state.month);
    return;
  }

  var cell = event.target.closest('[data-edit]');
  if (!cell) return;
  var card = cell.closest('[data-driver-id]');
  if (!card) return;
  startSettleManualEdit(card.dataset.driverId, cell.dataset.edit, cell);
}

function startSettleManualEdit(driverId, field, cell) {
  if (cell.querySelector('input')) return;
  var strong = cell.querySelector('strong');
  if (!strong) return;
  var key = driverId + '|' + state.month;
  var entry = (db.settle_manual || {})[key] || {};
  var input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.step = '0.01';
  input.className = 'stat-input';
  input.value = typeof entry[field] === 'number' ? String(entry[field]) : '';
  strong.replaceWith(input);
  input.focus();
  input.select();

  var settled = false;
  var finish = function (save) {
    if (settled) return;
    settled = true;
    if (!save) {
      renderSettlement();
      return;
    }
    var raw = input.value.trim();
    var store = db.settle_manual || (db.settle_manual = {});
    var target = store[key] || (store[key] = {});
    if (raw === '') {
      delete target[field];
    } else {
      var num = Number(raw);
      if (!isFinite(num) || num < 0) {
        toast('请输入不小于 0 的数字', 'error');
        renderSettlement();
        return;
      }
      target[field] = round2(num);
    }
    if (!Object.keys(target).length) delete store[key];
    saveLocal();
    toast(raw === '' ? '已恢复自动汇总' : '已保存手动值');
    renderSettlement();
  };
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      finish(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finish(false);
    }
  });
  input.addEventListener('blur', function () {
    finish(true);
  });
  input.addEventListener('dblclick', function (event) {
    event.stopPropagation();
  });
}

/* ================= 数据备份 ================= */
function exportBackup() {
  var blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  downloadBlob(blob, '司机工资结算_备份_' + todayString() + '.json');
  toast('备份已导出');
}

function importBackup(event) {
  var input = event.target;
  var file = input.files && input.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function () {
    try {
      var parsed = JSON.parse(reader.result);
      if (
        !parsed ||
        !Array.isArray(parsed.drivers) ||
        !Array.isArray(parsed.routes) ||
        !Array.isArray(parsed.trips) ||
        !Array.isArray(parsed.fuel)
      ) {
        throw new Error('备份文件格式不正确');
      }
      if (!confirm('恢复备份会覆盖当前所有数据，确定继续吗？')) return;

      toast('正在恢复数据...');
      // 以 defaultDb 的字段为基准逐项覆盖，箱号核对（ship_clients / ship_docs）等字段一并恢复
      var base = defaultDb();
      var restored = {};
      Object.keys(base).forEach(function (key) {
        var fallback = base[key];
        var value = parsed[key];
        if (Array.isArray(fallback)) restored[key] = Array.isArray(value) ? value : fallback;
        else if (fallback && typeof fallback === 'object') {
          restored[key] = value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
        } else restored[key] = value === undefined ? fallback : value;
      });
      db = restored;
      saveLocal();
      toast('备份已恢复');
      refreshData();
      renderPage();
    } catch (error) {
      toast(error.message, 'error');
    }
  };
  reader.readAsText(file, 'utf-8');
  input.value = '';
}

/* ================= Excel 导出 ================= */
  function exportExcel() {
    if (!db.drivers.length) {
      toast('请先添加司机信息', 'error');
      return;
    }
    var data = computeSettlement(state.month);
    var bytes = buildWorkbook(state.month, data);
    downloadBlob(
      new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      '司机工资结算_' + state.month + '.xlsx'
    );
  }

  /* ===== xlsx begin ===== */
  var S_DEFAULT = 0;
  var S_BOLD = 1;
  var S_NUM = 2;
  var S_NUM_BOLD = 3;
  var S_HEADER = 4;
  var S_TITLE = 5;
  var S_TOTAL = 6;
  var S_TOTAL_NUM = 7;
  var S_INT = 8;
  var S_TOTAL_INT = 10;
  var S_HL = 11;
  var S_HL_NUM = 12;

  function S(v) {
    return { v: v, s: S_DEFAULT };
  }
  function B(v) {
    return { v: v, s: S_BOLD };
  }
  function TITLE(v) {
    return { v: v, s: S_TITLE };
  }
  function H(v) {
    return { v: v, s: S_HEADER };
  }
  function N(v) {
    return { v: round2(v), s: S_NUM };
  }
  function NB(v) {
    return { v: round2(v), s: S_NUM_BOLD };
  }
  function INT(v) {
    return { v: Math.round(Number(v) || 0), s: S_INT };
  }
  function TL(v) {
    return { v: v, s: S_TOTAL };
  }
  function TN(v) {
    return { v: round2(v), s: S_TOTAL_NUM };
  }
  function TI(v) {
    return { v: Math.round(Number(v) || 0), s: S_TOTAL_INT };
  }
  function HL(v) {
    return { v: v, s: S_HL };
  }
  function HN(v) {
    return { v: round2(v), s: S_HL_NUM };
  }

  function colLetter(index) {
    var letters = '';
    var n = index;
    while (n > 0) {
      var remainder = (n - 1) % 26;
      letters = String.fromCharCode(65 + remainder) + letters;
      n = Math.floor((n - 1) / 26);
    }
    return letters;
  }

  function xmlEscape(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function xmlAttr(text) {
    return xmlEscape(text).replace(/"/g, '&quot;');
  }

  function numberText(value) {
    var number = Number(value);
    if (!isFinite(number)) return '0';
    return String(round2(number));
  }

  function sheetToXml(sheet) {
    var parts = [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    ];
    if (sheet.widths && sheet.widths.length) {
      parts.push('<cols>');
      for (var w = 0; w < sheet.widths.length; w += 1) {
        parts.push(
          '<col min="' + (w + 1) + '" max="' + (w + 1) + '" width="' +
            sheet.widths[w] + '" customWidth="1"/>'
        );
      }
      parts.push('</cols>');
    }
    parts.push('<sheetData>');
    sheet.rows.forEach(function (row, rowIndex) {
      var cells = [];
      row.forEach(function (cell, colIndex) {
        if (!cell) return;
        var ref = colLetter(colIndex + 1) + (rowIndex + 1);
        if (typeof cell.v === 'number' && isFinite(cell.v)) {
          cells.push('<c r="' + ref + '" s="' + cell.s + '"><v>' + numberText(cell.v) + '</v></c>');
        } else {
          cells.push(
            '<c r="' + ref + '" s="' + cell.s + '" t="inlineStr"><is><t xml:space="preserve">' +
              xmlEscape(cell.v) + '</t></is></c>'
          );
        }
      });
      parts.push('<row r="' + (rowIndex + 1) + '">' + cells.join('') + '</row>');
    });
    parts.push('</sheetData></worksheet>');
    return parts.join('');
  }

  function uniqueSheetName(name, used) {
    var cleaned = String(name).replace(/[\[\]:*?\/\\]/g, '').trim() || 'Sheet';
    cleaned = cleaned.slice(0, 31);
    var candidate = cleaned;
    var suffix = 2;
    while (used[candidate.toLowerCase()]) {
      var tail = '(' + suffix + ')';
      candidate = cleaned.slice(0, 31 - tail.length) + tail;
      suffix += 1;
    }
    used[candidate.toLowerCase()] = true;
    return candidate;
  }

  var crcTableCache = null;
  function crcTable() {
    if (crcTableCache) return crcTableCache;
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n += 1) {
      var c = n;
      for (var k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    crcTableCache = table;
    return table;
  }

  function crc32(bytes) {
    var table = crcTable();
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i += 1) {
      crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xff];
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zipStore(files) {
    var encoder = new TextEncoder();
    var dosDate = ((2020 - 1980) << 9) | (1 << 5) | 1;
    var localParts = [];
    var centralParts = [];
    var offset = 0;

    files.forEach(function (file) {
      var nameBytes = encoder.encode(file.name);
      var data = file.data;
      var crc = crc32(data);

      var local = new Uint8Array(30 + nameBytes.length);
      var localView = new DataView(local.buffer);
      localView.setUint32(0, 0x04034b50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, 0, true);
      localView.setUint16(12, dosDate, true);
      localView.setUint32(14, crc, true);
      localView.setUint32(18, data.length, true);
      localView.setUint32(22, data.length, true);
      localView.setUint16(26, nameBytes.length, true);
      localView.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      localParts.push(local, data);

      var central = new Uint8Array(46 + nameBytes.length);
      var centralView = new DataView(central.buffer);
      centralView.setUint32(0, 0x02014b50, true);
      centralView.setUint16(4, 20, true);
      centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0x0800, true);
      centralView.setUint16(10, 0, true);
      centralView.setUint16(12, 0, true);
      centralView.setUint16(14, dosDate, true);
      centralView.setUint32(16, crc, true);
      centralView.setUint32(20, data.length, true);
      centralView.setUint32(24, data.length, true);
      centralView.setUint16(28, nameBytes.length, true);
      centralView.setUint16(30, 0, true);
      centralView.setUint16(32, 0, true);
      centralView.setUint16(34, 0, true);
      centralView.setUint16(36, 0, true);
      centralView.setUint32(38, 0, true);
      centralView.setUint32(42, offset, true);
      central.set(nameBytes, 46);
      centralParts.push(central);

      offset += local.length + data.length;
    });

    var centralSize = centralParts.reduce(function (sum, part) {
      return sum + part.length;
    }, 0);

    var end = new Uint8Array(22);
    var endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(4, 0, true);
    endView.setUint16(6, 0, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, offset, true);
    endView.setUint16(20, 0, true);

    var total = offset + centralSize + end.length;
    var result = new Uint8Array(total);
    var position = 0;
    localParts.concat(centralParts).concat([end]).forEach(function (part) {
      result.set(part, position);
      position += part.length;
    });
    return result;
  }

  var STYLES_XML =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/>' +
    '<numFmt numFmtId="165" formatCode="0"/></numFmts>' +
    '<fonts count="3">' +
    '<font><sz val="11"/><color theme="1"/><name val="等线"/><family val="2"/><scheme val="minor"/></font>' +
    '<font><b/><sz val="11"/><color theme="1"/><name val="等线"/><family val="2"/><scheme val="minor"/></font>' +
    '<font><b/><sz val="15"/><color theme="1"/><name val="等线"/><family val="2"/><scheme val="minor"/></font>' +
    '</fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF9"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right>' +
    '<top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="13">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="165" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="165" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="164" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="常规" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  function buildWorkbook(month, data) {
    var sheets = [];
    var used = {};

    data.drivers.forEach(function (driver) {
      var sheet = { name: uniqueSheetName(driver.name, used), widths: [15.63, 30, 18, 12, 14], rows: [] };
      sheet.rows.push([TITLE(monthLabel(month) + ' 司机结算单')]);
      sheet.rows.push([
        B('姓名'), S(driver.name),
        B('车牌'), S(driver.plate),
      ]);
      sheet.rows.push([]);
      sheet.rows.push([B('结算汇总')]);
      sheet.rows.push([H('项目'), H('数值')]);
      sheet.rows.push([S('上班天数'), INT(driver.days)]);
      sheet.rows.push([S('休息天数'), INT(driver.rest_days)]);
      sheet.rows.push([S('台风天数'), INT(driver.weather_days)]);
      sheet.rows.push([S('修车天数'), INT(driver.repair_days)]);
      if (driver.manual_days || driver.manual_km || driver.manual_commission || driver.manual_fuel) {
        var manualParts = [];
        if (driver.manual_days) manualParts.push('上班天数');
        if (driver.manual_km) manualParts.push('公里数');
        if (driver.manual_commission) manualParts.push('提成');
        if (driver.manual_fuel) manualParts.push('实际加油量');
        sheet.rows.push([S('数据来源'), S('手动录入（' + manualParts.join('、') + '）')]);
      }
      sheet.rows.push([S('总公里数'), N(driver.km)]);
      sheet.rows.push([S('应加油量（升）'), N(driver.expected_fuel)]);
      sheet.rows.push([S('实际加油量（升）'), N(driver.actual_fuel)]);
      sheet.rows.push([S('节油量（升）'), N(driver.saved_fuel)]);
      sheet.rows.push([HL('出勤工资（元）'), HN(driver.days * DAILY_WAGE)]);
      sheet.rows.push([HL('提成（元）'), HN(driver.commission)]);
      sheet.rows.push([HL('节油（元）'), HN(driver.saving_amount)]);
      sheet.rows.push([HL('工资合计（元）'), HN(driver.salary)]);
      sheet.rows.push([]);
      sheet.rows.push([B('出勤明细')]);
      sheet.rows.push([H('日期'), H('状态')]);
      driver.attendance.forEach(function (att) {
        sheet.rows.push([S(att.date), S(ATT_STATUS[att.status] || att.status)]);
      });
      sheet.rows.push([
        TL('合计'),
        TL('上班 ' + driver.days + ' / 休息 ' + driver.rest_days + ' / 台风 ' + driver.weather_days + ' / 修车 ' + driver.repair_days),
      ]);
      sheet.rows.push([]);
      sheet.rows.push([B('趟次明细')]);
      sheet.rows.push([H('日期'), H('线路'), H('箱号'), H('公里数'), H('提成（元）')]);
      driver.trips.forEach(function (trip) {
        sheet.rows.push([S(displayTripDate(trip.date)), S(trip.route_name), S(trip.container_no || ''), N(trip.km), N(trip.commission)]);
      });
      sheet.rows.push([TL('合计'), TL('共 ' + driver.trips.length + ' 趟'), TL(''), TN(driver.km), TN(driver.commission)]);
      sheet.rows.push([]);
      sheet.rows.push([B('加油明细')]);
      sheet.rows.push([H('日期'), H('地点'), H('升数（升）')]);
      driver.fuel.forEach(function (item) {
        sheet.rows.push([S(item.date), S(fuelPlaceLabel(item)), N(item.liters)]);
      });
      sheet.rows.push([TL('合计'), TL('共 ' + driver.fuel.length + ' 笔'), TN(driver.actual_fuel)]);
      sheets.push(sheet);
    });

    var summary = {
      name: uniqueSheetName('汇总', used),
      widths: [14, 14, 12, 12, 12, 12, 12, 14, 14, 14, 12, 12, 14],
      rows: [],
    };
    summary.rows.push([TITLE(monthLabel(month) + ' 全司机汇总')]);
    summary.rows.push([]);
    summary.rows.push([
      H('司机'), H('车牌'), H('上班天数'), H('休息天数'), H('台风天数'), H('修车天数'), H('总公里数'), H('提成合计'),
      H('应加油量（升）'), H('实际加油量（升）'), H('节油量（升）'),
      H('节油（元）'), H('工资（元）'),
    ]);
    data.drivers.forEach(function (driver) {
      summary.rows.push([
        S(driver.name), S(driver.plate), INT(driver.days), INT(driver.rest_days),
        INT(driver.weather_days), INT(driver.repair_days), N(driver.km),
        N(driver.commission), N(driver.expected_fuel), N(driver.actual_fuel),
        N(driver.saved_fuel), N(driver.saving_amount), NB(driver.salary),
      ]);
    });
    var totals = data.totals;
    summary.rows.push([
      TL('合计'), TL(''), TI(totals.days), TI(totals.rest_days), TI(totals.weather_days),
      TI(totals.repair_days), TN(totals.km), TN(totals.commission),
      TN(totals.expected_fuel), TN(totals.actual_fuel), TN(totals.saved_fuel),
      TN(totals.saving_amount), TN(totals.salary),
    ]);
    summary.rows.push([]);
    summary.rows.push([
      S(
        '计算规则：工资 = 上班天数 × 200 + 提成合计 + 节油；' +
          '应加油量 = 总公里数 × 0.34；节油 =（应加油量 − 实际加油量）× 4.5'
      ),
    ]);
    sheets.push(summary);

    var encoder = new TextEncoder();
    var contentOverrides = '';
    var sheetEntries = '';
    var relEntries = '';
    sheets.forEach(function (sheet, index) {
      contentOverrides +=
        '<Override PartName="/xl/worksheets/sheet' + (index + 1) + '.xml" ' +
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
      sheetEntries +=
        '<sheet name="' + xmlAttr(sheet.name) + '" sheetId="' + (index + 1) +
        '" r:id="rId' + (index + 1) + '"/>';
      relEntries +=
        '<Relationship Id="rId' + (index + 1) +
        '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
        'Target="worksheets/sheet' + (index + 1) + '.xml"/>';
    });
    var stylesId = sheets.length + 1;
    relEntries +=
      '<Relationship Id="rId' + stylesId +
      '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';

    var contentTypes =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      contentOverrides + '</Types>';

    var rootRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    var workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<bookViews><workbookView/></bookViews><sheets>' + sheetEntries + '</sheets></workbook>';

    var workbookRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      relEntries + '</Relationships>';

    var files = [
      { name: '[Content_Types].xml', data: encoder.encode(contentTypes) },
      { name: '_rels/.rels', data: encoder.encode(rootRels) },
      { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
      { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRels) },
      { name: 'xl/styles.xml', data: encoder.encode(STYLES_XML) },
    ];
    sheets.forEach(function (sheet, index) {
      files.push({
        name: 'xl/worksheets/sheet' + (index + 1) + '.xml',
        data: encoder.encode(sheetToXml(sheet)),
      });
    });

    return zipStore(files);
  }
  /* ===== xlsx end ===== */

