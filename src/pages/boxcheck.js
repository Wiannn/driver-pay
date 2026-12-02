/* ===== pages/boxcheck.js ===== */
/* 箱号核对：按客户上传多类表（放单 / 运费 / 场地费 / 预录表），
   提取「箱号」列并比对各类别是否一一对应。 */
'use strict';

var SHIP_CATS = [
  { id: 'release', name: '放单' },
  { id: 'freight', name: '运费' },
  { id: 'yard', name: '场地费' },
  { id: 'quote', name: '预录表' },
];

var BC_LETTER = {
  A: 10, B: 12, C: 13, D: 14, E: 15, F: 16, G: 17, H: 18, I: 19, J: 20,
  K: 21, L: 23, M: 24, N: 25, O: 26, P: 27, Q: 28, R: 29, S: 30, T: 31,
  U: 32, V: 34, W: 35, X: 36, Y: 37, Z: 38,
};

/* 箱号：4 位字母 + 7 位数字，允许中间一个空格 */
var BC_BOX_RE = /[A-Z]{4}\s?\d{7}/g;
/* 表头识别：箱号 / 柜号 / 集装箱号 / Container No. */
var BC_HEAD_RE = /(箱号|柜号|集装箱号|container)/i;

var bcState = { clientId: '', filter: 'all' };
var bcXlsxPromise = null;

definePage('boxcheck', {
  html: `
    <div class="page-head">
      <div>
        <h2>箱号核对</h2>
        <p class="sub">按客户上传各类表，核对箱号是否一一对应</p>
      </div>
      <div class="page-tools">
        <div class="page-actions">
          <button type="button" class="btn btn-ghost" id="bcExportBtn">导出结果</button>
        </div>
      </div>
    </div>

    <div class="bc-toolbar">
      <div class="bc-field">
        <label for="bcClientSelect">客户</label>
        <select id="bcClientSelect"></select>
      </div>
      <button type="button" class="btn btn-ghost" id="bcClientAdd">新增客户</button>
      <button type="button" class="btn btn-ghost" id="bcClientConfig">配置类别</button>
      <button type="button" class="btn btn-ghost" id="bcClientRename">重命名</button>
      <button type="button" class="btn btn-ghost" id="bcClientDelete">删除</button>
    </div>

    <div class="bc-empty is-hidden" id="bcEmpty">还没有客户。先点「新增客户」，再上传他名下的表。</div>

    <div class="bc-body is-hidden" id="bcBody">
      <div class="bc-uploads" id="bcUploads"></div>
      <div class="bc-summary" id="bcSummary"></div>
      <div class="bc-tabs" id="bcTabs">
        <button type="button" data-filter="all" class="on">全部</button>
        <button type="button" data-filter="missing">缺失</button>
        <button type="button" data-filter="extra">宽松表多出</button>
        <button type="button" data-filter="invalid">校验位异常</button>
      </div>
      <div class="table-card">
        <div class="table-scroll">
          <table class="data-table bc-table">
            <thead id="bcThead"></thead>
            <tbody id="bcTbody"></tbody>
          </table>
        </div>
      </div>
    </div>
  `,

  css: `
.bc-toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 18px; margin-bottom: 14px; }
.bc-field label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 4px; }
.bc-field select { height: 32px; padding: 0 9px; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-family: inherit; font-size: 13px; min-width: 180px; outline: none; }
.bc-field select:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(42, 91, 224, 0.1); }
.bc-empty { padding: 46px 0; text-align: center; color: var(--muted); font-size: 14px; }

.bc-uploads { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-bottom: 16px; }
.bc-upcard { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; }
.bc-uphead { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; }
.bc-uphead h3 { margin: 0; font-size: 14px; font-weight: 600; }
.bc-upcount { font-size: 12px; color: var(--muted); }
.bc-upbtn { width: 100%; height: 34px; border: 1px dashed #c8d3e4; border-radius: 8px; background: #f8faff; color: var(--primary); font-family: inherit; font-size: 13px; cursor: pointer; }
.bc-upbtn:hover { background: #eef3ff; border-color: var(--primary); }
.bc-filelist { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; }
.bc-file { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #4a5568; background: #f6f8fc; border-radius: 6px; padding: 6px 8px; }
.bc-file .nm { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bc-file .mo { flex-shrink: 0; color: var(--muted); }
.bc-file .del { border: 0; background: none; color: #c2410c; cursor: pointer; font-family: inherit; font-size: 12px; padding: 0 2px; }

.bc-summary { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; font-size: 13px; }
.bc-summary .pill { padding: 5px 12px; border-radius: 14px; background: #f3f6fb; }
.bc-summary .pill strong { font-weight: 600; }
.bc-summary .pill.warn { background: #fff1f0; color: #c2410c; }
.bc-summary .pill.info { background: #f5f3ff; color: #7c3aed; }

.bc-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.bc-tabs button { height: 30px; padding: 0 14px; border: 1px solid var(--line); border-radius: 15px; background: #fff; color: #4a5568; font-family: inherit; font-size: 12.5px; cursor: pointer; }
.bc-tabs button.on { background: var(--primary); border-color: var(--primary); color: #fff; }

.bc-table td.ok { color: #0a8f5c; font-weight: 600; }
.bc-table td.no { color: #cbd5e1; }
.bc-table .badge { display: inline-block; padding: 1px 8px; border-radius: 10px; font-size: 11.5px; }
.bc-table .badge.ok { background: rgba(10, 143, 92, 0.12); color: #0a8f5c; }
.bc-table .badge.missing { background: #fff1f0; color: #c2410c; }
.bc-table .badge.extra { background: #f5f3ff; color: #7c3aed; }
.bc-invalid { margin-left: 5px; color: #c2410c; font-size: 11px; }

.bc-cat-list { display: flex; flex-direction: column; gap: 10px; margin: 6px 0 16px; }
.bc-cat-item { display: flex; align-items: center; gap: 8px; font-size: 13.5px; }
.bc-loose-row { display: flex; align-items: center; gap: 10px; font-size: 13px; }
.bc-loose-row select { height: 32px; padding: 0 9px; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-family: inherit; font-size: 13px; }

.modal-narrow { width: 420px; }
.bc-name-input { width: 100%; height: 38px; padding: 0 12px; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-family: inherit; font-size: 14px; outline: none; }
.bc-name-input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(42, 91, 224, 0.1); }
  `,

  init: function () {
    $('bcClientSelect').addEventListener('change', function () {
      bcState.clientId = this.value;
      bcState.filter = 'all';
      renderBoxCheck();
    });
    $('bcClientAdd').addEventListener('click', function () { bcOpenNameModal('add'); });
    $('bcClientRename').addEventListener('click', function () { bcOpenNameModal('rename'); });
    $('bcClientDelete').addEventListener('click', bcDeleteClient);
    $('bcClientConfig').addEventListener('click', bcOpenConfig);
    $('bcExportBtn').addEventListener('click', bcExport);

    $('bcTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      bcState.filter = btn.dataset.filter;
      renderBoxCheck();
    });

    $('bcUploads').addEventListener('click', bcUploadClick);
    $('bcUploads').addEventListener('change', bcUploadChange);

    $('bcConfigClose').addEventListener('click', bcCloseConfig);
    $('bcConfigCancel').addEventListener('click', bcCloseConfig);
    $('bcConfigSave').addEventListener('click', bcSaveConfig);
    $('bcConfigModal').addEventListener('click', function (e) {
      if (e.target.id === 'bcConfigModal') bcCloseConfig();
    });

    $('bcNameClose').addEventListener('click', bcCloseNameModal);
    $('bcNameCancel').addEventListener('click', bcCloseNameModal);
    $('bcNameSave').addEventListener('click', bcSaveName);
    $('bcNameModal').addEventListener('click', function (e) {
      if (e.target.id === 'bcNameModal') bcCloseNameModal();
    });
    $('bcNameInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); bcSaveName(); }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('bcConfigModal').classList.contains('is-hidden')) { bcCloseConfig(); return; }
      if (!$('bcNameModal').classList.contains('is-hidden')) bcCloseNameModal();
    });
  },
});

/* ================= 客户 ================= */

function bcClients() {
  if (!Array.isArray(db.ship_clients)) db.ship_clients = [];
  return db.ship_clients;
}

function bcCurrentClient() {
  return bcClients().filter(function (c) { return c.id === bcState.clientId; })[0] || null;
}

function bcCatName(id) {
  var cat = SHIP_CATS.filter(function (c) { return c.id === id; })[0];
  return cat ? cat.name : id;
}

function bcEnabledCats(client) {
  return SHIP_CATS.filter(function (c) { return (client.cats || []).indexOf(c.id) >= 0; });
}

var bcNameMode = 'add';

function bcOpenNameModal(mode) {
  if (mode === 'rename' && !bcCurrentClient()) {
    toast('请先新增客户', 'error');
    return;
  }
  bcNameMode = mode;
  var client = bcCurrentClient();
  $('bcNameTitle').textContent = mode === 'add' ? '新增客户' : '重命名客户';
  $('bcNameInput').value = mode === 'add' ? '' : (client ? client.name : '');
  $('bcNameModal').classList.remove('is-hidden');
  $('bcNameInput').focus();
  $('bcNameInput').select();
}

function bcCloseNameModal() {
  $('bcNameModal').classList.add('is-hidden');
}

function bcSaveName() {
  var name = $('bcNameInput').value.trim();
  if (!name) {
    toast('请输入客户名称', 'error');
    return;
  }
  var duplicated = bcClients().some(function (c) {
    return c.name === name && (bcNameMode === 'add' || c.id !== bcState.clientId);
  });
  if (duplicated) {
    toast('客户已存在', 'error');
    return;
  }

  if (bcNameMode === 'add') {
    var client = {
      id: 'c' + Date.now(),
      name: name,
      cats: SHIP_CATS.map(function (c) { return c.id; }),
      loose: 'yard',
    };
    bcClients().push(client);
    bcState.clientId = client.id;
    toast('已新增客户');
  } else {
    var current = bcCurrentClient();
    if (!current) return;
    current.name = name;
    toast('已重命名');
  }

  saveLocal();
  bcCloseNameModal();
  renderBoxCheck();
}

function bcDeleteClient() {
  var client = bcCurrentClient();
  if (!client) { toast('请先新增客户', 'error'); return; }
  if (!confirm('确定删除客户「' + client.name + '」吗？\n该客户已上传的箱号记录会一并删除。')) return;
  db.ship_clients = bcClients().filter(function (c) { return c.id !== client.id; });
  var docs = db.ship_docs || {};
  Object.keys(docs).forEach(function (key) {
    if (key.indexOf(client.id + '|') === 0) delete docs[key];
  });
  bcState.clientId = '';
  saveLocal();
  renderBoxCheck();
  toast('客户已删除');
}

/* ================= 上传文件存取 ================= */

function bcFiles(clientId, catId) {
  var docs = db.ship_docs || (db.ship_docs = {});
  var list = docs[clientId + '|' + catId];
  return Array.isArray(list) ? list : [];
}

function bcSetFiles(clientId, catId, list) {
  var docs = db.ship_docs || (db.ship_docs = {});
  if (list && list.length) docs[clientId + '|' + catId] = list;
  else delete docs[clientId + '|' + catId];
}

function bcUnionBoxes(clientId, catId) {
  var set = {};
  bcFiles(clientId, catId).forEach(function (f) {
    (f.boxes || []).forEach(function (b) { set[b] = true; });
  });
  return set;
}

/* ================= 渲染 ================= */

function renderBoxCheck() {
  var clients = bcClients();
  var select = $('bcClientSelect');

  if (!clients.length) {
    bcState.clientId = '';
    select.innerHTML = '<option value="">（无客户）</option>';
    $('bcEmpty').classList.remove('is-hidden');
    $('bcBody').classList.add('is-hidden');
    return;
  }

  if (!clients.some(function (c) { return c.id === bcState.clientId; })) {
    bcState.clientId = clients[0].id;
  }
  select.innerHTML = clients.map(function (c) {
    return '<option value="' + c.id + '">' + esc(c.name) + '</option>';
  }).join('');
  select.value = bcState.clientId;

  $('bcEmpty').classList.add('is-hidden');
  $('bcBody').classList.remove('is-hidden');

  var client = bcCurrentClient();
  if (!client) return;

  // 老数据或异常配置兜底
  if (!Array.isArray(client.cats) || client.cats.length < 2) {
    client.cats = SHIP_CATS.map(function (c) { return c.id; });
  }

  renderBcUploads(client);
  var rows = bcAnalyze(client);
  renderBcSummary(client, rows);
  renderBcTable(client, rows);
}

function renderBcUploads(client) {
  var cats = bcEnabledCats(client);
  $('bcUploads').innerHTML = cats.map(function (cat) {
    var files = bcFiles(client.id, cat.id);
    var count = Object.keys(bcUnionBoxes(client.id, cat.id)).length;
    var list = files.map(function (f, i) {
      return '<div class="bc-file">' +
        '<span class="nm" title="' + esc(f.fileName) + '">' + esc(f.fileName) + '</span>' +
        (f.month ? '<span class="mo">' + esc(f.month) + '</span>' : '') +
        '<button type="button" class="del" data-del-cat="' + cat.id + '" data-del-index="' + i + '">删除</button>' +
        '</div>';
    }).join('');
    return '<div class="bc-upcard">' +
      '<div class="bc-uphead"><h3>' + cat.name + '</h3><span class="bc-upcount">' + count + ' 箱</span></div>' +
      '<button type="button" class="bc-upbtn" data-cat="' + cat.id + '">选择 Excel 文件</button>' +
      '<input type="file" accept=".xlsx,.xls,.csv" multiple hidden data-cat="' + cat.id + '">' +
      (list ? '<div class="bc-filelist">' + list + '</div>' : '') +
      '</div>';
  }).join('');
}

function bcAnalyze(client) {
  var cats = bcEnabledCats(client);
  var catMap = {};

  cats.forEach(function (cat) {
    var counts = {};
    bcFiles(client.id, cat.id).forEach(function (f) {
      (f.boxes || []).forEach(function (box) {
        counts[box] = (counts[box] || 0) + 1;
      });
    });
    catMap[cat.id] = counts;
  });

  var all = {};
  Object.keys(catMap).forEach(function (cid) {
    Object.keys(catMap[cid]).forEach(function (box) { all[box] = true; });
  });

  return Object.keys(all).map(function (box) {
    var present = cats.filter(function (c) { return catMap[c.id][box] > 0; })
      .map(function (c) { return c.id; });
    var missing = cats.filter(function (c) { return !catMap[c.id][box]; })
      .map(function (c) { return c.id; });
    var dup = cats.filter(function (c) { return catMap[c.id][box] > 1; })
      .map(function (c) { return c.id; });

    var status;
    if (!missing.length) {
      status = 'ok';
    } else if (client.loose && missing.length === cats.length - 1 &&
               present.length === 1 && present[0] === client.loose) {
      status = 'extra';
    } else {
      status = 'missing';
    }

    return {
      box: box,
      present: present,
      missing: missing,
      dup: dup,
      status: status,
      valid: bcValidBox(box),
    };
  }).sort(function (a, b) {
    var rank = { missing: 0, extra: 1, ok: 2 };
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    return a.box < b.box ? -1 : 1;
  });
}

function bcStatusText(client, row) {
  if (row.status === 'ok') return '齐全';
  if (row.status === 'extra') return '仅' + bcCatName(client.loose) + '多出';
  return '缺' + row.missing.map(bcCatName).join('、');
}

function renderBcSummary(client, rows) {
  var cats = bcEnabledCats(client);
  var pills = cats.map(function (cat) {
    var count = Object.keys(bcUnionBoxes(client.id, cat.id)).length;
    return '<span class="pill">' + cat.name + ' <strong>' + count + '</strong> 箱</span>';
  });

  var missing = rows.filter(function (r) { return r.status === 'missing'; }).length;
  var extra = rows.filter(function (r) { return r.status === 'extra'; }).length;
  var dup = rows.filter(function (r) { return r.dup.length > 0; }).length;
  var invalid = rows.filter(function (r) { return !r.valid; }).length;

  pills.push('<span class="pill' + (missing ? ' warn' : '') + '">缺失 <strong>' + missing + '</strong></span>');
  if (client.loose) {
    pills.push('<span class="pill info">' + bcCatName(client.loose) + '多出 <strong>' + extra + '</strong></span>');
  }
  if (dup) pills.push('<span class="pill info">重复箱号 <strong>' + dup + '</strong></span>');
  if (invalid) pills.push('<span class="pill warn">校验位异常 <strong>' + invalid + '</strong></span>');

  $('bcSummary').innerHTML = pills.join('');

  var extraBtn = $('bcTabs').querySelector('[data-filter="extra"]');
  if (extraBtn) {
    extraBtn.textContent = client.loose ? bcCatName(client.loose) + '多出' : '宽松表多出';
  }
  Array.prototype.forEach.call($('bcTabs').querySelectorAll('button'), function (btn) {
    btn.classList.toggle('on', btn.dataset.filter === bcState.filter);
  });
}

function renderBcTable(client, rows) {
  var cats = bcEnabledCats(client);
  $('bcThead').innerHTML = '<tr><th>箱号</th>' +
    cats.map(function (c) { return '<th>' + c.name + '</th>'; }).join('') +
    '<th>状态</th></tr>';

  var list = rows.filter(function (r) {
    if (bcState.filter === 'missing') return r.status === 'missing';
    if (bcState.filter === 'extra') return r.status === 'extra';
    if (bcState.filter === 'invalid') return !r.valid;
    return true;
  });

  if (!list.length) {
    $('bcTbody').innerHTML = '<tr><td colspan="' + (cats.length + 2) +
      '" class="empty-cell">没有符合条件的箱号</td></tr>';
    return;
  }

  $('bcTbody').innerHTML = list.map(function (r) {
    var mark = r.valid ? '' : '<span class="bc-invalid" title="ISO 6346 校验位不通过">!</span>';
    var cells = cats.map(function (c) {
      var has = r.present.indexOf(c.id) >= 0;
      return '<td class="' + (has ? 'ok' : 'no') + '">' + (has ? '✓' : '—') + '</td>';
    }).join('');
    return '<tr><td>' + esc(r.box) + mark + '</td>' + cells +
      '<td><span class="badge ' + r.status + '">' + esc(bcStatusText(client, r)) + '</span></td></tr>';
  }).join('');
}

/* ================= 类别配置 ================= */

function bcOpenConfig() {
  var client = bcCurrentClient();
  if (!client) { toast('请先新增客户', 'error'); return; }
  var cats = client.cats || [];

  $('bcCatList').innerHTML = SHIP_CATS.map(function (c) {
    var checked = cats.indexOf(c.id) >= 0 ? ' checked' : '';
    return '<label class="bc-cat-item"><input type="checkbox" value="' + c.id + '"' + checked +
      '> ' + c.name + '</label>';
  }).join('');

  $('bcLooseSel').innerHTML = '<option value="">不允许（严格一致）</option>' +
    SHIP_CATS.map(function (c) {
      return '<option value="' + c.id + '">' + c.name + '</option>';
    }).join('');
  $('bcLooseSel').value = client.loose || '';

  $('bcConfigModal').classList.remove('is-hidden');
}

function bcCloseConfig() {
  $('bcConfigModal').classList.add('is-hidden');
}

function bcSaveConfig() {
  var client = bcCurrentClient();
  if (!client) return;

  var checked = Array.prototype.map.call(
    $('bcCatList').querySelectorAll('input:checked'),
    function (input) { return input.value; }
  );
  if (checked.length < 2) {
    toast('至少勾选两类', 'error');
    return;
  }

  client.cats = SHIP_CATS.filter(function (c) { return checked.indexOf(c.id) >= 0; })
    .map(function (c) { return c.id; });

  var loose = $('bcLooseSel').value;
  client.loose = checked.indexOf(loose) >= 0 ? loose : '';

  saveLocal();
  bcCloseConfig();
  renderBoxCheck();
  toast('配置已保存');
}

/* ================= 文件解析 ================= */

function bcUploadClick(e) {
  var up = e.target.closest('.bc-upbtn');
  if (up) {
    var input = up.parentElement.querySelector('input[type="file"]');
    if (input) input.click();
    return;
  }
  var del = e.target.closest('[data-del-cat]');
  if (del) {
    var catId = del.dataset.delCat;
    var index = Number(del.dataset.delIndex);
    var list = bcFiles(bcState.clientId, catId).slice();
    if (!confirm('删除「' + (list[index] ? list[index].fileName : '') + '」？')) return;
    list.splice(index, 1);
    bcSetFiles(bcState.clientId, catId, list);
    saveLocal();
    renderBoxCheck();
  }
}

function bcUploadChange(e) {
  var input = e.target;
  if (!input || input.type !== 'file') return;
  var catId = input.dataset.cat;
  var files = Array.prototype.slice.call(input.files || []);
  if (!files.length || !catId) return;
  input.value = '';
  bcHandleFiles(catId, files);
}

function bcHandleFiles(catId, files) {
  bcLoadXlsx().then(function () {
    var chain = Promise.resolve();
    var added = [];
    files.forEach(function (file) {
      chain = chain.then(function () {
        return bcParseFile(file).then(function (res) {
          if (!res.boxes.length) {
            toast(file.name + ' 没找到箱号', 'error');
          } else {
            added.push(res);
          }
        });
      });
    });
    return chain.then(function () {
      if (!added.length) { renderBoxCheck(); return; }
      var list = bcFiles(bcState.clientId, catId).slice();
      added.forEach(function (r) { list.push(r); });
      bcSetFiles(bcState.clientId, catId, list);
      saveLocal();
      renderBoxCheck();
      toast('已添加 ' + added.length + ' 个文件');
    });
  }).catch(function (err) {
    toast(err && err.message ? err.message : '解析失败', 'error');
  });
}

function bcLoadXlsx() {
  if (window.XLSX) return Promise.resolve();
  if (bcXlsxPromise) return bcXlsxPromise;
  bcXlsxPromise = new Promise(function (resolve, reject) {
    var script = document.createElement('script');
    script.src = './vendor/xlsx.full.min.js';
    script.onload = function () { resolve(); };
    script.onerror = function () {
      bcXlsxPromise = null;
      reject(new Error('表格解析库加载失败，请刷新后重试'));
    };
    document.head.appendChild(script);
  });
  return bcXlsxPromise;
}

function bcParseFile(file) {
  return file.arrayBuffer().then(function (buffer) {
    var wb = XLSX.read(new Uint8Array(buffer), { type: 'array' });
    var boxes = [];
    var headerRow = 0;
    var headerCol = -1;
    var sheetName = '';

    wb.SheetNames.forEach(function (name) {
      if (headerCol >= 0) return;
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
      var found = null;

      for (var r = 0; r < Math.min(rows.length, 25) && !found; r++) {
        var row = rows[r] || [];
        for (var c = 0; c < row.length; c++) {
          var norm = String(row[c] == null ? '' : row[c]).replace(/\s+/g, '');
          if (norm && BC_HEAD_RE.test(norm)) { found = { r: r, c: c }; break; }
        }
      }
      if (!found) return;

      headerRow = found.r + 1;
      headerCol = found.c;
      sheetName = name;

      // 箱号可能横向铺开（表头合并成一大格，箱号排在右侧多列）。
      // 从表头列往右走，遇到下一个有表头的列就停下，得到箱号区的右边界。
      var headerCells = rows[found.r] || [];
      var endCol = found.c;
      for (var k = found.c + 1; k < Math.min(headerCells.length, found.c + 16); k++) {
        var headText = String(headerCells[k] == null ? '' : headerCells[k]).trim();
        if (headText) break;
        endCol = k;
      }

      for (var i = found.r + 1; i < rows.length; i++) {
        var rowData = rows[i] || [];
        for (var col = found.c; col <= endCol; col++) {
          var text = String(rowData[col] == null ? '' : rowData[col]).toUpperCase();
          BC_BOX_RE.lastIndex = 0;
          var match;
          while ((match = BC_BOX_RE.exec(text))) {
            boxes.push(match[0].replace(/\s+/g, ''));
          }
        }
      }
    });

    return {
      fileName: file.name,
      month: bcMonthFromName(file.name),
      headerRow: headerRow,
      sheet: sheetName,
      boxes: boxes,
      at: Date.now(),
    };
  });
}

function bcMonthFromName(name) {
  var match = String(name).match(/(20\d{2})[\s._\-年\/]?(\d{1,2})(?!\d)/);
  if (!match) return '';
  var month = Number(match[2]);
  if (month < 1 || month > 12) return '';
  return match[1] + '-' + String(month).padStart(2, '0');
}

/* ISO 6346 校验位 */
function bcValidBox(code) {
  if (!/^[A-Z]{4}\d{7}$/.test(code)) return false;
  var sum = 0;
  for (var i = 0; i < 10; i++) {
    var ch = code.charAt(i);
    var value = i < 4 ? BC_LETTER[ch] : Number(ch);
    if (value === undefined) return false;
    sum += value * Math.pow(2, i);
  }
  var check = sum % 11;
  if (check === 10) check = 0;
  return check === Number(code.charAt(10));
}

/* ================= 导出 ================= */

function bcExport() {
  var client = bcCurrentClient();
  if (!client) { toast('还没有客户', 'error'); return; }

  var cats = bcEnabledCats(client);
  var rows = bcAnalyze(client);
  var lines = [['箱号'].concat(cats.map(function (c) { return c.name; }))
    .concat(['状态', '箱号校验'])];

  rows.forEach(function (r) {
    lines.push([r.box]
      .concat(cats.map(function (c) { return r.present.indexOf(c.id) >= 0 ? '有' : '无'; }))
      .concat([bcStatusText(client, r), r.valid ? '正常' : '校验位异常']));
  });

  var csv = lines.map(function (line) {
    return line.map(bcCsvCell).join(',');
  }).join('\r\n');

  var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  var link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = '箱号核对_' + client.name + '_' + todayString() + '.csv';
  link.click();
  setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
}

function bcCsvCell(value) {
  var text = String(value == null ? '' : value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}