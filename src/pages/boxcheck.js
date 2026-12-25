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

var bcState = { clientId: '', filter: 'all', keyword: '', rows: [], page: 1, busy: false, archiveId: '' };
var BC_PAGE_SIZE = 16;
var bcXlsxPromise = null;
var bcHideTimer = null;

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

    <div class="bc-toolbar" id="bcToolbar">
      <div class="bc-field">
        <label for="bcClientSelect">客户</label>
        <select id="bcClientSelect"></select>
      </div>
      <div class="bc-field">
        <label for="bcSearch">搜索箱号</label>
        <input type="search" id="bcSearch" placeholder="输入完整或部分箱号，搜索全部客户">
      </div>
      <button type="button" class="btn btn-ghost bc-work-only" id="bcClientAdd">新增客户</button>
      <button type="button" class="btn btn-ghost bc-work-only" id="bcClientConfig">配置类别</button>
      <button type="button" class="btn btn-ghost bc-work-only" id="bcClientRename">重命名</button>
      <button type="button" class="btn btn-ghost bc-work-only" id="bcClientDelete">删除</button>
      <button type="button" class="btn btn-ghost bc-work-only" id="bcArchiveBtn">归档</button>
      <button type="button" class="btn btn-ghost" id="bcArcLibBtn">归档库</button>
    </div>

    <div class="bc-empty is-hidden" id="bcEmpty">还没有客户。先点「新增客户」，再上传他名下的表。</div>

    <div class="bc-body is-hidden" id="bcBody">
      <div class="bc-arc-banner is-hidden" id="bcArcBanner">
        <div class="bc-arc-info">
          <strong id="bcArcTitle"></strong>
          <span class="bc-arc-meta" id="bcArcMeta"></span>
        </div>
        <button type="button" class="btn btn-ghost" id="bcArcExit">退出归档</button>
      </div>
      <div class="bc-uploads" id="bcUploads"></div>
      <div class="bc-summary" id="bcSummary"></div>
      <div class="bc-tabs" id="bcTabs">
        <button type="button" data-filter="all" class="on">全部</button>
        <button type="button" data-filter="missing">缺失</button>
        <button type="button" data-filter="dup">重复箱号</button>
        <button type="button" data-filter="invalid">校验位异常</button>
        <button type="button" data-filter="flagged">异常勾选</button>
      </div>
      <div class="table-card">
        <div class="table-scroll">
          <table class="data-table bc-table">
            <thead id="bcThead"></thead>
            <tbody id="bcTbody"></tbody>
          </table>
        </div>
        <div class="pager" id="bcPager" hidden>
          <span class="pager-total" id="bcPagerTotal"></span>
          <button type="button" class="pager-btn" id="bcPrevBtn">‹ 上一页</button>
          <span class="pager-info" id="bcPagerInfo"></span>
          <button type="button" class="pager-btn" id="bcNextBtn">下一页 ›</button>
        </div>
      </div>
    </div>

    <div class="bc-loading is-hidden" id="bcLoading">
      <div class="bc-loading-card">
        <div class="bc-loading-head">
          <div class="bc-spinner"></div>
          <div class="bc-loading-title">
            <div class="bc-loading-text" id="bcLoadingText">正在解析…</div>
            <div class="bc-loading-sub" id="bcLoadingSub"></div>
          </div>
          <span class="bc-loading-pct" id="bcLoadingPct">0%</span>
        </div>
        <div class="bc-bar"><i id="bcBarFill"></i></div>
        <div class="bc-loading-note">后台解析中，可继续操作</div>
      </div>
    </div>
  `,

  css: `
.bc-toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 14px 18px; margin-bottom: 14px; }
.bc-field label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 4px; }
.bc-field select { height: 32px; padding: 0 9px; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-family: inherit; font-size: 13px; min-width: 180px; outline: none; }
.bc-field select:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(42, 91, 224, 0.1); }
.bc-field input { height: 32px; width: 180px; padding: 0 9px; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-family: inherit; font-size: 13px; outline: none; }
.bc-field input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(42, 91, 224, 0.1); }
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
.bc-file .cnt { flex-shrink: 0; color: var(--ink-soft); font-variant-numeric: tabular-nums; }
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
.bc-table td.na { color: #d7dee9; }
.bc-table .badge { display: inline-block; padding: 1px 8px; border-radius: 10px; font-size: 11.5px; }
.bc-table .badge.ok { background: rgba(10, 143, 92, 0.12); color: #0a8f5c; }
.bc-table .badge.missing { background: #fff1f0; color: #c2410c; }
.bc-invalid { margin-left: 5px; color: #c2410c; font-size: 11px; }
.bc-dup { margin-left: 6px; padding: 0 6px; border-radius: 9px; background: #f5f3ff; color: #7c3aed; font-size: 11px; white-space: nowrap; }
.bc-dup-n { margin-left: 3px; color: #7c3aed; font-size: 11px; }
.bc-src { font-size: 11.5px; color: #6b7280; line-height: 1.7; }
.bc-src-item { display: inline-block; margin-right: 8px; white-space: nowrap; }
.bc-loading { position: fixed; right: 22px; bottom: 22px; z-index: 60; width: 320px; max-width: calc(100vw - 32px); pointer-events: none; }
.bc-loading-card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 13px 15px 12px; box-shadow: 0 12px 32px rgba(15, 23, 42, .16); }
.bc-loading-head { display: flex; align-items: flex-start; gap: 10px; }
.bc-spinner { flex-shrink: 0; width: 18px; height: 18px; margin-top: 1px; border: 2.5px solid #e5e7eb; border-top-color: #2a5be0; border-radius: 50%; animation: bc-spin .8s linear infinite; }
@keyframes bc-spin { to { transform: rotate(360deg); } }
.bc-loading-title { flex: 1; min-width: 0; }
.bc-loading-text { font-size: 13px; font-weight: 600; color: #111827; }
.bc-loading-sub { margin-top: 3px; font-size: 11.5px; color: #6b7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bc-loading-pct { flex-shrink: 0; font-size: 12.5px; font-weight: 600; color: var(--primary); font-variant-numeric: tabular-nums; }
.bc-bar { height: 4px; margin-top: 10px; border-radius: 99px; background: #eef1f6; overflow: hidden; }
.bc-bar > i { display: block; height: 100%; width: 0; border-radius: 99px; background: #2a5be0; transition: width .2s ease; }
.bc-loading-note { margin-top: 8px; font-size: 11px; color: #9aa7b8; }
.bc-flag { width: 54px; text-align: center; }
.bc-note { min-width: 110px; max-width: 220px; cursor: text; }
.bc-note:empty:hover::after { content: '双击填写'; color: #b6c0cd; font-size: 11px; }
.bc-note.is-readonly { cursor: default; }
.bc-note.is-readonly:empty:hover::after { content: ''; }
.bc-note-input { width: 100%; height: 26px; padding: 0 7px; border: 1px solid var(--primary); border-radius: 6px; font-family: inherit; font-size: 12.5px; outline: none; }
.bc-flagbox { width: 15px; height: 15px; cursor: pointer; accent-color: #dc2626; }
.bc-table tr.is-abnormal td { background: #fff6f6; }

.bc-cat-list { display: flex; flex-direction: column; gap: 10px; margin: 6px 0 4px; }
.bc-cat-item { display: flex; align-items: center; gap: 8px; font-size: 13.5px; }

.bc-toolbar.is-archive .bc-work-only { display: none; }
.bc-arc-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; background: #fff8e6; border: 1px solid #f1dfb2; border-radius: 12px; padding: 12px 16px; margin-bottom: 14px; }
.bc-arc-info { display: flex; flex-direction: column; gap: 3px; font-size: 13px; color: #6b4e14; }
.bc-arc-info strong { font-weight: 600; }
.bc-arc-meta { font-size: 11.5px; color: #9a7c43; }
.bc-arc-label { display: block; font-size: 12px; color: var(--muted); margin: 12px 0 6px; }
.modal-arc-lib { width: 580px; }
.bc-arc-list { display: flex; flex-direction: column; gap: 8px; max-height: 52vh; overflow: auto; }
.bc-arc-item { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; background: #fbfcfe; }
.bc-arc-item-top { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.bc-arc-item-title { font-size: 13.5px; font-weight: 600; color: var(--ink); }
.bc-arc-item-meta { font-size: 11.5px; color: var(--muted); }
.bc-arc-item-acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.bc-arc-btn { height: 27px; padding: 0 11px; border: 1px solid var(--line); border-radius: 7px; background: #fff; color: #334155; font-family: inherit; font-size: 12px; cursor: pointer; }
.bc-arc-btn:hover { border-color: var(--primary); color: var(--primary); }
.bc-arc-btn.danger { color: #c2410c; }
.bc-arc-btn.danger:hover { border-color: #c2410c; }
.bc-arc-empty { padding: 28px 0; text-align: center; color: var(--muted); font-size: 13px; }

.modal-narrow { width: 420px; }
.bc-name-input { width: 100%; height: 38px; padding: 0 12px; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-family: inherit; font-size: 14px; outline: none; }
.bc-name-input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(42, 91, 224, 0.1); }

@media (max-width: 640px) {
  .bc-toolbar { padding: 12px; gap: 8px; }
  .bc-field { flex: 1 1 100%; }
  .bc-field select,
  .bc-field input { width: 100%; min-width: 0; }
  .bc-toolbar .btn { flex: 1 1 calc(50% - 4px); padding: 0 10px; }
  .bc-uploads { grid-template-columns: 1fr; }
  .bc-summary { font-size: 12.5px; }
  .bc-tabs button { padding: 0 10px; }
  .bc-loading { right: 12px; bottom: 12px; left: 12px; width: auto; max-width: none; }
  .bc-arc-banner { flex-direction: column; align-items: flex-start; }
  .bc-arc-list { max-height: 56vh; }
}
  `,

  init: function () {
    $('bcClientSelect').addEventListener('change', function () {
      bcState.archiveId = '';
      bcState.clientId = this.value;
      bcState.filter = 'all';
      bcState.page = 1;
      renderBoxCheck();
    });
    $('bcSearch').addEventListener('input', function () {
      bcState.keyword = this.value.toUpperCase().replace(/\s+/g, '');
      bcState.page = 1;
      bcRefresh();
    });
    $('bcClientAdd').addEventListener('click', function () { bcOpenNameModal('add'); });
    $('bcClientRename').addEventListener('click', function () { bcOpenNameModal('rename'); });
    $('bcClientDelete').addEventListener('click', bcDeleteClient);
    $('bcClientConfig').addEventListener('click', bcOpenConfig);
    $('bcExportBtn').addEventListener('click', bcExport);
    $('bcArchiveBtn').addEventListener('click', bcOpenArchiveModal);
    $('bcArcLibBtn').addEventListener('click', bcOpenArcLib);
    $('bcArcExit').addEventListener('click', bcExitArchive);

    $('bcArchiveClose').addEventListener('click', bcCloseArchiveModal);
    $('bcArchiveCancel').addEventListener('click', bcCloseArchiveModal);
    $('bcArchiveSave').addEventListener('click', bcSaveArchive);
    $('bcArchiveModal').addEventListener('click', function (e) {
      if (e.target.id === 'bcArchiveModal') bcCloseArchiveModal();
    });

    $('bcArcLibClose').addEventListener('click', bcCloseArcLib);
    $('bcArcLibDone').addEventListener('click', bcCloseArcLib);
    $('bcArcLibModal').addEventListener('click', function (e) {
      if (e.target.id === 'bcArcLibModal') bcCloseArcLib();
    });
    $('bcArcList').addEventListener('click', bcArcListClick);

    $('bcPrevBtn').addEventListener('click', function () { bcGotoPage(bcState.page - 1); });
    $('bcNextBtn').addEventListener('click', function () { bcGotoPage(bcState.page + 1); });

    $('bcTabs').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-filter]');
      if (!btn) return;
      bcState.filter = btn.dataset.filter;
      bcState.page = 1;
      renderBoxCheck();
    });

    $('bcTbody').addEventListener('dblclick', function (e) {
      var cell = e.target.closest('.bc-note');
      if (!cell) return;
      e.preventDefault();
      editBcNote(cell);
    });

    $('bcUploads').addEventListener('click', bcUploadClick);
    $('bcUploads').addEventListener('change', bcUploadChange);

    $('bcTbody').addEventListener('change', function (e) {
      var box = e.target.closest('.bc-flagbox');
      if (!box) return;
      if (bcCurrentArchive()) {
        box.checked = !box.checked;
        toast('归档为只读，恢复回工作区后才能修改', 'error');
        return;
      }
      var clientId = box.dataset.client || bcState.clientId;
      var client = bcClients().filter(function (c) { return c.id === clientId; })[0];
      if (!client) return;
      var flags = bcFlags(client);
      if (box.checked) flags[box.dataset.box] = 1;
      else delete flags[box.dataset.box];
      saveLocal();
      if (bcState.filter === 'flagged') {
        bcRefresh();
        return;
      }
      box.closest('tr').classList.toggle('is-abnormal', box.checked);
    });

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
      if (!$('bcNameModal').classList.contains('is-hidden')) { bcCloseNameModal(); return; }
      if (!$('bcArchiveModal').classList.contains('is-hidden')) { bcCloseArchiveModal(); return; }
      if (!$('bcArcLibModal').classList.contains('is-hidden')) bcCloseArcLib();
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

/* 取客户启用的类别，老数据/异常配置按全部四类兜底 */
function bcCatsOf(client) {
  if (!Array.isArray(client.cats) || client.cats.length < 2) return SHIP_CATS;
  return bcEnabledCats(client);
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

function bcFiles(clientId, catId, docs) {
  docs = docs || bcActiveDocs();
  var list = docs[clientId + '|' + catId];
  return Array.isArray(list) ? list : [];
}

function bcSetFiles(clientId, catId, list) {
  var docs = db.ship_docs || (db.ship_docs = {});
  if (list && list.length) docs[clientId + '|' + catId] = list;
  else delete docs[clientId + '|' + catId];
}

/* ================= 归档 ================= */

function bcArchives() {
  if (!Array.isArray(db.ship_archives)) db.ship_archives = [];
  return db.ship_archives;
}

function bcCurrentArchive() {
  if (!bcState.archiveId) return null;
  return bcArchives().filter(function (a) { return a.id === bcState.archiveId; })[0] || null;
}

/* 当前显示的数据来源：归档视图读归档，工作区读 db */
function bcActiveDocs() {
  var arc = bcCurrentArchive();
  return arc ? arc.docs : (db.ship_docs || (db.ship_docs = {}));
}

/* 当前显示的客户：归档视图用归档快照里的客户 */
function bcViewClient() {
  var arc = bcCurrentArchive();
  return arc ? arc.client : bcCurrentClient();
}

function bcExitArchive() {
  bcState.archiveId = '';
  bcState.filter = 'all';
  bcState.page = 1;
  renderBoxCheck();
}

function bcUnionBoxes(clientId, catId, docs) {
  var set = {};
  bcFiles(clientId, catId, docs).forEach(function (f) {
    (f.boxes || []).forEach(function (b) { set[b] = true; });
  });
  return set;
}

/* ================= 渲染 ================= */

function renderBoxCheck() {
  var clients = bcClients();
  var arc = bcCurrentArchive();
  var select = $('bcClientSelect');

  if (!clients.some(function (c) { return c.id === bcState.clientId; })) {
    bcState.clientId = clients.length ? clients[0].id : '';
  }
  select.innerHTML = clients.length
    ? clients.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.name) + '</option>';
    }).join('')
    : '<option value="">（无客户）</option>';
  select.value = bcState.clientId;

  // 归档视图：只读展示归档快照，不显示上传区
  if (arc) {
    $('bcEmpty').classList.add('is-hidden');
    $('bcBody').classList.remove('is-hidden');
    $('bcArcBanner').classList.remove('is-hidden');
    $('bcToolbar').classList.add('is-archive');
    $('bcUploads').classList.add('is-hidden');
    $('bcArcTitle').textContent = '归档：' + arc.label + ' · ' + arc.client.name;
    $('bcArcMeta').textContent = '归档于 ' + bcArcDate(arc.createdAt) + '，只读，可导出或恢复回工作区';
    $('bcSearch').placeholder = '在归档中搜索箱号';
    bcRefresh();
    return;
  }

  $('bcArcBanner').classList.add('is-hidden');
  $('bcToolbar').classList.remove('is-archive');
  $('bcUploads').classList.remove('is-hidden');
  $('bcSearch').placeholder = '输入完整或部分箱号，搜索全部客户';

  if (!clients.length) {
    bcState.clientId = '';
    $('bcEmpty').classList.remove('is-hidden');
    $('bcBody').classList.add('is-hidden');
    return;
  }

  $('bcEmpty').classList.add('is-hidden');
  $('bcBody').classList.remove('is-hidden');

  var client = bcCurrentClient();
  if (!client) return;

  // 老数据或异常配置兜底
  if (!Array.isArray(client.cats) || client.cats.length < 2) {
    client.cats = SHIP_CATS.map(function (c) { return c.id; });
  }

  renderBcUploads(client);
  bcRefresh();
}

/* 重新计算并渲染统计与表格（上传、搜索、筛选、翻页共用） */
function bcRefresh() {
  var client = bcViewClient();
  if (!client) return;

  bcState.rows = bcAnalyze(client);
  bcSortRows(bcState.rows);
  bcState.searchRows = bcState.keyword ? bcSearchRows() : null;
  renderBcSummary(client, bcState.rows);
  renderBcTable(client, bcState.rows);
}

/* 排序：先按来源文件（预录表优先，同一份文件的挨在一起），再按箱号 */
function bcSourceSortKey(r) {
  var byCat = {};
  r.sources.forEach(function (s) {
    var labels = [];
    s.files.forEach(function (f) {
      var label = bcSourceLabel(f);
      if (label && labels.indexOf(label) < 0) labels.push(label);
    });
    byCat[s.id] = labels.sort().join('、');
  });
  return [byCat.quote || '', byCat.release || '', byCat.freight || '', byCat.yard || ''].join('|');
}

function bcSortRows(rows) {
  rows.forEach(function (r) {
    r._srcKey = bcSourceSortKey(r);
  });
  rows.sort(function (a, b) {
    if (a._srcKey !== b._srcKey) return a._srcKey < b._srcKey ? -1 : 1;
    if (a.box === b.box) return 0;
    return a.box < b.box ? -1 : 1;
  });
}

/* 跨全部客户按箱号搜索 */
function bcSearchRows() {
  var list = [];
  var arc = bcCurrentArchive();

  // 归档视图：只在归档内搜索
  if (arc) {
    bcAnalyze(arc.client, arc.docs).forEach(function (r) {
      if (r.box.indexOf(bcState.keyword) >= 0) {
        r.client = arc.client;
        list.push(r);
      }
    });
    list.sort(function (a, b) { return a.box < b.box ? -1 : 1; });
    return list;
  }

  bcClients().forEach(function (c) {
    if (!Array.isArray(c.cats) || c.cats.length < 2) {
      c.cats = SHIP_CATS.map(function (x) { return x.id; });
    }
    bcAnalyze(c).forEach(function (r) {
      if (r.box.indexOf(bcState.keyword) >= 0) {
        r.client = c;
        list.push(r);
      }
    });
  });
  list.sort(function (a, b) {
    if (a.box !== b.box) return a.box < b.box ? -1 : 1;
    return a.client.name < b.client.name ? -1 : 1;
  });
  return list;
}

/* 当前筛选标签是否命中这一行 */
function bcMatchFilter(r) {
  if (bcState.filter === 'missing') return r.status === 'missing';
  if (bcState.filter === 'dup') return r.dup.length > 0;
  if (bcState.filter === 'invalid') return !r.valid;
  if (bcState.filter === 'flagged') {
    var client = r.client || bcViewClient();
    if (!client) return false;
    return !!bcFlags(client)[r.box];
  }
  return true;
}

function renderBcUploads(client) {
  var cats = bcEnabledCats(client);
  $('bcUploads').innerHTML = cats.map(function (cat) {
    var files = bcFiles(client.id, cat.id);
    var count = Object.keys(bcUnionBoxes(client.id, cat.id)).length;
    var list = files.map(function (f, i) {
      var n = (f.boxes || []).length;
      return '<div class="bc-file">' +
        '<span class="nm" title="' + esc(f.fileName) + '">' + esc(f.fileName) + '</span>' +
        (f.month ? '<span class="mo">' + esc(f.month) + '</span>' : '') +
        '<span class="cnt">' + n + ' 箱</span>' +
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

function bcAnalyze(client, docs) {
  var cats = bcEnabledCats(client);
  var catMap = {};
  var srcMap = {};

  cats.forEach(function (cat) {
    var counts = {};
    var srcs = {};
    bcFiles(client.id, cat.id, docs).forEach(function (f) {
      (f.boxes || []).forEach(function (box) {
        counts[box] = (counts[box] || 0) + 1;
        if (!srcs[box]) srcs[box] = [];
        srcs[box].push({ name: f.fileName || f.name || '', month: f.month || '' });
      });
    });
    catMap[cat.id] = counts;
    srcMap[cat.id] = srcs;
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
      .map(function (c) { return { id: c.id, count: catMap[c.id][box] }; });

    var status = missing.length ? 'missing' : 'ok';

    var sources = present.map(function (cid) {
      return { id: cid, files: srcMap[cid][box] || [] };
    });

    return {
      box: box,
      present: present,
      missing: missing,
      dup: dup,
      status: status,
      valid: bcValidBox(box),
      sources: sources,
    };
  }).sort(function (a, b) {
    var rank = { missing: 0, ok: 1 };
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    return a.box < b.box ? -1 : 1;
  });
}

function bcStatusText(client, row) {
  if (row.status === 'ok') return '齐全';
  return '缺' + row.missing.map(bcCatName).join('、');
}

function bcFlags(client) {
  if (!client.flags || typeof client.flags !== 'object') client.flags = {};
  return client.flags;
}

/** 备注：按「客户 + 箱号」保存 */
function bcNotes(client) {
  if (!client.notes || typeof client.notes !== 'object') client.notes = {};
  return client.notes;
}

/** 双击备注单元格进入编辑 */
function editBcNote(cell) {
  if (!cell || cell.querySelector('input')) return;
  if (bcCurrentArchive()) {
    toast('归档为只读，恢复回工作区后才能修改', 'error');
    return;
  }
  var client = bcClients().filter(function (c) { return c.id === cell.dataset.client; })[0];
  if (!client) return;
  var notes = bcNotes(client);
  var code = cell.dataset.box;
  var input = document.createElement('input');
  input.type = 'text';
  input.className = 'bc-note-input';
  input.value = notes[code] || '';
  cell.innerHTML = '';
  cell.appendChild(input);
  input.focus();
  input.select();

  var done = false;
  function finish(save) {
    if (done) return;
    done = true;
    if (save) {
      var value = input.value.trim();
      if (value) notes[code] = value;
      else delete notes[code];
      saveLocal();
    }
    var text = notes[code] || '';
    cell.innerHTML = esc(text);
    cell.title = text ? text : '双击编辑备注';
  }

  input.addEventListener('blur', function () { finish(true); });
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      input.blur();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      finish(false);
    }
  });
}

function bcSourceLabel(file) {
  if (!file) return '';
  return file.fileName || file.name || '';
}

function bcSourcePlain(row) {
  return row.sources.map(function (s) {
    var labels = [];
    s.files.forEach(function (f) {
      var label = bcSourceLabel(f);
      if (labels.indexOf(label) < 0) labels.push(label);
    });
    return bcCatName(s.id) + ' ' + labels.join('、');
  }).join('；');
}

function renderBcSummary(client, rows) {
  Array.prototype.forEach.call($('bcTabs').querySelectorAll('button'), function (btn) {
    btn.classList.toggle('on', btn.dataset.filter === bcState.filter);
  });

  // 搜索时展示全部客户的命中情况，不显示单个客户的统计
  if (bcState.keyword) {
    var all = bcState.searchRows || [];
    var scope = bcCurrentArchive() ? '归档内' : '全部客户';
    var html = '<span class="pill info">' + scope + '匹配「' + esc(bcState.keyword) +
      '」 <strong>' + all.length + '</strong> 条</span>';
    if (bcState.filter !== 'all') {
      html += '<span class="pill">当前筛选 <strong>' + all.filter(bcMatchFilter).length + '</strong> 条</span>';
    }
    $('bcSummary').innerHTML = html;
    return;
  }

  var cats = bcEnabledCats(client);
  var pills = cats.map(function (cat) {
    var count = Object.keys(bcUnionBoxes(client.id, cat.id)).length;
    return '<span class="pill">' + cat.name + ' <strong>' + count + '</strong> 箱</span>';
  });

  var missing = rows.filter(function (r) { return r.status === 'missing'; }).length;
  var dup = rows.filter(function (r) { return r.dup.length > 0; }).length;
  var invalid = rows.filter(function (r) { return !r.valid; }).length;

  pills.push('<span class="pill' + (missing ? ' warn' : '') + '">缺失 <strong>' + missing + '</strong></span>');
  if (dup) pills.push('<span class="pill info">重复箱号 <strong>' + dup + '</strong></span>');
  if (invalid) pills.push('<span class="pill warn">校验位异常 <strong>' + invalid + '</strong></span>');

  $('bcSummary').innerHTML = pills.join('');
}

function renderBcTable(client, rows) {
  var searching = !!bcState.keyword;
  var list;

  if (searching) {
    list = (bcState.searchRows || []).filter(bcMatchFilter);
  } else {
    list = rows.filter(bcMatchFilter);
  }

  // 搜索时按命中客户实际启用的类别取并集，未启用的类别在行里显示「·」
  var cats;
  if (searching) {
    var seen = {};
    list.forEach(function (r) {
      bcCatsOf(r.client).forEach(function (c) { seen[c.id] = true; });
    });
    cats = SHIP_CATS.filter(function (c) { return seen[c.id]; });
    if (!cats.length) cats = bcCatsOf(client);
  } else {
    cats = bcEnabledCats(client);
  }

  var showClient = searching && !bcCurrentArchive();

  $('bcThead').innerHTML = '<tr>' + (showClient ? '<th>客户</th>' : '') + '<th>箱号</th>' +
    cats.map(function (c) { return '<th>' + c.name + '</th>'; }).join('') +
    '<th>来源文件</th><th>状态</th><th>备注</th><th>异常</th></tr>';

  var colspan = cats.length + 5 + (showClient ? 1 : 0);

  if (!list.length) {
    $('bcTbody').innerHTML = '<tr><td colspan="' + colspan +
      '" class="empty-cell">没有符合条件的箱号</td></tr>';
    bcUpdatePager(0, 0);
    return;
  }

  var totalPages = Math.ceil(list.length / BC_PAGE_SIZE);
  if (bcState.page > totalPages) bcState.page = totalPages;
  if (bcState.page < 1) bcState.page = 1;
  var start = (bcState.page - 1) * BC_PAGE_SIZE;
  var pageRows = list.slice(start, start + BC_PAGE_SIZE);

  $('bcTbody').innerHTML = pageRows.map(function (r) {
    var rowClient = searching ? r.client : client;
    var rowCatIds = bcCatsOf(rowClient).map(function (c) { return c.id; });

    var mark = r.valid ? '' : '<span class="bc-invalid" title="ISO 6346 校验位不通过">!</span>';
    var dupMark = '';
    if (r.dup.length) {
      var tip = r.dup.map(function (d) {
        return bcCatName(d.id) + ' 出现 ' + d.count + ' 次';
      }).join('，');
      dupMark = '<span class="bc-dup" title="' + esc(tip) + '">重复</span>';
    }
    var cells = cats.map(function (c) {
      if (rowCatIds.indexOf(c.id) < 0) {
        return '<td class="na" title="该客户未启用此类表">·</td>';
      }
      var has = r.present.indexOf(c.id) >= 0;
      var times = 0;
      r.dup.forEach(function (d) { if (d.id === c.id) times = d.count; });
      var label = has ? '✓' : '—';
      if (times > 1) label += '<span class="bc-dup-n">×' + times + '</span>';
      return '<td class="' + (has ? 'ok' : 'no') + '">' + label + '</td>';
    }).join('');
    var srcText = r.sources.map(function (s) {
      var labels = [];
      s.files.forEach(function (f) {
        var lb = bcSourceLabel(f);
        if (labels.indexOf(lb) < 0) labels.push(lb);
      });
      return '<span class="bc-src-item">' + bcCatName(s.id) + ' ' + esc(labels.join('、')) + '</span>';
    }).join('');
    var srcTip = r.sources.map(function (s) {
      return bcCatName(s.id) + '：' + s.files.map(function (f) { return bcSourceLabel(f); }).join('、');
    }).join('\n');

    var flagged = !!bcFlags(rowClient)[r.box];
    var note = bcNotes(rowClient)[r.box] || '';
    var readonly = !!bcCurrentArchive();

    return '<tr' + (flagged ? ' class="is-abnormal"' : '') + '>' +
      (showClient ? '<td>' + esc(rowClient.name) + '</td>' : '') +
      '<td>' + esc(r.box) + mark + dupMark + '</td>' + cells +
      '<td class="bc-src" title="' + esc(srcTip) + '">' + srcText + '</td>' +
      '<td><span class="badge ' + r.status + '">' + esc(bcStatusText(rowClient, r)) + '</span></td>' +
      '<td class="bc-note' + (readonly ? ' is-readonly' : '') + '" title="' +
      (readonly ? '归档只读' : '双击编辑备注') + '" data-box="' + esc(r.box) +
      '" data-client="' + esc(rowClient.id) + '">' + esc(note) + '</td>' +
      '<td class="bc-flag"><input type="checkbox" class="bc-flagbox" data-box="' + esc(r.box) +
      '" data-client="' + esc(rowClient.id) + '"' +
      (flagged ? ' checked' : '') + (readonly ? ' disabled' : '') + '></td></tr>';
  }).join('');

  bcUpdatePager(list.length, totalPages);
}

function bcUpdatePager(total, totalPages) {
  var pager = $('bcPager');
  if (!totalPages) { pager.hidden = true; return; }
  pager.hidden = totalPages <= 1;
  $('bcPagerTotal').textContent = '共 ' + total + ' 条';
  $('bcPagerInfo').textContent = bcState.page + ' / ' + totalPages;
  $('bcPrevBtn').disabled = bcState.page <= 1;
  $('bcNextBtn').disabled = bcState.page >= totalPages;
}

function bcGotoPage(page) {
  bcState.page = page;
  var client = bcViewClient();
  if (client) renderBcTable(client, bcState.rows);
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

  saveLocal();
  bcCloseConfig();
  renderBoxCheck();
  toast('配置已保存');
}

/* ================= 归档操作 ================= */

function bcArcDate(ts) {
  if (!ts) return '';
  var d = new Date(ts);
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

/* 取出该客户工作区的全部上传文件（引用即可，随后会从工作区移除） */
function bcArchiveSnapshot(client) {
  var docs = db.ship_docs || {};
  var picked = {};
  Object.keys(docs).forEach(function (key) {
    if (key.indexOf(client.id + '|') === 0) picked[key] = docs[key];
  });
  return picked;
}

function bcArchiveStats(docs) {
  docs = docs || {};
  var files = 0;
  var unique = {};
  Object.keys(docs).forEach(function (key) {
    (docs[key] || []).forEach(function (f) {
      files++;
      (f.boxes || []).forEach(function (b) { unique[b] = 1; });
    });
  });
  return { files: files, unique: Object.keys(unique).length };
}

function bcOpenArchiveModal() {
  if (bcCurrentArchive()) { toast('请先退出归档视图'); return; }
  var client = bcCurrentClient();
  if (!client) { toast('请先新增客户', 'error'); return; }

  var docs = bcArchiveSnapshot(client);
  var stats = bcArchiveStats(docs);
  if (!stats.files) {
    toast('「' + client.name + '」还没有上传任何表格', 'error');
    return;
  }

  // 归档名默认取文件里最近的年份
  var months = [];
  Object.keys(docs).forEach(function (key) {
    (docs[key] || []).forEach(function (f) { if (f.month) months.push(f.month); });
  });
  months.sort();
  var year = months.length ? months[months.length - 1].slice(0, 4) : String(new Date().getFullYear());

  $('bcArchiveDesc').textContent = '客户「' + client.name + '」：' + stats.files +
    ' 个文件，' + stats.unique + ' 个箱号。归档后工作区清空，之后可在归档库查看、导出或恢复。';
  $('bcArchiveName').value = year + '年';
  $('bcArchiveModal').classList.remove('is-hidden');
  $('bcArchiveName').focus();
  $('bcArchiveName').select();
}

function bcCloseArchiveModal() {
  $('bcArchiveModal').classList.add('is-hidden');
}

function bcSaveArchive() {
  var client = bcCurrentClient();
  if (!client) return;
  var label = $('bcArchiveName').value.trim();
  if (!label) { toast('请输入归档名称', 'error'); return; }

  var docs = bcArchiveSnapshot(client);
  if (!Object.keys(docs).length) { toast('没有可归档的文件', 'error'); return; }

  bcArchives().push({
    id: 'a' + Date.now(),
    label: label,
    createdAt: Date.now(),
    client: {
      id: client.id,
      name: client.name,
      cats: (client.cats || []).slice(),
      flags: client.flags || {},
      notes: client.notes || {},
    },
    docs: docs,
  });

  // 清空该客户的工作区（保留客户与类别配置）
  var allDocs = db.ship_docs || {};
  Object.keys(allDocs).forEach(function (key) {
    if (key.indexOf(client.id + '|') === 0) delete allDocs[key];
  });
  client.flags = {};
  client.notes = {};

  saveLocal();
  bcCloseArchiveModal();
  bcState.filter = 'all';
  bcState.page = 1;
  renderBoxCheck();
  toast('已归档到「' + label + '」');
}

function bcOpenArcLib() {
  renderBcArcList();
  $('bcArcLibModal').classList.remove('is-hidden');
}

function bcCloseArcLib() {
  $('bcArcLibModal').classList.add('is-hidden');
}

function renderBcArcList() {
  var list = bcArchives().slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
  if (!list.length) {
    $('bcArcList').innerHTML = '<div class="bc-arc-empty">还没有归档。点「归档」可把当前客户的整年数据存入这里。</div>';
    return;
  }
  $('bcArcList').innerHTML = list.map(function (a) {
    var stats = bcArchiveStats(a.docs);
    var name = a.client ? a.client.name : '';
    return '<div class="bc-arc-item">' +
      '<div class="bc-arc-item-top">' +
      '<span class="bc-arc-item-title">' + esc(a.label) + ' · ' + esc(name) + '</span>' +
      '<span class="bc-arc-item-meta">' + bcArcDate(a.createdAt) + '</span>' +
      '</div>' +
      '<div class="bc-arc-item-meta">' + stats.files + ' 个文件 · ' + stats.unique + ' 个箱号</div>' +
      '<div class="bc-arc-item-acts">' +
      '<button type="button" class="bc-arc-btn" data-act="view" data-id="' + a.id + '">查看</button>' +
      '<button type="button" class="bc-arc-btn" data-act="export" data-id="' + a.id + '">导出 CSV</button>' +
      '<button type="button" class="bc-arc-btn" data-act="restore" data-id="' + a.id + '">恢复到工作区</button>' +
      '<button type="button" class="bc-arc-btn danger" data-act="del" data-id="' + a.id + '">删除</button>' +
      '</div></div>';
  }).join('');
}

function bcArcListClick(e) {
  var btn = e.target.closest('[data-act]');
  if (!btn) return;
  var arc = bcArchives().filter(function (a) { return a.id === btn.dataset.id; })[0];
  if (!arc) return;
  var act = btn.dataset.act;
  if (act === 'view') bcViewArchive(arc);
  else if (act === 'export') bcExport(arc);
  else if (act === 'restore') bcRestoreArchive(arc);
  else if (act === 'del') bcDeleteArchive(arc);
}

function bcViewArchive(arc) {
  bcState.archiveId = arc.id;
  bcState.clientId = arc.client.id;
  bcState.filter = 'all';
  bcState.keyword = '';
  bcState.page = 1;
  $('bcSearch').value = '';
  bcCloseArcLib();
  renderBoxCheck();
}

function bcRestoreArchive(arc) {
  var target = bcClients().filter(function (c) { return c.id === arc.client.id; })[0] || null;
  var name = target ? target.name : arc.client.name;
  if (!confirm('恢复会把归档「' + arc.label + '」的文件、备注、异常勾选放回「' + name +
    '」的工作区，并覆盖该客户现有的数据。\n归档本身会从归档库移出，确定继续吗？')) return;

  if (!target) {
    target = { id: arc.client.id, name: arc.client.name, cats: (arc.client.cats || []).slice() };
    bcClients().push(target);
  }

  var docs = db.ship_docs || (db.ship_docs = {});
  Object.keys(docs).forEach(function (key) {
    if (key.indexOf(target.id + '|') === 0) delete docs[key];
  });
  Object.keys(arc.docs || {}).forEach(function (key) { docs[key] = arc.docs[key]; });

  target.cats = (arc.client.cats || []).slice();
  target.flags = arc.client.flags || {};
  target.notes = arc.client.notes || {};

  db.ship_archives = bcArchives().filter(function (a) { return a.id !== arc.id; });
  bcState.archiveId = '';
  bcState.clientId = target.id;
  bcState.filter = 'all';
  bcState.keyword = '';
  $('bcSearch').value = '';

  saveLocal();
  bcCloseArcLib();
  renderBoxCheck();
  toast('已恢复到工作区');
}

function bcDeleteArchive(arc) {
  if (!confirm('删除归档「' + arc.label + ' · ' + (arc.client ? arc.client.name : '') +
    '」？删除后无法恢复。')) return;
  db.ship_archives = bcArchives().filter(function (a) { return a.id !== arc.id; });
  if (bcState.archiveId === arc.id) {
    bcState.archiveId = '';
    bcState.filter = 'all';
    bcState.page = 1;
  }
  saveLocal();
  renderBcArcList();
  renderBoxCheck();
  toast('归档已删除');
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
  if (!files.length) return;
  if (bcState.busy) { toast('正在解析，请稍候'); return; }

  bcState.busy = true;
  var clientId = bcState.clientId;
  var total = files.length;
  var done = 0;
  var added = [];

  bcShowProgress('正在加载解析组件…', '', 4);

  bcLoadXlsx().then(function () {
    var chain = Promise.resolve();
    files.forEach(function (file, idx) {
      chain = chain.then(function () {
        bcShowProgress('正在解析 ' + (idx + 1) + ' / ' + total, file.name,
          4 + Math.round((idx / total) * 92));
        return bcYield().then(function () {
          return bcParseFile(file);
        }).then(function (res) {
          if (!res.boxes.length) {
            toast(file.name + ' 没找到箱号', 'error');
          } else {
            added.push(res);
          }
          done++;
          bcShowProgress('已解析 ' + done + ' / ' + total, file.name,
            4 + Math.round((done / total) * 92));
        });
      });
    });
    return chain;
  }).then(function () {
    if (added.length) {
      var list = bcFiles(clientId, catId).slice();
      added.forEach(function (r) { list.push(r); });
      bcSetFiles(clientId, catId, list);
      saveLocal();
    }
    bcFinishParse('解析完成');
    renderBoxCheck();
    if (added.length) toast('已添加 ' + added.length + ' 个文件');
  }).catch(function (err) {
    bcFinishParse();
    toast(err && err.message ? err.message : '解析失败', 'error');
  });
}

function bcFinishParse(doneText) {
  bcState.busy = false;
  if (!doneText) {
    bcHideProgress();
    return;
  }
  $('bcLoadingText').textContent = doneText;
  $('bcLoadingSub').textContent = '';
  $('bcLoadingPct').textContent = '100%';
  $('bcBarFill').style.width = '100%';
  clearTimeout(bcHideTimer);
  bcHideTimer = setTimeout(bcHideProgress, 1200);
}

function bcShowProgress(text, sub, percent) {
  var el = $('bcLoading');
  if (!el) return;
  clearTimeout(bcHideTimer);
  var value = Math.max(0, Math.min(100, percent || 0));
  el.classList.remove('is-hidden');
  $('bcLoadingText').textContent = text;
  $('bcLoadingSub').textContent = sub || '';
  $('bcLoadingPct').textContent = Math.round(value) + '%';
  $('bcBarFill').style.width = value + '%';
}

function bcHideProgress() {
  var el = $('bcLoading');
  if (el) el.classList.add('is-hidden');
}

// 让浏览器有机会把进度画出来，再开始同步解析
function bcYield() {
  return new Promise(function (resolve) { setTimeout(resolve, 40); });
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
        var rowBoxes = [];
        for (var col = found.c; col <= endCol; col++) {
          var text = String(rowData[col] == null ? '' : rowData[col]).toUpperCase();
          BC_BOX_RE.lastIndex = 0;
          var match;
          while ((match = BC_BOX_RE.exec(text))) {
            rowBoxes.push(match[0].replace(/\s+/g, ''));
          }
        }
        // 箱号列没填时，可能被误填到了别的列（如提单号列）。
        // 同行其它列若整格就是一个校验位合法的箱号，补抓进来。
        if (!rowBoxes.length) {
          for (var c2 = 0; c2 < rowData.length; c2++) {
            if (c2 >= found.c && c2 <= endCol) continue;
            var cell = String(rowData[c2] == null ? '' : rowData[c2]).toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (bcValidBox(cell) && rowBoxes.indexOf(cell) < 0) rowBoxes.push(cell);
          }
        }
        for (var b = 0; b < rowBoxes.length; b++) boxes.push(rowBoxes[b]);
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

function bcExport(arc) {
  // 作为按钮事件回调时会传入事件对象，这里只接受真正的归档数据
  arc = arc && arc.client && arc.docs ? arc : bcCurrentArchive();
  var client = arc ? arc.client : bcCurrentClient();
  if (!client) { toast('还没有客户', 'error'); return; }

  var cats = bcEnabledCats(client);
  var rows = bcAnalyze(client, arc ? arc.docs : null);
  var lines = [['箱号'].concat(cats.map(function (c) { return c.name; }))
    .concat(['来源文件', '状态', '备注', '异常', '箱号校验'])];

  rows.forEach(function (r) {
    lines.push([r.box]
      .concat(cats.map(function (c) { return r.present.indexOf(c.id) >= 0 ? '有' : '无'; }))
      .concat([bcSourcePlain(r), bcStatusText(client, r),
        bcNotes(client)[r.box] || '',
        bcFlags(client)[r.box] ? '是' : '否', r.valid ? '正常' : '校验位异常']));
  });

  var csv = lines.map(function (line) {
    return line.map(bcCsvCell).join(',');
  }).join('\r\n');

  var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  var link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = '箱号核对_' + client.name + '_' + (arc ? arc.label : todayString()) + '.csv';
  link.click();
  setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
}

function bcCsvCell(value) {
  var text = String(value == null ? '' : value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}