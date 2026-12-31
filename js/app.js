// Sổ Quản Lý Quỹ Lớp 9B (1999 - 2023) — v10.0 Modular App Logic
const state = {
  data: {
    settings: {},
    members: [],
    transactions: [],
    events: [],
    billSplits: [],
    rules: [],
    announcements: [],
    pendingTransfers: [],
    auditLogs: [],
    meetings: [],
    meetingRsvps: [],
    meetingPolls: [],
    reminderActive: false
  },
  selectedYear: String(new Date().getFullYear()),
  isTreasurer: false,
  treasurerPin: '',
  authEpoch: 0,
  memberAccessCode: (function(){ try { return sessionStorage.getItem('quy9b_mcode') || ''; } catch(e){ return ''; } })(),
  dataLoaded: false,
  hasMemberAccess: false,
  gatePhone: (function(){ try { return window.localStorage.getItem('9b_gate_phone') || ''; } catch(e){ return ''; } })(),
  gate2FA: (function(){ try { var exp = Number(window.localStorage.getItem('9b_gate_2fa_exp') || 0); if (exp && Date.now() > exp) { window.localStorage.removeItem('9b_gate_2fa'); window.localStorage.removeItem('9b_gate_2fa_exp'); return ''; } return window.localStorage.getItem('9b_gate_2fa') || ''; } catch(e){ return ''; } })(),
  requireMember2FA: true,
  pinSetupRequired: false,
  gateMember: null,
  gateAutoTried: false,
  trProxyMember: null,
  trProxyPhone: '',
  chartInstance: null,
  monthlyChartInstance: null,
  yearlyChartInstance: null,
  txReceiptBase64: '',
  trReceiptBase64: '',
  personalQrCtx: null,
  confirmCallback: null,
  activeTab: 'dashboard',
  dirtyTabs: { dashboard: true, members: true, transactions: true, events: true, meetings: true, splitter: true, rules: true, settings: true, bulk: true },
  loadedModules: { splitter: false, meetings: false, audit: false },
  loadingModules: {},
  auditPage: 1,
  auditTotal: 0,
  auditTotalPages: 1,
  auditLastSepay: null,
  auditSearchTimer: null,
  perfHistory: [],
  lastPerf: null,
  sponsors: [],
  billParticipants: {}
};
const BANK_NAMES = {
  MB: 'MB Bank (Quân Đội)',
  VCB: 'Vietcombank',
  TCB: 'Techcombank',
  BIDV: 'BIDV',
  ICB: 'VietinBank',
  VBA: 'Agribank',
  ACB: 'ACB',
  VPB: 'VPBank',
  TPB: 'TPBank',
  STB: 'Sacombank'
};
const TAB_TITLES = {
  dashboard: ['Tổng quan Quỹ lớp', 'Minh bạch tài chính, gắn kết tình bạn 9B (1999 - 2023)'],
  members: ['Danh sách Thành viên', 'Thông tin liên hệ, gia đình & trạng thái đóng quỹ'],
  transactions: ['Ghi nộp quỹ & Thu chi', 'Quản lý chi tiết từng khoản thu, thu gộp và chi tiêu'],
  events: ['Hiếu hỷ & Thăm hỏi', 'Theo dõi định mức, hoa quả/quà tặng và đại diện đi thăm'],
  meetings: ['Họp lớp & Đăng ký (RSVP)', 'Đăng ký tham gia sự kiện lớp và đẩy danh sách sang Chia tiền'],
  splitter: ['Chia tiền (Bill Splitter)', 'Chia hóa đơn theo hệ số, tài trợ & kết chuyển tiền dư vào quỹ'],
  rules: ['Nội quy & Thông báo', 'Quy chế đóng góp, bảng định mức thăm hỏi và tin tức lớp'],
  settings: ['Cài đặt, Phân quyền & Tài khoản QR', 'Phân quyền chi tiết, tài khoản nhận quỹ, màu sắc & xuất file'],
  bulk: ['Nhập liệu Data (Thủ quỹ)', 'Nhập nhanh nhiều dòng, dán từ Excel & đánh dấu nộp quỹ hàng loạt'],
  reports: ['Báo cáo tổng kết năm', 'Quyết toán thu – chi tách từng năm, in PDF, xuất Excel & Word']
};
function safeGetStorage(k) {
  try {
    return window.localStorage.getItem(k);
  } catch (e) {
    return null;
  }
}
function safeSetStorage(k, v) {
  try {
    window.localStorage.setItem(k, v);
  } catch (e) {}
}
function safeRemoveStorage(k) {
  try {
    window.localStorage.removeItem(k);
  } catch (e) {}
}
window.onerror = function (msg, src, line) {
  try {
    showSyncError('Lỗi giao diện (dòng ' + line + '): ' + msg);
  } catch (e) {}
};
let SERVER_INITIAL_DATA = null;
try {
  const sdEl = document.getElementById('server-data');
  if (sdEl && sdEl.textContent && sdEl.textContent.trim().startsWith('{')) {
    SERVER_INITIAL_DATA = JSON.parse(sdEl.textContent);
  }
} catch (e) {}
// [UPDATED] v10.6 Tắt màn hình chờ Trống Đồng mượt mà (giữ tối thiểu 850ms để không bị chớp)
function hideSplashScreen_() {
  var sp = document.getElementById('splashScreen');
  if (!sp || sp.dataset.closing === '1') return;
  sp.dataset.closing = '1';
  var elapsed = Date.now() - (window._splashStartMs || 0);
  var waitMs = Math.max(0, 850 - elapsed);
  setTimeout(function () {
    sp.classList.add('splash-hidden');
    setTimeout(function () { sp.style.display = 'none'; }, 420);
  }, waitMs);
}
function applyLoadedData(res, showToastMsg, opts) {
  if (!res || !res.success) {
    // [UPDATED] Nếu lần tải đầu (cache) trả về rỗng/thiếu success, tự động thử lại 1 lần bỏ qua cache
    var _isSilentErr = Boolean(opts && opts.silentPoll);
    if (!_isSilentErr && !state._autoRetryForceDone && !(opts && opts.forceRefresh)) {
      state._autoRetryForceDone = true;
      loadData(false, true);
      return;
    }
    var _fallbackMsg = 'Server không trả về dữ liệu từ Google Sheets.';
    showSyncError(res && res.error ? res.error : _fallbackMsg);
    return;
  }
  state._autoRetryForceDone = false; // [UPDATED] Reset cờ tự thử lại khi đã đồng bộ thành công
  hideSyncError();
  if (res.data && res.data.access) {
    if (res.data.access.requireMember2FA !== undefined) state.requireMember2FA = Boolean(res.data.access.requireMember2FA);
    if (res.data.access.pinSetupRequired !== undefined) state.pinSetupRequired = Boolean(res.data.access.pinSetupRequired);
  }
  if (res.gateLocked || (res.data && res.data.access && res.data.access.gateLocked)) {
    updatePhoneGateBranding_(res.data && res.data.settings ? res.data.settings : null);
    if ((state.gatePhone || state.treasurerPin) && !state.gateAutoTried) {
      state.gateAutoTried = true;
      showPhoneGateOverlay_(true);
      loadData(false, false);
      return;
    }
    if (state.gatePhone || state.gate2FA) {
      state.gatePhone = '';
      state.gate2FA = '';
      state.gateMember = null;
      safeRemoveStorage('9b_gate_phone');
      safeRemoveStorage('9b_gate_2fa'); safeRemoveStorage('9b_gate_2fa_exp');
    }
    safeRemoveStorage('9b_cache_v51');
    showPhoneGateOverlay_(false);
    hideSplashScreen_(); // [UPDATED]
    return;
  }
  hidePhoneGateOverlay_();
  hideSplashScreen_(); // [UPDATED]
  var _renderT0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  var _prevData = state.data || {};
  var _isSilent = Boolean(opts && opts.silentPoll);
  state.data = res.data;
  if (res.data && res.data.lazyModules) {
    if (_isSilent) {
      if (state.loadedModules.splitter && Array.isArray(_prevData.billSplits)) state.data.billSplits = _prevData.billSplits;
      if (state.loadedModules.meetings && Array.isArray(_prevData.meetingPolls)) state.data.meetingPolls = _prevData.meetingPolls;
      if (state.loadedModules.audit && Array.isArray(_prevData.auditLogs)) state.data.auditLogs = _prevData.auditLogs;
    } else {
      state.loadedModules = { splitter: false, meetings: false, audit: false };
    }
  }
  state.dataLoaded = true;
  state.hasMemberAccess = Boolean(res.data && res.data.access && res.data.access.hasMemberAccess);
  state.gateMember = (res.data && res.data.access && res.data.access.gateMember) ? res.data.access.gateMember : state.gateMember;
  const pill = document.getElementById('connStatusPill');
  const mPill = document.getElementById('mobileConnStatusPill');
  const memCount = res.data.members ? res.data.members.length : 0;
  const okTxt = 'v10.6 • Đã đồng bộ (' + memCount + ' TV)';
  const mOkTxt = 'v10.6 • ' + memCount + ' TV';
  if (pill) {
    pill.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700';
    pill.textContent = okTxt;
  }
  if (mPill) {
    mPill.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 shrink-0 mt-0.5';
    mPill.textContent = mOkTxt;
  }
  var isSilentPoll = Boolean(opts && opts.silentPoll);
  var activeTag = (document.activeElement && document.activeElement.tagName) ? document.activeElement.tagName.toUpperCase() : '';
  var isUserTyping = (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT');
  var activeTabNow = state.activeTab || 'dashboard';
  var isSensitiveFormTab = (activeTabNow === 'settings' || activeTabNow === 'bulk' || activeTabNow === 'splitter');
  var anyModalOpen = Array.from(document.querySelectorAll('.fixed.inset-0')).some(function (el) {
    return el.id !== 'loadingOverlay' && el.id !== 'phoneGateOverlay' && !el.classList.contains('hidden');
  });

  if (!(isSilentPoll && (activeTabNow === 'settings' || activeTabNow === 'bulk' || isUserTyping))) {
    initSettingsUI();
  }
  initYearOptions();
  if (!(isSilentPoll && (activeTabNow === 'splitter' || isUserTyping))) {
    initBillSplitterUI();
  }
  initBulkGrid();
  if (res.data && res.data.access && typeof res.data.access.isTreasurer === 'boolean') {
    var reqEpoch = (opts && typeof opts.authEpoch === 'number') ? opts.authEpoch : null;
    var sentPin = (opts && typeof opts.pinSent === 'string') ? opts.pinSent : null;
    var isStaleAuthResp = (reqEpoch !== null && reqEpoch !== (state.authEpoch || 0));
    var isEmptyPinDowngrade = (!res.data.access.isTreasurer && state.isTreasurer && (!sentPin || sentPin !== state.treasurerPin));
    if (!isStaleAuthResp && !isEmptyPinDowngrade) {
      state.isTreasurer = res.data.access.isTreasurer;
      if (!state.isTreasurer) state.treasurerPin = '';
    }
  }
  updateRoleUI();
  if (state.isTreasurer && res.data && res.data.access && (res.data.access.isDefaultPin || res.data.access.isDefaultMemberCode) && !window._warnedDefaultSec9B) {
    window._warnedDefaultSec9B = true;
    setTimeout(function () {
      toast('Khuyến nghị: Bạn đang dùng mã PIN hoặc Mã danh bạ mặc định — hãy đổi trong tab Cài đặt để bảo mật hơn!', 'warning', 7000);
    }, 1500);
  }
  applyPermissionsUI();
  if (isSilentPoll && (isSensitiveFormTab || isUserTyping || anyModalOpen)) {
    state.dirtyTabs = { dashboard: true, members: true, transactions: true, events: true, meetings: true, splitter: true, rules: true, settings: true, bulk: true, reports: true };
    var pCnt = state.isTreasurer ? (state.data.pendingTransfers || []).filter(function (x) { return x.TrangThai === 'Chờ duyệt'; }).length : 0;
    var pBadge = document.getElementById('navPendingBadge');
    if (pBadge) { pBadge.textContent = pCnt; pBadge.classList.toggle('hidden', pCnt === 0); }
    var mpDot = document.getElementById('mobilePendingDot');
    if (mpDot) mpDot.classList.toggle('hidden', pCnt === 0);
  } else {
    renderAll();
  }
  try {
    var cacheCopy = JSON.stringify(res);
    if (cacheCopy.length < 400000) safeSetStorage('9b_cache_v51', cacheCopy);
  } catch (e) {}
  processLiveFundNotifications_(res.data, Boolean(opts && opts.silentPoll));
  var _renderMs = Math.max(1, Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - _renderT0));
  if (res.perf || (opts && opts.reqStartMs)) {
    recordPerfMetric_(_isSilent ? 'Đồng bộ nền' : 'Tải lõi (Core)', res.perf || null, opts ? opts.reqStartMs : null, _renderMs);
  }
  if (showToastMsg) toast('Đã đồng bộ dữ liệu mới nhất!', 'success');
}
function bootApp() {
  try {
    const savedStyle = safeGetStorage('9b_theme_style');
    const savedLocalColor = safeGetStorage('9b_theme_color');
    if (savedStyle === 'classic' && savedLocalColor) {
      applyThemeColor(savedLocalColor, false, false);
    } else {
      applyHeritageTheme(false);
    }
    const bd = document.getElementById('billDate');
    if (bd) bd.value = todayISO();
    renderBankQrCards();
    if (typeof SERVER_INITIAL_DATA === 'object' && SERVER_INITIAL_DATA !== null) {
      applyLoadedData(SERVER_INITIAL_DATA, false);
    } else {
      var cachedStr = safeGetStorage('9b_cache_v51');
      if (cachedStr) {
        try {
          var cachedObj = JSON.parse(cachedStr);
          if (cachedObj && cachedObj.success) applyLoadedData(cachedObj, false);
        } catch (e) {}
      }
      loadData(false);
    }
    initAutoPollLive_();
  } catch (err) {
    showSyncError('Lỗi khởi động: ' + (err && err.message ? err.message : String(err)));
  }
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}
function showSyncError(msg) {
  hideSplashScreen_(); // [UPDATED]
  const b = document.getElementById('syncErrorBanner');
  if (b) {
    document.getElementById('syncErrorDetail').textContent = String(msg || '') + (String(msg || '').indexOf('Ban Liên Lạc') === -1 ? ' (Nếu lỗi lặp lại, vui lòng liên hệ Ban Liên Lạc Lớp 9B để được hỗ trợ).' : '');
    b.classList.remove('hidden');
  }
  const pill = document.getElementById('connStatusPill');
  const mPill = document.getElementById('mobileConnStatusPill');
  if (pill) {
    pill.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700';
    pill.textContent = 'v10.6 • Lỗi kết nối';
  }
  if (mPill) {
    mPill.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 shrink-0 mt-0.5';
    mPill.textContent = 'v10.6 • Lỗi';
  }
  toast(msg, 'error');
}
function hideSyncError() {
  const b = document.getElementById('syncErrorBanner');
  if (b) b.classList.add('hidden');
}
// [UPDATED] Khóa/mở các nút Làm mới & Thử kết nối lại để tránh lỗi ấn nhiều lần liên tiếp
function setSyncButtonsBusy_(busy) {
  ['btnRetrySync', 'btnRefreshDesktop', 'btnRefreshMobile'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.disabled = Boolean(busy);
  });
}
function loadData(showToastMsg = false, forceRefresh = false) {
  if (typeof google === 'undefined' || !google.script || !google.script.run) {
    showSyncError('Ứng dụng chưa chạy trong môi trường Google Apps Script Web App.');
    return;
  }
  // [UPDATED] Chống bấm liên tục gây gửi chồng chéo nhiều request getInitialData
  var _wantForce = Boolean(showToastMsg || forceRefresh);
  if (state._loadInFlight) {
    if (!_wantForce || state._loadInFlightForce) return;
  }
  state._loadInFlight = true;
  state._loadInFlightForce = _wantForce;
  var _reqSeq = (state._loadReqSeq || 0) + 1;
  state._loadReqSeq = _reqSeq;
  if (_wantForce) state._autoRetryForceDone = false;
  setSyncButtonsBusy_(true);
  hideSyncError();
  if (showToastMsg || !state.data.members || state.data.members.length === 0) {
    showLoading('Đang đồng bộ dữ liệu...');
  }
  const reqEpoch = state.authEpoch || 0;
  const sentPin = state.treasurerPin || '';
  const reqStartMs = Date.now();
  google.script.run.withSuccessHandler(res => {
    if (_reqSeq !== state._loadReqSeq) return; // [UPDATED] Bỏ qua phản hồi cũ nếu đã có request mới hơn
    state._loadInFlight = false;
    state._loadInFlightForce = false;
    setSyncButtonsBusy_(false);
    hideLoading();
    applyLoadedData(res, showToastMsg, { authEpoch: reqEpoch, pinSent: sentPin, reqStartMs: reqStartMs, forceRefresh: _wantForce });
  }).withFailureHandler(err => {
    if (_reqSeq !== state._loadReqSeq) return; // [UPDATED]
    state._loadInFlight = false;
    state._loadInFlightForce = false;
    setSyncButtonsBusy_(false);
    hideLoading();
    showSyncError('Lỗi kết nối Google Sheets: ' + (err && err.message ? err.message : String(err)));
  }).getInitialData(_wantForce, sentPin, state.memberAccessCode || '', state.gatePhone || '', state.gate2FA || '');
}

// ========================================================================
// [v8.8] CỔNG BẢO VỆ THÀNH VIÊN LỚP 9B (LỚP 1: NHẬP SĐT)
// ========================================================================
function updatePhoneGateBranding_(s) {
  if (!s) return;
  var nameEl = document.getElementById('gateClassName');
  var sloganEl = document.getElementById('gateClassSlogan');
  var imgEl = document.getElementById('gateLogoImg');
  var iconEl = document.getElementById('gateLogoIcon');
  if (nameEl && s.className) {
    nameEl.textContent = 'Sổ Quỹ ' + s.className + (s.cohort ? (' (' + s.cohort + ')') : '');
  }
  if (sloganEl && !sloganEl.textContent.trim() && s.classSlogan) {
    sloganEl.textContent = s.classSlogan;
  }
  if (imgEl && iconEl && s.logoDataUrl) {
    imgEl.src = s.logoDataUrl;
    imgEl.classList.remove('hidden');
    iconEl.classList.add('hidden');
  }
}

function showPhoneGateOverlay_(isAutoChecking) {
  var ov = document.getElementById('phoneGateOverlay');
  var form = document.getElementById('phoneGateForm');
  var autoBox = document.getElementById('gateAutoChecking');
  var errBox = document.getElementById('gateErrorBox');
  if (!ov) return;
  ov.classList.remove('hidden');
  ov.classList.add('flex');
  if (errBox) errBox.classList.add('hidden');
  if (isAutoChecking) {
    if (form) form.classList.add('hidden');
    if (autoBox) { autoBox.classList.remove('hidden'); autoBox.classList.add('flex'); }
  } else {
    if (autoBox) { autoBox.classList.add('hidden'); autoBox.classList.remove('flex'); }
    if (form) form.classList.remove('hidden');
    var wrap2fa = document.getElementById('gate2FAWrap');
    if (wrap2fa) wrap2fa.classList.toggle('hidden', state.requireMember2FA === false);
    setTimeout(function () {
      var inp = document.getElementById('gatePhoneInput');
      if (inp) inp.focus();
    }, 120);
  }
}

function hidePhoneGateOverlay_() {
  var ov = document.getElementById('phoneGateOverlay');
  if (!ov) return;
  ov.classList.add('hidden');
  ov.classList.remove('flex');
}

function submitPhoneGateLogin(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  if (state._gateSubmitting) return; // [UPDATED] Chống bấm đúp / nhấn Enter liên tục khi đang xác thực
  var inp = document.getElementById('gatePhoneInput');
  var secInp = document.getElementById('gate2FAInput');
  var errBox = document.getElementById('gateErrorBox');
  var errText = document.getElementById('gateErrorText');
  var btn = document.getElementById('gateSubmitBtn');
  var raw = inp ? inp.value.trim() : '';
  var secRaw = secInp ? secInp.value.trim() : '';
  if (!raw) {
    if (errText) errText.textContent = 'Vui lòng nhập Số điện thoại thành viên Lớp 9B!';
    if (errBox) errBox.classList.remove('hidden');
    return;
  }
  if (errBox) errBox.classList.add('hidden');
  state._gateSubmitting = true; // [UPDATED]
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Đang kiểm tra danh sách lớp...</span>';
  }
  var devId = (typeof getOrCreateDeviceMeta === 'function') ? getOrCreateDeviceMeta().id : (safeGetStorage('9b_device_id') || 'WEB');
  google.script.run.withSuccessHandler(function (res) {
    state._gateSubmitting = false; // [UPDATED]
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i><span>Xác thực &amp; Vào Sổ Quỹ</span>';
    }
    if (!res || !res.success) {
      if (errText) errText.textContent = (res && res.error) ? res.error : 'Số điện thoại chưa có trong danh sách Lớp 9B!';
      if (errBox) errBox.classList.remove('hidden');
      return;
    }
    if (res.mode === 'treasurer') {
      state.authEpoch = (state.authEpoch || 0) + 1;
      state.isTreasurer = true;
      state.treasurerPin = raw;
      updateRoleUI();
    } else {
      state.gatePhone = res.phone || raw;
      state.gate2FA = secRaw;
      state.gateMember = { ID: res.memberId || '', HoTen: res.memberName || '', SDT: res.phone || raw, isTreasurerCandidate: Boolean(res.isTreasurerCandidate) };
      safeSetStorage('9b_gate_phone', state.gatePhone);
      if (secRaw) { safeSetStorage('9b_gate_2fa', secRaw); safeSetStorage('9b_gate_2fa_exp', String(Date.now() + 24 * 3600 * 1000)); }
      else { safeRemoveStorage('9b_gate_2fa'); safeRemoveStorage('9b_gate_2fa_exp'); safeRemoveStorage('9b_gate_2fa_exp'); }
    }
    if (inp) inp.value = '';
    if (secInp) secInp.value = '';
    showPhoneGateOverlay_(true);
    toast(res.message || 'Xác thực thành công!', res.isTreasurerCandidate ? 'info' : 'success');
    if (res.isTreasurerCandidate && !state.isTreasurer) {
      setTimeout(function () {
        if (typeof openPinModal === 'function') openPinModal();
      }, 350);
    }
    loadData(false, true);
  }).withFailureHandler(function (err) {
    state._gateSubmitting = false; // [UPDATED]
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i><span>Xác thực &amp; Vào Sổ Quỹ</span>';
    }
    if (errText) errText.textContent = 'Lỗi kết nối máy chủ: ' + (err && err.message ? err.message : String(err));
    if (errBox) errBox.classList.remove('hidden');
  }).verifyGateLogin(raw, devId, secRaw);
}

function logoutPhoneGate() {
  state.authEpoch = (state.authEpoch || 0) + 1;
  state.gatePhone = '';
  state.gate2FA = '';
  state.gateMember = null;
  state.loadedModules = { splitter: false, meetings: false, audit: false };
  state.auditLastSepay = null;
  state.gateAutoTried = false;
  state.isTreasurer = false;
  state.treasurerPin = '';
  state.memberAccessCode = '';
  state.hasMemberAccess = false;
  safeRemoveStorage('9b_gate_phone');
  safeRemoveStorage('9b_gate_2fa'); safeRemoveStorage('9b_gate_2fa_exp');
  safeRemoveStorage('9b_cache_v51');
  try { sessionStorage.removeItem('quy9b_mcode'); } catch (e) {}
  if (state.data) {
    state.data.members = [];
    state.data.transactions = [];
    state.data.events = [];
    state.data.pendingTransfers = [];
  }
  applyPermissionsUI();
  showPhoneGateOverlay_(false);
  toast('Đã khóa cổng Sổ Quỹ Lớp 9B!', 'info');
}
function lockPhoneGate() { return logoutPhoneGate(); }
function renderTab(tabId) {
  state.dirtyTabs[tabId] = false;
  if (tabId === 'dashboard') renderDashboard();
  else if (tabId === 'members') { populateMemberRegionFilter(); renderMembers(); }
  else if (tabId === 'transactions') { renderPendingTransfers(); renderSponsorsTracker(); renderTransactions(); }
  else if (tabId === 'events') renderEvents();
  else if (tabId === 'meetings') { renderMeetings(); ensureTabModuleLoaded_('meetings'); }
  else if (tabId === 'splitter') { renderBillHistory(); ensureTabModuleLoaded_('splitter'); }
  else if (tabId === 'rules') renderRulesAndAnnouncements();
  else if (tabId === 'settings') { renderPerfMetricsBox_(); ensureTabModuleLoaded_('audit'); }
  else if (tabId === 'bulk') { renderBulkChecklist(); renderYearlyMatrix(); }
  else if (tabId === 'reports') renderYearlyReports();
}
function renderAll() {
  state.dirtyTabs = { dashboard: true, members: true, transactions: true, events: true, meetings: true, splitter: true, rules: true, settings: true, bulk: true, reports: true };
  // Cập nhật huy hiệu chờ duyệt ngay
  var pendingCnt = state.isTreasurer ? (state.data.pendingTransfers || []).filter(function (x) { return x.TrangThai === 'Chờ duyệt'; }).length : 0;
  var badge = document.getElementById('navPendingBadge');
  if (badge) { badge.textContent = pendingCnt; badge.classList.toggle('hidden', pendingCnt === 0); }
  var mDot = document.getElementById('mobilePendingDot'); if (mDot) mDot.classList.toggle('hidden', pendingCnt === 0);
  renderTab(state.activeTab || 'dashboard');
}

// ========================================================================
// ĐIỀU HƯỚNG & PHÂN QUYỀN
// ========================================================================
function switchTab(tabId) {
  if ((tabId === 'bulk' || tabId === 'settings') && !state.isTreasurer) {
    toast('Chức năng này chỉ dành cho Thủ quỹ. Vui lòng mở khóa PIN!', 'warning');
    openPinModal();
    return;
  }
  if (tabId === 'splitter' && !state.isTreasurer && state.data.settings.permUseSplitter === 'false') {
    toast('Công cụ Chia tiền đang được Thủ quỹ giới hạn quyền truy cập!', 'warning');
    return;
  }
  document.querySelectorAll('.tab-section').forEach(el => el.classList.add('hidden'));
  document.getElementById('tab-' + tabId).classList.remove('hidden');
  document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  state.activeTab = tabId;
  if (state.dirtyTabs[tabId]) renderTab(tabId);
  if (TAB_TITLES[tabId]) {
    document.getElementById('pageTitle').textContent = TAB_TITLES[tabId][0];
    document.getElementById('pageSubtitle').textContent = TAB_TITLES[tabId][1];
    var mTitle = document.getElementById('mobilePageTitle');
    var mSub = document.getElementById('mobilePageSubtitle');
    if (mTitle) mTitle.textContent = TAB_TITLES[tabId][0];
    if (mSub) mSub.textContent = TAB_TITLES[tabId][1];
  }
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
}
function applyPermissionsUI() {
  const s = state.data.settings;
  const isT = state.isTreasurer;
  const canViewTx = isT || s.permViewTx !== 'false';
  const canExport = isT || s.permAllowExport !== 'false';
  document.getElementById('txBlockedNotice').classList.toggle('hidden', canViewTx);
  document.getElementById('txTableContainer').classList.toggle('hidden', !canViewTx);
  const expWrap = document.getElementById('exportButtonsWrap');
  if (expWrap) {
    expWrap.classList.toggle('opacity-40', !canExport);
    expWrap.classList.toggle('pointer-events-none', !canExport);
  }
  document.querySelectorAll('.perm-toggle').forEach(chk => {
    chk.disabled = !isT;
  });
}
function openPinModal() {
  if (state.isTreasurer) {
    openConfirmModal('Bạn đang ở quyền Thủ quỹ. Bạn muốn khóa lại về chế độ Thành viên?', function () {
      state.authEpoch = (state.authEpoch || 0) + 1;
      state.isTreasurer = false;
      state.treasurerPin = '';
      updateRoleUI();
      applyPermissionsUI();
      loadData(false, true);
      toast('Đã chuyển về chế độ Thành viên (Chỉ xem)', 'info');
    });
    return;
  }
  var pinEl = document.getElementById('pinInput');
  var confWrap = document.getElementById('pinConfirmWrap');
  var confEl = document.getElementById('pinConfirmInput');
  var titleEl = document.getElementById('pinModalTitle');
  var descEl = document.getElementById('pinModalDesc');
  var errEl = document.getElementById('pinErrorMsg');
  var eyeIcon = document.getElementById('pinToggleEyeIcon');
  var subBtn = document.getElementById('pinSubmitBtn');
  var isSetup = Boolean(state.pinSetupRequired);
  if (pinEl) { pinEl.value = ''; pinEl.type = 'password'; pinEl.placeholder = isSetup ? 'Tạo PIN mới (6–32 ký tự)...' : 'Nhập mã PIN...'; }
  if (confEl) { confEl.value = ''; confEl.type = 'password'; }
  if (confWrap) confWrap.classList.toggle('hidden', !isSetup);
  if (titleEl) titleEl.textContent = isSetup ? 'Thiết lập mã PIN Thủ quỹ lần đầu' : 'Đăng nhập Thủ quỹ';
  if (descEl) descEl.textContent = isSetup
    ? 'Hệ thống chưa có mã PIN Thủ quỹ. Vui lòng tạo mã PIN riêng (6–32 ký tự) — mã sẽ được băm an toàn SHA-256 có muối trên máy chủ.'
    : 'Nhập mã PIN Thủ quỹ để mở khóa quyền thêm, sửa, xóa, cài đặt phân quyền và nhập liệu hàng loạt.';
  if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
  if (eyeIcon) { eyeIcon.className = 'fa-regular fa-eye text-sm'; }
  if (subBtn) { subBtn.disabled = false; subBtn.textContent = isSetup ? 'Lưu mã PIN' : 'Mở khóa'; }
  openModal('pinModal');
  setTimeout(() => { if (pinEl) pinEl.focus(); }, 100);
}
function togglePinVisibility() {
  var pinEl = document.getElementById('pinInput');
  var eyeIcon = document.getElementById('pinToggleEyeIcon');
  if (!pinEl) return;
  if (pinEl.type === 'password') {
    pinEl.type = 'text';
    if (eyeIcon) eyeIcon.className = 'fa-regular fa-eye-slash text-sm';
  } else {
    pinEl.type = 'password';
    if (eyeIcon) eyeIcon.className = 'fa-regular fa-eye text-sm';
  }
  pinEl.focus();
}
function submitPin() {
  const pinEl = document.getElementById('pinInput');
  const errEl = document.getElementById('pinErrorMsg');
  const subBtn = document.getElementById('pinSubmitBtn');
  if (subBtn && subBtn.disabled) return;
  const pin = pinEl ? pinEl.value.trim() : '';
  if (!pin) {
    if (errEl) { errEl.textContent = 'Vui lòng nhập mã PIN!'; errEl.classList.remove('hidden'); }
    return toast('Vui lòng nhập mã PIN!', 'warning');
  }
  const isSetup = Boolean(state.pinSetupRequired);
  if (isSetup) {
    const confEl = document.getElementById('pinConfirmInput');
    const conf = confEl ? confEl.value.trim() : '';
    if (pin.length < 6 || pin.length > 32) {
      const m = 'Mã PIN thiết lập lần đầu phải từ 6 đến 32 ký tự!';
      if (errEl) { errEl.textContent = m; errEl.classList.remove('hidden'); }
      return toast(m, 'warning');
    }
    if (pin !== conf) {
      const m = 'Mã PIN nhập lại chưa khớp!';
      if (errEl) { errEl.textContent = m; errEl.classList.remove('hidden'); }
      return toast(m, 'warning');
    }
  }
  if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }
  if (subBtn) { subBtn.disabled = true; subBtn.textContent = isSetup ? 'Đang lưu...' : 'Đang kiểm tra...'; }
  showLoading(isSetup ? 'Đang thiết lập mã PIN an toàn...' : 'Đang xác thực mã PIN...');
  const onOk = function(res) {
    hideLoading();
    if (subBtn) { subBtn.disabled = false; subBtn.textContent = isSetup ? 'Lưu mã PIN' : 'Mở khóa'; }
    if (res && res.success) {
      state.authEpoch = (state.authEpoch || 0) + 1;
      state.isTreasurer = true;
      state.pinSetupRequired = false;
      state.treasurerPin = pin;
      closeModal('pinModal');
      updateRoleUI();
      applyPermissionsUI();
      loadData(false, true);
      toast(isSetup ? (res.message || 'Đã thiết lập mã PIN Thủ quỹ!') : 'Đã mở khóa quyền Thủ quỹ!', 'success');
    } else {
      const msg = (res && res.error) ? res.error : 'Sai mã PIN!';
      if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
      toast(msg, 'error');
    }
  };
  const onErr = function(err) {
    hideLoading();
    if (subBtn) { subBtn.disabled = false; subBtn.textContent = isSetup ? 'Lưu mã PIN' : 'Mở khóa'; }
    const msg = 'Lỗi: ' + (err && err.message ? err.message : err);
    if (errEl) { errEl.textContent = msg; errEl.classList.remove('hidden'); }
    toast(msg, 'error');
  };
  if (isSetup) {
    google.script.run.withSuccessHandler(onOk).withFailureHandler(onErr).initializeTreasurerPin(pin);
  } else {
    google.script.run.withSuccessHandler(onOk).withFailureHandler(onErr).verifyTreasurerPin(pin);
  }
}
function updateRoleUI() {
  const isT = state.isTreasurer;
  document.querySelectorAll('.treasurer-only').forEach(el => el.classList.toggle('hidden', !isT));
  document.querySelectorAll('.member-only').forEach(el => el.classList.toggle('hidden', isT));
  const bulkNav = document.getElementById('navBulkTab');
  const setNav = document.getElementById('navSettingsTab');
  if (isT) {
    if (bulkNav) { bulkNav.classList.remove('hidden'); bulkNav.classList.add('flex'); }
    if (setNav) { setNav.classList.remove('hidden'); setNav.classList.add('flex'); }
  } else {
    if (bulkNav) { bulkNav.classList.add('hidden'); bulkNav.classList.remove('flex'); }
    if (setNav) { setNav.classList.add('hidden'); setNav.classList.remove('flex'); }
    if (!document.getElementById('tab-bulk').classList.contains('hidden') || !document.getElementById('tab-settings').classList.contains('hidden')) {
      switchTab('dashboard');
    }
  }
  var gateMemName = (state.gateMember && state.gateMember.HoTen) ? state.gateMember.HoTen : '';
  document.getElementById('roleTitle').textContent = isT ? 'Thủ quỹ (Đã mở khóa)' : (gateMemName ? gateMemName : 'Chế độ Thành viên');
  document.getElementById('roleSub').textContent = isT ? 'Toàn quyền chỉnh sửa' : (gateMemName ? 'Thành viên Lớp 9B' : 'Chỉ xem minh bạch');
  var gateLogoutBtn = document.getElementById('btnGateLogout');
  if (gateLogoutBtn) {
    var gateEnabled = !(state.data && state.data.settings && state.data.settings.requirePhoneGate === 'false');
    if (gateEnabled && (state.gatePhone || isT)) gateLogoutBtn.classList.remove('hidden');
    else gateLogoutBtn.classList.add('hidden');
  }
  document.getElementById('btnRoleAction').textContent = isT ? 'Khóa lại' : 'Mở khóa';
  document.getElementById('roleIconBox').innerHTML = isT ? '<i class="fa-solid fa-unlock-keyhole text-xs text-emerald-600"></i>' : '<i class="fa-solid fa-eye text-xs text-slate-600"></i>';
  document.getElementById('mobileRoleBtn').innerHTML = isT ? '<i class="fa-solid fa-unlock text-[11px] text-emerald-600"></i> <span>TQ</span>' : '<i class="fa-solid fa-lock text-[11px]"></i> <span>TV</span>';
  document.getElementById('settingsRoleLabel').textContent = isT ? 'Đang mở khóa quyền Thủ quỹ (Toàn quyền)' : 'Đang ở chế độ Thành viên (Chỉ xem)';
  document.getElementById('settingsPinBtn').textContent = isT ? 'Khóa quyền Thủ quỹ' : 'Mở khóa Thủ quỹ';
}

// ========================================================================
// TÀI KHOẢN QUỸ & MÃ QR VIETQR
// ========================================================================
function getEffectiveQrNote_() {
  const s = (state.data && state.data.settings) || {};
  const gm = state.gateMember;
  if (gm && gm.ID) {
    const cleanName = String(gm.HoTen || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'D')
      .replace(/[^a-zA-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
    const yr = String(state.selectedYear || new Date().getFullYear());
    return (String(gm.ID).toUpperCase() + (cleanName ? (' ' + cleanName) : '') + ' QUY ' + yr).substring(0, 50);
  }
  return s.bankTransferNote || 'NOP QUY LOP 9B';
}
function getQrImageUrl() {
  const s = state.data.settings || {};
  if (s.customQrDataUrl) return s.customQrDataUrl;
  const rawAcc = String(s.bankAccount || '').trim();
  if (!rawAcc) return '';
  const bank = s.bankCode || 'MB';
  const acc = encodeURIComponent(rawAcc);
  const name = encodeURIComponent(s.bankOwner || '');
  const note = encodeURIComponent(getEffectiveQrNote_());
  return "https://img.vietqr.io/image/" + bank + "-" + acc + "-compact2.png?accountName=" + name + "&addInfo=" + note;
}
function updateBankPreview() {
  const code = document.getElementById('setBankCode').value;
  const acc = document.getElementById('setBankAccount').value.trim();
  const owner = document.getElementById('setBankOwner').value.trim().toUpperCase();
  const note = document.getElementById('setBankNote').value.trim();
  state.data.settings.bankCode = code;
  state.data.settings.bankName = BANK_NAMES[code] || code;
  state.data.settings.bankAccount = acc;
  state.data.settings.bankOwner = owner;
  state.data.settings.bankTransferNote = note;
  renderBankQrCards();
}
function renderBankQrCards() {
  const s = state.data.settings || {};
  const hasAcc = Boolean(String(s.bankAccount || '').trim() || s.customQrDataUrl);
  const bankName = hasAcc ? (BANK_NAMES[s.bankCode] || s.bankName || 'Ngân hàng Quỹ lớp') : 'Chưa cấu hình ngân hàng';
  const acc = String(s.bankAccount || '').trim() || 'Chưa cấu hình STK';
  const owner = String(s.bankOwner || '').trim() || 'Chưa cập nhật chủ TK';
  const note = getEffectiveQrNote_();
  const qrUrl = getQrImageUrl();
  const sbImg = document.getElementById('sidebarQrImg');
  const mdImg = document.getElementById('modalQrImg');
  if (sbImg) {
    if (qrUrl) { sbImg.src = qrUrl; sbImg.classList.remove('hidden'); }
    else { sbImg.removeAttribute('src'); sbImg.classList.add('hidden'); }
  }
  if (mdImg) {
    if (qrUrl) { mdImg.src = qrUrl; mdImg.classList.remove('hidden'); }
    else { mdImg.removeAttribute('src'); mdImg.classList.add('hidden'); }
  }
  document.getElementById('sbBankName').textContent = bankName;
  document.getElementById('sbBankAccount').textContent = acc;
  document.getElementById('sbBankOwner').textContent = 'CTK: ' + owner;
  document.getElementById('modalBankName').textContent = bankName;
  document.getElementById('modalBankAccount').textContent = acc;
  document.getElementById('modalBankOwner').textContent = owner;
  document.getElementById('modalBankNote').textContent = note;
}
function handleCustomQrUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  compressUnderLimit(file, 360, 42000, function (compressedUrl) {
    state.data.settings.customQrDataUrl = compressedUrl;
    renderBankQrCards();
    toast('Đã nén gọn ảnh QR riêng! Hãy bấm "Lưu cấu hình" để lưu lên Google Sheets.', 'success');
  });
}
function openQrModal() {
  renderBankQrCards();
  openModal('qrModal');
}
function copyBankAccount() {
  const acc = state.data.settings.bankAccount || '';
  if (!acc) return toast('Chưa cấu hình số tài khoản ngân hàng!', 'warning');
  const fallbackCopy = () => {
    const ta = document.createElement('textarea');
    ta.value = acc;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      toast('Đã sao chép số tài khoản: ' + acc, 'success');
    } catch (e) {
      toast('Số tài khoản: ' + acc, 'info');
    }
    ta.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(acc).then(() => toast('Đã sao chép số tài khoản: ' + acc, 'success')).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
}

// ========================================================================
// 1. DASHBOARD
// ========================================================================
function initYearOptions() {
  const years = new Set([String(new Date().getFullYear())]);
  if (state.data.settings.defaultYear) years.add(String(state.data.settings.defaultYear));
  state.data.transactions.forEach(t => {
    if (t.Nam) years.add(String(t.Nam));
  });
  const sorted = Array.from(years).sort((a, b) => b - a);
  const sel = document.getElementById('dashYearFilter');
  sel.innerHTML = sorted.map(y => "<option value=\"" + y + "\">Năm " + y + "</option>").join('');
  const curSel = String(state.selectedYear || '');
  if (!state.yearUserPicked && state.data.settings.defaultYear && sorted.includes(String(state.data.settings.defaultYear))) {
    state.selectedYear = String(state.data.settings.defaultYear);
  } else if (!curSel || !sorted.includes(curSel)) {
    state.selectedYear = (state.data.settings.defaultYear && sorted.includes(String(state.data.settings.defaultYear)))
      ? String(state.data.settings.defaultYear)
      : sorted[0];
  }
  sel.value = state.selectedYear;
  var bpEl = document.getElementById('bulkPayYear');
  if (bpEl) bpEl.value = state.selectedYear;
}
function onYearFilterChange() {
  state.yearUserPicked = true;
  state.selectedYear = document.getElementById('dashYearFilter').value;
  renderDashboard();
  renderMembers();
}
function renderDashboard() {
  const year = state.selectedYear;
  document.querySelectorAll('.lblYear').forEach(el => el.textContent = year);
  if (!state.dataLoaded) {
    ['kpiBalance', 'kpiIncome', 'kpiExpense', 'kpiYearBalance'].forEach(id => {
      var el = document.getElementById(id);
      if (el) el.textContent = '-- đ';
    });
    ['kpiIncomeCount', 'kpiExpenseCount', 'kpiYearBalanceSub'].forEach(id => {
      var el = document.getElementById(id);
      if (el) el.textContent = 'Đang tải...';
    });
    return;
  }
  renderDashBalanceDiffBanner_();
  const txs = state.data.transactions;
  let allIncome = 0,
    allExpense = 0;
  let cumIncomeUpToYear = 0,
    cumExpenseUpToYear = 0;
  let yearIncome = 0,
    yearExpense = 0,
    yearIncCount = 0,
    yearInKindCount = 0,
    yearExpCount = 0;
  const selYearNum = parseInt(year, 10);
  const catTotals = {};
  txs.forEach(t => {
    const amt = Number(t.SoTien || 0);
    const tYr = getTxYearStr(t);
    const tYrNum = parseInt(tYr, 10);
    const isUpToYear = isFinite(tYrNum) && isFinite(selYearNum) && tYrNum <= selYearNum;
    if (t.Loai === 'Thu') {
      allIncome += amt;
      if (isUpToYear) cumIncomeUpToYear += amt;
      if (tYr === String(year)) {
        yearIncome += amt;
        if (isInKindGiftTx(t)) {
          yearInKindCount++;
        } else {
          yearIncCount++;
          const k = 'Thu: ' + (t.HangMuc || 'Khác');
          catTotals[k] = (catTotals[k] || 0) + amt;
        }
      }
    } else {
      allExpense += amt;
      if (isUpToYear) cumExpenseUpToYear += amt;
      if (tYr === String(year)) {
        yearExpense += amt;
        yearExpCount++;
        const k = 'Chi: ' + (t.HangMuc || 'Khác');
        catTotals[k] = (catTotals[k] || 0) + amt;
      }
    }
  });
  document.getElementById('kpiBalance').textContent = fmtVND(allIncome - allExpense);
  document.getElementById('kpiIncome').textContent = fmtVND(yearIncome);
  document.getElementById('kpiIncomeCount').textContent = yearIncCount + ' khoản thu' + (yearInKindCount > 0 ? (' • ' + yearInKindCount + ' hiện vật') : '');
  document.getElementById('kpiExpense').textContent = fmtVND(yearExpense);
  document.getElementById('kpiExpenseCount').textContent = yearExpCount + ' khoản chi';
  const yearEndBalEl = document.getElementById('kpiYearBalance');
  const yearEndSubEl = document.getElementById('kpiYearBalanceSub');
  const yearEndBalance = cumIncomeUpToYear - cumExpenseUpToYear;
  const yearNet = yearIncome - yearExpense;
  if (yearEndBalEl) {
    yearEndBalEl.textContent = fmtVND(yearEndBalance);
    yearEndBalEl.className = 'text-sm sm:text-base md:text-lg font-extrabold mt-0.5 ' + (yearEndBalance < 0 ? 'text-rose-200' : 'text-amber-200');
  }
  if (yearEndSubEl) {
    yearEndSubEl.textContent = 'Lũy kế hết năm • Chi tiết →';
    yearEndSubEl.className = 'text-[10px] text-white/75 whitespace-nowrap';
  }
  const quota = getQuotaForYear(state.selectedYear);
  const members = state.data.members;
  const activeMembers = getActiveMembersForQuota();
  const paidByMem = getPaidByMemberInYear(year);
  let fullCount = 0;
  activeMembers.forEach(m => {
    if ((paidByMem[m.ID] || 0) >= quota) fullCount++;
  });
  if (quota === 0) {
    document.getElementById('kpiQuotaPct').textContent = 'Không thu';
    document.getElementById('kpiQuotaSub').textContent = 'Năm ' + year + ' không thu quỹ định kỳ (định mức 0 đ)';
    document.getElementById('kpiQuotaBar').style.width = '100%';
  } else {
    const pct = activeMembers.length > 0 ? Math.round(fullCount / activeMembers.length * 100) : 0;
    document.getElementById('kpiQuotaPct').textContent = pct + '%';
    document.getElementById('kpiQuotaSub').textContent = "" + fullCount + "/" + activeMembers.length + " bạn đã đóng đủ";
    document.getElementById('kpiQuotaBar').style.width = Math.min(100, pct) + '%';
  }
  const anns = [...state.data.announcements].sort((a, b) => String(b.Ngay).localeCompare(String(a.Ngay)));
  const annBanner = document.getElementById('dashAnnBanner');
  if (anns.length > 0) {
    const top = anns.find(a => String(a.Ghim) === 'true') || anns[0];
    state.topAnnouncement = top;
    const isPinned = String(top.Ghim) === 'true';
    if (annBanner && !state.annBannerDismissed) {
      annBanner.classList.remove('hidden');
      const bBadge = document.getElementById('dashBannerBadge');
      if (bBadge) bBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span> ' + (isPinned ? 'THÔNG BÁO GHIM' : 'THÔNG BÁO MỚI');
      const bMeta = document.getElementById('dashBannerMeta');
      if (bMeta) bMeta.textContent = formatDateVN(top.Ngay || '') + ' • ' + (top.NguoiDang || 'Ban liên lạc') + (anns.length > 1 ? (' (+' + (anns.length - 1) + ' tin khác)') : '');
      const bTitle = document.getElementById('dashBannerTitle');
      if (bTitle) bTitle.textContent = top.TieuDe || 'Thông báo lớp';
      const bPrev = document.getElementById('dashBannerPreview');
      if (bPrev) bPrev.textContent = top.NoiDung || '';
    }
  } else {
    state.topAnnouncement = null;
    if (annBanner) annBanner.classList.add('hidden');
  }
  const bdayBox = document.getElementById('dashBirthdayBox');
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const upcomingBdays = [];
  members.forEach(m => {
    if (!m.NgaySinh || isDeceasedMember(m)) return;
    const parts = String(m.NgaySinh).split('-');
    if (parts.length < 3) return;
    const month = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    let next = new Date(now.getFullYear(), month, day);
    if (next < now) next = new Date(now.getFullYear() + 1, month, day);
    const diffDays = Math.round((next - now) / 86400000);
    if (diffDays <= 30) upcomingBdays.push({
      name: m.HoTen,
      dateStr: "" + day + "/" + (month + 1),
      diff: diffDays
    });
  });
  upcomingBdays.sort((a, b) => a.diff - b.diff);
  const bdayBadgeEl = document.getElementById('dashBirthdayBadge');
  if (bdayBadgeEl) {
    bdayBadgeEl.innerHTML = '<i class="fa-solid fa-cake-candles"></i> <span>Sinh nhật sắp tới (' + upcomingBdays.length + ')</span>';
  }
  if (upcomingBdays.length > 0) {
    bdayBox.innerHTML = upcomingBdays.slice(0, 3).map(function (b) {
      var safeN = esc(b.name).replace(/'/g, '&#39;');
      var isToday = b.diff === 0;
      return '<div class="flex items-center justify-between gap-2 ' + (isToday ? 'bg-pink-50 border-pink-300 shadow-sm' : 'bg-white/85 border-pink-100') + ' px-3 py-2 rounded-xl border">' +
        '<div class="min-w-0">' +
          '<p class="font-extrabold text-slate-800 text-xs truncate">' + esc(b.name) + '</p>' +
          '<p class="text-[11px] font-bold ' + (isToday ? 'text-pink-600' : 'text-slate-500') + '">' + (isToday ? '🎂 Hôm nay 🎉' : (b.dateStr + ' (còn ' + b.diff + ' ngày)')) + '</p>' +
        '</div>' +
        '<button type="button" onclick="copyBirthdayWishZalo(\'' + safeN + '\')" class="shrink-0 px-2.5 py-1.5 rounded-lg ' + (isToday ? 'bg-pink-600 hover:bg-pink-700 text-white' : 'bg-pink-100 hover:bg-pink-200 text-pink-700') + ' text-[10px] font-extrabold transition cursor-pointer"><i class="fa-regular fa-copy mr-1"></i>Copy chúc</button>' +
      '</div>';
    }).join('');
  } else {
    bdayBox.innerHTML = '<p class="text-slate-400 italic text-xs">Không có sinh nhật nào trong 30 ngày tới.</p>';
  }
  const mtgBox = document.getElementById('dashMeetingBox');
  if (mtgBox) {
    const mtgs = [...(state.data.meetings || [])].sort(function (a, b) {
      var aOpen = (String(a.TrangThai || '').indexOf('Đóng') === -1 && String(a.TrangThai || '').indexOf('Kết thúc') === -1) ? 1 : 0;
      var bOpen = (String(b.TrangThai || '').indexOf('Đóng') === -1 && String(b.TrangThai || '').indexOf('Kết thúc') === -1) ? 1 : 0;
      if (bOpen !== aOpen) return bOpen - aOpen;
      var da = String(a.NgayToChuc || a.Ngay || '');
      var db = String(b.NgayToChuc || b.Ngay || '');
      return db.localeCompare(da);
    });
    if (mtgs.length > 0) {
      const topM = mtgs[0];
      const mTitle = topM.TenSuKien || topM.TieuDe || 'Họp lớp';
      const mDateRaw = topM.NgayToChuc || topM.Ngay || '';
      const mDateText = mDateRaw ? formatDateVN(mDateRaw) : 'Đang cập nhật ngày';
      const mTimeText = topM.GioToChuc ? (' • ' + topM.GioToChuc) : '';
      const mPlaceText = topM.DiaDiem ? (' • ' + topM.DiaDiem) : '';
      const allRsvps = (state.data.meetingRsvps || []).filter(function (r) { return String(r.MeetingID) === String(topM.ID); });
      const activeRsvps = allRsvps.filter(function (r) { return String(r.TrangThaiThamGia || 'Tham gia').indexOf('Không') === -1; });
      const totalPeople = activeRsvps.reduce(function (s, r) { return s + (Number(r.SoNguoiLon) || 1) + (Number(r.SoTreEm) || 0); }, 0);
      const gm = state.gateMember || null;
      const myRsvp = gm ? allRsvps.find(function (r) {
        if (gm.ID && String(r.ThanhVienID || '') === String(gm.ID)) return true;
        return gm.HoTen && removeVietnameseTones(r.TenThanhVien || '') === removeVietnameseTones(gm.HoTen || '');
      }) : null;
      const myBadge = myRsvp
        ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold"><i class="fa-solid fa-circle-check"></i> Bạn đã đăng ký (' + esc(myRsvp.TrangThaiThamGia || 'Tham gia') + ')</span>'
        : '';
      const safeId = esc(String(topM.ID || '')).replace(/'/g, "\\'");
      mtgBox.innerHTML = '<div class="bg-white/95 rounded-2xl p-3.5 md:p-4 border border-emerald-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
        '<div class="min-w-0 flex-1 space-y-1.5">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<p class="font-extrabold text-slate-900 text-sm md:text-base leading-snug">' + esc(mTitle) + '</p>' +
            myBadge +
          '</div>' +
          '<p class="text-xs text-slate-600 font-medium"><i class="fa-regular fa-calendar mr-1.5 text-emerald-600"></i>' + esc(mDateText + mTimeText + mPlaceText) + '</p>' +
          '<div class="flex flex-wrap items-center gap-2 pt-0.5">' +
            '<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200/70 text-xs font-extrabold text-emerald-800"><i class="fa-solid fa-users text-emerald-600"></i>' + activeRsvps.length + ' bạn tham gia • ' + totalPeople + ' suất</span>' +
          '</div>' +
        '</div>' +
        '<div class="flex items-center gap-2 shrink-0">' +
          '<button type="button" onclick="openRsvpModal(\'' + safeId + '\')" class="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs md:text-sm font-extrabold shadow-md shadow-emerald-600/20 transition flex items-center justify-center gap-1.5 cursor-pointer">' +
            '<i class="fa-solid fa-pen-to-square"></i> ' + (myRsvp ? 'Cập nhật đăng ký' : 'Đăng ký tham gia ngay') +
          '</button>' +
        '</div>' +
      '</div>';
    } else {
      mtgBox.innerHTML = '<div class="bg-white/85 rounded-2xl p-3.5 border border-emerald-100 flex items-center justify-between gap-2">' +
        '<span class="text-xs text-slate-500 italic">Chưa tạo lịch họp lớp mới.</span>' +
        '<button type="button" onclick="switchTab(\'meetings\')" class="px-3 py-1.5 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-extrabold shrink-0">Mở mục Họp lớp</button>' +
      '</div>';
    }
  }
  const evtBox = document.getElementById('dashEventBox');
  const evts = [...state.data.events].sort((a, b) => String(b.Ngay).localeCompare(String(a.Ngay)));
  if (evts.length > 0) {
    evtBox.innerHTML = evts.slice(0, 3).map(e => "\n          <div class=\"flex items-center justify-between bg-white/80 px-3 py-2 rounded-xl border border-sky-100\">\n            <div class=\"min-w-0\">\n              <p class=\"font-bold text-slate-700 text-xs truncate\">" + esc(e.LoaiSuKien) + " - " + esc(e.TenThanhVien) + "</p>\n              <p class=\"text-[11px] text-slate-500\">" + esc(formatDateVN(e.Ngay)) + " • " + fmtVND(e.TongChi) + "</p>\n            </div>\n            <span class=\"px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 " + (e.TrangThaiGiaiNgan === 'Đã giải ngân' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700') + "\">\n              " + esc(e.TrangThaiGiaiNgan) + "\n            </span>\n          </div>\n        ").join('');
  }
  const recent = [...txs].sort((a, b) => String(b.Ngay).localeCompare(String(a.Ngay))).slice(0, 5);
  const recentBox = document.getElementById('dashRecentTx');
  if (recent.length === 0) {
    recentBox.innerHTML = '<p class="text-slate-400 text-sm italic">Chưa có giao dịch nào.</p>';
  } else {
    recentBox.innerHTML = recent.map(t => {
      var isGift = isInKindGiftTx(t);
      var iconWrapCls = isGift ? 'bg-amber-100 text-amber-700' : (t.Loai === 'Thu' ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600');
      var iconCls = isGift ? 'fa-gift' : (t.Loai === 'Thu' ? 'fa-arrow-down' : 'fa-arrow-up');
      var amtCls = isGift ? 'text-amber-700' : (t.Loai === 'Thu' ? 'text-emerald-600' : 'text-rose-600');
      var amtTxt = isGift ? '🎁 Hiện vật (0 đ)' : ((t.Loai === 'Thu' ? '+' : '-') + fmtVND(t.SoTien));
      return '<div class="flex items-center justify-between p-3 rounded-2xl bg-slate-50/80 border border-slate-100 hover:bg-slate-100/70 transition">' +
        '<div class="flex items-center gap-3 min-w-0">' +
          '<div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ' + iconWrapCls + '"><i class="fa-solid ' + iconCls + ' text-xs"></i></div>' +
          '<div class="min-w-0">' +
            '<p class="font-bold text-slate-800 text-sm truncate">' + esc(t.HangMuc) + (t.TenThanhVien ? ' - ' + esc(t.TenThanhVien) : '') + '</p>' +
            '<p class="text-xs text-slate-500 truncate">' + esc(formatDateVN(t.Ngay)) + (t.GhiChu ? ' • ' + esc(t.GhiChu) : '') + '</p>' +
          '</div>' +
        '</div>' +
        '<span class="font-extrabold text-sm shrink-0 ml-2 ' + amtCls + '">' + amtTxt + '</span>' +
      '</div>';
    }).join('');
  }
  renderCategoryChart(catTotals);
  renderCashflowCharts(year);
}
var _catChartMode = 'Chi';
function fmtShortVND(val) {
  var n = Number(val || 0);
  var abs = Math.abs(n);
  var sign = n < 0 ? '-' : '';
  if (abs === 0) return '0';
  if (abs >= 1000000) {
    var tr = abs / 1000000;
    return sign + (tr % 1 === 0 ? tr.toFixed(0) : tr.toFixed(1).replace(/\.0$/, '')) + ' tr';
  }
  if (abs >= 1000) return sign + Math.round(abs / 1000) + 'k';
  return sign + String(abs);
}
function setCatChartMode(mode) {
  _catChartMode = (mode === 'Thu') ? 'Thu' : 'Chi';
  var bChi = document.getElementById('btnCatModeChi');
  var bThu = document.getElementById('btnCatModeThu');
  if (bChi && bThu) {
    if (_catChartMode === 'Chi') {
      bChi.className = 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold btn-theme transition';
      bThu.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-slate-800 transition';
    } else {
      bThu.className = 'px-2.5 py-1 rounded-lg text-[11px] font-extrabold btn-theme transition';
      bChi.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-500 hover:text-slate-800 transition';
    }
  }
  renderCategoryChart();
}
function renderCategoryChart() {
  if (typeof Chart === 'undefined') return;
  var canvas = document.getElementById('categoryChart');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  if (state.chartInstance) state.chartInstance.destroy();

  var year = String(state.selectedYear || new Date().getFullYear());
  var mode = _catChartMode || 'Chi';
  var hEl = document.getElementById('catChartHeading');
  if (hEl) hEl.innerHTML = (mode === 'Chi' ? 'Cơ cấu Chi năm ' : 'Cơ cấu Thu năm ') + '<span class="lblYear">' + esc(year) + '</span>';

  var totals = {};
  var sumAll = 0;
  var inKindList = [];
  ((state.data && state.data.transactions) ? state.data.transactions : []).forEach(function (t) {
    if (getTxYearStr(t) !== year) return;
    if (isInKindGiftTx(t)) {
      inKindList.push(t);
      return;
    }
    if (t.Loai !== mode) return;
    var amt = Number(t.SoTien || 0);
    if (amt <= 0) return;
    var k = t.HangMuc || 'Khác';
    totals[k] = (totals[k] || 0) + amt;
    sumAll += amt;
  });

  var entries = Object.keys(totals).map(function (k) { return { label: k, value: totals[k] }; })
    .sort(function (a, b) { return b.value - a.value; });

  var cLbl = document.getElementById('catChartCenterLbl');
  var cVal = document.getElementById('catChartCenterVal');
  if (cLbl) cLbl.textContent = mode === 'Chi' ? 'Tổng chi' : 'Tổng thu';
  if (cVal) cVal.textContent = fmtVND(sumAll);

  var palette = mode === 'Chi'
    ? ['#9a742b', '#c22929', '#d97706', '#334155', '#7c3aed', '#0284c7', '#be185d', '#64748b']
    : ['#0f766e', '#10b981', '#9a742b', '#2563eb', '#d97706', '#7c3aed', '#64748b'];

  var hasData = entries.length > 0 && sumAll > 0;
  var labels = hasData ? entries.map(function (x) { return x.label; }) : ['Chưa có phát sinh'];
  var values = hasData ? entries.map(function (x) { return x.value; }) : [1];
  var colors = hasData ? entries.map(function (_, idx) { return palette[idx % palette.length]; }) : ['#e5e7eb'];

  state.chartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: values,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: hasData,
          callbacks: {
            label: function (c) {
              var v = Number(c.parsed || 0);
              var pct = sumAll > 0 ? Math.round((v / sumAll) * 100) : 0;
              return ' ' + c.label + ': ' + fmtVND(v) + ' (' + pct + '%)';
            }
          }
        }
      }
    }
  });

  var listBox = document.getElementById('catChartBreakdown');
  if (listBox) {
    var buildGiftBoxHtml = function (withTopDivider) {
      return '<div class="' + (withTopDivider ? 'mt-2 pt-2 border-t border-dashed border-amber-300' : 'pl-2 border-l-2 border-amber-300') + '">' +
        '<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200/90 text-xs">' +
          '<span class="font-extrabold text-amber-800"><i class="fa-solid fa-gift mr-1"></i>Tài trợ hiện vật • Trao tay (' + inKindList.length + ' phần quà)</span>' +
          '<span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">0 đ • Hiện vật</span>' +
        '</div>' +
        '<div class="mt-1 space-y-1">' + inKindList.map(function (g) {
          var gWho = g.TenThanhVien ? g.TenThanhVien : 'Mạnh thường quân';
          return '<div class="flex items-start justify-between gap-2 px-2.5 py-1 rounded-lg bg-amber-50/50 text-[11px] text-amber-900">' +
            '<span class="min-w-0 truncate"><b>' + esc(gWho) + '</b>' + (g.GhiChu ? (' — ' + esc(g.GhiChu)) : '') + '</span>' +
            '<span class="shrink-0 text-amber-700 font-semibold">' + esc(formatDateVN(g.Ngay)) + '</span>' +
          '</div>';
        }).join('') + '</div>' +
      '</div>';
    };
    if (!hasData) {
      listBox.innerHTML = inKindList.length > 0
        ? buildGiftBoxHtml(false)
        : '<p class="text-xs text-slate-400 italic text-center py-2">Chưa có khoản ' + (mode === 'Chi' ? 'chi' : 'thu') + ' nào trong năm ' + esc(year) + '.</p>';
    } else {
      var giftInserted = false;
      var itemsHtml = entries.map(function (item, idx) {
        var col = palette[idx % palette.length];
        var pct = sumAll > 0 ? Math.round((item.value / sumAll) * 100) : 0;
        var rowHtml = '<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/80 border border-slate-200/70 text-xs">' +
          '<div class="flex items-center gap-2 min-w-0">' +
            '<span class="w-2.5 h-2.5 rounded-sm shrink-0" style="background:' + col + '"></span>' +
            '<span class="font-bold text-slate-700 truncate">' + esc(item.label) + '</span>' +
          '</div>' +
          '<div class="flex items-center gap-2 shrink-0">' +
            '<span class="font-extrabold text-slate-800">' + fmtVND(item.value) + '</span>' +
            '<span class="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-extrabold w-9 text-center">' + pct + '%</span>' +
          '</div>' +
        '</div>';
        if (mode === 'Thu' && inKindList.length > 0 && !giftInserted && String(item.label || '').indexOf('Tài trợ') !== -1) {
          giftInserted = true;
          rowHtml += buildGiftBoxHtml(false);
        }
        return rowHtml;
      }).join('');
      if (inKindList.length > 0 && !giftInserted) {
        itemsHtml += buildGiftBoxHtml(true);
      }
      listBox.innerHTML = itemsHtml;
    }
  }
}

// ========================================================================
// 2. THÀNH VIÊN (MEMBERS)
// ========================================================================
function getYearlyQuotasMap() {
  try {
    var raw = state.data && state.data.settings ? state.data.settings.yearlyQuotas : '';
    if (!raw) return {};
    var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (e) { return {}; }
}
function getYearlyDatesMap() {
  try {
    var raw = state.data && state.data.settings ? state.data.settings.yearlyDates : '';
    if (!raw) return {};
    var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (e) { return {}; }
}
function isInKindGiftTx(t) {
  if (!t) return false;
  var cat = String(t.HangMuc || '').trim();
  if (cat === 'Tài trợ hiện vật (0 đ)') return true;
  var src = String(t.Nguon || '').toLowerCase();
  if (src.indexOf('trao tay') !== -1 || src.indexOf('hiện vật') !== -1 || src.indexOf('hien vat') !== -1) return true;
  if (t.Loai === 'Thu' && cat === 'Tài trợ / Ủng hộ' && Number(t.SoTien || 0) === 0) return true;
  return false;
}
function getTxYearStr(t) {
  if (!t) return '';
  var y = String(t.Nam || '').trim();
  if (/^\d{4}$/.test(y)) return y;
  var d = String(t.Ngay || '').trim().substring(0, 4);
  return /^\d{4}$/.test(d) ? d : '';
}
function isDeceasedMember(m) {
  if (!m) return false;
  if (String(m.TrangThai || '').trim() === 'Đã mất') return true;
  var evs = (state.data && state.data.events) ? state.data.events : [];
  for (var i = 0; i < evs.length; i++) {
    var ev = evs[i];
    if (String(ev.ThanhVienID || '') !== String(m.ID || '')) continue;
    var loai = String(ev.LoaiSuKien || '').toLowerCase();
    if (loai.indexOf('viếng') === -1 && loai.indexOf('hiếu') === -1 && loai.indexOf('tang') === -1) continue;
    var meta = parseEventMeta(ev);
    if (meta.relation.toLowerCase() === 'bản thân') return true;
  }
  return false;
}
function getActiveMembersForQuota() {
  return (state.data && state.data.members ? state.data.members : []).filter(function (m) { return !isDeceasedMember(m); });
}
function getQuotaForYear(year) {
  var map = getYearlyQuotasMap();
  var y = String(year || state.selectedYear || new Date().getFullYear());
  if (Object.prototype.hasOwnProperty.call(map, y) && map[y] !== '' && map[y] !== null && map[y] !== undefined) {
    var n = Number(map[y]);
    if (!isNaN(n) && n >= 0) return n;
  }
  return Number((state.data && state.data.settings && state.data.settings.annualQuota) || 500000);
}
function getDateForYear(year) {
  var map = getYearlyDatesMap();
  var y = String(year || new Date().getFullYear());
  if (map[y] && /^\d{4}-\d{2}-\d{2}$/.test(String(map[y]))) return String(map[y]);
  if (y === String(new Date().getFullYear())) return todayISO();
  return y + '-01-15';
}
function getPaidByMemberInYear(year) {
  const map = {};
  const yrStr = String(year);
  const txs = state.data.transactions || [];

  // 1. Cộng các khoản Thu "Quỹ định kỳ" đích danh thành viên (hỗ trợ đối chiếu cả ThanhVienID lẫn TenThanhVien không dấu nếu thiếu ID)
  const membersList = state.data.members || [];
  const memberIdSet = new Set(membersList.map(m => String(m.ID || '').trim()));
  const nameToIdMap = {};
  membersList.forEach(m => {
    const k = removeVietnameseTones(m.HoTen || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (k && !nameToIdMap[k]) nameToIdMap[k] = m.ID;
  });
  txs.forEach(t => {
    const isAdjOut = (t.Loai === 'Chi' && String(t.Nguon || '').trim() === 'Điều chỉnh ma trận');
    if ((t.Loai === 'Thu' || isAdjOut) && getTxYearStr(t) === yrStr && String(t.HangMuc || '').trim() === 'Quỹ định kỳ') {
      let targetId = String(t.ThanhVienID || '').trim();
      if (!targetId || !memberIdSet.has(targetId)) {
        const nk = removeVietnameseTones(t.TenThanhVien || '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (nk && nameToIdMap[nk]) targetId = nameToIdMap[nk];
      }
      if (targetId) {
        const delta = isAdjOut ? -(Number(t.SoTien || 0)) : Number(t.SoTien || 0);
        map[targetId] = (map[targetId] || 0) + delta;
      }
    }
  });

  // 2. [v8.8.5] Tự động quy đổi phần dư sung quỹ từ các buổi "Thu gộp sự kiện" / "Tiền dư sự kiện sung quỹ" có danh sách "| Tham gia: ..."
  const nameToIds = {};
  (state.data.members || []).forEach(m => {
    const key = String(m.HoTen || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (!key) return;
    if (!nameToIds[key]) nameToIds[key] = [];
    nameToIds[key].push(m.ID);
  });

  txs.forEach(t => {
    if (t.Loai !== 'Thu' || getTxYearStr(t) !== yrStr) return;
    const hm = String(t.HangMuc || '').trim();
    if (hm !== 'Thu gộp sự kiện' && hm !== 'Tiền dư sự kiện sung quỹ') return;
    const note = String(t.GhiChu || '');
    if (note.indexOf('[KHÔNG TÍNH QUỸ NĂM]') !== -1) return;
    const pIdx = note.indexOf('| Tham gia:');
    if (pIdx === -1) return;

    const rawNames = note.slice(pIdx + '| Tham gia:'.length).replace(/\[[^\]]*\]/g, '').trim();
    const names = rawNames.split(',').map(s => s.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean);
    if (names.length === 0) return;

    let perPersonCredit = 0;
    const tagMatch = note.match(/\[ĐÓNG QUỸ NĂM:\s*([\d.,]+)\s*đ\]/);
    if (tagMatch) {
      perPersonCredit = Number(String(tagMatch[1]).replace(/[^\d]/g, '')) || 0;
    } else if (hm === 'Tiền dư sự kiện sung quỹ') {
      let surplusTotal = Number(t.SoTien || 0);
      const spMatch = note.match(/\+\s*Tài trợ\s+([\d.,]+)đ/);
      if (spMatch) {
        const spAmt = Number(String(spMatch[1]).replace(/[^\d]/g, '')) || 0;
        surplusTotal = Math.max(0, surplusTotal - spAmt);
      }
      if (surplusTotal > 0) perPersonCredit = Math.floor(surplusTotal / names.length);
    } else if (hm === 'Thu gộp sự kiện') {
      // Tìm dòng Chi tiệc đi kèm cùng ngày & nguồn Thu gộp có ghi "(Dư +...đ sung quỹ lớp)"
      const tNgay = String(t.Ngay || '').trim();
      const evPrefix = note.split('(')[0].trim();
      const matchingChi = txs.find(c =>
        c.Loai === 'Chi' &&
        getTxYearStr(c) === yrStr &&
        String(c.Ngay || '').trim() === tNgay &&
        (String(c.Nguon || '').indexOf('Thu gộp') !== -1 || (evPrefix && String(c.GhiChu || '').indexOf(evPrefix) === 0)) &&
        /\(Dư \+(\d+)đ sung quỹ lớp\)/.test(String(c.GhiChu || ''))
      );
      if (matchingChi) {
        const dm = String(matchingChi.GhiChu || '').match(/\(Dư \+(\d+)đ sung quỹ lớp\)/);
        let surplusTotal = dm ? (Number(dm[1]) || 0) : 0;
        const chiAmt = Number(matchingChi.SoTien || 0);
        const thuAmt = Number(t.SoTien || 0);
        if (thuAmt > 0 && chiAmt >= 0) {
          surplusTotal = Math.max(0, thuAmt - chiAmt);
        }
        if (surplusTotal > 0) perPersonCredit = Math.floor(surplusTotal / names.length);
      }
    }

    if (perPersonCredit > 0) {
      const creditedThisEvent = {};
      names.forEach(nKey => {
        const ids = nameToIds[nKey];
        if (ids && ids.length > 0) {
          ids.forEach(mid => {
            if (!creditedThisEvent[mid]) {
              creditedThisEvent[mid] = true;
              map[mid] = (map[mid] || 0) + perPersonCredit;
            }
          });
        }
      });
    }
  });

  return map;
}
function getMemberGroupCredits_(member) {
  if (!member || !member.HoTen) return [];
  const targetKey = removeVietnameseTones(member.HoTen || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!targetKey) return [];
  const txs = state.data.transactions || [];
  const out = [];
  txs.forEach(t => {
    if (t.Loai !== 'Thu') return;
    const hm = String(t.HangMuc || '').trim();
    if (hm !== 'Thu gộp sự kiện' && hm !== 'Tiền dư sự kiện sung quỹ') return;
    const note = String(t.GhiChu || '');
    if (note.indexOf('[KHÔNG TÍNH QUỸ NĂM]') !== -1) return;
    const pIdx = note.indexOf('| Tham gia:');
    if (pIdx === -1) return;
    const rawNames = note.slice(pIdx + '| Tham gia:'.length).replace(/\[[^\]]*\]/g, '').trim();
    const names = rawNames.split(',').map(s => removeVietnameseTones(s).trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean);
    if (names.length === 0 || names.indexOf(targetKey) === -1) return;

    const yrStr = getTxYearStr(t);
    let perPersonCredit = 0;
    const tagMatch = note.match(/\[ĐÓNG QUỸ NĂM:\s*([\d.,]+)\s*đ\]/);
    if (tagMatch) {
      perPersonCredit = Number(String(tagMatch[1]).replace(/[^\d]/g, '')) || 0;
    } else if (hm === 'Tiền dư sự kiện sung quỹ') {
      let surplusTotal = Number(t.SoTien || 0);
      const spMatch = note.match(/\+\s*Tài trợ\s+([\d.,]+)đ/);
      if (spMatch) {
        const spAmt = Number(String(spMatch[1]).replace(/[^\d]/g, '')) || 0;
        surplusTotal = Math.max(0, surplusTotal - spAmt);
      }
      if (surplusTotal > 0) perPersonCredit = Math.floor(surplusTotal / names.length);
    } else if (hm === 'Thu gộp sự kiện') {
      const tNgay = String(t.Ngay || '').trim();
      const evPrefix = note.split('(')[0].trim();
      const matchingChi = txs.find(c =>
        c.Loai === 'Chi' &&
        getTxYearStr(c) === yrStr &&
        String(c.Ngay || '').trim() === tNgay &&
        (String(c.Nguon || '').indexOf('Thu gộp') !== -1 || (evPrefix && String(c.GhiChu || '').indexOf(evPrefix) === 0)) &&
        /\(Dư \+(\d+)đ sung quỹ lớp\)/.test(String(c.GhiChu || ''))
      );
      if (matchingChi) {
        const dm = String(matchingChi.GhiChu || '').match(/\(Dư \+(\d+)đ sung quỹ lớp\)/);
        let surplusTotal = dm ? (Number(dm[1]) || 0) : 0;
        const chiAmt = Number(matchingChi.SoTien || 0);
        const thuAmt = Number(t.SoTien || 0);
        if (thuAmt > 0 && chiAmt >= 0) surplusTotal = Math.max(0, thuAmt - chiAmt);
        if (surplusTotal > 0) perPersonCredit = Math.floor(surplusTotal / names.length);
      }
    }
    if (perPersonCredit > 0) {
      const evTitle = note.split('(')[0].split('•')[0].split('|')[0].trim() || hm;
      out.push({
        Ngay: t.Ngay,
        Nam: yrStr,
        Loai: 'Thu',
        HangMuc: hm,
        SoTien: perPersonCredit,
        GhiChu: evTitle + ' — Dư sung quỹ năm ' + yrStr,
        isGroupCredit: true
      });
    }
  });
  return out;
}
function normalizeVNPhone(raw) {
  var d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 9 && /^[35789]/.test(d)) return '0' + d;
  if (d.length === 11 && d.indexOf('84') === 0) return '0' + d.slice(2);
  return d;
}
function formatVNPhone(raw) {
  var p = normalizeVNPhone(raw);
  if (!p) return '';
  if (p.length === 10) return p.slice(0, 4) + ' ' + p.slice(4, 7) + ' ' + p.slice(7);
  return p;
}
function formatDateVN(isoStr) {
  var s = String(isoStr || '').trim();
  if (!s) return 'Chưa cập nhật';
  var parts = s.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    if (parts[0] === '0000') return parts[2] + '/' + parts[1] + ' (Ẩn năm)';
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }
  return s;
}
function daysUntilBirthday(isoStr) {
  var s = String(isoStr || '').trim();
  if (!s) return null;
  var parts = s.split('-');
  if (parts.length < 3) return null;
  var month = Number(parts[1]) - 1;
  var day = Number(parts[2]);
  if (isNaN(month) || isNaN(day) || month < 0 || month > 11 || day < 1 || day > 31) return null;
  var now = new Date();
  now.setHours(0, 0, 0, 0);
  var next = new Date(now.getFullYear(), month, day);
  if (next < now) next = new Date(now.getFullYear() + 1, month, day);
  return Math.round((next - now) / 86400000);
}
function getMemberInitials(hoTen) {
  var words = String(hoTen || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[words.length - 2].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
}
function getAvatarColorClass(name) {
  var palettes = [
    'bg-emerald-100 text-emerald-700',
    'bg-sky-100 text-sky-700',
    'bg-indigo-100 text-indigo-700',
    'bg-amber-100 text-amber-800',
    'bg-rose-100 text-rose-700',
    'bg-violet-100 text-violet-700',
    'bg-teal-100 text-teal-700'
  ];
  var h = 0;
  var str = String(name || '');
  for (var i = 0; i < str.length; i++) h = ((h << 5) - h) + str.charCodeAt(i);
  return palettes[Math.abs(h) % palettes.length];
}
function isLeaderRole(role) {
  var r = String(role || '').toLowerCase();
  return r.indexOf('trưởng') !== -1 || r.indexOf('phó') !== -1 || r.indexOf('thủ quỹ') !== -1 || r.indexOf('ban liên lạc') !== -1;
}
function setMemberViewMode(mode) {
  state.memberViewMode = mode === 'table' ? 'table' : 'card';
  var bCard = document.getElementById('btnViewCard');
  var bTable = document.getElementById('btnViewTable');
  if (bCard && bTable) {
    if (state.memberViewMode === 'card') {
      bCard.className = 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white text-theme shadow-sm transition';
      bTable.className = 'px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800 transition';
    } else {
      bTable.className = 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white text-theme shadow-sm transition';
      bCard.className = 'px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800 transition';
    }
  }
  renderMembers();
}
function quickFilterMemberStatus(st) {
  var sel = document.getElementById('memberStatusFilter');
  if (sel) sel.value = st;
  renderMembers();
}
function copyMemberRemindZalo(memberId) {
  var m = state.data.members.find(function (x) { return x.ID === memberId; });
  if (!m) return;
  var quota = getQuotaForYear(state.selectedYear);
  var paidMap = getPaidByMemberInYear(state.selectedYear);
  var paid = paidMap[m.ID] || 0;
  var rem = Math.max(0, quota - paid);
  var s = state.data.settings || {};
  var bankName = BANK_NAMES[s.bankCode] || s.bankName || s.bankCode || 'Ngân hàng';
  var cleanName = removeVietnameseTones(m.HoTen || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
  var note = 'QUY9B ' + String(m.ID || '').toUpperCase() + ' ' + state.selectedYear + ' ' + cleanName;
  var msg = 'Chào bạn ' + m.HoTen + ' 👋\n' +
    'Ban liên lạc ' + (s.className || 'Lớp 9B') + ' gửi lời nhắc đóng quỹ năm ' + state.selectedYear + ' ạ:\n' +
    '• Số tiền cần đóng: ' + fmtVND(rem) + (paid > 0 ? (' (đã đóng ' + fmtVND(paid) + ')') : '') + '\n' +
    '• STK Quỹ lớp: ' + (s.bankAccount || '') + ' (' + bankName + ')\n' +
    '• Chủ TK: ' + (s.bankOwner || '') + '\n' +
    '• Nội dung CK: ' + note + '\n' +
    'Cảm ơn bạn nhiều nha! ❤️';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(msg).then(function () {
      toast('Đã copy lời nhắc đóng quỹ cho ' + m.HoTen + '! Dán vào Zalo gửi ngay nhé.', 'success');
    }).catch(function () {
      toast('Không tự copy được, bạn hãy mở QR đóng quỹ để xem thông tin.', 'warning');
    });
  } else {
    toast('Trình duyệt không hỗ trợ copy tự động.', 'warning');
  }
}
// ========================================================================
// TIỆN ÍCH v7.8: BẢNG SINH NHẬT CUỘN, BÁO TRÙNG THÀNH VIÊN & LỌC THIẾU THÔNG TIN
// ========================================================================
function getMemberMissingFields(m) {
  var missing = [];
  if (!normalizeVNPhone(m.SDT)) missing.push('SĐT');
  if (!String(m.NgaySinh || '').trim()) missing.push('Ngày sinh');
  if (!String(m.KhuVuc || '').trim()) missing.push('Khu vực');
  if (!String(m.NgheNghiep || '').trim()) missing.push('Nghề nghiệp');
  if (!String(m.DiaChi || '').trim()) missing.push('Địa chỉ');
  return missing;
}

function findDuplicateMembersFor(hoTen, sdt, excludeId) {
  var nameNorm = String(hoTen || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  var phoneNorm = normalizeVNPhone(sdt);
  var res = [];
  if (!nameNorm && !phoneNorm) return res;
  (state.data.members || []).forEach(function (m) {
    if (excludeId && String(m.ID) === String(excludeId)) return;
    var mName = String(m.HoTen || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
    var mPhone = normalizeVNPhone(m.SDT);
    var sameName = nameNorm && mName && (mName === nameNorm);
    var samePhone = phoneNorm && phoneNorm.length >= 9 && mPhone && (mPhone === phoneNorm);
    if (sameName || samePhone) {
      var reason = (sameName && samePhone) ? 'Trùng cả Họ tên & SĐT' : (samePhone ? 'Trùng SĐT' : 'Trùng Họ tên');
      res.push({ member: m, reason: reason });
    }
  });
  return res;
}

function getDuplicateMemberIdSet() {
  var nameMap = {};
  var phoneMap = {};
  var dupIds = new Set();
  (state.data.members || []).forEach(function (m) {
    var mName = String(m.HoTen || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
    var mPhone = normalizeVNPhone(m.SDT);
    if (mName) {
      if (!nameMap[mName]) nameMap[mName] = [];
      nameMap[mName].push(String(m.ID));
    }
    if (mPhone && mPhone.length >= 9) {
      if (!phoneMap[mPhone]) phoneMap[mPhone] = [];
      phoneMap[mPhone].push(String(m.ID));
    }
  });
  Object.keys(nameMap).forEach(function (k) {
    if (nameMap[k].length > 1) nameMap[k].forEach(function (id) { dupIds.add(id); });
  });
  Object.keys(phoneMap).forEach(function (k) {
    if (phoneMap[k].length > 1) phoneMap[k].forEach(function (id) { dupIds.add(id); });
  });
  return dupIds;
}

function checkMemberDuplicateLive() {
  var box = document.getElementById('memberDuplicateAlert');
  if (!box) return;
  var id = document.getElementById('mId') ? document.getElementById('mId').value : '';
  var hoTen = document.getElementById('mHoTen') ? document.getElementById('mHoTen').value : '';
  var sdt = document.getElementById('mSDT') ? document.getElementById('mSDT').value : '';
  var dups = findDuplicateMembersFor(hoTen, sdt, id);
  if (dups.length === 0) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = '<p class="font-extrabold text-rose-700"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Phát hiện ' + dups.length + ' thành viên có thể bị trùng:</p>' +
    dups.map(function (d) {
      return '<p class="text-[11px]">• <b>' + esc(d.member.HoTen) + '</b>' + (d.member.SDT ? (' — ' + esc(formatVNPhone(d.member.SDT))) : '') + (d.member.KhuVuc ? (' (' + esc(d.member.KhuVuc) + ')') : '') + ' <span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">' + esc(d.reason) + '</span></p>';
    }).join('');
}

function getAllBirthdaysSorted() {
  var now = new Date();
  now.setHours(0, 0, 0, 0);
  var curM = now.getMonth() + 1;
  var nextM = curM === 12 ? 1 : curM + 1;
  var out = [];
  (state.data.members || []).forEach(function (m) {
    if (!m.NgaySinh) return;
    var parts = String(m.NgaySinh).split('-');
    if (parts.length < 3) return;
    var y = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    if (!month || !day) return;
    var next = new Date(now.getFullYear(), month - 1, day);
    if (next < now) next = new Date(now.getFullYear() + 1, month - 1, day);
    var diff = Math.round((next - now) / 86400000);
    var age = y > 1900 ? (next.getFullYear() - y) : null;
    out.push({
      member: m,
      day: day,
      month: month,
      diff: diff,
      age: age,
      isThisMonth: month === curM,
      isNextMonth: month === nextM
    });
  });
  out.sort(function (a, b) { return a.diff - b.diff; });
  return out;
}

function openBirthdayListModal(filterKey) {
  state.bdayModalFilter = filterKey || '30d';
  renderBirthdayListModal();
  openModal('birthdayListModal');
}

function renderBirthdayListModal() {
  var all = getAllBirthdaysSorted();
  var f = state.bdayModalFilter || '30d';
  var c30 = all.filter(function (x) { return x.diff <= 30; });
  var cThis = all.filter(function (x) { return x.isThisMonth; });
  var cNext = all.filter(function (x) { return x.isNextMonth; });
  var list = f === '30d' ? c30 : (f === 'this_month' ? cThis : (f === 'next_month' ? cNext : all));

  var badge = document.getElementById('bdayModalCountBadge');
  if (badge) badge.textContent = String(list.length);

  var tabsEl = document.getElementById('bdayModalTabs');
  if (tabsEl) {
    var tabBtn = function (key, label, cnt) {
      var act = f === key;
      return '<button type="button" onclick="openBirthdayListModal(\'' + key + '\')" class="px-3 py-1.5 rounded-full text-xs font-extrabold transition ' + (act ? 'bg-pink-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-600 hover:bg-pink-50') + '">' + label + ' (' + cnt + ')</button>';
    };
    tabsEl.innerHTML =
      tabBtn('30d', '30 ngày tới', c30.length) +
      tabBtn('this_month', 'Tháng này', cThis.length) +
      tabBtn('next_month', 'Tháng sau', cNext.length) +
      tabBtn('all', 'Cả năm', all.length);
  }

  var listEl = document.getElementById('bdayModalList');
  if (!listEl) return;
  if (list.length === 0) {
    listEl.innerHTML = '<div class="text-center py-10 text-slate-400 text-sm">Không có sinh nhật nào trong khoảng thời gian này.</div>';
    return;
  }
  var showContact = Boolean(state.isTreasurer || state.hasMemberAccess || (state.data.access && state.data.access.canViewContacts) || state.data.settings.publicContactOpen === 'true');
  listEl.innerHTML = list.map(function (item) {
    var m = item.member;
    var safeN = esc(m.HoTen).replace(/'/g, '&#39;');
    var initials = getMemberInitials(m.HoTen);
    var avCls = getAvatarColorClass(m.HoTen);
    var phoneClean = normalizeVNPhone(m.SDT);
    var isToday = item.diff === 0;
    var diffLabel = isToday ? '🎉 Hôm nay!' : (item.diff === 1 ? '🎂 Ngày mai' : ('Còn ' + item.diff + ' ngày'));
    var zaloBtn = (showContact && phoneClean)
      ? '<a href="https://zalo.me/' + phoneClean + '" target="_blank" rel="noopener" class="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[11px] font-bold transition"><i class="fa-solid fa-comment-dots mr-1"></i>Zalo</a>'
      : '';
    return '<div class="flex items-center justify-between gap-2.5 p-3 rounded-2xl border ' + (isToday ? 'bg-pink-50 border-pink-300 shadow-xs' : 'bg-white border-slate-100 hover:border-pink-200') + ' transition">' +
      '<div class="flex items-center gap-3 min-w-0">' +
        '<div class="w-10 h-10 rounded-full ' + avCls + ' flex items-center justify-center font-extrabold text-xs shrink-0">' + esc(initials) + '</div>' +
        '<div class="min-w-0">' +
          '<p class="font-extrabold text-slate-800 text-sm truncate">' + esc(m.HoTen) + (m.BietDanh ? ' <span class="text-xs font-normal text-slate-400">(' + esc(m.BietDanh) + ')</span>' : '') + '</p>' +
          '<p class="text-xs text-slate-600 flex flex-wrap items-center gap-1.5 mt-0.5">' +
            '<span class="font-bold text-pink-600"><i class="fa-solid fa-cake-candles mr-1"></i>' + esc(formatDateVN(m.NgaySinh)) + '</span>' +
            '<span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ' + (isToday ? 'bg-pink-600 text-white' : 'bg-pink-100 text-pink-700') + '">' + diffLabel + '</span>' +
            (item.age ? '<span class="text-[11px] text-slate-400">• ' + item.age + ' tuổi</span>' : '') +
          '</p>' +
        '</div>' +
      '</div>' +
      '<div class="flex items-center gap-1.5 shrink-0">' +
        zaloBtn +
        '<button type="button" onclick="copyBirthdayWishZalo(\'' + safeN + '\')" class="px-2.5 py-1.5 rounded-lg ' + (isToday ? 'bg-pink-600 hover:bg-pink-700 text-white' : 'bg-pink-100 hover:bg-pink-200 text-pink-700') + ' text-[11px] font-extrabold transition cursor-pointer"><i class="fa-regular fa-copy mr-1"></i>Copy chúc</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

function removeVNDiacritics(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}
function smartVNMatch(text, query) {
  var qRaw = String(query || '').normalize('NFC').toLowerCase().trim();
  if (!qRaw) return true;
  var textNFC = String(text || '').normalize('NFC').toLowerCase();
  var textNoTone = removeVNDiacritics(textNFC);
  var tokens = qRaw.split(/\s+/).filter(Boolean);
  for (var i = 0; i < tokens.length; i++) {
    var tk = tokens[i];
    var tkNoTone = removeVNDiacritics(tk);
    var hasTone = (tkNoTone !== tk);
    if (hasTone) {
      if (textNFC.indexOf(tk) === -1) return false;
    } else {
      if (textNoTone.indexOf(tkNoTone) === -1) return false;
    }
  }
  return true;
}
function clearMemberSearch() {
  var el = document.getElementById('memberSearch');
  if (el) { el.value = ''; el.focus(); }
  renderMembers();
}
function resetMemberFilters() {
  var s = document.getElementById('memberSearch');
  if (s) s.value = '';
  var st = document.getElementById('memberStatusFilter');
  if (st) st.value = 'all';
  var rg = document.getElementById('memberRegionFilter');
  if (rg) rg.value = 'all';
  var jb = document.getElementById('memberJobFilter');
  if (jb) jb.value = 'all';
  renderMembers();
}
function buildMemberYearSelectHtml() {
  var ySet = {};
  var curY = new Date().getFullYear();
  ySet[String(state.selectedYear || curY)] = true;
  ySet[String(curY)] = true;
  ((state.data && state.data.transactions) ? state.data.transactions : []).forEach(function (t) {
    var y = String(t.Nam || (t.Ngay ? String(t.Ngay).substring(0, 4) : '')).trim();
    if (/^\d{4}$/.test(y)) ySet[y] = true;
  });
  Object.keys(getYearlyQuotasMap()).forEach(function (k) { if (/^\d{4}$/.test(k)) ySet[k] = true; });
  var years = Object.keys(ySet).sort(function (a, b) { return Number(b) - Number(a); });
  return '<select onchange="onMemberYearQuickSwitch(this.value)" title="Đổi năm xem trạng thái đóng quỹ" class="px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-extrabold text-theme mr-1 cursor-pointer">' +
    years.map(function (y) {
      return '<option value="' + y + '"' + (String(state.selectedYear) === y ? ' selected' : '') + '>Năm ' + y + '</option>';
    }).join('') +
  '</select>';
}

function onMemberYearQuickSwitch(yr) {
  state.selectedYear = String(yr || new Date().getFullYear());
  state.yearUserPicked = true;
  var dashSel = document.getElementById('dashYearFilter');
  if (dashSel) dashSel.value = state.selectedYear;
  var bulkSel = document.getElementById('bulkPayYear');
  if (bulkSel) bulkSel.value = state.selectedYear;
  renderAll();
}

function quickRecordMemberQuota(memberId) {
  if (!state.isTreasurer) return openPersonalQrModal(memberId);
  var yr = String(state.selectedYear || new Date().getFullYear());
  var quota = getQuotaForYear(yr);
  if (quota === 0) return toast('Năm ' + yr + ' không thu quỹ định kỳ (0 đ).', 'info');
  var paidMap = getPaidByMemberInYear(yr);
  var rem = Math.max(0, quota - (paidMap[memberId] || 0));
  openTxModal('Thu');
  var yrEl = document.getElementById('txNam');
  if (yrEl) {
    populateTxYearOptions(yr);
    yrEl.value = yr;
  }
  var hmEl = document.getElementById('txHangMuc');
  if (hmEl) hmEl.value = 'Quỹ định kỳ';
  var memEl = document.getElementById('txMemberId');
  if (memEl) memEl.value = memberId;
  var amtEl = document.getElementById('txSoTien');
  if (amtEl && rem > 0) {
    amtEl.value = formatNumberVN(rem);
    formatMoneyInput(amtEl, 'txAmountWords');
  }
  updateTxMemberQuotaHint();
}

var _sealUidCounter = 0;
function buildPaidSealSvg(year, compact) {
  var sz = compact ? 42 : 58;
  var yr = esc(String(year || ''));
  var uid = (++_sealUidCounter);
  return '<span class="paid-seal-badge" title="Đã đóng đủ quỹ năm ' + yr + '">' +
    '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="sealG_' + uid + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
          '<stop offset="0%" stop-color="#faecc0"/>' +
          '<stop offset="45%" stop-color="#d4ad52"/>' +
          '<stop offset="100%" stop-color="#8b631a"/>' +
        '</linearGradient>' +
        '<radialGradient id="sealR_' + uid + '" cx="42%" cy="36%" r="65%">' +
          '<stop offset="0%" stop-color="#a81d1d"/>' +
          '<stop offset="100%" stop-color="#680c0c"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<path d="M50 3 C55 3 58 8 63 9 C68 10 73 7 77 10 C81 13 81 19 85 23 C89 27 94 28 96 33 C98 38 94 43 95 48 C96 53 99 58 97 63 C95 68 89 70 87 75 C85 80 86 86 81 89 C76 92 71 89 66 91 C61 93 58 97 52 97 C46 97 43 93 38 91 C33 89 28 92 23 89 C18 86 19 80 17 75 C15 70 9 68 7 63 C5 58 8 53 9 48 C10 43 6 38 8 33 C10 28 15 27 19 23 C23 19 23 13 27 10 C31 7 36 10 41 9 C46 8 45 3 50 3 Z" fill="url(#sealG_' + uid + ')" stroke="#7c5615" stroke-width="1.2"/>' +
      '<circle cx="50" cy="50" r="37" fill="url(#sealR_' + uid + ')" stroke="#f3dc98" stroke-width="1.8"/>' +
      '<circle cx="50" cy="50" r="32.5" fill="none" stroke="#e8c772" stroke-width="1.2" stroke-dasharray="2.5 2.2"/>' +
      '<text x="50" y="47" text-anchor="middle" fill="#f7df99" font-size="13.5" font-weight="900" font-family="Plus Jakarta Sans, Arial, sans-serif">ĐÃ ĐÓNG</text>' +
      '<text x="50" y="65" text-anchor="middle" fill="#f7df99" font-size="15.5" font-weight="900" font-family="Plus Jakarta Sans, Arial, sans-serif">' + yr + '</text>' +
    '</svg>' +
  '</span>';
}
function buildMemberPayBadgeHtml(memberId, paid, quota, compact) {
  var yr = String(state.selectedYear || new Date().getFullYear());
  var pad = compact ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-1 text-[11px]';
  var isHeritage = isHeritageThemeActive();
  if (quota === 0) {
    return '<span class="' + pad + ' rounded-full font-bold bg-sky-100 text-sky-800 whitespace-nowrap shrink-0">Không thu ' + esc(yr) + '</span>';
  }
  if (paid >= quota) {
    if (compact) {
      var paidCls = isHeritage
        ? 'bg-[#8b1818] text-[#f7df99] border border-[#d4ad52] shadow-sm'
        : 'bg-emerald-100 text-emerald-700';
      return '<span class="' + pad + ' rounded-full font-extrabold ' + paidCls + ' whitespace-nowrap shrink-0"><i class="fa-solid fa-circle-check mr-1"></i>Đã đóng ' + esc(yr) + '</span>';
    }
    return buildPaidSealSvg(yr, false);
  }
  var clickTitle = state.isTreasurer ? 'Bấm để ghi nộp quỹ nhanh cho thành viên này' : 'Bấm để mở mã QR đóng quỹ';
  if (paid > 0) {
    return '<button type="button" onclick="quickRecordMemberQuota(\'' + memberId + '\')" title="' + clickTitle + '" class="' + pad + ' rounded-full font-bold bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-300/80 whitespace-nowrap shrink-0 transition cursor-pointer">1 phần (' + fmtVND(paid) + ')</button>';
  }
  var unpaidCls = isHeritage
    ? 'bg-[#fbf1d5] hover:bg-[#f6e3b3] text-[#8a5d16] border border-[#dfc17b]'
    : 'bg-rose-100 hover:bg-rose-200 text-rose-700';
  return '<button type="button" onclick="quickRecordMemberQuota(\'' + memberId + '\')" title="' + clickTitle + '" class="' + pad + ' rounded-full font-bold ' + unpaidCls + ' whitespace-nowrap shrink-0 transition cursor-pointer">Chưa đóng ' + esc(yr) + '</button>';
}

function renderMembers() {
  const qRaw = (document.getElementById('memberSearch').value || '').trim();
  const clearBtn = document.getElementById('memberSearchClearBtn');
  if (clearBtn) clearBtn.classList.toggle('hidden', qRaw.length === 0);
  const statusFilter = document.getElementById('memberStatusFilter').value;
  const regionEl = document.getElementById('memberRegionFilter');
  const regionFilter = regionEl ? regionEl.value : 'all';
  const jobEl = document.getElementById('memberJobFilter');
  const jobFilter = jobEl ? jobEl.value : 'all';
  const quota = getQuotaForYear(state.selectedYear);
  const paidMap = getPaidByMemberInYear(state.selectedYear);
  const showContact = Boolean(state.isTreasurer || state.hasMemberAccess || (state.data.access && state.data.access.canViewContacts) || state.data.settings.publicContactOpen === 'true');

  // Đếm nhanh theo trạng thái, thiếu thông tin & trùng lặp cho thanh Summary Bar (v7.8)
  var dupIdSet = getDuplicateMemberIdSet();
  var cntAll = state.data.members.length, cntPaid = 0, cntPartial = 0, cntUnpaid = 0, cntIncomplete = 0, cntDup = dupIdSet.size, cntDeceased = 0;
  state.data.members.forEach(function (m) {
    if (isDeceasedMember(m)) { cntDeceased++; return; }
    var p = paidMap[m.ID] || 0;
    if (p >= quota) cntPaid++;
    else if (p > 0) cntPartial++;
    else cntUnpaid++;
    if (getMemberMissingFields(m).length > 0) cntIncomplete++;
  });
  var sumBar = document.getElementById('memberSummaryBar');
  if (sumBar) {
    var pillCls = function (key, activeCls) {
      return statusFilter === key
        ? ('px-3 py-1 rounded-full text-xs font-extrabold shadow-sm transition cursor-pointer ' + activeCls)
        : 'px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition cursor-pointer';
    };
    sumBar.innerHTML =
      buildMemberYearSelectHtml() +
      '<button type="button" onclick="quickFilterMemberStatus(\'all\')" class="' + pillCls('all', 'bg-slate-800 text-white') + '">Tất cả (' + cntAll + ')</button>' +
      (quota === 0
        ? '<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-sky-100 text-sky-800 border border-sky-200">✓ Năm không thu quỹ (0 đ)</span>'
        : ('<button type="button" onclick="quickFilterMemberStatus(\'paid\')" class="' + pillCls('paid', 'bg-emerald-600 text-white') + '">✓ Đã đóng đủ (' + cntPaid + ')</button>' +
           '<button type="button" onclick="quickFilterMemberStatus(\'partial\')" class="' + pillCls('partial', 'bg-amber-500 text-white') + '">◔ Đóng 1 phần (' + cntPartial + ')</button>' +
           '<button type="button" onclick="quickFilterMemberStatus(\'unpaid\')" class="' + pillCls('unpaid', 'bg-rose-600 text-white') + '">✕ Chưa đóng (' + cntUnpaid + ')</button>')) +
      (showContact ? '<button type="button" onclick="quickFilterMemberStatus(\'incomplete\')" class="' + pillCls('incomplete', 'bg-orange-500 text-white') + '">📝 Thiếu thông tin (' + cntIncomplete + ')</button>' : '') +
      (showContact && cntDup > 0 ? '<button type="button" onclick="quickFilterMemberStatus(\'duplicate\')" class="' + pillCls('duplicate', 'bg-fuchsia-600 text-white') + '">⚠️ Trùng tên/SĐT (' + cntDup + ')</button>' : '');
  }
  var privBanner = document.getElementById('memberPrivacyBanner');
  if (privBanner) {
    if (!showContact) {
      privBanner.className = 'p-3 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-2.5';
      privBanner.innerHTML =
        '<div class="flex items-center gap-2.5 min-w-0">' +
          '<span class="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 text-xs"><i class="fa-solid fa-shield-halved"></i></span>' +
          '<div class="text-xs text-indigo-950">' +
            '<p class="font-extrabold">Thông tin SĐT, Zalo, Địa chỉ & Gia đình đang được bảo mật</p>' +
            '<p class="text-[11px] text-indigo-700">Thành viên lớp 9B nhập mã xem danh bạ để liên hệ bạn bè.</p>' +
          '</div>' +
        '</div>' +
        '<button type="button" onclick="openMemberCodeModal()" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition shrink-0"><i class="fa-solid fa-key mr-1"></i>Nhập mã xem danh bạ</button>';
    } else if (!state.isTreasurer && state.hasMemberAccess) {
      privBanner.className = 'px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs';
      privBanner.innerHTML =
        '<span class="font-bold text-emerald-800"><i class="fa-solid fa-lock-open mr-1.5"></i>Đã mở khóa Danh bạ lớp (Chế độ Thành viên)</span>' +
        '<button type="button" onclick="lockMemberAccessCode()" class="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-100 font-bold text-[11px]">Khóa lại</button>';
    } else {
      privBanner.className = 'hidden';
      privBanner.innerHTML = '';
    }
  }

  const list = state.data.members.filter(m => {
    const phoneNorm = normalizeVNPhone(m.SDT);
    const matchText = !qRaw
      || smartVNMatch((m.HoTen || '') + ' ' + (m.BietDanh || ''), qRaw)
      || smartVNMatch((m.SDT || '') + ' ' + phoneNorm, qRaw)
      || smartVNMatch(m.KhuVuc || '', qRaw)
      || smartVNMatch(m.NgheNghiep || '', qRaw);
    if (!matchText) return false;
    if (regionFilter !== 'all' && String(m.KhuVuc || '').trim() !== regionFilter) return false;
    if (jobFilter !== 'all' && String(m.NgheNghiep || '').trim() !== jobFilter) return false;
    const deceased = isDeceasedMember(m);
    const paid = paidMap[m.ID] || 0;
    const st = deceased ? 'deceased' : (paid >= quota ? 'paid' : paid > 0 ? 'partial' : 'unpaid');
    if (statusFilter === 'incomplete') {
      if (deceased || getMemberMissingFields(m).length === 0) return false;
    } else if (statusFilter === 'duplicate') {
      if (!dupIdSet.has(String(m.ID))) return false;
    } else if (statusFilter !== 'all' && st !== statusFilter) {
      return false;
    }
    return true;
  });
  state.lastFilteredMembers = list;

  const grid = document.getElementById('membersGrid');
  const tableWrap = document.getElementById('membersTableWrap');
  const tableBody = document.getElementById('membersTableBody');
  const isTable = state.memberViewMode === 'table';

  if (grid) grid.classList.toggle('hidden', isTable);
  if (tableWrap) tableWrap.classList.toggle('hidden', !isTable);

  if (list.length === 0) {
    if (isTable && tableBody) {
      tableBody.innerHTML = '<tr><td colspan="7" class="text-center py-10 text-slate-400">Không tìm thấy thành viên phù hợp.<div class="mt-3"><button type="button" onclick="resetMemberFilters()" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"><i class="fa-solid fa-rotate-left mr-1"></i>Đặt lại bộ lọc</button></div></td></tr>';
    } else if (grid) {
      grid.innerHTML = '<div class="col-span-full text-center py-10 text-slate-400">Không tìm thấy thành viên phù hợp.</div>';
    }
    return;
  }

  if (isTable && tableBody) {
    tableBody.innerHTML = list.map(function (m, idx) {
      var deceased = isDeceasedMember(m);
      var paid = paidMap[m.ID] || 0;
      var remaining = deceased ? 0 : Math.max(0, quota - paid);
      var badge = deceased
        ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-neutral-800 text-neutral-200 border border-neutral-600 whitespace-nowrap">🕯️ Tưởng nhớ</span>'
        : buildMemberPayBadgeHtml(m.ID, paid, quota, true);
      var phoneClean = normalizeVNPhone(m.SDT);
      var phoneFmt = formatVNPhone(m.SDT);
      var leader = isLeaderRole(m.VaiTro);
      var initials = getMemberInitials(m.HoTen);
      var avCls = deceased ? 'bg-neutral-800 text-neutral-200 ring-2 ring-neutral-600' : (getAvatarColorClass(m.HoTen) + (leader ? ' ring-2 ring-amber-400' : ''));
      var bDiff = deceased ? null : daysUntilBirthday(m.NgaySinh);
      var bBadge = (bDiff !== null && bDiff <= 30) ? (' <span class="px-1.5 py-0.5 rounded bg-pink-100 text-pink-700 text-[10px] font-bold whitespace-nowrap">🎂 ' + (bDiff === 0 ? 'Hôm nay' : ('còn ' + bDiff + 'n')) + '</span>') : '';
      var contactCell = !showContact
        ? '<span class="' + (deceased ? 'text-neutral-500' : 'text-slate-400') + ' text-xs">••••••••••</span>'
        : (phoneClean
          ? '<div class="flex items-center gap-1.5 flex-wrap"><span class="font-bold ' + (deceased ? 'text-neutral-300' : 'text-slate-700') + ' whitespace-nowrap">' + esc(phoneFmt) + '</span>' +
            (deceased ? '' : '<a href="tel:' + phoneClean + '" title="Gọi ngay" class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[10px] font-bold"><i class="fa-solid fa-phone"></i></a><a href="https://zalo.me/' + phoneClean + '" target="_blank" rel="noopener" title="Nhắn Zalo" class="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 hover:bg-sky-100 text-[10px] font-extrabold">Zalo</a>') + '</div>'
          : '<span class="' + (deceased ? 'text-neutral-500' : 'text-slate-400') + ' text-xs">Chưa có</span>');
      return '<tr class="' + (deceased ? 'bg-neutral-950 text-neutral-100 hover:bg-neutral-900 border-b border-neutral-800' : 'hover:bg-slate-50/80') + ' transition">' +
        '<td class="py-2.5 px-3 text-center ' + (deceased ? 'text-neutral-400' : 'text-slate-400') + ' font-bold">' + (idx + 1) + '</td>' +
        '<td class="py-2.5 px-3">' +
          '<div class="flex items-center gap-2.5 cursor-pointer" onclick="openMemberHistory(\'' + m.ID + '\')">' +
            '<div class="w-7 h-7 rounded-full ' + avCls + ' flex items-center justify-center font-extrabold text-[10px] shrink-0">' + esc(initials) + '</div>' +
            '<div class="min-w-0">' +
              '<div class="font-extrabold ' + (deceased ? 'text-white' : 'text-slate-800') + ' whitespace-nowrap">' + esc(m.HoTen) + (m.BietDanh ? ' <span class="' + (deceased ? 'text-neutral-400' : 'text-slate-400') + ' font-normal">(' + esc(m.BietDanh) + ')</span>' : '') + '</div>' +
              '<div class="text-[11px] ' + (deceased ? 'text-neutral-400 font-semibold' : (leader ? 'text-amber-700 font-bold' : 'text-slate-500')) + '">' + (deceased ? '🕯️ Tưởng nhớ • ' : (leader ? '👑 ' : '')) + esc(m.VaiTro || 'Thành viên') + '</div>' +
            '</div>' +
          '</div>' +
        '</td>' +
        '<td class="py-2.5 px-3">' + contactCell + '</td>' +
        '<td class="py-2.5 px-3">' +
          '<div class="flex flex-wrap gap-1">' +
            (m.NgheNghiep ? '<span class="px-2 py-0.5 rounded ' + (deceased ? 'bg-neutral-800 text-neutral-300 border border-neutral-700' : 'bg-indigo-50 text-indigo-700') + ' text-[10px] font-bold">' + esc(m.NgheNghiep) + '</span>' : '') +
            (m.KhuVuc ? '<span class="px-2 py-0.5 rounded ' + (deceased ? 'bg-neutral-800 text-neutral-300 border border-neutral-700' : 'bg-sky-50 text-sky-700') + ' text-[10px] font-bold">' + esc(m.KhuVuc) + '</span>' : '') +
          '</div>' +
        '</td>' +
        '<td class="py-2.5 px-3 whitespace-nowrap text-xs ' + (deceased ? 'text-neutral-400' : 'text-slate-600') + '">' + esc(formatDateVN(m.NgaySinh)) + bBadge + '</td>' +
        '<td class="py-2.5 px-3 text-center">' + badge + '</td>' +
        '<td class="py-2.5 px-3 text-right whitespace-nowrap">' +
          '<div class="inline-flex items-center gap-1.5">' +
            (remaining > 0 ? '<button onclick="openPersonalQrModal(\'' + m.ID + '\')" title="QR đóng quỹ" class="px-2 py-1 rounded-lg ' + (isHeritageThemeActive() ? 'heritage-gold-btn' : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100') + ' text-[11px] font-bold"><i class="fa-solid fa-qrcode"></i></button>' : '') +
            (remaining > 0 ? '<button onclick="copyMemberRemindZalo(\'' + m.ID + '\')" title="Copy tin nhắn nhắc đóng quỹ Zalo" class="px-2 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold hover:bg-amber-100"><i class="fa-regular fa-comment-dots"></i></button>' : '') +
            '<button onclick="openMemberHistory(\'' + m.ID + '\')" title="Lịch sử đóng góp" class="px-2 py-1 rounded-lg ' + (deceased ? 'bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700' : 'bg-slate-100 text-slate-600 hover:text-theme') + ' text-[11px] font-bold"><i class="fa-solid fa-clock-rotate-left"></i></button>' +
            (state.isTreasurer ? '<button onclick="openMemberModal(\'' + m.ID + '\')" title="Sửa" class="px-2 py-1 rounded-lg ' + (deceased ? 'text-neutral-400 hover:text-white' : 'text-slate-500 hover:text-slate-800') + ' text-[11px]"><i class="fa-solid fa-pen"></i></button><button onclick="deleteItem(\'MEMBERS\', \'' + m.ID + '\')" title="Xóa" class="px-2 py-1 rounded-lg text-rose-400 hover:text-rose-500 text-[11px]"><i class="fa-solid fa-trash"></i></button>' : '') +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join('');
    return;
  }

  grid.innerHTML = list.map(m => {
    const deceased = isDeceasedMember(m);
    const paid = paidMap[m.ID] || 0;
    const remaining = deceased ? 0 : Math.max(0, quota - paid);
    let badge = deceased
      ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-neutral-800 text-neutral-100 border border-neutral-600 shrink-0">🕯️ Tưởng nhớ</span>'
      : buildMemberPayBadgeHtml(m.ID, paid, quota, false);

    const leader = isLeaderRole(m.VaiTro);
    const initials = getMemberInitials(m.HoTen);
    const isHeritage = isHeritageThemeActive();
    const avCls = deceased
      ? 'bg-neutral-800 text-neutral-200 ring-2 ring-neutral-600'
      : (isHeritage ? 'heritage-gold-avatar' : (getAvatarColorClass(m.HoTen) + (leader ? ' ring-2 ring-amber-400 shadow-sm' : '')));
    const phoneClean = normalizeVNPhone(m.SDT);
    const phoneFmt = formatVNPhone(m.SDT);
    const bDiff = deceased ? null : daysUntilBirthday(m.NgaySinh);
    const bdayBadge = (bDiff !== null && bDiff <= 30)
      ? ' <span class="ml-1 px-1.5 py-0.5 rounded-full bg-pink-100 text-pink-700 text-[10px] font-extrabold">🎂 ' + (bDiff === 0 ? 'Hôm nay!' : ('Sắp SN • ' + bDiff + 'n')) + '</span>'
      : '';

    const phoneRowHtml = (isHeritage && !deceased)
      ? '<div class="mt-2.5 px-3 py-2 rounded-xl heritage-phone-bar flex items-center justify-between gap-2 relative z-10">' +
          '<span class="font-extrabold tracking-wide text-xs text-[#3d2807] flex items-center gap-1.5"><i class="fa-solid fa-phone text-[#966a1d] text-[11px]"></i>' + (showContact ? (phoneClean ? esc(phoneFmt) : 'Chưa cập nhật SĐT') : '••••••••••') + '</span>' +
          (showContact && phoneClean
            ? '<div class="flex items-center gap-1.5 shrink-0"><a href="tel:' + phoneClean + '" class="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shadow-sm transition"><i class="fa-solid fa-phone mr-1"></i>Gọi</a><a href="https://zalo.me/' + phoneClean + '" target="_blank" rel="noopener" class="px-2.5 py-1 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-extrabold shadow-sm transition"><i class="fa-solid fa-comment-dots mr-1"></i>Zalo</a></div>'
            : '') +
        '</div>'
      : (!showContact
        ? '<p><i class="fa-solid fa-phone w-4 ' + (deceased ? 'text-neutral-500' : 'text-slate-400') + '"></i> •••••••••• (Ẩn)</p>'
        : (phoneClean
          ? '<div class="flex items-center justify-between gap-2">' +
              '<span class="font-bold ' + (deceased ? 'text-neutral-300' : 'text-slate-700') + '"><i class="fa-solid fa-phone w-4 ' + (deceased ? 'text-neutral-500' : 'text-slate-400') + '"></i> ' + esc(phoneFmt) + '</span>' +
              (deceased ? '' : '<div class="flex items-center gap-1.5 shrink-0"><a href="tel:' + phoneClean + '" class="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold transition"><i class="fa-solid fa-phone-volume mr-1"></i>Gọi</a><a href="https://zalo.me/' + phoneClean + '" target="_blank" rel="noopener" class="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200/80 text-[10px] font-extrabold transition"><i class="fa-solid fa-comment-dots mr-1"></i>Zalo</a></div>') +
            '</div>'
          : '<p><i class="fa-solid fa-phone w-4 ' + (deceased ? 'text-neutral-500' : 'text-slate-400') + '"></i> Chưa cập nhật</p>'));

    const jobRegionHtml = (m.NgheNghiep || m.KhuVuc)
      ? '<div class="flex flex-wrap gap-1.5 mt-2.5 relative z-10">' +
        (m.NgheNghiep ? '<span class="px-2.5 py-0.5 rounded-lg ' + (deceased ? 'bg-neutral-800 text-neutral-300 border border-neutral-700' : (isHeritage ? 'bg-[#fffdf8] text-[#5c4824] border border-[#dfd0ae]' : 'bg-indigo-50 text-indigo-700')) + ' text-[10px] font-bold"><i class="fa-solid fa-briefcase mr-1"></i>' + esc(m.NgheNghiep) + '</span>' : '') +
        (m.KhuVuc ? '<span class="px-2.5 py-0.5 rounded-lg ' + (deceased ? 'bg-neutral-800 text-neutral-300 border border-neutral-700' : (isHeritage ? 'bg-[#fffdf8] text-[#5c4824] border border-[#dfd0ae]' : 'bg-sky-50 text-sky-700')) + ' text-[10px] font-bold"><i class="fa-solid fa-map-pin mr-1"></i>' + esc(m.KhuVuc) + '</span>' : '') +
        '</div>'
      : '';

    const qrBtnHtml = remaining > 0
      ? '<button onclick="openPersonalQrModal(\'' + m.ID + '\')" class="px-3 py-1.5 rounded-xl ' + (isHeritage ? 'heritage-gold-btn' : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100') + ' text-[11px] font-bold transition"><i class="fa-solid fa-qrcode mr-1"></i>QR đóng quỹ</button>' +
        '<button onclick="copyMemberRemindZalo(\'' + m.ID + '\')" title="Copy tin nhắn nhắc đóng quỹ gửi Zalo" class="px-3 py-1.5 rounded-xl ' + (isHeritage ? 'bg-[#fffdf8] text-[#5c4824] border border-[#d9c79e] hover:bg-[#f7edd6]' : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100') + ' text-[11px] font-bold transition"><i class="fa-regular fa-comment-dots mr-1"></i>Nhắc Zalo</button>'
      : '';

    const cardCls = deceased
      ? 'rounded-3xl p-5 flex flex-col justify-between gap-3 bg-neutral-950 text-neutral-100 border border-neutral-800 shadow-md'
      : (isHeritage ? 'rounded-3xl p-5 flex flex-col justify-between gap-3 heritage-member-card' : ('glass-card p-5 flex flex-col justify-between gap-3 ' + (leader ? 'border-amber-200/90' : '')));

    return '<div class="' + cardCls + '">' +
      '<div>' +
        '<div class="flex items-start justify-between gap-2">' +
          '<div onclick="openMemberHistory(\'' + m.ID + '\')" class="flex items-center gap-3 cursor-pointer group min-w-0">' +
            '<div class="w-9 h-9 rounded-full ' + avCls + ' flex items-center justify-center font-extrabold text-xs shrink-0">' + esc(initials) + '</div>' +
            '<div class="min-w-0">' +
              '<h4 class="font-extrabold ' + (deceased ? 'text-white' : 'text-slate-800 group-hover:text-theme') + ' text-base transition truncate">' + esc(m.HoTen) + '</h4>' +
              '<p class="text-xs font-semibold ' + (deceased ? 'text-neutral-400' : (leader ? 'text-amber-700' : 'text-theme')) + ' truncate">' +
                (deceased ? 'Mãi nhớ về bạn • ' : (leader ? '<i class="fa-solid fa-crown text-amber-500 mr-1 text-[10px]"></i>' : '')) +
                (m.BietDanh ? esc(m.BietDanh) + ' • ' : '') + esc(m.VaiTro || 'Thành viên') +
              '</p>' +
            '</div>' +
          '</div>' +
          badge +
        '</div>' +
        jobRegionHtml +
        (function () {
          if (deceased) return '';
          var miss = getMemberMissingFields(m);
          var isDupCard = dupIdSet.has(String(m.ID));
          var h = '';
          if (showContact && isDupCard) {
            h += '<div class="mt-2 px-2.5 py-1.5 rounded-xl bg-fuchsia-50 border border-fuchsia-200 text-fuchsia-800 text-[11px] font-bold flex items-center justify-between gap-2"><span><i class="fa-solid fa-clone mr-1"></i>Trùng tên hoặc SĐT với thành viên khác</span></div>';
          }
          if (showContact && miss.length > 0 && (statusFilter === 'incomplete' || miss.length >= 2)) {
            h += '<div class="mt-2 px-2.5 py-1.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-800 text-[11px] font-semibold flex items-center justify-between gap-2"><span><i class="fa-solid fa-pen-to-square mr-1"></i>Thiếu: <b>' + esc(miss.join(', ')) + '</b></span>' + (state.isTreasurer ? '<button type="button" onclick="openMemberModal(\'' + m.ID + '\')" class="px-2 py-0.5 rounded-lg bg-orange-500 text-white font-bold text-[10px] shrink-0">Bổ sung</button>' : '') + '</div>';
          }
          return h;
        })() +
        '<div class="mt-3 space-y-1.5 text-xs ' + (deceased ? 'text-neutral-300' : 'text-slate-600') + '">' +
          phoneRowHtml +
          '<p><i class="fa-solid fa-people-roof w-4 ' + (deceased ? 'text-neutral-500' : 'text-slate-400') + '"></i> ' + (showContact ? esc(m.GiaDinh || 'Chưa cập nhật') : 'Đã ẩn theo bảo mật') + '</p>' +
          '<p><i class="fa-solid fa-cake-candles w-4 ' + (deceased ? 'text-neutral-500' : 'text-slate-400') + '"></i> ' + esc(formatDateVN(m.NgaySinh)) + bdayBadge + '</p>' +
          '<p><i class="fa-solid fa-location-dot w-4 ' + (deceased ? 'text-neutral-500' : 'text-slate-400') + '"></i> ' + (showContact ? esc(m.DiaChi || 'Chưa cập nhật') : 'Đã ẩn theo phân quyền') + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="pt-3 border-t ' + (deceased ? 'border-neutral-800' : 'border-slate-100') + ' flex items-center justify-between gap-2 flex-wrap">' +
        '<div class="flex items-center gap-1.5 flex-wrap">' +
          '<button onclick="openMemberHistory(\'' + m.ID + '\')" class="text-xs font-bold text-theme hover:underline mr-1"><i class="fa-solid fa-clock-rotate-left mr-1"></i>Lịch sử</button>' +
          qrBtnHtml +
        '</div>' +
        '<div class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden') + ' flex gap-2">' +
          '<button onclick="openMemberModal(\'' + m.ID + '\')" class="text-xs font-bold text-slate-500 hover:text-slate-800"><i class="fa-solid fa-pen"></i></button>' +
          '<button onclick="deleteItem(\'MEMBERS\', \'' + m.ID + '\')" class="text-xs font-bold text-rose-400 hover:text-rose-600"><i class="fa-solid fa-trash"></i></button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }).join('');
}
function printMembersListPDF() {
  var list = Array.isArray(state.lastFilteredMembers) ? state.lastFilteredMembers : ((state.data && state.data.members) ? state.data.members : []);
  if (list.length === 0) {
    return toast('Không có thành viên nào trong danh sách hiện tại để xuất PDF!', 'warning');
  }
  var year = String(state.selectedYear || new Date().getFullYear());
  var quota = getQuotaForYear(year);
  var paidMap = getPaidByMemberInYear(year);
  var s = (state.data && state.data.settings) ? state.data.settings : {};
  var className = s.className || 'Quỹ Lớp 9B';
  var schoolYear = s.schoolYear || '1999 - 2023';
  var isTreas = Boolean(state.isTreasurer);

  // Mô tả bộ lọc đang áp dụng
  var filterParts = [];
  var stSel = document.getElementById('memberStatusFilter');
  if (stSel && stSel.value !== 'all') {
    var stOpt = stSel.options[stSel.selectedIndex];
    if (stOpt) filterParts.push('Trạng thái: ' + stOpt.text);
  }
  var rgSel = document.getElementById('memberRegionFilter');
  if (rgSel && rgSel.value !== 'all') filterParts.push('Khu vực: ' + rgSel.value);
  var jbSel = document.getElementById('memberJobFilter');
  if (jbSel && jbSel.value !== 'all') filterParts.push('Nghề nghiệp: ' + jbSel.value);
  var qVal = document.getElementById('memberSearch') ? document.getElementById('memberSearch').value.trim() : '';
  if (qVal) filterParts.push('Từ khóa: "' + qVal + '"');
  var filterSummary = filterParts.length > 0 ? filterParts.join(' • ') : 'Toàn bộ danh sách lớp';

  // Đếm tổng hợp tinh tế (tách riêng Đã mất / Miễn thu khỏi Chưa đóng)
  var cntTotal = list.length, cntPaid = 0, cntPartial = 0, cntUnpaid = 0, cntSpecial = 0;
  var totalPaidSum = 0;
  var rowsHtml = list.map(function (m, idx) {
    var deceased = isDeceasedMember(m);
    var isExempt = !deceased && String(m.TrangThai || '').toLowerCase().indexOf('miễn') !== -1;
    var paid = Number(paidMap[m.ID] || 0);
    totalPaidSum += paid;
    var stHtml = '';
    if (deceased) {
      cntSpecial++;
      stHtml = '<span class="badge b-gray">Đã mất</span>';
    } else if (isExempt) {
      cntSpecial++;
      stHtml = paid > 0 ? '<span class="badge b-green">Đã đóng (Miễn thu)</span>' : '<span class="badge b-gray">Miễn thu</span>';
    } else if (quota === 0) {
      cntSpecial++;
      stHtml = paid > 0 ? '<span class="badge b-green">Đã đóng</span>' : '<span class="badge b-sky">Không thu (0 đ)</span>';
    } else if (paid >= quota) {
      cntPaid++;
      stHtml = '<span class="badge b-green">✓ Đã đóng đủ</span>';
    } else if (paid > 0) {
      cntPartial++;
      stHtml = '<span class="badge b-amber">Đóng 1 phần</span>';
    } else {
      cntUnpaid++;
      stHtml = '<span class="badge b-rose">Chưa đóng</span>';
    }

    var fullName = '<b>' + esc(m.HoTen || '') + '</b>' + (m.BietDanh ? (' <span class="muted">(' + esc(m.BietDanh) + ')</span>') : '');
    var roleText = esc(m.VaiTro || 'Thành viên');
    var dobText = m.NgaySinh ? esc(formatDateVN(m.NgaySinh)) : '—';
    var jobRegion = [m.NgheNghiep, m.KhuVuc].filter(Boolean).map(esc).join(' • ') || '—';
    var phoneCell = isTreas ? ('<td class="col-phone nowrap">' + (m.SDT ? esc(formatVNPhone(m.SDT)) : '—') + '</td>') : '';
    var addrCell = isTreas ? ('<td class="col-addr">' + esc(m.DiaChi || '—') + '</td>') : '';
    var paidCell = (deceased || (quota === 0 && paid === 0)) ? '<td class="right muted">—</td>' : ('<td class="right bold">' + fmtVND(paid) + '</td>');

    return '<tr' + (deceased ? ' class="row-muted"' : '') + '>' +
      '<td class="center">' + (idx + 1) + '</td>' +
      '<td>' + fullName + '</td>' +
      '<td class="nowrap">' + roleText + '</td>' +
      phoneCell +
      '<td class="center nowrap">' + dobText + '</td>' +
      '<td>' + jobRegion + '</td>' +
      addrCell +
      paidCell +
      '<td class="center nowrap">' + stHtml + '</td>' +
    '</tr>';
  }).join('');

  var nowStr = formatDateVN(todayISO());
  var toolbarPrivacy = isTreas
    ? '<label class="chk"><input type="checkbox" checked onchange="document.body.classList.toggle(\'hide-phone\', !this.checked)"> Hiện cột SĐT</label>' +
      '<label class="chk"><input type="checkbox" onchange="document.body.classList.toggle(\'hide-addr\', !this.checked)"> Hiện cột Địa chỉ</label>'
    : '<span class="priv-note">🔒 Chế độ bảo mật: SĐT & Địa chỉ được ẩn khi không phải Thủ quỹ</span>';

  var css = [
    '@page{size:A4 landscape;margin:12mm 10mm;}',
    '*{box-sizing:border-box;}',
    'body{font-family:Arial,Helvetica,sans-serif;color:#1e293b;margin:0;padding:16px;font-size:12px;line-height:1.4;background:#fff;}',
    '.no-print{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;margin-bottom:14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;}',
    '.no-print-left{display:flex;flex-wrap:wrap;align-items:center;gap:12px;}',
    '.btn-print{padding:8px 16px;background:#0f766e;color:#fff;border:none;border-radius:8px;font-weight:700;font-size:12px;cursor:pointer;}',
    '.btn-print:hover{background:#115e59;}',
    '.chk{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#334155;cursor:pointer;}',
    '.priv-note{font-size:11px;font-weight:700;color:#475569;}',
    '.header{text-align:center;margin-bottom:12px;border-bottom:2px solid #0f766e;padding-bottom:8px;}',
    '.header h1{margin:0;font-size:17px;color:#0f766e;text-transform:uppercase;letter-spacing:0.4px;}',
    '.header p{margin:3px 0 0;font-size:11.5px;color:#475569;}',
    '.kpi-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;}',
    '.kpi{flex:1;min-width:120px;border:1px solid #cbd5e1;border-radius:8px;padding:7px 10px;background:#f8fafc;}',
    '.kpi .lbl{font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;}',
    '.kpi .val{font-size:14px;font-weight:800;color:#0f172a;margin-top:2px;}',
    'table{width:100%;border-collapse:collapse;font-size:11.5px;}',
    'thead{display:table-header-group;}',
    'tr{page-break-inside:avoid;}',
    'th,td{border:1px solid #cbd5e1;padding:5px 7px;vertical-align:middle;}',
    'th{background:#f1f5f9;color:#0f172a;font-weight:700;text-align:left;white-space:nowrap;}',
    '.center{text-align:center;} .right{text-align:right;} .nowrap{white-space:nowrap;} .bold{font-weight:700;} .muted{color:#64748b;font-weight:400;}',
    '.row-muted{background:#f8fafc;color:#64748b;}',
    '.badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;}',
    '.b-green{background:#dcfce7;color:#166534;} .b-amber{background:#fef3c7;color:#92400e;} .b-rose{background:#ffe4e6;color:#9f1239;} .b-sky{background:#e0f2fe;color:#075985;} .b-gray{background:#e2e8f0;color:#475569;}',
    '.footer-sign{display:flex;justify-content:space-between;margin-top:18px;padding:0 36px;page-break-inside:avoid;font-size:12px;}',
    '.sign-box{text-align:center;} .sign-box .role{font-weight:700;text-transform:uppercase;} .sign-box .sub{font-size:10.5px;color:#64748b;font-style:italic;margin-top:2px;}',
    'body.hide-phone .col-phone{display:none;} body.hide-addr .col-addr{display:none;}',
    '@media print{.no-print{display:none !important;} body{padding:0;}}'
  ].join('');

  var kpiHtml = '<div class="kpi-row">' +
    '<div class="kpi"><div class="lbl">Tổng thành viên (đang lọc)</div><div class="val">' + cntTotal + ' bạn</div></div>' +
    (quota === 0
      ? '<div class="kpi"><div class="lbl">Định mức năm ' + esc(year) + '</div><div class="val" style="color:#0369a1">Không thu (0 đ)</div></div>'
      : ('<div class="kpi"><div class="lbl">Đã đóng đủ</div><div class="val" style="color:#059669">' + cntPaid + ' bạn</div></div>' +
         '<div class="kpi"><div class="lbl">Đóng 1 phần</div><div class="val" style="color:#b45309">' + cntPartial + ' bạn</div></div>' +
         '<div class="kpi"><div class="lbl">Chưa đóng</div><div class="val" style="color:#be123c">' + cntUnpaid + ' bạn</div></div>')) +
    (cntSpecial > 0 && quota > 0 ? '<div class="kpi"><div class="lbl">Miễn thu / Đã mất</div><div class="val" style="color:#475569">' + cntSpecial + ' bạn</div></div>' : '') +
    '<div class="kpi"><div class="lbl">Tổng quỹ năm ' + esc(year) + '</div><div class="val" style="color:#0f766e">' + fmtVND(totalPaidSum) + '</div></div>' +
  '</div>';

  var bodyHtml =
    '<div class="no-print">' +
      '<div class="no-print-left">' + toolbarPrivacy + '</div>' +
      '<button class="btn-print" onclick="window.print()">🖨️ In / Lưu PDF khổ A4</button>' +
    '</div>' +
    '<div class="header">' +
      '<h1>DANH SÁCH THÀNH VIÊN — ' + esc(className) + ' (NĂM ' + esc(year) + ')</h1>' +
      '<p>Niên khóa ' + esc(schoolYear) + ' • Định mức năm ' + esc(year) + ': ' + fmtVND(quota) + '/người • Bộ lọc: ' + esc(filterSummary) + ' • Ngày lập: ' + esc(nowStr) + '</p>' +
    '</div>' +
    kpiHtml +
    '<table><thead><tr>' +
      '<th class="center" style="width:36px">STT</th>' +
      '<th>Họ và tên (Biệt danh)</th>' +
      '<th>Vai trò</th>' +
      (isTreas ? '<th class="col-phone">Số điện thoại</th>' : '') +
      '<th class="center">Ngày sinh</th>' +
      '<th>Nghề nghiệp / Khu vực</th>' +
      (isTreas ? '<th class="col-addr">Địa chỉ</th>' : '') +
      '<th class="right">Quỹ ' + esc(year) + '</th>' +
      '<th class="center">Trạng thái</th>' +
    '</tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
    '<div class="footer-sign">' +
      '<div class="sign-box"><div class="role">Đại diện Ban liên lạc</div><div class="sub">(Ký, ghi rõ họ tên)</div></div>' +
      '<div class="sign-box"><div class="role">Thủ quỹ lớp</div><div class="sub">(Ký, ghi rõ họ tên)</div></div>' +
    '</div>';

  var win = window.open('', '_blank', 'width=1120,height=780');
  if (!win) {
    return toast('Trình duyệt đang chặn cửa sổ bật lên (Pop-up). Hãy cho phép mở cửa sổ để in PDF!', 'warning');
  }
  win.document.open();
  win.document.write('<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Danh_Sach_Thanh_Vien_Lop_9B_' + esc(year) + '</title><style>' + css + '</style></head><body class="hide-addr">' + bodyHtml + '</body></html>');
  win.document.close();
}
function openMemberHistory(memberId) {
  const m = state.data.members.find(x => x.ID === memberId);
  if (!m) return;
  document.getElementById('mhName').textContent = m.HoTen + (m.BietDanh ? " (" + m.BietDanh + ")" : '');
  document.getElementById('mhSub').textContent = "" + m.VaiTro + " • " + m.GiaDinh;
  const memberIdUpperSet = new Set((state.data.members || []).map(x => String(x.ID || '').trim().toUpperCase()).filter(Boolean));
  const targetIdUpper = String(memberId || '').trim().toUpperCase();
  const normTargetName = removeVietnameseTones(m.HoTen || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const normFullLabel = normTargetName + (m.BietDanh ? (' (' + removeVietnameseTones(m.BietDanh).toLowerCase().replace(/\s+/g, ' ').trim() + ')') : '');
  const isNameMatch_ = function (rawName) {
    if (!normTargetName) return false;
    var n = removeVietnameseTones(rawName || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!n) return false;
    if (n === normTargetName || n === normFullLabel) return true;
    var nNoParen = n.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    return nNoParen === normTargetName;
  };
  const directTxs = (state.data.transactions || []).filter(t => {
    const tid = String(t.ThanhVienID || '').trim().toUpperCase();
    if (tid && tid === targetIdUpper) return true;
    if ((!tid || !memberIdUpperSet.has(tid)) && isNameMatch_(t.TenThanhVien)) return true;
    return false;
  });
  const groupCredits = getMemberGroupCredits_(m);
  const txs = directTxs.concat(groupCredits).sort((a, b) => String(b.Ngay || '').localeCompare(String(a.Ngay || '')));
  const evts = (state.data.events || []).filter(e => {
    const eid = String(e.ThanhVienID || '').trim().toUpperCase();
    if (eid && eid === targetIdUpper) return true;
    if ((!eid || !memberIdUpperSet.has(eid)) && isNameMatch_(e.TenThanhVien)) return true;
    return false;
  });
  const isMatrixAdjOut_ = t => t.Loai === 'Chi' && String(t.HangMuc || '').trim() === 'Quỹ định kỳ' && String(t.Nguon || '').trim() === 'Điều chỉnh ma trận';
  const incomeTxs = txs.filter(t => t.Loai === 'Thu');
  const matrixAdjOutTxs = txs.filter(isMatrixAdjOut_);
  const contribTxs = txs.filter(t => t.Loai === 'Thu' || isMatrixAdjOut_(t));
  const relatedExpTxs = txs.filter(t => t.Loai === 'Chi' && !isMatrixAdjOut_(t));
  const totalAdjOut = matrixAdjOutTxs.reduce((s, t) => s + Number(t.SoTien || 0), 0);
  const inKindTxs = incomeTxs.filter(isInKindGiftTx);
  const totalContributed = Math.max(0, incomeTxs.reduce((s, t) => s + Number(t.SoTien || 0), 0) - totalAdjOut);
  const totalSponsor = incomeTxs.filter(t => String(t.HangMuc || '').trim() === 'Tài trợ / Ủng hộ' && !isInKindGiftTx(t)).reduce((s, t) => s + Number(t.SoTien || 0), 0);
  const totalRegular = totalContributed - totalSponsor;
  var breakdownParts = [];
  if (totalSponsor > 0 && totalRegular > 0) {
    breakdownParts.push('Quỹ định kỳ & dư sự kiện: <b>' + fmtVND(totalRegular) + '</b>');
    breakdownParts.push('Ủng hộ / Tài trợ: <b class="text-amber-700">' + fmtVND(totalSponsor) + '</b>');
  }
  if (inKindTxs.length > 0) {
    breakdownParts.push('🎁 Hiện vật: <b class="text-amber-700">' + inKindTxs.length + ' phần quà</b>');
  }
  const breakdownHtml = breakdownParts.length > 0
    ? '<p class="text-[11px] font-semibold text-slate-600 mt-1">' + breakdownParts.join(' • ') + '</p>'
    : '';
  const renderTxLine_ = t => {
    var isGift = isInKindGiftTx(t);
    var amtHtml = isGift
      ? '<span class="font-bold text-amber-700 whitespace-nowrap">🎁 Hiện vật (0 đ)</span>'
      : (t.Loai === 'Chi'
        ? '<span class="font-bold text-rose-600 whitespace-nowrap">-' + fmtVND(t.SoTien) + '</span>'
        : '<span class="font-bold text-emerald-600 whitespace-nowrap">+' + fmtVND(t.SoTien) + '</span>');
    return '<div class="flex justify-between items-center gap-2 py-2 border-b border-slate-100 text-xs"><div><span class="font-bold">' + esc(formatDateVN(t.Ngay)) + '</span> • ' + esc(t.HangMuc) + (t.GhiChu ? (' (' + esc(t.GhiChu) + ')') : '') + '</div>' + amtHtml + '</div>';
  };
  const relatedExpHtml = relatedExpTxs.length > 0
    ? '<div><h4 class="font-bold text-slate-800 mb-0.5">Khoản chi liên quan (' + relatedExpTxs.length + ')</h4><p class="text-[11px] text-slate-400 italic mb-1.5">Không trừ vào tổng số tiền đã đóng góp của thành viên.</p>' + relatedExpTxs.map(renderTxLine_).join('') + '</div>'
    : '';
  document.getElementById('mhBody').innerHTML = "\n        <div class=\"p-4 rounded-2xl bg-theme-soft border border-theme/20 flex flex-wrap items-center justify-between gap-2\">\n          <div><span class=\"font-bold text-slate-700\">Tổng số tiền đã đóng góp / ủng hộ:</span>" + breakdownHtml + "</div>\n          <span class=\"text-lg font-extrabold text-theme\">" + fmtVND(totalContributed) + "</span>\n        </div>\n        <div>\n          <h4 class=\"font-bold text-slate-800 mb-2\">Lịch sử nộp quỹ & tài trợ (" + contribTxs.length + ")</h4>\n          " + (contribTxs.length === 0 ? '<p class="text-slate-400 italic text-xs">Chưa có giao dịch nào.</p>' : contribTxs.map(renderTxLine_).join('')) + "\n        </div>\n        " + relatedExpHtml + "\n        <div>\n          <h4 class=\"font-bold text-slate-800 mb-2\">Sự kiện Hiếu hỷ / Thăm hỏi liên quan (" + evts.length + ")</h4>\n          " + (evts.length === 0 ? '<p class="text-slate-400 italic text-xs">Chưa có sự kiện nào.</p>' : evts.map(e => "\n            <div class=\"flex justify-between items-center py-2 border-b border-slate-100 text-xs\">\n              <div><span class=\"font-bold\">" + esc(formatDateVN(e.Ngay)) + "</span> • " + esc(e.LoaiSuKien) + " (Đại diện: " + esc(e.NguoiDaiDien) + ")</div>\n              <span class=\"font-bold text-rose-600\">" + fmtVND(e.TongChi) + "</span>\n            </div>\n          ").join('')) + "\n        </div>\n      ";
  openModal('memberHistoryModal');
}
function openMemberModal(id = '') {
  const m = id ? state.data.members.find(x => x.ID === id) : {};
  document.getElementById('memberModalTitle').textContent = id ? 'Cập nhật Thành viên' : 'Thêm Thành viên mới';
  document.getElementById('mId').value = m.ID || '';
  document.getElementById('mHoTen').value = m.HoTen || '';
  document.getElementById('mBietDanh').value = m.BietDanh || '';
  document.getElementById('mSDT').value = m.SDT || '';
  document.getElementById('mGiaDinh').value = m.GiaDinh || '';
  document.getElementById('mNgaySinh').value = m.NgaySinh || '';
  document.getElementById('mVaiTro').value = m.VaiTro || 'Thành viên';
  document.getElementById('mNgheNghiep').value = m.NgheNghiep || '';
  document.getElementById('mKhuVuc').value = m.KhuVuc || '';
  document.getElementById('mDiaChi').value = m.DiaChi || '';
  if (document.getElementById('mTrangThai')) document.getElementById('mTrangThai').value = isDeceasedMember(m) ? 'Đã mất' : (m.TrangThai || 'Hoạt động');
  checkMemberDuplicateLive();
  openModal('memberModal');
}
function saveMemberForm() {
  const payload = {
    ID: document.getElementById('mId').value,
    HoTen: document.getElementById('mHoTen').value.trim(),
    BietDanh: document.getElementById('mBietDanh').value.trim(),
    SDT: document.getElementById('mSDT').value.trim(),
    GiaDinh: document.getElementById('mGiaDinh').value.trim(),
    NgaySinh: document.getElementById('mNgaySinh').value,
    VaiTro: document.getElementById('mVaiTro').value,
    DiaChi: document.getElementById('mDiaChi').value.trim(),
    NgheNghiep: document.getElementById('mNgheNghiep').value.trim(),
    KhuVuc: document.getElementById('mKhuVuc').value.trim(),
    TrangThai: document.getElementById('mTrangThai') ? document.getElementById('mTrangThai').value : 'Hoạt động'
  };
  if (!payload.HoTen) return toast('Vui lòng nhập Họ và tên!', 'warning');
  const doSaveMember = function () {
    callServer('saveMember', [state.treasurerPin, payload], () => closeModal('memberModal'));
  };
  const dups = findDuplicateMembersFor(payload.HoTen, payload.SDT, payload.ID);
  if (dups.length > 0) {
    const dupDesc = dups.map(function (d) {
      return '- ' + d.member.HoTen + (d.member.SDT ? (' (SĐT: ' + formatVNPhone(d.member.SDT) + ')') : '') + ' [' + d.reason + ']';
    }).join('\n');
    openConfirmModal('⚠️ PHÁT HIỆN ' + dups.length + ' THÀNH VIÊN BỊ TRÙNG:\n' + dupDesc + '\n\nBạn có chắc chắn vẫn muốn lưu thêm người này không?', doSaveMember);
    return;
  }
  doSaveMember();
}

// ========================================================================
// 3. GHI NỘP QUỸ & THU CHI
// ========================================================================
function populateTxFilters() {
  var allTx = (state.data && state.data.transactions) ? state.data.transactions : [];
  var yrSel = document.getElementById('txYearFilter');
  if (yrSel) {
    var curYrVal = yrSel.value || 'all';
    var ySet = {};
    allTx.forEach(function (t) {
      var y = getTxYearStr(t);
      if (/^\d{4}$/.test(y)) ySet[y] = true;
    });
    var years = Object.keys(ySet).sort(function (a, b) { return Number(b) - Number(a); });
    yrSel.innerHTML = '<option value="all">Tất cả năm (' + years.length + ')</option>' +
      years.map(function (y) { return '<option value="' + y + '">Năm ' + y + '</option>'; }).join('');
    if (curYrVal === 'all' || ySet[curYrVal]) yrSel.value = curYrVal;
    else yrSel.value = 'all';
  }
  var catSel = document.getElementById('txCategoryFilter');
  if (catSel) {
    var curCatVal = catSel.value || 'all';
    var cSet = {};
    allTx.forEach(function (t) {
      var c = String(t.HangMuc || '').trim();
      if (c) cSet[c] = true;
    });
    var cats = Object.keys(cSet).sort(function (a, b) { return a.localeCompare(b, 'vi'); });
    catSel.innerHTML = '<option value="all">Tất cả hạng mục</option>' +
      cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
    if (curCatVal === 'all' || cSet[curCatVal]) catSel.value = curCatVal;
    else catSel.value = 'all';
  }
}

function onTxFilterChange() {
  state.txPage = 1;
  renderTransactions();
}

function onTxPageSizeChange() {
  state.txPage = 1;
  renderTransactions();
}

function changeTxPage(delta) {
  state.txPage = Math.max(1, (state.txPage || 1) + delta);
  renderTransactions();
}

function clearTxSearch() {
  var inp = document.getElementById('txSearch');
  if (inp) { inp.value = ''; inp.focus(); }
  onTxFilterChange();
}

function resetTxFilters() {
  var ids = ['txSearch'];
  ids.forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ''; });
  ['txYearFilter', 'txTypeFilter', 'txCategoryFilter'].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = 'all'; });
  var hideQ = document.getElementById('txHideRegularQuota'); if (hideQ) hideQ.checked = false;
  var sortEl = document.getElementById('txSortFilter'); if (sortEl) sortEl.value = 'date_desc';
  state.txPage = 1;
  renderTransactions();
}

function buildTxRowHtml(t, sttNum) {
  var isThu = t.Loai === 'Thu';
  var isGift = isInKindGiftTx(t);
  var txYear = String(t.Nam || (t.Ngay ? String(t.Ngay).substring(0, 4) : ''));
  var dateYear = t.Ngay ? String(t.Ngay).substring(0, 4) : '';
  var diffYear = Boolean(txYear && dateYear && txYear !== dateYear);
  var yearBadge = txYear
    ? '<div class="mt-0.5"><span class="inline-block px-1.5 py-0.2 rounded text-[10px] font-bold ' + (diffYear ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-slate-100 text-slate-500') + '">Quỹ ' + esc(txYear) + '</span></div>'
    : '';
  var receiptBtn = isThu
    ? '<button onclick="openReceiptModal(\'' + t.ID + '\')" class="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100 mr-1" title="Xuất ảnh Phiếu thu"><i class="fa-solid fa-file-invoice mr-1"></i>Phiếu thu</button>'
    : '';
  var proofLink = t.ChungTuUrl
    ? '<button type="button" onclick="openPrivateReceiptViewer(\'' + esc(t.ChungTuUrl) + '\')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 text-sky-700 text-[10px] font-bold hover:underline mt-1"><i class="fa-solid fa-paperclip"></i>Xem chứng từ</button>'
    : '';
  var isSel = Boolean(state.selectedTxIds && state.selectedTxIds[t.ID]);
  return '<tr class="hover:bg-slate-50/70 transition ' + (isSel ? 'bg-rose-50/40' : '') + '">' +
    '<td class="py-2.5 px-3 text-center text-xs font-bold text-slate-400 whitespace-nowrap">' +
      '<span class="inline-flex items-center gap-1.5">' +
        '<input type="checkbox" class="tx-row-cb treasurer-only ' + (state.isTreasurer ? '' : 'hidden ') + 'w-3.5 h-3.5 rounded accent-rose-600 cursor-pointer" data-tx-id="' + esc(t.ID) + '" ' + (isSel ? 'checked ' : '') + 'onchange="toggleSelectTx(\'' + esc(t.ID) + '\', this.checked)">' +
        '<span>' + sttNum + '</span>' +
      '</span>' +
    '</td>' +
    '<td class="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">' +
      '<div>' + esc(formatDateVN(t.Ngay)) + '</div>' + yearBadge +
    '</td>' +
    '<td class="py-2.5 px-3"><span class="px-2.5 py-1 rounded-full text-[11px] font-bold ' + (isGift ? 'bg-amber-100 text-amber-800' : (isThu ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700')) + '">' + (isGift ? '🎁 Hiện vật' : esc(t.Loai)) + '</span></td>' +
    '<td class="py-2.5 px-3 font-semibold text-slate-800">' + esc(t.HangMuc) + '</td>' +
    '<td class="py-2.5 px-3 text-slate-700 font-medium">' + esc(t.TenThanhVien || '—') + '</td>' +
    '<td class="py-2.5 px-3 text-right font-extrabold whitespace-nowrap ' + (isGift ? 'text-amber-700' : (isThu ? 'text-emerald-600' : 'text-rose-600')) + '">' + (isGift ? '🎁 0 đ' : ((isThu ? '+' : '-') + fmtVND(t.SoTien))) + '</td>' +
    '<td class="py-2.5 px-3 text-xs text-slate-500 max-w-xs">' +
      '<p class="font-semibold text-slate-700">' + esc(t.NguoiDuyet || '') + '</p>' +
      '<p>' + esc(t.GhiChu || '') + '</p>' + proofLink +
    '</td>' +
    '<td class="py-2.5 px-3 text-right whitespace-nowrap">' +
      receiptBtn +
      '<span class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden') + '">' +
        '<button onclick="openTxModal(\'' + esc(t.Loai) + '\', \'' + esc(t.ID) + '\')" class="text-slate-400 hover:text-slate-800 mr-2" title="Sửa giao dịch"><i class="fa-solid fa-pen"></i></button>' +
        '<button onclick="deleteItem(\'TRANSACTIONS\', \'' + esc(t.ID) + '\')" class="text-rose-400 hover:text-rose-600" title="Xóa giao dịch"><i class="fa-solid fa-trash"></i></button>' +
      '</span>' +
    '</td>' +
  '</tr>';
}

function renderTransactions() {
  populateTxFilters();
  var q = (document.getElementById('txSearch') ? document.getElementById('txSearch').value : '').trim();
  var yrFilter = document.getElementById('txYearFilter') ? document.getElementById('txYearFilter').value : 'all';
  var type = document.getElementById('txTypeFilter') ? document.getElementById('txTypeFilter').value : 'all';
  var catFilter = document.getElementById('txCategoryFilter') ? document.getElementById('txCategoryFilter').value : 'all';
  var groupMode = document.getElementById('txGroupMode') ? document.getElementById('txGroupMode').value : 'year';
  var sortMode = document.getElementById('txSortFilter') ? document.getElementById('txSortFilter').value : 'date_desc';
  var hideRegular = Boolean(document.getElementById('txHideRegularQuota') && document.getElementById('txHideRegularQuota').checked);

  var clearBtn = document.getElementById('txSearchClearBtn');
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', !q);
    clearBtn.classList.toggle('flex', Boolean(q));
  }
  var hasFilter = Boolean(q || yrFilter !== 'all' || type !== 'all' || catFilter !== 'all' || hideRegular);
  var resetBtn = document.getElementById('txResetFiltersBtn');
  if (resetBtn) resetBtn.classList.toggle('hidden', !hasFilter);

  var list = (state.data.transactions || []).filter(function (t) {
    var tYr = getTxYearStr(t);
    if (yrFilter !== 'all' && tYr !== yrFilter) return false;
    if (type !== 'all' && t.Loai !== type) return false;
    if (catFilter !== 'all' && String(t.HangMuc || '').trim() !== catFilter) return false;
    if (hideRegular && String(t.HangMuc || '').trim() === 'Quỹ định kỳ') return false;
    if (!q) return true;
    var haystack = [
      t.ID || '',
      t.TenThanhVien || '',
      t.Loai || '',
      t.HangMuc || '',
      t.GhiChu || '',
      t.Nguon || '',
      t.NguoiDuyet || '',
      t.Ngay || '',
      formatDateVN(t.Ngay),
      tYr,
      String(t.SoTien || '')
    ].join(' ');
    return smartVNMatch(haystack, q);
  });

  list.sort(function (a, b) {
    if (sortMode === 'date_asc') return String(a.Ngay || '').localeCompare(String(b.Ngay || ''));
    if (sortMode === 'amt_desc') return (Number(b.SoTien) || 0) - (Number(a.SoTien) || 0);
    return String(b.Ngay || '').localeCompare(String(a.Ngay || ''));
  });

  // Thanh tổng hợp động theo toàn bộ kết quả đang lọc
  var sumInc = 0, sumExp = 0, inKindCount = 0;
  list.forEach(function (t) {
    if (isInKindGiftTx(t)) { inKindCount++; return; }
    var amt = Number(t.SoTien) || 0;
    if (t.Loai === 'Thu') sumInc += amt; else sumExp += amt;
  });
  var sumNet = sumInc - sumExp;
  var sumBar = document.getElementById('txFilterSummaryBar');
  if (sumBar) {
    sumBar.innerHTML =
      '<span class="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 font-extrabold">' + list.length + ' giao dịch</span>' +
      '<span class="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold">Thu: +' + fmtVND(sumInc) + '</span>' +
      '<span class="px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-extrabold">Chi: -' + fmtVND(sumExp) + '</span>' +
      '<span class="px-2.5 py-1 rounded-xl ' + (sumNet >= 0 ? 'bg-teal-50 border border-teal-200 text-teal-800' : 'bg-amber-50 border border-amber-200 text-amber-800') + ' font-extrabold">Chênh lệch: ' + (sumNet >= 0 ? '+' : '') + fmtVND(sumNet) + '</span>' +
      (inKindCount > 0 ? ('<span class="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-extrabold">🎁 ' + inKindCount + ' hiện vật</span>') : '');
  }

  state.lastFilteredTx = list;
  var tbody = document.getElementById('txTableBody');
  var pagBar = document.getElementById('txPaginationBar');
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="py-10 text-center text-slate-400">Không có giao dịch nào phù hợp với bộ lọc hiện tại.</td></tr>';
    if (pagBar) { pagBar.classList.add('hidden'); pagBar.classList.remove('flex'); }
    return;
  }

  // Phân trang
  var pageSizeEl = document.getElementById('txPageSize');
  var pageSize = pageSizeEl ? Number(pageSizeEl.value) : 100;
  var totalItems = list.length;
  var pageList = list;
  var startIdx = 0;
  if (pageSize > 0 && totalItems > pageSize) {
    var totalPages = Math.ceil(totalItems / pageSize);
    var curPage = Math.min(Math.max(1, state.txPage || 1), totalPages);
    state.txPage = curPage;
    startIdx = (curPage - 1) * pageSize;
    pageList = list.slice(startIdx, startIdx + pageSize);
    if (pagBar) {
      pagBar.classList.remove('hidden');
      pagBar.classList.add('flex');
      document.getElementById('txPageInfo').textContent = 'Hiển thị ' + (startIdx + 1) + '–' + Math.min(startIdx + pageSize, totalItems) + ' / ' + totalItems + ' giao dịch';
      document.getElementById('txPageNumBadge').textContent = curPage + ' / ' + totalPages;
      document.getElementById('txPrevPageBtn').disabled = curPage <= 1;
      document.getElementById('txNextPageBtn').disabled = curPage >= totalPages;
    }
  } else {
    if (pagBar) {
      pagBar.classList.toggle('hidden', totalItems <= 30);
      pagBar.classList.toggle('flex', totalItems > 30);
      if (totalItems > 30) {
        document.getElementById('txPageInfo').textContent = 'Hiển thị tất cả ' + totalItems + ' giao dịch';
        document.getElementById('txPageNumBadge').textContent = '1 / 1';
        document.getElementById('txPrevPageBtn').disabled = true;
        document.getElementById('txNextPageBtn').disabled = true;
      }
    }
  }

  // Render theo chế độ: Phẳng / Chốt theo Năm / Chốt theo Tháng
  if (groupMode === 'none') {
    var flatHtml = pageList.map(function (t, idx) {
      return buildTxRowHtml(t, startIdx + idx + 1);
    }).join('');
    flatHtml += '<tr class="bg-slate-100/90 border-t-2 border-slate-300 font-extrabold text-xs text-slate-800">' +
      '<td class="py-3 px-3 text-center"><i class="fa-solid fa-flag-checkered text-theme"></i></td>' +
      '<td class="py-3 px-3" colspan="4">TỔNG KẾT DANH SÁCH ĐANG LỌC (' + list.length + ' giao dịch)</td>' +
      '<td class="py-3 px-3 text-right whitespace-nowrap ' + (sumNet >= 0 ? 'text-teal-800' : 'text-rose-700') + '">' + (sumNet >= 0 ? '+' : '') + fmtVND(sumNet) + '</td>' +
      '<td class="py-3 px-3 text-[11px]" colspan="2"><span class="text-emerald-700 mr-3">Thu: +' + fmtVND(sumInc) + '</span><span class="text-rose-700">Chi: -' + fmtVND(sumExp) + '</span></td>' +
    '</tr>';
    tbody.innerHTML = flatHtml;
    updateTxBulkBar();
    return;
  }

  // [v8.1] Tính tổng kỳ chính xác trên toàn bộ list đang lọc (tránh thiếu số liệu khi phân trang cắt ngang 1 năm/tháng)
  var getGroupKeyLabel = function (t) {
    if (groupMode === 'month') {
      var ym = t.Ngay ? String(t.Ngay).substring(0, 7) : '';
      if (/^\d{4}-\d{2}$/.test(ym)) {
        return { key: ym, label: 'Tháng ' + ym.substring(5, 7) + '/' + ym.substring(0, 4) };
      }
      var fk = getTxYearStr(t) || 'Khác';
      return { key: fk, label: 'Năm ' + fk };
    }
    var yk = getTxYearStr(t) || 'Khác';
    return { key: yk, label: 'Năm ' + yk };
  };
  var fullGroupTotals = {};
  list.forEach(function (t) {
    var kl = getGroupKeyLabel(t);
    if (!fullGroupTotals[kl.key]) fullGroupTotals[kl.key] = { count: 0, inc: 0, exp: 0 };
    fullGroupTotals[kl.key].count++;
    var amt = Number(t.SoTien) || 0;
    if (t.Loai === 'Thu') fullGroupTotals[kl.key].inc += amt; else fullGroupTotals[kl.key].exp += amt;
  });

  var groups = [];
  var groupMap = {};
  pageList.forEach(function (t) {
    var kl = getGroupKeyLabel(t);
    if (!groupMap[kl.key]) {
      groupMap[kl.key] = { key: kl.key, label: kl.label, items: [] };
      groups.push(groupMap[kl.key]);
    }
    groupMap[kl.key].items.push(t);
  });

  var htmlOut = '';
  groups.forEach(function (g) {
    var ft = fullGroupTotals[g.key] || { count: g.items.length, inc: 0, exp: 0 };
    var net = ft.inc - ft.exp;
    var splitNote = ft.count > g.items.length ? (' — đang xem ' + g.items.length + '/' + ft.count + ' GD') : (' (' + ft.count + ' giao dịch)');
    var grpSelBtn = state.isTreasurer
      ? '<button type="button" onclick="selectTxGroup(\'' + esc(g.key) + '\')" class="ml-2 px-2 py-0.5 rounded-lg bg-white/90 hover:bg-rose-50 border border-teal-300 hover:border-rose-300 text-[10px] font-bold text-teal-800 hover:text-rose-700 transition">Chọn cả ' + esc(g.label.toLowerCase()) + ' (' + ft.count + ')</button>'
      : '';
    htmlOut += '<tr class="bg-teal-50/70 border-y border-teal-200/80">' +
      '<td colspan="8" class="py-2 px-4 text-xs font-extrabold text-teal-900">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<span><i class="fa-solid fa-calendar-days text-theme mr-1.5"></i>' + esc(g.label.toUpperCase()) +
          ' <span class="font-semibold text-teal-700">' + splitNote + '</span></span>' +
          grpSelBtn +
        '</div>' +
      '</td>' +
    '</tr>';
    g.items.forEach(function (t, idx) {
      htmlOut += buildTxRowHtml(t, idx + 1);
    });
    htmlOut += '<tr class="bg-slate-100/95 border-t border-b-2 border-slate-300 text-xs font-extrabold text-slate-800">' +
      '<td class="py-2.5 px-3 text-center text-theme"><i class="fa-solid fa-check-double"></i></td>' +
      '<td class="py-2.5 px-3" colspan="4">KẾT THÚC ' + esc(g.label.toUpperCase()) + ' (Tổng cả kỳ: ' + ft.count + ' GD)</td>' +
      '<td class="py-2.5 px-3 text-right whitespace-nowrap ' + (net >= 0 ? 'text-teal-800' : 'text-rose-700') + '">' + (net >= 0 ? '+' : '') + fmtVND(net) + '</td>' +
      '<td class="py-2.5 px-3 text-[11px]" colspan="2">' +
        '<span class="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 mr-1.5">Thu: +' + fmtVND(ft.inc) + '</span>' +
        '<span class="inline-block px-2 py-0.5 rounded bg-rose-100 text-rose-800">Chi: -' + fmtVND(ft.exp) + '</span>' +
      '</td>' +
    '</tr>';
  });

  tbody.innerHTML = htmlOut;
  updateTxBulkBar();
}

function toggleSelectTx(id, checked) {
  if (!state.selectedTxIds) state.selectedTxIds = {};
  if (checked) state.selectedTxIds[id] = true;
  else delete state.selectedTxIds[id];
  updateTxBulkBar();
}

function toggleSelectAllFilteredTx(checked) {
  if (!state.isTreasurer) return;
  if (!state.selectedTxIds) state.selectedTxIds = {};
  var list = state.lastFilteredTx || [];
  if (checked) {
    list.forEach(function (t) { state.selectedTxIds[t.ID] = true; });
  } else {
    list.forEach(function (t) { delete state.selectedTxIds[t.ID]; });
  }
  renderTransactions();
}

function selectTxGroup(groupKey) {
  if (!state.isTreasurer) return;
  if (!state.selectedTxIds) state.selectedTxIds = {};
  var groupMode = document.getElementById('txGroupMode') ? document.getElementById('txGroupMode').value : 'year';
  var list = state.lastFilteredTx || [];
  var count = 0;
  list.forEach(function (t) {
    var k = '';
    if (groupMode === 'month') {
      var ym = t.Ngay ? String(t.Ngay).substring(0, 7) : '';
      k = /^\d{4}-\d{2}$/.test(ym) ? ym : (getTxYearStr(t) || 'Khác');
    } else {
      k = getTxYearStr(t) || 'Khác';
    }
    if (String(k) === String(groupKey)) {
      state.selectedTxIds[t.ID] = true;
      count++;
    }
  });
  renderTransactions();
  if (count > 0) toast('Đã chọn ' + count + ' giao dịch trong kỳ này!', 'info');
}

function clearTxSelection() {
  state.selectedTxIds = {};
  var allCb = document.getElementById('txSelectAllCb');
  if (allCb) allCb.checked = false;
  renderTransactions();
}

function updateTxBulkBar() {
  var bar = document.getElementById('txBulkActionBar');
  if (!bar) return;
  var sel = state.selectedTxIds || {};
  var txs = (state.data && state.data.transactions) ? state.data.transactions : [];
  var validMap = {};
  var totalAmt = 0;
  var count = 0;
  txs.forEach(function (t) {
    if (sel[t.ID]) {
      validMap[t.ID] = true;
      count++;
      totalAmt += Number(t.SoTien) || 0;
    }
  });
  state.selectedTxIds = validMap;
  var allCb = document.getElementById('txSelectAllCb');
  var filtered = state.lastFilteredTx || [];
  if (allCb) {
    allCb.checked = filtered.length > 0 && filtered.every(function (t) { return Boolean(validMap[t.ID]); });
  }
  if (!state.isTreasurer || count === 0) {
    bar.classList.add('hidden');
    bar.classList.remove('flex');
    return;
  }
  bar.classList.remove('hidden');
  bar.classList.add('flex');
  var lbl = document.getElementById('txBulkCountLabel');
  if (lbl) lbl.textContent = 'Đã chọn ' + count + ' giao dịch (Tổng giá trị: ' + fmtVND(totalAmt) + ')';
  var btnTxt = document.getElementById('txBulkDeleteBtnText');
  if (btnTxt) btnTxt.textContent = 'Xóa ' + count + ' giao dịch';
}

function executeBulkDeleteTx() {
  if (!state.isTreasurer) return toast('Chỉ Thủ quỹ mới được phép xóa hàng loạt!', 'warning');
  var ids = Object.keys(state.selectedTxIds || {});
  if (ids.length === 0) return toast('Chưa chọn giao dịch nào!', 'warning');
  var txs = (state.data && state.data.transactions) ? state.data.transactions : [];
  var totalAmt = 0;
  txs.forEach(function (t) { if (state.selectedTxIds[t.ID]) totalAmt += Number(t.SoTien) || 0; });
  openConfirmModal('⚠️ XÁC NHẬN XÓA HÀNG LOẠT\n\nBạn sắp XÓA VĨNH VIỄN ' + ids.length + ' giao dịch đã chọn (tổng: ' + fmtVND(totalAmt) + ').\nThao tác này sẽ được ghi vào Nhật ký kiểm toán.\n\nBạn có chắc chắn muốn xóa không?', function () {
    callServer('bulkDeleteTransactions', [state.treasurerPin, ids]);
  });
}
function populateTxYearOptions(selectedYear) {
  var sel = document.getElementById('txNam');
  if (!sel) return;
  var curY = new Date().getFullYear();
  var startY = Math.min(2018, typeof detectEarliestDataYear === 'function' ? detectEarliestDataYear() : 2018);
  var years = [];
  for (var y = startY; y <= curY + 2; y++) years.push(String(y));
  var target = String(selectedYear || curY);
  if (years.indexOf(target) === -1) years.push(target);
  years.sort();
  sel.innerHTML = years.map(function (y) {
    return '<option value="' + y + '">Năm ' + y + '</option>';
  }).join('');
  sel.value = target;
}

function syncTxYearFromDate() {
  var d = document.getElementById('txNgay').value || todayISO();
  var y = d.substring(0, 4);
  if (y && document.getElementById('txNam')) {
    populateTxYearOptions(y);
  }
  updateTxMemberQuotaHint();
}

function setTxType(loai) {
  var v = loai === 'Chi' ? 'Chi' : 'Thu';
  document.getElementById('txLoai').value = v;
  var btnThu = document.getElementById('txBtnThu');
  var btnChi = document.getElementById('txBtnChi');
  var saveBtn = document.getElementById('txSaveBtn');
  var autoWrap = document.getElementById('txAutoReceiptWrap');
  var multiBtn = document.getElementById('txMultiToggleBtn');
  var isEditing = Boolean(document.getElementById('txId') && document.getElementById('txId').value);
  if (v === 'Thu') {
    btnThu.className = 'py-2.5 px-3 rounded-xl text-sm font-extrabold transition flex items-center justify-center gap-1.5 bg-emerald-600 text-white shadow-sm';
    btnChi.className = 'py-2.5 px-3 rounded-xl text-sm font-extrabold transition flex items-center justify-center gap-1.5 text-slate-600 hover:text-slate-800';
    if (saveBtn) {
      saveBtn.className = 'px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition';
      saveBtn.textContent = 'Lưu khoản Thu';
    }
    if (autoWrap) autoWrap.classList.remove('hidden');
    if (multiBtn) multiBtn.classList.toggle('hidden', isEditing);
  } else {
    btnChi.className = 'py-2.5 px-3 rounded-xl text-sm font-extrabold transition flex items-center justify-center gap-1.5 bg-rose-600 text-white shadow-sm';
    btnThu.className = 'py-2.5 px-3 rounded-xl text-sm font-extrabold transition flex items-center justify-center gap-1.5 text-slate-600 hover:text-slate-800';
    if (saveBtn) {
      saveBtn.className = 'px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm transition';
      saveBtn.textContent = 'Lưu khoản Chi';
    }
    if (autoWrap) autoWrap.classList.add('hidden');
    if (multiBtn) multiBtn.classList.add('hidden');
    if (state.txMultiMode) toggleTxMultiMemberMode(false);
  }
  updateTxCategoryOptions();
  updateTxMemberQuotaHint();
}

function setTxQuickAmount(amount) {
  var el = document.getElementById('txSoTien');
  if (!el) return;
  el.value = formatNumberVN(amount);
  document.getElementById('txMoneyWords').textContent = numberToVietnameseWords(amount);
}

function onTxHangMucChange() {
  var loai = document.getElementById('txLoai') ? document.getElementById('txLoai').value : 'Thu';
  var hm = document.getElementById('txHangMuc') ? String(document.getElementById('txHangMuc').value || '').trim() : '';
  var soEl = document.getElementById('txSoTien');
  var wordsEl = document.getElementById('txMoneyWords');
  var htEl = document.getElementById('txHinhThuc');
  var quickRow = document.getElementById('txQuickAmountRow');
  var isGift = (loai === 'Thu' && hm === 'Tài trợ hiện vật (0 đ)');
  if (isGift) {
    if (soEl) { soEl.value = '0'; soEl.readOnly = true; soEl.classList.add('opacity-70'); }
    if (wordsEl) { wordsEl.textContent = 'Hiện vật (0 đồng — chỉ ghi nhận quà tặng, không cộng vào tồn quỹ tiền)'; }
    if (htEl) { htEl.value = 'Trao tay (Hiện vật)'; }
    if (quickRow) { quickRow.classList.add('hidden'); }
  } else {
    if (soEl) {
      soEl.readOnly = false;
      soEl.classList.remove('opacity-70');
      if (soEl.value === '0') {
        soEl.value = '';
        if (wordsEl) wordsEl.textContent = '';
      }
    }
    if (htEl && htEl.value === 'Trao tay (Hiện vật)') { htEl.value = 'Chuyển khoản'; }
    if (quickRow) { quickRow.classList.remove('hidden'); }
  }
  updateTxMemberQuotaHint();
}

function updateTxMemberQuotaHint() {
  var hint = document.getElementById('txMemberQuotaHint');
  if (!hint) return;
  var loai = document.getElementById('txLoai').value;
  var memId = document.getElementById('txMemberId').value;
  var hangMuc = document.getElementById('txHangMuc') ? String(document.getElementById('txHangMuc').value || '').trim() : '';
  // Chỉ báo trạng thái định mức quỹ khi đang chọn Hạng mục "Quỹ định kỳ" (không báo khi chọn Tài trợ / Ủng hộ...)
  if (loai !== 'Thu' || !memId || hangMuc !== 'Quỹ định kỳ') {
    hint.classList.add('hidden');
    return;
  }
  var year = String(document.getElementById('txNam').value || new Date().getFullYear());
  var quota = getQuotaForYear(year);
  if (quota === 0) {
    hint.classList.remove('hidden');
    hint.className = 'p-3 rounded-2xl border bg-sky-50 border-sky-200 text-sky-900 flex flex-wrap items-center justify-between gap-2 text-xs';
    hint.innerHTML = '<span><i class="fa-solid fa-circle-info mr-1 text-sky-600"></i><b>Năm ' + esc(year) + ':</b> Không thu quỹ định kỳ (định mức 0 đ — quỹ còn dư).</span>';
    return;
  }
  var paid = 0;
  state.data.transactions.forEach(function (t) {
    if (t.Loai === 'Thu' && String(t.HangMuc || '').trim() === 'Quỹ định kỳ' && String(t.Nam) === year && t.ThanhVienID === memId) {
      paid += Number(t.SoTien) || 0;
    }
  });
  var missing = Math.max(0, quota - paid);
  hint.classList.remove('hidden');
  if (missing === 0) {
    hint.className = 'p-3 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 flex flex-wrap items-center justify-between gap-2 text-xs';
    hint.innerHTML = '<span><i class="fa-solid fa-circle-check mr-1"></i><b>Năm ' + esc(year) + ':</b> Đã đóng đủ ' + fmtVND(paid) + ' / ' + fmtVND(quota) + '</span>' +
      '<button type="button" onclick="setTxQuickAmount(' + quota + ')" class="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-700 font-bold hover:bg-emerald-100">Điền ' + fmtVND(quota) + '</button>';
  } else {
    hint.className = 'p-3 rounded-2xl border bg-amber-50 border-amber-200 text-amber-900 flex flex-wrap items-center justify-between gap-2 text-xs';
    hint.innerHTML = '<span><i class="fa-solid fa-circle-info mr-1 text-amber-600"></i><b>Năm ' + esc(year) + ':</b> Đã đóng <b>' + fmtVND(paid) + '</b> • Còn thiếu <b class="text-rose-600">' + fmtVND(missing) + '</b></span>' +
      '<button type="button" onclick="setTxQuickAmount(' + missing + ')" class="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700 shadow-xs">Điền ' + fmtVND(missing) + '</button>';
  }
}

function clearTxReceiptPreview() {
  state.txReceiptBase64 = '';
  document.getElementById('txChungTuUrl').value = '';
  document.getElementById('txReceiptStatus').textContent = 'Chưa chọn ảnh';
  var fEl = document.getElementById('txReceiptFile');
  if (fEl) fEl.value = '';
  var prev = document.getElementById('txReceiptPreview');
  if (prev) {
    prev.classList.add('hidden');
    prev.classList.remove('flex');
  }
}

function openTxModal(defaultType = 'Thu', id = '') {
  const tx = id ? state.data.transactions.find(x => x.ID === id) : {};
  document.getElementById('txId').value = tx.ID || '';
  document.getElementById('txModalTitle').textContent = tx.ID ? 'Chỉnh sửa Giao dịch' : 'Ghi nhận Giao dịch';
  const ngayVal = tx.Ngay || todayISO();
  document.getElementById('txNgay').value = ngayVal;
  populateTxYearOptions(tx.Nam || ngayVal.substring(0, 4));

  var hinhThucVal = 'Chuyển khoản';
  if (tx.Nguon && String(tx.Nguon).indexOf('Trao tay') !== -1) hinhThucVal = 'Trao tay (Hiện vật)';
  else if (tx.Nguon && String(tx.Nguon).indexOf('Tiền mặt') !== -1) hinhThucVal = 'Tiền mặt';
  document.getElementById('txHinhThuc').value = hinhThucVal;

  setTxType(tx.Loai || defaultType);
  updateTxCategoryOptions(tx.HangMuc);
  populateMemberSelect('txMemberId', tx.ThanhVienID || '');
  updateTxMemberQuotaHint();

  const amt = tx.SoTien ? formatNumberVN(tx.SoTien) : '';
  document.getElementById('txSoTien').value = amt;
  document.getElementById('txMoneyWords').textContent = tx.SoTien ? numberToVietnameseWords(tx.SoTien) : '';
  onTxHangMucChange();
  document.getElementById('txNguoiDuyet').value = tx.NguoiDuyet || 'Thủ quỹ';
  document.getElementById('txGhiChu').value = tx.GhiChu || '';
  state.txReceiptBase64 = '';
  document.getElementById('txChungTuUrl').value = tx.ChungTuUrl || '';
  document.getElementById('txReceiptStatus').textContent = tx.ChungTuUrl ? 'Đã có ảnh chứng từ trên Drive' : 'Chưa chọn ảnh';
  var fEl = document.getElementById('txReceiptFile');
  if (fEl) fEl.value = '';
  var prev = document.getElementById('txReceiptPreview');
  if (prev) {
    prev.classList.add('hidden');
    prev.classList.remove('flex');
  }
  var autoChk = document.getElementById('txAutoReceipt');
  if (autoChk) autoChk.checked = (!tx.ID && (tx.Loai || defaultType) === 'Thu');
  state.txMultiSelectedIds = new Set();
  toggleTxMultiMemberMode(false);
  updateTxMemberQuotaHint();
  openModal('txModal');
}

function updateTxCategoryOptions(selectedVal = '') {
  const loai = document.getElementById('txLoai').value;
  const cats = loai === 'Thu'
    ? ['Quỹ định kỳ', 'Tài trợ / Ủng hộ', 'Tài trợ hiện vật (0 đ)', 'Lãi ngân hàng', 'Dư thu gộp sung quỹ', 'Tiền dư chia bill sung quỹ', 'Thu gộp sự kiện', 'Thu khác']
    : ['Liên hoan / Tiệc', 'Chi Nước uống', 'Chi tiền hát', 'Thăm ốm đau', 'Mừng cưới (Hỷ)', 'Phúng viếng (Hiếu)', 'Mừng thọ phụ huynh', 'Hiếu hỷ & Thăm hỏi', 'Quà tặng thầy cô', 'In ấn / Kỷ yếu', 'Chi khác'];
  const sel = document.getElementById('txHangMuc');
  if (selectedVal && cats.indexOf(selectedVal) === -1) cats.push(selectedVal);
  sel.innerHTML = cats.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
  if (selectedVal) sel.value = selectedVal;
}

function getCurrentFundBalance_() {
  var txs = (state.data && state.data.transactions) ? state.data.transactions : [];
  var bal = 0;
  for (var i = 0; i < txs.length; i++) {
    var amt = Number(txs[i].SoTien) || 0;
    if (txs[i].Loai === 'Thu') bal += amt;
    else if (txs[i].Loai === 'Chi') bal -= amt;
  }
  return bal;
}

function confirmExpenseAgainstBalance_(newExpense, oldExpense, label, onProceed) {
  var bal = getCurrentFundBalance_() + (Number(oldExpense) || 0);
  if (newExpense > bal) {
    openConfirmModal(
      '⚠️ Cảnh báo số dư Quỹ lớp!\n\nSố dư hiện tại: ' + fmtVND(bal) + '\nKhoản chi (' + (label || 'Chi quỹ') + '): ' + fmtVND(newExpense) + '\nSau khi chi, quỹ sẽ âm: ' + fmtVND(bal - newExpense) + '\n\nBạn có chắc chắn muốn tiếp tục ghi (tạm ứng) không?',
      onProceed
    );
    return;
  }
  if (typeof onProceed === 'function') onProceed();
}

function toggleTxMultiMemberMode(forceState) {
  var next = (typeof forceState === 'boolean') ? forceState : !Boolean(state.txMultiMode);
  state.txMultiMode = next;
  if (!state.txMultiSelectedIds) state.txMultiSelectedIds = new Set();
  var selEl = document.getElementById('txMemberId');
  var sumEl = document.getElementById('txMultiSummaryPill');
  var boxEl = document.getElementById('txMultiMemberBox');
  var btnEl = document.getElementById('txMultiToggleBtn');
  if (selEl) selEl.classList.toggle('hidden', next);
  if (sumEl) sumEl.classList.toggle('hidden', !next);
  if (boxEl) boxEl.classList.toggle('hidden', !next);
  if (btnEl) {
    btnEl.innerHTML = next
      ? '<i class="fa-solid fa-user mr-1"></i>Chọn 1 người'
      : '<i class="fa-solid fa-list-check mr-1"></i>Chọn nhiều TV';
  }
  if (next) {
    var curId = selEl ? selEl.value : '';
    if (curId) state.txMultiSelectedIds.add(curId);
    renderTxMultiMemberList();
    var hintEl = document.getElementById('txMemberQuotaHint');
    if (hintEl) hintEl.classList.add('hidden');
  } else {
    updateTxMemberQuotaHint();
  }
}

function renderTxMultiMemberList() {
  var listEl = document.getElementById('txMultiMemberList');
  if (!listEl) return;
  if (!state.txMultiSelectedIds) state.txMultiSelectedIds = new Set();
  var q = removeVietnameseTones((document.getElementById('txMultiSearch') && document.getElementById('txMultiSearch').value) || '').toLowerCase().trim();
  var members = (state.data && state.data.members ? state.data.members : []).filter(function (m) {
    if (isDeceasedMember(m)) return false;
    if (!q) return true;
    var hay = removeVietnameseTones((m.HoTen || '') + ' ' + (m.BietDanh || '') + ' ' + (m.ID || '')).toLowerCase();
    return hay.indexOf(q) !== -1;
  });
  listEl.innerHTML = members.map(function (m) {
    var checked = state.txMultiSelectedIds.has(m.ID) ? ' checked' : '';
    var label = esc(m.HoTen) + (m.BietDanh ? (' (' + esc(m.BietDanh) + ')') : '');
    return '<label class="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/80 hover:border-emerald-300 cursor-pointer text-xs">' +
      '<input type="checkbox" class="w-4 h-4 accent-emerald-600 rounded shrink-0" onchange="onToggleTxMultiMember(\'' + esc(m.ID) + '\', this.checked)"' + checked + '>' +
      '<span class="truncate font-semibold text-slate-700">' + label + '</span>' +
    '</label>';
  }).join('') || '<p class="text-xs text-slate-400 italic col-span-2">Không tìm thấy thành viên phù hợp.</p>';
  updateTxMultiSummary_();
}

function onToggleTxMultiMember(memId, checked) {
  if (!state.txMultiSelectedIds) state.txMultiSelectedIds = new Set();
  if (checked) state.txMultiSelectedIds.add(memId);
  else state.txMultiSelectedIds.delete(memId);
  updateTxMultiSummary_();
}

function selectAllTxMultiMembers(selectAll) {
  if (!state.txMultiSelectedIds) state.txMultiSelectedIds = new Set();
  var q = removeVietnameseTones((document.getElementById('txMultiSearch') && document.getElementById('txMultiSearch').value) || '').toLowerCase().trim();
  var members = (state.data && state.data.members ? state.data.members : []).filter(function (m) {
    if (isDeceasedMember(m)) return false;
    if (!q) return true;
    var hay = removeVietnameseTones((m.HoTen || '') + ' ' + (m.BietDanh || '') + ' ' + (m.ID || '')).toLowerCase();
    return hay.indexOf(q) !== -1;
  });
  members.forEach(function (m) {
    if (selectAll) state.txMultiSelectedIds.add(m.ID);
    else state.txMultiSelectedIds.delete(m.ID);
  });
  renderTxMultiMemberList();
}

function updateTxMultiSummary_() {
  var cnt = state.txMultiSelectedIds ? state.txMultiSelectedIds.size : 0;
  var badge = document.getElementById('txMultiCountBadge');
  if (badge) badge.textContent = cnt;
  var hint = document.getElementById('txMultiTotalHint');
  var amt = parseMoney((document.getElementById('txSoTien') && document.getElementById('txSoTien').value) || '0');
  if (hint) {
    hint.textContent = cnt > 0
      ? ('Đã chọn ' + cnt + ' thành viên' + (amt > 0 ? (' × ' + fmtVND(amt) + ' = Tổng thu ' + fmtVND(cnt * amt)) : ''))
      : 'Chưa chọn thành viên nào.';
  }
}

function saveTxForm() {
  const loai = document.getElementById('txLoai').value;
  const hangMucVal = document.getElementById('txHangMuc') ? String(document.getElementById('txHangMuc').value || '').trim() : '';
  const isInKindGift = (loai === 'Thu' && hangMucVal === 'Tài trợ hiện vật (0 đ)');
  let soTien = parseMoney(document.getElementById('txSoTien').value);
  if (isInKindGift) {
    soTien = 0;
    const noteCheck = document.getElementById('txGhiChu') ? document.getElementById('txGhiChu').value.trim() : '';
    if (!noteCheck) return toast('Vui lòng ghi rõ tên quà hiện vật (VD: 2 chai rượu, lẵng hoa...) vào ô Diễn giải!', 'warning');
  } else if (soTien <= 0) {
    return toast('Số tiền phải lớn hơn 0!', 'warning');
  }
  const hinhThuc = document.getElementById('txHinhThuc').value || 'Chuyển khoản';
  const autoReceipt = (loai === 'Thu') && document.getElementById('txAutoReceipt') && document.getElementById('txAutoReceipt').checked;
  const txIdVal = document.getElementById('txId').value;

  const basePayload = {
    ID: txIdVal,
    Loai: loai,
    Ngay: document.getElementById('txNgay').value,
    Nam: document.getElementById('txNam').value || (document.getElementById('txNgay').value || todayISO()).substring(0, 4),
    HangMuc: document.getElementById('txHangMuc').value,
    SoTien: soTien,
    NguoiDuyet: document.getElementById('txNguoiDuyet').value.trim() || 'Thủ quỹ',
    GhiChu: document.getElementById('txGhiChu').value.trim(),
    Nguon: hinhThuc,
    ChungTuUrl: document.getElementById('txChungTuUrl').value || '',
    ChungTuBase64: state.txReceiptBase64 || ''
  };

  if (loai === 'Thu' && !txIdVal && state.txMultiMode) {
    var selIds = state.txMultiSelectedIds ? Array.from(state.txMultiSelectedIds) : [];
    if (selIds.length === 0) return toast('Vui lòng tích chọn ít nhất 1 thành viên!', 'warning');
    var batchMembers = selIds.map(function (id) {
      var found = state.data.members.find(function (m) { return m.ID === id; });
      return found ? { ID: found.ID, HoTen: found.HoTen } : null;
    }).filter(Boolean);
    if (batchMembers.length > 1) {
      callServer('saveBatchTransactions', [state.treasurerPin, basePayload, batchMembers], function () {
        closeModal('txModal');
      });
      return;
    }
    if (batchMembers.length === 1) {
      basePayload.ThanhVienID = batchMembers[0].ID;
      basePayload.TenThanhVien = batchMembers[0].HoTen;
    }
  } else {
    const memId = document.getElementById('txMemberId').value;
    const mem = state.data.members.find(m => m.ID === memId);
    basePayload.ThanhVienID = memId;
    basePayload.TenThanhVien = mem ? mem.HoTen : '';
  }

  const payload = basePayload;
  const doSaveTx = function () {
    callServer('saveTransaction', [state.treasurerPin, payload], function (res) {
      closeModal('txModal');
      if (autoReceipt) {
        var savedId = (res && res.data && res.data.ID) ? res.data.ID : (payload.ID || 'GD-MOI');
        openReceiptModal({
          ID: savedId,
          Ngay: payload.Ngay,
          TenThanhVien: payload.TenThanhVien || 'Thành viên lớp',
          HangMuc: payload.HangMuc,
          GhiChu: payload.GhiChu || ('Hình thức: ' + hinhThuc + ' • Quỹ năm ' + payload.Nam),
          SoTien: payload.SoTien,
          NguoiDuyet: payload.NguoiDuyet
        });
      }
    });
  };
  if (loai === 'Chi') {
    var oldTx = payload.ID ? (state.data.transactions || []).find(function (t) { return t.ID === payload.ID; }) : null;
    var oldExp = (oldTx && oldTx.Loai === 'Chi') ? Number(oldTx.SoTien || 0) : 0;
    confirmExpenseAgainstBalance_(soTien, oldExp, payload.HangMuc, doSaveTx);
    return;
  }
  doSaveTx();
}

function handleSgReceiptFile(e) {
  var file = e.target.files[0];
  if (!file) return;
  document.getElementById('sgReceiptStatus').textContent = 'Đang nén ảnh hóa đơn...';
  compressImageFile(file, 800, function (b64) {
    state.sgReceiptBase64 = b64;
    document.getElementById('sgReceiptStatus').textContent = 'Sẵn sàng tải lên: ' + file.name;
    var prev = document.getElementById('sgReceiptPreview');
    var img = document.getElementById('sgReceiptPreviewImg');
    if (prev && img) {
      img.src = b64;
      prev.classList.remove('hidden');
      prev.classList.add('flex');
    }
  });
}

function clearSgReceiptPreview() {
  state.sgReceiptBase64 = '';
  document.getElementById('sgReceiptStatus').textContent = 'Chưa chọn ảnh';
  var fEl = document.getElementById('sgReceiptFile');
  if (fEl) fEl.value = '';
  var prev = document.getElementById('sgReceiptPreview');
  if (prev) {
    prev.classList.add('hidden');
    prev.classList.remove('flex');
  }
}

function renderSgMemberPickerGrid() {
  var grid = document.getElementById('sgMemberPickerGrid');
  if (!grid || !state.data || !state.data.members) return;
  var selectedSet = state.sgSelectedMemberIds || [];
  var q = (document.getElementById('sgMemberSearch') ? document.getElementById('sgMemberSearch').value : '').toLowerCase().trim();
  var members = state.data.members.filter(function (m) {
    if (!q) return true;
    return smartVNMatch((m.HoTen || '') + ' ' + (m.BietDanh || ''), q);
  });
  if (members.length === 0) {
    grid.innerHTML = '<div class="col-span-full text-center py-3 text-xs text-slate-400">Không tìm thấy thành viên nào.</div>';
    return;
  }
  grid.innerHTML = members.map(function (m) {
    var isChecked = selectedSet.indexOf(m.ID) !== -1;
    var cls = isChecked
      ? 'flex items-center gap-2 px-2.5 py-2 rounded-xl border border-emerald-400 bg-emerald-50 text-emerald-900 cursor-pointer transition text-xs font-bold'
      : 'flex items-center gap-2 px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer transition text-xs font-semibold';
    return '<label class="' + cls + '">' +
      '<input type="checkbox" value="' + esc(m.ID) + '"' + (isChecked ? ' checked' : '') + ' onchange="toggleSgMemberSelection(\'' + esc(m.ID) + '\', this.checked)" class="w-4 h-4 accent-emerald-600 rounded shrink-0">' +
      '<span class="truncate">' + esc(m.HoTen) + (m.BietDanh ? ' <span class="text-[10px] text-slate-400">(' + esc(m.BietDanh) + ')</span>' : '') + '</span>' +
    '</label>';
  }).join('');
}

function toggleSgMemberPicker() {
  var panel = document.getElementById('sgMemberPickerPanel');
  if (!panel) return;
  panel.classList.toggle('hidden');
  if (!panel.classList.contains('hidden')) {
    renderSgMemberPickerGrid();
  }
}

function filterSgMembers() {
  renderSgMemberPickerGrid();
}

function getSgSelectedNames() {
  var ids = state.sgSelectedMemberIds || [];
  if (!state.data || !state.data.members) return [];
  var map = {};
  state.data.members.forEach(function (m) { map[m.ID] = m.HoTen; });
  return ids.map(function (id) { return map[id]; }).filter(Boolean);
}

function updateSgSelectedUI(syncCount) {
  var names = getSgSelectedNames();
  var totalMembers = (state.data && state.data.members) ? state.data.members.length : 0;
  var btn = document.getElementById('sgPickerToggleBtn');
  var sum = document.getElementById('sgSelectedSummary');
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-list-check mr-1"></i>Chọn thành viên (' + names.length + '/' + totalMembers + ')';
  }
  if (sum) {
    if (names.length === 0) {
      sum.textContent = 'Bấm nút bên phải để kích chọn nhanh thành viên lớp';
    } else if (names.length <= 4) {
      sum.textContent = 'Đã chọn ' + names.length + ' bạn: ' + names.join(', ');
    } else {
      sum.textContent = 'Đã chọn ' + names.length + ' bạn: ' + names.slice(0, 4).join(', ') + ' và ' + (names.length - 4) + ' bạn khác';
    }
  }
  if (syncCount) {
    var soEl = document.getElementById('sgSoNguoi');
    if (soEl) soEl.value = names.length > 0 ? String(names.length) : '';
    recalcSgTotalFromPerPerson();
  }
  calcSmartGroup();
}

function toggleSgMemberSelection(memberId, checked) {
  if (!state.sgSelectedMemberIds) state.sgSelectedMemberIds = [];
  var idx = state.sgSelectedMemberIds.indexOf(memberId);
  if (checked && idx === -1) {
    state.sgSelectedMemberIds.push(memberId);
  } else if (!checked && idx !== -1) {
    state.sgSelectedMemberIds.splice(idx, 1);
  }
  renderSgMemberPickerGrid();
  updateSgSelectedUI(true);
}

function selectAllSgMembers(selectAll) {
  if (!state.data || !state.data.members) return;
  if (selectAll) {
    state.sgSelectedMemberIds = state.data.members.map(function (m) { return m.ID; });
  } else {
    state.sgSelectedMemberIds = [];
  }
  renderSgMemberPickerGrid();
  updateSgSelectedUI(true);
}

function onSgPeopleInput() {
  recalcSgTotalFromPerPerson();
  calcSmartGroup();
}

function recalcSgTotalFromPerPerson() {
  var soNguoi = parseInt(document.getElementById('sgSoNguoi').value, 10) || 0;
  var mucThu = parseMoney(document.getElementById('sgMucThuMoiNguoi').value);
  if (soNguoi > 0 && mucThu > 0) {
    var total = soNguoi * mucThu;
    var tongEl = document.getElementById('sgTongThu');
    if (tongEl) {
      tongEl.value = formatNumberVN(total);
      document.getElementById('sgTongWords').textContent = numberToVietnameseWords(total);
    }
  }
  calcSmartGroup();
}

function openSmartGroupModal() {
  document.getElementById('sgNgay').value = todayISO();
  document.getElementById('sgTenSuKien').value = '';
  document.getElementById('sgSoNguoi').value = '';
  document.getElementById('sgMucThuMoiNguoi').value = '';
  document.getElementById('sgHinhThuc').value = 'Chuyển khoản';
  document.getElementById('sgTongThu').value = '';
  document.getElementById('sgTienTaiTro').value = '';
  document.getElementById('sgNguoiTaiTro').value = '';
  document.getElementById('sgTienTiec').value = '';
  document.getElementById('sgTongWords').textContent = '';
  document.getElementById('sgTaiTroWords').textContent = '';
  document.getElementById('sgTiecWords').textContent = '';
  document.getElementById('sgGhiChu').value = '';
  var sgNetRadio = document.querySelector('input[name="sgAccountingMode"][value="net"]');
  if (sgNetRadio) sgNetRadio.checked = true;
  state.sgSelectedMemberIds = [];
  var searchEl = document.getElementById('sgMemberSearch');
  if (searchEl) searchEl.value = '';
  var panel = document.getElementById('sgMemberPickerPanel');
  if (panel) panel.classList.add('hidden');
  clearSgReceiptPreview();

  var dl = document.getElementById('sgSponsorList');
  if (dl && state.data && state.data.members) {
    dl.innerHTML = state.data.members.map(function (m) {
      return '<option value="' + esc(m.HoTen) + '"></option>';
    }).join('');
  }
  updateSgSelectedUI(false);
  openModal('smartGroupModal');
}

function calcSmartGroup() {
  const tong = parseMoney(document.getElementById('sgTongThu').value);
  const taiTro = parseMoney(document.getElementById('sgTienTaiTro').value);
  const tiec = parseMoney(document.getElementById('sgTienTiec').value);
  const soNguoi = parseInt(document.getElementById('sgSoNguoi').value, 10) || 0;
  const nguoiTaiTro = (document.getElementById('sgNguoiTaiTro').value || '').trim();
  const diff = (tong + taiTro) - tiec;

  var box = document.getElementById('sgResultBox');
  var label = document.getElementById('sgResultLabel');
  var val = document.getElementById('sgTienDu');
  var sub = document.getElementById('sgResultSub');

  if (diff > 0) {
    box.className = 'p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1 transition';
    label.className = 'text-xs font-extrabold text-emerald-800';
    label.innerHTML = '<i class="fa-solid fa-circle-arrow-up mr-1"></i>Tiền dư sung vào Quỹ lớp:';
    val.className = 'text-lg font-extrabold text-emerald-700';
    val.textContent = '+' + fmtVND(diff);
  } else if (diff < 0) {
    box.className = 'p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-1 transition';
    label.className = 'text-xs font-extrabold text-rose-800';
    label.innerHTML = '<i class="fa-solid fa-triangle-exclamation mr-1"></i>Thiếu tiền — Quỹ lớp trích bù:';
    val.className = 'text-lg font-extrabold text-rose-600';
    val.textContent = '-' + fmtVND(Math.abs(diff));
  } else {
    box.className = 'p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1 transition';
    label.className = 'text-xs font-extrabold text-slate-700';
    label.textContent = 'Cân bằng thu chi sự kiện (Hòa vốn):';
    val.className = 'text-lg font-extrabold text-slate-700';
    val.textContent = '0 đ';
  }

  var parts = [];
  if (tong > 0) parts.push('Thu TV: ' + fmtVND(tong));
  if (taiTro > 0) parts.push('Tài trợ' + (nguoiTaiTro ? ' (' + nguoiTaiTro + ')' : '') + ': +' + fmtVND(taiTro));
  if (tiec > 0) parts.push('Chi tiệc: -' + fmtVND(tiec));
  if (soNguoi > 0 && tiec > 0) parts.push('Bình quân: ' + fmtVND(Math.round(tiec / soNguoi)) + '/người');
  sub.textContent = parts.join(' • ');
}

function saveSmartGroupForm() {
  const tong = parseMoney(document.getElementById('sgTongThu').value);
  const taiTro = parseMoney(document.getElementById('sgTienTaiTro').value);
  const tiec = parseMoney(document.getElementById('sgTienTiec').value);
  const nguoiTaiTro = (document.getElementById('sgNguoiTaiTro').value || '').trim();
  const mucThu = parseMoney(document.getElementById('sgMucThuMoiNguoi').value);
  const selectedNames = getSgSelectedNames();
  if (tong <= 0 && taiTro <= 0 && tiec <= 0) {
    return toast('Vui lòng nhập Tổng tiền thu, Tài trợ hoặc Chi phí tiệc!', 'warning');
  }
  if (taiTro > 0 && !nguoiTaiTro) {
    return toast('Vui lòng nhập tên Người tài trợ (Ai tài trợ)!', 'warning');
  }
  var sgModeEl = document.querySelector('input[name="sgAccountingMode"]:checked');
  var accountingMode = sgModeEl ? sgModeEl.value : 'net';
  var netDiff = (tong + taiTro) - tiec;
  const payload = {
    AccountingMode: accountingMode,
    TenSuKien: document.getElementById('sgTenSuKien').value.trim() || 'Họp lớp',
    Ngay: document.getElementById('sgNgay').value || todayISO(),
    SoNguoi: parseInt(document.getElementById('sgSoNguoi').value, 10) || selectedNames.length || 0,
    MucThuMoiNguoi: mucThu,
    DanhSachThamGia: selectedNames.join(', '),
    HinhThuc: document.getElementById('sgHinhThuc').value || 'Chuyển khoản',
    TongThu: tong,
    TienTaiTro: taiTro,
    NguoiTaiTro: nguoiTaiTro,
    TienTiec: tiec,
    CountAsAnnualFund: Boolean(document.getElementById('sgCountAsAnnualFund') && document.getElementById('sgCountAsAnnualFund').checked),
    GhiChu: document.getElementById('sgGhiChu').value.trim(),
    ChungTuBase64: state.sgReceiptBase64 || ''
  };
  const doSaveSmartGroup = function () {
    callServer('saveSmartGroupIncome', [state.treasurerPin, payload], function () {
      closeModal('smartGroupModal');
    });
  };
  if (accountingMode === 'net' && netDiff < 0) {
    confirmExpenseAgainstBalance_(Math.abs(netDiff), 0, 'Quỹ lớp trích bù sự kiện', doSaveSmartGroup);
    return;
  } else if (accountingMode === 'gross' && tiec > 0) {
    var balBefore = getCurrentFundBalance_() + tong + taiTro;
    if (tiec > balBefore) {
      openConfirmModal('⚠️ Cảnh báo số dư Quỹ lớp!\n\nSố dư sau thu gộp: ' + fmtVND(balBefore) + '\nChi phí tiệc: ' + fmtVND(tiec) + '\nQuỹ sẽ âm: ' + fmtVND(balBefore - tiec) + '\n\nBạn có chắc chắn muốn tiếp tục ghi (tạm ứng) không?', doSaveSmartGroup);
      return;
    }
  }
  doSaveSmartGroup();
}

// ========================================================================
// 4. HIẾU HỶ & THĂM HỎI
// ========================================================================
var BUILTIN_EVENT_TYPES = [
  'Thăm ốm đau',
  'Mừng cưới (Hỷ)',
  'Phúng viếng (Hiếu)',
  'Mừng thọ phụ huynh',
  'Thăm sinh nở / Đầy tháng',
  'Chúc mừng khác'
];
function parseEventMeta(ev) {
  var rawNote = String((ev && ev.GhiChu) || '');
  var rel = '';
  var note = rawNote;
  var m = rawNote.match(/^\[NT:([^\]]+)\]\s*/);
  if (m) {
    rel = m[1].trim();
    note = rawNote.slice(m[0].length).trim();
  }
  return { relation: rel, note: note };
}
function populateEventFilterDropdowns(allEvents) {
  var ySel = document.getElementById('evFilterYear');
  var tSel = document.getElementById('evFilterType');
  if (ySel) {
    var curY = ySel.value || 'all';
    var ySet = {};
    allEvents.forEach(function (e) {
      var y = String(e.Ngay || '').substring(0, 4);
      if (/^\d{4}$/.test(y)) ySet[y] = true;
    });
    var years = Object.keys(ySet).sort(function (a, b) { return Number(b) - Number(a); });
    ySel.innerHTML = '<option value="all">Tất cả năm (' + allEvents.length + ')</option>' +
      years.map(function (y) { return '<option value="' + esc(y) + '">Năm ' + esc(y) + '</option>'; }).join('');
    if (curY === 'all' || ySet[curY]) ySel.value = curY;
  }
  if (tSel) {
    var curT = tSel.value || 'all';
    var tSet = {};
    var types = [];
    BUILTIN_EVENT_TYPES.forEach(function (tp) { tSet[tp] = true; types.push(tp); });
    allEvents.forEach(function (e) {
      var tp = String(e.LoaiSuKien || '').trim();
      if (tp && !tSet[tp]) { tSet[tp] = true; types.push(tp); }
    });
    tSel.innerHTML = '<option value="all">Tất cả loại</option>' +
      types.map(function (tp) { return '<option value="' + esc(tp) + '">' + esc(tp) + '</option>'; }).join('');
    if (curT === 'all' || tSet[curT]) tSel.value = curT;
  }
}
function clearEventFilters() {
  var ySel = document.getElementById('evFilterYear');
  var tSel = document.getElementById('evFilterType');
  var sSel = document.getElementById('evFilterStatus');
  var qInp = document.getElementById('evFilterSearch');
  if (ySel) ySel.value = 'all';
  if (tSel) tSel.value = 'all';
  if (sSel) sSel.value = 'all';
  if (qInp) qInp.value = '';
  renderEvents();
}
function formatEventSubjectText(loaiSuKien, memberName, relation) {
  var name = String(memberName || '').trim();
  var rel = String(relation || '').trim();
  var loaiLow = String(loaiSuKien || '').toLowerCase();
  var isFuneral = loaiLow.indexOf('viếng') !== -1 || loaiLow.indexOf('hiếu') !== -1 || loaiLow.indexOf('tang') !== -1;
  if (!rel) return name || 'Gia đình thành viên';
  if (rel.toLowerCase() === 'bản thân') {
    return (isFuneral ? 'Tưởng nhớ bạn ' : 'Bạn ') + (name || 'thành viên');
  }
  if (name && rel.toLowerCase().indexOf(name.toLowerCase()) !== -1) return rel;
  return rel + (name ? (' bạn ' + name) : '');
}
function updateEventSubjectPreview() {
  var box = document.getElementById('evSubjectPreviewBox');
  if (!box) return;
  var loai = document.getElementById('evLoai') ? document.getElementById('evLoai').value : '';
  if (loai === '__CUSTOM__' && document.getElementById('evLoaiCustom')) loai = document.getElementById('evLoaiCustom').value.trim();
  var memId = document.getElementById('evMemberId') ? document.getElementById('evMemberId').value : '';
  var mem = (state.data.members || []).find(function (m) { return m.ID === memId; });
  var rel = document.getElementById('evRelation') ? document.getElementById('evRelation').value.trim() : '';
  var preview = formatEventSubjectText(loai, mem ? mem.HoTen : '', rel);
  var loaiLow = String(loai || '').toLowerCase();
  var isFuneralSelf = rel.toLowerCase() === 'bản thân' && (loaiLow.indexOf('viếng') !== -1 || loaiLow.indexOf('hiếu') !== -1 || loaiLow.indexOf('tang') !== -1);
  if (!preview || preview === 'Gia đình thành viên') {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  if (isFuneralSelf) {
    box.className = 'sm:col-span-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-neutral-900 text-neutral-100 border border-neutral-700 space-y-1';
    box.innerHTML = '<div>🕯️ Hiển thị: <span class="text-white">' + esc(preview) + '</span></div><div class="text-[11px] font-normal text-neutral-300">Lưu ý: Thẻ thành viên này sẽ tự động chuyển sang tông đen Tưởng nhớ và miễn báo thiếu quỹ.</div>';
  } else {
    box.className = 'sm:col-span-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200';
    box.innerHTML = '<i class="fa-solid fa-eye text-theme mr-1.5"></i>Hiển thị: <span class="text-slate-900">' + esc(preview) + '</span>';
  }
}
var _evZaloActiveId = '';
var _evZaloTone = 'warm';
function buildEventZaloMessage(e, tone) {
  var meta = parseEventMeta(e);
  var s = state.data.settings || {};
  var cls = s.className || 'Lớp 9B';
  var clsUp = cls.toUpperCase();
  var loai = String(e.LoaiSuKien || 'Thăm hỏi');
  var loaiLow = loai.toLowerCase();
  var rel = String(meta.relation || '').trim();
  var relLow = rel.toLowerCase();
  var isSelf = (relLow === 'bản thân' || relLow === 'ban than');
  var name = String(e.TenThanhVien || '').trim() || 'Thành viên';
  var target = formatEventSubjectText(loai, name, rel);
  var dt = formatDateVN(e.Ngay);
  var rep = e.NguoiDaiDien || ('Ban liên lạc ' + cls);
  var isPaid = (e.TrangThaiGiaiNgan === 'Đã giải ngân');
  var pb = fmtVND(e.TienPhongBi);
  var hqNum = Number(e.TienHoaQua || 0);
  var tong = fmtVND(e.TongChi);

  var isHieu = loaiLow.indexOf('viếng') !== -1 || loaiLow.indexOf('hiếu') !== -1 || loaiLow.indexOf('tang') !== -1;
  var isOm = loaiLow.indexOf('ốm') !== -1 || loaiLow.indexOf('bệnh') !== -1 || loaiLow.indexOf('tai nạn') !== -1;
  var isCuoi = loaiLow.indexOf('cưới') !== -1 || loaiLow.indexOf('hỷ') !== -1;
  var isTho = loaiLow.indexOf('thọ') !== -1;
  var isSinh = loaiLow.indexOf('sinh') !== -1 || loaiLow.indexOf('đầy tháng') !== -1;

  var giftLabel = isHieu ? 'Vòng hoa/Lễ' : 'Hoa/Quà';
  var moneyDetail = 'Phong bì: ' + pb + (hqNum > 0 ? (' + ' + giftLabel + ': ' + fmtVND(hqNum)) : '');

  if (tone === 'short') {
    var icon = isHieu ? '🕯️' : (isCuoi ? '💍' : (isTho ? '🎊' : (isOm ? '🏥' : '💐')));
    var slines = [
      icon + ' ' + loai.toUpperCase() + ' — ' + clsUp,
      '• Đối tượng: ' + target + ' (' + dt + ')',
      '• Đại diện lớp: ' + rep,
      '• ' + (isPaid ? 'Đã trích Quỹ lớp: ' : 'Dự kiến trích Quỹ: ') + tong + ' (' + moneyDetail + ')'
    ];
    if (meta.note) slines.push('• Ghi chú: ' + meta.note);
    if (isHieu) slines.push('🙏 Xin thành kính phân ưu cùng gia đình.');
    else if (isOm) slines.push('🌷 Chúc ' + (isSelf ? ('bạn ' + name) : target) + ' mau bình phục!');
    else if (isCuoi) slines.push('🥂 Chúc mừng hạnh phúc trăm năm!');
    else if (isTho) slines.push('🍑 Kính chúc cụ sống lâu trăm tuổi, mạnh khỏe bên con cháu!');
    return slines.join('\n');
  }

  var lines = [];
  if (isHieu) {
    lines.push(isPaid ? ('🕯️ BÁO CÁO PHÚNG VIẾNG — ' + clsUp) : ('🕯️ TIN BUỒN & THÔNG BÁO PHÚNG VIẾNG — ' + clsUp));
    if (isSelf) {
      lines.push(isPaid
        ? ('Ban liên lạc đã thay mặt tập thể ' + cls + ' tới thắp hương tiễn biệt bạn ' + name + ' — thành viên thân yêu của lớp.')
        : ('Ban liên lạc vô cùng thương tiếc báo tin: Bạn ' + name + ' — thành viên ' + cls + ' — đã từ trần.'));
    } else {
      var who = rel ? (rel + ' bạn ' + name) : ('gia đình bạn ' + name);
      lines.push(isPaid
        ? ('Ban liên lạc đã thay mặt tập thể ' + cls + ' tới thắp hương, chia buồn cùng gia đình bạn ' + name + (rel ? (' (tang sự: ' + rel + ')') : '') + '.')
        : ('Ban liên lạc xin báo tin buồn tới cả lớp: Gia đình bạn ' + name + ' vừa có tang sự (' + who + ' qua đời).'));
    }
    lines.push('📅 Ngày viếng: ' + dt);
    lines.push('🤝 Đại diện lớp: ' + rep);
    lines.push('💰 ' + (isPaid ? 'Đã trích Quỹ lớp: ' : 'Mức phúng viếng Quỹ lớp: ') + tong + ' (' + moneyDetail + ')');
    if (meta.note) lines.push('📝 Ghi chú: ' + meta.note);
    lines.push(isPaid
      ? (isSelf
          ? ('🙏 Xin thành kính phân ưu cùng gia đình bạn ' + name + ', mong gia đình sớm vượt qua nỗi đau mất mát này.')
          : ('🙏 Xin chia buồn sâu sắc, mong bạn ' + name + ' và gia đình sớm vượt qua mất mát này.'))
      : ('🙏 Xin gửi lời chia buồn sâu sắc nhất tới gia đình. Bạn nào thu xếp đi viếng cùng lớp được xin nhắn lại nhóm nhé.'));
  } else if (isOm) {
    lines.push(isPaid ? ('🌷 BÁO CÁO THĂM HỎI SỨC KHỎE — ' + clsUp) : ('🏥 THÔNG BÁO THĂM ỐM — ' + clsUp));
    lines.push(isPaid
      ? ('Ban liên lạc đã thay mặt ' + cls + ' tới thăm hỏi, động viên ' + target + '.')
      : ('Cả lớp ơi, ' + target + ' hiện đang ốm/nằm viện, lớp mình tổ chức qua thăm hỏi nhé:'));
    lines.push('📅 Ngày: ' + dt);
    lines.push('🤝 Đại diện đi thăm: ' + rep);
    lines.push('💰 ' + (isPaid ? 'Đã trích Quỹ lớp: ' : 'Dự kiến trích Quỹ lớp: ') + tong + ' (' + moneyDetail + ')');
    if (meta.note) lines.push('📝 Ghi chú: ' + meta.note);
    lines.push('💐 Cả lớp gửi lời chúc ' + (isSelf ? ('bạn ' + name) : target) + ' mau chóng bình phục và thật nhiều sức khỏe!');
  } else if (isCuoi) {
    lines.push(isPaid ? ('💍 BÁO CÁO MỪNG HỶ — ' + clsUp) : ('💌 TIN VUI & MỜI CHUNG VUI HỶ — ' + clsUp));
    var happyWho = rel && !isSelf ? (rel + ' bạn ' + name) : ('bạn ' + name);
    lines.push(isPaid
      ? ('Ban liên lạc đã thay mặt tập thể ' + cls + ' tới chung vui và trao quà mừng hạnh phúc tới ' + happyWho + '.')
      : ('Tin vui đầu tuần cả lớp ơi! Gia đình bạn ' + name + ' sắp tổ chức lễ cưới cho ' + happyWho + ':'));
    lines.push('📅 Ngày tổ chức: ' + dt);
    lines.push('🤝 Đại diện lớp tham dự: ' + rep);
    lines.push('💰 ' + (isPaid ? 'Đã trích Quỹ lớp: ' : 'Mức mừng từ Quỹ lớp: ') + tong + ' (' + moneyDetail + ')');
    if (meta.note) lines.push('📝 Ghi chú: ' + meta.note);
    lines.push(isPaid
      ? ('🥂 Chúc mừng hạnh phúc trăm năm viên mãn!')
      : ('🥂 Chúc mừng hạnh phúc trăm năm! Bạn nào tham dự được xin nhắn lại nhóm để lớp sắp xếp đi cùng cho vui nhé.'));
  } else if (isTho) {
    lines.push(isPaid ? ('🎊 BÁO CÁO MỪNG THỌ PHỤ HUYNH — ' + clsUp) : ('🎊 THÔNG BÁO CHÚC THỌ PHỤ HUYNH — ' + clsUp));
    lines.push(isPaid
      ? ('Ban liên lạc đã thay mặt tập thể ' + cls + ' tới chúc thọ ' + target + '.')
      : ('Nhân dịp đại lễ mừng thọ, ' + cls + ' tổ chức tới chúc thọ ' + target + ':'));
    lines.push('📅 Ngày: ' + dt);
    lines.push('🤝 Đại diện lớp: ' + rep);
    lines.push('💰 ' + (isPaid ? 'Đã trích Quỹ lớp: ' : 'Dự kiến trích Quỹ lớp: ') + tong + ' (' + moneyDetail + ')');
    if (meta.note) lines.push('📝 Ghi chú: ' + meta.note);
    lines.push('🍑 Kính chúc cụ luôn mạnh khỏe, an vui, phúc lộc trường tồn cùng con cháu!');
  } else {
    lines.push((isSinh ? '🍼 ' : '💐 ') + (isPaid ? 'BÁO CÁO ' : 'THÔNG BÁO ') + loai.toUpperCase() + ' — ' + clsUp);
    lines.push('👤 Đối tượng: ' + target);
    lines.push('📅 Ngày: ' + dt);
    lines.push('🤝 Đại diện lớp: ' + rep);
    lines.push('💰 ' + (isPaid ? 'Đã trích Quỹ lớp: ' : 'Dự kiến trích Quỹ lớp: ') + tong + ' (' + moneyDetail + ')');
    if (meta.note) lines.push('📝 Ghi chú: ' + meta.note);
    lines.push(isSinh ? '🎈 Chúc mừng gia đình đón thêm thành viên mới, chúc bé hay ăn chóng lớn!' : '💐 Chúc bạn và gia đình luôn mạnh khỏe, bình an!');
  }
  return lines.join('\n');
}
function setEventZaloTone(tone) {
  _evZaloTone = (tone === 'short') ? 'short' : 'warm';
  var btnW = document.getElementById('evZaloToneWarm');
  var btnS = document.getElementById('evZaloToneShort');
  if (btnW && btnS) {
    if (_evZaloTone === 'warm') {
      btnW.className = 'px-3 py-1.5 rounded-full text-xs font-extrabold btn-theme transition';
      btnS.className = 'px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition';
    } else {
      btnS.className = 'px-3 py-1.5 rounded-full text-xs font-extrabold btn-theme transition';
      btnW.className = 'px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition';
    }
  }
  var e = (state.data.events || []).find(function (x) { return x.ID === _evZaloActiveId; });
  var ta = document.getElementById('evZaloTextarea');
  if (e && ta) ta.value = buildEventZaloMessage(e, _evZaloTone);
}
function copyEventZaloNotice(eventId) {
  var e = (state.data.events || []).find(function (x) { return x.ID === eventId; });
  if (!e) return;
  _evZaloActiveId = eventId;
  _evZaloTone = 'warm';
  var titleEl = document.getElementById('evZaloTitle');
  if (titleEl) titleEl.textContent = 'Mẫu Zalo: ' + (e.LoaiSuKien || 'Sự kiện');
  setEventZaloTone('warm');
  openModal('eventZaloModal');
}
function copyEventZaloFromModal() {
  var ta = document.getElementById('evZaloTextarea');
  if (!ta || !ta.value.trim()) return;
  copyTextValue(ta.value, 'Đã sao chép tin nhắn! Dán vào nhóm Zalo lớp gửi ngay nhé.');
}
function getLinkedEventTx_(eventId) {
  if (!eventId) return null;
  var tag = 'Hiếu hỷ (' + String(eventId).trim() + ')';
  return (state.data && state.data.transactions || []).find(function (t) {
    return String(t.Nguon || '').trim() === tag;
  }) || null;
}
function filterUnsyncedEvents() {
  var stSel = document.getElementById('evFilterStatus');
  if (stSel) {
    stSel.value = '__UNSYNCED__';
    renderEvents();
  }
}
function syncEventToFundNow(eventId) {
  if (!state.isTreasurer) return toast('Vui lòng mở khóa Thủ quỹ trước!', 'warning');
  var e = (state.data.events || []).find(function (x) { return x.ID === eventId; });
  if (!e) return;
  var totalEv = (Number(e.TienPhongBi) || 0) + (Number(e.TienHoaQua) || 0);
  if (totalEv <= 0) return toast('Sự kiện này có tổng chi 0 đ nên không cần tạo phiếu Chi!', 'warning');
  var doSync = function () {
    var payload = {
      ID: e.ID,
      LoaiSuKien: e.LoaiSuKien,
      Ngay: e.Ngay,
      ThanhVienID: e.ThanhVienID || '',
      TenThanhVien: e.TenThanhVien || '',
      TienPhongBi: Number(e.TienPhongBi) || 0,
      TienHoaQua: Number(e.TienHoaQua) || 0,
      NguoiDaiDien: e.NguoiDaiDien || '',
      TrangThaiGiaiNgan: 'Đã giải ngân',
      GhiChu: e.GhiChu || '',
      syncToFund: true
    };
    callServer('saveEvent', [state.treasurerPin, payload]);
  };
  openConfirmModal('Đồng bộ tạo phiếu Chi ' + fmtVND(totalEv) + ' cho "' + (e.LoaiSuKien || 'Sự kiện') + ' - ' + (e.TenThanhVien || '') + '" vào Sổ Thu Chi (trừ vào Quỹ lớp)?', function () {
    var linkedTx = getLinkedEventTx_(e.ID);
    var oldExp = linkedTx ? (Number(linkedTx.SoTien) || 0) : 0;
    confirmExpenseAgainstBalance_(totalEv, oldExp, e.LoaiSuKien, doSync);
  });
}
function quickDisburseEvent(eventId) {
  if (!state.isTreasurer) return toast('Vui lòng mở khóa Thủ quỹ trước!', 'warning');
  var e = (state.data.events || []).find(function (x) { return x.ID === eventId; });
  if (!e) return;
  var totalEv = (Number(e.TienPhongBi) || 0) + (Number(e.TienHoaQua) || 0);
  openConfirmModal('Xác nhận đã giải ngân ' + fmtVND(totalEv) + ' cho "' + (e.LoaiSuKien || 'Sự kiện') + ' - ' + (e.TenThanhVien || '') + '" và tự động ghi phiếu Chi vào Sổ Thu Chi?', function () {
    var payload = {
      ID: e.ID,
      LoaiSuKien: e.LoaiSuKien,
      Ngay: e.Ngay,
      ThanhVienID: e.ThanhVienID || '',
      TenThanhVien: e.TenThanhVien || '',
      TienPhongBi: Number(e.TienPhongBi) || 0,
      TienHoaQua: Number(e.TienHoaQua) || 0,
      NguoiDaiDien: e.NguoiDaiDien || '',
      TrangThaiGiaiNgan: 'Đã giải ngân',
      GhiChu: e.GhiChu || '',
      syncToFund: true
    };
    var doQuickSave = function () {
      callServer('saveEvent', [state.treasurerPin, payload]);
    };
    if (totalEv > 0) {
      var linkedTx = getLinkedEventTx_(e.ID);
      var oldExp = linkedTx ? (Number(linkedTx.SoTien) || 0) : 0;
      confirmExpenseAgainstBalance_(totalEv, oldExp, e.LoaiSuKien, doQuickSave);
    } else {
      doQuickSave();
    }
  });
}
function renderEvents() {
  const allEvents = [...(state.data.events || [])].sort(function (a, b) { return String(b.Ngay || '').localeCompare(String(a.Ngay || '')); });
  populateEventFilterDropdowns(allEvents);

  var yVal = document.getElementById('evFilterYear') ? document.getElementById('evFilterYear').value : 'all';
  var tVal = document.getElementById('evFilterType') ? document.getElementById('evFilterType').value : 'all';
  var stVal = document.getElementById('evFilterStatus') ? document.getElementById('evFilterStatus').value : 'all';
  var qVal = document.getElementById('evFilterSearch') ? document.getElementById('evFilterSearch').value.trim() : '';
  var clearBtn = document.getElementById('evFilterClearBtn');
  if (clearBtn) clearBtn.classList.toggle('hidden', !(yVal !== 'all' || tVal !== 'all' || stVal !== 'all' || qVal));

  var canCheckFundSync = state.isTreasurer || String((state.data.settings || {}).permViewTx || 'true') !== 'false';
  var totalUnsyncedAll = 0;
  if (canCheckFundSync) {
    allEvents.forEach(function (e) {
      if (e.TrangThaiGiaiNgan === 'Đã giải ngân' && (Number(e.TongChi) || 0) > 0 && !getLinkedEventTx_(e.ID)) {
        totalUnsyncedAll++;
      }
    });
  }

  const list = allEvents.filter(function (e) {
    if (yVal !== 'all' && String(e.Ngay || '').substring(0, 4) !== yVal) return false;
    if (tVal !== 'all' && String(e.LoaiSuKien || '') !== tVal) return false;
    if (stVal === '__UNSYNCED__') {
      if (!(e.TrangThaiGiaiNgan === 'Đã giải ngân' && (Number(e.TongChi) || 0) > 0 && !getLinkedEventTx_(e.ID))) return false;
    } else if (stVal !== 'all' && String(e.TrangThaiGiaiNgan || '') !== stVal) {
      return false;
    }
    if (qVal) {
      var hay = [e.TenThanhVien, e.LoaiSuKien, e.NguoiDaiDien, e.GhiChu].join(' ');
      if (!smartVNMatch(hay, qVal)) return false;
    }
    return true;
  });

  var sumBar = document.getElementById('eventsSummaryBar');
  if (sumBar) {
    var paidAmt = 0, pendingAmt = 0, pendingCnt = 0;
    list.forEach(function (e) {
      var tc = Number(e.TongChi) || 0;
      if (e.TrangThaiGiaiNgan === 'Đã giải ngân') paidAmt += tc;
      else { pendingAmt += tc; pendingCnt++; }
    });
    var pills = [];
    if (pendingCnt > 0) {
      pills.push('<span class="text-amber-700 bg-amber-100/80 px-2.5 py-0.5 rounded-full text-[11px]">Chờ giải ngân: ' + pendingCnt + ' (' + fmtVND(pendingAmt) + ')</span>');
    }
    if (totalUnsyncedAll > 0) {
      pills.push('<button type="button" onclick="filterUnsyncedEvents()" class="text-orange-800 bg-orange-100 hover:bg-orange-200 border border-orange-300 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold transition"><i class="fa-solid fa-triangle-exclamation mr-1"></i>' + totalUnsyncedAll + ' sự kiện chưa trừ Sổ Quỹ</button>');
    }
    sumBar.innerHTML =
      '<span><i class="fa-solid fa-heart-pulse text-theme mr-1.5"></i>' + list.length + ' sự kiện • Đã chi quỹ: <span class="text-rose-600 font-extrabold">' + fmtVND(paidAmt) + '</span></span>' +
      (pills.length > 0 ? '<div class="flex flex-wrap items-center gap-1.5">' + pills.join('') + '</div>' : '');
  }

  const box = document.getElementById('eventsList');
  if (list.length === 0) {
    box.innerHTML = '<div class="col-span-full text-center py-10 text-slate-400 text-sm">' + (allEvents.length === 0 ? 'Chưa có sự kiện thăm hỏi nào.' : 'Không tìm thấy sự kiện phù hợp với bộ lọc.') + '</div>';
    return;
  }
  box.innerHTML = list.map(function (e) {
    var meta = parseEventMeta(e);
    var isPaid = e.TrangThaiGiaiNgan === 'Đã giải ngân';
    var tongNum = Number(e.TongChi) || 0;
    var linkedTx = canCheckFundSync ? getLinkedEventTx_(e.ID) : null;
    var isUnsynced = canCheckFundSync && isPaid && tongNum > 0 && !linkedTx;
    var subjectText = formatEventSubjectText(e.LoaiSuKien, e.TenThanhVien, meta.relation);
    var loaiLowCard = String(e.LoaiSuKien || '').toLowerCase();
    var isFuneralSelfCard = meta.relation.toLowerCase() === 'bản thân' && (loaiLowCard.indexOf('viếng') !== -1 || loaiLowCard.indexOf('hiếu') !== -1 || loaiLowCard.indexOf('tang') !== -1);
    var quickPayBtn = (!isPaid && state.isTreasurer)
      ? '<button type="button" onclick="quickDisburseEvent(\'' + e.ID + '\')" class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-extrabold transition"><i class="fa-solid fa-bolt mr-1"></i>Giải ngân nhanh</button>'
      : '';
    var syncNowBtn = (isUnsynced && state.isTreasurer)
      ? '<button type="button" onclick="syncEventToFundNow(\'' + e.ID + '\')" class="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-300 text-xs font-extrabold transition"><i class="fa-solid fa-rotate mr-1"></i>Đồng bộ trừ quỹ ngay</button>'
      : '';
    var syncBadge = '';
    if (canCheckFundSync && isPaid && tongNum > 0) {
      if (linkedTx) {
        syncBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ' + (isFuneralSelfCard ? 'bg-emerald-950 text-emerald-300 border border-emerald-700/70' : 'bg-emerald-50 text-emerald-700 border border-emerald-200') + '" title="Đã có phiếu Chi liên kết trong Sổ Thu Chi"><i class="fa-solid fa-link mr-1"></i>Đã trừ Sổ Quỹ</span>';
      } else {
        syncBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-100 text-orange-800 border border-orange-300" title="Sự kiện chưa có phiếu Chi tương ứng trong Sổ Thu Chi"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Chưa trừ Sổ Quỹ</span>';
      }
    }
    return '<div class="' + (isFuneralSelfCard ? 'rounded-3xl p-5 space-y-3 bg-neutral-950 text-neutral-100 border border-neutral-800 shadow-md' : 'glass-card p-5 space-y-3') + '">' +
      '<div class="flex items-start justify-between gap-2">' +
        '<div class="min-w-0">' +
          '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold ' + (isFuneralSelfCard ? 'bg-neutral-800 text-neutral-200 border border-neutral-600' : 'bg-theme-soft text-theme') + '">' + (isFuneralSelfCard ? '🕯️ ' : '') + esc(e.LoaiSuKien) + '</span>' +
          '<div class="flex flex-wrap items-center gap-1.5 mt-1.5">' +
            '<h4 class="font-extrabold ' + (isFuneralSelfCard ? 'text-white' : 'text-slate-800') + ' text-base">' + esc(subjectText) + '</h4>' +
          '</div>' +
          '<p class="text-xs ' + (isFuneralSelfCard ? 'text-neutral-400' : 'text-slate-500') + ' mt-0.5">' + esc(formatDateVN(e.Ngay)) + '</p>' +
        '</div>' +
        '<div class="flex flex-col items-end gap-1 shrink-0">' +
          '<span class="px-3 py-1 rounded-full text-xs font-bold ' + (isPaid ? (isFuneralSelfCard ? 'bg-emerald-900/80 text-emerald-200 border border-emerald-700/60' : 'bg-emerald-100 text-emerald-700') : 'bg-amber-100 text-amber-700') + '">' +
            (isPaid ? '<i class="fa-solid fa-check mr-1"></i>' : '') + esc(e.TrangThaiGiaiNgan) +
          '</span>' +
          syncBadge +
        '</div>' +
      '</div>' +
      '<div class="grid grid-cols-3 gap-2 ' + (isFuneralSelfCard ? 'bg-neutral-900 border border-neutral-800' : 'bg-slate-50') + ' rounded-2xl p-3 text-center">' +
        '<div><p class="text-[10px] font-bold ' + (isFuneralSelfCard ? 'text-neutral-400' : 'text-slate-400') + ' uppercase">Phong bì</p><p class="text-xs font-extrabold ' + (isFuneralSelfCard ? 'text-neutral-100' : 'text-slate-700') + ' mt-0.5">' + fmtVND(e.TienPhongBi) + '</p></div>' +
        '<div><p class="text-[10px] font-bold ' + (isFuneralSelfCard ? 'text-neutral-400' : 'text-slate-400') + ' uppercase">Hoa quả / Quà</p><p class="text-xs font-extrabold ' + (isFuneralSelfCard ? 'text-neutral-100' : 'text-slate-700') + ' mt-0.5">' + fmtVND(e.TienHoaQua) + '</p></div>' +
        '<div><p class="text-[10px] font-bold ' + (isFuneralSelfCard ? 'text-rose-400' : 'text-rose-500') + ' uppercase">Tổng trừ quỹ</p><p class="text-xs font-extrabold ' + (isFuneralSelfCard ? 'text-rose-400' : 'text-rose-600') + ' mt-0.5">' + fmtVND(e.TongChi) + '</p></div>' +
      '</div>' +
      '<div class="text-xs ' + (isFuneralSelfCard ? 'text-neutral-300' : 'text-slate-600') + ' space-y-1">' +
        '<p><i class="fa-solid fa-user-check w-4 ' + (isFuneralSelfCard ? 'text-neutral-400' : 'text-slate-400') + '"></i> <b>Đại diện đi thăm:</b> ' + esc(e.NguoiDaiDien || 'Chưa phân công') + '</p>' +
        (meta.note ? '<p><i class="fa-solid fa-note-sticky w-4 ' + (isFuneralSelfCard ? 'text-neutral-400' : 'text-slate-400') + '"></i> ' + esc(meta.note) + '</p>' : '') +
      '</div>' +
      '<div class="pt-2.5 border-t ' + (isFuneralSelfCard ? 'border-neutral-800' : 'border-slate-100') + ' flex items-center justify-between gap-2 flex-wrap">' +
        '<button type="button" onclick="copyEventZaloNotice(\'' + e.ID + '\')" class="px-3 py-1.5 rounded-xl ' + (isFuneralSelfCard ? 'bg-neutral-800 hover:bg-neutral-700 text-sky-300 border border-neutral-700' : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200/80') + ' text-xs font-bold transition flex items-center gap-1.5">' +
          '<i class="fa-solid fa-comment-dots"></i> Báo Zalo' +
        '</button>' +
        '<div class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden') + ' flex items-center gap-2.5 flex-wrap">' +
          quickPayBtn +
          syncNowBtn +
          '<button type="button" onclick="openEventModal(\'' + e.ID + '\')" class="text-xs font-bold ' + (isFuneralSelfCard ? 'text-amber-300' : 'text-theme') + ' hover:underline">Chỉnh sửa</button>' +
          '<button type="button" onclick="deleteItem(\'EVENTS\', \'' + e.ID + '\')" class="text-xs font-bold ' + (isFuneralSelfCard ? 'text-rose-400' : 'text-rose-500') + ' hover:underline">Xóa</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }).join('');
}
function onEventLoaiChange(shouldSuggest) {
  var sel = document.getElementById('evLoai');
  var val = sel ? sel.value : 'Thăm ốm đau';
  var wrap = document.getElementById('evLoaiCustomWrap');
  if (wrap) {
    wrap.classList.toggle('hidden', val !== '__CUSTOM__');
    if (val === '__CUSTOM__') {
      var ci = document.getElementById('evLoaiCustom');
      if (ci) setTimeout(function () { ci.focus(); }, 50);
    }
  }
  if (shouldSuggest && val !== '__CUSTOM__') suggestEventNorm();
  updateEventSubjectPreview();
}
function updateEventSyncHint_() {
  var box = document.getElementById('evSyncStatusHint');
  if (!box) return;
  var evId = document.getElementById('evId') ? document.getElementById('evId').value : '';
  var st = document.getElementById('evTrangThai') ? document.getElementById('evTrangThai').value : 'Chờ giải ngân';
  var syncEl = document.getElementById('evSyncFund');
  var isChecked = syncEl ? syncEl.checked : false;
  var linkedTx = evId ? getLinkedEventTx_(evId) : null;
  box.classList.remove('hidden');
  if (st === 'Đã giải ngân' && isChecked) {
    box.className = 'px-3 py-2 rounded-xl text-[11px] font-semibold border bg-emerald-50 text-emerald-800 border-emerald-200';
    box.innerHTML = linkedTx
      ? '<i class="fa-solid fa-circle-check mr-1"></i>Đã có phiếu Chi liên kết trong Sổ Thu Chi (' + fmtVND(linkedTx.SoTien) + ') — lưu lại sẽ tự cập nhật theo số tiền/ngày mới.'
      : '<i class="fa-solid fa-circle-check mr-1"></i>Khi bấm "Lưu sự kiện", hệ thống sẽ tự động ghi phiếu Chi trừ vào Sổ Thu Chi.';
  } else if (st === 'Đã giải ngân' && !isChecked) {
    box.className = 'px-3 py-2 rounded-xl text-[11px] font-semibold border bg-orange-50 text-orange-800 border-orange-300';
    box.innerHTML = linkedTx
      ? '<i class="fa-solid fa-triangle-exclamation mr-1"></i>Lưu ý: Bỏ tích và bấm Lưu sẽ GỠ phiếu Chi liên kết (' + fmtVND(linkedTx.SoTien) + ') khỏi Sổ Thu Chi.'
      : '<i class="fa-solid fa-triangle-exclamation mr-1"></i>Sự kiện này CHƯA trừ vào Sổ Thu Chi. Hãy tích ô phía trên và bấm "Lưu sự kiện" để tự động trừ quỹ.';
  } else {
    box.className = 'px-3 py-2 rounded-xl text-[11px] font-semibold border bg-slate-50 text-slate-600 border-slate-200';
    box.innerHTML = linkedTx
      ? '<i class="fa-solid fa-circle-info mr-1"></i>Chuyển về "Chờ giải ngân" và lưu sẽ tạm gỡ phiếu Chi liên kết khỏi Sổ Thu Chi.'
      : '<i class="fa-solid fa-circle-info mr-1"></i>Trạng thái "Chờ giải ngân" chưa trừ tiền Quỹ lớp. Khi nào chi tiền, chuyển sang "Đã giải ngân" để tự trừ quỹ.';
  }
}
function pickEventRelation(relText) {
  var inp = document.getElementById('evRelation');
  if (inp) {
    inp.value = relText;
    inp.focus();
  }
  syncEventRelationPillHighlight();
  updateEventSubjectPreview();
}
function syncEventRelationPillHighlight() {
  var cur = (document.getElementById('evRelation') ? document.getElementById('evRelation').value : '').trim().toLowerCase();
  document.querySelectorAll('#evRelationPills .ev-rel-pill').forEach(function (btn) {
    var txt = btn.textContent.trim().toLowerCase();
    var isMatch = cur !== '' && (cur === txt || (txt === 'bố / mẹ' && (cur.indexOf('bố') === 0 || cur.indexOf('mẹ') === 0) && cur.indexOf('vợ') === -1 && cur.indexOf('chồng') === -1));
    btn.className = isMatch
      ? 'ev-rel-pill px-2.5 py-1 rounded-full btn-theme text-[11px] font-extrabold shadow-xs transition'
      : 'ev-rel-pill px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition';
  });
}
function openEventModal(id = '') {
  const e = id ? (state.data.events || []).find(function (x) { return x.ID === id; }) || {} : {};
  const meta = parseEventMeta(e);
  document.getElementById('evId').value = e.ID || '';
  var loaiVal = String(e.LoaiSuKien || 'Thăm ốm đau').trim() || 'Thăm ốm đau';
  var isBuiltin = BUILTIN_EVENT_TYPES.indexOf(loaiVal) !== -1;
  document.getElementById('evLoai').value = isBuiltin ? loaiVal : '__CUSTOM__';
  if (document.getElementById('evLoaiCustom')) document.getElementById('evLoaiCustom').value = isBuiltin ? '' : loaiVal;
  document.getElementById('evNgay').value = e.Ngay || todayISO();
  populateMemberSelect('evMemberId', e.ThanhVienID || '');
  if (document.getElementById('evRelation')) document.getElementById('evRelation').value = meta.relation;
  document.getElementById('evPhongBi').value = e.TienPhongBi ? formatNumberVN(e.TienPhongBi) : '';
  document.getElementById('evHoaQua').value = e.TienHoaQua ? formatNumberVN(e.TienHoaQua) : '';
  document.getElementById('evDaiDien').value = e.NguoiDaiDien || '';
  document.getElementById('evTrangThai').value = e.TrangThaiGiaiNgan || 'Chờ giải ngân';
  document.getElementById('evGhiChu').value = meta.note;
  var syncEl = document.getElementById('evSyncFund');
  if (syncEl) {
    if (!id) {
      syncEl.checked = true;
    } else {
      var hasLinked = Boolean(getLinkedEventTx_(id));
      syncEl.checked = hasLinked || (e.TrangThaiGiaiNgan !== 'Đã giải ngân');
    }
  }
  onEventLoaiChange(!id);
  syncEventRelationPillHighlight();
  updateEventSubjectPreview();
  calcEventTotal();
  updateEventSyncHint_();
  openModal('eventModal');
}
function suggestEventNorm() {
  const loai = document.getElementById('evLoai').value;
  const keywordMap = {
    'Thăm ốm đau': ['ốm', 'bệnh', 'nằm viện'],
    'Mừng cưới (Hỷ)': ['cưới', 'hỷ'],
    'Phúng viếng (Hiếu)': ['viếng', 'hiếu', 'tang'],
    'Mừng thọ phụ huynh': ['mừng thọ', 'thọ'],
    'Thăm sinh nở / Đầy tháng': ['sinh nở', 'đầy tháng', 'sinh con'],
    'Chúc mừng khác': ['chúc mừng']
  };
  const keys = keywordMap[loai] || [loai.toLowerCase()];
  const rule = (state.data.rules || []).find(function (r) {
    if (r.Loai !== 'Chi') return false;
    var title = String(r.TieuDe || '').toLowerCase();
    return keys.some(function (k) { return title.indexOf(k) !== -1; });
  });
  const defaultMap = {
    'Thăm ốm đau': [300000, 200000],
    'Mừng cưới (Hỷ)': [500000, 0],
    'Phúng viếng (Hiếu)': [500000, 300000],
    'Mừng thọ phụ huynh': [300000, 200000],
    'Thăm sinh nở / Đầy tháng': [300000, 200000],
    'Chúc mừng khác': [300000, 0]
  };
  const ruleAmt = rule && isPureMoneyStr(rule.GiaTri) ? parseMoney(rule.GiaTri) : 0;
  const pb = ruleAmt > 0 ? ruleAmt : (defaultMap[loai] ? defaultMap[loai][0] : 300000);
  const hq = defaultMap[loai] ? defaultMap[loai][1] : 0;
  document.getElementById('evPhongBi').value = formatNumberVN(pb);
  document.getElementById('evHoaQua').value = formatNumberVN(hq);
  calcEventTotal();
}
function calcEventTotal() {
  const pb = parseMoney(document.getElementById('evPhongBi').value);
  const hq = parseMoney(document.getElementById('evHoaQua').value);
  document.getElementById('evTongChi').textContent = fmtVND(pb + hq);
}
function saveEventForm() {
  var selLoai = document.getElementById('evLoai').value;
  var finalLoai = selLoai;
  if (selLoai === '__CUSTOM__') {
    finalLoai = (document.getElementById('evLoaiCustom').value || '').trim();
    if (!finalLoai) return toast('Vui lòng nhập tên loại sự kiện tùy chọn!', 'warning');
  }
  const memId = document.getElementById('evMemberId').value;
  const mem = (state.data.members || []).find(function (m) { return m.ID === memId; });
  const rel = (document.getElementById('evRelation') ? document.getElementById('evRelation').value : '').trim();
  const rawNote = (document.getElementById('evGhiChu').value || '').trim();
  const combinedNote = rel ? ('[NT:' + rel + ']' + (rawNote ? (' ' + rawNote) : '')) : rawNote;
  const payload = {
    ID: document.getElementById('evId').value,
    LoaiSuKien: finalLoai,
    Ngay: document.getElementById('evNgay').value || todayISO(),
    ThanhVienID: memId,
    TenThanhVien: mem ? mem.HoTen : '',
    TienPhongBi: parseMoney(document.getElementById('evPhongBi').value),
    TienHoaQua: parseMoney(document.getElementById('evHoaQua').value),
    NguoiDaiDien: document.getElementById('evDaiDien').value.trim(),
    TrangThaiGiaiNgan: document.getElementById('evTrangThai').value,
    GhiChu: combinedNote,
    syncToFund: document.getElementById('evSyncFund').checked
  };
  const doSaveEvent = function () {
    callServer('saveEvent', [state.treasurerPin, payload], () => closeModal('eventModal'));
  };
  if (payload.syncToFund && payload.TrangThaiGiaiNgan === 'Đã giải ngân') {
    var totalEv = (Number(payload.TienPhongBi) || 0) + (Number(payload.TienHoaQua) || 0);
    if (totalEv > 0) {
      var linkedTx = payload.ID ? getLinkedEventTx_(payload.ID) : null;
      var oldExp = linkedTx ? (Number(linkedTx.SoTien) || 0) : 0;
      confirmExpenseAgainstBalance_(totalEv, oldExp, payload.LoaiSuKien, doSaveEvent);
      return;
    }
  }
  doSaveEvent();
}

// ========================================================================
// 5. CHIA TIỀN (BILL SPLITTER)
// ========================================================================
function initBillSplitterUI() {
  state.data.members.forEach(m => {
    if (!state.billParticipants[m.ID]) state.billParticipants[m.ID] = {
      selected: true,
      weight: 1
    };
  });
  renderBillMemberSelector();
  recalcBill();
}
function addSponsorRow() {
  state.sponsors.push({
    name: '',
    item: '',
    amount: ''
  });
  renderSponsorRows();
}
function removeSponsorRow(idx) {
  state.sponsors.splice(idx, 1);
  renderSponsorRows();
  recalcBill();
}
function renderSponsorRows() {
  const box = document.getElementById('sponsorRows');
  box.innerHTML = state.sponsors.map((s, idx) => "\n        <div class=\"grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-xl border border-amber-200/70\">\n          <input type=\"text\" value=\"" + esc(s.name) + "\" oninput=\"state.sponsors[" + idx + "].name=this.value\" placeholder=\"Tên người tài trợ\" class=\"col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs\">\n          <input type=\"text\" value=\"" + esc(s.item) + "\" oninput=\"state.sponsors[" + idx + "].item=this.value\" placeholder=\"Tài trợ gì (rượu, bia...)\" class=\"col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs\">\n          <input type=\"text\" value=\"" + (s.amount ? formatNumberVN(s.amount) : '') + "\" oninput=\"formatMoneyInput(this); state.sponsors[" + idx + "].amount=parseMoney(this.value); recalcBill()\" placeholder=\"Số tiền\" class=\"col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-right\">\n          <button onclick=\"removeSponsorRow(" + idx + ")\" class=\"col-span-1 text-rose-500 text-center\"><i class=\"fa-solid fa-trash text-xs\"></i></button>\n        </div>\n      ").join('');
}
function renderBillMemberSelector() {
  const box = document.getElementById('billMembersSelector');
  box.innerHTML = state.data.members.map(m => {
    const p = state.billParticipants[m.ID] || {
      selected: false,
      weight: 1
    };
    return "\n          <div class=\"bill-member-row flex items-center justify-between px-3.5 py-2 text-xs\" data-bname=\"" + esc(m.HoTen || '') + "\" data-bnick=\"" + esc(m.BietDanh || '') + "\">\n            <label class=\"flex items-center gap-2.5 cursor-pointer flex-1\">\n              <input type=\"checkbox\" " + (p.selected ? 'checked' : '') + " onchange=\"state.billParticipants['" + m.ID + "'].selected=this.checked; recalcBill()\" class=\"w-4 h-4 accent-[var(--primary)]\">\n              <span class=\"font-bold text-slate-700\">" + esc(m.HoTen) + "</span>\n            </label>\n            <div class=\"flex items-center gap-1.5\">\n              <span class=\"text-[11px] text-slate-400\">Hệ số:</span>\n              <select onchange=\"state.billParticipants['" + m.ID + "'].weight=Number(this.value); recalcBill()\" class=\"px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold text-slate-700\">\n                <option value=\"1\" " + (p.weight === 1 ? 'selected' : '') + ">1.0 (Người lớn)</option>\n                <option value=\"1.5\" " + (p.weight === 1.5 ? 'selected' : '') + ">1.5 (Kèm 1 bé)</option>\n                <option value=\"2\" " + (p.weight === 2 ? 'selected' : '') + ">2.0 (2 người lớn)</option>\n                <option value=\"0.5\" " + (p.weight === 0.5 ? 'selected' : '') + ">0.5 (Trẻ em / Về sớm)</option>\n                <option value=\"0\" " + (p.weight === 0 ? 'selected' : '') + ">0 (Khách mời)</option>\n              </select>\n            </div>\n          </div>\n        ";
  }).join('');
}
function toggleAllBillMembers(checked) {
  state.data.members.forEach(m => {
    state.billParticipants[m.ID].selected = checked;
  });
  renderBillMemberSelector();
  recalcBill();
}
function recalcBill() {
  const totalBill = parseMoney(document.getElementById('billTotal').value);
  const totalSponsor = state.sponsors.reduce((s, x) => s + Number(x.amount || 0), 0);
  document.getElementById('sponsorWarning').classList.toggle('hidden', totalSponsor <= totalBill);
  const netBill = Math.max(0, totalBill - totalSponsor);
  let totalWeight = 0;
  let selectedCount = 0;
  const extraList = [];
  const otherList = [];
  state.data.members.forEach(m => {
    const p = state.billParticipants[m.ID];
    if (p && p.selected) {
      const w = Number(p.weight || 0);
      totalWeight += w;
      selectedCount++;
      if (w > 1) extraList.push({ name: m.HoTen, nick: m.BietDanh || '', weight: w });
      else if (w < 1) otherList.push({ name: m.HoTen, nick: m.BietDanh || '', weight: w });
    }
  });
  totalWeight = Math.round(totalWeight * 100) / 100;
  const roundStep = Number(document.getElementById('billRound').value || 10000);
  let perUnit = 0;
  if (totalWeight > 0 && netBill > 0) perUnit = Math.ceil(netBill / totalWeight / roundStep) * roundStep;
  const surplus = Math.max(0, Math.round(perUnit * totalWeight) - netBill);
  document.getElementById('resNetBill').textContent = fmtVND(netBill);
  document.getElementById('resTotalWeight').textContent = totalWeight + ' suất';
  const peopleSub = document.getElementById('resTotalPeopleSub');
  if (peopleSub) {
    peopleSub.textContent = selectedCount + ' bạn tham gia' + (extraList.length > 0 ? (' • ' + extraList.length + ' đi thêm') : '');
  }
  document.getElementById('resPerUnit').textContent = fmtVND(perUnit);
  document.getElementById('resPerUnitWords').textContent = perUnit > 0 ? numberToVietnameseWords(perUnit) : '';
  document.getElementById('resSurplus').textContent = fmtVND(surplus);
  const advanceAmt = parseMoney(document.getElementById('billAdvance') ? document.getElementById('billAdvance').value : 0);
  const advBox = document.getElementById('billAdvanceNotice');
  if (advBox) {
    if (advanceAmt > 0) {
      const willTransfer = Boolean(document.getElementById('billTransferSurplus') && document.getElementById('billTransferSurplus').checked);
      const totalBack = advanceAmt + (willTransfer ? surplus : 0);
      advBox.classList.remove('hidden');
      document.getElementById('resAdvanceReturn').textContent = fmtVND(totalBack);
      document.getElementById('resAdvanceDetail').textContent = willTransfer
        ? ('Gồm ' + fmtVND(advanceAmt) + ' hoàn tạm ứng quỹ + ' + fmtVND(surplus) + ' tiền dư sung quỹ. Nhớ kiểm tra thu đủ về tài khoản lớp!')
        : ('Thủ quỹ nhớ thu hồi lại ' + fmtVND(advanceAmt) + ' đã tạm ứng từ Quỹ lớp sau khi thu tiền ăn.');
    } else {
      advBox.classList.add('hidden');
    }
  }

  // Render danh sách đi thêm / hệ số riêng (v7.8)
  const spListEl = document.getElementById('billSpecialWeightsList');
  const spBadge = document.getElementById('billSpecialCountBadge');
  const specialTotal = extraList.length + otherList.length;
  if (spBadge) spBadge.textContent = specialTotal + ' người';
  if (spListEl) {
    const weightLabel = function (w) {
      if (w === 2) return '2.0 (2 người lớn)';
      if (w === 1.5) return '1.5 (Kèm 1 bé)';
      if (w === 0.5) return '0.5 (Trẻ em / Về sớm)';
      if (w === 0) return '0 (Khách mời)';
      return w + ' suất';
    };
    if (specialTotal === 0) {
      spListEl.innerHTML = '<p class="text-[11px] text-amber-800/70 italic">Tất cả ' + selectedCount + ' bạn đang chọn đều đi 1 người (hệ số 1.0).</p>';
    } else {
      let spHtml = '';
      extraList.forEach(function (x) {
        const amt = Math.round(perUnit * x.weight);
        spHtml += '<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-amber-200/80">' +
          '<div class="min-w-0"><span class="font-extrabold text-slate-800">' + esc(x.name) + '</span> <span class="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold ml-1">' + esc(weightLabel(x.weight)) + '</span></div>' +
          '<span class="font-extrabold text-theme whitespace-nowrap">' + fmtVND(amt) + '</span>' +
        '</div>';
      });
      otherList.forEach(function (x) {
        const amt = Math.round(perUnit * x.weight);
        spHtml += '<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200">' +
          '<div class="min-w-0"><span class="font-bold text-slate-700">' + esc(x.name) + '</span> <span class="inline-block px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold ml-1">' + esc(weightLabel(x.weight)) + '</span></div>' +
          '<span class="font-bold text-slate-600 whitespace-nowrap">' + fmtVND(amt) + '</span>' +
        '</div>';
      });
      spListEl.innerHTML = spHtml;
    }
  }
  return {
    totalBill,
    totalSponsor,
    netBill,
    totalWeight,
    selectedCount,
    extraList,
    otherList,
    roundStep,
    perUnit,
    surplus
  };
}

function filterBillMemberRows() {
  var inp = document.getElementById('billMemberSearch');
  var q = inp ? String(inp.value || '').trim() : '';
  var clr = document.getElementById('billMemberSearchClear');
  if (clr) { clr.classList.toggle('hidden', !q); clr.classList.toggle('flex', Boolean(q)); }
  document.querySelectorAll('#billMembersSelector .bill-member-row').forEach(function (row) {
    if (!q) { row.style.display = ''; return; }
    var nm = row.getAttribute('data-bname') || '';
    var nk = row.getAttribute('data-bnick') || '';
    var ok = smartVNMatch(nm, q) || (nk && smartVNMatch(nk, q));
    row.style.display = ok ? '' : 'none';
  });
}

function clearBillMemberSearch() {
  var inp = document.getElementById('billMemberSearch');
  if (inp) { inp.value = ''; inp.focus(); }
  filterBillMemberRows();
}

function copyBillZaloResult() {
  var calc = recalcBill();
  if (calc.totalBill <= 0) return toast('Vui lòng nhập Tổng hóa đơn trước khi copy!', 'warning');
  var title = (document.getElementById('billTitle').value || 'Gặp mặt / Liên hoan lớp').trim();
  var dt = formatDateVN(document.getElementById('billDate').value || todayISO());
  var lines = [
    '🍻 KẾT QUẢ CHIA BILL: ' + title.toUpperCase(),
    '📅 Ngày: ' + dt,
    '────────────────────',
    '🧾 Tổng hóa đơn: ' + fmtVND(calc.totalBill)
  ];
  if (calc.totalSponsor > 0) {
    lines.push('🎁 Tổng tài trợ (đã trừ): -' + fmtVND(calc.totalSponsor));
    lines.push('📌 Còn cần chia: ' + fmtVND(calc.netBill));
  }
  lines.push('👥 Tham gia: ' + calc.selectedCount + ' bạn (' + calc.totalWeight + ' suất)');
  lines.push('💰 Mức đóng chuẩn (1.0 suất): ' + fmtVND(calc.perUnit));
  if (calc.extraList.length > 0) {
    lines.push('────────────────────');
    lines.push('➕ Danh sách đi thêm:');
    calc.extraList.forEach(function (x) {
      lines.push('  • ' + x.name + ' (' + x.weight + ' suất): ' + fmtVND(Math.round(calc.perUnit * x.weight)));
    });
  }
  if (calc.otherList.length > 0) {
    lines.push('👤 Hệ số riêng / Khách mời:');
    calc.otherList.forEach(function (x) {
      lines.push('  • ' + x.name + ' (' + x.weight + ' suất): ' + fmtVND(Math.round(calc.perUnit * x.weight)));
    });
  }
  var advVal = parseMoney(document.getElementById('billAdvance') ? document.getElementById('billAdvance').value : 0);
  if (advVal > 0) {
    lines.push('↩️ Tạm ứng từ Quỹ lớp (cần hoàn lại): ' + fmtVND(advVal));
  }
  if (calc.surplus > 0) {
    lines.push('────────────────────');
    lines.push('🏦 Tiền dư làm tròn: +' + fmtVND(calc.surplus));
  }
  copyTextValue(lines.join('\n'), 'Đã copy kết quả chia bill (kèm danh sách đi thêm) để gửi Zalo!');
}
function saveCurrentBill() {
  const calc = recalcBill();
  if (calc.totalBill <= 0) return toast('Vui lòng nhập Tổng hóa đơn!', 'warning');
  if (calc.totalWeight <= 0) return toast('Vui lòng chọn ít nhất 1 thành viên tham gia!', 'warning');
  const participants = [];
  state.data.members.forEach(m => {
    const p = state.billParticipants[m.ID];
    if (p && p.selected) {
      participants.push({
        id: m.ID,
        name: m.HoTen,
        weight: p.weight,
        amount: Math.round(calc.perUnit * p.weight),
        paid: false
      });
    }
  });
  const transfer = document.getElementById('billTransferSurplus').checked;
  const payload = {
    Ngay: document.getElementById('billDate').value || todayISO(),
    TenBuoi: document.getElementById('billTitle').value.trim() || 'Gặp mặt lớp 9B',
    TongBill: calc.totalBill,
    NguoiThanhToan: document.getElementById('billPayer').value.trim(),
    TamUngQuy: parseMoney(document.getElementById('billAdvance').value),
    DanhSachTaiTroJSON: JSON.stringify(state.sponsors),
    TongTaiTro: calc.totalSponsor,
    MucLamTron: calc.roundStep,
    TienMoiNguoi: calc.perUnit,
    TienDuVaoQuy: calc.surplus,
    ChiTietThanhVienJSON: JSON.stringify(participants),
    DaChuyenDuVaoQuy: transfer,
    transferSurplusNow: transfer
  };
  callServer('saveBillSplit', [state.treasurerPin, payload]);
}
function renderBillHistory() {
  const box = document.getElementById('billHistoryList');
  const list = [...state.data.billSplits].sort((a, b) => String(b.Ngay).localeCompare(String(a.Ngay)));
  if (list.length === 0) {
    box.innerHTML = '<p class="text-slate-400 text-sm italic">Chưa có lịch sử chia tiền nào.</p>';
    return;
  }
  box.innerHTML = list.map(b => {
    let members = [];
    try {
      members = JSON.parse(b.ChiTietThanhVienJSON || '[]');
    } catch (e) {}
    const paidCount = members.filter(m => m.paid).length;
    const isTrans = String(b.DaChuyenDuVaoQuy) === 'true';
    const hasSurplus = Number(b.TienDuVaoQuy) > 0;
    const transferBadge = hasSurplus
      ? (isTrans
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Đã kết chuyển quỹ</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Chưa kết chuyển quỹ</span>')
      : '';
    const transferBtn = (hasSurplus && !isTrans)
      ? '<button type="button" onclick="transferHistoryBillSurplus(\'' + b.ID + '\')" class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden ') + 'px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold transition"><i class="fa-solid fa-vault mr-1"></i>Kết chuyển dư vào quỹ</button>'
      : '';
    return '<div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">' +
      '<div class="flex flex-wrap items-start justify-between gap-2">' +
        '<div>' +
          '<div class="flex flex-wrap items-center gap-1.5">' +
            '<h4 class="font-bold text-slate-800">' + esc(b.TenBuoi) + ' <span class="text-xs font-normal text-slate-500">(' + esc(formatDateVN(b.Ngay)) + ')</span></h4>' +
            transferBadge +
          '</div>' +
          '<p class="text-xs text-slate-600 mt-0.5">Tổng bill: <b>' + fmtVND(b.TongBill) + '</b> • Tài trợ: <b>' + fmtVND(b.TongTaiTro) + '</b> • Dư: <b class="text-emerald-600">' + fmtVND(b.TienDuVaoQuy) + '</b>' + (Number(b.TamUngQuy) > 0 ? (' • <span class="text-amber-700 font-bold">Tạm ứng quỹ: ' + fmtVND(b.TamUngQuy) + '</span>') : '') + '</p>' +
        '</div>' +
        '<div class="flex flex-wrap items-center gap-1.5">' +
          '<span class="px-3 py-1 rounded-full text-xs font-bold bg-theme-soft text-theme">' + paidCount + '/' + members.length + ' đã trả</span>' +
          '<button type="button" onclick="exportHistoryBillExcel(\'' + b.ID + '\')" class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold transition"><i class="fa-solid fa-file-excel mr-1"></i>Excel</button>' +
          '<button type="button" onclick="exportHistoryBillPDF(\'' + b.ID + '\')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-bold transition"><i class="fa-solid fa-file-pdf mr-1"></i>PDF</button>' +
          transferBtn +
          '<button type="button" onclick="deleteHistoryBill(\'' + b.ID + '\')" class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden ') + 'px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-bold transition" title="Xóa lịch sử chia bill này"><i class="fa-solid fa-trash-can mr-1"></i>Xóa</button>' +
        '</div>' +
      '</div>' +
      '<div class="flex flex-wrap gap-2">' +
        members.map((m, idx) =>
          '<button onclick="toggleBillMemberPaid(\'' + b.ID + '\', ' + idx + ')" class="px-2.5 py-1 rounded-xl text-xs font-semibold border transition ' + (m.paid ? 'bg-emerald-100 border-emerald-300 text-emerald-800' : 'bg-white border-slate-200 text-slate-600') + '">' +
            '<i class="fa-solid ' + (m.paid ? 'fa-circle-check text-emerald-600' : 'fa-circle text-slate-300') + ' mr-1"></i>' +
            esc(m.name) + ' (' + fmtVND(m.amount) + ')' +
          '</button>'
        ).join('') +
      '</div>' +
    '</div>';
  }).join('');
}
function toggleBillMemberPaid(billId, memberIdx) {
  if (!state.isTreasurer) return toast('Chỉ Thủ quỹ mới có thể đánh dấu đã chuyển khoản!', 'warning');
  const bill = state.data.billSplits.find(b => b.ID === billId);
  if (!bill) return;
  const members = JSON.parse(bill.ChiTietThanhVienJSON || '[]');
  members[memberIdx].paid = !members[memberIdx].paid;
  const updated = {
    ...bill,
    ChiTietThanhVienJSON: JSON.stringify(members),
    transferSurplusNow: false
  };
  callServer('saveBillSplit', [state.treasurerPin, updated]);
}

function deleteHistoryBill(billId) {
  if (!state.isTreasurer) return toast('Chỉ Thủ quỹ mới được phép xóa lịch sử chia bill!', 'warning');
  const bill = (state.data.billSplits || []).find(function (b) { return b.ID === billId; });
  if (!bill) return toast('Không tìm thấy bản ghi chia tiền!', 'error');
  const isTrans = String(bill.DaChuyenDuVaoQuy) === 'true' && Number(bill.TienDuVaoQuy) > 0;
  const extraMsg = isTrans ? '\n\nLưu ý: Phiếu Thu tiền dư (' + fmtVND(bill.TienDuVaoQuy) + ') đã kết chuyển vào Sổ Quỹ từ buổi này cũng sẽ được tự động dọn bỏ!' : '';
  openConfirmModal('Bạn có chắc muốn XÓA lịch sử chia bill "' + (bill.TenBuoi || 'Gặp mặt') + '" (' + formatDateVN(bill.Ngay) + ')?' + extraMsg, function () {
    callServer('deleteRecord', [state.treasurerPin, 'BILL_SPLITS', billId]);
  });
}

function buildCurrentBillSnapshot_() {
  const calc = recalcBill();
  const participants = [];
  (state.data.members || []).forEach(function (m) {
    const p = state.billParticipants[m.ID];
    if (p && p.selected) {
      participants.push({
        id: m.ID,
        name: m.HoTen,
        weight: p.weight,
        amount: Math.round(calc.perUnit * p.weight),
        paid: false
      });
    }
  });
  return {
    TenBuoi: (document.getElementById('billTitle').value || '').trim() || 'Gặp mặt lớp 9B',
    Ngay: document.getElementById('billDate').value || todayISO(),
    TongBill: calc.totalBill,
    NguoiThanhToan: (document.getElementById('billPayer').value || '').trim(),
    TamUngQuy: parseMoney(document.getElementById('billAdvance').value),
    Sponsors: state.sponsors || [],
    TongTaiTro: calc.totalSponsor,
    CanChia: calc.netBill,
    TongHeSo: calc.totalWeight,
    MucLamTron: calc.roundStep,
    TienMoiNguoi: calc.perUnit,
    TienDuVaoQuy: calc.surplus,
    DaChuyenDuVaoQuy: document.getElementById('billTransferSurplus').checked,
    Members: participants,
    IsHistory: false
  };
}

function exportBillSnapshotExcel_(snap) {
  if (!snap.Members || snap.Members.length === 0) {
    return toast('Chưa có thành viên nào được chọn để xuất báo cáo!', 'warning');
  }
  ensureLib('https://cdn.sheetjs.com/xlsx-0.20.2/package/xlsx.full.min.js', 'XLSX', function () {
    const wb = XLSX.utils.book_new();
    const sponsorStr = (snap.Sponsors && snap.Sponsors.length > 0)
      ? snap.Sponsors.map(function (s) { return (s.name || 'Mạnh thường quân') + ': ' + fmtVND(s.amount); }).join('; ')
      : 'Không có';
    const summaryRows = [
      ['BÁO CÁO CHIA BILL GẶP MẶT / LIÊN HOAN - LỚP 9B (1999 - 2023)'],
      ['Tên buổi gặp mặt', snap.TenBuoi],
      ['Ngày tổ chức', formatDateVN(snap.Ngay)],
      ['Người thanh toán / Tạm ứng', snap.NguoiThanhToan || '(Chưa ghi)'],
      ['Tổng hóa đơn (VNĐ)', snap.TongBill],
      ['Tạm ứng từ Quỹ lớp (VNĐ)', snap.TamUngQuy],
      ['Tổng tài trợ (VNĐ)', snap.TongTaiTro],
      ['Chi tiết tài trợ', sponsorStr],
      ['Số tiền cần chia sau tài trợ (VNĐ)', snap.CanChia],
      ['Tổng số người tham gia', snap.Members.length],
      ['Tổng hệ số tham gia (suất)', snap.TongHeSo],
      ['Mức đóng chuẩn 1.0 suất (VNĐ)', snap.TienMoiNguoi],
      ['Tiền dư làm tròn (VNĐ)', snap.TienDuVaoQuy],
      ['Kết chuyển tiền dư vào Quỹ lớp', snap.DaChuyenDuVaoQuy ? 'Đã kết chuyển' : 'Chưa kết chuyển']
    ];
    const ws1 = XLSX.utils.aoa_to_sheet(summaryRows);
    ws1['!cols'] = [{ wch: 36 }, { wch: 48 }];
    XLSX.utils.book_append_sheet(wb, ws1, 'Tong_Hop_Chia_Bill');

    const memberRows = [['STT', 'Họ và tên', 'Hệ số tham gia', 'Số tiền phải đóng (VNĐ)', 'Trạng thái']];
    snap.Members.forEach(function (m, idx) {
      memberRows.push([
        idx + 1,
        m.name,
        Number(m.weight || 1),
        Number(m.amount || 0),
        snap.IsHistory ? (m.paid ? 'Đã chuyển khoản' : 'Chưa chuyển') : 'Chờ thu'
      ]);
    });
    const totalDue = snap.Members.reduce(function (s, m) { return s + (Number(m.amount) || 0); }, 0);
    memberRows.push(['', 'TỔNG CỘNG THU TỪ THÀNH VIÊN', '', totalDue, '']);
    const ws2 = XLSX.utils.aoa_to_sheet(memberRows);
    ws2['!cols'] = [{ wch: 6 }, { wch: 28 }, { wch: 16 }, { wch: 22 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'Chi_Tiet_Thanh_Vien');

    const safeTitle = String(snap.TenBuoi || 'Chia_Bill').replace(/[^a-zA-Z0-9À-ỹ]+/g, '_').replace(/^_+|_+$/g, '');
    XLSX.writeFile(wb, 'Bao_Cao_Chia_Bill_' + safeTitle + '_' + String(snap.Ngay || todayISO()) + '.xlsx');
    toast('Đã xuất báo cáo Chia bill Excel!', 'success');
  });
}

function exportBillSnapshotPDF_(snap) {
  if (!snap.Members || snap.Members.length === 0) {
    return toast('Chưa có thành viên nào được chọn để in/xuất PDF!', 'warning');
  }
  const sponsorHtml = (snap.Sponsors && snap.Sponsors.length > 0)
    ? snap.Sponsors.map(function (s) { return esc(s.name || 'Mạnh thường quân') + ': <b>' + fmtVND(s.amount) + '</b>'; }).join(' • ')
    : 'Không có';
  const totalDue = snap.Members.reduce(function (s, m) { return s + (Number(m.amount) || 0); }, 0);
  const rowsHtml = snap.Members.map(function (m, idx) {
    const st = snap.IsHistory ? (m.paid ? 'Đã chuyển' : 'Chưa chuyển') : 'Chờ thu';
    const stStyle = (snap.IsHistory && m.paid) ? 'color:#047857;font-weight:700;' : 'color:#475569;';
    return '<tr>' +
      '<td style="text-align:center;">' + (idx + 1) + '</td>' +
      '<td><b>' + esc(m.name) + '</b></td>' +
      '<td style="text-align:center;">' + Number(m.weight || 1).toFixed(1) + '</td>' +
      '<td style="text-align:right;font-weight:700;">' + fmtVND(m.amount) + '</td>' +
      '<td style="text-align:center;' + stStyle + '">' + st + '</td>' +
    '</tr>';
  }).join('');

  const w = window.open('', '_blank', 'width=900,height=750');
  if (!w) return toast('Trình duyệt đang chặn cửa sổ bật lên (Pop-up). Hãy cho phép để In/Lưu PDF!', 'warning');
  const htmlDoc = '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Báo cáo Chia Bill - ' + esc(snap.TenBuoi) + '</title>' +
    '<style>body{font-family:Arial,Helvetica,sans-serif;color:#1e293b;padding:24px;font-size:13px;line-height:1.45;}' +
    'h1{font-size:18px;margin:0 0 4px;color:#0f172a;text-transform:uppercase;}' +
    '.sub{color:#64748b;font-size:12px;margin-bottom:16px;}' +
    '.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px 16px;margin-bottom:16px;}' +
    '.item{font-size:12px;}.item span{color:#64748b;}' +
    'table{width:100%;border-collapse:collapse;margin-top:8px;}th,td{border:1px solid #cbd5e1;padding:6px 8px;font-size:12px;}' +
    'th{background:#f1f5f9;text-align:left;font-weight:700;}' +
    '.sign{display:flex;justify-content:space-between;margin-top:28px;text-align:center;font-size:12px;}' +
    '@media print{body{padding:0;}button{display:none;}}</style></head><body>' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;">' +
      '<div><h1>Báo cáo Chia Bill Gặp mặt / Liên hoan</h1><div class="sub">Sổ Quản lý Quỹ Lớp 9B (1999 - 2023) • Trường Quảng Minh II</div></div>' +
      '<button onclick="window.print()" style="padding:8px 14px;background:#9a742b;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">In / Lưu PDF</button>' +
    '</div>' +
    '<div class="grid">' +
      '<div class="item"><span>Tên buổi:</span> <b>' + esc(snap.TenBuoi) + '</b></div>' +
      '<div class="item"><span>Ngày tổ chức:</span> <b>' + esc(formatDateVN(snap.Ngay)) + '</b></div>' +
      '<div class="item"><span>Tổng hóa đơn:</span> <b>' + fmtVND(snap.TongBill) + '</b></div>' +
      '<div class="item"><span>Người thanh toán / Tạm ứng:</span> <b>' + esc(snap.NguoiThanhToan || 'Chưa ghi') + '</b></div>' +
      '<div class="item"><span>Tổng tài trợ:</span> <b>' + fmtVND(snap.TongTaiTro) + '</b> (' + sponsorHtml + ')</div>' +
      '<div class="item"><span>Cần chia (sau tài trợ):</span> <b>' + fmtVND(snap.CanChia) + '</b></div>' +
      '<div class="item"><span>Mức đóng chuẩn (1.0 suất):</span> <b style="color:#9a742b;">' + fmtVND(snap.TienMoiNguoi) + '</b></div>' +
      '<div class="item"><span>Tiền dư làm tròn:</span> <b style="color:#047857;">' + fmtVND(snap.TienDuVaoQuy) + '</b> (' + (snap.DaChuyenDuVaoQuy ? 'Đã kết chuyển quỹ' : 'Chưa kết chuyển quỹ') + ')</div>' +
    '</div>' +
    '<table><thead><tr><th style="width:45px;text-align:center;">STT</th><th>Họ và tên</th><th style="width:75px;text-align:center;">Hệ số</th><th style="width:130px;text-align:right;">Số tiền đóng</th><th style="width:110px;text-align:center;">Trạng thái</th></tr></thead>' +
    '<tbody>' + rowsHtml +
    '<tr style="background:#f8fafc;font-weight:700;"><td colspan="3" style="text-align:right;">TỔNG CỘNG (' + snap.Members.length + ' người)</td><td style="text-align:right;">' + fmtVND(totalDue) + '</td><td></td></tr>' +
    '</tbody></table>' +
    '<div class="sign"><div><b>Người thanh toán / Đại diện</b><br><br><br><i>(Ký, ghi rõ họ tên)</i></div><div><b>Thủ quỹ Lớp 9B</b><br><br><br><i>(Xác nhận)</i></div></div>' +
    '<script>setTimeout(function(){window.print();}, 350);' + '</' + 'script>' + '</body></html>';
  w.document.open();
  w.document.write(htmlDoc);
  w.document.close();
}

function exportCurrentBillExcel() {
  exportBillSnapshotExcel_(buildCurrentBillSnapshot_());
}

function exportCurrentBillPDF() {
  exportBillSnapshotPDF_(buildCurrentBillSnapshot_());
}

function getHistoryBillSnapshot_(billId) {
  const b = (state.data.billSplits || []).find(function (x) { return x.ID === billId; });
  if (!b) return null;
  let members = [];
  let sponsors = [];
  try { members = JSON.parse(b.ChiTietThanhVienJSON || '[]'); } catch (e) {}
  try { sponsors = JSON.parse(b.DanhSachTaiTroJSON || '[]'); } catch (e) {}
  const totalWeight = members.reduce(function (s, m) { return s + (Number(m.weight) || 1); }, 0);
  return {
    TenBuoi: b.TenBuoi || 'Gặp mặt lớp 9B',
    Ngay: b.Ngay || '',
    TongBill: Number(b.TongBill) || 0,
    NguoiThanhToan: b.NguoiThanhToan || '',
    TamUngQuy: Number(b.TamUngQuy) || 0,
    Sponsors: sponsors,
    TongTaiTro: Number(b.TongTaiTro) || 0,
    CanChia: Math.max(0, (Number(b.TongBill) || 0) - (Number(b.TongTaiTro) || 0)),
    TongHeSo: totalWeight,
    MucLamTron: Number(b.MucLamTron) || 10000,
    TienMoiNguoi: Number(b.TienMoiNguoi) || 0,
    TienDuVaoQuy: Number(b.TienDuVaoQuy) || 0,
    DaChuyenDuVaoQuy: String(b.DaChuyenDuVaoQuy) === 'true',
    Members: members,
    IsHistory: true
  };
}

function exportHistoryBillExcel(billId) {
  const snap = getHistoryBillSnapshot_(billId);
  if (!snap) return toast('Không tìm thấy dữ liệu chia bill!', 'error');
  exportBillSnapshotExcel_(snap);
}

function exportHistoryBillPDF(billId) {
  const snap = getHistoryBillSnapshot_(billId);
  if (!snap) return toast('Không tìm thấy dữ liệu chia bill!', 'error');
  exportBillSnapshotPDF_(snap);
}

function transferHistoryBillSurplus(billId) {
  if (!state.isTreasurer) return toast('Chỉ Thủ quỹ mới được phép kết chuyển tiền dư vào Quỹ lớp!', 'warning');
  const bill = (state.data.billSplits || []).find(function (b) { return b.ID === billId; });
  if (!bill) return toast('Không tìm thấy bản ghi chia tiền!', 'error');
  if (String(bill.DaChuyenDuVaoQuy) === 'true') return toast('Khoản dư này đã được kết chuyển vào Quỹ lớp rồi!', 'info');
  const surplus = Number(bill.TienDuVaoQuy) || 0;
  if (surplus <= 0) return toast('Buổi này không có tiền dư để kết chuyển!', 'info');
  openConfirmModal('Xác nhận kết chuyển ' + fmtVND(surplus) + ' tiền dư từ "' + (bill.TenBuoi || 'Gặp mặt') + '" vào Quỹ chung của lớp?', function () {
    const updated = {
      ...bill,
      DaChuyenDuVaoQuy: true,
      transferSurplusNow: true
    };
    callServer('saveBillSplit', [state.treasurerPin, updated]);
  });
}

// ========================================================================
// 6. NỘI QUY & THÔNG BÁO
// ========================================================================
var BUILTIN_RULE_TYPES = ['Thu', 'Chi', 'Chung', 'Họp lớp', 'Tài trợ', 'Quyền lợi'];
function getRuleTypeLabel(loai) {
  var k = String(loai || 'Chung').trim();
  if (k === 'Thu') return 'QUY ĐỊNH THU QUỸ';
  if (k === 'Chi') return 'ĐỊNH MỨC CHI & THĂM HỎI';
  if (k === 'Chung') return 'NGUYÊN TẮC CHUNG';
  if (k === 'Họp lớp') return 'QUY ĐỊNH HỌP LỚP';
  if (k === 'Tài trợ') return 'TÀI TRỢ / ỦNG HỘ';
  if (k === 'Quyền lợi') return 'QUYỀN LỢI & NGHĨA VỤ';
  return k.toUpperCase();
}
function isPureMoneyStr(val) {
  var s = String(val === undefined || val === null ? '' : val).trim();
  return s !== '' && /^[\d.,\s]+$/.test(s);
}
function formatRuleValueDisplay(raw) {
  var s = String(raw === undefined || raw === null ? '' : raw).trim();
  if (!s || s === '0') return '';
  if (isPureMoneyStr(s)) {
    var num = parseMoney(s);
    return num > 0 ? fmtVND(num) : '';
  }
  return s;
}
function formatRuleGiaTriInput(el) {
  if (!el) return;
  var s = String(el.value || '');
  if (s.trim() !== '' && /^[\d.,\s]+$/.test(s)) {
    formatMoneyInput(el);
  }
}
function getRuleIcon(r) {
  var loai = String(r.Loai || 'Chung').trim();
  var title = String(r.TieuDe || '').toLowerCase();
  if (loai === 'Thu') return 'fa-coins text-emerald-600 bg-emerald-50';
  if (loai === 'Họp lớp') return 'fa-champagne-glasses text-indigo-600 bg-indigo-50';
  if (loai === 'Tài trợ') return 'fa-hand-holding-heart text-amber-600 bg-amber-50';
  if (loai === 'Quyền lợi') return 'fa-award text-sky-600 bg-sky-50';
  if (title.indexOf('ốm') !== -1 || title.indexOf('bệnh') !== -1) return 'fa-heart-pulse text-rose-500 bg-rose-50';
  if (title.indexOf('cưới') !== -1 || title.indexOf('hỷ') !== -1) return 'fa-gift text-pink-500 bg-pink-50';
  if (title.indexOf('viếng') !== -1 || title.indexOf('hiếu') !== -1) return 'fa-spa text-slate-600 bg-slate-100';
  if (title.indexOf('thọ') !== -1 || title.indexOf('sinh nhật') !== -1) return 'fa-cake-candles text-amber-600 bg-amber-50';
  if (loai !== 'Chi' && loai !== 'Chung') return 'fa-bookmark text-violet-600 bg-violet-50';
  return 'fa-shield-halved text-theme bg-theme-soft';
}
function selectFeaturedAnnouncement(annId) {
  state.selectedAnnId = annId;
  renderRulesAndAnnouncements();
}
function setRuleFilter(typeKey) {
  state.ruleFilter = typeKey || 'all';
  renderRulesAndAnnouncements();
}
function openRuleDetailModal(ruleId) {
  var r = (state.data.rules || []).find(function (x) { return x.ID === ruleId; });
  if (!r) return;
  state.viewingRule = r;
  document.getElementById('ruleDetailType').textContent = getRuleTypeLabel(r.Loai);
  document.getElementById('ruleDetailTitle').textContent = r.TieuDe || 'Chi tiết quy định';
  var amtWrap = document.getElementById('ruleDetailAmountWrap');
  var amtEl = document.getElementById('ruleDetailAmount');
  var dispVal = formatRuleValueDisplay(r.GiaTri);
  if (dispVal) {
    amtWrap.classList.remove('hidden');
    amtEl.textContent = dispVal;
    amtEl.className = 'text-base font-black ' + (r.Loai === 'Thu' ? 'text-emerald-600' : (r.Loai === 'Chi' ? 'text-rose-600' : 'text-theme'));
  } else {
    amtWrap.classList.add('hidden');
  }
  document.getElementById('ruleDetailBody').textContent = r.MoTa || 'Chưa có mô tả chi tiết.';
  var editBtn = document.getElementById('ruleDetailEditBtn');
  if (editBtn) {
    editBtn.classList.toggle('hidden', !state.isTreasurer);
    editBtn.onclick = function () { closeModal('ruleDetailModal'); openRuleModal(r.ID); };
  }
  openModal('ruleDetailModal');
}
function copySingleRuleZalo() {
  var r = state.viewingRule;
  if (!r) return;
  var cls = (state.data.settings && state.data.settings.className) ? state.data.settings.className : 'Lớp 9B';
  var dispVal = formatRuleValueDisplay(r.GiaTri);
  var txt = '⚖️ QUY CHẾ ' + cls.toUpperCase() + '\n' +
    '📌 [' + (r.Loai || 'Chung') + '] ' + (r.TieuDe || '') + (dispVal ? (' — ' + dispVal) : '') + '\n' +
    (r.MoTa || '');
  copyTextValue(txt, 'Đã copy quy định! Dán vào Zalo gửi anh em nhé.');
}
function copyAllRulesZalo() {
  var rules = state.data.rules || [];
  if (rules.length === 0) return toast('Chưa có quy định nào để copy!', 'warning');
  var cls = (state.data.settings && state.data.settings.className) ? state.data.settings.className : 'Lớp 9B';
  var lines = ['⚖️ QUY CHẾ QUỸ & ĐỊNH MỨC THĂM HỎI — ' + cls.toUpperCase(), '━━━━━━━━━━━━━━━'];
  rules.forEach(function (r, idx) {
    var dispVal = formatRuleValueDisplay(r.GiaTri);
    lines.push((idx + 1) + '. [' + (r.Loai || 'Chung') + '] ' + (r.TieuDe || '') + (dispVal ? (' (' + dispVal + ')') : ''));
    if (r.MoTa) lines.push('   → ' + r.MoTa);
  });
  copyTextValue(lines.join('\n'), 'Đã copy toàn bộ Nội quy lớp! Dán thẳng vào nhóm Zalo nhé.');
}
function copyAnnouncementById(annId) {
  var a = (state.data.announcements || []).find(function (x) { return x.ID === annId; });
  if (!a) return;
  state.viewingAnnouncement = a;
  copyTopAnnouncementZalo();
}
function renderRulesAndAnnouncements() {
  const annBox = document.getElementById('announcementsList');
  const anns = [...(state.data.announcements || [])].sort(function (a, b) {
    var pinA = String(a.Ghim) === 'true' ? 1 : 0;
    var pinB = String(b.Ghim) === 'true' ? 1 : 0;
    if (pinB !== pinA) return pinB - pinA;
    return String(b.Ngay || '').localeCompare(String(a.Ngay || ''));
  });

  if (anns.length === 0) {
    annBox.innerHTML = '<div class="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-slate-400 text-sm italic">Chưa có thông báo nào từ Ban liên lạc.</div>';
  } else {
    var activeAnn = (state.selectedAnnId ? anns.find(function (x) { return x.ID === state.selectedAnnId; }) : null) || anns[0];
    var isPinned = String(activeAnn.Ghim) === 'true';
    var otherAnns = anns.filter(function (x) { return x.ID !== activeAnn.ID; });

    var featuredHtml =
      '<div class="rounded-2xl p-1 bg-gradient-to-br from-amber-400 via-orange-300 to-amber-400 shadow-sm">' +
        '<div class="rounded-[14px] bg-gradient-to-br from-amber-50/95 via-white to-orange-50/50 p-5 space-y-3">' +
          '<div class="flex items-center justify-between gap-2 flex-wrap">' +
            '<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full ' + (isPinned ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white') + ' text-[10px] font-extrabold uppercase tracking-wider shadow-sm">' +
              '<i class="fa-solid ' + (isPinned ? 'fa-thumbtack' : 'fa-bullhorn') + '"></i> ' + (isPinned ? 'Thông báo ghim' : 'Thông báo mới nhất') +
            '</span>' +
            '<span class="text-xs font-bold text-amber-800/80">' + esc(formatDateVN(activeAnn.Ngay)) + ' • ' + esc(activeAnn.NguoiDang || 'Ban liên lạc') + '</span>' +
          '</div>' +
          '<h4 class="font-extrabold text-amber-950 text-lg leading-snug">' + esc(activeAnn.TieuDe) + '</h4>' +
          '<div class="text-sm text-slate-700 leading-relaxed whitespace-pre-line bg-white/75 rounded-xl p-4 border border-amber-200/70">' + esc(activeAnn.NoiDung) + '</div>' +
          '<div class="flex items-center justify-between gap-2 flex-wrap pt-1">' +
            '<button type="button" onclick="copyAnnouncementById(\'' + activeAnn.ID + '\')" class="px-3.5 py-2 rounded-xl btn-theme text-xs font-extrabold shadow-sm flex items-center gap-1.5">' +
              '<i class="fa-regular fa-copy"></i> Copy gửi Zalo' +
            '</button>' +
            '<div class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden') + ' flex items-center gap-2">' +
              '<button type="button" onclick="openAnnModal(\'' + activeAnn.ID + '\')" class="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold flex items-center gap-1">' +
                '<i class="fa-solid fa-pen"></i> Sửa tin' +
              '</button>' +
              '<button type="button" onclick="deleteItem(\'ANNOUNCEMENTS\', \'' + activeAnn.ID + '\')" class="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold flex items-center gap-1">' +
                '<i class="fa-solid fa-trash-can"></i> Xóa' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var archiveHtml = '';
    if (otherAnns.length > 0) {
      archiveHtml =
        '<div class="rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden">' +
          '<div class="px-4 py-2.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between">' +
            '<span class="text-xs font-extrabold text-slate-700"><i class="fa-solid fa-box-archive text-slate-400 mr-1.5"></i>Tin đã đăng trước đó (' + otherAnns.length + ')</span>' +
            '<span class="text-[10px] font-semibold text-slate-400">Bấm vào tiêu đề để đọc</span>' +
          '</div>' +
          '<div class="max-h-[240px] overflow-y-auto divide-y divide-slate-200/70">' +
            otherAnns.map(function (a) {
              return '<div onclick="selectFeaturedAnnouncement(\'' + a.ID + '\')" class="px-4 py-2.5 hover:bg-amber-50/70 cursor-pointer flex items-center justify-between gap-2 transition">' +
                '<div class="flex items-center gap-2 min-w-0">' +
                  '<i class="fa-regular fa-file-lines text-amber-500 text-xs shrink-0"></i>' +
                  '<span class="text-[11px] font-bold text-slate-400 shrink-0">' + esc(formatDateVN(a.Ngay)) + '</span>' +
                  '<span class="text-xs font-bold text-slate-800 truncate">' + esc(a.TieuDe) + '</span>' +
                '</div>' +
                '<i class="fa-solid fa-chevron-right text-[10px] text-slate-300 shrink-0"></i>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>';
    } else {
      archiveHtml = '<div class="px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-400 italic"><i class="fa-solid fa-box-archive mr-1.5"></i>Các tin cũ hơn sẽ tự động thu gọn thành danh sách tiêu đề ở đây khi lớp đăng thêm thông báo mới.</div>';
    }

    annBox.innerHTML = featuredHtml + archiveHtml;
  }

  // Filter bar cho Quy chế (v7.9: tự động thêm các nhóm quy chế tùy chọn nếu có)
  const allRules = state.data.rules || [];
  var curFilter = state.ruleFilter || 'all';
  var filterBar = document.getElementById('ruleFilterBar');
  if (filterBar) {
    var tabs = [
      { k: 'all', lbl: 'Tất cả' },
      { k: 'Thu', lbl: 'Thu' },
      { k: 'Chi', lbl: 'Chi' },
      { k: 'Chung', lbl: 'Chung' }
    ];
    var seenKeys = { all: true, Thu: true, Chi: true, Chung: true };
    allRules.forEach(function (r) {
      var k = String(r.Loai || 'Chung').trim() || 'Chung';
      if (!seenKeys[k]) {
        seenKeys[k] = true;
        tabs.push({ k: k, lbl: k });
      }
    });
    if (curFilter !== 'all' && !seenKeys[curFilter]) {
      curFilter = 'all';
      state.ruleFilter = 'all';
    }
    filterBar.innerHTML = tabs.map(function (t) {
      var active = curFilter === t.k;
      return '<button type="button" data-rule-filter="' + esc(t.k) + '" onclick="setRuleFilter(this.getAttribute(\'data-rule-filter\'))" class="' +
        (active ? 'px-3 py-1 rounded-full text-xs font-extrabold btn-theme shadow-sm' : 'px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition') +
        '">' + esc(t.lbl) + '</button>';
    }).join('');
  }

  const ruleBox = document.getElementById('rulesList');
  const rules = curFilter === 'all' ? allRules : allRules.filter(function (r) { return (String(r.Loai || 'Chung').trim() || 'Chung') === curFilter; });

  if (rules.length === 0) {
    ruleBox.innerHTML = '<p class="text-slate-400 text-sm italic py-4 text-center">Chưa có quy định nào trong nhóm này.</p>';
  } else {
    ruleBox.innerHTML = rules.map(function (r) {
      var loaiKey = String(r.Loai || 'Chung').trim() || 'Chung';
      var dispVal = formatRuleValueDisplay(r.GiaTri);
      var isMoney = isPureMoneyStr(r.GiaTri) && parseMoney(r.GiaTri) > 0;
      var iconCls = getRuleIcon(r);
      var badgeCls = '';
      if (dispVal) {
        if (isMoney) {
          badgeCls = loaiKey === 'Thu' ? 'bg-emerald-500 text-white shadow-sm' : (loaiKey === 'Chi' ? 'bg-rose-500 text-white shadow-sm' : 'bg-indigo-500 text-white shadow-sm');
        } else if (dispVal.toLowerCase().indexOf('miễn') !== -1 || dispVal.toLowerCase().indexOf('0 đ') !== -1) {
          badgeCls = 'bg-sky-50 text-sky-700 border border-sky-200';
        } else if (loaiKey === 'Thu') {
          badgeCls = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
        } else {
          badgeCls = 'bg-slate-100 text-slate-700 border border-slate-200';
        }
      }
      var rightBadge = dispVal
        ? '<span class="px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap ' + badgeCls + '">' + esc(dispVal) + '</span>'
        : '<button type="button" onclick="event.stopPropagation(); openRuleDetailModal(\'' + r.ID + '\')" class="px-3 py-1 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold whitespace-nowrap transition">Xem chi tiết</button>';
      var extraGroupTag = (curFilter === 'all' && loaiKey !== 'Thu' && loaiKey !== 'Chi' && loaiKey !== 'Chung')
        ? '<span class="inline-block mr-1.5 px-1.5 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200/70 text-[10px] font-extrabold align-middle">' + esc(loaiKey) + '</span>'
        : '';
      return '<div onclick="openRuleDetailModal(\'' + r.ID + '\')" class="p-3.5 rounded-2xl bg-slate-50/80 hover:bg-white border border-slate-200/80 hover:border-theme/40 hover:shadow-sm transition cursor-pointer flex items-center justify-between gap-3">' +
        '<div class="flex items-start gap-3 min-w-0 flex-1">' +
          '<div class="w-9 h-9 rounded-xl ' + iconCls + ' flex items-center justify-center shrink-0 text-sm mt-0.5"><i class="fa-solid ' + iconCls.split(' ')[0] + '"></i></div>' +
          '<div class="min-w-0 flex-1">' +
            '<h4 class="font-extrabold text-slate-800 text-sm leading-snug">' + extraGroupTag + esc(r.TieuDe) + '</h4>' +
            '<p class="text-xs text-slate-500 mt-0.5 line-clamp-2">' + esc(r.MoTa) + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="flex items-center gap-2 shrink-0">' +
          rightBadge +
          '<div class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden') + ' flex items-center gap-1.5 pl-1 border-l border-slate-200">' +
            '<button type="button" onclick="event.stopPropagation(); openRuleModal(\'' + r.ID + '\')" class="text-slate-400 hover:text-theme text-xs p-1" title="Sửa"><i class="fa-solid fa-pen"></i></button>' +
            '<button type="button" onclick="event.stopPropagation(); deleteItem(\'RULES\', \'' + r.ID + '\')" class="text-rose-400 hover:text-rose-600 text-xs p-1" title="Xóa"><i class="fa-solid fa-trash"></i></button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  }
}
function onRuleLoaiChange() {
  var sel = document.getElementById('rLoai');
  var val = sel ? sel.value : 'Chi';
  var customWrap = document.getElementById('rLoaiCustomWrap');
  var thuBox = document.getElementById('rThuQuickBox');
  if (customWrap) {
    customWrap.classList.toggle('hidden', val !== '__CUSTOM__');
    if (val === '__CUSTOM__') {
      var ci = document.getElementById('rLoaiCustom');
      if (ci) setTimeout(function () { ci.focus(); }, 50);
    }
  }
  if (thuBox) thuBox.classList.toggle('hidden', val !== 'Thu');
}
function applyRuleThuPreset(mode) {
  var valEl = document.getElementById('rGiaTri');
  var titleEl = document.getElementById('rTieuDe');
  var descEl = document.getElementById('rMoTa');
  if (!valEl) return;
  if (mode === 'fixed') {
    var defQuota = Number((state.data.settings && state.data.settings.annualQuota) || 500000);
    valEl.value = formatNumberVN(defQuota);
    if (titleEl && !titleEl.value.trim()) titleEl.value = 'Mức đóng quỹ định kỳ hàng năm';
  } else if (mode === 'yearly') {
    valEl.value = 'Theo từng năm';
    if (titleEl && !titleEl.value.trim()) titleEl.value = 'Mức đóng quỹ linh hoạt theo từng năm';
    if (descEl && !descEl.value.trim()) descEl.value = 'Mức đóng quỹ do Ban liên lạc thống nhất theo từng năm dựa trên số dư thực tế của quỹ lớp.';
  } else if (mode === 'surplus') {
    valEl.value = 'Miễn thu khi quỹ dư';
    if (titleEl && !titleEl.value.trim()) titleEl.value = 'Nguyên tắc miễn thu năm quỹ còn dư';
    if (descEl && !descEl.value.trim()) descEl.value = 'Những năm quỹ lớp còn dư đủ chi tiêu cho các hoạt động thăm hỏi và gặp mặt thì tạm miễn thu quỹ định kỳ (0 đ).';
  } else if (mode === 'voluntary') {
    valEl.value = 'Tùy tâm';
    if (titleEl && !titleEl.value.trim()) titleEl.value = 'Đóng góp tài trợ / ủng hộ tự nguyện';
    if (descEl && !descEl.value.trim()) descEl.value = 'Khuyến khích các bạn có điều kiện ủng hộ, tài trợ thêm cho quỹ lớp trên tinh thần tự nguyện, công khai minh bạch.';
  }
}
function insertYearlyQuotasToRuleDesc() {
  var descEl = document.getElementById('rMoTa');
  if (!descEl) return;
  var cfg = parseJsonSetting(state.data.settings && state.data.settings.yearlyQuotas);
  var yearsSet = {};
  Object.keys(cfg || {}).forEach(function (y) {
    var yn = Number(y);
    if (yn >= 2000 && yn <= 2100) yearsSet[yn] = true;
  });
  (state.data.transactions || []).forEach(function (t) {
    var yn = Number(t.Nam);
    if (yn >= 2000 && yn <= 2100) yearsSet[yn] = true;
  });
  var defYear = Number((state.data.settings && state.data.settings.defaultYear) || new Date().getFullYear());
  yearsSet[defYear] = true;
  var years = Object.keys(yearsSet).map(Number).sort(function (a, b) { return a - b; });
  var lines = ['Mức thu quỹ thực tế các năm:'];
  years.forEach(function (y) {
    var q = getQuotaForYear(y);
    lines.push('- Năm ' + y + ': ' + (q === 0 ? 'Miễn thu (0 đ — quỹ còn dư)' : fmtVND(q)));
  });
  var block = lines.join('\n');
  var cur = descEl.value.trim();
  descEl.value = cur ? (cur + '\n\n' + block) : block;
  toast('Đã chèn bảng mức thu các năm vào nội dung!', 'success');
}
function openRuleModal(id = '') {
  const r = id ? (state.data.rules || []).find(function (x) { return x.ID === id; }) || {} : {};
  document.getElementById('rId').value = r.ID || '';
  var loaiVal = String(r.Loai || 'Chi').trim() || 'Chi';
  var isBuiltin = BUILTIN_RULE_TYPES.indexOf(loaiVal) !== -1;
  document.getElementById('rLoai').value = isBuiltin ? loaiVal : '__CUSTOM__';
  var customInput = document.getElementById('rLoaiCustom');
  if (customInput) customInput.value = isBuiltin ? '' : loaiVal;
  document.getElementById('rTieuDe').value = r.TieuDe || '';
  var rawGiaTri = String(r.GiaTri === undefined || r.GiaTri === null ? '' : r.GiaTri).trim();
  if (!rawGiaTri || rawGiaTri === '0') {
    document.getElementById('rGiaTri').value = '';
  } else if (isPureMoneyStr(rawGiaTri)) {
    document.getElementById('rGiaTri').value = formatNumberVN(parseMoney(rawGiaTri));
  } else {
    document.getElementById('rGiaTri').value = rawGiaTri;
  }
  document.getElementById('rMoTa').value = r.MoTa || '';
  onRuleLoaiChange();
  openModal('ruleModal');
}
function saveRuleForm() {
  var selLoai = document.getElementById('rLoai').value;
  var finalLoai = selLoai;
  if (selLoai === '__CUSTOM__') {
    finalLoai = (document.getElementById('rLoaiCustom').value || '').trim();
    if (!finalLoai) return toast('Vui lòng nhập tên nhóm quy chế tùy chọn!', 'warning');
  }
  var rawGiaTri = (document.getElementById('rGiaTri').value || '').trim();
  var finalGiaTri = '0';
  if (rawGiaTri) {
    finalGiaTri = isPureMoneyStr(rawGiaTri) ? String(parseMoney(rawGiaTri)) : rawGiaTri;
  }
  const payload = {
    ID: document.getElementById('rId').value,
    Loai: finalLoai,
    TieuDe: document.getElementById('rTieuDe').value.trim(),
    GiaTri: finalGiaTri,
    MoTa: document.getElementById('rMoTa').value.trim()
  };
  if (!payload.TieuDe) return toast('Vui lòng nhập tiêu đề!', 'warning');
  callServer('saveRule', [state.treasurerPin, payload], () => closeModal('ruleModal'));
}
function openAnnModal(id = '') {
  const a = id ? (state.data.announcements || []).find(x => x.ID === id) : null;
  document.getElementById('aId').value = a ? a.ID : '';
  document.getElementById('aTieuDe').value = a ? (a.TieuDe || '') : '';
  document.getElementById('aNoiDung').value = a ? (a.NoiDung || '') : '';
  if (document.getElementById('aNguoiDang')) document.getElementById('aNguoiDang').value = a ? (a.NguoiDang || 'Ban liên lạc 9B') : 'Ban liên lạc 9B';
  if (document.getElementById('aGhim')) document.getElementById('aGhim').checked = a ? (String(a.Ghim) === 'true') : true;
  openModal('annModal');
}
function saveAnnForm() {
  const existingId = document.getElementById('aId').value;
  const existingObj = existingId ? (state.data.announcements || []).find(x => x.ID === existingId) : null;
  const payload = {
    ID: existingId || '',
    Ngay: existingObj ? existingObj.Ngay : undefined,
    TieuDe: document.getElementById('aTieuDe').value.trim(),
    NoiDung: document.getElementById('aNoiDung').value.trim(),
    NguoiDang: document.getElementById('aNguoiDang').value.trim(),
    Ghim: document.getElementById('aGhim').checked
  };
  if (!payload.TieuDe) return toast('Vui lòng nhập tiêu đề thông báo!', 'warning');
  callServer('saveAnnouncement', [state.treasurerPin, payload], () => closeModal('annModal'));
}

// ========================================================================
// 7. CÀI ĐẶT, PHÂN QUYỀN, LOGO, MÀU SẮC & XUẤT FILE
// ========================================================================
function getLockedYearsSet() {
  var s = (state.data && state.data.settings) ? state.data.settings : {};
  var out = {};
  try {
    var arr = JSON.parse(s.lockedYears || '[]');
    if (Array.isArray(arr)) arr.forEach(function (y) {
      var ys = String(y || '').trim();
      if (/^\d{4}$/.test(ys)) out[ys] = true;
    });
  } catch (e) {}
  return out;
}
function isYearLocked(yr) {
  return Boolean(getLockedYearsSet()[String(yr || '').trim()]);
}
function renderLockedYearsSettings() {
  var box = document.getElementById('lockedYearsGrid');
  if (!box) return;
  var ySet = {};
  var curY = new Date().getFullYear();
  for (var y = 2018; y <= curY; y++) ySet[String(y)] = true;
  ((state.data && state.data.transactions) ? state.data.transactions : []).forEach(function (t) {
    var ty = getTxYearStr(t);
    if (/^\d{4}$/.test(ty)) ySet[ty] = true;
  });
  var years = Object.keys(ySet).sort(function (a, b) { return Number(a) - Number(b); });
  var locked = getLockedYearsSet();
  box.innerHTML = years.map(function (yr) {
    var isL = Boolean(locked[yr]);
    var cls = isL
      ? 'px-3 py-1.5 rounded-xl text-xs font-extrabold bg-amber-600 text-white border border-amber-700 shadow-sm hover:bg-amber-700 transition flex items-center gap-1.5'
      : 'px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition flex items-center gap-1.5';
    return '<button type="button" onclick="toggleLockedYear(\'' + yr + '\')" class="' + cls + '">' +
      '<i class="fa-solid ' + (isL ? 'fa-lock' : 'fa-lock-open') + '"></i>' +
      '<span>' + yr + (isL ? ' (Đã khóa)' : '') + '</span>' +
    '</button>';
  }).join('');
}
function toggleLockedYear(yr) {
  if (!state.isTreasurer) return toast('Chỉ Thủ quỹ mới có quyền khóa/mở sổ!', 'warning');
  var locked = getLockedYearsSet();
  var willLock = !locked[yr];
  if (willLock) locked[yr] = true;
  else delete locked[yr];
  var arr = Object.keys(locked).sort();
  var jsonStr = JSON.stringify(arr);
  callServer('saveSettings', [state.treasurerPin, { lockedYears: jsonStr }], function () {
    state.data.settings.lockedYears = jsonStr;
    renderLockedYearsSettings();
    renderAll();
    toast(willLock ? ('🔒 Đã khóa sổ năm ' + yr + '!') : ('🔓 Đã mở khóa sổ năm ' + yr + '!'), 'success');
  });
}

function initSettingsUI() {
  const s = state.data.settings;
  const className = s.className || 'Lớp 9B';
  const cohort = s.cohort || '1999 - 2023';
  const color = safeGetStorage('9b_theme_color') || s.themeColor || '#0f766e';
  document.getElementById('brandClassName').textContent = className;
  document.getElementById('mobileClassName').textContent = (String(className).toLowerCase().indexOf('sổ quỹ') === 0 ? className : ('Sổ Quỹ ' + className));
  document.getElementById('brandCohort').textContent = 'Niên khóa ' + cohort;
  document.getElementById('mobileCohort').textContent = cohort;
  document.getElementById('setClassName').value = className;
  document.getElementById('setCohort').value = cohort;
  const slogan = s.classSlogan || 'Minh bạch tài chính, gắn kết tình bạn 9B (1999 - 2023)';
  if (document.getElementById('setClassSlogan')) document.getElementById('setClassSlogan').value = slogan;
  applySloganUI(slogan);
  document.getElementById('setDefaultYear').value = s.defaultYear || new Date().getFullYear();
  document.getElementById('setAnnualQuota').value = formatNumberVN(s.annualQuota || 500000);
  document.getElementById('bulkPayAmount').value = formatNumberVN(s.annualQuota || 500000);

  // Bank QR settings
  document.getElementById('setBankCode').value = s.bankCode || 'MB';
  document.getElementById('setBankAccount').value = s.bankAccount || '';
  document.getElementById('setBankOwner').value = s.bankOwner || '';
  document.getElementById('setBankNote').value = s.bankTransferNote || 'NOP QUY LOP 9B';
  renderBankQrCards();

  // Permission checkboxes
  var gateCb = document.getElementById('permRequirePhoneGate');
  if (gateCb) gateCb.checked = s.requirePhoneGate !== 'false';
  var gate2faCb = document.getElementById('permRequireMember2FA');
  if (gate2faCb) gate2faCb.checked = s.requireMember2FA !== 'false';
  document.getElementById('permViewTx').checked = s.permViewTx !== 'false';
  document.getElementById('permViewContact').checked = s.publicContactOpen === 'true';
  document.getElementById('permUseSplitter').checked = s.permUseSplitter !== 'false';
  document.getElementById('permAllowExport').checked = s.permAllowExport !== 'false';
  var bllEl = document.getElementById('setBllEmails');
  if (bllEl) bllEl.value = s.bllEmails || '';
  var sepEl = document.getElementById('setSepayToken');
  if (sepEl) sepEl.value = s.sepayWebhookSecret || '';
  var sepUrlEl = document.getElementById('setSepayWebhookUrl');
  if (sepUrlEl) sepUrlEl.value = s.sepayWebhookUrl || '';
  renderSepayLastSyncBox_();
  initReconSettingsUI_(s);
  var daysEl = document.getElementById('setReminderDays');
  if (daysEl) daysEl.value = s.reminderDaysBefore || '3';
  var remBadge = document.getElementById('reminderStatusBadge');
  if (remBadge) {
    if (state.data.reminderActive) {
      remBadge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700';
      remBadge.textContent = 'Đang bật (7:00 sáng hàng ngày)';
    } else {
      remBadge.className = 'px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600';
      remBadge.textContent = 'Đang tắt';
    }
  }
  if (safeGetStorage('9b_theme_style') === 'classic') { applyThemeColor(color, false, false); } else { applyHeritageTheme(false); }
  if (s.logoDataUrl) setLogoSrc(s.logoDataUrl);
  setLogoShape(s.logoShape || 'circle');
  updateLogoZoom(s.logoZoom || 100);
  renderLockedYearsSettings();
}
function applySloganUI(sloganText) {
  const txt = (sloganText || '').trim() || 'Minh bạch tài chính, gắn kết tình bạn 9B (1999 - 2023)';
  TAB_TITLES.dashboard[1] = txt;
  const sb = document.getElementById('brandSlogan');
  if (sb) { sb.textContent = txt; sb.title = txt; }
  if (state.activeTab === 'dashboard') {
    const sub = document.getElementById('pageSubtitle');
    if (sub) sub.textContent = txt;
    const mSub = document.getElementById('mobilePageSubtitle');
    if (mSub) mSub.textContent = txt;
  }
}
function isHeritageThemeActive() {
  return document.body && document.body.classList.contains('theme-trongdong');
}
function applyHeritageTheme(saveLocal) {
  if (saveLocal === undefined) saveLocal = true;
  document.body.classList.add('theme-trongdong');
  var hex = '#9a742b';
  document.documentElement.style.setProperty('--primary', hex);
  document.documentElement.style.setProperty('--primary-dark', '#7a5819');
  document.documentElement.style.setProperty('--primary-soft', 'rgba(154, 116, 43, 0.11)');
  document.documentElement.style.setProperty('--primary-light', 'rgba(154, 116, 43, 0.22)');
  var inp = document.getElementById('setThemeColor');
  if (inp) inp.value = hex;
  if (saveLocal) {
    safeSetStorage('9b_theme_style', 'trongdong');
    safeSetStorage('9b_theme_color', hex);
  }
  if (state.data && state.data.members && state.data.members.length > 0 && state.activeTab === 'members') {
    renderMembers();
  }
}
function applyThemeColor(hex, saveLocal = true, keepHeritage = false) {
  if (!keepHeritage && document.body) {
    document.body.classList.remove('theme-trongdong');
    if (saveLocal) safeSetStorage('9b_theme_style', 'classic');
  }
  document.documentElement.style.setProperty('--primary', hex);
  document.documentElement.style.setProperty('--primary-dark', shadeColor(hex, -15));
  document.documentElement.style.setProperty('--primary-soft', hexToRgba(hex, 0.08));
  document.documentElement.style.setProperty('--primary-light', hexToRgba(hex, 0.2));
  var inp = document.getElementById('setThemeColor');
  if (inp) inp.value = hex;
  if (saveLocal) safeSetStorage('9b_theme_color', hex);
  if (state.data && state.data.members && state.data.members.length > 0 && state.activeTab === 'members') {
    renderMembers();
  }
}
function compressUnderLimit(file, maxDim, maxChars, callback) {
  var reader = new FileReader();
  reader.onload = function (ev) {
    var img = new Image();
    img.onload = function () {
      var dim = maxDim;
      var quality = 0.86;
      var out = '';
      for (var step = 0; step < 6; step++) {
        var w = img.width, h = img.height;
        if (w > dim || h > dim) {
          if (w >= h) { h = Math.round(h * dim / w); w = dim; }
          else { w = Math.round(w * dim / h); h = dim; }
        }
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        out = canvas.toDataURL('image/jpeg', quality);
        if (out.length <= maxChars) break;
        quality = Math.max(0.45, quality - 0.12);
        dim = Math.round(dim * 0.8);
      }
      callback(out);
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}
function handleLogoUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  compressUnderLimit(file, 260, 42000, function (compressedUrl) {
    setLogoSrc(compressedUrl);
    state.data.settings.logoDataUrl = compressedUrl;
    toast('Đã nén gọn Logo sắc nét! Hãy bấm "Lưu cấu hình" để lưu lại.', 'success');
  });
}
function setLogoSrc(url) {
  ['sidebarLogoImg', 'mobileLogoImg', 'logoPreviewImg'].forEach(id => {
    const img = document.getElementById(id);
    img.src = url;
    img.classList.remove('hidden');
  });
  ['sidebarLogoIcon', 'mobileLogoIcon', 'logoPreviewIcon'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
}
function setLogoShape(shape) {
  state.data.settings.logoShape = shape;
  ['sidebarLogoWrap', 'mobileLogoWrap', 'logoPreviewFrame'].forEach(id => {
    const el = document.getElementById(id);
    el.classList.toggle('rounded-full', shape === 'circle');
    el.classList.toggle('rounded-2xl', shape !== 'circle');
  });
}
function updateLogoZoom(val) {
  state.data.settings.logoZoom = val;
  document.getElementById('setLogoZoom').value = val;
  document.getElementById('logoZoomVal').textContent = val;
  const scale = Number(val) / 100;
  ['sidebarLogoImg', 'mobileLogoImg', 'logoPreviewImg'].forEach(id => {
    document.getElementById(id).style.transform = "scale(" + scale + ")";
  });
}
function saveClassSettings() {
  const bankCode = document.getElementById('setBankCode').value;
  const payload = {
    className: document.getElementById('setClassName').value.trim(),
    cohort: document.getElementById('setCohort').value.trim(),
    classSlogan: (document.getElementById('setClassSlogan') ? document.getElementById('setClassSlogan').value.trim() : ''),
    defaultYear: document.getElementById('setDefaultYear').value.trim(),
    annualQuota: parseMoney(document.getElementById('setAnnualQuota').value),
    themeColor: document.getElementById('setThemeColor').value,
    logoDataUrl: state.data.settings.logoDataUrl || '',
    logoShape: state.data.settings.logoShape || 'circle',
    logoZoom: state.data.settings.logoZoom || '100',
    bankCode: bankCode,
    bankName: BANK_NAMES[bankCode] || bankCode,
    bankAccount: document.getElementById('setBankAccount').value.trim(),
    bankOwner: document.getElementById('setBankOwner').value.trim().toUpperCase(),
    bankTransferNote: document.getElementById('setBankNote').value.trim(),
    customQrDataUrl: state.data.settings.customQrDataUrl || '',
    requirePhoneGate: String(document.getElementById('permRequirePhoneGate') ? document.getElementById('permRequirePhoneGate').checked : true),
    requireMember2FA: String(document.getElementById('permRequireMember2FA') ? document.getElementById('permRequireMember2FA').checked : true),
    permViewTx: String(document.getElementById('permViewTx').checked),
    publicContactOpen: String(document.getElementById('permViewContact').checked),
    permViewContact: String(document.getElementById('permViewContact').checked),
    permUseSplitter: String(document.getElementById('permUseSplitter').checked),
    permAllowExport: document.getElementById('permAllowExport').checked ? 'true' : 'false',
    bllEmails: (document.getElementById('setBllEmails') ? document.getElementById('setBllEmails').value.trim() : ''),
    reminderDaysBefore: (document.getElementById('setReminderDays') ? document.getElementById('setReminderDays').value : '3')
  };
  callServer('saveSettings', [state.treasurerPin, payload]);
}

// ========================================================================
// BẢO MẬT DANH BẠ LỚP v7.8 (MÃ XEM DANH BẠ RIÊNG CHO THÀNH VIÊN)
// ========================================================================
function openMemberCodeModal() {
  var inp = document.getElementById('memberCodeInput');
  if (inp) inp.value = '';
  openModal('memberCodeModal');
  setTimeout(function () { if (inp) inp.focus(); }, 100);
}

function submitMemberAccessCode() {
  var inp = document.getElementById('memberCodeInput');
  var code = inp ? inp.value.trim() : '';
  if (!code) return toast('Vui lòng nhập Mã xem danh bạ lớp!', 'warning');
  showSavingPill('Đang xác thực mã danh bạ...');
  google.script.run.withSuccessHandler(function (res) {
    hideSavingPill();
    if (res && res.success) {
      state.memberAccessCode = code;
      state.hasMemberAccess = true;
      try { sessionStorage.setItem('quy9b_mcode', code); } catch (e) {}
      closeModal('memberCodeModal');
      toast(res.message || 'Đã mở khóa Danh bạ lớp!', 'success');
      loadData(false, true);
    } else {
      toast((res && res.error) ? res.error : 'Mã xem danh bạ không chính xác!', 'error');
    }
  }).withFailureHandler(function (err) {
    hideSavingPill();
    toast('Lỗi: ' + (err && err.message ? err.message : String(err)), 'error');
  }).verifyMemberAccessCode(code);
}

function lockMemberAccessCode() {
  state.memberAccessCode = '';
  state.hasMemberAccess = false;
  try { sessionStorage.removeItem('quy9b_mcode'); } catch (e) {}
  toast('Đã khóa lại thông tin danh bạ!', 'info');
  loadData(false, true);
}

function submitChangeMemberCode() {
  var inp = document.getElementById('newMemberCodeInput');
  var newCode = inp ? inp.value.trim() : '';
  if (newCode.length < 4) return toast('Mã xem danh bạ mới phải từ 4 ký tự trở lên!', 'warning');
  callServer('changeMemberAccessCode', [state.treasurerPin, newCode], function () {
    if (inp) inp.value = '';
  });
}

function fetchSepayToken(regen) {
  if (!state.isTreasurer) return toast('Chỉ Thủ quỹ mới xem được mã Webhook!', 'warning');
  var doFetch = function () {
    var fn = regen ? 'regenerateSepayToken' : 'getSepayWebhookToken';
    showLoading(regen ? 'Đang tạo mã bảo mật mới...' : 'Đang lấy mã Webhook...');
    google.script.run.withSuccessHandler(function (res) {
      hideLoading();
      if (res && res.success && res.data && res.data.token) {
        var el = document.getElementById('setSepayToken');
        if (el) el.value = res.data.token;
        var urlEl = document.getElementById('setSepayWebhookUrl');
        if (urlEl && res.data.webhookUrl) urlEl.value = res.data.webhookUrl;
        if (state.data && state.data.settings) {
          state.data.settings.sepayWebhookSecret = res.data.token;
          if (res.data.webhookUrl) state.data.settings.sepayWebhookUrl = res.data.webhookUrl;
        }
        renderSepayLastSyncBox_();
        toast(res.message || 'Đã tải mã & Link Webhook SePay!', 'success');
      } else {
        toast((res && res.error) ? res.error : 'Không lấy được mã Webhook!', 'error');
      }
    }).withFailureHandler(function (err) {
      hideLoading();
      toast('Lỗi: ' + (err && err.message ? err.message : String(err)), 'error');
    })[fn](state.treasurerPin);
  };
  if (regen) {
    openConfirmModal('Tạo mã Webhook mới sẽ làm link cũ trên SePay ngừng hoạt động cho tới khi bạn cập nhật lại link mới. Tiếp tục?', doFetch);
    return;
  }
  doFetch();
}
const liveSyncState = {
  initialized: false,
  txIds: new Set(),
  pendingIds: new Set(),
  timer: null,
  inFlight: false,
  lastPollAt: 0
};

function isAutoPollEnabled_() {
  return safeGetStorage('9b_auto_poll') !== '0';
}

function isAutoPollSoundEnabled_() {
  return safeGetStorage('9b_auto_poll_sound') !== '0';
}

function syncAutoPollCheckboxes_() {
  var c1 = document.getElementById('setAutoPollLive');
  var c2 = document.getElementById('setAutoPollSound');
  if (c1) c1.checked = isAutoPollEnabled_();
  if (c2) c2.checked = isAutoPollSoundEnabled_();
}

function toggleAutoPollPrefs() {
  var c1 = document.getElementById('setAutoPollLive');
  var c2 = document.getElementById('setAutoPollSound');
  if (c1) safeSetStorage('9b_auto_poll', c1.checked ? '1' : '0');
  if (c2) safeSetStorage('9b_auto_poll_sound', c2.checked ? '1' : '0');
  if (c1 && c1.checked) {
    toast('Đã bật tự động báo tiền vào mỗi 30 giây!', 'success');
  } else if (c1) {
    toast('Đã tạm tắt tự động kiểm tra ngầm.', 'info');
  }
}

function playFundChime_() {
  if (!isAutoPollSoundEnabled_()) return;
  try {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    var ctx = new AudioCtx();
    var now = ctx.currentTime;
    [880, 1174.66].forEach(function(freq, idx) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.3);
    });
    setTimeout(function() { try { ctx.close(); } catch (e) {} }, 900);
  } catch (e) {}
}

function testLiveFundToast() {
  playFundChime_();
  toast('+200.000 đ tiền vào quỹ (TPBank) • Nguyễn Văn A (TV005) — Quỹ định kỳ 2026', 'success', 7000);
}

function processLiveFundNotifications_(data, isSilentPoll) {
  if (!data) return;
  syncAutoPollCheckboxes_();
  var txs = Array.isArray(data.transactions) ? data.transactions : [];
  var pends = Array.isArray(data.pendingTransfers) ? data.pendingTransfers : [];

  if (!liveSyncState.initialized) {
    txs.forEach(function(t) { if (t && t.ID) liveSyncState.txIds.add(String(t.ID)); });
    pends.forEach(function(p) { if (p && p.ID) liveSyncState.pendingIds.add(String(p.ID)); });
    liveSyncState.initialized = true;
    return;
  }

  var newTxs = [];
  var newPends = [];
  txs.forEach(function(t) {
    if (!t || !t.ID) return;
    var id = String(t.ID);
    if (!liveSyncState.txIds.has(id)) {
      liveSyncState.txIds.add(id);
      if (isSilentPoll && String(t.Loai || '') === 'Thu') newTxs.push(t);
    }
  });
  pends.forEach(function(p) {
    if (!p || !p.ID) return;
    var id = String(p.ID);
    if (!liveSyncState.pendingIds.has(id)) {
      liveSyncState.pendingIds.add(id);
      if (isSilentPoll && String(p.TrangThai || '') === 'Chờ duyệt') newPends.push(p);
    }
  });

  if (!isSilentPoll || (newTxs.length === 0 && newPends.length === 0)) return;

  playFundChime_();
  newTxs.slice(0, 3).forEach(function(t) {
    var amt = (Number(t.SoTien) || 0).toLocaleString('vi-VN') + ' đ';
    var who = (t.TenThanhVien || 'Thành viên') + (t.ThanhVienID ? (' (' + t.ThanhVienID + ')') : '');
    var cat = (t.HangMuc || 'Quỹ định kỳ') + (t.Nam ? (' ' + t.Nam) : '');
    toast('+' + amt + ' tiền vào quỹ • ' + who + ' — ' + cat, 'success', 8500);
  });
  newPends.slice(0, 2).forEach(function(p) {
    var amt = (Number(p.SoTien) || 0).toLocaleString('vi-VN') + ' đ';
    var note = String(p.NoiDung || '').replace(/^\[SePay #[^\]]+\]\s*/, '').slice(0, 55);
    toast('+' + amt + ' tiền vào chưa rõ người gửi • ' + (note || 'Vào Ghi nộp quỹ & Thu chi để xác nhận'), 'warning', 8500);
  });
}

function pollLatestFund_() {
  if (!isAutoPollEnabled_()) return;
  if (document.hidden || liveSyncState.inFlight) return;
  var gateEl = document.getElementById('phoneGateOverlay');
  if (gateEl && !gateEl.classList.contains('hidden')) return;
  if (typeof google === 'undefined' || !google.script || !google.script.run) return;
  liveSyncState.inFlight = true;
  liveSyncState.lastPollAt = Date.now();
  const pollEpoch = state.authEpoch || 0;
  const pollPin = state.treasurerPin || '';
  google.script.run.withSuccessHandler(function(res) {
    liveSyncState.inFlight = false;
    if (res && res.success && !res.gateLocked) {
      applyLoadedData(res, false, { silentPoll: true, authEpoch: pollEpoch, pinSent: pollPin });
    }
  }).withFailureHandler(function() {
    liveSyncState.inFlight = false;
  }).getInitialData(false, pollPin, state.memberAccessCode || '', state.gatePhone || '', state.gate2FA || '');
}

function initAutoPollLive_() {
  syncAutoPollCheckboxes_();
  if (liveSyncState.timer) clearInterval(liveSyncState.timer);
  liveSyncState.timer = setInterval(pollLatestFund_, 60000);
  if (!window._quylop9bVisBound) {
    window._quylop9bVisBound = true;
    document.addEventListener('visibilitychange', function() {
      if (!document.hidden && Date.now() - liveSyncState.lastPollAt >= 45000) {
        pollLatestFund_();
      }
    });
  }
}

function renderSepayLastSyncBox_() {
  var box = document.getElementById('sepayLastSyncBox');
  if (!box) return;
  var logs = (state.data && Array.isArray(state.data.auditLogs)) ? state.data.auditLogs : [];
  var lastSepay = state.auditLastSepay || logs.find(function (l) { return String(l.HanhDong || '').indexOf('SEPAY') !== -1; });
  if (lastSepay) {
    box.innerHTML = '<span class="inline-flex items-center gap-1.5 font-bold text-emerald-700"><i class="fa-solid fa-circle-check"></i> Lần nhận SePay gần nhất:</span> <b>' + esc(lastSepay.ThoiGian || '') + '</b> — ' + esc(lastSepay.MoTa || '');
  } else {
    box.innerHTML = '<span class="inline-flex items-center gap-1.5 font-semibold text-slate-500"><i class="fa-regular fa-clock"></i> Chưa ghi nhận giao dịch tự động nào từ SePay trên Nhật ký.</span>';
  }
}
function copySepayToken() {
  var el = document.getElementById('setSepayToken');
  var val = el ? el.value.trim() : '';
  if (!val) return toast('Hãy bấm "Lấy / Xem mã" trước!', 'warning');
  copyTextValue(val, 'Đã sao chép mã Token Webhook!');
}
function copySepayWebhookUrl() {
  var el = document.getElementById('setSepayWebhookUrl');
  var val = el ? el.value.trim() : '';
  if (!val) return toast('Hãy bấm "Lấy / Xem mã" trước để lấy Link Webhook đầy đủ!', 'warning');
  copyTextValue(val, 'Đã sao chép Link Webhook đầy đủ — dán thẳng vào SePay nhé!');
}
function submitChangePin() {
  const oldPin = document.getElementById('oldPinInput').value.trim();
  const newPin = document.getElementById('newPinInput').value.trim();
  if (!oldPin || newPin.length < 6 || newPin.length > 32) return toast('PIN mới phải từ 6 đến 32 ký tự!', 'warning');
  showLoading('Đang cập nhật mã PIN...');
  google.script.run.withSuccessHandler(res => {
    hideLoading();
    if (res.success) {
      state.authEpoch = (state.authEpoch || 0) + 1;
      state.treasurerPin = newPin;
      document.getElementById('oldPinInput').value = '';
      document.getElementById('newPinInput').value = '';
      toast(res.message, 'success');
    } else {
      toast(res.error, 'error');
    }
  }).withFailureHandler(err => {
    hideLoading();
    toast(err.message, 'error');
  }).changeTreasurerPin(oldPin, newPin);
}
function exportToExcel() {
  ensureLib('https://cdn.sheetjs.com/xlsx-0.20.2/package/xlsx.full.min.js', 'XLSX', function () {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.data.transactions), 'ThuChi');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.data.members), 'ThanhVien');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.data.events), 'HieuHy');
    XLSX.writeFile(wb, "So_Quy_Lop_9B_" + state.selectedYear + ".xlsx");
    toast('Đã tải xuống file Excel!', 'success');
  });
}
function exportDashboardPNG() {
  switchTab('dashboard');
  ensureLib('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'html2canvas', function () {
    setTimeout(function () {
      showLoading('Đang tạo ảnh PNG sắc nét...');
      html2canvas(document.getElementById('dashboardCaptureArea'), {
      scale: 2,
      backgroundColor: '#f4f7fb'
    }).then(canvas => {
      hideLoading();
      const link = document.createElement('a');
      link.download = "Bao_Cao_Quy_Lop_9B_" + state.selectedYear + ".png";
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast('Đã xuất ảnh PNG gửi Zalo/Facebook!', 'success');
    }).catch(err => {
      hideLoading();
      toast('Lỗi xuất ảnh: ' + err.message, 'error');
    });
    }, 300);
  });
}

// ========================================================================
// 8. NHẬP LIỆU DATA HÀNG LOẠT (THỦ QUỸ)
// ========================================================================
function onBulkPayYearChange() {
  var yrEl = document.getElementById('bulkPayYear');
  var amtEl = document.getElementById('bulkPayAmount');
  var y = yrEl ? String(yrEl.value || '').trim() : '';
  if (/^\d{4}$/.test(y)) {
    if (amtEl) amtEl.value = formatNumberVN(getQuotaForYear(y));
    renderBulkChecklist();
  }
}
function renderBulkChecklist() {
  const box = document.getElementById('bulkMemberChecklist');
  const yrEl = document.getElementById('bulkPayYear');
  const yrVal = (yrEl && /^\d{4}$/.test(String(yrEl.value || '').trim())) ? String(yrEl.value).trim() : String(state.selectedYear);
  const quota = getQuotaForYear(yrVal);
  const paidMap = getPaidByMemberInYear(yrVal);
  let paidCount = 0;
  const totalCount = state.data.members.length;
  box.innerHTML = state.data.members.map(m => {
    const isPaid = (paidMap[m.ID] || 0) >= quota;
    if (isPaid) paidCount++;
    return "\n          <label class=\"flex items-center justify-between p-2.5 rounded-xl border " + (isPaid ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50 border-slate-200') + " cursor-pointer text-xs\">\n            <span class=\"flex items-center gap-2 font-bold text-slate-700\">\n              <input type=\"checkbox\" class=\"bulk-pay-chk w-4 h-4 accent-[var(--primary)]\" value=\"" + m.ID + "\" " + (isPaid ? 'disabled' : '') + ">\n              " + esc(m.HoTen) + "\n            </span>\n            <span class=\"text-[11px] font-bold " + (isPaid ? 'text-emerald-600' : 'text-slate-400') + "\">" + (isPaid ? 'Đã đóng đủ' : 'Chưa đủ') + "</span>\n          </label>\n        ";
  }).join('');
  const badge = document.getElementById('bulkPaidCountBadge');
  if (badge) {
    const remCount = Math.max(0, totalCount - paidCount);
    badge.innerHTML = '<i class="fa-solid fa-circle-check"></i><span>Đã đủ: ' + paidCount + '/' + totalCount + (remCount > 0 ? ' • Thiếu: ' + remCount : ' (100%)') + '</span>';
  }
}
function submitBulkMarkPaid() {
  const ids = Array.from(document.querySelectorAll('.bulk-pay-chk:checked')).map(c => c.value);
  if (ids.length === 0) return toast('Chưa chọn thành viên nào!', 'warning');
  const year = document.getElementById('bulkPayYear').value || state.selectedYear;
  const amt = parseMoney(document.getElementById('bulkPayAmount').value);
  callServer('bulkMarkPaid', [state.treasurerPin, ids, year, amt, todayISO(), 'Thủ quỹ']);
}
function initBulkGrid() {
  const tbody = document.getElementById('bulkGridBody');
  if (tbody.children.length === 0) {
    for (let i = 0; i < 3; i++) addBulkGridRow();
  }
}
function addBulkGridRow() {
  const tbody = document.getElementById('bulkGridBody');
  const tr = document.createElement('tr');
  const memOpts = '<option value="">-- Không --</option>' + state.data.members.map(m => "<option value=\"" + m.ID + "\">" + esc(m.HoTen) + "</option>").join('');
  tr.innerHTML = "\n        <td class=\"p-1.5\"><input type=\"date\" value=\"" + todayISO() + "\" class=\"bg-date px-2 py-1.5 rounded-lg border border-slate-200 w-32\"></td>\n        <td class=\"p-1.5\"><select class=\"bg-type px-2 py-1.5 rounded-lg border border-slate-200 font-bold\"><option value=\"Thu\">Thu</option><option value=\"Chi\">Chi</option></select></td>\n        <td class=\"p-1.5\"><input type=\"text\" value=\"Quỹ định kỳ\" class=\"bg-cat px-2 py-1.5 rounded-lg border border-slate-200 w-32\"></td>\n        <td class=\"p-1.5\"><select class=\"bg-mem px-2 py-1.5 rounded-lg border border-slate-200 w-36\">" + memOpts + "</select></td>\n        <td class=\"p-1.5\"><input type=\"text\" oninput=\"formatMoneyInput(this)\" placeholder=\"500.000\" class=\"bg-amt px-2 py-1.5 rounded-lg border border-slate-200 w-28 font-bold text-right\"></td>\n        <td class=\"p-1.5\"><input type=\"text\" placeholder=\"Ghi chú\" class=\"bg-note px-2 py-1.5 rounded-lg border border-slate-200 w-40\"></td>\n        <td class=\"p-1.5\"><button onclick=\"this.closest('tr').remove()\" class=\"text-rose-400 hover:text-rose-600\"><i class=\"fa-solid fa-xmark\"></i></button></td>\n      ";
  tbody.appendChild(tr);
}
function submitBulkGrid() {
  const rows = Array.from(document.querySelectorAll('#bulkGridBody tr'));
  const txList = [];
  rows.forEach(tr => {
    const amt = parseMoney(tr.querySelector('.bg-amt').value);
    if (amt <= 0) return;
    const memId = tr.querySelector('.bg-mem').value;
    const mem = state.data.members.find(m => m.ID === memId);
    txList.push({
      Ngay: tr.querySelector('.bg-date').value,
      Loai: tr.querySelector('.bg-type').value,
      HangMuc: tr.querySelector('.bg-cat').value,
      ThanhVienID: memId,
      TenThanhVien: mem ? mem.HoTen : '',
      SoTien: amt,
      GhiChu: tr.querySelector('.bg-note').value
    });
  });
  if (txList.length === 0) return toast('Chưa có dòng nào nhập số tiền hợp lệ!', 'warning');
  callServer('bulkSaveTransactions', [state.treasurerPin, txList, true], () => {
    document.getElementById('bulkGridBody').innerHTML = '';
    initBulkGrid();
  });
}
function processPastedData() {
  const raw = document.getElementById('pasteRawBox').value.trim();
  if (!raw) return toast('Vui lòng dán dữ liệu từ Excel trước!', 'warning');
  const mode = document.getElementById('pasteMode').value;
  const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');
  if (mode === 'tx') {
    const txList = lines.map(line => {
      const cols = line.split('\t');
      return {
        Ngay: cols[0] ? cols[0].trim() : todayISO(),
        Loai: cols[1] ? cols[1].trim() : 'Thu',
        HangMuc: cols[2] ? cols[2].trim() : 'Quỹ định kỳ',
        TenThanhVien: cols[3] ? cols[3].trim() : '',
        SoTien: parseMoney(cols[4] || '0'),
        GhiChu: cols[5] ? cols[5].trim() : ''
      };
    }).filter(t => t.SoTien > 0);
    if (txList.length === 0) return toast('Không nhận diện được giao dịch hợp lệ!', 'error');
    callServer('bulkSaveTransactions', [state.treasurerPin, txList, true], () => {
      document.getElementById('pasteRawBox').value = '';
    });
  } else {
    const memList = lines.map(line => {
      const cols = line.split('\t');
      return {
        HoTen: cols[0] ? cols[0].trim() : '',
        BietDanh: cols[1] ? cols[1].trim() : '',
        SDT: cols[2] ? cols[2].trim() : '',
        GiaDinh: cols[3] ? cols[3].trim() : 'Độc thân',
        NgaySinh: cols[4] ? cols[4].trim() : '',
        DiaChi: cols[5] ? cols[5].trim() : ''
      };
    }).filter(m => m.HoTen);
    if (memList.length === 0) return toast('Không nhận diện được thành viên hợp lệ!', 'error');
    callServer('bulkSaveMembers', [state.treasurerPin, memList, true], () => {
      document.getElementById('pasteRawBox').value = '';
    });
  }
}

// ========================================================================
// TIỆN ÍCH CHUNG, ĐỌC SỐ TIỀN TIẾNG VIỆT & SERVER WRAPPER
// ========================================================================
function deleteItem(sheetKey, id) {
  openConfirmModal('Bạn có chắc chắn muốn xóa bản ghi này không?', function () {
    callServer('deleteRecord', [state.treasurerPin, sheetKey, id]);
  });
}
function showSavingPill(txt) {
  var pill = document.getElementById('savingPill');
  var lbl = document.getElementById('savingPillText');
  if (lbl) lbl.textContent = txt || 'Đang lưu nhanh...';
  if (pill) {
    pill.classList.remove('hidden');
    pill.classList.add('flex');
  }
}

function hideSavingPill() {
  var pill = document.getElementById('savingPill');
  if (pill) {
    pill.classList.add('hidden');
    pill.classList.remove('flex');
  }
}

function upsertLocalItem(arr, rec) {
  if (!arr || !rec || !rec.ID) return false;
  var idx = arr.findIndex(function (x) { return String(x.ID) === String(rec.ID); });
  if (idx >= 0) arr[idx] = rec;
  else arr.unshift(rec);
  return true;
}

function applyLocalPatchAfterSave(fnName, args, res) {
  if (!state.data || !res || !res.success) return false;
  var d = res.data || {};
  if (fnName === 'saveTransaction' && d.record) {
    upsertLocalItem(state.data.transactions, d.record);
    renderAll();
    return true;
  }
  if (fnName === 'saveSmartGroupIncome' && Array.isArray(d.records) && d.records.length > 0) {
    d.records.forEach(function (rec) { upsertLocalItem(state.data.transactions, rec); });
    renderAll();
    return true;
  }
  if (fnName === 'saveMember' && d.record) {
    upsertLocalItem(state.data.members, d.record);
    renderAll();
    return true;
  }
  if (fnName === 'saveRule' && d.record) {
    upsertLocalItem(state.data.rules, d.record);
    renderAll();
    return true;
  }
  if (fnName === 'saveAnnouncement' && d.record) {
    upsertLocalItem(state.data.announcements, d.record);
    renderAll();
    return true;
  }
  if (fnName === 'bulkDeleteTransactions' && Array.isArray(d.deletedIds)) {
    var delSet = {};
    d.deletedIds.forEach(function (id) { delSet[String(id)] = true; });
    state.data.transactions = (state.data.transactions || []).filter(function (t) { return !delSet[String(t.ID)]; });
    state.selectedTxIds = {};
    renderAll();
    return true;
  }
  if (fnName === 'deleteRecord' && args && args.length >= 3) {
    var sheetKey = args[1];
    var recId = String(args[2]);
    var keyMap = {
      TRANSACTIONS: 'transactions',
      MEMBERS: 'members',
      EVENTS: 'events',
      RULES: 'rules',
      ANNOUNCEMENTS: 'announcements',
      BILL_SPLITS: 'billSplits',
      MEETINGS: 'meetings'
    };
    var prop = keyMap[sheetKey];
    if (prop && Array.isArray(state.data[prop])) {
      state.data[prop] = state.data[prop].filter(function (x) { return String(x.ID) !== recId; });
      if ((sheetKey === 'BILL_SPLITS' || sheetKey === 'EVENTS') && Array.isArray(state.data.transactions)) {
        var linkedTag = (sheetKey === 'EVENTS' ? 'Hiếu hỷ (' : 'Chia tiền (') + recId + ')';
        state.data.transactions = state.data.transactions.filter(function (t) {
          return String(t.Nguon || '').trim() !== linkedTag;
        });
      }
      renderAll();
      return true;
    }
  }
  return false;
}

function callServer(fnName, args, onDone) {
  if (state.isSaving) {
    toast('Đang lưu thao tác trước, chờ 1 giây nhé...', 'info');
    return;
  }
  state.isSaving = true;
  showSavingPill('Đang lưu lên Google Sheets...');
  google.script.run.withSuccessHandler(function (res) {
    state.isSaving = false;
    hideSavingPill();
    if (res && res.success) {
      toast(res.message || 'Thành công!', 'success');
      if (onDone) onDone(res);
      var patchedLocally = applyLocalPatchAfterSave(fnName, args, res);
      if (!patchedLocally) {
        loadData(false, true);
      }
    } else {
      toast(res ? res.error : 'Có lỗi xảy ra', 'error');
    }
  }).withFailureHandler(function (err) {
    state.isSaving = false;
    hideSavingPill();
    toast('Lỗi: ' + (err && err.message ? err.message : String(err)), 'error');
  })[fnName](...args);
}
function populateMemberSelect(selectId, selectedId = '') {
  const sel = document.getElementById(selectId);
  sel.innerHTML = '<option value="">-- Không chọn --</option>' + state.data.members.map(m => "<option value=\"" + m.ID + "\">" + esc(m.HoTen) + (m.BietDanh ? ' (' + esc(m.BietDanh) + ')' : '') + "</option>").join('');
  sel.value = selectedId;
}
function fmtVND(n) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0)) + ' đ';
}
function formatNumberVN(n) {
  return new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0));
}
function parseMoney(str) {
  return Number(String(str || '').replace(/[^\d]/g, '')) || 0;
}
function formatMoneyInput(input, wordsTargetId = '') {
  const num = parseMoney(input.value);
  input.value = num > 0 ? formatNumberVN(num) : '';
  if (wordsTargetId) document.getElementById(wordsTargetId).textContent = num > 0 ? numberToVietnameseWords(num) : '';
}
function numberToVietnameseWords(number) {
  number = Math.floor(Number(number) || 0);
  if (number === 0) return 'Không đồng';
  const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  const units = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
  function readThreeDigits(num, showZeroHundred) {
    const hundred = Math.floor(num / 100);
    const ten = Math.floor(num % 100 / 10);
    const unit = num % 10;
    let res = '';
    if (hundred > 0 || showZeroHundred) {
      res += digits[hundred] + ' trăm ';
      if (ten === 0 && unit > 0) res += 'linh ';
    }
    if (ten > 1) {
      res += digits[ten] + ' mươi ';
      if (unit === 1) res += 'mốt';else if (unit === 5) res += 'lăm';else if (unit > 0) res += digits[unit];
    } else if (ten === 1) {
      res += 'mười ';
      if (unit === 5) res += 'lăm';else if (unit > 0) res += digits[unit];
    } else if (unit > 0) {
      res += digits[unit];
    }
    return res.trim();
  }
  const groups = [];
  while (number > 0) {
    groups.push(number % 1000);
    number = Math.floor(number / 1000);
  }
  let words = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] > 0) {
      const showZero = i < groups.length - 1;
      words.push(readThreeDigits(groups[i], showZero) + (units[i] ? ' ' + units[i] : ''));
    }
  }
  const text = words.join(' ').replace(/\s+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1) + ' đồng';
}
function openModal(id) {
  const m = document.getElementById(id);
  m.classList.remove('hidden');
  m.classList.add('flex');
}
function closeModal(id) {
  const m = document.getElementById(id);
  m.classList.add('hidden');
  m.classList.remove('flex');
}
function openColorPickerModal() {
  openModal('colorModal');
}
function showLoading(txt) {
  document.getElementById('loadingText').textContent = txt || 'Đang xử lý...';
  const el = document.getElementById('loadingOverlay');
  el.classList.remove('hidden');
  el.classList.add('flex');
}
function hideLoading() {
  const el = document.getElementById('loadingOverlay');
  el.classList.add('hidden');
  el.classList.remove('flex');
}
function toast(msg, type = 'info', durationMs = 3200) {
  const colors = {
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white',
    warning: 'bg-amber-500 text-white',
    info: 'bg-slate-800 text-white'
  };
  const el = document.createElement('div');
  el.className = "px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer " + (colors[type] || colors.info);
  el.innerHTML = "<span>" + esc(msg) + "</span>";
  el.onclick = () => el.remove();
  const container = document.getElementById('toastContainer');
  if (!container) return;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, Number(durationMs) || 3200);
}
function esc(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[m]);
}
function todayISO() {
  return new Date().toISOString().split('T')[0];
}
function shadeColor(color, percent) {
  let R = parseInt(color.substring(1, 3), 16),
    G = parseInt(color.substring(3, 5), 16),
    B = parseInt(color.substring(5, 7), 16);
  R = Math.min(255, Math.max(0, parseInt(R * (100 + percent) / 100)));
  G = Math.min(255, Math.max(0, parseInt(G * (100 + percent) / 100)));
  B = Math.min(255, Math.max(0, parseInt(B * (100 + percent) / 100)));
  return '#' + [R, G, B].map(x => x.toString(16).padStart(2, '0')).join('');
}
function hexToRgba(hex, alpha) {
  return "rgba(" + parseInt(hex.substring(1, 3), 16) + ", " + parseInt(hex.substring(3, 5), 16) + ", " + parseInt(hex.substring(5, 7), 16) + ", " + alpha + ")";
}
  
// ============================================================================
// TÍNH NĂNG NÂNG CẤP v7.8 (QR CÁ NHÂN, BÁO CK, PHIẾU THU, ZALO, RSVP, CHART, AUDIT)
// ============================================================================

function openConfirmModal(msg, onConfirm) {
  state.confirmCallback = onConfirm;
  document.getElementById('confirmModalMsg').textContent = msg;
  openModal('confirmModal');
}
function executeConfirmCallback() {
  closeModal('confirmModal');
  if (typeof state.confirmCallback === 'function') {
    var cb = state.confirmCallback;
    state.confirmCallback = null;
    cb();
  }
}

function removeVietnameseTones(str) {
  return String(str || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
}

function copyTextValue(text, successMsg) {
  var fallback = function () {
    var ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(successMsg || 'Đã sao chép!', 'success'); }
    catch (e) { toast('Không thể tự sao chép, vui lòng copy thủ công.', 'warning'); }
    ta.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () { toast(successMsg || 'Đã sao chép!', 'success'); }).catch(fallback);
  } else {
    fallback();
  }
}

function compressImageFile(file, maxW, callback) {
  var reader = new FileReader();
  reader.onload = function (ev) {
    var img = new Image();
    img.onload = function () {
      var w = img.width, h = img.height;
      if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
      var canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      callback(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

// --- A1: QR ĐỘNG CÁ NHÂN HÓA ---
function openPersonalQrModal(memberId) {
  var m = state.data.members.find(function (x) { return x.ID === memberId; });
  if (!m) return;
  var quota = getQuotaForYear(state.selectedYear);
  var paidMap = getPaidByMemberInYear(state.selectedYear);
  var remaining = Math.max(0, quota - (paidMap[m.ID] || 0));
  var s = state.data.settings;
  var bank = s.bankCode || 'MB';
  var acc = String(s.bankAccount || '').replace(/\s+/g, '');
  if (!acc) return toast('Thủ quỹ chưa cấu hình số tài khoản ngân hàng trong Cài đặt!', 'warning');
  var owner = encodeURIComponent(s.bankOwner || '');
  var memCode = String(m.ID || '').trim().toUpperCase();
  var cleanName = removeVietnameseTones(m.HoTen || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  var note = ('QUY9B ' + (memCode ? memCode + ' ' : '') + state.selectedYear + ' ' + cleanName).replace(/\s+/g, ' ').trim();
  var qrUrl = 'https://img.vietqr.io/image/' + bank + '-' + acc + '-compact2.png?amount=' + remaining + '&addInfo=' + encodeURIComponent(note) + '&accountName=' + owner;
  state.personalQrCtx = { memberId: m.ID, amount: remaining, note: note };
  document.getElementById('pqrMemberName').textContent = m.HoTen + (memCode ? (' (' + memCode + ')') : '');
  document.getElementById('pqrAmountText').textContent = fmtVND(remaining);
  document.getElementById('pqrNoteText').textContent = note;
  document.getElementById('pqrImg').src = qrUrl;
  openModal('personalQrModal');
}

function openTransferFromPersonalQr() {
  closeModal('personalQrModal');
  var ctx = state.personalQrCtx || {};
  openTransferReportModal(ctx.memberId || '', ctx.amount || '', ctx.note || '');
}

// --- A2: CỔNG BÁO ĐÃ CHUYỂN KHOẢN & DUYỆT 1 CHẠM ---
function onTrCategoryChange() {
  var catEl = document.getElementById('trCategory');
  var noteEl = document.getElementById('trNote');
  var amtEl = document.getElementById('trAmount');
  var yr = (document.getElementById('trYear') && document.getElementById('trYear').value) || state.selectedYear;
  if (!catEl) return;
  if (catEl.value === 'Tài trợ / Ủng hộ') {
    if (noteEl && (!noteEl.value.trim() || noteEl.value.indexOf('Đóng quỹ') === 0)) {
      noteEl.value = 'Ủng hộ Quỹ lớp 9B năm ' + yr;
    }
    if (amtEl && !parseMoney(amtEl.value)) {
      amtEl.value = '';
    }
  } else {
    if (noteEl && (!noteEl.value.trim() || noteEl.value.indexOf('Ủng hộ') === 0)) {
      noteEl.value = 'Đóng quỹ lớp 9B năm ' + yr;
    }
  }
}

function getOrCreateDeviceMeta() {
  var devId = safeGetStorage('9b_device_id');
  if (!devId) {
    devId = 'TB-' + Math.random().toString(36).substring(2, 6).toUpperCase();
    safeSetStorage('9b_device_id', devId);
  }
  var ua = (navigator && navigator.userAgent) ? navigator.userAgent : '';
  var os = /iPhone|iPad|iPod/i.test(ua) ? 'iPhone/iOS' : (/Android/i.test(ua) ? 'Android' : 'Máy tính');
  var br = /Zalo/i.test(ua) ? 'Zalo' : (/FBAN|FBAV/i.test(ua) ? 'Facebook' : (/Chrome/i.test(ua) ? 'Chrome' : (/Safari/i.test(ua) ? 'Safari' : 'Trình duyệt')));
  return { id: devId, label: os + ' • ' + br + ' • Mã máy: ' + devId };
}

function parsePendingTraceMeta(raw) {
  var s = String(raw || '');
  var m = s.match(/\[NG:([^|]*)\|SDT:([^|]*)\|TB:([^\]]*)\]/);
  if (!m) return null;
  return { sender: (m[1] || '').trim(), phone: (m[2] || '').trim(), device: (m[3] || '').trim() };
}

function getLocalMyPending() {
  try {
    var arr = JSON.parse(safeGetStorage('9b_my_pending_reports') || '[]');
    if (!Array.isArray(arr)) return [];
    var now = Date.now();
    return arr.filter(function (x) { return x && (!x.ts || (now - x.ts) < 7 * 86400000); });
  } catch (e) { return []; }
}

function saveLocalMyPending(item) {
  var arr = getLocalMyPending();
  arr.unshift(item);
  safeSetStorage('9b_my_pending_reports', JSON.stringify(arr.slice(0, 10)));
}

function removeLocalMyPending(idx) {
  var arr = getLocalMyPending();
  arr.splice(idx, 1);
  safeSetStorage('9b_my_pending_reports', JSON.stringify(arr));
  renderPendingTransfers();
}

function syncTrMemberModeUI_() {
  var isRestrictedGate = Boolean(!state.isTreasurer && state.gateMember && state.gateMember.ID);
  var selectWrap = document.getElementById('trMemberSelectWrap');
  var gateWrap = document.getElementById('trGateMemberWrap');
  var proxyCb = document.getElementById('trProxyToggle');
  var proxyBox = document.getElementById('trProxyVerifyBox');
  var nameEl = document.getElementById('trResolvedMemberName');
  var badgeEl = document.getElementById('trSelfOrProxyBadge');
  if (!selectWrap || !gateWrap) return;

  var submitBtn0 = document.getElementById('trSubmitBtn');
  if (!isRestrictedGate) {
    selectWrap.classList.remove('hidden');
    gateWrap.classList.add('hidden');
    if (submitBtn0) { submitBtn0.disabled = false; submitBtn0.textContent = 'Gửi xác nhận'; }
    return;
  }
  selectWrap.classList.add('hidden');
  gateWrap.classList.remove('hidden');
  var isProxy = Boolean(proxyCb && proxyCb.checked);
  if (proxyBox) proxyBox.classList.toggle('hidden', !isProxy);

  var submitBtn = document.getElementById('trSubmitBtn');
  if (!isProxy) {
    if (nameEl) nameEl.textContent = state.gateMember.HoTen || 'Thành viên Lớp 9B';
    if (badgeEl) {
      badgeEl.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 shrink-0';
      badgeEl.textContent = 'Chính bạn';
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Gửi xác nhận';
    }
  } else if (state.trProxyMember && state.trProxyMember.ID) {
    if (nameEl) nameEl.textContent = state.trProxyMember.HoTen;
    if (badgeEl) {
      badgeEl.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 shrink-0';
      badgeEl.textContent = 'Báo hộ';
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Gửi báo hộ (' + state.trProxyMember.HoTen + ')';
    }
  } else {
    if (nameEl) nameEl.textContent = 'Chưa xác thực SĐT bạn được báo hộ';
    if (badgeEl) {
      badgeEl.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-600 shrink-0';
      badgeEl.textContent = 'Chờ SĐT';
    }
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Cần SĐT đúng để báo hộ';
    }
  }
}

function onTrProxyToggle() {
  var proxyCb = document.getElementById('trProxyToggle');
  var pInp = document.getElementById('trProxyPhoneInput');
  var pReason = document.getElementById('trProxyReason');
  var pStatus = document.getElementById('trProxyStatus');
  if (pReason) pReason.value = '';
  state.trProxyMember = null;
  state.trProxyPhone = '';
  if (pInp) pInp.value = '';
  if (pStatus) {
    pStatus.className = 'text-[11px] text-slate-500';
    pStatus.textContent = 'Nhập đúng SĐT có trong danh sách Lớp 9B để hiện tên bạn cần báo hộ.';
  }
  syncTrMemberModeUI_();
  if (proxyCb && proxyCb.checked && pInp) {
    setTimeout(function () { pInp.focus(); }, 80);
  }
}

function onTrProxyPhoneInput() {
  state.trProxyMember = null;
  state.trProxyPhone = '';
  var pStatus = document.getElementById('trProxyStatus');
  if (pStatus) {
    pStatus.className = 'text-[11px] text-slate-500';
    pStatus.textContent = 'Bấm "Kiểm tra" sau khi nhập xong SĐT của bạn được báo hộ.';
  }
  syncTrMemberModeUI_();
}

function verifyTrProxyPhone() {
  var pInp = document.getElementById('trProxyPhoneInput');
  var pStatus = document.getElementById('trProxyStatus');
  var btn = document.getElementById('trProxyVerifyBtn');
  var raw = pInp ? pInp.value.trim() : '';
  var clean = raw.replace(/\D/g, '');
  if (clean.length < 9) {
    if (pStatus) {
      pStatus.className = 'text-[11px] font-bold text-rose-600';
      pStatus.textContent = 'Vui lòng nhập SĐT hợp lệ (9–11 số) của bạn được báo hộ.';
    }
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Đang tìm...'; }
  var devId = (typeof getOrCreateDeviceMeta === 'function') ? getOrCreateDeviceMeta().id : (safeGetStorage('9b_device_id') || 'WEB');
  google.script.run.withSuccessHandler(function (res) {
    if (btn) { btn.disabled = false; btn.textContent = 'Kiểm tra'; }
    if (!res || !res.success || !res.data) {
      state.trProxyMember = null;
      state.trProxyPhone = '';
      if (pStatus) {
        pStatus.className = 'text-[11px] font-bold text-rose-600';
        pStatus.textContent = (res && res.error) ? res.error : 'Không tìm thấy thành viên khớp SĐT này!';
      }
      syncTrMemberModeUI_();
      return;
    }
    state.trProxyMember = res.data;
    state.trProxyPhone = raw;
    if (pStatus) {
      pStatus.className = 'text-[11px] font-bold text-emerald-700';
      pStatus.textContent = 'Đã xác thực thành viên: ' + res.data.HoTen;
    }
    syncTrMemberModeUI_();
  }).withFailureHandler(function (err) {
    if (btn) { btn.disabled = false; btn.textContent = 'Kiểm tra'; }
    if (pStatus) {
      pStatus.className = 'text-[11px] font-bold text-rose-600';
      pStatus.textContent = 'Lỗi kết nối: ' + (err && err.message ? err.message : String(err));
    }
  }).lookupMemberForProxyReport(raw, state.gatePhone || '', devId);
}

function openTransferReportModal(memberId, amount, note, defaultCategory) {
  var selfId = (state.gateMember && state.gateMember.ID) ? String(state.gateMember.ID) : '';
  populateMemberSelect('trMemberId', memberId || selfId);
  state.trProxyMember = null;
  state.trProxyPhone = '';
  var proxyCb = document.getElementById('trProxyToggle');
  var pInp = document.getElementById('trProxyPhoneInput');
  var pReason = document.getElementById('trProxyReason');
  var pStatus = document.getElementById('trProxyStatus');
  if (pInp) pInp.value = '';
  if (pReason) pReason.value = '';
  if (pStatus) {
    pStatus.className = 'text-[11px] text-slate-500';
    pStatus.textContent = 'Nhập đúng SĐT có trong danh sách Lớp 9B để hiện tên bạn cần báo hộ.';
  }
  if (proxyCb) {
    var wantProxy = Boolean(!state.isTreasurer && selfId && memberId && String(memberId) !== selfId);
    proxyCb.checked = wantProxy;
  }
  syncTrMemberModeUI_();

  var cat = defaultCategory || 'Quỹ định kỳ';
  var catEl = document.getElementById('trCategory');
  if (catEl) catEl.value = cat;
  var amtVal = amount ? formatNumberVN(amount) : (cat === 'Tài trợ / Ủng hộ' ? '' : formatNumberVN(state.data.settings.annualQuota || 500000));
  document.getElementById('trAmount').value = amtVal;
  document.getElementById('trMoneyWords').textContent = amtVal ? numberToVietnameseWords(parseMoney(amtVal)) : '';
  document.getElementById('trYear').value = state.selectedYear;
  document.getElementById('trNote').value = note || (cat === 'Tài trợ / Ủng hộ' ? ('Ủng hộ Quỹ lớp 9B năm ' + state.selectedYear) : ('Đóng quỹ lớp 9B năm ' + state.selectedYear));
  var sNameEl = document.getElementById('trSenderName');
  var sPhoneEl = document.getElementById('trSenderPhone');
  if (sNameEl) sNameEl.value = (state.gateMember && state.gateMember.HoTen) ? state.gateMember.HoTen : (safeGetStorage('9b_last_sender_name') || '');
  if (sPhoneEl) sPhoneEl.value = state.gatePhone || safeGetStorage('9b_last_sender_phone') || '';
  state.trReceiptBase64 = '';
  document.getElementById('trReceiptStatus').textContent = 'Chưa chọn ảnh';
  var fEl = document.getElementById('trReceiptFile');
  if (fEl) fEl.value = '';
  openModal('transferReportModal');
}

function handleTrReceiptFile(e) {
  var file = e.target.files[0];
  if (!file) return;
  document.getElementById('trReceiptStatus').textContent = 'Đang nén ảnh...';
  compressImageFile(file, 800, function (b64) {
    state.trReceiptBase64 = b64;
    document.getElementById('trReceiptStatus').textContent = 'Đã chọn: ' + file.name;
  });
}

function submitTransferReportForm() {
  var isRestrictedGate = Boolean(!state.isTreasurer && state.gateMember && state.gateMember.ID);
  var proxyCb = document.getElementById('trProxyToggle');
  var isProxyMode = Boolean(isRestrictedGate && proxyCb && proxyCb.checked);
  var mem = null;
  if (isRestrictedGate) {
    if (isProxyMode) {
      if (!state.trProxyMember || !state.trProxyMember.ID) {
        return toast('Vui lòng nhập SĐT của bạn được báo hộ và bấm "Kiểm tra"!', 'warning');
      }
      mem = state.trProxyMember;
    } else {
      mem = state.gateMember;
    }
  } else {
    var memId = document.getElementById('trMemberId').value;
    mem = state.data.members.find(function (m) { return m.ID === memId; });
  }
  if (!mem) return toast('Vui lòng chọn tên thành viên!', 'warning');
  var amount = parseMoney(document.getElementById('trAmount').value);
  if (amount <= 0) return toast('Vui lòng nhập số tiền hợp lệ!', 'warning');
  var senderPhoneRaw = (document.getElementById('trSenderPhone') ? document.getElementById('trSenderPhone').value : '').trim();
  var senderPhoneClean = senderPhoneRaw.replace(/[^0-9]/g, '');
  if (senderPhoneClean.length < 9 || senderPhoneClean.length > 11) {
    return toast('Vui lòng nhập SĐT người gửi hợp lệ (9–11 số) để Thủ quỹ đối chiếu!', 'warning');
  }
  var senderNameRaw = (document.getElementById('trSenderName') ? document.getElementById('trSenderName').value : '').trim();
  var senderName = senderNameRaw || mem.HoTen;
  safeSetStorage('9b_last_sender_name', senderNameRaw);
  safeSetStorage('9b_last_sender_phone', senderPhoneClean);

  var dev = getOrCreateDeviceMeta();
  var cat = (document.getElementById('trCategory') && document.getElementById('trCategory').value) || 'Quỹ định kỳ';
  var yrVal = document.getElementById('trYear').value || state.selectedYear;
  var rawNote = document.getElementById('trNote').value.trim();
  var proxyReason = isProxyMode && document.getElementById('trProxyReason') ? document.getElementById('trProxyReason').value.trim() : '';
  if (isProxyMode && !proxyReason) {
    return toast('Vui lòng nhập lý do báo hộ cho bạn ' + mem.HoTen + '!', 'warning');
  }
  var baseNote = (cat === 'Tài trợ / Ủng hộ') ? ('[ỦNG HỘ] ' + (rawNote || ('Ủng hộ Quỹ lớp năm ' + yrVal))) : rawNote;
  var finalNote = isProxyMode ? ('[BÁO HỘ bởi ' + senderName + ' - Lý do: ' + proxyReason + '] ' + baseNote) : baseNote;
  var payload = {
    ThanhVienID: mem.ID,
    TenThanhVien: mem.HoTen,
    Nam: yrVal,
    SoTien: amount,
    NoiDung: finalNote,
    NguoiGui: senderName,
    SdtNguoiGui: senderPhoneClean,
    ThietBi: dev.label,
    ChungTuBase64: state.trReceiptBase64 || '',
    gatePhone: state.gatePhone || '',
    authPin: state.treasurerPin || '',
    proxyTargetPhone: isProxyMode ? (state.trProxyPhone || '') : ''
  };
  callServer('submitTransferReport', [payload], function () {
    saveLocalMyPending({
      ts: Date.now(),
      TenThanhVien: mem.HoTen,
      Nam: String(yrVal),
      SoTien: amount,
      NoiDung: finalNote,
      NguoiGui: senderName,
      ThoiGian: todayISO()
    });
    closeModal('transferReportModal');
    renderPendingTransfers();
    renderSponsorsTracker();
  });
}

function isSponsorPendingItem(p) {
  var nd = String((p && p.NoiDung) || '');
  return /^\[ỦNG HỘ\]/i.test(nd) || nd.toLowerCase().indexOf('ủng hộ') !== -1 || nd.toLowerCase().indexOf('tài trợ') !== -1;
}

function cleanPendingNoteText(nd) {
  return String(nd || '').replace(/^\[ỦNG HỘ\]\s*/i, '').trim();
}

function renderPendingTransfers() {
  var all = state.data.pendingTransfers || [];
  var pending = state.isTreasurer ? all.filter(function (x) { return x.TrangThai === 'Chờ duyệt'; }) : [];
  var myLocal = !state.isTreasurer ? getLocalMyPending() : [];
  var badge = document.getElementById('navPendingBadge');
  if (badge) {
    badge.textContent = pending.length;
    badge.classList.toggle('hidden', !state.isTreasurer || pending.length === 0);
  }
  var mDot = document.getElementById('mobilePendingDot');
  if (mDot) mDot.classList.toggle('hidden', !state.isTreasurer || pending.length === 0);

  var sec = document.getElementById('pendingTransfersSection');
  var listEl = document.getElementById('pendingTransfersList');
  if (!sec || !listEl) return;

  if (state.isTreasurer) {
    if (pending.length === 0) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');
    document.getElementById('pendingCountNum').textContent = pending.length;
    listEl.innerHTML = pending.map(function (p) {
      var isSp = isSponsorPendingItem(p);
      var catTag = isSp
        ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300">❤️ Tài trợ / Ủng hộ</span>'
        : '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">📘 Quỹ định kỳ</span>';
      var trace = parsePendingTraceMeta(p.GhiChuDuyet);
      var traceHtml = trace
        ? '<div class="mt-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[10px] text-slate-600 space-y-0.5">' +
            '<div><i class="fa-solid fa-user-check text-amber-600 mr-1"></i><b>Người gửi:</b> ' + esc(trace.sender || p.TenThanhVien) + (trace.phone ? (' • <a href="tel:' + esc(trace.phone) + '" class="font-extrabold text-sky-700 underline">' + esc(formatVNPhone(trace.phone)) + '</a>') : '') + '</div>' +
            '<div><i class="fa-solid fa-mobile-screen-button text-slate-500 mr-1"></i><b>Thiết bị:</b> ' + esc(trace.device || 'Không rõ') + '</div>' +
          '</div>'
        : '';
      var proofHtml = p.ChungTuUrl
        ? '<button type="button" onclick="openPrivateReceiptViewer(\'' + esc(p.ChungTuUrl) + '\')" class="text-[11px] font-bold text-sky-700 hover:underline"><i class="fa-solid fa-image mr-1"></i>Xem ảnh bill</button>'
        : '<span class="text-[11px] text-slate-400">Không đính kèm ảnh</span>';
      var actionsHtml =
        '<div class="flex flex-wrap items-center gap-1.5">' +
          '<select id="pendingCat_' + esc(p.ID) + '" class="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700">' +
            '<option value="Quỹ định kỳ"' + (!isSp ? ' selected' : '') + '>Quỹ định kỳ</option>' +
            '<option value="Tài trợ / Ủng hộ"' + (isSp ? ' selected' : '') + '>Ủng hộ</option>' +
          '</select>' +
          '<button onclick="approvePendingTransfer(\'' + p.ID + '\')" class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"><i class="fa-solid fa-check mr-1"></i>Duyệt & Ghi quỹ</button>' +
          '<button onclick="rejectPendingTransfer(\'' + p.ID + '\')" class="px-2.5 py-1.5 rounded-xl bg-rose-100 text-rose-700 text-xs font-bold hover:bg-rose-200">Từ chối</button>' +
        '</div>';
      return '<div class="bg-white rounded-2xl p-3.5 border border-amber-200/80 shadow-sm flex flex-col justify-between gap-2">' +
        '<div class="flex justify-between items-start gap-2">' +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex items-center gap-1.5 flex-wrap">' +
              '<p class="font-extrabold text-slate-800 text-sm">' + esc(p.TenThanhVien) + '</p>' + catTag +
            '</div>' +
            '<p class="text-[11px] text-slate-500 mt-0.5">' + esc(p.ThoiGian) + ' • Năm ' + esc(p.Nam) + '</p>' +
            '<p class="text-xs text-slate-600 mt-1">' + esc(cleanPendingNoteText(p.NoiDung)) + '</p>' +
            traceHtml +
          '</div>' +
          '<span class="font-extrabold text-emerald-600 text-sm whitespace-nowrap">+' + fmtVND(p.SoTien) + '</span>' +
        '</div>' +
        '<div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">' + proofHtml + actionsHtml + '</div>' +
      '</div>';
    }).join('');
  } else {
    if (myLocal.length === 0) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');
    document.getElementById('pendingCountNum').textContent = myLocal.length;
    listEl.innerHTML = myLocal.map(function (p, idx) {
      var isSp = isSponsorPendingItem(p);
      return '<div class="bg-white rounded-2xl p-3.5 border border-dashed border-amber-300 flex items-center justify-between gap-2">' +
        '<div class="min-w-0">' +
          '<p class="font-extrabold text-slate-800 text-sm">' + esc(p.TenThanhVien) + ' <span class="text-[10px] font-bold text-amber-700">(' + (isSp ? 'Ủng hộ' : 'Quỹ năm') + ' • Chỉ hiện trên máy bạn)</span></p>' +
          '<p class="text-[11px] text-slate-500 mt-0.5">' + esc(formatDateVN(p.ThoiGian)) + ' • Năm ' + esc(p.Nam) + ' • Đang chờ Thủ quỹ duyệt</p>' +
        '</div>' +
        '<div class="flex items-center gap-2 shrink-0">' +
          '<span class="font-extrabold text-amber-700 text-sm whitespace-nowrap">' + fmtVND(p.SoTien) + '</span>' +
          '<button type="button" onclick="removeLocalMyPending(' + idx + ')" title="Xóa thông báo tạm trên máy này" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 text-[11px] font-bold transition">Ẩn</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }
}

function renderSponsorsTracker() {
  var listEl = document.getElementById('sponsorsTrackerList');
  var sumEl = document.getElementById('sponsorsSummaryBar');
  var ySel = document.getElementById('sponsorYearFilter');
  if (!listEl || !sumEl) return;

  var approvedTxs = ((state.data && state.data.transactions) ? state.data.transactions : []).filter(function (t) {
    var hmSp = String(t.HangMuc || '').trim(); return t.Loai === 'Thu' && (hmSp === 'Tài trợ / Ủng hộ' || hmSp === 'Tài trợ hiện vật (0 đ)');
  });
  // Lớp bảo vệ 3: chỉ Thủ quỹ thấy toàn bộ khoản ủng hộ chờ duyệt; thành viên thường không thấy khoản chưa duyệt của người khác
  var pendingSp = state.isTreasurer
    ? ((state.data && state.data.pendingTransfers) ? state.data.pendingTransfers : []).filter(function (p) {
        return p.TrangThai === 'Chờ duyệt' && isSponsorPendingItem(p);
      })
    : [];

  if (ySel) {
    var curY = ySel.value || 'all';
    var ySet = {};
    approvedTxs.forEach(function (t) { var y = getTxYearStr(t); if (/^\d{4}$/.test(y)) ySet[y] = true; });
    pendingSp.forEach(function (p) { var y = String(p.Nam || ''); if (/^\d{4}$/.test(y)) ySet[y] = true; });
    var years = Object.keys(ySet).sort(function (a, b) { return Number(b) - Number(a); });
    ySel.innerHTML = '<option value="all">Tất cả năm</option>' + years.map(function (y) {
      return '<option value="' + esc(y) + '">Năm ' + esc(y) + '</option>';
    }).join('');
    if (curY !== 'all' && ySet[curY]) ySel.value = curY;
  }

  var filterY = ySel ? ySel.value : 'all';
  var fApproved = approvedTxs.filter(function (t) { return filterY === 'all' || getTxYearStr(t) === filterY; })
    .sort(function (a, b) { return String(b.Ngay || '').localeCompare(String(a.Ngay || '')); });
  var fPending = pendingSp.filter(function (p) { return filterY === 'all' || String(p.Nam || '') === filterY; });

  var totalApproved = fApproved.reduce(function (s, t) { return s + Number(t.SoTien || 0); }, 0);
  var totalPending = fPending.reduce(function (s, p) { return s + Number(p.SoTien || 0); }, 0);

  sumEl.innerHTML =
    '<span class="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-extrabold"><i class="fa-solid fa-flag mr-1 text-emerald-600"></i>Đã duyệt (tích cờ): ' + fApproved.length + ' lượt • +' + fmtVND(totalApproved) + '</span>' +
    (fPending.length > 0
      ? '<span class="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold"><i class="fa-solid fa-shield-halved mr-1"></i>Chờ duyệt (chỉ Thủ quỹ thấy): ' + fPending.length + ' lượt • ' + fmtVND(totalPending) + '</span>'
      : '');

  if (fApproved.length === 0 && fPending.length === 0) {
    listEl.innerHTML = '<p class="text-xs text-slate-400 italic py-2">Chưa có khoản thành viên ủng hộ / tài trợ nào được duyệt' + (filterY !== 'all' ? (' trong năm ' + esc(filterY)) : '') + '. Bấm "Báo Ủng hộ" để gửi thông tin cho Thủ quỹ xác nhận.</p>';
    return;
  }

  var rows = [];
  fPending.forEach(function (p) {
    var tr = parsePendingTraceMeta(p.GhiChuDuyet);
    rows.push(
      '<div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-amber-50/70 border border-dashed border-amber-300">' +
        '<div class="min-w-0">' +
          '<div class="flex items-center gap-2 flex-wrap">' +
            '<span class="font-extrabold text-slate-800 text-sm">' + esc(p.TenThanhVien) + '</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300"><i class="fa-solid fa-clock mr-1"></i>Chờ duyệt (chưa tích cờ)</span>' +
          '</div>' +
          '<p class="text-[11px] text-slate-500 mt-0.5">' + esc(p.ThoiGian) + ' • Năm ' + esc(p.Nam) + (cleanPendingNoteText(p.NoiDung) ? (' • ' + esc(cleanPendingNoteText(p.NoiDung))) : '') + '</p>' +
          (tr ? ('<p class="text-[10px] text-amber-900 font-semibold mt-0.5"><i class="fa-solid fa-fingerprint mr-1"></i>Gửi bởi: ' + esc(tr.sender) + (tr.phone ? (' (' + esc(formatVNPhone(tr.phone)) + ')') : '') + ' • ' + esc(tr.device) + '</p>') : '') +
        '</div>' +
        '<span class="font-extrabold text-amber-700 text-sm whitespace-nowrap">' + fmtVND(p.SoTien) + '</span>' +
      '</div>'
    );
  });
  fApproved.forEach(function (t, idx) {
    rows.push(
      '<div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white/90 border border-emerald-200/80 shadow-sm">' +
        '<div class="flex items-start gap-2.5 min-w-0">' +
          '<span class="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">' + (idx + 1) + '</span>' +
          '<div class="min-w-0">' +
            '<div class="flex items-center gap-2 flex-wrap">' +
              '<span class="font-extrabold text-slate-800 text-sm">' + esc(t.TenThanhVien || 'Mạnh thường quân') + '</span>' +
              (String(t.HangMuc || '').trim() === 'Tài trợ hiện vật (0 đ)'
                ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300"><i class="fa-solid fa-gift mr-1"></i>Hiện vật</span>'
                : '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300"><i class="fa-solid fa-flag mr-1 text-emerald-600"></i>Đã duyệt sổ quỹ</span>') +
            '</div>' +
            '<p class="text-[11px] text-slate-500 mt-0.5">' + esc(formatDateVN(t.Ngay)) + ' • Năm ' + esc(getTxYearStr(t)) + (t.GhiChu ? (' • ' + esc(t.GhiChu)) : '') + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="flex items-center gap-2 shrink-0">' +
          (String(t.HangMuc || '').trim() === 'Tài trợ hiện vật (0 đ)'
            ? '<span class="font-black text-amber-700 text-xs sm:text-sm whitespace-nowrap">Hiện vật (0 đ)</span>'
            : '<span class="font-black text-emerald-600 text-sm whitespace-nowrap">+' + fmtVND(t.SoTien) + '</span>') +
          (state.isTreasurer
            ? '<button type="button" onclick="openTxModal(\'Thu\', \'' + esc(t.ID) + '\')" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-500 hover:text-amber-700 flex items-center justify-center transition cursor-pointer" title="Sửa khoản ủng hộ / đổi tên người ủng hộ"><i class="fa-solid fa-pen text-[10px]"></i></button>'
            : '') +
        '</div>' +
      '</div>'
    );
  });
  listEl.innerHTML = rows.join('');
}

function copySponsorsZalo() {
  var ySel = document.getElementById('sponsorYearFilter');
  var filterY = ySel ? ySel.value : 'all';
  var list = ((state.data && state.data.transactions) ? state.data.transactions : []).filter(function (t) {
    var hm = String(t.HangMuc || '').trim();
    return t.Loai === 'Thu' && (hm === 'Tài trợ / Ủng hộ' || hm === 'Tài trợ hiện vật (0 đ)') && (filterY === 'all' || getTxYearStr(t) === filterY);
  }).sort(function (a, b) { return String(b.Ngay || '').localeCompare(String(a.Ngay || '')); });
  if (list.length === 0) return toast('Chưa có khoản ủng hộ đã duyệt nào để sao chép!', 'warning');
  var cashList = list.filter(function (t) { return String(t.HangMuc || '').trim() !== 'Tài trợ hiện vật (0 đ)'; });
  var giftCount = list.length - cashList.length;
  var total = cashList.reduce(function (s, t) { return s + Number(t.SoTien || 0); }, 0);
  var cls = ((state.data && state.data.settings && state.data.settings.className) || 'Lớp 9B').toUpperCase();
  var sumParts = ['+' + fmtVND(total)];
  if (giftCount > 0) sumParts.push(giftCount + ' phần quà hiện vật');
  var lines = [
    '❤️ BẢNG VÀNG TRI ÂN THÀNH VIÊN ỦNG HỘ — ' + cls + (filterY !== 'all' ? (' (NĂM ' + filterY + ')') : ''),
    '🚩 Đã ghi nhận vào Sổ quỹ: ' + list.length + ' lượt • ' + sumParts.join(' • '),
    ''
  ];
  list.forEach(function (t, i) {
    var isGift = String(t.HangMuc || '').trim() === 'Tài trợ hiện vật (0 đ)';
    var amtLabel = isGift ? 'Hiện vật' : ('+' + fmtVND(t.SoTien));
    var icon = isGift ? '🎁' : '🚩';
    lines.push((i + 1) + '. ' + icon + ' ' + (t.TenThanhVien || 'Mạnh thường quân') + ': ' + amtLabel + ' (' + formatDateVN(t.Ngay) + ')' + (t.GhiChu ? (' — ' + t.GhiChu) : ''));
  });
  lines.push('');
  lines.push('🙏 Thay mặt Ban liên lạc xin trân trọng cảm ơn tấm lòng của các bạn dành cho tập thể lớp!');
  copyTextValue(lines.join('\n'), 'Đã sao chép Bảng vàng ủng hộ! Dán vào nhóm Zalo gửi lớp nhé.');
}

function approvePendingTransfer(id) {
  var sel = document.getElementById('pendingCat_' + id);
  var cat = sel ? sel.value : '';
  callServer('approveTransferReport', [state.treasurerPin, id, 'Thủ quỹ', cat]);
}
function rejectPendingTransfer(id) {
  openConfirmModal('Xác nhận từ chối yêu cầu báo chuyển khoản này?', function () {
    callServer('rejectTransferReport', [state.treasurerPin, id, 'Chưa đối soát được giao dịch']);
  });
}

// --- A3: CHỨNG TỪ & XUẤT ẢNH PHIẾU THU ---
function handleTxReceiptFile(e) {
  var file = e.target.files[0];
  if (!file) return;
  document.getElementById('txReceiptStatus').textContent = 'Đang nén ảnh...';
  compressImageFile(file, 800, function (b64) {
    state.txReceiptBase64 = b64;
    document.getElementById('txReceiptStatus').textContent = 'Sẵn sàng tải lên: ' + file.name;
    var prev = document.getElementById('txReceiptPreview');
    var img = document.getElementById('txReceiptPreviewImg');
    if (prev && img) {
      img.src = b64;
      prev.classList.remove('hidden');
      prev.classList.add('flex');
    }
  });
}

function openReceiptModal(txIdOrObj) {
  var tx = (typeof txIdOrObj === 'object' && txIdOrObj !== null)
    ? txIdOrObj
    : state.data.transactions.find(function (t) { return t.ID === txIdOrObj; });
  if (!tx) return;
  var s = state.data.settings;
  document.getElementById('rcClassName').textContent = (s.className || 'Lớp 9B') + ' (' + (s.cohort || '1999 - 2023') + ')';
  document.getElementById('rcId').textContent = tx.ID;
  document.getElementById('rcDate').textContent = formatDateVN(tx.Ngay);
  document.getElementById('rcMember').textContent = tx.TenThanhVien || 'Thành viên lớp';
  document.getElementById('rcCategory').textContent = tx.HangMuc || 'Đóng quỹ lớp';
  document.getElementById('rcNote').textContent = tx.GhiChu || '—';
  document.getElementById('rcAmount').textContent = fmtVND(tx.SoTien);
  document.getElementById('rcWords').textContent = '(' + numberToVietnameseWords(tx.SoTien) + ')';
  document.getElementById('rcApprover').textContent = tx.NguoiDuyet || 'Thủ quỹ';
  openModal('receiptModal');
}

function downloadReceiptPNG() {
  ensureLib('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'html2canvas', function () {
    var el = document.getElementById('receiptCaptureCard');
    showLoading('Đang xuất ảnh Phiếu thu...');
    html2canvas(el, { scale: 2, backgroundColor: '#ffffff' }).then(function (canvas) {
      hideLoading();
      var a = document.createElement('a');
      a.download = 'PhieuThu_' + (document.getElementById('rcId').textContent || '9B') + '.png';
      a.href = canvas.toDataURL('image/png');
      a.click();
      toast('Đã tải ảnh Phiếu thu PNG!', 'success');
    }).catch(function () { hideLoading(); toast('Lỗi khi xuất ảnh!', 'error'); });
  });
}

// --- A4: NHẬT KÝ CHỈNH SỬA (AUDIT LOG) ---
function ensureTabModuleLoaded_(modName) {
  if (!modName || state.loadedModules[modName] || state.loadingModules[modName]) return;
  if (modName === 'audit') {
    if (!state.isTreasurer || !state.treasurerPin) return;
    loadAuditLogsPage(1);
    return;
  }
  if (typeof google === 'undefined' || !google.script || !google.script.run) return;
  state.loadingModules[modName] = true;
  var reqStartMs = Date.now();
  if (modName === 'splitter') {
    var bh = document.getElementById('billHistoryList');
    if (bh && (!state.data.billSplits || state.data.billSplits.length === 0)) {
      bh.innerHTML = '<p class="text-xs text-slate-400 py-4 text-center"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Đang tải lịch sử chia tiền...</p>';
    }
  }
  google.script.run.withSuccessHandler(function (res) {
    state.loadingModules[modName] = false;
    if (!res || !res.success || !res.data) return;
    var rT0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    state.loadedModules[modName] = true;
    if (modName === 'splitter' && Array.isArray(res.data.billSplits)) {
      state.data.billSplits = res.data.billSplits;
      renderBillHistory();
    } else if (modName === 'meetings' && Array.isArray(res.data.meetingPolls)) {
      state.data.meetingPolls = res.data.meetingPolls;
      renderMeetings();
    }
    var rMs = Math.max(1, Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - rT0));
    recordPerfMetric_('Tải lười: ' + (modName === 'splitter' ? 'Chia tiền' : 'Bình chọn'), res.perf || null, reqStartMs, rMs);
  }).withFailureHandler(function () {
    state.loadingModules[modName] = false;
  }).getTabModuleData(modName, state.treasurerPin || '', state.memberAccessCode || '', state.gatePhone || '', state.gate2FA || '');
}

function onAuditSearchInput() {
  if (state.auditSearchTimer) clearTimeout(state.auditSearchTimer);
  state.auditSearchTimer = setTimeout(function () {
    loadAuditLogsPage(1);
  }, 350);
}

function changeAuditPage(delta) {
  var next = Math.min(Math.max(1, (state.auditPage || 1) + delta), state.auditTotalPages || 1);
  if (next === state.auditPage) return;
  loadAuditLogsPage(next);
}

function loadAuditLogsPage(page) {
  var box = document.getElementById('auditLogList');
  if (!state.isTreasurer || !state.treasurerPin) return;
  if (typeof google === 'undefined' || !google.script || !google.script.run) return;
  var q = (document.getElementById('auditSearch') ? document.getElementById('auditSearch').value : '').trim();
  state.loadingModules.audit = true;
  var reqStartMs = Date.now();
  if (box) {
    box.innerHTML = '<p class="text-xs text-slate-400 py-5 text-center"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Đang tải nhật ký trang ' + (page || 1) + '...</p>';
  }
  google.script.run.withSuccessHandler(function (res) {
    state.loadingModules.audit = false;
    if (!res || !res.success || !res.data) {
      if (box) box.innerHTML = '<p class="text-xs text-rose-500 py-4 text-center">' + esc((res && res.error) || 'Không tải được nhật ký.') + '</p>';
      return;
    }
    var rT0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    state.loadedModules.audit = true;
    state.data.auditLogs = res.data.items || [];
    state.auditPage = res.data.page || 1;
    state.auditTotal = res.data.total || 0;
    state.auditTotalPages = res.data.totalPages || 1;
    if (res.data.lastSepay) state.auditLastSepay = res.data.lastSepay;
    renderAuditLogs();
    renderSepayLastSyncBox_();
    var rMs = Math.max(1, Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - rT0));
    recordPerfMetric_('Nhật ký trang ' + state.auditPage, res.perf || null, reqStartMs, rMs);
  }).withFailureHandler(function (err) {
    state.loadingModules.audit = false;
    if (box) box.innerHTML = '<p class="text-xs text-rose-500 py-4 text-center">Lỗi tải nhật ký: ' + esc(err && err.message ? err.message : String(err)) + '</p>';
  }).getAuditLogsPage(state.treasurerPin, page || 1, 25, q);
}

function renderAuditLogs() {
  var box = document.getElementById('auditLogList');
  var pagBar = document.getElementById('auditPaginationBar');
  if (!box) return;
  var logs = state.data.auditLogs || [];
  if (logs.length === 0) {
    box.innerHTML = '<p class="text-xs text-slate-400 italic py-4 text-center">Chưa có nhật ký thay đổi nào phù hợp.</p>';
    if (pagBar) { pagBar.classList.add('hidden'); pagBar.classList.remove('flex'); }
    return;
  }
  box.innerHTML = logs.map(function (l) {
    var color = 'bg-slate-100 text-slate-700';
    if (l.HanhDong === 'THÊM' || l.HanhDong === 'DUYỆT CK') color = 'bg-emerald-100 text-emerald-700';
    else if (l.HanhDong === 'XÓA' || l.HanhDong === 'TỪ CHỐI CK') color = 'bg-rose-100 text-rose-700';
    else if (l.HanhDong === 'SỬA' || l.HanhDong === 'BÁO CK') color = 'bg-amber-100 text-amber-800';
    else if (l.HanhDong === 'ĐĂNG NHẬP') color = 'bg-indigo-100 text-indigo-700';
    else if (l.HanhDong === 'HOÀN TÁC') color = 'bg-sky-100 text-sky-700';
    else if (l.HanhDong === 'ĐỐI SOÁT SỐ DƯ') color = 'bg-teal-100 text-teal-700';
    var rawOld = String(l.DuLieuCu || '').trim();
    var canUndo = state.isTreasurer && (l.HanhDong === 'XÓA' || l.HanhDong === 'SỬA') &&
      (l.Bang === 'ThuChi' || l.Bang === 'ThanhVien' || l.Bang === 'HieuHy') &&
      rawOld.charAt(0) === '{' && rawOld.indexOf('"ID"') !== -1;
    var undoBtn = canUndo
      ? '<button type="button" onclick="confirmUndoAuditLog(\'' + esc(l.ID) + '\', \'' + esc(l.HanhDong) + '\', \'' + esc(l.Bang) + '\')" class="px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 border border-sky-200 text-sky-700 font-bold text-[11px] shrink-0 transition" title="Khôi phục lại dữ liệu trước khi ' + esc(l.HanhDong) + '"><i class="fa-solid fa-rotate-left mr-1"></i>Hoàn tác</button>'
      : '';
    return '<div class="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs flex flex-wrap items-start justify-between gap-2">' +
      '<div class="space-y-0.5 min-w-0 flex-1">' +
        '<div class="flex flex-wrap items-center gap-2">' +
          '<span class="px-2 py-0.5 rounded-md font-extrabold text-[10px] ' + color + '">' + esc(l.HanhDong) + '</span>' +
          '<span class="font-bold text-slate-700">' + esc(l.Bang) + '</span>' +
          '<span class="text-slate-400 font-mono text-[10px]">' + esc(l.ThoiGian) + '</span>' +
        '</div>' +
        '<p class="text-slate-700 font-medium">' + esc(l.MoTa) + '</p>' +
      '</div>' +
      undoBtn +
    '</div>';
  }).join('');
  if (pagBar) {
    var total = state.auditTotal || logs.length;
    var cur = state.auditPage || 1;
    var totP = state.auditTotalPages || 1;
    pagBar.classList.remove('hidden');
    pagBar.classList.add('flex');
    var infoEl = document.getElementById('auditPageInfo');
    var badgeEl = document.getElementById('auditPageBadge');
    var prevBtn = document.getElementById('auditPrevBtn');
    var nextBtn = document.getElementById('auditNextBtn');
    if (infoEl) infoEl.textContent = 'Tổng ' + total + ' dòng nhật ký (25 dòng/trang)';
    if (badgeEl) badgeEl.textContent = cur + ' / ' + totP;
    if (prevBtn) prevBtn.disabled = cur <= 1;
    if (nextBtn) nextBtn.disabled = cur >= totP;
  }
}

function recordPerfMetric_(label, serverPerf, reqStartMs, renderMs) {
  var totalMs = reqStartMs ? Math.max(1, Date.now() - reqStartMs) : ((serverPerf && serverPerf.serverMs) ? (serverPerf.serverMs + (renderMs || 0)) : (renderMs || 0));
  var isMobile = (typeof window !== 'undefined' && window.innerWidth < 768);
  var nowStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  var rec = {
    time: nowStr,
    label: label || 'Tải dữ liệu',
    device: isMobile ? 'Điện thoại (' + window.innerWidth + 'px)' : 'Máy tính (' + window.innerWidth + 'px)',
    totalMs: totalMs,
    serverMs: (serverPerf && typeof serverPerf.serverMs === 'number') ? serverPerf.serverMs : null,
    renderMs: renderMs || 0,
    cacheHit: Boolean(serverPerf && serverPerf.cacheHit),
    sheetReads: (serverPerf && typeof serverPerf.sheetReads === 'number') ? serverPerf.sheetReads : null,
    payloadKB: (serverPerf && typeof serverPerf.payloadKB === 'number') ? serverPerf.payloadKB : null
  };
  state.lastPerf = rec;
  state.perfHistory = [rec].concat(state.perfHistory || []).slice(0, 6);
  var pill = document.getElementById('connStatusPill');
  if (pill && label === 'Tải lõi (Core)') {
    pill.title = 'Tốc độ tải gần nhất: ' + (totalMs / 1000).toFixed(2) + 's • Server: ' + (rec.serverMs !== null ? (rec.serverMs + 'ms') : '—') + ' • ' + (rec.cacheHit ? 'Cache HIT' : ('Đọc ' + (rec.sheetReads || 0) + ' sheet'));
  }
  renderPerfMetricsBox_();
}

function renderPerfMetricsBox_() {
  var box = document.getElementById('perfMetricsBox');
  if (!box) return;
  if (!state.lastPerf) {
    box.innerHTML = '<p class="text-slate-500">Chưa có mẫu đo — bấm <b>Đo tốc độ ngay</b> để kiểm tra trên thiết bị này.</p>';
    return;
  }
  var p = state.lastPerf;
  var sec = (p.totalMs / 1000).toFixed(2);
  var rating = p.totalMs < 1500
    ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-extrabold">Rất nhanh (' + sec + 's)</span>'
    : (p.totalMs < 3500
      ? '<span class="px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 font-extrabold">Tốt (' + sec + 's)</span>'
      : '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold">Hơi chậm (' + sec + 's)</span>');
  var parts = [];
  parts.push('<div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">' +
    '<span class="font-bold text-slate-700"><i class="fa-solid ' + (p.device.indexOf('Điện thoại') !== -1 ? 'fa-mobile-screen-button' : 'fa-desktop') + ' mr-1 text-indigo-500"></i>' + esc(p.device) + ' • ' + esc(p.label) + '</span>' + rating + '</div>');
  parts.push('<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">' +
    '<div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500 font-bold">SERVER + MẠNG</div><div class="font-extrabold text-slate-800">' + (p.serverMs !== null ? (p.serverMs + ' ms') : (p.totalMs + ' ms')) + '</div></div>' +
    '<div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500 font-bold">VẼ GIAO DIỆN</div><div class="font-extrabold text-emerald-700">' + p.renderMs + ' ms</div></div>' +
    '<div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500 font-bold">TRUY VẤN SHEETS</div><div class="font-extrabold text-indigo-700">' + (p.cacheHit ? 'Cache HIT (0)' : ((p.sheetReads !== null ? p.sheetReads : '—') + ' sheet')) + '</div></div>' +
    '<div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500 font-bold">GÓI DỮ LIỆU</div><div class="font-extrabold text-slate-700">' + (p.payloadKB !== null ? (p.payloadKB + ' KB') : '—') + '</div></div>' +
    '</div>');
  if (state.perfHistory && state.perfHistory.length > 1) {
    var rowsHtml = state.perfHistory.map(function (h) {
      return '<div class="flex items-center justify-between text-[11px] text-slate-600 py-0.5">' +
        '<span><span class="font-mono text-slate-400 mr-1.5">' + esc(h.time) + '</span><b>' + esc(h.label) + '</b></span>' +
        '<span class="font-mono">' + (h.totalMs / 1000).toFixed(2) + 's ' + (h.cacheHit ? '(Cache)' : (h.sheetReads !== null ? '(' + h.sheetReads + ' sheet)' : '')) + '</span>' +
      '</div>';
    }).join('');
    parts.push('<div class="pt-1 border-t border-slate-200/80"><div class="text-[10px] font-bold uppercase text-slate-400 mb-1">Lịch sử đo gần nhất</div>' + rowsHtml + '</div>');
  }
  box.innerHTML = parts.join('');
}

function runPerfBenchmarkAction() {
  var btn = document.getElementById('btnRunPerfTest');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Đang đo...'; }
  var reqStartMs = Date.now();
  google.script.run.withSuccessHandler(function (res) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-stopwatch mr-1"></i> Đo tốc độ ngay'; }
    if (!res || !res.success) return toast((res && res.error) || 'Không đo được tốc độ!', 'error');
    recordPerfMetric_('Đo thực tế (Core)', res.perf || null, reqStartMs, 1);
    toast('Đã đo xong tốc độ tải: ' + ((Date.now() - reqStartMs) / 1000).toFixed(2) + 's', 'success');
  }).withFailureHandler(function (err) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-stopwatch mr-1"></i> Đo tốc độ ngay'; }
    toast('Lỗi đo tốc độ: ' + (err && err.message ? err.message : String(err)), 'error');
  }).getInitialData(false, state.treasurerPin || '', state.memberAccessCode || '', state.gatePhone || '', state.gate2FA || '');
}

// ========================================================================
// [v10.0] BÁO CÁO ĐÓNG QUỸ TỪNG THÀNH VIÊN THEO NĂM, ĐỐI SOÁT SAO KÊ & HOÀN TÁC
// ========================================================================
function computeCurrentBookBalance_() {
  var txs = (state.data && state.data.transactions) ? state.data.transactions : [];
  var inc = 0, exp = 0;
  txs.forEach(function (t) {
    if (isInKindGiftTx(t)) return;
    var amt = Number(t.SoTien) || 0;
    if (t.Loai === 'Thu') inc += amt; else exp += amt;
  });
  return inc - exp;
}

function renderDashBalanceDiffBanner_() {
  var banner = document.getElementById('dashBalanceDiffBanner');
  var textEl = document.getElementById('dashBalanceDiffText');
  if (!banner || !textEl) return;
  var s = (state.data && state.data.settings) ? state.data.settings : {};
  if (!s.lastReconDate || !state.isTreasurer) {
    banner.classList.add('hidden');
    return;
  }
  var savedDiff = Number(s.lastReconDiff || 0);
  if (savedDiff === 0) {
    banner.classList.add('hidden');
    return;
  }
  var sign = savedDiff > 0 ? '+' : '';
  textEl.innerHTML = '<b>Cảnh báo chênh lệch số dư (' + esc(s.lastReconDate) + '):</b> Tiền thực tế đang lệch <b class="text-rose-700">' + sign + fmtVND(savedDiff) + '</b> so với Sổ Quỹ (NH: ' + fmtVND(Number(s.lastReconBankBal || 0)) + ' + Tiền mặt: ' + fmtVND(Number(s.lastReconCashBal || 0)) + ').' + (s.lastReconNote ? (' Ghi chú: ' + esc(s.lastReconNote)) : '');
  banner.classList.remove('hidden');
}

function initReconSettingsUI_(s) {
  if (!s) return;
  var bEl = document.getElementById('reconBankBal');
  var cEl = document.getElementById('reconCashBal');
  var nEl = document.getElementById('reconNote');
  var metaEl = document.getElementById('reconLastMeta');
  var badgeEl = document.getElementById('reconStatusBadge');
  if (bEl && s.lastReconBankBal !== undefined && s.lastReconBankBal !== '') bEl.value = formatNumberVN(Number(s.lastReconBankBal) || 0);
  if (cEl && s.lastReconCashBal !== undefined && s.lastReconCashBal !== '') cEl.value = formatNumberVN(Number(s.lastReconCashBal) || 0);
  if (nEl && s.lastReconNote) nEl.value = s.lastReconNote;
  if (s.lastReconDate) {
    var dVal = Number(s.lastReconDiff || 0);
    if (metaEl) metaEl.innerHTML = 'Mốc gần nhất: <b>' + esc(s.lastReconDate) + '</b> • Lệch: <b class="' + (dVal === 0 ? 'text-emerald-700' : 'text-rose-600') + '">' + (dVal > 0 ? '+' : '') + fmtVND(dVal) + '</b>';
    if (badgeEl) {
      badgeEl.className = 'px-3 py-1 rounded-full text-xs font-bold ' + (dVal === 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700');
      badgeEl.textContent = dVal === 0 ? 'Khớp tuyệt đối (0 đ)' : ('Lệch ' + (dVal > 0 ? '+' : '') + fmtVND(dVal));
    }
  }
  updateReconLivePreview();
}

function updateReconLivePreview() {
  var box = document.getElementById('reconLiveSummary');
  if (!box) return;
  var bankRaw = document.getElementById('reconBankBal') ? String(document.getElementById('reconBankBal').value || '').trim() : '';
  var cashRaw = document.getElementById('reconCashBal') ? String(document.getElementById('reconCashBal').value || '').trim() : '';
  var book = computeCurrentBookBalance_();
  if (!bankRaw && !cashRaw) {
    box.innerHTML =
      '<div>Số dư Sổ Quỹ: <b class="text-theme">' + fmtVND(book) + '</b></div>' +
      '<span class="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 font-semibold">Nhập số dư thực tế ở trên để đối chiếu</span>';
    return;
  }
  var actual = parseMoney(bankRaw) + parseMoney(cashRaw);
  var diff = actual - book;
  var cls = diff === 0 ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-rose-700 bg-rose-50 border-rose-200';
  box.innerHTML =
    '<div>Tổng tiền thực tế: <b class="text-slate-800">' + fmtVND(actual) + '</b> &nbsp;|&nbsp; Số dư Sổ Quỹ: <b class="text-theme">' + fmtVND(book) + '</b></div>' +
    '<span class="px-2.5 py-1 rounded-lg border font-extrabold ' + cls + '">' + (diff === 0 ? 'Khớp tuyệt đối 0 đ' : ('Chênh lệch: ' + (diff > 0 ? '+' : '') + fmtVND(diff))) + '</span>';
}

function saveBalanceReconAction() {
  if (!state.isTreasurer || !state.treasurerPin) return toast('Cần mở khóa quyền Thủ quỹ!', 'warning');
  var bankVal = parseMoney(document.getElementById('reconBankBal') ? document.getElementById('reconBankBal').value : 0);
  var cashVal = parseMoney(document.getElementById('reconCashBal') ? document.getElementById('reconCashBal').value : 0);
  var noteVal = document.getElementById('reconNote') ? document.getElementById('reconNote').value.trim() : '';
  callServer('saveBalanceReconciliation', [state.treasurerPin, { bankBalance: bankVal, cashBalance: cashVal, note: noteVal }]);
}

function confirmUndoAuditLog(logId, actionLabel, sheetLabel) {
  if (!state.isTreasurer || !state.treasurerPin) return toast('Cần mở khóa quyền Thủ quỹ!', 'warning');
  openConfirmModal(
    'Bạn có chắc muốn HOÀN TÁC thao tác ' + actionLabel + ' tại bảng ' + sheetLabel + '? Hệ thống sẽ khôi phục nguyên trạng bản ghi gốc và lưu 1 dòng nhật ký HOÀN TÁC.',
    function () {
      callServer('undoAuditLogEntry', [state.treasurerPin, logId], function () {
        loadAuditLogsPage(state.auditPage || 1);
      });
    }
  );
}

function parseBankDateToISO_(val) {
  if (!val) return '';
  if (typeof val === 'number' && val > 25000 && val < 80000) {
    var d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }
  var s = String(val).trim();
  var mIso = s.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (mIso) return mIso[1] + '-' + mIso[2].padStart(2, '0') + '-' + mIso[3].padStart(2, '0');
  var mVn = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (mVn) return mVn[3] + '-' + mVn[2].padStart(2, '0') + '-' + mVn[1].padStart(2, '0');
  return '';
}

function parseBankNum_(val) {
  if (typeof val === 'number') return isFinite(val) ? val : 0;
  var s = String(val || '').replace(/\s+/g, '').replace(/[^\d.,\-+]/g, '');
  if (!s) return 0;
  if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) {
    s = s.replace(/\./g, '');
  } else if ((s.match(/,/g) || []).length > 1 || /,\d{3}$/.test(s)) {
    s = s.replace(/,/g, '');
  } else {
    s = s.replace(',', '.');
  }
  var n = Number(s);
  return isFinite(n) ? Math.round(n) : 0;
}

function handleBankStatementFile(input) {
  var file = input && input.files && input.files[0];
  if (!file) return;
  var box = document.getElementById('bankReconResultBox');
  if (box) {
    box.classList.remove('hidden');
    box.innerHTML = '<p class="text-indigo-700 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Đang đọc và đối chiếu file sao kê <b>' + esc(file.name) + '</b>...</p>';
  }
  ensureLib('https://cdn.sheetjs.com/xlsx-0.20.2/package/xlsx.full.min.js', 'XLSX', function () {
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        var sheet = wb.Sheets[wb.SheetNames[0]];
        var rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        var hdrIdx = -1;
        for (var i = 0; i < Math.min(rawRows.length, 25); i++) {
          var rowTxt = rawRows[i].map(function (c) { return String(c || '').toLowerCase(); }).join(' | ');
          if ((rowTxt.indexOf('ngày') !== -1 || rowTxt.indexOf('date') !== -1 || rowTxt.indexOf('thời gian') !== -1) &&
              (rowTxt.indexOf('số tiền') !== -1 || rowTxt.indexOf('ghi có') !== -1 || rowTxt.indexOf('credit') !== -1 || rowTxt.indexOf('amount') !== -1 || rowTxt.indexOf('tiền vào') !== -1 || rowTxt.indexOf('phát sinh') !== -1)) {
            hdrIdx = i;
            break;
          }
        }
        if (hdrIdx === -1) {
          if (box) box.innerHTML = '<p class="text-rose-600 font-bold">Không nhận diện được dòng tiêu đề sao kê (cần có cột Ngày/Date và Số tiền/Ghi có/Ghi nợ).</p>';
          return;
        }
        var hdrs = rawRows[hdrIdx].map(function (c) { return String(c || '').trim().toLowerCase(); });
        var findCol = function (keys) {
          for (var k = 0; k < keys.length; k++) {
            for (var c = 0; c < hdrs.length; c++) {
              if (hdrs[c].indexOf(keys[k]) !== -1) return c;
            }
          }
          return -1;
        };
        var cDate = findCol(['ngày giao dịch', 'ngày hiệu lực', 'transaction date', 'thời gian', 'ngày', 'date']);
        var cCredit = findCol(['ghi có', 'tiền vào', 'credit', 'thu', 'phát sinh có', 'amount_in']);
        var cDebit = findCol(['ghi nợ', 'tiền ra', 'debit', 'chi', 'phát sinh nợ', 'amount_out']);
        var cAmt = findCol(['số tiền', 'amount', 'transferamount']);
        var cDesc = findCol(['nội dung', 'diễn giải', 'description', 'content', 'mô tả']);

        var bankRows = [];
        for (var r = hdrIdx + 1; r < rawRows.length; r++) {
          var row = rawRows[r];
          if (!row || row.length === 0) continue;
          var dt = cDate !== -1 ? parseBankDateToISO_(row[cDate]) : '';
          if (!dt) continue;
          var loai = '', amt = 0;
          if (cCredit !== -1 || cDebit !== -1) {
            var cr = cCredit !== -1 ? Math.abs(parseBankNum_(row[cCredit])) : 0;
            var db = cDebit !== -1 ? Math.abs(parseBankNum_(row[cDebit])) : 0;
            if (cr > 0) { loai = 'Thu'; amt = cr; }
            else if (db > 0) { loai = 'Chi'; amt = db; }
          }
          if (!amt && cAmt !== -1) {
            var rawA = parseBankNum_(row[cAmt]);
            if (rawA > 0) { loai = 'Thu'; amt = rawA; }
            else if (rawA < 0) { loai = 'Chi'; amt = Math.abs(rawA); }
          }
          if (!amt) continue;
          bankRows.push({ date: dt, loai: loai, amount: amt, desc: cDesc !== -1 ? String(row[cDesc] || '').trim() : '' });
        }
        if (bankRows.length === 0) {
          if (box) box.innerHTML = '<p class="text-amber-700 font-bold">File không có dòng phát sinh thu/chi hợp lệ nào.</p>';
          return;
        }
        var dates = bankRows.map(function (x) { return x.date; }).sort();
        var minDate = dates[0], maxDate = dates[dates.length - 1];
        var toDay = function (iso) { return Math.floor(new Date(iso + 'T00:00:00Z').getTime() / 86400000); };
        var bookTxs = (state.data.transactions || []).filter(function (t) {
          return !isInKindGiftTx(t) && Number(t.SoTien) > 0 && t.Ngay && t.Ngay >= minDate && t.Ngay <= maxDate;
        });
        var usedBook = {};
        var matched = [], bankOnly = [];
        bankRows.forEach(function (br) {
          var bDay = toDay(br.date);
          var foundIdx = -1;
          for (var j = 0; j < bookTxs.length; j++) {
            if (usedBook[j]) continue;
            var bt = bookTxs[j];
            if (bt.Loai === br.loai && Number(bt.SoTien) === br.amount && Math.abs(toDay(bt.Ngay) - bDay) <= 2) {
              foundIdx = j;
              break;
            }
          }
          if (foundIdx !== -1) {
            usedBook[foundIdx] = true;
            matched.push({ bank: br, book: bookTxs[foundIdx] });
          } else {
            bankOnly.push(br);
          }
        });
        var bookOnly = bookTxs.filter(function (_, idx) { return !usedBook[idx]; });
        state._lastBankOnly = bankOnly;

        var htmlParts = [];
        htmlParts.push('<div class="grid grid-cols-3 gap-2 text-center">' +
          '<div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200"><div class="text-[10px] font-bold text-emerald-700">KHỚP 100%</div><div class="text-base font-extrabold text-emerald-700">' + matched.length + ' dòng</div></div>' +
          '<div class="p-2.5 rounded-xl bg-rose-50 border border-rose-200"><div class="text-[10px] font-bold text-rose-700">CHƯA GHI SỔ QUỸ</div><div class="text-base font-extrabold text-rose-700">' + bankOnly.length + ' dòng</div></div>' +
          '<div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200"><div class="text-[10px] font-bold text-amber-800">CHỈ CÓ TRÊN SỔ</div><div class="text-base font-extrabold text-amber-800">' + bookOnly.length + ' dòng</div></div>' +
          '</div>');
        htmlParts.push('<p class="text-[11px] text-slate-500">Kỳ sao kê: <b>' + esc(formatDateVN(minDate)) + ' → ' + esc(formatDateVN(maxDate)) + '</b> (' + bankRows.length + ' giao dịch ngân hàng đối chiếu với ' + bookTxs.length + ' giao dịch sổ quỹ trong kỳ).</p>');

        if (bankOnly.length > 0) {
          var bItems = bankOnly.slice(0, 20).map(function (r, idx) {
            return '<div class="p-2.5 rounded-xl bg-white border border-rose-200 flex flex-wrap items-center justify-between gap-2">' +
              '<div class="min-w-0 flex-1">' +
                '<span class="font-mono text-[10px] text-slate-500 mr-1.5">' + esc(formatDateVN(r.date)) + '</span>' +
                '<span class="font-extrabold ' + (r.loai === 'Thu' ? 'text-emerald-700' : 'text-rose-600') + '">' + (r.loai === 'Thu' ? '+' : '-') + fmtVND(r.amount) + '</span>' +
                '<p class="text-[11px] text-slate-600 truncate">' + esc(r.desc || '(Không có nội dung)') + '</p>' +
              '</div>' +
              '<button type="button" onclick="prefillTxFromBankRow(' + idx + ')" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] shrink-0"><i class="fa-solid fa-plus mr-1"></i>Ghi vào sổ</button>' +
            '</div>';
          }).join('');
          htmlParts.push('<div class="space-y-1.5"><div class="font-extrabold text-rose-700"><i class="fa-solid fa-circle-exclamation mr-1"></i>Có trên sao kê NH nhưng chưa thấy trên Sổ Quỹ (' + bankOnly.length + '):</div>' + bItems + '</div>');
        }
        if (bookOnly.length > 0) {
          var sItems = bookOnly.slice(0, 15).map(function (t) {
            return '<div class="p-2 rounded-xl bg-white border border-amber-200 flex items-center justify-between gap-2 text-[11px]">' +
              '<span class="truncate"><b>' + esc(formatDateVN(t.Ngay)) + '</b> • ' + esc(t.TenThanhVien || t.HangMuc) + ' (' + esc(t.Nguon || 'Sổ quỹ') + ')</span>' +
              '<span class="font-extrabold shrink-0 ' + (t.Loai === 'Thu' ? 'text-emerald-700' : 'text-rose-600') + '">' + (t.Loai === 'Thu' ? '+' : '-') + fmtVND(Number(t.SoTien) || 0) + '</span>' +
            '</div>';
          }).join('');
          htmlParts.push('<div class="space-y-1.5"><div class="font-extrabold text-amber-800"><i class="fa-solid fa-circle-info mr-1"></i>Có trên Sổ Quỹ nhưng không thấy trên sao kê NH (VD: thu/chi tiền mặt — ' + bookOnly.length + '):</div>' + sItems + '</div>');
        }
        if (box) box.innerHTML = htmlParts.join('');
        toast('Đã đối chiếu xong ' + bankRows.length + ' dòng sao kê!', 'success');
      } catch (err) {
        if (box) box.innerHTML = '<p class="text-rose-600 font-bold">Lỗi đọc file sao kê: ' + esc(err && err.message ? err.message : String(err)) + '</p>';
      }
      input.value = '';
    };
    reader.readAsArrayBuffer(file);
  });
}

function prefillTxFromBankRow(idx) {
  var row = state._lastBankOnly && state._lastBankOnly[idx];
  if (!row) return;
  openTxModal(row.loai || 'Thu', '');
  setTimeout(function () {
    var dEl = document.getElementById('txNgay');
    if (dEl && row.date) { dEl.value = row.date; populateTxYearOptions(row.date.substring(0, 4)); }
    var aEl = document.getElementById('txSoTien');
    if (aEl) { aEl.value = formatNumberVN(row.amount); document.getElementById('txMoneyWords').textContent = numberToVietnameseWords(row.amount); }
    var nEl = document.getElementById('txGhiChu');
    if (nEl) nEl.value = '[Đối soát sao kê] ' + (row.desc || '');
  }, 60);
}

function buildMemberYearlyMatrixData_() {
  var data = state._lastReportData || computeYearlyReportData();
  var years = (data.years || []).slice();
  var members = getActiveMembersForQuota();
  var txs = (state.data && state.data.transactions) ? state.data.transactions : [];
  var quotas = {};
  var paidByYear = {};
  years.forEach(function (y) {
    quotas[y] = (data.byYear && data.byYear[y] && data.byYear[y].quota !== undefined) ? Number(data.byYear[y].quota) : getQuotaForYear(y);
    paidByYear[y] = getPaidByMemberInYear(y);
  });

  // Bản đồ đối chiếu ID (không phân biệt hoa/thường) và Họ tên không dấu cho các khoản Tài trợ / Ủng hộ
  var idLookup = {};
  var nameLookup = {};
  members.forEach(function (m) {
    var uid = String(m.ID || '').trim().toUpperCase();
    if (uid) idLookup[uid] = m.ID;
    var normName = removeVietnameseTones(m.HoTen || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (normName && !nameLookup[normName]) nameLookup[normName] = m.ID;
    if (m.BietDanh) {
      var normFull = normName + ' (' + removeVietnameseTones(m.BietDanh).toLowerCase().replace(/\s+/g, ' ').trim() + ')';
      if (!nameLookup[normFull]) nameLookup[normFull] = m.ID;
    }
  });

  var sponsorByMember = {};
  txs.forEach(function (t) {
    if (t.Loai !== 'Thu' || isInKindGiftTx(t)) return;
    var cat = String(t.HangMuc || '').trim();
    if (cat === 'Quỹ định kỳ' || cat === 'Thu gộp sự kiện' || cat === 'Tiền dư sự kiện sung quỹ') return;
    var rawId = String(t.ThanhVienID || '').trim().toUpperCase();
    var targetId = (rawId && idLookup[rawId]) ? idLookup[rawId] : '';
    if (!targetId) {
      var nk = removeVietnameseTones(t.TenThanhVien || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (nk && nameLookup[nk]) targetId = nameLookup[nk];
    }
    if (!targetId) return;
    sponsorByMember[targetId] = (sponsorByMember[targetId] || 0) + (Number(t.SoTien) || 0);
  });

  var activeYears = years.filter(function (y) {
    return quotas[y] > 0 && data.byYear && data.byYear[y] && data.byYear[y].txList && data.byYear[y].txList.length > 0;
  });

  var rows = members.map(function (m) {
    var byYear = {};
    var totalRegular = 0;
    years.forEach(function (y) {
      var v = (paidByYear[y] && paidByYear[y][m.ID]) ? Number(paidByYear[y][m.ID]) : 0;
      byYear[y] = v;
      totalRegular += v;
    });
    var sponsorAmt = sponsorByMember[m.ID] || 0;
    var totalAll = totalRegular + sponsorAmt;
    var paidAllYears = activeYears.length > 0 && activeYears.every(function (y) { return byYear[y] >= quotas[y]; });
    var unpaidCount = activeYears.filter(function (y) { return byYear[y] < quotas[y]; }).length;
    return { member: m, byYear: byYear, sponsorAmt: sponsorAmt, totalAll: totalAll, paidAllYears: paidAllYears, unpaidCount: unpaidCount };
  });
  return { years: years, quotas: quotas, rows: rows };
}

function renderReportMemberMatrix_(optData) {
  var wrap = document.getElementById('reportMemberMatrixWrap');
  var card = document.getElementById('reportMemberMatrixCard');
  if (!wrap || !card) return;
  if (optData) state._lastReportData = optData;
  var canDetail = canViewReportDetails();
  var anon = isReportAnonymized();
  if (!canDetail) {
    wrap.innerHTML = '<p class="text-xs text-slate-500 p-4 text-center italic">Mở khóa Mã thành viên hoặc Thủ quỹ để xem bảng đóng góp chi tiết từng thành viên qua các năm.</p>';
    return;
  }
  var mData = buildMemberYearlyMatrixData_();
  var years = mData.years;
  var q = (document.getElementById('repMemSearch') ? document.getElementById('repMemSearch').value : '').trim();
  var flt = document.getElementById('repMemFilter') ? document.getElementById('repMemFilter').value : 'all';
  var list = mData.rows.filter(function (r) {
    if (flt === 'paid' && !r.paidAllYears) return false;
    if (flt === 'unpaid' && r.unpaidCount === 0) return false;
    if (!q) return true;
    return smartVNMatch((r.member.HoTen || '') + ' ' + (r.member.BietDanh || '') + ' ' + (r.member.ID || ''), q);
  });
  if (list.length === 0) {
    wrap.innerHTML = '<p class="text-xs text-slate-400 p-5 text-center italic">Không có thành viên nào phù hợp bộ lọc.</p>';
    return;
  }

  var colTotals = {};
  years.forEach(function (y) { colTotals[y] = 0; });
  var totalSponsorAll = 0;
  var grandTotalAll = 0;

  var thYears = years.map(function (y) {
    var qAmt = mData.quotas[y] || 0;
    var sub = qAmt <= 0 ? '<span class="block text-[10px] font-normal opacity-80">0đ</span>' : '';
    return '<th class="py-2 px-2 text-right whitespace-nowrap">' + esc(y) + sub + '</th>';
  }).join('');

  var bodyHtml = list.map(function (r, idx) {
    var displayName = anon ? ('Thành viên #' + (idx + 1)) : (r.member.HoTen || r.member.ID);
    totalSponsorAll += r.sponsorAmt;
    grandTotalAll += r.totalAll;
    var yrCells = years.map(function (y) {
      var v = r.byYear[y] || 0;
      colTotals[y] += v;
      var qAmt = mData.quotas[y] || 0;
      var cls = (v > 0 && (qAmt <= 0 || v >= qAmt))
        ? 'text-emerald-700 font-bold'
        : (v > 0 ? 'text-amber-700 font-semibold' : 'text-slate-300');
      var tip = v > 0
        ? ('Năm ' + y + ': ' + fmtVND(v))
        : (qAmt <= 0 ? ('Năm ' + y + ': Không thu định mức') : ('Năm ' + y + ': Chưa ghi nhận đóng quỹ'));
      return '<td class="py-2 px-2 text-right whitespace-nowrap tabular-nums ' + cls + '" title="' + esc(tip) + '">' + (v > 0 ? formatNumberVN(v) : '—') + '</td>';
    }).join('');
    return '<tr class="hover:bg-amber-50/40">' +
      '<td class="py-2 px-2 text-center text-slate-400 font-mono sticky left-0 z-10 bg-white w-9">' + (idx + 1) + '</td>' +
      '<td class="py-2 px-2.5 font-bold text-slate-800 whitespace-nowrap sticky left-9 z-10 bg-white border-r border-slate-200/80 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">' +
        (anon ? esc(displayName) : ('<button type="button" onclick="openMemberHistory(\'' + esc(r.member.ID) + '\')" class="hover:text-theme hover:underline text-left">' + esc(displayName) + '</button>')) +
      '</td>' +
      yrCells +
      '<td class="py-2 px-2 text-right whitespace-nowrap tabular-nums text-indigo-700 font-semibold">' + (r.sponsorAmt > 0 ? formatNumberVN(r.sponsorAmt) : '—') + '</td>' +
      '<td class="py-2 px-2.5 text-right whitespace-nowrap tabular-nums font-extrabold text-slate-900 bg-slate-50/70">' + fmtVND(r.totalAll) + '</td>' +
    '</tr>';
  }).join('');

  var tfootYears = years.map(function (y) {
    return '<td class="py-2.5 px-2 text-right whitespace-nowrap tabular-nums text-emerald-800 font-extrabold">' + (colTotals[y] > 0 ? formatNumberVN(colTotals[y]) : '—') + '</td>';
  }).join('');

  wrap.innerHTML = '<table class="w-full min-w-max text-[11px] sm:text-xs text-left border-collapse">' +
    '<thead class="font-extrabold uppercase text-[10px] sticky top-0 z-20">' +
      '<tr>' +
        '<th class="py-2.5 px-2 text-center sticky left-0 z-30 w-9" style="background:#161f2b">#</th>' +
        '<th class="py-2.5 px-2.5 sticky left-9 z-30 min-w-[135px] border-r border-amber-200/30" style="background:#1d2733">Thành viên</th>' +
        thYears +
        '<th class="py-2.5 px-2 text-right whitespace-nowrap">Tài trợ/Khác</th>' +
        '<th class="py-2.5 px-2.5 text-right whitespace-nowrap">Tổng lũy kế</th>' +
      '</tr>' +
    '</thead>' +
    '<tbody class="divide-y divide-slate-100">' + bodyHtml + '</tbody>' +
    '<tfoot class="bg-amber-50/95 border-t-2 border-amber-300/80">' +
      '<tr>' +
        '<td class="py-2.5 px-2 text-center sticky left-0 z-10 bg-amber-50 font-extrabold text-amber-900">Σ</td>' +
        '<td class="py-2.5 px-2.5 sticky left-9 z-10 bg-amber-50 border-r border-amber-200/80 font-extrabold text-amber-950 whitespace-nowrap">Tổng (' + list.length + ' TV)</td>' +
        tfootYears +
        '<td class="py-2.5 px-2 text-right whitespace-nowrap tabular-nums text-indigo-800 font-extrabold">' + (totalSponsorAll > 0 ? formatNumberVN(totalSponsorAll) : '—') + '</td>' +
        '<td class="py-2.5 px-2.5 text-right whitespace-nowrap tabular-nums text-slate-950 font-black">' + fmtVND(grandTotalAll) + '</td>' +
      '</tr>' +
    '</tfoot>' +
  '</table>';
}

function exportMemberYearlyMatrixExcel() {
  if (!canViewReportDetails()) return toast('Cần mở khóa Mã thành viên hoặc Thủ quỹ để xuất Excel!', 'warning');
  ensureLib('https://cdn.sheetjs.com/xlsx-0.20.2/package/xlsx.full.min.js', 'XLSX', function () {
    var mData = buildMemberYearlyMatrixData_();
    var colTotals = {};
    mData.years.forEach(function (y) { colTotals[y] = 0; });
    var totalSponsorAll = 0;
    var grandTotalAll = 0;
    var sheetRows = mData.rows.map(function (r, idx) {
      var obj = { STT: idx + 1, MaTV: r.member.ID, HoTen: r.member.HoTen };
      mData.years.forEach(function (y) {
        var v = r.byYear[y] || 0;
        obj['Nam_' + y] = v;
        colTotals[y] += v;
      });
      obj['TaiTro_Khac'] = r.sponsorAmt;
      obj['TongLuyKe'] = r.totalAll;
      totalSponsorAll += r.sponsorAmt;
      grandTotalAll += r.totalAll;
      return obj;
    });
    var sumRow = { STT: '', MaTV: '', HoTen: 'TỔNG CỘNG (' + mData.rows.length + ' TV)' };
    mData.years.forEach(function (y) { sumRow['Nam_' + y] = colTotals[y]; });
    sumRow['TaiTro_Khac'] = totalSponsorAll;
    sumRow['TongLuyKe'] = grandTotalAll;
    sheetRows.push(sumRow);
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), 'DongQuy_TungThanhVien');
    XLSX.writeFile(wb, 'BaoCao_DongQuy_ThanhVien_Lop9B.xlsx');
    toast('Đã xuất file Excel đóng quỹ từng thành viên!', 'success');
  });
}


// --- B1: COPY BÁO CÁO NHANH GỬI ZALO ---
function openZaloReportModal() {
  var s = state.data.settings || {};
  var year = String(state.selectedYear || new Date().getFullYear());
  var yearNum = Number(year);
  var txs = state.data.transactions || [];
  var openBal = 0, yrInc = 0, yrExp = 0;
  txs.forEach(function (t) {
    var amt = Number(t.SoTien || 0);
    var tYear = Number(getTxYearStr(t));
    if (tYear && tYear < yearNum) {
      openBal += (t.Loai === 'Thu' ? amt : -amt);
    } else if (tYear === yearNum) {
      if (t.Loai === 'Thu') yrInc += amt;
      else yrExp += amt;
    }
  });
  var closeBal = openBal + yrInc - yrExp;
  var quota = getQuotaForYear(year);
  var paidMap = getPaidByMemberInYear(year);
  var members = getActiveMembersForQuota();
  var paidCount = quota > 0 ? members.filter(function (m) { return (paidMap[m.ID] || 0) >= quota; }).length : 0;
  var recentIncomes = txs.filter(function (t) { return t.Loai === 'Thu' && getTxYearStr(t) === year; })
    .sort(function (a, b) { return String(b.Ngay || '').localeCompare(String(a.Ngay || '')); })
    .slice(0, 5);
  var lines = [
    '📢 BÁO CÁO QUỸ ' + (s.className || 'LỚP 9B').toUpperCase() + ' — NĂM ' + year,
    '📅 Ngày xuất: ' + formatDateVN(todayISO()),
    '━━━━━━━━━━━━━━━━━━━━',
    '📦 Tồn đầu năm ' + year + ': ' + fmtVND(openBal),
    '📈 Tổng thu năm ' + year + ': +' + fmtVND(yrInc),
    '📉 Tổng chi năm ' + year + ': -' + fmtVND(yrExp),
    '💰 Tồn cuối năm ' + year + ': ' + fmtVND(closeBal),
    quota <= 0
      ? ('⚪ Định mức năm ' + year + ': Không thu (0 đ — quỹ còn dư)')
      : ('✅ Hoàn thành định mức (' + fmtVND(quota) + '): ' + paidCount + '/' + members.length + ' thành viên'),
    ''
  ];
  if (recentIncomes.length > 0) {
    lines.push('🙏 Cảm ơn các bạn đã nộp quỹ / ủng hộ năm ' + year + ' (gần nhất):');
    recentIncomes.forEach(function (t) {
      lines.push('• ' + (t.TenThanhVien || t.HangMuc) + ': +' + fmtVND(t.SoTien) + ' (' + formatDateVN(t.Ngay) + ')');
    });
    lines.push('');
  }
  lines.push('🏦 TK Quỹ lớp: ' + (s.bankAccount || 'Chưa cấu hình') + ' - ' + (BANK_NAMES[s.bankCode] || s.bankCode || 'Ngân hàng'));
  lines.push('👤 Chủ TK: ' + (s.bankOwner || 'Chưa cập nhật'));
  lines.push('❤️ Cảm ơn cả lớp luôn đoàn kết và đồng hành!');
  document.getElementById('zaloReportText').value = lines.join('\n');
  openModal('zaloReportModal');
}

function copyZaloReport() {
  var txt = document.getElementById('zaloReportText').value;
  copyTextValue(txt, 'Đã sao chép mẫu báo cáo! Dán ngay vào nhóm Zalo lớp nhé.');
}

// --- B2: HỌP LỚP (RSVP) & ĐẨY SANG CHIA TIỀN ---
function parseMeetingMeta(mt) {
  var rawDate = String((mt && mt.NgayToChuc) || '').trim();
  var datePart = rawDate.substring(0, 10);
  var timePart = rawDate.length >= 16 ? rawDate.substring(11, 16) : '';
  var rawDesc = String((mt && mt.MoTa) || '');
  var mapUrl = '';
  var cleanDesc = rawDesc.replace(/\[MAP:([^\]]+)\]/g, function (_, u) {
    mapUrl = String(u || '').trim();
    return '';
  }).trim();
  return { date: datePart, time: timePart, mapUrl: mapUrl, desc: cleanDesc };
}

function setMeetingQuickCost(val) {
  var el = document.getElementById('mtCost');
  if (!el) return;
  el.value = val === 0 ? '0' : formatNumberVN(val);
}

function copyMeetingZaloInvite(meetingId) {
  var mt = (state.data.meetings || []).find(function (x) { return x.ID === meetingId; });
  if (!mt) return;
  var meta = parseMeetingMeta(mt);
  var cls = (state.data.settings && state.data.settings.className) ? state.data.settings.className : 'Lớp 9B';
  var costText = (mt.DuKienChiPhi !== '' && Number(mt.DuKienChiPhi) === 0)
    ? 'Quỹ lớp đài thọ (0 đ)'
    : (Number(mt.DuKienChiPhi) > 0 ? (fmtVND(mt.DuKienChiPhi) + '/người') : 'Theo thực tế');
  var mapLink = meta.mapUrl || (mt.DiaDiem ? ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mt.DiaDiem)) : '');
  var lines = [
    '🥂 THƯ MỜI HỌP LỚP ' + cls.toUpperCase(),
    '📌 ' + (mt.TenSuKien || 'Gặp mặt lớp'),
    '────────────────────',
    '🗓 Thời gian: ' + (meta.time ? (meta.time + ' ngày ') : '') + formatDateVN(meta.date),
    '📍 Địa điểm: ' + (mt.DiaDiem || 'Đang cập nhật'),
    '💰 Chi phí dự kiến: ' + costText
  ];
  if (meta.desc) lines.push('📝 Chương trình: ' + meta.desc);
  if (mapLink) lines.push('🗺 Chỉ đường: ' + mapLink);
  lines.push('────────────────────');
  lines.push('Mời cả lớp vào Sổ Quỹ xác nhận tham gia (RSVP) để Ban liên lạc đặt bàn chu đáo nhé!');
  copyTextValue(lines.join('\n'), 'Đã copy thư mời họp lớp để gửi vào nhóm Zalo!');
}

function renderMeetings() {
  var box = document.getElementById('meetingsList');
  if (!box) return;
  var list = (state.data.meetings || []).slice().sort(function (a, b) { return String(b.NgayToChuc).localeCompare(String(a.NgayToChuc)); });
  var rsvps = state.data.meetingRsvps || [];
  if (list.length === 0) {
    box.innerHTML = '<div class="glass-card p-10 text-center text-slate-400 text-sm">Chưa có sự kiện họp lớp nào. Thủ quỹ có thể bấm "Tạo sự kiện họp lớp" ở góc trên để mở đăng ký RSVP.</div>';
    return;
  }
  box.innerHTML = list.map(function (mt) {
    var meta = parseMeetingMeta(mt);
    var mRsvps = rsvps.filter(function (r) { return r.MeetingID === mt.ID; });
    var joined = mRsvps.filter(function (r) { return r.TrangThaiThamGia === 'Tham gia'; });
    var busy = mRsvps.filter(function (r) { return r.TrangThaiThamGia !== 'Tham gia'; });
    var totalAdults = joined.reduce(function (s, r) { return s + (Number(r.SoNguoiLon) || 1); }, 0);
    var totalKids = joined.reduce(function (s, r) { return s + (Number(r.SoTreEm) || 0); }, 0);
    var totalShares = totalAdults + totalKids * 0.5;
    var mapHref = meta.mapUrl || (mt.DiaDiem ? ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mt.DiaDiem)) : '');
    var costBadge = (mt.DuKienChiPhi !== '' && mt.DuKienChiPhi !== null && mt.DuKienChiPhi !== undefined && Number(mt.DuKienChiPhi) === 0)
      ? ' • <span class="text-emerald-700 font-bold">Quỹ lớp đài thọ (0 đ)</span>'
      : (Number(mt.DuKienChiPhi) > 0 ? (' • Dự kiến: <b>' + fmtVND(mt.DuKienChiPhi) + '</b>/người') : '');
    var attendeesHtml = joined.length === 0
      ? '<p class="text-xs text-slate-400 italic">Chưa có ai đăng ký tham gia.</p>'
      : '<div class="flex flex-wrap gap-2">' + joined.map(function (r) {
          var sub = (Number(r.SoNguoiLon) || 1) + ' NL' + (Number(r.SoTreEm) > 0 ? ' + ' + r.SoTreEm + ' TE' : '');
          return '<span class="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">' + esc(r.TenThanhVien) + ' <span class="text-emerald-600 font-normal">(' + sub + ')</span></span>';
        }).join('') + '</div>';
    return '<div class="glass-card p-5 space-y-4">' +
      '<div class="flex flex-wrap items-start justify-between gap-3">' +
        '<div>' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<h4 class="font-extrabold text-slate-800 text-lg">' + esc(mt.TenSuKien) + '</h4>' +
            '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-theme-soft text-theme">' + esc(mt.TrangThai || 'Đang mở đăng ký') + '</span>' +
          '</div>' +
          '<p class="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">' +
            '<span><i class="fa-solid fa-calendar mr-1 text-theme"></i>' + (meta.time ? ('<b>' + esc(meta.time) + '</b> • ') : '') + esc(formatDateVN(meta.date)) + '</span>' +
            '<span>• <i class="fa-solid fa-location-dot mr-1 text-rose-500"></i>' + esc(mt.DiaDiem || 'Đang cập nhật') + '</span>' +
            (mapHref ? '<a href="' + esc(mapHref) + '" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold"><i class="fa-solid fa-diamond-turn-right"></i>Chỉ đường</a>' : '') +
            '<span>' + costBadge + '</span>' +
          '</p>' +
          (meta.desc ? '<p class="text-xs text-slate-600 mt-1.5">' + esc(meta.desc) + '</p>' : '') +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<button onclick="openRsvpModal(\'' + mt.ID + '\')" class="btn-theme px-4 py-2 rounded-xl text-xs font-bold"><i class="fa-solid fa-hand-pointer mr-1"></i> Đăng ký tham gia</button>' +
          '<button type="button" onclick="copyMeetingZaloInvite(\'' + mt.ID + '\')" class="px-3 py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-bold hover:bg-sky-100"><i class="fa-regular fa-copy mr-1"></i> Mời Zalo</button>' +
          '<button onclick="openPollModal(\'' + mt.ID + '\')" class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden') + ' px-3 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold hover:bg-amber-100"><i class="fa-solid fa-square-poll-vertical mr-1"></i> Tạo bình chọn</button>' +
          '<button onclick="pushMeetingToSplitter(\'' + mt.ID + '\')" class="px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold hover:bg-indigo-100"><i class="fa-solid fa-receipt mr-1"></i> Đẩy sang Chia tiền</button>' +
          '<button onclick="openMeetingModal(\'' + mt.ID + '\')" class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden') + ' px-2.5 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold"><i class="fa-solid fa-pen"></i></button>' +
          '<button onclick="deleteItem(\'MEETINGS\', \'' + mt.ID + '\')" class="treasurer-only ' + (state.isTreasurer ? '' : 'hidden') + ' px-2.5 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold"><i class="fa-solid fa-trash"></i></button>' +
        '</div>' +
      '</div>' +
      '<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-2xl p-3 text-center">' +
        '<div><p class="text-[11px] text-slate-500">Bạn tham gia</p><p class="font-extrabold text-emerald-600 text-base">' + joined.length + '</p></div>' +
        '<div><p class="text-[11px] text-slate-500">Tổng người lớn</p><p class="font-extrabold text-slate-800 text-base">' + totalAdults + '</p></div>' +
        '<div><p class="text-[11px] text-slate-500">Trẻ em đi cùng</p><p class="font-extrabold text-sky-600 text-base">' + totalKids + '</p></div>' +
        '<div><p class="text-[11px] text-slate-500">Tổng suất quy đổi</p><p class="font-extrabold text-theme text-base">' + totalShares + ' suất</p></div>' +
      '</div>' +
      '<div><p class="text-xs font-bold text-slate-700 mb-2">Danh sách đã xác nhận (' + joined.length + ' tham gia • ' + busy.length + ' báo bận):</p>' + attendeesHtml + '</div>' +
      renderMeetingPollsHtml_(mt.ID) +
    '</div>';
  }).join('');
}

function renderMeetingPollsHtml_(meetingId) {
  var polls = (state.data.meetingPolls || []).filter(function (p) { return String(p.MeetingID) === String(meetingId); });
  if (polls.length === 0) return '';
  var myVoterId = (state.gateMember && state.gateMember.ID) ? String(state.gateMember.ID) : (state.isTreasurer ? 'THUQUY' : '');

  return '<div class="pt-3 border-t border-slate-100 space-y-3">' +
    '<p class="text-xs font-extrabold text-slate-800 flex items-center gap-1.5"><i class="fa-solid fa-square-poll-vertical text-amber-600"></i> Bình chọn / Bầu chọn của lớp (' + polls.length + ')</p>' +
    polls.map(function (pl) {
      var opts = [];
      var votes = {};
      try { opts = JSON.parse(pl.LuaChonJSON || '[]'); } catch (e) {}
      try { votes = JSON.parse(pl.PhieuBauJSON || '{}'); } catch (e) {}
      if (!Array.isArray(opts)) opts = [];
      if (!votes || typeof votes !== 'object' || Array.isArray(votes)) votes = {};
      var isOpen = String(pl.TrangThai || '') === 'Đang mở';
      var counts = opts.map(function () { return 0; });
      var totalVotes = 0;
      Object.keys(votes).forEach(function (vid) {
        var idx = Number(votes[vid]);
        if (isFinite(idx) && idx >= 0 && idx < counts.length) {
          counts[idx]++;
          totalVotes++;
        }
      });
      var myChoice = (myVoterId && votes.hasOwnProperty(myVoterId)) ? Number(votes[myVoterId]) : -1;

      var optsHtml = opts.map(function (label, idx) {
        var c = counts[idx] || 0;
        var pct = totalVotes > 0 ? Math.round((c / totalVotes) * 100) : 0;
        var isMine = myChoice === idx;
        return '<button type="button" onclick="castPollVote(\'' + esc(pl.ID) + '\', ' + idx + ')" ' + (isOpen ? '' : 'disabled ') +
          'class="w-full text-left relative overflow-hidden rounded-xl border px-3 py-2 transition ' +
          (isMine ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-400' : 'border-slate-200 bg-white hover:border-amber-300') +
          (isOpen ? ' cursor-pointer' : ' opacity-85 cursor-default') + '">' +
          '<div class="absolute inset-y-0 left-0 ' + (isMine ? 'bg-emerald-200/50' : 'bg-amber-100/60') + ' transition-all" style="width:' + pct + '%"></div>' +
          '<div class="relative flex items-center justify-between gap-2 text-xs">' +
            '<span class="font-bold text-slate-800 flex items-center gap-1.5">' +
              (isMine ? '<i class="fa-solid fa-circle-check text-emerald-600"></i>' : '<i class="fa-regular fa-circle text-slate-400"></i>') +
              esc(label) +
            '</span>' +
            '<span class="font-extrabold text-slate-700 whitespace-nowrap">' + pct + '% <span class="font-semibold text-slate-500">(' + c + ' phiếu)</span></span>' +
          '</div>' +
        '</button>';
      }).join('');

      var adminBtns = state.isTreasurer
        ? '<div class="flex items-center gap-1">' +
            '<button type="button" onclick="togglePollStatus(\'' + esc(pl.ID) + '\')" class="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold">' + (isOpen ? 'Chốt sổ' : 'Mở lại') + '</button>' +
            '<button type="button" onclick="openPollModal(\'' + esc(meetingId) + '\', \'' + esc(pl.ID) + '\')" class="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-bold"><i class="fa-solid fa-pen"></i></button>' +
            '<button type="button" onclick="deletePoll(\'' + esc(pl.ID) + '\')" class="px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-bold"><i class="fa-solid fa-trash"></i></button>' +
          '</div>'
        : '';

      return '<div class="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-2">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex items-center gap-2 flex-wrap">' +
            '<span class="font-extrabold text-slate-800 text-xs">' + esc(pl.TieuDe) + '</span>' +
            '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ' + (isOpen ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600') + '">' + esc(pl.TrangThai || 'Đang mở') + '</span>' +
            '<span class="text-[11px] font-semibold text-slate-500">• ' + totalVotes + ' thành viên đã bầu</span>' +
          '</div>' +
          adminBtns +
        '</div>' +
        '<div class="space-y-1.5">' + optsHtml + '</div>' +
      '</div>';
    }).join('') +
  '</div>';
}

function openPollModal(meetingId, pollId) {
  var pl = pollId ? (state.data.meetingPolls || []).find(function (x) { return x.ID === pollId; }) : null;
  document.getElementById('pollModalTitle').textContent = pl ? 'Chỉnh sửa Bình chọn' : 'Tạo Bình chọn / Bầu chọn';
  document.getElementById('pollId').value = pl ? pl.ID : '';
  document.getElementById('pollMeetingId').value = meetingId || (pl ? pl.MeetingID : '');
  document.getElementById('pollTitle').value = pl ? (pl.TieuDe || '') : '';
  var opts = [];
  if (pl && pl.LuaChonJSON) {
    try { opts = JSON.parse(pl.LuaChonJSON); } catch (e) {}
  }
  document.getElementById('pollOptions').value = Array.isArray(opts) ? opts.join('\n') : '';
  openModal('pollModal');
}

function savePollForm() {
  var title = document.getElementById('pollTitle').value.trim();
  var rawOpts = document.getElementById('pollOptions').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  if (!title) return toast('Vui lòng nhập câu hỏi bình chọn!', 'warning');
  if (rawOpts.length < 2) return toast('Cần ít nhất 2 phương án (mỗi phương án 1 dòng)!', 'warning');
  var payload = {
    ID: document.getElementById('pollId').value,
    MeetingID: document.getElementById('pollMeetingId').value,
    TieuDe: title,
    options: rawOpts
  };
  callServer('saveMeetingPoll', [state.treasurerPin, payload], function () { closeModal('pollModal'); });
}

function castPollVote(pollId, optIdx) {
  var payload = {
    PollID: pollId,
    OptionIndex: optIdx,
    gatePhone: state.gatePhone || '',
    gate2FA: state.gate2FA || '',
    treasurerPin: state.treasurerPin || '',
    ThanhVienID: (state.gateMember && state.gateMember.ID) ? state.gateMember.ID : ''
  };
  callServer('castMeetingPollVote', [payload]);
}

function togglePollStatus(pollId) {
  callServer('toggleMeetingPollStatus', [state.treasurerPin, pollId]);
}

function deletePoll(pollId) {
  openConfirmModal('Xác nhận xóa mục bình chọn này?', function () {
    callServer('deleteMeetingPoll', [state.treasurerPin, pollId]);
  });
}

function openMeetingModal(id) {
  var mt = id ? (state.data.meetings || []).find(function (x) { return x.ID === id; }) : {};
  var meta = parseMeetingMeta(mt);
  document.getElementById('mtId').value = mt.ID || '';
  document.getElementById('mtName').value = mt.TenSuKien || '';
  document.getElementById('mtDate').value = meta.date || todayISO();
  document.getElementById('mtTime').value = meta.time || '10:30';
  document.getElementById('mtCost').value = (mt.DuKienChiPhi !== undefined && mt.DuKienChiPhi !== '' && Number(mt.DuKienChiPhi) === 0) ? '0' : (mt.DuKienChiPhi ? formatNumberVN(mt.DuKienChiPhi) : '');
  document.getElementById('mtLocation').value = mt.DiaDiem || '';
  document.getElementById('mtMapUrl').value = meta.mapUrl || '';
  document.getElementById('mtStatus').value = mt.TrangThai || 'Đang mở đăng ký';
  document.getElementById('mtDesc').value = meta.desc || '';
  openModal('meetingModal');
}

function saveMeetingForm() {
  var name = document.getElementById('mtName').value.trim();
  if (!name) return toast('Vui lòng nhập tên sự kiện!', 'warning');
  var dt = document.getElementById('mtDate').value || todayISO();
  var tm = (document.getElementById('mtTime') ? document.getElementById('mtTime').value : '').trim();
  var mapUrl = (document.getElementById('mtMapUrl') ? document.getElementById('mtMapUrl').value : '').trim();
  var desc = document.getElementById('mtDesc').value.trim();
  if (mapUrl) desc = (desc ? (desc + ' ') : '') + '[MAP:' + mapUrl + ']';
  var costRaw = document.getElementById('mtCost').value.trim();
  var payload = {
    ID: document.getElementById('mtId').value,
    TenSuKien: name,
    NgayToChuc: tm ? (dt + ' ' + tm) : dt,
    DiaDiem: document.getElementById('mtLocation').value.trim(),
    DuKienChiPhi: costRaw === '0' ? 0 : parseMoney(costRaw),
    TrangThai: document.getElementById('mtStatus').value,
    MoTa: desc
  };
  callServer('saveMeetingEvent', [state.treasurerPin, payload], function () { closeModal('meetingModal'); });
}

function openRsvpModal(meetingId) {
  var mt = (state.data.meetings || []).find(function (x) { return x.ID === meetingId; });
  if (!mt) return;
  document.getElementById('rsvpMeetingId').value = mt.ID;
  var mDate = mt.NgayToChuc || mt.Ngay || '';
  document.getElementById('rsvpMeetingTitle').textContent = (mt.TenSuKien || mt.TieuDe || 'Họp lớp') + (mDate ? (' (' + formatDateVN(mDate) + ')') : '');
  var defaultMemId = (state.gateMember && state.gateMember.ID) ? state.gateMember.ID : '';
  populateMemberSelect('rsvpMemberId', defaultMemId);
  var rsvpSel = document.getElementById('rsvpMemberId');
  if (rsvpSel) {
    var lockSelf = Boolean(!state.isTreasurer && defaultMemId);
    rsvpSel.disabled = lockSelf;
    rsvpSel.classList.toggle('opacity-75', lockSelf);
    rsvpSel.classList.toggle('cursor-not-allowed', lockSelf);
  }
  var existing = defaultMemId ? (state.data.meetingRsvps || []).find(function (r) {
    return String(r.MeetingID) === String(mt.ID) && String(r.ThanhVienID || '') === String(defaultMemId);
  }) : null;
  document.getElementById('rsvpStatus').value = existing ? (existing.TrangThaiThamGia || 'Tham gia') : 'Tham gia';
  document.getElementById('rsvpAdults').value = existing ? String(Number(existing.SoNguoiLon) || 1) : '1';
  document.getElementById('rsvpKids').value = existing ? String(Number(existing.SoTreEm) || 0) : '0';
  document.getElementById('rsvpNote').value = existing ? (existing.GhiChu || '') : '';
  openModal('rsvpModal');
}

function submitRsvpForm() {
  var memId = document.getElementById('rsvpMemberId').value;
  var mem = state.data.members.find(function (m) { return m.ID === memId; });
  if (!mem) return toast('Vui lòng chọn tên của bạn!', 'warning');
  var payload = {
    MeetingID: document.getElementById('rsvpMeetingId').value,
    ThanhVienID: mem.ID,
    TenThanhVien: mem.HoTen,
    TrangThaiThamGia: document.getElementById('rsvpStatus').value,
    SoNguoiLon: Number(document.getElementById('rsvpAdults').value) || 1,
    SoTreEm: Number(document.getElementById('rsvpKids').value) || 0,
    GhiChu: document.getElementById('rsvpNote').value.trim()
  };
  payload.gatePhone = state.gatePhone || '';
  payload.gate2FA = state.gate2FA || '';
  payload.treasurerPin = state.treasurerPin || '';
  callServer('submitMeetingRsvp', [payload], function () { closeModal('rsvpModal'); });
}

function pushMeetingToSplitter(meetingId) {
  var mt = (state.data.meetings || []).find(function (x) { return x.ID === meetingId; });
  if (!mt) return;
  var joined = (state.data.meetingRsvps || []).filter(function (r) { return r.MeetingID === meetingId && r.TrangThaiThamGia === 'Tham gia'; });
  if (joined.length === 0) return toast('Chưa có thành viên nào đăng ký tham gia sự kiện này!', 'warning');
  state.billParticipants = {};
  state.data.members.forEach(function (m) {
    var found = joined.find(function (r) { return r.ThanhVienID === m.ID; });
    if (found) {
      var w = (Number(found.SoNguoiLon) || 1) + (Number(found.SoTreEm) || 0) * 0.5;
      state.billParticipants[m.ID] = { checked: true, weight: w };
    } else {
      state.billParticipants[m.ID] = { checked: false, weight: 1 };
    }
  });
  var bt = document.getElementById('billTitle');
  if (bt) bt.value = mt.TenSuKien;
  var bd = document.getElementById('billDate');
  if (bd) bd.value = mt.NgayToChuc || todayISO();
  renderBillMemberSelector();
  recalcBill();
  switchTab('splitter');
  toast('Đã đẩy ' + joined.length + ' thành viên đăng ký sang công cụ Chia tiền!', 'success');
}

// --- B3: EMAIL REMINDER TRIGGER ---
function toggleReminderTrigger(enable) {
  callServer(enable ? 'setupReminderTrigger' : 'removeReminderTrigger', [state.treasurerPin]);
}
function testSendReminder() {
  callServer('testSendReminderNow', [state.treasurerPin]);
}
function runBackupNowAction() {
  callServer('runBackupNow', [state.treasurerPin]);
}
function toggleBackupTrigger(enable) {
  callServer(enable ? 'setupBackupTrigger' : 'removeBackupTrigger', [state.treasurerPin]);
}
function loadBackupsListAction() {
  if (!state.isTreasurer || !state.treasurerPin) return toast('Cần mở khóa quyền Thủ quỹ!', 'warning');
  var box = document.getElementById('backupListBox');
  if (box) {
    box.classList.remove('hidden');
    box.innerHTML = '<p class="text-slate-500"><i class="fa-solid fa-spinner fa-spin mr-1"></i>Đang tải danh sách bản sao lưu từ Drive...</p>';
  }
  google.script.run.withSuccessHandler(function (res) {
    if (!res || !res.success) {
      if (box) box.innerHTML = '<p class="text-rose-600 font-bold">' + esc((res && res.error) || 'Không tải được danh sách!') + '</p>';
      return;
    }
    var list = res.data || [];
    if (list.length === 0) {
      if (box) box.innerHTML = '<p class="text-slate-500 italic">Chưa có bản sao lưu nào trong thư mục Backup_So_Quy_Lop_9B.</p>';
      return;
    }
    var rows = list.map(function (b) {
      return '<div class="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-200">' +
        '<div><p class="font-bold text-slate-800">' + esc(b.name) + '</p><p class="text-[10px] text-slate-500">' + esc(b.createdAt) + '</p></div>' +
        '<div class="flex items-center gap-1.5">' +
          '<a href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]">Mở xem</a>' +
          '<button type="button" onclick="confirmRestoreBackup(\'' + esc(b.id) + '\', \'' + esc(b.name) + '\')" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px]">Khôi phục</button>' +
        '</div>' +
      '</div>';
    }).join('');
    if (box) box.innerHTML = '<div class="font-bold text-slate-700 mb-1">Các bản sao lưu gần nhất (' + list.length + '):</div><div class="space-y-1.5 max-h-56 overflow-y-auto">' + rows + '</div>';
  }).withFailureHandler(function (err) {
    if (box) box.innerHTML = '<p class="text-rose-600 font-bold">Lỗi: ' + esc(err && err.message ? err.message : String(err)) + '</p>';
  }).listBackups(state.treasurerPin);
}

function confirmRestoreBackup(fileId, name) {
  if (!state.isTreasurer || !state.treasurerPin) return toast('Cần mở khóa quyền Thủ quỹ!', 'warning');
  openConfirmModal('Khôi phục dữ liệu từ bản "' + name + '"? Hệ thống sẽ tự tạo 1 bản sao lưu an toàn hiện tại trước khi ghi đè các sheet dữ liệu.', function () {
    toast('Đang khôi phục dữ liệu từ bản sao lưu...', 'info');
    google.script.run.withSuccessHandler(function (res) {
      if (res && res.success) {
        toast(res.message || 'Đã khôi phục thành công!', 'success');
        reloadAllData();
      } else {
        toast((res && res.error) || 'Không thể khôi phục!', 'error');
      }
    }).withFailureHandler(function (err) {
      toast('Lỗi khôi phục: ' + (err && err.message ? err.message : String(err)), 'error');
    }).restoreFromBackup(state.treasurerPin, fileId);
  });
}

function openPrivateReceiptViewer(urlOrId) {
  if (!urlOrId) return toast('Không có ảnh chứng từ đính kèm.', 'warning');
  var body = document.getElementById('privateReceiptBody');
  var nameEl = document.getElementById('privateReceiptName');
  if (body) body.innerHTML = '<p class="text-slate-500 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Đang xác thực quyền &amp; tải ảnh chứng từ...</p>';
  if (nameEl) nameEl.textContent = '';
  openModal('privateReceiptModal');
  google.script.run.withSuccessHandler(function (res) {
    if (res && res.success && res.dataUrl) {
      if (body) body.innerHTML = '<img src="' + esc(res.dataUrl) + '" alt="Ảnh chứng từ" class="max-w-full max-h-[68vh] object-contain rounded-xl shadow-sm">';
      if (nameEl) nameEl.textContent = res.name || '';
    } else {
      var msg = (res && res.error) ? res.error : 'Không thể tải ảnh chứng từ.';
      if (body) body.innerHTML = '<p class="text-rose-600 font-bold text-center p-4">' + esc(msg) + '</p>';
      toast(msg, 'error');
    }
  }).withFailureHandler(function (err) {
    var msg = 'Lỗi tải ảnh: ' + (err && err.message ? err.message : String(err));
    if (body) body.innerHTML = '<p class="text-rose-600 font-bold text-center p-4">' + esc(msg) + '</p>';
    toast(msg, 'error');
  }).getReceiptImageData(urlOrId, state.treasurerPin || '', state.gatePhone || '', state.gate2FA || '');
}

function lockOldReceiptsAction() {
  if (!state.isTreasurer || !state.treasurerPin) return toast('Cần mở khóa quyền Thủ quỹ!', 'warning');
  openConfirmModal('Chuyển toàn bộ ảnh chứng từ cũ trong thư mục ChungTu_QuyLop9B sang chế độ Riêng tư (Private)?', function () {
    google.script.run.withSuccessHandler(function (res) {
      if (res && res.success) toast(res.message || 'Đã khóa riêng tư toàn bộ ảnh chứng từ!', 'success');
      else toast((res && res.error) || 'Lỗi khóa ảnh chứng từ!', 'error');
    }).withFailureHandler(function (err) {
      toast('Lỗi: ' + (err && err.message ? err.message : String(err)), 'error');
    }).lockExistingReceiptsPrivate(state.treasurerPin);
  });
}

function runDataHealthCheckAction() {
  if (!state.isTreasurer || !state.treasurerPin) return toast('Cần mở khóa quyền Thủ quỹ!', 'warning');
  var box = document.getElementById('dataHealthResultBox');
  var btn = document.getElementById('btnRunHealthCheck');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Đang quét...'; }
  if (box) {
    box.classList.remove('hidden');
    box.innerHTML = '<p class="text-slate-500 font-semibold"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Đang đối chiếu toàn bộ bảng dữ liệu trên Google Sheets...</p>';
  }
  google.script.run.withSuccessHandler(function (res) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-magnifying-glass-chart mr-1"></i> Quét dữ liệu ngay'; }
    if (!res || !res.success || !res.data) {
      if (box) box.innerHTML = '<p class="text-rose-600 font-bold">' + esc((res && res.error) || 'Không thể quét dữ liệu!') + '</p>';
      return toast((res && res.error) || 'Lỗi quét dữ liệu!', 'error');
    }
    var d = res.data;
    var okBadge = d.issuesCount === 0
      ? '<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-extrabold">An toàn • 0 sai lệch</span>'
      : '<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold">Cần rà soát • ' + d.issuesCount + ' mục</span>';
    var parts = [];
    parts.push('<div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">' +
      '<span class="font-extrabold text-slate-800">' + esc(res.message || '') + '</span>' + okBadge + '</div>');
    parts.push('<div class="grid grid-cols-3 gap-2 text-center">' +
      '<div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500 font-bold">TỔNG THU</div><div class="font-extrabold text-emerald-700">' + formatMoney(d.totalIncome || 0) + '</div></div>' +
      '<div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500 font-bold">TỔNG CHI</div><div class="font-extrabold text-rose-600">' + formatMoney(d.totalExpense || 0) + '</div></div>' +
      '<div class="p-2 rounded-xl bg-white border border-slate-200"><div class="text-[10px] text-slate-500 font-bold">SỐ DƯ HIỆN TẠI</div><div class="font-extrabold text-slate-800">' + formatMoney(d.balance || 0) + '</div></div>' +
      '</div>');
    parts.push('<p class="text-[11px] text-slate-500">Đã quét <b>' + (d.txCount || 0) + '</b> giao dịch (' + (d.inKindCount || 0) + ' hiện vật 0đ) &amp; <b>' + (d.memberCount || 0) + '</b> thành viên.</p>');
    function renderCheckRow(title, arr) {
      if (!arr || arr.length === 0) {
        return '<div class="flex items-center gap-1.5 text-emerald-700 font-semibold"><i class="fa-solid fa-circle-check"></i><span>' + esc(title) + ': Đạt (0 lỗi)</span></div>';
      }
      var listHtml = arr.map(function (item) { return '<li class="ml-4 list-disc text-slate-700">' + esc(item) + '</li>'; }).join('');
      return '<div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1"><div class="font-bold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>' + esc(title) + ' (' + arr.length + '):</div><ul class="text-[11px] space-y-0.5">' + listHtml + '</ul></div>';
    }
    parts.push(renderCheckRow('Giao dịch lệch cột Năm so với Ngày', d.txYearMismatch));
    parts.push(renderCheckRow('Giao dịch có số tiền <= 0 bất thường', d.txBadAmount));
    parts.push(renderCheckRow('Khoản Hiếu hỷ đã giải ngân nhưng chưa trừ Sổ Quỹ', d.unsyncedEvents));
    parts.push(renderCheckRow('Buổi Chia tiền có tiền dư nhưng chưa chuyển vào Quỹ', d.unsyncedBills));
    parts.push(renderCheckRow('Số điện thoại bị trùng giữa nhiều thành viên', d.dupPhones));
    parts.push(renderCheckRow('Giao dịch nghi trùng lặp (cùng Ngày + Loại + Số tiền + TV)', d.duplicateTxs));
    parts.push(renderCheckRow('Phiếu liên kết mồ côi hoặc lệch số tiền với Hiếu hỷ/Chia tiền', d.orphanLinks));
    parts.push(renderCheckRow('Dòng Chia tiền bị sai kiểu cột Tiền dư vào quỹ', d.badBillCols));
    parts.push(renderCheckRow('Giao dịch có Loại khác Thu/Chi', d.invalidTypes));
    parts.push(renderCheckRow('Giao dịch trỏ tới mã thành viên không tồn tại', d.orphanMembers));
    if (d.missingBirthCnt > 0) {
      parts.push('<div class="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-[11px] font-semibold"><i class="fa-solid fa-circle-info mr-1"></i>Có <b>' + d.missingBirthCnt + '</b> thành viên chưa điền Ngày sinh (họ sẽ dùng <b>Mã danh bạ lớp</b> để qua bước 2FA cho tới khi bổ sung ngày sinh).</div>');
    } else {
      parts.push('<div class="flex items-center gap-1.5 text-emerald-700 font-semibold"><i class="fa-solid fa-circle-check"></i><span>Ngày sinh 2FA: 100% thành viên đã có ngày sinh</span></div>');
    }
    if (box) box.innerHTML = parts.join('');
    toast(res.message || 'Đã quét xong!', d.issuesCount === 0 ? 'success' : 'warning');
  }).withFailureHandler(function (err) {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-magnifying-glass-chart mr-1"></i> Quét dữ liệu ngay'; }
    var m = 'Lỗi quét dữ liệu: ' + (err && err.message ? err.message : String(err));
    if (box) box.innerHTML = '<p class="text-rose-600 font-bold">' + esc(m) + '</p>';
    toast(m, 'error');
  }).runDataHealthCheck(state.treasurerPin);
}

// --- C1: BIỂU ĐỒ DÒNG TIỀN 12 THÁNG & TĂNG TRƯỞNG QUA CÁC NĂM ---
function renderCashflowCharts(year) {
  if (typeof Chart === 'undefined') return;
  var txs = state.data.transactions || [];
  var mInc = [0,0,0,0,0,0,0,0,0,0,0,0];
  var mExp = [0,0,0,0,0,0,0,0,0,0,0,0];
  var yearNet = {};
  txs.forEach(function (t) {
    var amt = Number(t.SoTien || 0);
    var y = getTxYearStr(t) || String(year);
    if (!yearNet[y]) yearNet[y] = 0;
    yearNet[y] += (t.Loai === 'Thu' ? amt : -amt);
    if (y === String(year) && t.Ngay) {
      var parts = String(t.Ngay).split('-');
      var mIdx = Number(parts[1]) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        if (t.Loai === 'Thu') mInc[mIdx] += amt;
        else mExp[mIdx] += amt;
      }
    }
  });
  var mCanvas = document.getElementById('monthlyCashflowChart');
  if (mCanvas) {
    if (state.monthlyChartInstance) state.monthlyChartInstance.destroy();
    state.monthlyChartInstance = new Chart(mCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ['T1','T2','T3','T4','T5','T6','T7','T8','T9','T10','T11','T12'],
        datasets: [
          { label: 'Thu', data: mInc, backgroundColor: '#10b981', borderRadius: 6, maxBarThickness: 18 },
          { label: 'Chi', data: mExp, backgroundColor: '#f43f5e', borderRadius: 6, maxBarThickness: 18 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(148, 163, 184, 0.16)' },
            ticks: { font: { size: 11, weight: '600' }, callback: function (v) { return fmtShortVND(v); } }
          },
          x: { grid: { display: false }, ticks: { font: { size: 11, weight: '600' } } }
        },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true, font: { size: 11, weight: '700' } } },
          tooltip: {
            callbacks: {
              label: function (c) { return ' ' + c.dataset.label + ': ' + fmtVND(c.parsed.y); }
            }
          }
        }
      }
    });
  }
  var yCanvas = document.getElementById('yearlyBalanceChart');
  if (yCanvas) {
    if (state.yearlyChartInstance) state.yearlyChartInstance.destroy();
    var years = Object.keys(yearNet).sort();
    if (years.length === 0) { years = [String(year)]; yearNet[String(year)] = 0; }
    var cum = 0;
    var cumData = years.map(function (y) { cum += yearNet[y]; return cum; });
    var isH = isHeritageThemeActive();
    var lineCol = isH ? '#9a742b' : (getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#0f766e');
    var fillCol = isH ? 'rgba(154, 116, 43, 0.16)' : 'rgba(15, 118, 110, 0.12)';
    state.yearlyChartInstance = new Chart(yCanvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: years,
        datasets: [{
          label: 'Số dư quỹ tích lũy (VNĐ)',
          data: cumData,
          borderColor: lineCol,
          backgroundColor: fillCol,
          borderWidth: 2.5,
          fill: true,
          tension: 0.35,
          pointRadius: 4,
          pointBackgroundColor: lineCol,
          pointBorderColor: '#ffffff',
          pointBorderWidth: 1.5
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            grid: { color: 'rgba(148, 163, 184, 0.16)' },
            ticks: { font: { size: 11, weight: '600' }, callback: function (v) { return fmtShortVND(v); } }
          },
          x: { grid: { display: false }, ticks: { font: { size: 11, weight: '600' } } }
        },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, usePointStyle: true, font: { size: 11, weight: '700' } } },
          tooltip: {
            callbacks: {
              label: function (c) { return ' Số dư cuối ' + c.label + ': ' + fmtVND(c.parsed.y); }
            }
          }
        }
      }
    });
  }
}

// --- C2: BỘ LỌC KHU VỰC ---
function populateMemberRegionFilter() {
  var sel = document.getElementById('memberRegionFilter');
  if (!sel) return;
  var cur = sel.value || 'all';
  var set = new Set();
  (state.data.members || []).forEach(function (m) {
    if (m.KhuVuc && String(m.KhuVuc).trim()) set.add(String(m.KhuVuc).trim());
  });
  var opts = '<option value="all">Tất cả khu vực</option>' + Array.from(set).sort().map(function (r) {
    return '<option value="' + esc(r) + '">' + esc(r) + '</option>';
  }).join('');
  sel.innerHTML = opts;
  if (cur === 'all' || set.has(cur)) sel.value = cur;

  var jobSel = document.getElementById('memberJobFilter');
  if (jobSel) {
    var curJob = jobSel.value || 'all';
    var jobSet = new Set();
    (state.data.members || []).forEach(function (m) {
      if (m.NgheNghiep && String(m.NgheNghiep).trim()) jobSet.add(String(m.NgheNghiep).trim());
    });
    jobSel.innerHTML = '<option value="all">Tất cả nghề nghiệp</option>' + Array.from(jobSet).sort().map(function (j) {
      return '<option value="' + esc(j) + '">' + esc(j) + '</option>';
    }).join('');
    if (curJob === 'all' || jobSet.has(curJob)) jobSel.value = curJob;
  }
}

  
// ============================================================================
// TỐI ƯU TỐC ĐỘ v7.8 (LAZY-LOAD THƯ VIỆN) & MA TRẬN NHẬP QUỸ NHIỀU NĂM (2023+)
// ============================================================================
function ensureLib(url, globalName, onReady) {
  if (typeof window[globalName] !== 'undefined') { onReady(); return; }
  showLoading('Đang tải công cụ xuất file...');
  var s = document.createElement('script');
  s.src = url;
  s.onload = function () { hideLoading(); onReady(); };
  s.onerror = function () { hideLoading(); toast('Không thể tải thư viện ' + globalName + ', kiểm tra mạng!', 'error'); };
  document.head.appendChild(s);
}

// Vẽ lại biểu đồ ngay khi Chart.js (defer) tải xong nếu bootApp chạy trước
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('load', function () {
    if (state.activeTab === 'dashboard' && typeof Chart !== 'undefined' && !state.chartInstance) {
      renderDashboard();
    }
  });
}

function detectEarliestDataYear() {
  var curY = new Date().getFullYear();
  var minY = curY;
  var found = false;
  ((state.data && state.data.transactions) ? state.data.transactions : []).forEach(function (t) {
    var y = parseInt(t.Nam || (t.Ngay ? String(t.Ngay).substring(0, 4) : ''), 10);
    if (!isNaN(y) && y >= 2000 && y <= 2035) {
      if (!found || y < minY) minY = y;
      found = true;
    }
  });
  var yq = getYearlyQuotasMap();
  Object.keys(yq).forEach(function (k) {
    var y = parseInt(k, 10);
    if (!isNaN(y) && y >= 2000 && y <= 2035) {
      if (!found || y < minY) minY = y;
      found = true;
    }
  });
  return found ? minY : 2023;
}

function onMatrixYearRangeInput() {
  var fEl = document.getElementById('matrixFromYear');
  var tEl = document.getElementById('matrixToYear');
  var fv = fEl ? String(fEl.value || '').trim() : '';
  var tv = tEl ? String(tEl.value || '').trim() : '';
  if (/^\d{4}$/.test(fv) && /^\d{4}$/.test(tv)) {
    var fn = Number(fv), tn = Number(tv);
    if (fn >= 2000 && fn <= 2035 && tn >= 2000 && tn <= 2035 && tn >= fn) {
      state.matrixRangeTouched = true;
      renderYearlyMatrix();
    }
  }
}

function getMatrixYears() {
  var fEl = document.getElementById('matrixFromYear');
  var tEl = document.getElementById('matrixToYear');
  var curY = new Date().getFullYear();
  var autoFrom = detectEarliestDataYear();
  if (fEl && (!state.matrixRangeTouched || !fEl.value)) {
    fEl.value = String(autoFrom);
  }
  if (tEl && !tEl.value) {
    tEl.value = String(Math.max(curY, autoFrom));
  }
  var fromY = Number(fEl ? fEl.value : autoFrom) || autoFrom;
  var toY = Number(tEl ? tEl.value : curY) || curY;
  if (toY < fromY) toY = fromY;
  if (toY - fromY > 15) toY = fromY + 15;
  var rangeEl = document.getElementById('matrixTitleRange');
  if (rangeEl) rangeEl.textContent = fromY + ' – ' + toY;
  var obEl = document.getElementById('matrixOpenBalYear');
  if (obEl) obEl.textContent = String(fromY);
  var arr = [];
  for (var y = fromY; y <= toY; y++) arr.push(String(y));
  return arr;
}

function getMatrixColQuota(year) {
  var qEl = document.getElementById('myq_' + year);
  if (qEl && String(qEl.value || '').trim() !== '') {
    var v = parseMoney(qEl.value);
    if (!isNaN(v) && v >= 0) return v;
  }
  return getQuotaForYear(year);
}

function getMatrixColDate(year) {
  var dEl = document.getElementById('myd_' + year);
  if (dEl && dEl.value) return dEl.value;
  return getDateForYear(year);
}

function collectMatrixYearlyConfigs() {
  var quotas = getYearlyQuotasMap();
  var dates = getYearlyDatesMap();
  getMatrixYears().forEach(function (y) {
    var qEl = document.getElementById('myq_' + y);
    var dEl = document.getElementById('myd_' + y);
    if (qEl && String(qEl.value || '').trim() !== '') {
      var qv = parseMoney(qEl.value);
      if (!isNaN(qv) && qv >= 0) quotas[y] = qv;
    }
    if (dEl && dEl.value) {
      dates[y] = dEl.value;
    }
  });
  return { quotas: quotas, dates: dates };
}

function saveMatrixYearlyConfigs() {
  var cfg = collectMatrixYearlyConfigs();
  callServer('saveYearlyConfig', [state.treasurerPin, cfg.quotas, cfg.dates], function () {
    if (state.data && state.data.settings) {
      state.data.settings.yearlyQuotas = JSON.stringify(cfg.quotas);
      state.data.settings.yearlyDates = JSON.stringify(cfg.dates);
    }
    renderAll();
  });
}

function toggleMatrixYearNoCollect(year) {
  var qEl = document.getElementById('myq_' + year);
  if (!qEl) return;
  var cur = parseMoney(qEl.value);
  var defAmt = parseMoney(document.getElementById('matrixDefaultAmt') ? document.getElementById('matrixDefaultAmt').value : '') || Number((state.data && state.data.settings && state.data.settings.annualQuota) || 500000);
  var nextVal = cur === 0 ? defAmt : 0;
  qEl.value = formatNumberVN(nextVal);
  // Cập nhật tạm vào state để renderYearlyMatrix phản ánh ngay, bấm "Lưu định mức & ngày các năm" để lưu lên Sheet
  var map = getYearlyQuotasMap();
  map[String(year)] = nextVal;
  if (state.data && state.data.settings) state.data.settings.yearlyQuotas = JSON.stringify(map);
  renderYearlyMatrix();
  toast(nextVal === 0 ? ('Đã chuyển năm ' + year + ' sang Không thu (0 đ). Nhớ bấm "Lưu định mức & ngày các năm"!') : ('Đã bật lại định mức năm ' + year + ': ' + fmtVND(nextVal)), 'info');
}

function onMatrixYearQuotaChange(year, inputEl) {
  if (String(inputEl.value || '').trim() !== '0') formatMoneyInput(inputEl);
  var newQ = String(inputEl.value || '').trim() === '0' ? 0 : (parseMoney(inputEl.value) || getQuotaForYear(year));
  document.querySelectorAll('.matrix-cell-cb[data-year="' + year + '"]').forEach(function (cb) {
    var key = cb.getAttribute('data-key');
    var inp = document.getElementById('mamt_' + key);
    if (inp) {
      var paidPrev = Number(cb.getAttribute('data-paid') || 0);
      var rem = paidPrev > 0 ? Math.max(0, newQ - paidPrev) : newQ;
      inp.placeholder = formatNumberVN(rem);
      if (cb.checked) inp.value = formatNumberVN(rem);
    }
  });
  updateMatrixSummary();
}

function renderYearlyMatrix() {
  var thead = document.getElementById('matrixThead');
  var tbody = document.getElementById('matrixTbody');
  if (!thead || !tbody) return;
  var years = getMatrixYears();
  var paidByYear = {};
  years.forEach(function (y) { paidByYear[y] = getPaidByMemberInYear(y); });

  var prevMatrixQ = state.matrixSearchQuery || '';
  var headHtml = '<tr><th class="py-2.5 px-3 font-extrabold text-slate-700 sticky left-0 bg-slate-100 z-20 align-top min-w-[215px]">' +
    '<div class="flex items-center justify-between gap-1 text-xs">' +
      '<span>Thành viên (<span id="matrixMemberCount">' + state.data.members.length + '</span>)</span>' +
    '</div>' +
    '<div class="relative mt-2">' +
      '<i class="fa-solid fa-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 text-[11px] pointer-events-none"></i>' +
      '<input type="text" id="matrixMemberSearch" value="' + esc(prevMatrixQ) + '" oninput="filterYearlyMatrixRows()" placeholder="Tìm kiếm tên..." class="w-full pl-7 pr-6 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-theme focus:ring-2 focus:ring-theme/15">' +
      '<button type="button" id="matrixMemberSearchClear" onclick="clearYearlyMatrixSearch()" class="' + (prevMatrixQ ? 'flex' : 'hidden') + ' absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600 text-[10px] items-center justify-center"><i class="fa-solid fa-xmark"></i></button>' +
    '</div>' +
    '<div id="matrixSearchHint" class="hidden text-[10px] font-semibold text-theme mt-1"></div>' +
  '</th>';
  years.forEach(function (y) {
    var colQuota = getQuotaForYear(y);
    var colDate = getDateForYear(y);
    var hasPaidInYear = Object.keys(paidByYear[y]).some(function (k) { return (paidByYear[y][k] || 0) > 0; });
    headHtml += '<th class="py-2.5 px-2 text-center min-w-[152px] align-top">' +
      '<div class="font-extrabold text-slate-800 text-xs">Năm ' + y + '</div>' +
      '<div class="mt-1.5 space-y-1 bg-white/90 p-1.5 rounded-xl border border-slate-200/90">' +
        '<div class="flex items-center gap-1" title="Định mức riêng năm ' + y + ' (VNĐ)">' +
          '<span class="text-[10px] font-bold text-slate-500 shrink-0">Mức:</span>' +
          '<input type="text" id="myq_' + y + '" value="' + formatNumberVN(colQuota) + '" oninput="onMatrixYearQuotaChange(\'' + y + '\', this)" class="w-full px-1.5 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-right text-[11px] font-extrabold text-theme focus:bg-white focus:outline-none">' +
        '</div>' +
        '<div class="flex items-center gap-1" title="Ngày tháng năm thu quỹ của cột năm ' + y + '">' +
          '<span class="text-[10px] font-bold text-slate-500 shrink-0">Ngày:</span>' +
          '<input type="date" id="myd_' + y + '" value="' + esc(colDate) + '" class="w-full px-1 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-700 focus:bg-white focus:outline-none">' +
        '</div>' +
      '</div>' +
      '<div class="flex flex-col items-center gap-0.5 mt-1.5">' +
        (colQuota === 0
          ? '<span class="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-extrabold">Không thu năm này</span>' +
            '<button type="button" onclick="toggleMatrixYearNoCollect(\'' + y + '\')" class="text-[10px] font-bold text-theme hover:underline cursor-pointer mt-0.5">Bật thu lại</button>'
          : '<label class="inline-flex items-center gap-1 text-[10px] font-bold text-theme cursor-pointer">' +
              '<input type="checkbox" onchange="toggleMatrixYearColumn(\'' + y + '\', this.checked)" class="accent-[var(--primary)]"> Chọn cả năm' +
            '</label>' +
            '<button type="button" onclick="toggleMatrixYearNoCollect(\'' + y + '\')" class="text-[10px] font-semibold text-sky-600 hover:text-sky-800 hover:underline cursor-pointer">Đặt Không thu (0đ)</button>') +
        (hasPaidInYear ? '<button type="button" onclick="confirmDeleteMatrixYear(\'' + y + '\')" class="text-[10px] font-bold text-rose-500 hover:text-rose-700 hover:underline cursor-pointer mt-0.5"><i class="fa-solid fa-trash-can mr-0.5"></i>Xóa cả năm</button>' : '') +
      '</div>' +
    '</th>';
  });
  headHtml += '</tr>';
  thead.innerHTML = headHtml;

  if (state.data.members.length === 0) {
    tbody.innerHTML = '<tr><td colspan="' + (years.length + 1) + '" class="py-6 text-center text-slate-400">Chưa có danh sách thành viên. Hãy nhập danh sách thành viên trước!</td></tr>';
    return;
  }

  tbody.innerHTML = state.data.members.map(function (m) {
    var safeName = esc(m.HoTen).replace(/'/g, '&#39;');
    var rowHtml = '<tr class="matrix-member-row hover:bg-slate-50" data-mname="' + esc(m.HoTen || '') + '" data-mnick="' + esc(m.BietDanh || '') + '"><td class="py-2 px-3 font-bold text-slate-800 whitespace-nowrap sticky left-0 bg-white z-10 border-r border-slate-100">' + esc(m.HoTen) + (m.BietDanh ? ' <span class="text-slate-400 font-normal">(' + esc(m.BietDanh) + ')</span>' : '') + '</td>';
    years.forEach(function (y) {
      var colQuota = getQuotaForYear(y);
      var paid = paidByYear[y][m.ID] || 0;
      var cellKey = m.ID + '_' + y;
      if (colQuota === 0 && paid === 0) {
        rowHtml += '<td class="py-2 px-2 text-center"><span class="text-[10px] font-semibold text-slate-400">— Không thu</span></td>';
      } else if (paid >= colQuota) {
        rowHtml += '<td class="py-2 px-2 text-center">' +
          '<button type="button" onclick="openEditMatrixCell(\'' + m.ID + '\', \'' + safeName + '\', \'' + y + '\', ' + paid + ')" title="Bấm để sửa số tiền hoặc xóa" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 hover:bg-emerald-200 text-emerald-700 font-bold text-[10px] whitespace-nowrap transition cursor-pointer">' +
            '<span>✓ ' + fmtVND(paid) + '</span>' +
            '<i class="fa-solid fa-pen text-[9px] opacity-70"></i>' +
          '</button>' +
        '</td>';
      } else {
        var placeholderAmt = paid > 0 ? formatNumberVN(Math.max(0, colQuota - paid)) : formatNumberVN(colQuota);
        rowHtml += '<td class="py-1.5 px-2 text-center">' +
          '<div class="inline-flex items-center gap-1.5">' +
            '<input type="checkbox" id="mcb_' + cellKey + '" class="matrix-cell-cb w-4 h-4 shrink-0 accent-[var(--primary)] cursor-pointer" data-mid="' + m.ID + '" data-mname="' + esc(m.HoTen) + '" data-year="' + y + '" data-paid="' + paid + '" data-key="' + cellKey + '" onchange="onMatrixCheckChange(\'' + cellKey + '\')">' +
            '<input type="text" id="mamt_' + cellKey + '" inputmode="numeric" placeholder="' + placeholderAmt + '" oninput="onMatrixAmountInput(this, \'' + cellKey + '\')" class="matrix-cell-amt w-24 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-theme text-right text-[11px] font-bold text-slate-700 focus:outline-none">' +
          '</div>' +
          (paid > 0 ? '<button type="button" onclick="openEditMatrixCell(\'' + m.ID + '\', \'' + safeName + '\', \'' + y + '\', ' + paid + ')" title="Bấm để sửa hoặc xóa khoản đã đóng" class="block mx-auto text-[10px] text-amber-700 hover:text-amber-900 hover:underline font-bold mt-0.5 cursor-pointer">Đã đóng ' + fmtVND(paid) + ' <i class="fa-solid fa-pen text-[8px]"></i></button>' : '') +
        '</td>';
      }
    });
    rowHtml += '</tr>';
    return rowHtml;
  }).join('');
  if (state.matrixSearchQuery) filterYearlyMatrixRows();
  updateMatrixSummary();
}

function filterYearlyMatrixRows() {
  var inp = document.getElementById('matrixMemberSearch');
  var q = inp ? String(inp.value || '').trim() : '';
  state.matrixSearchQuery = q;
  var clearBtn = document.getElementById('matrixMemberSearchClear');
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', !q);
    clearBtn.classList.toggle('flex', Boolean(q));
  }
  var rows = document.querySelectorAll('#matrixTbody tr.matrix-member-row');
  var total = rows.length;
  var visible = 0;
  rows.forEach(function (tr) {
    if (!q) {
      tr.style.display = '';
      visible++;
      return;
    }
    var nm = tr.getAttribute('data-mname') || '';
    var nk = tr.getAttribute('data-mnick') || '';
    var ok = smartVNMatch(nm, q) || (nk && smartVNMatch(nk, q));
    tr.style.display = ok ? '' : 'none';
    if (ok) visible++;
  });
  var cntEl = document.getElementById('matrixMemberCount');
  if (cntEl) cntEl.textContent = q ? (visible + '/' + total) : String(total);
  var hintEl = document.getElementById('matrixSearchHint');
  if (hintEl) {
    if (q) {
      hintEl.textContent = visible > 0 ? ('Đang lọc ' + visible + ' thành viên (ô đã tích vẫn giữ nguyên)') : 'Không tìm thấy tên phù hợp';
      hintEl.classList.remove('hidden');
    } else {
      hintEl.classList.add('hidden');
    }
  }
}

function clearYearlyMatrixSearch() {
  var inp = document.getElementById('matrixMemberSearch');
  if (inp) { inp.value = ''; inp.focus(); }
  filterYearlyMatrixRows();
}

function openEditMatrixCell(memberId, memberName, year, currentPaid) {
  document.getElementById('editMatrixMemId').value = memberId;
  document.getElementById('editMatrixMemName').value = memberName;
  document.getElementById('editMatrixYear').value = year;
  var memObj = (state.data && state.data.members) ? state.data.members.find(function (x) { return x.ID === memberId; }) : null;
  var grpCredits = memObj ? getMemberGroupCredits_(memObj).filter(function (g) { return String(g.Nam) === String(year); }) : [];
  var grpSum = grpCredits.reduce(function (s, g) { return s + (Number(g.SoTien) || 0); }, 0);
  var grpNoteHtml = grpSum > 0
    ? '<p class="mt-1.5 pt-1.5 border-t border-amber-200 text-[11px] font-semibold text-amber-800"><i class="fa-solid fa-circle-info mr-1"></i>Đã gồm <b>' + fmtVND(grpSum) + '</b> từ Thu gộp sự kiện (chỉ sửa được tại Sổ Thu-Chi). Nút <b>Xóa khoản này</b> chỉ xóa phần Quỹ định kỳ nhập riêng.</p>'
    : '';
  document.getElementById('editMatrixCellInfo').innerHTML = 'Thành viên: <span class="text-slate-900">' + esc(memberName) + '</span> • Năm <span class="text-theme">' + esc(year) + '</span>' + grpNoteHtml;
  document.getElementById('editMatrixAmt').value = formatNumberVN(currentPaid || 0);
  openModal('editMatrixCellModal');
  setTimeout(function () {
    var inp = document.getElementById('editMatrixAmt');
    if (inp) { inp.focus(); inp.select(); }
  }, 80);
}

function saveEditMatrixCell() {
  var memId = document.getElementById('editMatrixMemId').value;
  var memName = document.getElementById('editMatrixMemName').value;
  var yr = document.getElementById('editMatrixYear').value;
  var newAmt = parseMoney(document.getElementById('editMatrixAmt').value);
  closeModal('editMatrixCellModal');
  callServer('updateYearlyMatrixCell', [state.treasurerPin, memId, memName, yr, newAmt, 'Thủ quỹ']);
}

function deleteEditMatrixCell() {
  var memId = document.getElementById('editMatrixMemId').value;
  var memName = document.getElementById('editMatrixMemName').value;
  var yr = document.getElementById('editMatrixYear').value;
  closeModal('editMatrixCellModal');
  openConfirmModal('Xóa khoản nộp quỹ năm ' + yr + ' của ' + memName + ' để nhập lại?', function () {
    callServer('updateYearlyMatrixCell', [state.treasurerPin, memId, memName, yr, 0, 'Thủ quỹ']);
  });
}

function confirmDeleteMatrixYear(year) {
  openConfirmModal('Bạn chắc chắn muốn XÓA toàn bộ các khoản nộp quỹ năm ' + year + ' của cả lớp để nhập lại từ đầu?', function () {
    callServer('deleteYearlyMatrixColumn', [state.treasurerPin, year]);
  });
}

function onMatrixCheckChange(cellKey) {
  var cb = document.getElementById('mcb_' + cellKey);
  var inp = document.getElementById('mamt_' + cellKey);
  if (cb && inp) {
    var y = cb.getAttribute('data-year');
    if (cb.checked && !parseMoney(inp.value)) {
      inp.value = inp.placeholder || formatNumberVN(getMatrixColQuota(y));
    } else if (!cb.checked) {
      inp.value = '';
    }
  }
  updateMatrixSummary();
}

function onMatrixAmountInput(input, cellKey) {
  formatMoneyInput(input);
  var cb = document.getElementById('mcb_' + cellKey);
  if (cb) {
    cb.checked = parseMoney(input.value) > 0;
  }
  updateMatrixSummary();
}

function toggleMatrixYearColumn(year, checked) {
  var colDef = formatNumberVN(getMatrixColQuota(year));
  document.querySelectorAll('.matrix-cell-cb[data-year="' + year + '"]').forEach(function (cb) {
    var tr = cb.closest('tr');
    if (tr && tr.style.display === 'none') return;
    cb.checked = checked;
    var key = cb.getAttribute('data-key');
    var inp = document.getElementById('mamt_' + key);
    if (inp) {
      if (checked && !parseMoney(inp.value)) inp.value = inp.placeholder || colDef;
      else if (!checked) inp.value = '';
    }
  });
  updateMatrixSummary();
}

function updateMatrixSummary() {
  var cbs = document.querySelectorAll('.matrix-cell-cb:checked');
  var total = 0;
  cbs.forEach(function (cb) {
    var key = cb.getAttribute('data-key');
    var y = cb.getAttribute('data-year');
    var inp = document.getElementById('mamt_' + key);
    var v = inp ? parseMoney(inp.value) : 0;
    total += (v > 0 ? v : getMatrixColQuota(y));
  });
  var el = document.getElementById('matrixSummaryText');
  if (el) {
    el.textContent = cbs.length === 0 ? 'Chưa chọn ô nào' : ('Đã chọn ' + cbs.length + ' khoản (Tổng thu: ' + fmtVND(total) + ')');
  }
}

function submitYearlyMatrix() {
  var cbs = document.querySelectorAll('.matrix-cell-cb:checked');
  if (cbs.length === 0) return toast('Hãy tích chọn hoặc nhập số tiền ít nhất 1 ô!', 'warning');
  var cfg = collectMatrixYearlyConfigs();
  var entries = [];
  cbs.forEach(function (cb) {
    var key = cb.getAttribute('data-key');
    var y = cb.getAttribute('data-year');
    var inp = document.getElementById('mamt_' + key);
    var customVal = inp ? parseMoney(inp.value) : 0;
    var finalAmt = customVal > 0 ? customVal : getMatrixColQuota(y);
    if (finalAmt > 0) {
      entries.push({
        memberId: cb.getAttribute('data-mid'),
        memberName: cb.getAttribute('data-mname'),
        year: y,
        ngay: getMatrixColDate(y),
        amount: finalAmt,
        customInput: customVal > 0
      });
    }
  });
  if (entries.length === 0) return toast('Số tiền nhập phải lớn hơn 0!', 'warning');
  callServer('bulkImportYearlyMatrix', [state.treasurerPin, entries, 'Thủ quỹ', cfg.quotas, cfg.dates]);
}

function openOpeningBalance2023() {
  var fromY = Number(document.getElementById('matrixFromYear') ? document.getElementById('matrixFromYear').value : 0) || detectEarliestDataYear();
  openTxModal('Thu');
  document.getElementById('txNgay').value = fromY + '-01-01';
  if (typeof syncTxYearFromDate === 'function') syncTxYearFromDate();
  document.getElementById('txHangMuc').value = 'Thu khác';
  document.getElementById('txGhiChu').value = 'Tồn quỹ đầu kỳ kết chuyển từ ' + fromY;
  toast('Nhập tổng số tiền tồn quỹ đầu kỳ ' + fromY + ' rồi bấm Lưu giao dịch!', 'info');
}

  
// ============================================================================
function openTopAnnouncementModal(annObj) {
  var item = annObj || state.topAnnouncement;
  if (!item) return switchTab('rules');
  state.viewingAnnouncement = item;
  var isPinned = String(item.Ghim) === 'true';
  document.getElementById('annModalBadge').textContent = isPinned ? '📌 THÔNG BÁO GHIM QUAN TRỌNG' : '📢 THÔNG BÁO LỚP';
  document.getElementById('annModalTitle').textContent = item.TieuDe || 'Thông báo lớp';
  document.getElementById('annModalMeta').innerHTML = '<i class="fa-regular fa-calendar"></i> ' + esc(item.Ngay || '') + ' &nbsp;•&nbsp; <i class="fa-solid fa-user-pen"></i> ' + esc(item.NguoiDang || 'Ban liên lạc');
  document.getElementById('annModalBody').textContent = item.NoiDung || '';
  openModal('announcementDetailModal');
}
function copyTopAnnouncementZalo() {
  var item = state.viewingAnnouncement || state.topAnnouncement;
  if (!item) return toast('Chưa có thông báo để copy!', 'warning');
  var cls = (state.data.settings && state.data.settings.className) ? state.data.settings.className : 'Lớp 9B';
  var txt = '📢 THÔNG BÁO ' + cls.toUpperCase() + '\n' +
    '━━━━━━━━━━━━━━━\n' +
    '📌 ' + (item.TieuDe || '') + '\n\n' +
    (item.NoiDung || '') + '\n\n' +
    '🗓 ' + (item.Ngay || '') + ' — ' + (item.NguoiDang || 'Ban liên lạc');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(function () {
      toast('Đã copy thông báo! Dán thẳng vào nhóm Zalo lớp nhé.', 'success');
    }).catch(function () {
      toast('Không tự copy được, hãy chọn thủ công trong mục Nội quy & Thông báo.', 'warning');
    });
  } else {
    toast('Trình duyệt không hỗ trợ copy nhanh.', 'warning');
  }
}
function dismissAnnBanner() {
  state.annBannerDismissed = true;
  var b = document.getElementById('dashAnnBanner');
  if (b) b.classList.add('hidden');
  toast('Đã ẩn tạm trên máy bạn (vào Nội quy & Thông báo hoặc tải lại trang để xem lại).', 'info');
}

// ============================================================================
// TIỆN ÍCH MENU CHÍNH v7.8 (TRA CỨU NHANH, COPY CHÚC SINH NHẬT, TAB BIỂU ĐỒ)
// ============================================================================
function renderDashQuickLookup() {
  var inp = document.getElementById('dashQuickLookupInput');
  var box = document.getElementById('dashQuickLookupResult');
  var clr = document.getElementById('dashQuickLookupClear');
  if (!inp || !box) return;
  var q = (inp.value || '').trim().toLowerCase();
  if (clr) clr.classList.toggle('hidden', q.length === 0);
  if (!q) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  var quota = getQuotaForYear(state.selectedYear);
  var paidMap = getPaidByMemberInYear(state.selectedYear);
  var matches = (state.data.members || []).filter(function (m) {
    var hay = (m.HoTen + ' ' + (m.BietDanh || '') + ' ' + normalizeVNPhone(m.SDT)).toLowerCase();
    return hay.indexOf(q) !== -1;
  }).slice(0, 4);

  box.classList.remove('hidden');
  if (matches.length === 0) {
    box.innerHTML = '<p class="text-xs text-slate-400 italic px-2 py-1">Không tìm thấy thành viên nào khớp với "' + esc(inp.value) + '".</p>';
    return;
  }
  box.innerHTML = matches.map(function (m) {
    var paid = paidMap[m.ID] || 0;
    var rem = Math.max(0, quota - paid);
    var statusHtml = paid >= quota
      ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold">✓ Đã đóng đủ (' + fmtVND(paid) + ')</span>'
      : '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold">Còn thiếu ' + fmtVND(rem) + '</span>';
    return '<div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">' +
      '<div class="flex items-center gap-2.5 min-w-0 cursor-pointer" onclick="openMemberHistory(\'' + m.ID + '\')">' +
        '<div class="w-8 h-8 rounded-full ' + getAvatarColorClass(m.HoTen) + ' flex items-center justify-center font-extrabold text-[11px] shrink-0">' + esc(getMemberInitials(m.HoTen)) + '</div>' +
        '<div class="min-w-0">' +
          '<p class="font-extrabold text-slate-800 text-xs truncate">' + esc(m.HoTen) + (m.BietDanh ? ' <span class="text-slate-400 font-normal">(' + esc(m.BietDanh) + ')</span>' : '') + '</p>' +
          '<div class="mt-0.5">' + statusHtml + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="flex items-center gap-1.5 shrink-0">' +
        (rem > 0 ? '<button type="button" onclick="openPersonalQrModal(\'' + m.ID + '\')" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shadow-sm"><i class="fa-solid fa-qrcode mr-1"></i>QR đóng</button>' : '<button type="button" onclick="openMemberHistory(\'' + m.ID + '\')" class="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold">Lịch sử</button>') +
      '</div>' +
    '</div>';
  }).join('');
}
function clearDashQuickLookup() {
  var inp = document.getElementById('dashQuickLookupInput');
  if (inp) inp.value = '';
  renderDashQuickLookup();
}
function copyBirthdayWishZalo(memberName) {
  var cls = (state.data.settings && state.data.settings.className) ? state.data.settings.className : 'Lớp 9B';
  var msg = '🎂🎉 CHÚC MỪNG SINH NHẬT BẠN ' + String(memberName || '').toUpperCase() + '! 🎉🎂\n' +
    'Thay mặt tập thể ' + cls + ' chúc bạn bước sang tuổi mới thật nhiều sức khỏe, gia đình hạnh phúc, công việc hanh thông và vạn sự như ý nhé! ❤️🥳';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(msg).then(function () {
      toast('Đã copy lời chúc sinh nhật cho ' + memberName + '! Dán vào Zalo lớp nhé.', 'success');
    }).catch(function () {
      toast('Không tự copy được trên trình duyệt này.', 'warning');
    });
  } else {
    toast('Trình duyệt không hỗ trợ copy tự động.', 'warning');
  }
}
function switchDashChartTab(tab) {
  var cards = {
    monthly: document.getElementById('chartCardMonthly'),
    yearly: document.getElementById('chartCardYearly'),
    category: document.getElementById('chartCardCategory')
  };
  var btns = {
    monthly: document.getElementById('mChartTabMonthly'),
    yearly: document.getElementById('mChartTabYearly'),
    category: document.getElementById('mChartTabCategory')
  };
  ['monthly', 'yearly', 'category'].forEach(function (k) {
    var active = (k === tab);
    if (cards[k]) {
      if (k === 'category') {
        cards[k].classList.toggle('hidden', !active);
        cards[k].classList.toggle('flex', active);
        cards[k].classList.add('md:flex');
      } else {
        cards[k].classList.toggle('hidden', !active);
        cards[k].classList.add('md:block');
      }
    }
    if (btns[k]) {
      btns[k].className = active
        ? 'flex-1 py-2 rounded-xl text-xs font-extrabold bg-theme text-white shadow-sm transition'
        : 'flex-1 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-50 transition';
    }
  });
  setTimeout(function () {
    if (state.monthlyChartInstance) state.monthlyChartInstance.resize();
    if (state.yearlyChartInstance) state.yearlyChartInstance.resize();
    if (state.chartInstance) state.chartInstance.resize();
  }, 60);
}

// ============================================================================
// TIỆN ÍCH v7.8: NỚI RỘNG KHUNG SOẠN THẢO & IN SAO KÊ CUỐI NĂM CHUẨN A4
// ============================================================================
function toggleExpandModal(boxId, textareaId, btn) {
  var box = document.getElementById(boxId);
  var ta = document.getElementById(textareaId);
  if (!box) return;
  var isExpanded = box.getAttribute('data-expanded') === '1';
  if (!isExpanded) {
    box.classList.remove('max-w-xl');
    box.classList.add('max-w-4xl');
    if (ta) { ta.style.height = '52vh'; }
    box.setAttribute('data-expanded', '1');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-down-left-and-up-right-to-center"></i> <span>Thu gọn</span>';
  } else {
    box.classList.remove('max-w-4xl');
    box.classList.add('max-w-xl');
    if (ta) { ta.style.height = ''; }
    box.setAttribute('data-expanded', '0');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-up-right-and-down-left-from-center"></i> <span>Nới rộng</span>';
  }
}

// ========================================================================
// BÁO CÁO THU - CHI TỔNG KẾT TÁCH TỪNG NĂM + IN PDF / EXCEL / WORD / ZALO (v7.8)
// ========================================================================
function canViewReportDetails() {
  return Boolean(
    state.isTreasurer ||
    state.hasMemberAccess ||
    (state.data && state.data.access && state.data.access.canViewContacts) ||
    (state.data && state.data.settings && String(state.data.settings.publicContactOpen) === 'true')
  );
}

function isReportAnonymized() {
  if (!canViewReportDetails()) return true;
  var cb = document.getElementById('repAnonymizeNames');
  return Boolean(cb && cb.checked);
}

function isReportIncludeMembers() {
  if (!canViewReportDetails()) return false;
  var cb = document.getElementById('repIncludeMembers');
  return cb ? Boolean(cb.checked) : true;
}

function maskReportPerson(name, idx) {
  if (!isReportAnonymized()) return name || '';
  if (!name) return '';
  return 'Thành viên #' + (idx != null ? (idx + 1) : '***');
}

function parseJsonSetting(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    var obj = JSON.parse(String(raw));
    return (obj && typeof obj === 'object') ? obj : {};
  } catch (e) {
    return {};
  }
}

function computeYearlyReportData() {
  var allTx = (state.data && state.data.transactions) ? state.data.transactions : [];
  var members = (state.data && state.data.members) ? state.data.members : [];
  var s = (state.data && state.data.settings) ? state.data.settings : {};
  var yearSet = {};
  allTx.forEach(function (t) {
    var y = parseInt(getTxYearStr(t), 10);
    if (!isNaN(y) && y >= 1990 && y <= 2100) yearSet[String(y)] = true;
  });
  var yq = parseJsonSetting(s.yearlyQuotas);
  var yd = parseJsonSetting(s.yearlyDates);
  Object.keys(yq).forEach(function (k) { if (/^\d{4}$/.test(k)) yearSet[k] = true; });
  Object.keys(yd).forEach(function (k) { if (/^\d{4}$/.test(k)) yearSet[k] = true; });
  var curY = String(state.selectedYear || new Date().getFullYear());
  yearSet[curY] = true;

  var years = Object.keys(yearSet).sort(function (a, b) { return Number(a) - Number(b); });
  var byYear = {};
  var runningBal = 0;
  var totalIncAll = 0;
  var totalExpAll = 0;

  years.forEach(function (y) {
    var openBal = runningBal;
    var yTx = allTx.filter(function (t) { return getTxYearStr(t) === y; }).sort(function (a, b) {
      var d = String(a.Ngay || '').localeCompare(String(b.Ngay || ''));
      if (d !== 0) return d;
      return String(a.ID || '').localeCompare(String(b.ID || ''));
    });
    var inc = 0, exp = 0;
    var incCatMap = {}, expCatMap = {};
    var txBal = openBal;
    var txWithBal = yTx.map(function (t) {
      var amt = Number(t.SoTien) || 0;
      var cat = t.HangMuc || 'Khác';
      if (t.Loai === 'Thu') {
        inc += amt;
        txBal += amt;
        if (!isInKindGiftTx(t)) {
          if (!incCatMap[cat]) incCatMap[cat] = { name: cat, count: 0, amount: 0 };
          incCatMap[cat].count++;
          incCatMap[cat].amount += amt;
        }
      } else {
        exp += amt;
        txBal -= amt;
        if (!expCatMap[cat]) expCatMap[cat] = { name: cat, count: 0, amount: 0 };
        expCatMap[cat].count++;
        expCatMap[cat].amount += amt;
      }
      return {
        ID: t.ID,
        Ngay: t.Ngay,
        Nam: t.Nam,
        Loai: t.Loai,
        HangMuc: cat,
        Nguon: t.Nguon || '',
        ThanhVienID: t.ThanhVienID,
        TenThanhVien: t.TenThanhVien || '',
        SoTien: amt,
        GhiChu: t.GhiChu || '',
        balanceAfter: txBal
      };
    });

    var net = inc - exp;
    var closeBal = openBal + net;
    runningBal = closeBal;
    totalIncAll += inc;
    totalExpAll += exp;

    var incCats = Object.keys(incCatMap).map(function (k) {
      var o = incCatMap[k];
      o.pct = inc > 0 ? Math.round((o.amount / inc) * 1000) / 10 : 0;
      return o;
    }).sort(function (a, b) { return b.amount - a.amount; });

    var expCats = Object.keys(expCatMap).map(function (k) {
      var o = expCatMap[k];
      o.pct = exp > 0 ? Math.round((o.amount / exp) * 1000) / 10 : 0;
      return o;
    }).sort(function (a, b) { return b.amount - a.amount; });

    var quota = getQuotaForYear(y);
    var paidMap = getPaidByMemberInYear(y);
    var fullCnt = 0, partialCnt = 0, unpaidCnt = 0;
    var memList = members.map(function (m, idx) {
      var deceased = isDeceasedMember(m);
      var p = paidMap[m.ID] || 0;
      var rem = deceased ? 0 : Math.max(0, quota - p);
      var status = (quota === 0 || deceased) ? 'exempt' : (p >= quota ? 'full' : (p > 0 ? 'partial' : 'unpaid'));
      if (status === 'full') fullCnt++;
      else if (status === 'partial') partialCnt++;
      else if (status === 'unpaid') unpaidCnt++;
      return {
        idx: idx,
        ID: m.ID,
        HoTen: m.HoTen || '',
        BietDanh: m.BietDanh || '',
        paid: p,
        rem: rem,
        status: status
      };
    });

    byYear[y] = {
      year: y,
      quota: quota,
      openBal: openBal,
      income: inc,
      expense: exp,
      net: net,
      closeBal: closeBal,
      txList: txWithBal,
      incomeByCat: incCats,
      expenseByCat: expCats,
      fullCount: fullCnt,
      partialCount: partialCnt,
      unpaidCount: unpaidCnt,
      totalMembers: members.length,
      membersList: memList
    };
  });

  return {
    years: years,
    byYear: byYear,
    totalIncome: totalIncAll,
    totalExpense: totalExpAll,
    currentBalance: runningBal
  };
}

function selectReportYear(y) {
  state.reportYear = String(y);
  renderYearlyReports();
}

function groupReportYearsForDisplay_(years, byYear) {
  var items = [];
  var emptyRun = [];
  var flushEmpty = function () {
    if (emptyRun.length === 0) return;
    var firstY = emptyRun[0];
    var lastY = emptyRun[emptyRun.length - 1];
    var firstR = byYear[firstY];
    var lastR = byYear[lastY];
    items.push({
      isMergedEmpty: true,
      years: emptyRun.slice(),
      startYear: firstY,
      endYear: lastY,
      openBal: firstR ? firstR.openBal : 0,
      closeBal: lastR ? lastR.closeBal : 0,
      quota: firstR ? firstR.quota : 0
    });
    emptyRun = [];
  };
  years.forEach(function (y) {
    var r = byYear[y];
    var isEmpty = r && r.txList.length === 0 && r.income === 0 && r.expense === 0;
    if (isEmpty) {
      emptyRun.push(y);
    } else {
      flushEmpty();
      items.push({ isMergedEmpty: false, year: y, data: r });
    }
  });
  flushEmpty();
  return items;
}

function renderYearlyReports() {
  var data = computeYearlyReportData();
  state._lastReportData = data;
  var years = data.years;
  if (!state.reportYear || (state.reportYear !== 'ALL' && !data.byYear[state.reportYear])) {
    state.reportYear = data.byYear[String(state.selectedYear)] ? String(state.selectedYear) : (years[years.length - 1] || 'ALL');
  }
  var sel = state.reportYear;
  var canDetail = canViewReportDetails();
  var anon = isReportAnonymized();
  var incMem = isReportIncludeMembers();

  // Privacy UI
  var banner = document.getElementById('reportPrivacyBanner');
  var controls = document.getElementById('reportPrivacyControls');
  if (banner) banner.classList.toggle('hidden', canDetail);
  if (controls) controls.classList.toggle('hidden', !canDetail);

  // Year pills
  var pillsEl = document.getElementById('reportYearPills');
  if (pillsEl) {
    var pillsHtml = '<button type="button" onclick="selectReportYear(\'ALL\')" class="px-3 py-1.5 rounded-xl text-xs font-extrabold transition ' +
      (sel === 'ALL' ? 'bg-theme text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200') + '">Tất cả năm (' + years.length + ')</button>';
    years.forEach(function (y) {
      var active = sel === y;
      var yrData = data.byYear[y];
      var isEmptyYr = yrData && yrData.txList.length === 0 && yrData.income === 0 && yrData.expense === 0;
      var pillCls = active
        ? 'bg-theme text-white shadow-sm'
        : (isEmptyYr
          ? 'bg-slate-100/80 text-slate-400 border border-dashed border-slate-300 hover:bg-slate-200/70'
          : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100');
      pillsHtml += '<button type="button" onclick="selectReportYear(\'' + y + '\')" title="' + (isEmptyYr ? 'Năm không phát sinh thu chi' : 'Năm có giao dịch thu chi') + '" class="px-3 py-1.5 rounded-xl text-xs font-extrabold transition ' + pillCls + '">' + y + '</button>';
    });
    pillsEl.innerHTML = pillsHtml;
  }

  // KPI cards
  var kpiEl = document.getElementById('reportKpiCards');
  if (kpiEl) {
    if (sel === 'ALL') {
      var firstY = years[0] || '';
      var lastY = years[years.length - 1] || '';
      kpiEl.innerHTML =
        '<div class="rounded-2xl p-4 bg-slate-800 text-white shadow-sm">' +
          '<div class="text-[11px] font-bold uppercase opacity-75">Giai đoạn tổng kết</div>' +
          '<div class="text-xl sm:text-2xl font-extrabold mt-1">' + esc(firstY) + ' – ' + esc(lastY) + '</div>' +
          '<div class="text-[11px] opacity-75 mt-1">' + years.length + ' năm hoạt động</div>' +
        '</div>' +
        '<div class="rounded-2xl p-4 bg-emerald-50 border border-emerald-200 text-emerald-900">' +
          '<div class="text-[11px] font-bold uppercase text-emerald-700">Tổng thu toàn kỳ</div>' +
          '<div class="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-1">+' + fmtVND(data.totalIncome) + '</div>' +
          '<div class="text-[11px] text-emerald-600 mt-1">Lũy kế tất cả các năm</div>' +
        '</div>' +
        '<div class="rounded-2xl p-4 bg-rose-50 border border-rose-200 text-rose-900">' +
          '<div class="text-[11px] font-bold uppercase text-rose-700">Tổng chi toàn kỳ</div>' +
          '<div class="text-xl sm:text-2xl font-extrabold text-rose-700 mt-1">-' + fmtVND(data.totalExpense) + '</div>' +
          '<div class="text-[11px] text-rose-600 mt-1">Lũy kế tất cả các năm</div>' +
        '</div>' +
        '<div class="rounded-2xl p-4 bg-theme text-white shadow-sm">' +
          '<div class="text-[11px] font-bold uppercase opacity-80">Tồn quỹ hiện tại</div>' +
          '<div class="text-xl sm:text-2xl font-extrabold mt-1">' + fmtVND(data.currentBalance) + '</div>' +
          '<div class="text-[11px] opacity-80 mt-1">Số dư kết chuyển đến nay</div>' +
        '</div>';
    } else {
      var yr = data.byYear[sel];
      kpiEl.innerHTML =
        '<div class="rounded-2xl p-4 bg-slate-800 text-white shadow-sm">' +
          '<div class="text-[11px] font-bold uppercase opacity-75">Tồn đầu năm ' + esc(sel) + '</div>' +
          '<div class="text-xl sm:text-2xl font-extrabold mt-1">' + fmtVND(yr.openBal) + '</div>' +
          '<div class="text-[11px] opacity-75 mt-1">Chuyển từ năm trước</div>' +
        '</div>' +
        '<div class="rounded-2xl p-4 bg-emerald-50 border border-emerald-200 text-emerald-900">' +
          '<div class="text-[11px] font-bold uppercase text-emerald-700">Tổng thu năm ' + esc(sel) + '</div>' +
          '<div class="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-1">+' + fmtVND(yr.income) + '</div>' +
          '<div class="text-[11px] text-emerald-600 mt-1">Định mức: ' + fmtVND(yr.quota) + '/người</div>' +
        '</div>' +
        '<div class="rounded-2xl p-4 bg-rose-50 border border-rose-200 text-rose-900">' +
          '<div class="text-[11px] font-bold uppercase text-rose-700">Tổng chi năm ' + esc(sel) + '</div>' +
          '<div class="text-xl sm:text-2xl font-extrabold text-rose-700 mt-1">-' + fmtVND(yr.expense) + '</div>' +
          '<div class="text-[11px] text-rose-600 mt-1">Chênh lệch: ' + (yr.net >= 0 ? '+' : '') + fmtVND(yr.net) + '</div>' +
        '</div>' +
        '<div class="rounded-2xl p-4 bg-theme text-white shadow-sm">' +
          '<div class="text-[11px] font-bold uppercase opacity-80">Tồn cuối năm ' + esc(sel) + '</div>' +
          '<div class="text-xl sm:text-2xl font-extrabold mt-1">' + fmtVND(yr.closeBal) + '</div>' +
          '<div class="text-[11px] opacity-80 mt-1">' + (yr.quota === 0 ? 'Năm không thu quỹ (0 đ)' : ('Đóng đủ: ' + yr.fullCount + '/' + yr.totalMembers + ' bạn')) + '</div>' +
        '</div>';
    }
  }

  // All-years comparison table
  var allBody = document.getElementById('reportAllYearsBody');
  if (allBody) {
    var rowsHtml = years.map(function (y) {
      var r = data.byYear[y];
      var isSel = sel === y;
      var isEmptyYr = r.txList.length === 0 && r.income === 0 && r.expense === 0;
      var netCls = isEmptyYr ? 'text-slate-400' : (r.net >= 0 ? 'text-emerald-700' : 'text-rose-600');
      var rowCls = isSel
        ? 'bg-teal-50/80 font-extrabold'
        : (isEmptyYr ? 'bg-slate-50/60 text-slate-500 hover:bg-slate-100/70' : 'hover:bg-slate-50');
      var statusBadge = isEmptyYr
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-600">Không thu chi</span>'
        : (r.quota === 0
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800">Không thu</span>'
          : ('<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ' + (r.fullCount === r.totalMembers && r.totalMembers > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700') + '">' + r.fullCount + '/' + r.totalMembers + '</span>'));
      return '<tr onclick="selectReportYear(\'' + y + '\')" class="cursor-pointer transition ' + rowCls + '">' +
        '<td class="py-2.5 px-3 font-extrabold ' + (isEmptyYr && !isSel ? 'text-slate-500' : 'text-slate-800') + ' whitespace-nowrap">' + (isSel ? '<i class="fa-solid fa-caret-right text-theme mr-1"></i>' : '') + 'Năm ' + esc(y) + '</td>' +
        '<td class="py-2.5 px-3 text-right ' + (isEmptyYr ? 'text-slate-400' : 'text-slate-600') + ' whitespace-nowrap">' + fmtVND(r.quota) + '</td>' +
        '<td class="py-2.5 px-3 text-right ' + (isEmptyYr ? 'text-slate-500' : 'text-slate-700') + ' whitespace-nowrap">' + fmtVND(r.openBal) + '</td>' +
        '<td class="py-2.5 px-3 text-right ' + (isEmptyYr ? 'text-slate-400' : 'text-emerald-700 font-bold') + ' whitespace-nowrap">+' + fmtVND(r.income) + '</td>' +
        '<td class="py-2.5 px-3 text-right ' + (isEmptyYr ? 'text-slate-400' : 'text-rose-600 font-bold') + ' whitespace-nowrap">-' + fmtVND(r.expense) + '</td>' +
        '<td class="py-2.5 px-3 text-right font-bold whitespace-nowrap ' + netCls + '">' + (r.net >= 0 ? '+' : '') + fmtVND(r.net) + '</td>' +
        '<td class="py-2.5 px-3 text-right font-extrabold ' + (isEmptyYr ? 'text-slate-600' : 'text-theme') + ' whitespace-nowrap">' + fmtVND(r.closeBal) + '</td>' +
        '<td class="py-2.5 px-3 text-center whitespace-nowrap">' + statusBadge + '</td>' +
      '</tr>';
    }).join('');
    rowsHtml += '<tr class="bg-slate-100/90 font-extrabold text-slate-900 border-t-2 border-slate-200">' +
      '<td class="py-2.5 px-3" colspan="3">TỔNG CỘNG TOÀN KỲ (' + years.length + ' NĂM)</td>' +
      '<td class="py-2.5 px-3 text-right text-emerald-700">+' + fmtVND(data.totalIncome) + '</td>' +
      '<td class="py-2.5 px-3 text-right text-rose-700">-' + fmtVND(data.totalExpense) + '</td>' +
      '<td class="py-2.5 px-3 text-right">' + (data.currentBalance >= 0 ? '+' : '') + fmtVND(data.currentBalance) + '</td>' +
      '<td class="py-2.5 px-3 text-right text-theme">' + fmtVND(data.currentBalance) + '</td>' +
      '<td class="py-2.5 px-3 text-center">—</td>' +
    '</tr>';
    allBody.innerHTML = rowsHtml;
  }

  // Selected year detail block
  var detailWrap = document.getElementById('reportSelectedYearDetail');
  if (detailWrap) {
    if (sel === 'ALL') {
      detailWrap.classList.add('hidden');
      return;
    }
    detailWrap.classList.remove('hidden');
  }

  var cur = data.byYear[sel];
  if (!cur) return;

  // Category breakdown
  var incTitle = document.getElementById('reportIncomeCatTitle');
  var expTitle = document.getElementById('reportExpenseCatTitle');
  if (incTitle) incTitle.innerHTML = '<i class="fa-solid fa-arrow-trend-up"></i><span>Cơ cấu Nguồn Thu năm ' + esc(sel) + ' (+' + fmtVND(cur.income) + ')</span>';
  if (expTitle) expTitle.innerHTML = '<i class="fa-solid fa-arrow-trend-down"></i><span>Cơ cấu Khoản Chi năm ' + esc(sel) + ' (-' + fmtVND(cur.expense) + ')</span>';

  var incCatEl = document.getElementById('reportIncomeCatList');
  if (incCatEl) {
    var reportInKind = cur.txList.filter(isInKindGiftTx);
    var cashHtml = cur.incomeByCat.length === 0
      ? (reportInKind.length === 0 ? '<p class="text-slate-400 italic py-2">Chưa có khoản thu trong năm ' + esc(sel) + '.</p>' : '')
      : cur.incomeByCat.map(function (c) {
          return '<div class="space-y-1">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="font-bold text-slate-700">' + esc(c.name) + ' <span class="text-slate-400 font-normal">(' + c.count + ' khoản)</span></span>' +
              '<span class="font-extrabold text-emerald-700 whitespace-nowrap">' + fmtVND(c.amount) + ' <span class="text-[10px] text-slate-400 font-semibold">(' + c.pct + '%)</span></span>' +
            '</div>' +
            '<div class="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full bg-emerald-500" style="width:' + Math.min(100, c.pct) + '%"></div></div>' +
          '</div>';
        }).join('');
    var giftBlockHtml = '';
    if (reportInKind.length > 0) {
      giftBlockHtml = '<div class="mt-2.5 pt-2.5 border-t border-dashed border-amber-300 space-y-1.5">' +
        '<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">' +
          '<span class="font-extrabold text-amber-800"><i class="fa-solid fa-gift mr-1"></i>Tài trợ hiện vật • Trao tay (' + reportInKind.length + ' phần quà)</span>' +
          '<span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">0 đ • Hiện vật</span>' +
        '</div>' +
        reportInKind.map(function (g) {
          var gWho = g.TenThanhVien ? (anon ? 'Thành viên lớp' : g.TenThanhVien) : 'Mạnh thường quân';
          return '<div class="flex items-start justify-between gap-2 px-2.5 py-1 rounded-lg bg-amber-50/50 text-[11px] text-amber-900">' +
            '<span class="min-w-0"><b>' + esc(gWho) + '</b>' + (g.GhiChu ? (' — ' + esc(g.GhiChu)) : '') + '</span>' +
            '<span class="shrink-0 text-amber-700 font-semibold">' + esc(formatDateVN(g.Ngay)) + '</span>' +
          '</div>';
        }).join('') +
      '</div>';
    }
    incCatEl.innerHTML = cashHtml + giftBlockHtml;
  }

  var expCatEl = document.getElementById('reportExpenseCatList');
  if (expCatEl) {
    expCatEl.innerHTML = cur.expenseByCat.length === 0
      ? '<p class="text-slate-400 italic py-2">Chưa có khoản chi trong năm ' + esc(sel) + '.</p>'
      : cur.expenseByCat.map(function (c) {
          return '<div class="space-y-1">' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="font-bold text-slate-700">' + esc(c.name) + ' <span class="text-slate-400 font-normal">(' + c.count + ' khoản)</span></span>' +
              '<span class="font-extrabold text-rose-600 whitespace-nowrap">' + fmtVND(c.amount) + ' <span class="text-[10px] text-slate-400 font-semibold">(' + c.pct + '%)</span></span>' +
            '</div>' +
            '<div class="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full bg-rose-500" style="width:' + Math.min(100, c.pct) + '%"></div></div>' +
          '</div>';
        }).join('');
  }

  // Transactions table
  var txTitle = document.getElementById('reportTxTitle');
  var txTypeFilterEl = document.getElementById('reportTxTypeFilter');
  var txTypeFilter = txTypeFilterEl ? txTypeFilterEl.value : '';
  var filteredTx = cur.txList.filter(function (t) { return !txTypeFilter || t.Loai === txTypeFilter; });
  if (txTitle) txTitle.innerHTML = '<i class="fa-solid fa-list-check text-theme"></i><span>Chi tiết Thu – Chi năm ' + esc(sel) + ' (' + filteredTx.length + ' giao dịch)</span>';

  var txBody = document.getElementById('reportTxBody');
  if (txBody) {
    if (filteredTx.length === 0) {
      txBody.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-400">Chưa có giao dịch phù hợp trong năm ' + esc(sel) + '.</td></tr>';
    } else {
      txBody.innerHTML = filteredTx.map(function (t, i) {
        var isThu = t.Loai === 'Thu';
        var isGift = isInKindGiftTx(t);
        var personLabel = t.TenThanhVien ? (anon ? 'Thành viên lớp' : t.TenThanhVien) : '';
        var desc = personLabel ? (personLabel + (t.GhiChu ? ' — ' + t.GhiChu : '')) : (t.GhiChu || '—');
        return '<tr class="hover:bg-slate-50">' +
          '<td class="py-2 px-3 whitespace-nowrap text-slate-600">' + esc(formatDateVN(t.Ngay)) + '</td>' +
          '<td class="py-2 px-3 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ' + (isGift ? 'bg-amber-100 text-amber-800' : (isThu ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700')) + '">' + (isGift ? '🎁 Hiện vật' : esc(t.Loai)) + '</span></td>' +
          '<td class="py-2 px-3 font-semibold text-slate-700">' + esc(t.HangMuc) + '</td>' +
          '<td class="py-2 px-3 text-slate-600">' + esc(desc) + '</td>' +
          '<td class="py-2 px-3 text-right font-extrabold whitespace-nowrap ' + (isGift ? 'text-amber-700' : (isThu ? 'text-emerald-700' : 'text-rose-600')) + '">' + (isGift ? '🎁 0 đ' : ((isThu ? '+' : '-') + fmtVND(t.SoTien))) + '</td>' +
          '<td class="py-2 px-3 text-right font-bold text-slate-700 whitespace-nowrap">' + fmtVND(t.balanceAfter) + '</td>' +
        '</tr>';
      }).join('');
    }
  }

  // Member payment status card
  var memCard = document.getElementById('reportMembersCard');
  var memTitle = document.getElementById('reportMembersTitle');
  var memBadge = document.getElementById('reportMembersSummaryBadge');
  var memContent = document.getElementById('reportMembersContent');
  if (memCard && memContent) {
    if (memTitle) memTitle.innerHTML = '<i class="fa-solid fa-users-viewfinder text-theme"></i><span>Tình hình đóng quỹ thành viên năm ' + esc(sel) + ' (Định mức: ' + fmtVND(cur.quota) + ')</span>';
    if (memBadge) memBadge.textContent = cur.quota === 0 ? 'Năm không thu quỹ (0 đ)' : ('Đủ: ' + cur.fullCount + ' • 1 phần: ' + cur.partialCount + ' • Chưa đóng: ' + cur.unpaidCount);
    if (!canDetail) {
      memCard.classList.remove('hidden');
      memContent.innerHTML = '<div class="p-6 text-center space-y-2 bg-slate-50/70">' +
        '<i class="fa-solid fa-lock text-2xl text-amber-500"></i>' +
        '<p class="text-xs font-bold text-slate-700">Danh sách đóng quỹ chi tiết từng thành viên đang được bảo mật.</p>' +
        '<p class="text-[11px] text-slate-500">Tổng cộng năm ' + esc(sel) + ': <b>' + cur.fullCount + '/' + cur.totalMembers + '</b> bạn đã hoàn thành định mức ' + fmtVND(cur.quota) + '.</p>' +
        '<button type="button" onclick="openMemberCodeModal()" class="mt-1 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold">🔑 Nhập mã thành viên để xem chi tiết</button>' +
      '</div>';
    } else if (!incMem) {
      memCard.classList.add('hidden');
    } else {
      memCard.classList.remove('hidden');
      var mRows = cur.membersList.map(function (m, idx) {
        var displayName = anon ? ('Thành viên #' + (idx + 1)) : (esc(m.HoTen) + (m.BietDanh ? ' <span class="text-slate-400 font-normal">(' + esc(m.BietDanh) + ')</span>' : ''));
        var badge = m.status === 'full'
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-700">✓ Đã đóng đủ</span>'
          : (m.status === 'partial'
            ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-700">Đóng 1 phần</span>'
            : (m.status === 'exempt'
              ? (m.paid > 0
                ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-700">✓ Đã đóng (Ra nhập)</span>'
                : (cur.quota === 0
                  ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-700">Không thu (0 đ)</span>'
                  : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Miễn thu</span>'))
              : '<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700">Chưa đóng</span>'));
        return '<tr class="hover:bg-slate-50">' +
          '<td class="py-2 px-3 text-center text-slate-500">' + (idx + 1) + '</td>' +
          '<td class="py-2 px-3 font-bold text-slate-800">' + displayName + '</td>' +
          '<td class="py-2 px-3 text-right font-bold text-emerald-700">' + fmtVND(m.paid) + '</td>' +
          '<td class="py-2 px-3 text-right font-bold ' + (m.rem > 0 ? 'text-rose-600' : 'text-slate-400') + '">' + fmtVND(m.rem) + '</td>' +
          '<td class="py-2 px-3 text-center">' + badge + '</td>' +
        '</tr>';
      }).join('');
      memContent.innerHTML = '<table class="w-full text-xs text-left">' +
        '<thead class="bg-slate-50 text-slate-600 font-extrabold uppercase text-[10px] sticky top-0 z-10">' +
          '<tr><th class="py-2.5 px-3 text-center w-12">STT</th><th class="py-2.5 px-3">Họ và tên</th><th class="py-2.5 px-3 text-right">Đã đóng</th><th class="py-2.5 px-3 text-right">Còn thiếu</th><th class="py-2.5 px-3 text-center">Trạng thái</th></tr>' +
        '</thead>' +
        '<tbody class="divide-y divide-slate-100">' + mRows + '</tbody>' +
      '</table>';
    }
  }

  renderReportMemberMatrix_(data);
}
function buildPrintableReportBodyHtml(mode) {
  var data = computeYearlyReportData();
  var s = (state.data && state.data.settings) ? state.data.settings : {};
  var cls = s.className || 'Lớp 9B';
  var cohort = s.cohort || '1999 - 2023';
  var todayVN = formatDateVN(todayISO());
  var anon = isReportAnonymized();
  var incMem = isReportIncludeMembers();

  var targetYears = [];
  if (mode === 'all' || state.reportYear === 'ALL') {
    targetYears = data.years.slice();
  } else {
    var y = state.reportYear || String(state.selectedYear || new Date().getFullYear());
    if (data.byYear[y]) targetYears = [y];
    else targetYears = data.years.slice(-1);
  }

  var html = '';

  // Nếu in nhiều năm -> Trang 1 là Bảng tổng hợp các năm
  if (targetYears.length > 1) {
    html += '<div class="hdr">' +
      '<h1>BÁO CÁO TỔNG KẾT THU – CHI QUỸ ' + esc(cls) + ' (' + esc(targetYears[0]) + ' – ' + esc(targetYears[targetYears.length - 1]) + ')</h1>' +
      '<p>Niên khóa ' + esc(cohort) + ' • Ngày lập báo cáo: ' + esc(todayVN) + (anon ? ' • Chế độ bảo mật (ẩn danh thành viên)' : '') + '</p>' +
    '</div>' +
    '<div class="kpis">' +
      '<div class="kpi"><div class="lbl">Số năm tổng kết</div><div class="val">' + targetYears.length + ' năm</div></div>' +
      '<div class="kpi"><div class="lbl">Tổng thu toàn kỳ</div><div class="val" style="color:#059669">+' + fmtVND(data.totalIncome) + '</div></div>' +
      '<div class="kpi"><div class="lbl">Tổng chi toàn kỳ</div><div class="val" style="color:#e11d48">-' + fmtVND(data.totalExpense) + '</div></div>' +
      '<div class="kpi"><div class="lbl">Tồn quỹ hiện tại</div><div class="val" style="color:#0f766e">' + fmtVND(data.currentBalance) + '</div></div>' +
    '</div>' +
    '<h2>BẢNG TỔNG HỢP KẾT CHUYỂN TỪNG NĂM</h2>' +
    '<table><thead><tr><th>Năm</th><th>Định mức</th><th>Tồn đầu năm</th><th>Tổng thu</th><th>Tổng chi</th><th>Chênh lệch</th><th>Tồn cuối năm</th><th>Đóng đủ</th></tr></thead><tbody>' +
    targetYears.map(function (y) {
      var r = data.byYear[y];
      var isEmptyYr = r.txList.length === 0 && r.income === 0 && r.expense === 0;
      var stCell = isEmptyYr ? 'Không thu chi' : (r.quota === 0 ? 'Không thu' : (r.fullCount + '/' + r.totalMembers));
      return '<tr' + (isEmptyYr ? ' style="background:#f8fafc;color:#64748b"' : '') + '><td style="text-align:center;font-weight:700">' + esc(y) + '</td>' +
        '<td style="text-align:right">' + fmtVND(r.quota) + '</td>' +
        '<td style="text-align:right">' + fmtVND(r.openBal) + '</td>' +
        '<td style="text-align:right;' + (isEmptyYr ? '' : 'color:#059669;font-weight:700') + '">+' + fmtVND(r.income) + '</td>' +
        '<td style="text-align:right;' + (isEmptyYr ? '' : 'color:#e11d48;font-weight:700') + '">-' + fmtVND(r.expense) + '</td>' +
        '<td style="text-align:right;font-weight:700">' + (r.net >= 0 ? '+' : '') + fmtVND(r.net) + '</td>' +
        '<td style="text-align:right;' + (isEmptyYr ? 'font-weight:700' : 'color:#0f766e;font-weight:800') + '">' + fmtVND(r.closeBal) + '</td>' +
        '<td style="text-align:center">' + stCell + '</td></tr>';
    }).join('') +
    '<tr style="background:#f1f5f9;font-weight:800"><td colspan="3">TỔNG CỘNG TOÀN KỲ</td><td style="text-align:right;color:#059669">+' + fmtVND(data.totalIncome) + '</td><td style="text-align:right;color:#e11d48">-' + fmtVND(data.totalExpense) + '</td><td style="text-align:right">' + (data.currentBalance >= 0 ? '+' : '') + fmtVND(data.currentBalance) + '</td><td style="text-align:right;color:#0f766e">' + fmtVND(data.currentBalance) + '</td><td style="text-align:center">—</td></tr>' +
    '</tbody></table>';
  }

  // Chi tiết từng năm có phát sinh thu/chi (tách trang riêng mỗi năm; bỏ qua trang trống khi in trọn bộ)
  var detailYears = targetYears.length > 1
    ? targetYears.filter(function (y) {
        var r = data.byYear[y];
        return r && (r.txList.length > 0 || r.income > 0 || r.expense > 0);
      })
    : targetYears;
  detailYears.forEach(function (y, yIdx) {
    var r = data.byYear[y];
    var breakStyle = (targetYears.length > 1 || yIdx > 0) ? ' style="page-break-before:always;"' : '';
    var cashIncCats = r.incomeByCat.filter(function (c) { return String(c.name || '').trim() !== 'Tài trợ hiện vật (0 đ)'; });
    var inKindGifts = r.txList.filter(isInKindGiftTx);
    var incCatRows = cashIncCats.length === 0
      ? '<tr><td colspan="3" style="text-align:center;color:#64748b">Không có phát sinh thu tiền</td></tr>'
      : cashIncCats.map(function (c) {
          return '<tr><td>' + esc(c.name) + ' (' + c.count + ')</td><td style="text-align:right;font-weight:700;color:#059669">' + fmtVND(c.amount) + '</td><td style="text-align:right">' + c.pct + '%</td></tr>';
        }).join('');
    var inKindBox = '';
    if (inKindGifts.length > 0) {
      var giftLines = inKindGifts.map(function (g, gi) {
        var gName = g.TenThanhVien ? (anon ? 'Thành viên lớp' : g.TenThanhVien) : 'Mạnh thường quân';
        return '<tr><td style="text-align:center;width:36px">' + (gi + 1) + '</td><td style="width:82px">' + esc(formatDateVN(g.Ngay)) + '</td><td style="width:170px"><b>' + esc(gName) + '</b></td><td>' + esc(g.GhiChu || 'Quà hiện vật') + '</td><td style="text-align:center;width:95px;color:#b45309;font-weight:700">Hiện vật (0 đ)</td></tr>';
      }).join('');
      inKindBox = '<div style="margin:10px 0 12px 0;padding:8px 10px;border:1px solid #f59e0b;border-radius:6px;background:#fffbeb;">' +
        '<div style="font-size:12px;font-weight:700;color:#92400e;margin-bottom:6px;">🎁 Ghi nhận Tài trợ hiện vật năm ' + esc(y) + ' (' + inKindGifts.length + ' phần quà — không cộng vào tồn quỹ tiền)</div>' +
        '<table style="margin:0;border-color:#fde68a;"><thead><tr><th style="background:#fef3c7;color:#92400e;">STT</th><th style="background:#fef3c7;color:#92400e;">Ngày</th><th style="background:#fef3c7;color:#92400e;">Thành viên</th><th style="background:#fef3c7;color:#92400e;">Chi tiết hiện vật</th><th style="background:#fef3c7;color:#92400e;">Ghi nhận</th></tr></thead><tbody>' + giftLines + '</tbody></table>' +
      '</div>';
    }
    var expCatRows = r.expenseByCat.length === 0
      ? '<tr><td colspan="3" style="text-align:center;color:#64748b">Không có phát sinh chi</td></tr>'
      : r.expenseByCat.map(function (c) {
          return '<tr><td>' + esc(c.name) + ' (' + c.count + ')</td><td style="text-align:right;font-weight:700;color:#e11d48">' + fmtVND(c.amount) + '</td><td style="text-align:right">' + c.pct + '%</td></tr>';
        }).join('');

    var txRows = r.txList.length === 0
      ? '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:10px">Chưa có giao dịch phát sinh trong năm ' + esc(y) + '.</td></tr>'
      : r.txList.map(function (t) {
          var isGiftTx = isInKindGiftTx(t);
          var color = isGiftTx ? '#b45309' : (t.Loai === 'Thu' ? '#059669' : '#e11d48');
          var pName = t.TenThanhVien ? (anon ? 'Thành viên lớp' : t.TenThanhVien) : '';
          var desc = pName ? (pName + (t.GhiChu ? ' - ' + t.GhiChu : '')) : (t.GhiChu || '');
          var typeLabel = isGiftTx ? 'Hiện vật' : t.Loai;
          var amtLabel = isGiftTx ? '0 đ' : ((t.Loai === 'Thu' ? '+' : '-') + fmtVND(t.SoTien));
          return '<tr><td>' + esc(formatDateVN(t.Ngay)) + '</td><td style="text-align:center;font-weight:700;color:' + color + '">' + esc(typeLabel) + '</td><td>' + esc(t.HangMuc) + '</td><td>' + esc(desc) + '</td><td style="text-align:right;font-weight:700;color:' + color + '">' + amtLabel + '</td><td style="text-align:right">' + fmtVND(t.balanceAfter) + '</td></tr>';
        }).join('');

    var memSection = '';
    if (incMem) {
      var memRows = r.membersList.map(function (m, i) {
        var nm = anon ? ('Thành viên #' + (i + 1)) : ('<b>' + esc(m.HoTen) + '</b>' + (m.BietDanh ? ' (' + esc(m.BietDanh) + ')' : ''));
        var st = m.status === 'full'
          ? '<span style="color:#059669;font-weight:700">Đã đóng đủ</span>'
          : (m.status === 'partial'
            ? '<span style="color:#d97706;font-weight:700">Đóng 1 phần</span>'
            : (m.status === 'exempt'
              ? (m.paid > 0
                ? '<span style="color:#059669;font-weight:700">Đã đóng (Ra nhập)</span>'
                : (r.quota === 0
                  ? '<span style="color:#0369a1;font-weight:600">Không thu (0 đ)</span>'
                  : '<span style="color:#64748b;font-weight:600">Miễn thu</span>'))
              : '<span style="color:#e11d48;font-weight:700">Chưa đóng</span>'));
        return '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + nm + '</td><td style="text-align:right">' + fmtVND(m.paid) + '</td><td style="text-align:right">' + fmtVND(m.rem) + '</td><td style="text-align:center">' + st + '</td></tr>';
      }).join('');
      var quotaSub = r.quota === 0 ? 'Năm không thu quỹ' : ('Đủ: ' + r.fullCount + '/' + r.totalMembers);
      memSection = '<h2>III. Tình hình đóng quỹ thành viên năm ' + esc(y) + ' (Định mức: ' + fmtVND(r.quota) + '/người • ' + quotaSub + ')</h2>' +
        '<table><thead><tr><th style="width:36px">STT</th><th>Họ và tên</th><th style="width:115px">Đã đóng</th><th style="width:115px">Còn thiếu</th><th style="width:105px">Trạng thái</th></tr></thead><tbody>' + memRows + '</tbody></table>';
    }

    html += '<div' + breakStyle + '>' +
      '<div class="hdr">' +
        '<h1>BÁO CÁO QUYẾT TOÁN THU – CHI QUỸ ' + esc(cls) + ' — NĂM ' + esc(y) + '</h1>' +
        '<p>Niên khóa ' + esc(cohort) + ' • Định mức năm ' + esc(y) + ': ' + fmtVND(r.quota) + '/người • Ngày lập: ' + esc(todayVN) + '</p>' +
      '</div>' +
      '<div class="kpis">' +
        '<div class="kpi"><div class="lbl">Tồn đầu năm ' + esc(y) + '</div><div class="val">' + fmtVND(r.openBal) + '</div></div>' +
        '<div class="kpi"><div class="lbl">Tổng thu năm ' + esc(y) + '</div><div class="val" style="color:#059669">+' + fmtVND(r.income) + '</div></div>' +
        '<div class="kpi"><div class="lbl">Tổng chi năm ' + esc(y) + '</div><div class="val" style="color:#e11d48">-' + fmtVND(r.expense) + '</div></div>' +
        '<div class="kpi"><div class="lbl">Tồn cuối năm ' + esc(y) + '</div><div class="val" style="color:#0f766e">' + fmtVND(r.closeBal) + '</div></div>' +
      '</div>' +
      '<h2>I. Tổng hợp cơ cấu Thu – Chi theo hạng mục năm ' + esc(y) + '</h2>' +
      '<table style="border:0;margin-bottom:10px"><tr>' +
        '<td style="width:50%;vertical-align:top;border:0;padding:0 6px 0 0"><table><thead><tr><th>Nguồn thu</th><th style="width:105px">Số tiền</th><th style="width:52px">Tỷ lệ</th></tr></thead><tbody>' + incCatRows + '</tbody></table></td>' +
        '<td style="width:50%;vertical-align:top;border:0;padding:0 0 0 6px"><table><thead><tr><th>Khoản chi</th><th style="width:105px">Số tiền</th><th style="width:52px">Tỷ lệ</th></tr></thead><tbody>' + expCatRows + '</tbody></table></td>' +
      '</tr></table>' +
      inKindBox +
      '<h2>II. Chi tiết phát sinh Thu – Chi năm ' + esc(y) + ' (' + r.txList.length + ' giao dịch)</h2>' +
      '<table><thead><tr><th style="width:78px">Ngày</th><th style="width:48px">Loại</th><th style="width:120px">Hạng mục</th><th>Thành viên / Nội dung</th><th style="width:105px">Số tiền</th><th style="width:105px">Tồn lũy kế</th></tr></thead><tbody>' + txRows + '</tbody></table>' +
      memSection +
      '<div class="sigs">' +
        '<div><b>NGƯỜI LẬP BIỂU / THỦ QUỸ</b><br><i style="font-size:11px;color:#64748b">(Ký, ghi rõ họ tên)</i><br><br><br><br></div>' +
        '<div><b>TM. BAN LIÊN LẠC LỚP</b><br><i style="font-size:11px;color:#64748b">(Ký, ghi rõ họ tên)</i><br><br><br><br></div>' +
      '</div>' +
    '</div>';
  });

  return { html: html, years: targetYears, cls: cls };
}

function getPrintableReportCss() {
  return 'body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:20px;line-height:1.45;font-size:12.5px}' +
    '.hdr{text-align:center;border-bottom:2px solid #0f766e;padding-bottom:10px;margin-bottom:14px}' +
    '.hdr h1{margin:0;font-size:18px;color:#0f766e;text-transform:uppercase}' +
    '.hdr p{margin:4px 0 0;color:#475569;font-size:11.5px}' +
    '.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px}' +
    '.kpi{border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;background:#f8fafc}' +
    '.kpi .lbl{font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700}' +
    '.kpi .val{font-size:15px;font-weight:800;margin-top:3px}' +
    'h2{font-size:13px;margin:14px 0 6px;color:#0f172a;border-left:4px solid #0f766e;padding-left:8px}' +
    'table{width:100%;border-collapse:collapse;font-size:11.5px;margin-bottom:10px}' +
    'th,td{border:1px solid #cbd5e1;padding:5px 7px}' +
    'th{background:#f1f5f9;font-weight:700}' +
    '.sigs{display:grid;grid-template-columns:1fr 1fr;margin-top:24px;text-align:center;page-break-inside:avoid}' +
    '.no-print{text-align:right;margin-bottom:12px;display:flex;justify-content:flex-end;gap:8px}' +
    '.btn-print{background:#0f766e;color:#fff;border:0;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer}' +
    '@media print{.no-print{display:none} body{margin:10mm}}';
}

function printYearlyReport(mode) {
  var built = buildPrintableReportBodyHtml(mode);
  var title = built.years.length > 1
    ? ('Bao_Cao_Tong_Ket_Quy_' + built.cls + '_' + built.years[0] + '_' + built.years[built.years.length - 1])
    : ('Bao_Cao_Quy_' + built.cls + '_Nam_' + (built.years[0] || ''));
  var w = window.open('', '_blank', 'width=960,height=800');
  if (!w) return toast('Trình duyệt đang chặn cửa sổ bật lên (Pop-up). Hãy cho phép Pop-up để in Báo cáo A4!', 'warning');
  w.document.write(
    '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>' + esc(title) + '</title>' +
    '<style>' + getPrintableReportCss() + '</style></head><body>' +
    '<div class="no-print"><button class="btn-print" onclick="window.print()">🖨️ In / Lưu PDF khổ A4</button></div>' +
    built.html +
    '</body></html>'
  );
  w.document.close();
}

function exportYearlyReportWord(mode) {
  var built = buildPrintableReportBodyHtml(mode);
  var fileName = built.years.length > 1
    ? ('Bao_Cao_Tong_Ket_Quy_Lop_9B_' + built.years[0] + '_' + built.years[built.years.length - 1] + '.doc')
    : ('Bao_Cao_Quy_Lop_9B_Nam_' + (built.years[0] || state.selectedYear) + '.doc');
  // Word dùng table 4 cột cho KPI thay vì CSS grid để hiển thị chuẩn trên MS Word
  var wordBody = built.html
    .replace(/<div class="kpis">/g, '<table style="width:100%;border-collapse:separate;border-spacing:6px;border:0;margin-bottom:12px"><tr>')
    .replace(/<div class="kpi">/g, '<td style="width:25%;border:1px solid #cbd5e1;background:#f8fafc;padding:8px">')
    .replace(/<\/div><\/div><div class="kpi">/g, '</div></td><td style="width:25%;border:1px solid #cbd5e1;background:#f8fafc;padding:8px">')
    .replace(/<\/div><\/div><\/div>/g, '</div></td></tr></table>')
    .replace(/<div class="sigs">/g, '<table style="width:100%;border:0;margin-top:24px;text-align:center"><tr><td style="width:50%;border:0">')
    .replace(/<\/div><div><b>TM\./g, '</td><td style="width:50%;border:0"><b>TM.')
    .replace(/<br><br><br><br><\/div><\/div>/g, '<br><br><br><br></td></tr></table>');

  var docHtml = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
    '<head><meta charset="utf-8"><title>' + esc(fileName) + '</title>' +
    '<style>@page{size:A4;margin:1.5cm} body{font-family:"Times New Roman",Arial,sans-serif;font-size:12pt;color:#0f172a;line-height:1.4} ' +
    '.hdr{text-align:center;border-bottom:2px solid #0f766e;padding-bottom:8px;margin-bottom:12px} ' +
    '.hdr h1{font-size:15pt;color:#0f766e;margin:0} .hdr p{font-size:10.5pt;color:#475569;margin:4px 0 0} ' +
    'h2{font-size:12pt;color:#0f766e;margin:14px 0 6px} ' +
    'table{width:100%;border-collapse:collapse;font-size:10.5pt;margin-bottom:10px} ' +
    'th,td{border:1px solid #94a3b8;padding:5px 6px} th{background:#f1f5f9;font-weight:bold} ' +
    '.lbl{font-size:9pt;color:#64748b;text-transform:uppercase;font-weight:bold} .val{font-size:12pt;font-weight:bold;margin-top:3px}</style></head><body>' +
    wordBody + '</body></html>';

  var blob = new Blob(['\ufeff' + docHtml], { type: 'application/msword;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
  toast('Đã tải file Word (' + fileName + ') — mở bằng Word/Docs để chỉnh sửa thoải mái!', 'success');
}

function exportYearlyReportExcel(mode) {
  ensureLib('https://cdn.sheetjs.com/xlsx-0.20.2/package/xlsx.full.min.js', 'XLSX', function () {
    var data = computeYearlyReportData();
    var anon = isReportAnonymized();
    var incMem = isReportIncludeMembers();
    var wb = XLSX.utils.book_new();

    // Sheet 1: Tổng hợp tất cả các năm
    var sumAoa = [
      ['BÁO CÁO TỔNG HỢP THU - CHI QUỸ LỚP TÁCH TỪNG NĂM'],
      ['Ngày xuất:', formatDateVN(todayISO()), anon ? 'Chế độ bảo mật: Ẩn danh thành viên' : 'Chế độ: Đầy đủ (không gồm SĐT/Địa chỉ)'],
      [],
      ['Năm', 'Định mức (VNĐ)', 'Tồn đầu năm (VNĐ)', 'Tổng thu (VNĐ)', 'Tổng chi (VNĐ)', 'Chênh lệch (VNĐ)', 'Tồn cuối năm (VNĐ)', 'Đóng đủ', 'Tổng TV']
    ];
    data.years.forEach(function (y) {
      var r = data.byYear[y];
      var isEmptyX = r.txList.length === 0 && r.income === 0 && r.expense === 0;
      var statusCellX = isEmptyX ? 'Không thu chi' : (r.quota === 0 ? 'Không thu' : r.fullCount);
      sumAoa.push([Number(y), r.quota, r.openBal, r.income, r.expense, r.net, r.closeBal, statusCellX, r.totalMembers]);
    });
    sumAoa.push(['TỔNG TOÀN KỲ', '', '', data.totalIncome, data.totalExpense, data.currentBalance, data.currentBalance, '', '']);
    var wsSum = XLSX.utils.aoa_to_sheet(sumAoa);
    wsSum['!cols'] = [{ wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 10 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, wsSum, 'Tong_Hop_Cac_Nam');

    // Các sheet tách riêng từng năm
    var targetYears = (mode === 'single' && state.reportYear && state.reportYear !== 'ALL' && data.byYear[state.reportYear])
      ? [state.reportYear]
      : data.years;

    targetYears.forEach(function (y) {
      var r = data.byYear[y];
      var aoa = [
        ['BÁO CÁO QUYẾT TOÁN QUỸ NĂM ' + y],
        ['Định mức năm:', r.quota, 'Tồn đầu năm:', r.openBal],
        ['Tổng thu năm:', r.income, 'Tổng chi năm:', r.expense],
        ['Chênh lệch:', r.net, 'Tồn cuối năm:', r.closeBal],
        [],
        ['I. CƠ CẤU THU - CHI THEO HẠNG MỤC'],
        ['Loại', 'Hạng mục', 'Số giao dịch', 'Số tiền (VNĐ)', 'Tỷ lệ (%)']
      ];
      r.incomeByCat.forEach(function (c) { aoa.push(['Thu', c.name, c.count, c.amount, c.pct]); });
      r.expenseByCat.forEach(function (c) { aoa.push(['Chi', c.name, c.count, c.amount, c.pct]); });
      aoa.push([]);
      aoa.push(['II. CHI TIẾT GIAO DỊCH THU - CHI NĂM ' + y]);
      aoa.push(['Ngày', 'Loại', 'Hạng mục', 'Thành viên / Nội dung', 'Số tiền (VNĐ)', 'Tồn lũy kế (VNĐ)']);
      r.txList.forEach(function (t) {
        var pName = t.TenThanhVien ? (anon ? 'Thành viên lớp' : t.TenThanhVien) : '';
        var desc = pName ? (pName + (t.GhiChu ? ' - ' + t.GhiChu : '')) : (t.GhiChu || '');
        aoa.push([formatDateVN(t.Ngay), t.Loai, t.HangMuc, desc, t.Loai === 'Thu' ? t.SoTien : -t.SoTien, t.balanceAfter]);
      });

      if (incMem) {
        aoa.push([]);
        aoa.push(['III. TÌNH HÌNH ĐÓNG QUỸ THÀNH VIÊN NĂM ' + y + ' (Định mức: ' + fmtVND(r.quota) + ')']);
        aoa.push(['STT', 'Họ và tên', 'Đã đóng (VNĐ)', 'Còn thiếu (VNĐ)', 'Trạng thái']);
        r.membersList.forEach(function (m, idx) {
          var nm = anon ? ('Thành viên #' + (idx + 1)) : (m.HoTen + (m.BietDanh ? ' (' + m.BietDanh + ')' : ''));
          var st = m.status === 'full' ? 'Đã đóng đủ' : (m.status === 'partial' ? 'Đóng 1 phần' : (m.status === 'exempt' ? (m.paid > 0 ? 'Đã đóng (Ra nhập)' : (r.quota === 0 ? 'Không thu (0 đ)' : 'Miễn thu')) : 'Chưa đóng'));
          aoa.push([idx + 1, nm, m.paid, m.rem, st]);
        });
      }

      var wsY = XLSX.utils.aoa_to_sheet(aoa);
      wsY['!cols'] = [{ wch: 14 }, { wch: 24 }, { wch: 18 }, { wch: 36 }, { wch: 18 }, { wch: 18 }];
      XLSX.utils.book_append_sheet(wb, wsY, 'Nam_' + y);
    });

    var fn = targetYears.length > 1
      ? ('Bao_Cao_Quy_Lop_9B_' + targetYears[0] + '_' + targetYears[targetYears.length - 1] + '.xlsx')
      : ('Bao_Cao_Quy_Lop_9B_Nam_' + targetYears[0] + '.xlsx');
    XLSX.writeFile(wb, fn);
    toast('Đã xuất Excel tách từng năm (' + fn + ')!', 'success');
  });
}

function openReportZaloModal() {
  var scopeEl = document.getElementById('repZaloScope');
  if (scopeEl) scopeEl.value = (state.reportYear === 'ALL') ? 'all' : 'single';
  var unpaidWrap = document.getElementById('repZaloUnpaidWrap');
  var unpaidCb = document.getElementById('repZaloIncUnpaid');
  var allowNames = !isReportAnonymized();
  if (unpaidWrap) unpaidWrap.classList.toggle('hidden', !allowNames);
  if (unpaidCb && !allowNames) unpaidCb.checked = false;
  rebuildReportZaloText();
  openModal('reportZaloModal');
}

function rebuildReportZaloText() {
  var data = computeYearlyReportData();
  var s = (state.data && state.data.settings) ? state.data.settings : {};
  var cls = s.className || 'Lớp 9B';
  var cohort = s.cohort || '1999 - 2023';
  var scope = document.getElementById('repZaloScope') ? document.getElementById('repZaloScope').value : 'single';
  var incCats = document.getElementById('repZaloIncCats') ? document.getElementById('repZaloIncCats').checked : true;
  var incUnpaid = document.getElementById('repZaloIncUnpaid') ? document.getElementById('repZaloIncUnpaid').checked : false;
  var anon = isReportAnonymized();

  var lines = [];
  if (scope === 'all' || state.reportYear === 'ALL') {
    lines.push('📊 BÁO CÁO TỔNG KẾT QUỸ ' + cls.toUpperCase() + ' (' + cohort + ')');
    lines.push('📅 Cập nhật ngày: ' + formatDateVN(todayISO()));
    lines.push('────────────────────');
    data.years.forEach(function (y) {
      var r = data.byYear[y];
      lines.push('📌 NĂM ' + y + ' (Định mức ' + fmtVND(r.quota) + '):');
      lines.push('  • Tồn đầu: ' + fmtVND(r.openBal));
      lines.push('  • Thu: +' + fmtVND(r.income) + ' | Chi: -' + fmtVND(r.expense));
      lines.push('  • Tồn cuối năm: ' + fmtVND(r.closeBal) + (r.quota <= 0 ? ' (Không thu)' : (' (Đóng đủ: ' + r.fullCount + '/' + r.totalMembers + ' bạn)')));
    });
    lines.push('────────────────────');
    lines.push('💰 TỒN QUỸ HIỆN TẠI: ' + fmtVND(data.currentBalance));
    lines.push('Trân trọng cảm ơn cả lớp đã luôn đồng hành!');
  } else {
    var y = state.reportYear || String(state.selectedYear || new Date().getFullYear());
    var r = data.byYear[y] || data.byYear[data.years[data.years.length - 1]];
    if (r) {
      lines.push('📊 BÁO CÁO THU – CHI QUỸ ' + cls.toUpperCase() + ' NĂM ' + r.year);
      lines.push('📅 Ngày lập: ' + formatDateVN(todayISO()) + ' | Định mức: ' + fmtVND(r.quota) + '/bạn');
      lines.push('────────────────────');
      lines.push('1️⃣ Tồn đầu năm ' + r.year + ': ' + fmtVND(r.openBal));
      lines.push('2️⃣ Tổng THU trong năm: +' + fmtVND(r.income));
      lines.push('3️⃣ Tổng CHI trong năm: -' + fmtVND(r.expense));
      lines.push('4️⃣ Tồn cuối năm ' + r.year + ': ' + fmtVND(r.closeBal));
      lines.push(r.quota <= 0 ? '⚪ Định mức năm ' + r.year + ': Không thu (0 đ — quỹ còn dư)' : ('✅ Hoàn thành định mức: ' + r.fullCount + '/' + r.totalMembers + ' bạn'));
      if (incCats && (r.incomeByCat.length > 0 || r.expenseByCat.length > 0)) {
        lines.push('────────────────────');
        if (r.incomeByCat.length > 0) {
          lines.push('📈 Cơ cấu Thu:');
          r.incomeByCat.forEach(function (c) { lines.push('  • ' + c.name + ': ' + fmtVND(c.amount) + ' (' + c.pct + '%)'); });
        }
        if (r.expenseByCat.length > 0) {
          lines.push('📉 Cơ cấu Chi:');
          r.expenseByCat.forEach(function (c) { lines.push('  • ' + c.name + ': ' + fmtVND(c.amount) + ' (' + c.pct + '%)'); });
        }
      }
      if (incUnpaid && !anon) {
        var unpaidList = r.quota === 0 ? [] : r.membersList.filter(function (m) { return m.status !== 'full' && m.status !== 'exempt'; });
        if (unpaidList.length > 0) {
          lines.push('────────────────────');
          lines.push('⏳ Các bạn chưa hoàn thành quỹ năm ' + r.year + ' (' + unpaidList.length + ' bạn):');
          lines.push(unpaidList.map(function (m) { return m.HoTen + (m.paid > 0 ? ' (còn ' + fmtVND(m.rem) + ')' : ''); }).join(', '));
        }
      }
      lines.push('────────────────────');
      lines.push('Cảm ơn cả lớp đã ủng hộ & minh bạch quỹ chung!');
    }
  }
  var ta = document.getElementById('reportZaloTextarea');
  if (ta) ta.value = lines.join('\n');
}

function copyReportZaloText() {
  var ta = document.getElementById('reportZaloTextarea');
  if (!ta) return;
  copyTextValue(ta.value, 'Đã copy tin báo cáo Zalo! Bạn chỉ cần dán vào nhóm lớp.');
}

function exportZaloTextToWord() {
  var ta = document.getElementById('reportZaloTextarea');
  if (!ta) return;
  var text = ta.value || '';
  var safeHtml = esc(text).replace(/\n/g, '<br>');
  var docHtml = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
    '<head><meta charset="utf-8"><title>Tin_Bao_Cao_Zalo</title>' +
    '<style>@page{size:A4;margin:2cm} body{font-family:"Times New Roman",Arial,sans-serif;font-size:13pt;line-height:1.55;color:#0f172a}</style></head><body>' +
    '<div>' + safeHtml + '</div></body></html>';
  var fn = 'Tin_Bao_Cao_Zalo_Quy_Lop_9B_' + (state.reportYear || state.selectedYear) + '.doc';
  var blob = new Blob(['\ufeff' + docHtml], { type: 'application/msword;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = fn;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
  toast('Đã tải file Word của tin báo cáo Zalo (' + fn + ')!', 'success');
}

function exportReportPNG() {
  var area = document.getElementById('reportCaptureArea');
  if (!area) return;
  ensureLib('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'html2canvas', function () {
    showLoading('Đang tạo ảnh báo cáo PNG sắc nét...');
    html2canvas(area, { scale: 2, backgroundColor: '#f4f7fb' }).then(function (canvas) {
      hideLoading();
      var link = document.createElement('a');
      link.download = 'Bao_Cao_Tong_Ket_Quy_9B_' + (state.reportYear || state.selectedYear) + '.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast('Đã xuất ảnh báo cáo PNG!', 'success');
    }).catch(function (err) {
      hideLoading();
      toast('Lỗi xuất ảnh: ' + err.message, 'error');
    });
  });
}

function openAnnualStatementPrint() {
  state.reportYear = String(state.selectedYear || new Date().getFullYear());
  return printYearlyReport('single');
  var year = String(state.selectedYear || new Date().getFullYear());
  var s = state.data.settings || {};
  var cls = s.className || 'Lớp 9B';
  var cohort = s.cohort || '1999 - 2023';
  var quota = getQuotaForYear(state.selectedYear);
  var allTx = state.data.transactions || [];
  var balance = 0, incY = 0, expY = 0;
  allTx.forEach(function (t) {
    var amt = Number(t.SoTien) || 0;
    if (t.Loai === 'Thu') balance += amt; else balance -= amt;
    if (String(t.Nam) === year) {
      if (t.Loai === 'Thu') incY += amt; else expY += amt;
    }
  });
  var paidMap = getPaidByMemberInYear(year);
  var members = state.data.members || [];
  var fullCnt = 0;
  var memRows = members.map(function (m, i) {
    var deceased = isDeceasedMember(m);
    var p = paidMap[m.ID] || 0;
    var rem = (quota === 0 || deceased) ? 0 : Math.max(0, quota - p);
    if (quota > 0 && !deceased && p >= quota) fullCnt++;
    var st = (quota === 0 || deceased)
      ? (p > 0 ? '<span style="color:#059669;font-weight:700">Đã đóng (Ra nhập)</span>' : (quota === 0 ? '<span style="color:#0369a1;font-weight:600">Không thu (0 đ)</span>' : '<span style="color:#64748b;font-weight:600">Miễn thu</span>'))
      : (p >= quota ? '<span style="color:#059669;font-weight:700">Đã đóng đủ</span>' : (p > 0 ? '<span style="color:#d97706;font-weight:700">Đóng 1 phần</span>' : '<span style="color:#e11d48;font-weight:700">Chưa đóng</span>'));
    return '<tr><td style="text-align:center">' + (i + 1) + '</td><td><b>' + esc(m.HoTen) + '</b>' + (m.BietDanh ? ' (' + esc(m.BietDanh) + ')' : '') + '</td><td style="text-align:right">' + fmtVND(p) + '</td><td style="text-align:right">' + fmtVND(rem) + '</td><td style="text-align:center">' + st + '</td></tr>';
  }).join('');

  var yearTx = allTx.filter(function (t) { return String(t.Nam) === year; }).sort(function (a, b) { return String(a.Ngay).localeCompare(String(b.Ngay)); });
  var txRows = yearTx.length === 0
    ? '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:12px">Chưa có giao dịch phát sinh trong năm ' + esc(year) + '.</td></tr>'
    : yearTx.map(function (t) {
        var color = t.Loai === 'Thu' ? '#059669' : '#e11d48';
        return '<tr><td>' + esc(formatDateVN(t.Ngay)) + '</td><td style="text-align:center;font-weight:700;color:' + color + '">' + esc(t.Loai) + '</td><td>' + esc(t.HangMuc) + '</td><td>' + esc(t.TenThanhVien ? (t.TenThanhVien + (t.GhiChu ? ' - ' + t.GhiChu : '')) : (t.GhiChu || '')) + '</td><td style="text-align:right;font-weight:700;color:' + color + '">' + (t.Loai === 'Thu' ? '+' : '-') + fmtVND(t.SoTien) + '</td></tr>';
      }).join('');

  var todayVN = formatDateVN(todayISO());
  var w = window.open('', '_blank', 'width=920,height=780');
  if (!w) return toast('Trình duyệt đang chặn cửa sổ bật lên (Pop-up). Hãy cho phép Pop-up để in Sao kê A4!', 'warning');
  w.document.write(
    '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Sao kê Quỹ ' + esc(cls) + ' - Năm ' + esc(year) + '</title>' +
    '<style>' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px;line-height:1.45;font-size:13px}' +
      '.hdr{text-align:center;border-bottom:2px solid #0f766e;padding-bottom:12px;margin-bottom:16px}' +
      '.hdr h1{margin:0;font-size:20px;color:#0f766e;text-transform:uppercase}' +
      '.hdr p{margin:4px 0 0;color:#475569;font-size:12px}' +
      '.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}' +
      '.kpi{border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#f8fafc}' +
      '.kpi .lbl{font-size:11px;color:#64748b;text-transform:uppercase;font-weight:700}' +
      '.kpi .val{font-size:16px;font-weight:800;margin-top:4px}' +
      'h2{font-size:14px;margin:18px 0 8px;color:#0f172a;border-left:4px solid #0f766e;padding-left:8px}' +
      'table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px}' +
      'th,td{border:1px solid #cbd5e1;padding:6px 8px}' +
      'th{background:#f1f5f9;font-weight:700}' +
      '.sigs{display:grid;grid-template-columns:1fr 1fr;margin-top:28px;text-align:center;page-break-inside:avoid}' +
      '.no-print{text-align:right;margin-bottom:12px}' +
      '.btn-print{background:#0f766e;color:#fff;border:0;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer}' +
      '@media print{.no-print{display:none} body{margin:10mm}}' +
    '</style></head><body>' +
    '<div class="no-print"><button class="btn-print" onclick="window.print()">🖨️ In / Lưu PDF khổ A4</button></div>' +
    '<div class="hdr">' +
      '<h1>BÁO CÁO QUYẾT TOÁN QUỸ ' + esc(cls) + ' — NĂM ' + esc(year) + '</h1>' +
      '<p>Niên khóa ' + esc(cohort) + ' • Ngày lập sao kê: ' + esc(todayVN) + '</p>' +
    '</div>' +
    '<div class="kpis">' +
      '<div class="kpi"><div class="lbl">Số dư quỹ hiện tại</div><div class="val" style="color:#0f766e">' + fmtVND(balance) + '</div></div>' +
      '<div class="kpi"><div class="lbl">Tổng thu năm ' + esc(year) + '</div><div class="val" style="color:#059669">+' + fmtVND(incY) + '</div></div>' +
      '<div class="kpi"><div class="lbl">Tổng chi năm ' + esc(year) + '</div><div class="val" style="color:#e11d48">-' + fmtVND(expY) + '</div></div>' +
      '<div class="kpi"><div class="lbl">Hoàn thành định mức</div><div class="val">' + fullCnt + '/' + members.length + ' bạn</div></div>' +
    '</div>' +
    '<h2>I. Tình hình đóng quỹ thành viên năm ' + esc(year) + ' (Định mức: ' + fmtVND(quota) + '/người)</h2>' +
    '<table><thead><tr><th style="width:36px">STT</th><th>Họ và tên</th><th style="width:120px">Đã đóng</th><th style="width:120px">Còn thiếu</th><th style="width:110px">Trạng thái</th></tr></thead><tbody>' + memRows + '</tbody></table>' +
    '<h2>II. Chi tiết Thu – Chi phát sinh năm ' + esc(year) + ' (' + yearTx.length + ' giao dịch)</h2>' +
    '<table><thead><tr><th style="width:85px">Ngày</th><th style="width:55px">Loại</th><th style="width:130px">Hạng mục</th><th>Thành viên / Nội dung</th><th style="width:120px">Số tiền</th></tr></thead><tbody>' + txRows + '</tbody></table>' +
    '<div class="sigs">' +
      '<div><b>NGƯỜI LẬP BIỂU / THỦ QUỸ</b><br><i style="font-size:11px;color:#64748b">(Ký, ghi rõ họ tên)</i><br><br><br><br></div>' +
      '<div><b>TM. BAN LIÊN LẠC LỚP</b><br><i style="font-size:11px;color:#64748b">(Ký, ghi rõ họ tên)</i><br><br><br><br></div>' +
    '</div>' +
    '</body></html>'
  );
  w.document.close();
}

// TỰ ĐỘNG NHẬN DIỆN MOBILE / PC-LAPTOP (v7.8)
// ============================================================================
function detectDeviceMode() {
  var isMob = window.innerWidth < 768;
  document.body.classList.toggle('is-mobile', isMob);
  document.body.classList.toggle('is-desktop', !isMob);
}
function openMobileDrawer() {
  openModal('mobileDrawerModal');
}
detectDeviceMode();
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('resize', detectDeviceMode);
  window.addEventListener('orientationchange', function () { setTimeout(detectDeviceMode, 150); });
}
