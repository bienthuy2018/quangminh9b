/**
 * Sổ Quản Lý Quỹ Lớp 9B — Cầu nối REST API (v10.6) // [UPDATED]
 * Tự động giả lập google.script.run khi chạy trên GitHub Pages,
 * và giữ nguyên google.script.run gốc nếu mở trực tiếp trong Apps Script.
 */
(function () {
  if (typeof window.google !== 'undefined' && window.google.script && window.google.script.run) {
    return; // Đang chạy bên trong Google Apps Script iframe -> dùng native
  }

  // [UPDATED] Danh sách hàm CHỈ ĐỌC được phép tự thử lại 1 lần nếu mạng chập chờn
  var READ_ONLY_RETRY_FNS = { getInitialData: 1, getLatestFundVersion: 1, getLazyModuleData: 1 };
  function invokeGasApi(fnName, args, onSuccess, onFailure, attempt) {
    var curAttempt = attempt || 0; // [UPDATED]
    var cfg = window.QUY9B_CONFIG || {};
    var url = String(cfg.GAS_API_URL || '').trim();
    if (!url || url.indexOf('YOUR_DEPLOYMENT_ID') !== -1) {
      var msg = 'Chưa cấu hình GAS_API_URL trong js/config.js! Vui lòng dán link /exec của Apps Script.';
      if (typeof onFailure === 'function') onFailure(new Error(msg));
      return;
    }

    var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timeoutMs = Number(cfg.REQUEST_TIMEOUT_MS) || 30000;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;

    var fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Tránh CORS preflight trên Apps Script
      body: JSON.stringify({ apiAction: 'call', fn: fnName, args: args || [] }),
      redirect: 'follow'
    };
    if (controller) fetchOpts.signal = controller.signal;

    fetch(url, fetchOpts)
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status + ' từ máy chủ Apps Script');
        return resp.text();
      })
      .then(function (txt) {
        var parsed = null;
        try {
          parsed = JSON.parse(txt);
        } catch (e) {
          throw new Error('Phản hồi không phải JSON hợp lệ. Hãy kiểm tra quyền triển khai Web App là "Bất kỳ ai (Anyone)".');
        }
        if (parsed && parsed.__gasApiError) {
          throw new Error(parsed.message || 'Lỗi xử lý từ máy chủ Apps Script');
        }
        var result = (parsed && Object.prototype.hasOwnProperty.call(parsed, 'result')) ? parsed.result : parsed;
        if (typeof onSuccess === 'function') onSuccess(result);
      })
      .catch(function (err) {
        // [UPDATED] Tự thử lại 1 lần sau 700ms cho các hàm chỉ đọc khi mạng chập chờn/cold-start
        var isNetErr = err && (err.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed/i.test(String(err.message || '')));
        if (curAttempt === 0 && isNetErr && READ_ONLY_RETRY_FNS[fnName]) {
          setTimeout(function () { invokeGasApi(fnName, args, onSuccess, onFailure, 1); }, 700);
          return;
        }
        var eObj = (err && err.name === 'AbortError')
          ? new Error('Máy chủ phản hồi quá lâu (' + Math.round(timeoutMs / 1000) + 's). Vui lòng thử lại.')
          : (err instanceof Error ? err : new Error(String(err)));
        if (typeof onFailure === 'function') onFailure(eObj);
      })
      .finally(function () {
        if (timer) clearTimeout(timer);
      });
  }

  function makeRunner(successHandler, failureHandler) {
    var target = {
      withSuccessHandler: function (fn) {
        return makeRunner(fn, failureHandler);
      },
      withFailureHandler: function (fn) {
        return makeRunner(successHandler, fn);
      }
    };
    return new Proxy(target, {
      get: function (obj, prop) {
        if (prop in obj) return obj[prop];
        if (typeof prop === 'symbol' || prop === 'then') return undefined;
        return function () {
          var args = Array.prototype.slice.call(arguments);
          invokeGasApi(String(prop), args, successHandler, failureHandler);
        };
      }
    });
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = makeRunner(null, null);
})();
