/* ===== pages/drivers.js ===== */
/* 司机管理：弹窗结构在 index.html 的 #driversModal，这里只放样式与逻辑 */
'use strict';

var DRIVERS_MODAL_CSS = `
.modal-drivers {
  width: 760px;
}
.modal-drivers .modal-body {
  padding: 16px 18px 20px;
}
`;

function initDriversModal() {
  var style = document.createElement('style');
  style.setAttribute('data-page-style', 'drivers-modal');
  style.textContent = DRIVERS_MODAL_CSS;
  document.head.appendChild(style);

  $('driverForm').addEventListener('submit', saveDriver);
  $('driverCancel').addEventListener('click', resetDriverForm);
  $('driversModalClose').addEventListener('click', closeDriversModal);
  $('driversModal').addEventListener('click', function (event) {
    if (event.target.id === 'driversModal') closeDriversModal();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && isDriversModalOpen()) closeDriversModal();
  });
}

function openDriversModal() {
  resetDriverForm();
  renderDriverTable();
  $('driversModal').classList.remove('is-hidden');
}

function closeDriversModal() {
  $('driversModal').classList.add('is-hidden');
  resetDriverForm();
}

/** 弹窗开着时不允许切换页面 */
function isDriversModalOpen() {
  var modal = $('driversModal');
  return !!modal && !modal.classList.contains('is-hidden');
}

function renderDriverTable() {
  var tbody = $('driverRows');
  $('driverSummary').textContent = '共 ' + db.drivers.length + ' 人';

  if (!db.drivers.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="empty-cell">还没有司机，请在上方添加</td></tr>';
    return;
  }

  tbody.innerHTML = db.drivers
    .map(function (driver) {
      return (
        '<tr><td>' + esc(driver.name) + '</td>' +
        '<td><span class="plate">' + esc(driver.plate) + '</span></td>' +
        '<td>' + (driver.phone ? esc(driver.phone) : '<span class="muted">—</span>') + '</td>' +
        '<td class="op">' +
        '<button type="button" class="link" data-edit-driver="' + driver.id + '">编辑</button>' +
        '<button type="button" class="link-danger" data-del-driver="' + driver.id + '">删除</button>' +
        '</td></tr>'
      );
    })
    .join('');
}

function saveDriver(event) {
  event.preventDefault();
  try {
    var id = Number($('driverId').value);
    var payload = {
      name: $('driverName').value,
      plate: $('driverPlate').value,
      phone: $('driverPhone').value,
    };
    if (id) {
      updateDriver(id, payload);
      toast('司机信息已更新');
    } else {
      addDriver(payload);
      toast('司机已添加');
    }
    resetDriverForm();
    refreshData();
    renderPage();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function editDriver(id) {
  var driver = db.drivers.find(function (item) {
    return item.id === id;
  });
  if (!driver) return;
  $('driverId').value = driver.id;
  $('driverName').value = driver.name;
  $('driverPlate').value = driver.plate;
  $('driverPhone').value = driver.phone;
  $('driverSubmit').textContent = '保存修改';
  $('driverCancel').classList.remove('is-hidden');
  $('driverName').focus();
}

function resetDriverForm() {
  $('driverId').value = '';
  $('driverForm').reset();
  $('driverSubmit').textContent = '添加司机';
  $('driverCancel').classList.add('is-hidden');
}

