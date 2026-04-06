(function () {
  'use strict';

  var STORAGE_KEY = 'bi_content_v1';
  var objectUrls = {};

  function base64UrlEncode(str) {
    try {
      var b64 = btoa(unescape(encodeURIComponent(String(str || ''))));
      return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    } catch (_) {
      return '';
    }
  }

  function base64UrlDecode(str) {
    try {
      var s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      return decodeURIComponent(escape(atob(s)));
    } catch (_) {
      return '';
    }
  }

  function getNavStateFromUrl() {
    try {
      var params = new URLSearchParams(window.location.search || '');
      var raw = params.get('nav');
      if (!raw) return null;
      var decoded = base64UrlDecode(raw);
      if (!decoded) return null;
      var parsed = JSON.parse(decoded);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function setBackLinksToHomeWithNav() {
    var state = getNavStateFromUrl();
    if (!state) return;
    var encoded = base64UrlEncode(JSON.stringify(state));
    if (!encoded) return;

    document.querySelectorAll('a.s-back-btn').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if (!href) return;
      // Only rewrite links that go home
      if (/^index\.html(\?.*)?$/i.test(href)) {
        a.setAttribute('href', 'index.html?nav=' + encoded);
      }
    });
  }

  function openMediaDb() {
    return new Promise(function (resolve, reject) {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB not supported'));
      var request = window.indexedDB.open('biMedia', 1);
      request.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
      };
      request.onsuccess = function (event) { resolve(event.target.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  function getMediaFile(key) {
    return openMediaDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('files', 'readonly');
        var store = tx.objectStore('files');
        var req = store.get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return null; });
  }

  function setObjectUrlFor(key, blob) {
    try {
      if (objectUrls[key]) URL.revokeObjectURL(objectUrls[key]);
      objectUrls[key] = URL.createObjectURL(blob);
      return objectUrls[key];
    } catch (_) {
      return '';
    }
  }

  function loadContent() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  window.BIContent = {
    load: loadContent,
    getMediaFile: getMediaFile,
    setObjectUrlFor: setObjectUrlFor
  };

  // For file-path usage: keep menu/submenu state via URL (?nav=...)
  setBackLinksToHomeWithNav();
})();

