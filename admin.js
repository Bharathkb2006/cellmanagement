(function () {
  'use strict';

  var statusEl = document.getElementById('status');
  var logoutBtn = document.getElementById('logoutBtn');
  var organogramUpload = document.getElementById('organogramUpload');
  var organogramSave = document.getElementById('organogramSave');
  var organogramSection = document.getElementById('organogramSection');

  var layoutBarcuttingUpload = document.getElementById('layoutBarcuttingUpload');
  var layoutGroundUpload = document.getElementById('layoutGroundUpload');
  var layoutFirstUpload = document.getElementById('layoutFirstUpload');
  var layoutSecondUpload = document.getElementById('layoutSecondUpload');
  var layoutsSave = document.getElementById('layoutsSave');
  var layoutsStatusEl = document.getElementById('layoutsStatus');

  var summaryImage1Upload = document.getElementById('summaryImage1Upload');
  var summaryImage2Upload = document.getElementById('summaryImage2Upload');
  var summaryImage3Upload = document.getElementById('summaryImage3Upload');
  var summaryImagesSave = document.getElementById('summaryImagesSave');
  var summaryImagesStatusEl = document.getElementById('summaryImagesStatus');

  var bestZoneImage1Upload = document.getElementById('bestZoneImage1Upload');
  var bestZoneImage2Upload = document.getElementById('bestZoneImage2Upload');
  var bestZoneSave = document.getElementById('bestZoneSave');
  var bestZoneStatusEl = document.getElementById('bestZoneStatus');

  var worstZoneImage1Upload = document.getElementById('worstZoneImage1Upload');
  var worstZoneImage2Upload = document.getElementById('worstZoneImage2Upload');
  var worstZoneSave = document.getElementById('worstZoneSave');
  var worstZoneStatusEl = document.getElementById('worstZoneStatus');

  var about5sVideoFile = document.getElementById('about5sVideoFile');
  var s1VideoFile = document.getElementById('s1VideoFile');
  var s2VideoFile = document.getElementById('s2VideoFile');
  var s3VideoFile = document.getElementById('s3VideoFile');
  var s4VideoFile = document.getElementById('s4VideoFile');
  var s5VideoFile = document.getElementById('s5VideoFile');
  var s1ImageFile = document.getElementById('s1ImageFile');
  var s2ImageFile = document.getElementById('s2ImageFile');
  var s3ImageFile = document.getElementById('s3ImageFile');
  var s4ImageFile = document.getElementById('s4ImageFile');
  var s5ImageFile = document.getElementById('s5ImageFile');
  var mediaSave = document.getElementById('mediaSave');
  var mediaStatusEl = document.getElementById('mediaStatus');
  var clearStorageBtn = document.getElementById('clearStorageBtn');

  var STORAGE_KEY = 'bi_content_v1';
  var AUTH_KEY = 'bi_admin_authed_v1';
  var DPC_MEMBER_COUNT = 20;
  // These hold the currently selected files (not Data URLs)
  var pendingOrganogramFile = null;
  var pendingLayouts = {
    barcutting: null,
    ground: null,
    first: null,
    second: null
  };
  var pendingSummaryImages = {
    one: null,
    two: null,
    three: null,
    best1: null,
    best2: null,
    worst1: null,
    worst2: null
  };
  var pendingMedia = {};

  function setMediaStatus(text, isError) {
    if (!mediaStatusEl) return;
    mediaStatusEl.textContent = text || '';
    mediaStatusEl.classList.toggle('is-error', Boolean(isError));
  }

  function setStatus(text, isError) {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.classList.toggle('is-error', Boolean(isError));
  }

  function setLayoutsStatus(text, isError) {
    if (!layoutsStatusEl) return;
    layoutsStatusEl.textContent = text || '';
    layoutsStatusEl.classList.toggle('is-error', Boolean(isError));
  }

  function setSummaryImagesStatus(text, isError) {
    if (!summaryImagesStatusEl) return;
    summaryImagesStatusEl.textContent = text || '';
    summaryImagesStatusEl.classList.toggle('is-error', Boolean(isError));
  }

  function setBestZoneStatus(text, isError) {
    if (!bestZoneStatusEl) return;
    bestZoneStatusEl.textContent = text || '';
    bestZoneStatusEl.classList.toggle('is-error', Boolean(isError));
  }

  function setWorstZoneStatus(text, isError) {
    if (!worstZoneStatusEl) return;
    worstZoneStatusEl.textContent = text || '';
    worstZoneStatusEl.classList.toggle('is-error', Boolean(isError));
  }


  function clearAllMediaStorage() {
    // Remove JSON metadata for 5S / layouts and other admin content
    try {
      localStorage.removeItem(STORAGE_KEY);  // bi_content_v1
      localStorage.removeItem('biContent');  // second admin dashboard content
    } catch (_) {}

    // Clear IndexedDB blobs used by this admin page
    openMediaDb()
      .then(function (db) {
        var tx = db.transaction('files', 'readwrite');
        var store = tx.objectStore('files');
        store.clear();
      })
      .catch(function () {
        // ignore DB errors
      })
      .finally(function () {
        setStatus('Stored media cleared. Please reload and upload fresh files.', false);
      });
  }

  function isAuthed() {
    try {
      return localStorage.getItem(AUTH_KEY) === 'true';
    } catch (_) {
      return false;
    }
  }

  function ensureAuthed() {
    if (!isAuthed()) {
      window.location.href = 'admin-login.html';
      return false;
    }
    return true;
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

  function saveContent(nextContent) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextContent));
      return true;
    } catch (err) {
      throw new Error('Could not save (localStorage full). Try smaller images.');
    }
  }

  function openMediaDb() {
    return new Promise(function (resolve, reject) {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      var request = window.indexedDB.open('biMedia', 1);
      request.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files');
        }
      };
      request.onsuccess = function (event) { resolve(event.target.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  function storeMediaFile(key, file) {
    return openMediaDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('files', 'readwrite');
        var store = tx.objectStore('files');
        store.put(file, key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read file')); };
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.readAsDataURL(file);
    });
  }

  function setSaveReady(isReady) {
    if (!organogramSave) return;
    organogramSave.disabled = !isReady;
    organogramSave.classList.toggle('is-hidden', !isReady);
  }

  function setMediaSaveReady(isReady) {
    if (!mediaSave) return;
    mediaSave.disabled = !isReady;
    mediaSave.classList.toggle('is-hidden', !isReady);
  }

  function setLayoutsSaveReady(isReady) {
    if (!layoutsSave) return;
    layoutsSave.disabled = !isReady;
    layoutsSave.classList.toggle('is-hidden', !isReady);
  }

  function setSummaryImagesSaveReady(isReady) {
    if (!summaryImagesSave) return;
    summaryImagesSave.disabled = !isReady;
    summaryImagesSave.classList.toggle('is-hidden', !isReady);
  }

  function setBestZoneSaveReady(isReady) {
    if (!bestZoneSave) return;
    bestZoneSave.disabled = !isReady;
    bestZoneSave.classList.toggle('is-hidden', !isReady);
  }

  function setWorstZoneSaveReady(isReady) {
    if (!worstZoneSave) return;
    worstZoneSave.disabled = !isReady;
    worstZoneSave.classList.toggle('is-hidden', !isReady);
  }


  function anyPendingMedia() {
    return Object.keys(pendingMedia).some(function (k) { return Boolean(pendingMedia[k]); });
  }

  function attachMediaInput(inputEl, key) {
    if (!inputEl) return;
    inputEl.addEventListener('change', function () {
      var file = inputEl.files && inputEl.files[0] ? inputEl.files[0] : null;
      if (!file) return;
      pendingMedia[key] = file;
      setMediaStatus('Ready to save. Click “Save”.', false);
      setMediaSaveReady(true);
    });
  }

  async function boot() {
    var authed = ensureAuthed();
    if (!authed) return;

    setStatus('', false);
    setSaveReady(false);
    setMediaStatus('', false);
    setMediaSaveReady(false);
    setLayoutsStatus('', false);
    setLayoutsSaveReady(false);
    setSummaryImagesStatus('', false);
    setSummaryImagesSaveReady(false);
    setBestZoneStatus('', false);
    setBestZoneSaveReady(false);
    setWorstZoneStatus('', false);
    setWorstZoneSaveReady(false);

    if (organogramSection) organogramSection.style.display = 'block';

    if (clearStorageBtn) {
      clearStorageBtn.addEventListener('click', clearAllMediaStorage);
    }

    attachMediaInput(about5sVideoFile, 'about5sVideoFile');
    attachMediaInput(s1VideoFile, 's1VideoFile');
    attachMediaInput(s2VideoFile, 's2VideoFile');
    attachMediaInput(s3VideoFile, 's3VideoFile');
    attachMediaInput(s4VideoFile, 's4VideoFile');
    attachMediaInput(s5VideoFile, 's5VideoFile');
    attachMediaInput(s1ImageFile, 's1ImageFile');
    attachMediaInput(s2ImageFile, 's2ImageFile');
    attachMediaInput(s3ImageFile, 's3ImageFile');
    attachMediaInput(s4ImageFile, 's4ImageFile');
    attachMediaInput(s5ImageFile, 's5ImageFile');

    if (layoutBarcuttingUpload) {
      layoutBarcuttingUpload.addEventListener('change', function () {
        if (!layoutBarcuttingUpload.files || !layoutBarcuttingUpload.files[0]) return;
        pendingLayouts.barcutting = layoutBarcuttingUpload.files[0];
        setLayoutsStatus('Ready to save. Click “Save”.', false);
        setLayoutsSaveReady(true);
      });
    }

    if (layoutGroundUpload) {
      layoutGroundUpload.addEventListener('change', function () {
        if (!layoutGroundUpload.files || !layoutGroundUpload.files[0]) return;
        pendingLayouts.ground = layoutGroundUpload.files[0];
        setLayoutsStatus('Ready to save. Click “Save”.', false);
        setLayoutsSaveReady(true);
      });
    }

    if (layoutFirstUpload) {
      layoutFirstUpload.addEventListener('change', function () {
        if (!layoutFirstUpload.files || !layoutFirstUpload.files[0]) return;
        pendingLayouts.first = layoutFirstUpload.files[0];
        setLayoutsStatus('Ready to save. Click “Save”.', false);
        setLayoutsSaveReady(true);
      });
    }

    if (layoutSecondUpload) {
      layoutSecondUpload.addEventListener('change', function () {
        if (!layoutSecondUpload.files || !layoutSecondUpload.files[0]) return;
        pendingLayouts.second = layoutSecondUpload.files[0];
        setLayoutsStatus('Ready to save. Click “Save”.', false);
        setLayoutsSaveReady(true);
      });
    }

    if (summaryImage1Upload) {
      summaryImage1Upload.addEventListener('change', function () {
        if (!summaryImage1Upload.files || !summaryImage1Upload.files[0]) return;
        pendingSummaryImages.one = summaryImage1Upload.files[0];
        setSummaryImagesStatus('Ready to save. Click “Save”.', false);
        setSummaryImagesSaveReady(true);
      });
    }

    if (summaryImage2Upload) {
      summaryImage2Upload.addEventListener('change', function () {
        if (!summaryImage2Upload.files || !summaryImage2Upload.files[0]) return;
        pendingSummaryImages.two = summaryImage2Upload.files[0];
        setSummaryImagesStatus('Ready to save. Click “Save”.', false);
        setSummaryImagesSaveReady(true);
      });
    }

    if (summaryImage3Upload) {
      summaryImage3Upload.addEventListener('change', function () {
        if (!summaryImage3Upload.files || !summaryImage3Upload.files[0]) return;
        pendingSummaryImages.three = summaryImage3Upload.files[0];
        setSummaryImagesStatus('Ready to save. Click “Save”.', false);
        setSummaryImagesSaveReady(true);
      });
    }

    if (bestZoneImage1Upload) {
      bestZoneImage1Upload.addEventListener('change', function () {
        if (!bestZoneImage1Upload.files || !bestZoneImage1Upload.files[0]) return;
        pendingSummaryImages.best1 = bestZoneImage1Upload.files[0];
        setBestZoneStatus('Ready to save. Click “Save”.', false);
        setBestZoneSaveReady(true);
      });
    }

    if (bestZoneImage2Upload) {
      bestZoneImage2Upload.addEventListener('change', function () {
        if (!bestZoneImage2Upload.files || !bestZoneImage2Upload.files[0]) return;
        pendingSummaryImages.best2 = bestZoneImage2Upload.files[0];
        setBestZoneStatus('Ready to save. Click “Save”.', false);
        setBestZoneSaveReady(true);
      });
    }

    if (worstZoneImage1Upload) {
      worstZoneImage1Upload.addEventListener('change', function () {
        if (!worstZoneImage1Upload.files || !worstZoneImage1Upload.files[0]) return;
        pendingSummaryImages.worst1 = worstZoneImage1Upload.files[0];
        setWorstZoneStatus('Ready to save. Click “Save”.', false);
        setWorstZoneSaveReady(true);
      });
    }

    if (worstZoneImage2Upload) {
      worstZoneImage2Upload.addEventListener('change', function () {
        if (!worstZoneImage2Upload.files || !worstZoneImage2Upload.files[0]) return;
        pendingSummaryImages.worst2 = worstZoneImage2Upload.files[0];
        setWorstZoneStatus('Ready to save. Click “Save”.', false);
        setWorstZoneSaveReady(true);
      });
    }

    if (mediaSave) {
      mediaSave.addEventListener('click', function () {
        if (!anyPendingMedia()) {
          setMediaStatus('Choose a file first.', true);
          setMediaSaveReady(false);
          return;
        }

        setMediaStatus('Saving…', false);

        var latest = loadContent();
        var next = JSON.parse(JSON.stringify(latest || {}));
        next.assets = next.assets || {};

        var jobs = [];

        function queue(key, storageKey, assetFlagKey) {
          var file = pendingMedia[key];
          if (!file) return;
          jobs.push(storeMediaFile(storageKey, file).then(function () {
            next.assets[assetFlagKey] = true;
          }));
        }

        queue('about5sVideoFile', 'about5sVideo', 'about5sVideoStored');
        queue('s1VideoFile', 's1Video', 's1VideoStored');
        queue('s2VideoFile', 's2Video', 's2VideoStored');
        queue('s3VideoFile', 's3Video', 's3VideoStored');
        queue('s4VideoFile', 's4Video', 's4VideoStored');
        queue('s5VideoFile', 's5Video', 's5VideoStored');

        queue('s1ImageFile', 's1Image', 's1ImageStored');
        queue('s2ImageFile', 's2Image', 's2ImageStored');
        queue('s3ImageFile', 's3Image', 's3ImageStored');
        queue('s4ImageFile', 's4Image', 's4ImageStored');
        queue('s5ImageFile', 's5Image', 's5ImageStored');

        Promise.allSettled(jobs).then(function (results) {
          var failed = results.some(function (r) { return r.status === 'rejected'; });
          try {
            saveContent(next);
          } catch (err) {
            setMediaStatus(err && err.message ? err.message : 'Save failed', true);
            return;
          }

          pendingMedia = {};
          setMediaSaveReady(false);
          [about5sVideoFile, s1VideoFile, s2VideoFile, s3VideoFile, s4VideoFile, s5VideoFile, s1ImageFile, s2ImageFile, s3ImageFile, s4ImageFile, s5ImageFile]
            .forEach(function (el) { if (el) el.value = ''; });
          if (failed) {
            setMediaStatus('Saved with some errors. Try again for the failed file(s).', true);
          } else {
            setMediaStatus('Saved.', false);
          }
        }).catch(function (err) {
          setMediaStatus(err && err.message ? err.message : 'Save failed', true);
        });
      });
    }

    if (organogramUpload) {
      organogramUpload.addEventListener('change', function () {
        if (!organogramUpload.files || !organogramUpload.files[0]) return;
        pendingOrganogramFile = organogramUpload.files[0];
        setStatus('Ready to save. Click “Save”.', false);
        setSaveReady(true);
      });
    }

    if (organogramSave) {
      organogramSave.addEventListener('click', function () {
        if (!pendingOrganogramFile) {
          setStatus('Choose a file first.', true);
          setSaveReady(false);
          return;
        }
        setStatus('Saving…', false);

        // Store the image blob in IndexedDB and only keep a small flag in localStorage
        storeMediaFile('organogramImage', pendingOrganogramFile)
          .then(function () {
            var latest = loadContent();
            var next = JSON.parse(JSON.stringify(latest || {}));
            next.assets = next.assets || {};
            next.assets.organogramImageStored = true;
            if (next.assets.organogramImage) {
              delete next.assets.organogramImage;
            }
            saveContent(next);
            pendingOrganogramFile = null;
            setSaveReady(false);
            setStatus('Saved.', false);
          })
          .catch(function (err) {
            setStatus(err && err.message ? err.message : 'Save failed', true);
          });
      });
    }

    if (layoutsSave) {
      layoutsSave.addEventListener('click', function () {
        var hasAny = pendingLayouts.barcutting || pendingLayouts.ground || pendingLayouts.first || pendingLayouts.second;
        if (!hasAny) {
          setLayoutsStatus('Choose at least one layout image first.', true);
          setLayoutsSaveReady(false);
          return;
        }

        setLayoutsStatus('Saving…', false);

        var latestLayouts = loadContent();
        var nextLayouts = JSON.parse(JSON.stringify(latestLayouts || {}));
        nextLayouts.assets = nextLayouts.assets || {};

        var jobs = [];

        function queueLayout(keyName, storageKey, flagKey) {
          var file = pendingLayouts[keyName];
          if (!file) return;
          jobs.push(
            storeMediaFile(storageKey, file).then(function () {
              nextLayouts.assets[flagKey] = true;
              var legacyKey = {
                barcutting: 'barcuttingLayoutImage',
                ground: 'groundFloorLayoutImage',
                first: 'firstFloorLayoutImage',
                second: 'secondFloorLayoutImage'
              }[keyName];
              if (legacyKey && nextLayouts.assets[legacyKey]) {
                delete nextLayouts.assets[legacyKey];
              }
            })
          );
        }

        queueLayout('barcutting', 'barcuttingLayout', 'barcuttingLayoutStored');
        queueLayout('ground', 'groundFloorLayout', 'groundFloorLayoutStored');
        queueLayout('first', 'firstFloorLayout', 'firstFloorLayoutStored');
        queueLayout('second', 'secondFloorLayout', 'secondFloorLayoutStored');

        Promise.allSettled(jobs).then(function () {
          try {
            saveContent(nextLayouts);
          } catch (err) {
            setLayoutsStatus(err && err.message ? err.message : 'Save failed', true);
            return;
          }

          pendingLayouts.barcutting = null;
          pendingLayouts.ground = null;
          pendingLayouts.first = null;
          pendingLayouts.second = null;
          setLayoutsSaveReady(false);
          setLayoutsStatus('Saved.', false);
        }).catch(function (err) {
          setLayoutsStatus(err && err.message ? err.message : 'Save failed', true);
        });
      });
    }

    if (summaryImagesSave) {
      summaryImagesSave.addEventListener('click', function () {
        var hasAnySummary = pendingSummaryImages.one || pendingSummaryImages.two || pendingSummaryImages.three;
        if (!hasAnySummary) {
          setSummaryImagesStatus('Choose at least one summary image first.', true);
          setSummaryImagesSaveReady(false);
          return;
        }

        setSummaryImagesStatus('Saving…', false);

        var latest = loadContent();
        var next = JSON.parse(JSON.stringify(latest || {}));
        next.assets = next.assets || {};

        var jobs = [];

        function queueSummary(keyName, storeKey, flagKey) {
          var file = pendingSummaryImages[keyName];
          if (!file) return;
          jobs.push(
            storeMediaFile(storeKey, file).then(function () {
              next.assets[flagKey] = true;
              var legacyKey = {
                one: 'summaryImage1',
                two: 'summaryImage2',
                three: 'summaryImage3'
              }[keyName];
              if (legacyKey && next.assets[legacyKey]) {
                delete next.assets[legacyKey];
              }
            })
          );
        }

        queueSummary('one', 'summaryImage1', 'summaryImage1Stored');
        queueSummary('two', 'summaryImage2', 'summaryImage2Stored');
        queueSummary('three', 'summaryImage3', 'summaryImage3Stored');

        Promise.allSettled(jobs).then(function () {
          try {
            saveContent(next);
          } catch (err) {
            setSummaryImagesStatus(err && err.message ? err.message : 'Save failed', true);
            return;
          }

          pendingSummaryImages.one = null;
          pendingSummaryImages.two = null;
          pendingSummaryImages.three = null;
          setSummaryImagesSaveReady(false);
          setSummaryImagesStatus('Saved.', false);
        }).catch(function (err) {
          setSummaryImagesStatus(err && err.message ? err.message : 'Save failed', true);
        });
      });
    }

    if (bestZoneSave) {
      bestZoneSave.addEventListener('click', function () {
        var hasAnyBest = pendingSummaryImages.best1 || pendingSummaryImages.best2;
        if (!hasAnyBest) {
          setBestZoneStatus('Choose at least one Best Zone image first.', true);
          setBestZoneSaveReady(false);
          return;
        }

        setBestZoneStatus('Saving…', false);

        var latestBest = loadContent();
        var nextBest = JSON.parse(JSON.stringify(latestBest || {}));
        nextBest.assets = nextBest.assets || {};

        var jobsBest = [];
        function queueBest(keyName, storeKey, flagKey) {
          var file = pendingSummaryImages[keyName];
          if (!file) return;
          jobsBest.push(storeMediaFile(storeKey, file).then(function () {
            nextBest.assets[flagKey] = true;
          }));
        }

        queueBest('best1', 'bestZoneImage1', 'bestZoneImage1Stored');
        queueBest('best2', 'bestZoneImage2', 'bestZoneImage2Stored');

        Promise.allSettled(jobsBest).then(function () {
          try {
            saveContent(nextBest);
          } catch (err) {
            setBestZoneStatus(err && err.message ? err.message : 'Save failed', true);
            return;
          }

          pendingSummaryImages.best1 = null;
          pendingSummaryImages.best2 = null;
          if (bestZoneImage1Upload) bestZoneImage1Upload.value = '';
          if (bestZoneImage2Upload) bestZoneImage2Upload.value = '';
          setBestZoneSaveReady(false);
          setBestZoneStatus('Saved.', false);
        }).catch(function (err) {
          setBestZoneStatus(err && err.message ? err.message : 'Save failed', true);
        });
      });
    }

    if (worstZoneSave) {
      worstZoneSave.addEventListener('click', function () {
        var hasAnyWorst = pendingSummaryImages.worst1 || pendingSummaryImages.worst2;
        if (!hasAnyWorst) {
          setWorstZoneStatus('Choose at least one Worst Zone image first.', true);
          setWorstZoneSaveReady(false);
          return;
        }

        setWorstZoneStatus('Saving…', false);

        var latestWorst = loadContent();
        var nextWorst = JSON.parse(JSON.stringify(latestWorst || {}));
        nextWorst.assets = nextWorst.assets || {};

        var jobsWorst = [];
        function queueWorst(keyName, storeKey, flagKey) {
          var file = pendingSummaryImages[keyName];
          if (!file) return;
          jobsWorst.push(storeMediaFile(storeKey, file).then(function () {
            nextWorst.assets[flagKey] = true;
          }));
        }

        queueWorst('worst1', 'worstZoneImage1', 'worstZoneImage1Stored');
        queueWorst('worst2', 'worstZoneImage2', 'worstZoneImage2Stored');

        Promise.allSettled(jobsWorst).then(function () {
          try {
            saveContent(nextWorst);
          } catch (err) {
            setWorstZoneStatus(err && err.message ? err.message : 'Save failed', true);
            return;
          }

          pendingSummaryImages.worst1 = null;
          pendingSummaryImages.worst2 = null;
          if (worstZoneImage1Upload) worstZoneImage1Upload.value = '';
          if (worstZoneImage2Upload) worstZoneImage2Upload.value = '';
          setWorstZoneSaveReady(false);
          setWorstZoneStatus('Saved.', false);
        }).catch(function (err) {
          setWorstZoneStatus(err && err.message ? err.message : 'Save failed', true);
        });
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        setStatus('Logging out…', false);
        try {
          localStorage.setItem(AUTH_KEY, 'false');
        } catch (_) {}
        window.location.href = 'index.html';
      });
    }

    // ----------------------------
    // Safety - Accident Monitoring
    // ----------------------------
    function safeStr(v) { return typeof v === 'string' ? v : ''; }
    function safeNum(v, fallback) {
      var n = Number(v);
      return Number.isFinite(n) ? n : fallback;
    }
    function setText(id, val) {
      var el = document.getElementById(id);
      if (el) el.value = val;
    }
    function setCellText(el, val) {
      if (!el) return;
      el.value = val == null ? '' : String(val);
    }
    function ensureArrayLen(arr, len, fillVal) {
      var out = Array.isArray(arr) ? arr.slice(0) : [];
      while (out.length < len) out.push(fillVal);
      return out.slice(0, len);
    }

    var content = loadContent();
    content.safety = content.safety || {};
    content.quality = content.quality || {};
    content.production = content.production || {};
    content.humanDev = content.humanDev || {};

    // Safety monitor fields
    setText('safetyMonitorMonth', safeStr(content.safety.accidentMonitor && content.safety.accidentMonitor.month));
    setText('safetyMonitorTitle', safeStr(content.safety.accidentMonitor && content.safety.accidentMonitor.title));
    setText('safetyMonitorUnit', safeStr(content.safety.accidentMonitor && content.safety.accidentMonitor.unit));
    setText('safetyMonitorCell', safeStr(content.safety.accidentMonitor && content.safety.accidentMonitor.cell));
    setText('safetyMonitorIssue', safeStr(content.safety.accidentMonitor && content.safety.accidentMonitor.issueNo));
    setText('safetyMonitorDoc', safeStr(content.safety.accidentMonitor && content.safety.accidentMonitor.docNo));

    var safetyMonitorBody = document.getElementById('safetyMonitorTableBody');
    if (safetyMonitorBody) {
      var rows = ensureArrayLen((content.safety.accidentMonitor && content.safety.accidentMonitor.rows) || [], 8, null)
        .map(function (r, idx) {
          return r && typeof r === 'object' ? r : { sno: idx + 1, date: '', shift: '', details: '', counter: '', resp: '', tgtDate: '', status: '' };
        });
      safetyMonitorBody.innerHTML = '';
      rows.forEach(function (r, idx) {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td><input type="text" value="' + (r.sno || (idx + 1)) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.date) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.shift) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.details) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.counter) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.resp) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.tgtDate) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.status) + '"></td>';
        safetyMonitorBody.appendChild(tr);
      });
    }

    var safetyMonitorSave = document.getElementById('safetyMonitorSave');
    var safetyMonitorStatus = document.getElementById('safetyMonitorStatus');
    if (safetyMonitorSave) {
      safetyMonitorSave.addEventListener('click', function () {
        var latest = loadContent();
        latest.safety = latest.safety || {};
        latest.safety.accidentMonitor = latest.safety.accidentMonitor || {};
        latest.safety.accidentMonitor.month = safeStr(document.getElementById('safetyMonitorMonth').value).trim();
        latest.safety.accidentMonitor.title = safeStr(document.getElementById('safetyMonitorTitle').value).trim();
        latest.safety.accidentMonitor.unit = safeStr(document.getElementById('safetyMonitorUnit').value).trim();
        latest.safety.accidentMonitor.cell = safeStr(document.getElementById('safetyMonitorCell').value).trim();
        latest.safety.accidentMonitor.issueNo = safeStr(document.getElementById('safetyMonitorIssue').value).trim();
        latest.safety.accidentMonitor.docNo = safeStr(document.getElementById('safetyMonitorDoc').value).trim();

        var body = document.getElementById('safetyMonitorTableBody');
        var nextRows = [];
        if (body) {
          Array.prototype.slice.call(body.querySelectorAll('tr')).forEach(function (tr) {
            var inputs = tr.querySelectorAll('input');
            nextRows.push({
              sno: inputs[0] ? inputs[0].value : '',
              date: inputs[1] ? inputs[1].value : '',
              shift: inputs[2] ? inputs[2].value : '',
              details: inputs[3] ? inputs[3].value : '',
              counter: inputs[4] ? inputs[4].value : '',
              resp: inputs[5] ? inputs[5].value : '',
              tgtDate: inputs[6] ? inputs[6].value : '',
              status: inputs[7] ? inputs[7].value : ''
            });
          });
        }
        latest.safety.accidentMonitor.rows = nextRows;

        saveContent(latest);
        if (safetyMonitorStatus) safetyMonitorStatus.textContent = 'Saved.';
      });
    }

    // ----------------------------
    // Safety - Accident Trend
    // ----------------------------
    function initNumberRow(rowEl, len, prefixLabel) {
      if (!rowEl) return;
      rowEl.innerHTML = '';
      if (prefixLabel) {
        var td0 = document.createElement('td');
        td0.textContent = prefixLabel;
        rowEl.appendChild(td0);
      }
      for (var i = 0; i < len; i++) {
        var td = document.createElement('td');
        var inp = document.createElement('input');
        inp.type = 'number';
        inp.step = '1';
        inp.min = '0';
        inp.value = '0';
        td.appendChild(inp);
        rowEl.appendChild(td);
      }
    }

    setText('safetyTrendTitle', safeStr(content.safety.accidentTrend && content.safety.accidentTrend.title));
    setText('safetyTrendYear', safeStr(content.safety.accidentTrend && content.safety.accidentTrend.year));
    setText('safetyTrendUnit', safeStr(content.safety.accidentTrend && content.safety.accidentTrend.unit));
    setText('safetyTrendCell', safeStr(content.safety.accidentTrend && content.safety.accidentTrend.cell));
    setText('safetyTrendYMax', String((content.safety.accidentTrend && content.safety.accidentTrend.yMax) || ''));
    setText('safetyTrendIssue', safeStr(content.safety.accidentTrend && content.safety.accidentTrend.issueNo));
    setText('safetyTrendDoc', safeStr(content.safety.accidentTrend && content.safety.accidentTrend.docNo));

    var safetyTrendRow = document.getElementById('safetyTrendDataRow');
    if (safetyTrendRow) {
      initNumberRow(safetyTrendRow, 12, null);
      var values = ensureArrayLen((content.safety.accidentTrend && content.safety.accidentTrend.actual) || [], 12, 0);
      Array.prototype.slice.call(safetyTrendRow.querySelectorAll('input')).forEach(function (inp, idx) {
        inp.value = String(values[idx] || 0);
      });
    }

    var safetyTrendSave = document.getElementById('safetyTrendSave');
    var safetyTrendStatus = document.getElementById('safetyTrendStatus');
    if (safetyTrendSave) {
      safetyTrendSave.addEventListener('click', function () {
        var latest = loadContent();
        latest.safety = latest.safety || {};
        latest.safety.accidentTrend = latest.safety.accidentTrend || {};
        latest.safety.accidentTrend.title = safeStr(document.getElementById('safetyTrendTitle').value).trim();
        latest.safety.accidentTrend.year = safeStr(document.getElementById('safetyTrendYear').value).trim();
        latest.safety.accidentTrend.unit = safeStr(document.getElementById('safetyTrendUnit').value).trim();
        latest.safety.accidentTrend.cell = safeStr(document.getElementById('safetyTrendCell').value).trim();
        latest.safety.accidentTrend.yMax = safeNum(document.getElementById('safetyTrendYMax').value, 5);
        latest.safety.accidentTrend.issueNo = safeStr(document.getElementById('safetyTrendIssue').value).trim();
        latest.safety.accidentTrend.docNo = safeStr(document.getElementById('safetyTrendDoc').value).trim();

        var row = document.getElementById('safetyTrendDataRow');
        var vals = [];
        if (row) {
          Array.prototype.slice.call(row.querySelectorAll('input')).forEach(function (inp) {
            vals.push(safeNum(inp.value, 0));
          });
        }
        latest.safety.accidentTrend.actual = vals;
        saveContent(latest);
        if (safetyTrendStatus) safetyTrendStatus.textContent = 'Saved.';
      });
    }

    var safetyTrendReset = document.getElementById('safetyTrendReset');
    if (safetyTrendReset) {
      safetyTrendReset.addEventListener('click', function () {
        var row = document.getElementById('safetyTrendDataRow');
        if (row) {
          Array.prototype.slice.call(row.querySelectorAll('input')).forEach(function (inp) { inp.value = '0'; });
        }
        var latest = loadContent();
        latest.safety = latest.safety || {};
        latest.safety.accidentTrend = latest.safety.accidentTrend || {};
        latest.safety.accidentTrend.actual = Array.from({ length: 12 }, function () { return 0; });
        saveContent(latest);
        if (safetyTrendStatus) safetyTrendStatus.textContent = 'Reset to 0.';
      });
    }

    // ----------------------------
    // Kaizen image (IndexedDB)
    // ----------------------------
    var kaizenUpload = document.getElementById('kaizenUpload');
    var kaizenSave = document.getElementById('kaizenSave');
    var kaizenStatus = document.getElementById('kaizenStatus');
    var pendingKaizen = null;
    if (kaizenUpload) {
      kaizenUpload.addEventListener('change', function () {
        pendingKaizen = kaizenUpload.files && kaizenUpload.files[0] ? kaizenUpload.files[0] : null;
        if (!kaizenSave) return;
        kaizenSave.disabled = !pendingKaizen;
        kaizenSave.classList.toggle('is-hidden', !pendingKaizen);
      });
    }
    if (kaizenSave) {
      kaizenSave.addEventListener('click', function () {
        if (!pendingKaizen) return;
        if (kaizenStatus) kaizenStatus.textContent = 'Saving…';
        storeMediaFile('kaizenImage', pendingKaizen).then(function () {
          var latest = loadContent();
          latest.assets = latest.assets || {};
          latest.assets.kaizenImageStored = true;
          saveContent(latest);
          pendingKaizen = null;
          if (kaizenUpload) kaizenUpload.value = '';
          kaizenSave.disabled = true;
          kaizenSave.classList.add('is-hidden');
          if (kaizenStatus) kaizenStatus.textContent = 'Saved.';
        }).catch(function (err) {
          if (kaizenStatus) kaizenStatus.textContent = (err && err.message) ? err.message : 'Save failed';
          if (kaizenStatus) kaizenStatus.classList.add('is-error');
        });
      });
    }

    // ----------------------------
    // Human Dev - Operator Skill Matrix image (IndexedDB) (Kaizen-like)
    // ----------------------------
    var operatorSkillUpload = document.getElementById('operatorSkillUpload');
    var operatorSkillSave = document.getElementById('operatorSkillSave');
    var operatorSkillStatus = document.getElementById('operatorSkillStatus');
    var pendingOperatorSkill = null;
    if (operatorSkillUpload) {
      operatorSkillUpload.addEventListener('change', function () {
        pendingOperatorSkill = operatorSkillUpload.files && operatorSkillUpload.files[0] ? operatorSkillUpload.files[0] : null;
        if (!operatorSkillSave) return;
        operatorSkillSave.disabled = !pendingOperatorSkill;
        operatorSkillSave.classList.toggle('is-hidden', !pendingOperatorSkill);
      });
    }
    if (operatorSkillSave) {
      operatorSkillSave.addEventListener('click', function () {
        if (!pendingOperatorSkill) return;
        if (operatorSkillStatus) operatorSkillStatus.textContent = 'Saving…';
        storeMediaFile('operatorSkillMatrix', pendingOperatorSkill).then(function () {
          var latest = loadContent();
          latest.assets = latest.assets || {};
          latest.assets.operatorSkillMatrixStored = true;
          saveContent(latest);
          pendingOperatorSkill = null;
          if (operatorSkillUpload) operatorSkillUpload.value = '';
          operatorSkillSave.disabled = true;
          operatorSkillSave.classList.add('is-hidden');
          if (operatorSkillStatus) operatorSkillStatus.textContent = 'Saved.';
        }).catch(function (err) {
          if (operatorSkillStatus) operatorSkillStatus.textContent = (err && err.message) ? err.message : 'Save failed';
          if (operatorSkillStatus) operatorSkillStatus.classList.add('is-error');
        });
      });
    }

    // ----------------------------
    // Human Dev - Absenteeism trend (Daily, 31 days)
    // ----------------------------
    function ensureAbs(obj) {
      obj.humanDev = obj.humanDev || {};
      obj.humanDev.absenteeismDaily = obj.humanDev.absenteeismDaily || {};
      var a = obj.humanDev.absenteeismDaily;
      if (typeof a.title !== 'string') a.title = 'ABSENTEEISM DAILY TREND';
      if (typeof a.subtitle !== 'string') a.subtitle = 'SHIFT A LEAVE TREND';
      if (typeof a.month !== 'string') a.month = 'Dec-25';
      if (typeof a.unit !== 'string') a.unit = '18/SCS';
      if (typeof a.line !== 'string') a.line = 'BKT';
      if (typeof a.issueNo !== 'string') a.issueNo = '1';
      if (typeof a.docNo !== 'string') a.docNo = 'CM / HD / 001';
      a.yMax = safeNum(a.yMax, 100);
      a.actual = ensureArrayLen(a.actual, 31, 0).map(function (v) { return safeNum(v, 0); });
      return obj;
    }

    content = ensureAbs(content);

    setText('absAdminTitle', safeStr(content.humanDev.absenteeismDaily.title));
    setText('absAdminSubtitle', safeStr(content.humanDev.absenteeismDaily.subtitle));
    setText('absAdminMonth', safeStr(content.humanDev.absenteeismDaily.month));
    setText('absAdminUnit', safeStr(content.humanDev.absenteeismDaily.unit));
    setText('absAdminLine', safeStr(content.humanDev.absenteeismDaily.line));
    setText('absAdminYMax', String(content.humanDev.absenteeismDaily.yMax || ''));
    setText('absAdminIssue', safeStr(content.humanDev.absenteeismDaily.issueNo));
    setText('absAdminDoc', safeStr(content.humanDev.absenteeismDaily.docNo));

    var absAdminThead = document.getElementById('absAdminThead');
    var absAdminRow = document.getElementById('absAdminRow');
    if (absAdminThead && absAdminRow) {
      var hr2 = document.createElement('tr');
      var head2 = '';
      for (var d2 = 1; d2 <= 31; d2++) head2 += '<th>' + d2 + '</th>';
      hr2.innerHTML = head2;
      absAdminThead.innerHTML = '';
      absAdminThead.appendChild(hr2);

      absAdminRow.innerHTML = '';
      Array.prototype.slice.call(content.humanDev.absenteeismDaily.actual).forEach(function (v, idx) {
        var td = document.createElement('td');
        td.innerHTML = '<input type="number" step="1" min="0" data-i="' + idx + '" value="' + safeNum(v, 0) + '">';
        absAdminRow.appendChild(td);
      });

      absAdminRow.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || t.tagName !== 'INPUT' || !t.dataset) return;
        var i = safeNum(t.dataset.i, -1);
        if (i < 0 || i > 30) return;
        content.humanDev.absenteeismDaily.actual[i] = safeNum(t.value, 0);
      });
    }

    var absAdminSave = document.getElementById('absAdminSave');
    var absAdminStatus = document.getElementById('absAdminStatus');
    if (absAdminSave) {
      absAdminSave.addEventListener('click', function () {
        var latest = ensureAbs(loadContent());
        latest.humanDev.absenteeismDaily.title = safeStr(document.getElementById('absAdminTitle').value).trim();
        latest.humanDev.absenteeismDaily.subtitle = safeStr(document.getElementById('absAdminSubtitle').value).trim();
        latest.humanDev.absenteeismDaily.month = safeStr(document.getElementById('absAdminMonth').value).trim();
        latest.humanDev.absenteeismDaily.unit = safeStr(document.getElementById('absAdminUnit').value).trim();
        latest.humanDev.absenteeismDaily.line = safeStr(document.getElementById('absAdminLine').value).trim();
        latest.humanDev.absenteeismDaily.yMax = safeNum(document.getElementById('absAdminYMax').value, 100);
        latest.humanDev.absenteeismDaily.issueNo = safeStr(document.getElementById('absAdminIssue').value).trim();
        latest.humanDev.absenteeismDaily.docNo = safeStr(document.getElementById('absAdminDoc').value).trim();
        latest.humanDev.absenteeismDaily.actual = content.humanDev.absenteeismDaily.actual;
        saveContent(latest);
        if (absAdminStatus) absAdminStatus.textContent = 'Saved.';
      });
    }

    var absAdminReset = document.getElementById('absAdminReset');
    if (absAdminReset) {
      absAdminReset.addEventListener('click', function () {
        content = ensureAbs(loadContent());
        content.humanDev.absenteeismDaily.actual = Array.from({ length: 31 }, function () { return 0; });
        if (absAdminRow) {
          Array.prototype.slice.call(absAdminRow.querySelectorAll('input')).forEach(function (inp) { inp.value = '0'; });
        }
        saveContent(content);
        if (absAdminStatus) absAdminStatus.textContent = 'Reset to 0.';
      });
    }

    // ----------------------------
    // Human Dev - Operator Training Schedule (table)
    // ----------------------------
    function ensureTs(obj) {
      obj.humanDev = obj.humanDev || {};
      obj.humanDev.trainingSchedule = obj.humanDev.trainingSchedule || {};
      var t = obj.humanDev.trainingSchedule;
      if (typeof t.year !== 'string') t.year = '25-26';
      if (typeof t.cell !== 'string') t.cell = 'BKT';
      if (typeof t.issueNo !== 'string') t.issueNo = '1';
      if (typeof t.docNo !== 'string') t.docNo = 'CM / HD / 003';
      t.rows = Array.isArray(t.rows) ? t.rows.slice(0) : [];
      while (t.rows.length < 12) t.rows.push({});
      t.rows = t.rows.slice(0, 12).map(function (r, idx) {
        r = (r && typeof r === 'object') ? r : {};
        return {
          sno: idx + 1,
          operatorName: safeStr(r.operatorName),
          subject: safeStr(r.subject),
          backup: safeStr(r.backup),
          responsibility: safeStr(r.responsibility),
          plannedOn: safeStr(r.plannedOn),
          signature: safeStr(r.signature),
          status: safeStr(r.status)
        };
      });
      return obj;
    }

    content = ensureTs(content);

    setText('tsAdminYear', safeStr(content.humanDev.trainingSchedule.year));
    setText('tsAdminCell', safeStr(content.humanDev.trainingSchedule.cell));
    setText('tsAdminIssue', safeStr(content.humanDev.trainingSchedule.issueNo));
    setText('tsAdminDoc', safeStr(content.humanDev.trainingSchedule.docNo));

    var tsAdminTbody = document.getElementById('tsAdminTbody');
    if (tsAdminTbody) {
      tsAdminTbody.innerHTML = '';
      content.humanDev.trainingSchedule.rows.forEach(function (r, idx) {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td><input type="text" value="' + (idx + 1) + '" disabled></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="operatorName" value="' + safeStr(r.operatorName) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="subject" value="' + safeStr(r.subject) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="backup" value="' + safeStr(r.backup) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="responsibility" value="' + safeStr(r.responsibility) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="plannedOn" value="' + safeStr(r.plannedOn) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="signature" value="' + safeStr(r.signature) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="status" value="' + safeStr(r.status) + '"></td>';
        tsAdminTbody.appendChild(tr);
      });

      tsAdminTbody.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.dataset) return;
        var row = safeNum(t.dataset.row, -1);
        var k = t.dataset.k;
        if (row < 0 || row >= 12 || !k) return;
        var r = content.humanDev.trainingSchedule.rows[row];
        if (!r) return;
        r[k] = t.value;
      });
    }

    var tsAdminSave = document.getElementById('tsAdminSave');
    var tsAdminStatus = document.getElementById('tsAdminStatus');
    if (tsAdminSave) {
      tsAdminSave.addEventListener('click', function () {
        var latest = ensureTs(loadContent());
        latest.humanDev.trainingSchedule.year = safeStr(document.getElementById('tsAdminYear').value).trim();
        latest.humanDev.trainingSchedule.cell = safeStr(document.getElementById('tsAdminCell').value).trim();
        latest.humanDev.trainingSchedule.issueNo = safeStr(document.getElementById('tsAdminIssue').value).trim();
        latest.humanDev.trainingSchedule.docNo = safeStr(document.getElementById('tsAdminDoc').value).trim();
        latest.humanDev.trainingSchedule.rows = content.humanDev.trainingSchedule.rows;
        saveContent(latest);
        if (tsAdminStatus) tsAdminStatus.textContent = 'Saved.';
      });
    }

    // ----------------------------
    // Quality - Rejection graphs
    // ----------------------------
    function initTwoRows(rowTargetId, rowActualId, len, existingTarget, existingActual) {
      var rowT = document.getElementById(rowTargetId);
      var rowA = document.getElementById(rowActualId);
      if (rowT) initNumberRow(rowT, len, 'Target');
      if (rowA) initNumberRow(rowA, len, 'Actual');
      var tVals = ensureArrayLen(existingTarget || [], len, 0);
      var aVals = ensureArrayLen(existingActual || [], len, 0);
      if (rowT) Array.prototype.slice.call(rowT.querySelectorAll('input')).forEach(function (inp, idx) { inp.value = String(tVals[idx] || 0); });
      if (rowA) Array.prototype.slice.call(rowA.querySelectorAll('input')).forEach(function (inp, idx) { inp.value = String(aVals[idx] || 0); });
    }

    setText('qDailyTitle', safeStr(content.quality.dailyRejection && content.quality.dailyRejection.title));
    setText('qDailyYMax', String((content.quality.dailyRejection && content.quality.dailyRejection.yMax) || ''));
    initTwoRows('qDailyTargetRow', 'qDailyActualRow', 14,
      content.quality.dailyRejection && content.quality.dailyRejection.target,
      content.quality.dailyRejection && content.quality.dailyRejection.actual
    );

    setText('qMonthlyTitle', safeStr(content.quality.monthlyRejection && content.quality.monthlyRejection.title));
    setText('qMonthlyYMax', String((content.quality.monthlyRejection && content.quality.monthlyRejection.yMax) || ''));
    initTwoRows('qMonthlyTargetRow', 'qMonthlyActualRow', 12,
      content.quality.monthlyRejection && content.quality.monthlyRejection.target,
      content.quality.monthlyRejection && content.quality.monthlyRejection.actual
    );

    var qualityRejectionSave = document.getElementById('qualityRejectionSave');
    var qualityRejectionStatus = document.getElementById('qualityRejectionStatus');
    if (qualityRejectionSave) {
      qualityRejectionSave.addEventListener('click', function () {
        var latest = loadContent();
        latest.quality = latest.quality || {};

        function readRowInputs(rowId) {
          var row = document.getElementById(rowId);
          if (!row) return [];
          return Array.prototype.slice.call(row.querySelectorAll('input')).map(function (inp) { return safeNum(inp.value, 0); });
        }

        latest.quality.dailyRejection = {
          title: safeStr(document.getElementById('qDailyTitle').value).trim(),
          yMax: safeNum(document.getElementById('qDailyYMax').value, 5),
          target: readRowInputs('qDailyTargetRow'),
          actual: readRowInputs('qDailyActualRow')
        };

        latest.quality.monthlyRejection = {
          title: safeStr(document.getElementById('qMonthlyTitle').value).trim(),
          yMax: safeNum(document.getElementById('qMonthlyYMax').value, 5),
          target: readRowInputs('qMonthlyTargetRow'),
          actual: readRowInputs('qMonthlyActualRow')
        };

        saveContent(latest);
        if (qualityRejectionStatus) qualityRejectionStatus.textContent = 'Saved.';
      });
    }

    function zeroRowInputs(rowId) {
      var row = document.getElementById(rowId);
      if (!row) return [];
      var out = [];
      Array.prototype.slice.call(row.querySelectorAll('input')).forEach(function (inp) {
        inp.value = '0';
        out.push(0);
      });
      return out;
    }

    var qDailyReset = document.getElementById('qDailyReset');
    if (qDailyReset) {
      qDailyReset.addEventListener('click', function () {
        var zt = zeroRowInputs('qDailyTargetRow');
        var za = zeroRowInputs('qDailyActualRow');
        var latest = loadContent();
        latest.quality = latest.quality || {};
        latest.quality.dailyRejection = latest.quality.dailyRejection || {};
        latest.quality.dailyRejection.target = ensureArrayLen(zt, 14, 0);
        latest.quality.dailyRejection.actual = ensureArrayLen(za, 14, 0);
        saveContent(latest);
        if (qualityRejectionStatus) qualityRejectionStatus.textContent = 'Daily graph reset to 0.';
      });
    }

    var qMonthlyReset = document.getElementById('qMonthlyReset');
    if (qMonthlyReset) {
      qMonthlyReset.addEventListener('click', function () {
        var zt = zeroRowInputs('qMonthlyTargetRow');
        var za = zeroRowInputs('qMonthlyActualRow');
        var latest = loadContent();
        latest.quality = latest.quality || {};
        latest.quality.monthlyRejection = latest.quality.monthlyRejection || {};
        latest.quality.monthlyRejection.target = ensureArrayLen(zt, 12, 0);
        latest.quality.monthlyRejection.actual = ensureArrayLen(za, 12, 0);
        saveContent(latest);
        if (qualityRejectionStatus) qualityRejectionStatus.textContent = 'Monthly graph reset to 0.';
      });
    }

    // ----------------------------
    // Quality - Problem countermeasure
    // ----------------------------
    setText('pcAdminUnit', safeStr(content.quality.problemCounter && content.quality.problemCounter.unit));
    setText('pcAdminCell', safeStr(content.quality.problemCounter && content.quality.problemCounter.cell));
    setText('pcAdminIssue', safeStr(content.quality.problemCounter && content.quality.problemCounter.issueNo));
    setText('pcAdminDoc', safeStr(content.quality.problemCounter && content.quality.problemCounter.docNo));

    var pcAdminTbody = document.getElementById('pcAdminTbody');
    if (pcAdminTbody) {
      var pcRows = ensureArrayLen((content.quality.problemCounter && content.quality.problemCounter.rows) || [], 8, null)
        .map(function (r, idx) {
          return r && typeof r === 'object' ? r : { sno: idx + 1, defect: '', root: '', idea: '', resp: '', targetDate: '', status: '' };
        });
      pcAdminTbody.innerHTML = '';
      pcRows.forEach(function (r, idx) {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td><input type="text" value="' + (r.sno || (idx + 1)) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.defect) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.root) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.idea) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.resp) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.targetDate) + '"></td>' +
          '<td><input type="text" value="' + safeStr(r.status) + '"></td>';
        pcAdminTbody.appendChild(tr);
      });
    }

    var pcAdminSave = document.getElementById('pcAdminSave');
    var pcAdminStatus = document.getElementById('pcAdminStatus');
    if (pcAdminSave) {
      pcAdminSave.addEventListener('click', function () {
        var latest = loadContent();
        latest.quality = latest.quality || {};
        latest.quality.problemCounter = latest.quality.problemCounter || {};
        latest.quality.problemCounter.unit = safeStr(document.getElementById('pcAdminUnit').value).trim();
        latest.quality.problemCounter.cell = safeStr(document.getElementById('pcAdminCell').value).trim();
        latest.quality.problemCounter.issueNo = safeStr(document.getElementById('pcAdminIssue').value).trim();
        latest.quality.problemCounter.docNo = safeStr(document.getElementById('pcAdminDoc').value).trim();

        var body = document.getElementById('pcAdminTbody');
        var out = [];
        if (body) {
          Array.prototype.slice.call(body.querySelectorAll('tr')).forEach(function (tr) {
            var inputs = tr.querySelectorAll('input');
            out.push({
              sno: inputs[0] ? inputs[0].value : '',
              defect: inputs[1] ? inputs[1].value : '',
              root: inputs[2] ? inputs[2].value : '',
              idea: inputs[3] ? inputs[3].value : '',
              resp: inputs[4] ? inputs[4].value : '',
              targetDate: inputs[5] ? inputs[5].value : '',
              status: inputs[6] ? inputs[6].value : ''
            });
          });
        }
        latest.quality.problemCounter.rows = out;
        saveContent(latest);
        if (pcAdminStatus) pcAdminStatus.textContent = 'Saved.';
      });
    }

    // ----------------------------
    // Production - Gap analysis (6 sheets)
    // ----------------------------
    function ensureGapStructure(obj) {
      obj.production = obj.production || {};
      obj.production.gapAnalysis = obj.production.gapAnalysis || {};
      var ga = obj.production.gapAnalysis;
      ga.sheets = Array.isArray(ga.sheets) ? ga.sheets.slice(0) : [];
      while (ga.sheets.length < 6) {
        ga.sheets.push(null);
      }
      ga.sheets = ga.sheets.map(function (sheet, idx) {
        if (!sheet || typeof sheet !== 'object') {
          return { name: 'Sheet ' + (idx + 1), rows: [] };
        }
        sheet.rows = Array.isArray(sheet.rows) ? sheet.rows.slice(0) : [];
        return sheet;
      });
      if (typeof ga.month !== 'string') ga.month = 'Jan-25';
      if (typeof ga.cell !== 'string') ga.cell = 'BKT';
      if (typeof ga.issueNo !== 'string') ga.issueNo = '1';
      if (typeof ga.docNo !== 'string') ga.docNo = 'CM / P / 001';
      return obj;
    }

    function ensureGapRows(sheet, desiredLen, sheetIdx) {
      var len = Number(desiredLen);
      if (!Number.isFinite(len) || len <= 0) len = 50;
      var si = Number(sheetIdx);
      if (!Number.isFinite(si) || si < 0) si = 0;
      var serialOffset = si * 5; // Sheet 1 => 0, Sheet 2 => 5, ...
      var out = Array.isArray(sheet.rows) ? sheet.rows.slice(0) : [];
      while (out.length < len) {
        var idx = out.length;
        var group = Math.floor(idx / 10); // 0–4 => S.no 1–5
        var lineInGroup = idx % 10;
        out.push({
          sno: serialOffset + group + 1,
          date: '',
          success: '',
          // For each S.no: first 5 lines Shift A, next 5 lines Shift B
          shift: lineInGroup < 5 ? 'A' : 'B',
          reason: '',
          action: '',
          resp: '',
          target: '',
          status: '',
          attT: false,
          attM: false,
          attP: false,
          attQ: false
        });
      }
      sheet.rows = out.slice(0, len);
      return sheet;
    }

    content = ensureGapStructure(content);

    setText('gapAdminMonth', safeStr(content.production.gapAnalysis.month));
    setText('gapAdminCell', safeStr(content.production.gapAnalysis.cell));
    setText('gapAdminIssue', safeStr(content.production.gapAnalysis.issueNo));
    setText('gapAdminDoc', safeStr(content.production.gapAnalysis.docNo));

    var gapAdminSheetIndex = document.getElementById('gapAdminSheetIndex');
    var gapAdminSheetTitle = document.getElementById('gapAdminSheetTitle');
    var gapAdminTbody = document.getElementById('gapAdminTbody');
    var gapAdminStatus = document.getElementById('gapAdminStatus');

    function getPlanVsActualSuccessRate(shiftKey, dayNumber) {
      try {
        if (!dayNumber) return '';
        // Prefer in-memory admin content (latest edits), fallback to storage.
        var p = content && content.production ? content.production : null;
        if (!p) {
          var latest = loadContent();
          p = latest && latest.production ? latest.production : null;
        }
        if (!p) return '';
        var cfg = null;
        if (p.planVsActualShifts && typeof p.planVsActualShifts === 'object') {
          cfg = p.planVsActualShifts[shiftKey] || null;
        } else if (p.planVsActual) {
          cfg = p.planVsActual;
        }
        if (!cfg || !Array.isArray(cfg.rows)) return '';
        var sr = cfg.rows.find(function (r) { return r && r.key === 'successRate'; });
        if (!sr || !Array.isArray(sr.values)) return '';
        var v = Number(sr.values[dayNumber - 1]);
        if (!Number.isFinite(v)) return '';
        return String(Math.round(v));
      } catch (_) {
        return '';
      }
    }

    function renderGapSheet() {
      var sheetIdx = safeNum(gapAdminSheetIndex && gapAdminSheetIndex.value, 1) - 1;
      if (sheetIdx < 0) sheetIdx = 0;
      if (sheetIdx > 5) sheetIdx = 5;
      if (gapAdminSheetIndex) gapAdminSheetIndex.value = String(sheetIdx + 1);

      var desiredLen = (sheetIdx === 5) ? 60 : 50; // Sheet 6: add one more S.no group
      var sheet = ensureGapRows(content.production.gapAnalysis.sheets[sheetIdx], desiredLen, sheetIdx);
      content.production.gapAnalysis.sheets[sheetIdx] = sheet;

      if (gapAdminSheetTitle) {
        gapAdminSheetTitle.value = safeStr(sheet.name);
      }

      if (!gapAdminTbody) return;
      gapAdminTbody.innerHTML = '';
      sheet.rows.forEach(function (r, idx) {
        var tr = document.createElement('tr');
        if (idx > 0 && idx % 10 === 0) tr.classList.add('gap-sno-sep');
        if (idx % 10 === 5) tr.classList.add('gap-shift-sep');
        var html = '';

        // S.no only once per 10 lines
        if (idx % 10 === 0) {
          var snoVal = r.sno || (Math.floor(idx / 10) + 1);
          html += '<td class="gap-sno-cell" rowspan="10">' + snoVal + '</td>';
        }

        // Date one per shift (rowspan=5)
        var lineInGroup = idx % 10;
        if (lineInGroup === 0 || lineInGroup === 5) {
          html += '<td rowspan="5"><input type="text" data-row="' + idx + '" data-field="date" value="' + safeStr(r.date) + '"></td>';
        }

        // Shift + Success shown once per 5 lines (rowspan=5)
        var shiftLabel = (safeStr(r.shift) || (idx % 10 < 5 ? 'A' : 'B')).toUpperCase();
        if (lineInGroup === 0 || lineInGroup === 5) {
          // Day = S.no (not the date text)
          var computed = getPlanVsActualSuccessRate(shiftLabel === 'B' ? 'B' : 'A', Number(r.sno));
          var display = computed || safeStr(r.success);
          html +=
            '<td class="gap-admin-shift-success-cell" rowspan="5">' +
              '<span class="gap-admin-shift-tag">SHIFT ' + shiftLabel + '</span>' +
              '<input type="text" value="' + display + '" disabled>' +
            '</td>';
        }

        html +=
          '<td><input type="text" data-row="' + idx + '" data-field="reason" value="' + safeStr(r.reason) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-field="action" value="' + safeStr(r.action) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-field="resp" value="' + safeStr(r.resp) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-field="target" value="' + safeStr(r.target) + '"></td>' +
          '<td>' +
            '<select data-row="' + idx + '" data-field="status">' +
              '<option value=""' + (!safeStr(r.status) ? ' selected' : '') + '></option>' +
              '<option value="NC"' + (safeStr(r.status) === 'NC' ? ' selected' : '') + '>NC</option>' +
              '<option value="C"' + (safeStr(r.status) === 'C' ? ' selected' : '') + '>C</option>' +
            '</select>' +
          '</td>' +
          '<td style="text-align:center"><input type="checkbox" data-row="' + idx + '" data-field="attT"' + (r.attT ? ' checked' : '') + '></td>' +
          '<td style="text-align:center"><input type="checkbox" data-row="' + idx + '" data-field="attM"' + (r.attM ? ' checked' : '') + '></td>' +
          '<td style="text-align:center"><input type="checkbox" data-row="' + idx + '" data-field="attP"' + (r.attP ? ' checked' : '') + '></td>' +
          '<td style="text-align:center"><input type="checkbox" data-row="' + idx + '" data-field="attQ"' + (r.attQ ? ' checked' : '') + '></td>';

        tr.innerHTML = html;
        gapAdminTbody.appendChild(tr);
      });
    }

    if (gapAdminSheetIndex) {
      gapAdminSheetIndex.addEventListener('change', function () {
        renderGapSheet();
      });
    }

    if (gapAdminTbody) {
      gapAdminTbody.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.dataset) return;
        var row = safeNum(t.dataset.row, -1);
        var field = t.dataset.field;
        if (row < 0 || !field) return;
        var sheetIdx = safeNum(gapAdminSheetIndex && gapAdminSheetIndex.value, 1) - 1;
        if (sheetIdx < 0) sheetIdx = 0;
        if (sheetIdx > 5) sheetIdx = 5;
        var sheet = content.production.gapAnalysis.sheets[sheetIdx];
        if (!sheet || !sheet.rows || !sheet.rows[row]) return;
        if (t.type === 'checkbox') {
          sheet.rows[row][field] = t.checked;
        } else {
          sheet.rows[row][field] = t.value;
        }
      });
    }

    renderGapSheet();

    var gapAdminSave = document.getElementById('gapAdminSave');
    if (gapAdminSave) {
      gapAdminSave.addEventListener('click', function () {
        var latest = loadContent();
        latest = ensureGapStructure(latest);

        latest.production.gapAnalysis.month = safeStr(document.getElementById('gapAdminMonth').value).trim();
        latest.production.gapAnalysis.cell = safeStr(document.getElementById('gapAdminCell').value).trim();
        latest.production.gapAnalysis.issueNo = safeStr(document.getElementById('gapAdminIssue').value).trim();
        latest.production.gapAnalysis.docNo = safeStr(document.getElementById('gapAdminDoc').value).trim();

        var sheetIdx = safeNum(gapAdminSheetIndex && gapAdminSheetIndex.value, 1) - 1;
        if (sheetIdx < 0) sheetIdx = 0;
        if (sheetIdx > 5) sheetIdx = 5;

        var desiredLen = (sheetIdx === 5) ? 60 : 50;
        var currentSheet = ensureGapRows(content.production.gapAnalysis.sheets[sheetIdx], desiredLen, sheetIdx);
        currentSheet.name = safeStr(gapAdminSheetTitle && gapAdminSheetTitle.value).trim() || ('Sheet ' + (sheetIdx + 1));
        content.production.gapAnalysis.sheets[sheetIdx] = currentSheet;

        latest.production.gapAnalysis.sheets = content.production.gapAnalysis.sheets;

        saveContent(latest);
        if (gapAdminStatus) gapAdminStatus.textContent = 'Saved.';
      });
    }

    // ----------------------------
    // Production - Change over time monitoring (6 C/O × T/A × 31 days)
    // ----------------------------
    var COT_DAYS = 31;
    var COT_COS = 6;

    function ensureCot(obj) {
      obj.production = obj.production || {};
      obj.production.changeOverTime = obj.production.changeOverTime || {};
      var c = obj.production.changeOverTime;
      c.meta = c.meta && typeof c.meta === 'object' ? c.meta : {};
      if (typeof c.meta.month !== 'string') c.meta.month = 'Jan-26';
      if (typeof c.meta.shift !== 'string') c.meta.shift = 'D/S';
      if (typeof c.meta.unit !== 'string') c.meta.unit = '18/SCS';
      if (typeof c.meta.cell !== 'string') c.meta.cell = 'BAL';
      c.yMax = safeNum(c.yMax, 75);

      c.rows = Array.isArray(c.rows) ? c.rows.slice(0) : [];
      while (c.rows.length < COT_COS) c.rows.push(null);
      c.rows = c.rows.slice(0, COT_COS).map(function (r, idx) {
        if (!r || typeof r !== 'object') r = {};
        var t = ensureArrayLen(r.t, COT_DAYS, 0).map(function (v) { return safeNum(v, 0); });
        var a = ensureArrayLen(r.a, COT_DAYS, 0).map(function (v) { return safeNum(v, 0); });
        return { label: 'C/O ' + (idx + 1), t: t, a: a };
      });

      obj.production.changeOverTime = c;
      return obj;
    }

    var cotAdminThead = document.getElementById('cotAdminThead');
    var cotAdminTbody = document.getElementById('cotAdminTbody');
    var cotAdminStatus = document.getElementById('cotAdminStatus');

    content = ensureCot(content);

    setText('cotAdminMonth', safeStr(content.production.changeOverTime.meta.month));
    setText('cotAdminShift', safeStr(content.production.changeOverTime.meta.shift));
    setText('cotAdminUnit', safeStr(content.production.changeOverTime.meta.unit));
    setText('cotAdminCell', safeStr(content.production.changeOverTime.meta.cell));
    setText('cotAdminYMax', String(content.production.changeOverTime.yMax || ''));

    function renderCotAdminTable() {
      if (!cotAdminThead || !cotAdminTbody) return;
      cotAdminThead.innerHTML = '';
      cotAdminTbody.innerHTML = '';

      var hr = document.createElement('tr');
      var head = '<th>DATE</th><th></th>';
      for (var d = 1; d <= COT_DAYS; d++) head += '<th>' + d + '</th>';
      hr.innerHTML = head;
      cotAdminThead.appendChild(hr);

      content.production.changeOverTime.rows.forEach(function (row, idx) {
        function rowHtml(kind) {
          var isT = kind === 't';
          var vals = isT ? row.t : row.a;
          var tr = document.createElement('tr');
          tr.dataset.i = String(idx);
          tr.dataset.k = kind;
          var html = '';
          if (isT) {
            html += '<td rowspan="2" style="font-weight:800;white-space:nowrap">' + row.label + '</td>';
          }
          html += '<td style="font-weight:900">' + (isT ? 'T' : 'A') + '</td>';
          for (var j = 0; j < COT_DAYS; j++) {
            html += '<td><input type="number" step="1" min="0" data-day="' + j + '" value="' + safeNum(vals[j], 0) + '"></td>';
          }
          tr.innerHTML = html;
          return tr;
        }
        cotAdminTbody.appendChild(rowHtml('t'));
        cotAdminTbody.appendChild(rowHtml('a'));
      });
    }

    renderCotAdminTable();

    if (cotAdminTbody) {
      cotAdminTbody.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || t.tagName !== 'INPUT' || !t.closest) return;
        var tr = t.closest('tr');
        if (!tr || !tr.dataset) return;
        var i = safeNum(tr.dataset.i, -1);
        var k = tr.dataset.k;
        var day = safeNum(t.dataset.day, -1);
        if (i < 0 || i >= COT_COS) return;
        if (day < 0 || day >= COT_DAYS) return;
        if (k !== 't' && k !== 'a') return;
        var row = content.production.changeOverTime.rows[i];
        if (!row) return;
        row[k][day] = safeNum(t.value, 0);
      });
    }

    var cotAdminSave = document.getElementById('cotAdminSave');
    if (cotAdminSave) {
      cotAdminSave.addEventListener('click', function () {
        var latest = ensureCot(loadContent());
        latest.production.changeOverTime.meta.month = safeStr(document.getElementById('cotAdminMonth').value).trim();
        latest.production.changeOverTime.meta.shift = safeStr(document.getElementById('cotAdminShift').value).trim();
        latest.production.changeOverTime.meta.unit = safeStr(document.getElementById('cotAdminUnit').value).trim();
        latest.production.changeOverTime.meta.cell = safeStr(document.getElementById('cotAdminCell').value).trim();
        latest.production.changeOverTime.yMax = safeNum(document.getElementById('cotAdminYMax').value, 75);
        latest.production.changeOverTime.rows = content.production.changeOverTime.rows;
        saveContent(latest);
        if (cotAdminStatus) cotAdminStatus.textContent = 'Saved.';
      });
    }

    var cotAdminReset = document.getElementById('cotAdminReset');
    if (cotAdminReset) {
      cotAdminReset.addEventListener('click', function () {
        content = ensureCot(loadContent());
        content.production.changeOverTime.rows.forEach(function (row) {
          row.t = Array.from({ length: COT_DAYS }, function () { return 0; });
          row.a = Array.from({ length: COT_DAYS }, function () { return 0; });
        });
        saveContent(content);
        renderCotAdminTable();
        if (cotAdminStatus) cotAdminStatus.textContent = 'Reset to 0.';
      });
    }

    // ----------------------------
    // Production - Plan vs Actual (Daily, 31 columns)
    // ----------------------------
    var PVA_DAYS = 31;
    var PVA_DEFAULT_ROWS = [
      { key: 'plan', label: 'PLAN', type: 'number' },
      { key: 'achieved', label: 'ACHIEVED', type: 'number' },
      { key: 'successRate', label: 'SUCCESS RATE %', type: 'percent_computed' },
      { key: 'totalAvlHours', label: 'TOTAL AVL. HOURS', type: 'minutes' },
      { key: 'totalDownHours', label: 'TOTAL DOWN HOURS', type: 'computed_minutes_sum' },
      { key: 'breakDown', label: 'BREAK DOWN', type: 'minutes' },
      { key: 'changeOver', label: 'CHANGE OVER', type: 'minutes' },
      { key: 'setting', label: 'SETTING', type: 'minutes' },
      { key: 'minorStoppage', label: 'MINOR STOPPAGE', type: 'minutes' },
      { key: 'measureAdj', label: 'MEASURE & ADJ.', type: 'minutes' },
      { key: 'reworkQc', label: 'REWORK/QC analysis', type: 'minutes' },
      { key: 'noMaterial', label: 'NO MATERIAL', type: 'minutes' },
      { key: 'noAirPower', label: 'NO AIR/ POWER', type: 'minutes' },
      { key: 'noOperator', label: 'NO OPERATOR', type: 'minutes' },
      { key: 'cleaningTpm', label: 'CLEANING /TPM', type: 'minutes' },
      { key: 'noPlan', label: 'NO PLAN', type: 'minutes' },
      { key: 'tea', label: 'TEA', type: 'minutes' },
      { key: 'npTrail', label: 'NP - TRAIL', type: 'minutes' },
      { key: 'pokaYoke', label: 'POKA-YOKE', type: 'minutes' },
      { key: 'meeting', label: 'MEETING', type: 'minutes' }
    ];

    function ensurePvaShape(p) {
      p = p && typeof p === 'object' ? p : {};
      p.meta = p.meta && typeof p.meta === 'object' ? p.meta : {};
      if (typeof p.meta.month !== 'string') p.meta.month = 'Jan-26';
      if (typeof p.meta.shift !== 'string') p.meta.shift = 'Day shift';
      if (typeof p.meta.unit !== 'string') p.meta.unit = '18/SCS';
      if (typeof p.meta.cell !== 'string') p.meta.cell = 'BAL';

      p.y = p.y && typeof p.y === 'object' ? p.y : {};
      if (!Number.isFinite(Number(p.y.productionMax))) p.y.productionMax = 1000;
      if (!Number.isFinite(Number(p.y.downtimeMaxHours))) p.y.downtimeMaxHours = 8;

      p.rows = Array.isArray(p.rows) ? p.rows.slice(0) : [];
      var byKey = {};
      p.rows.forEach(function (r) {
        if (!r || typeof r !== 'object') return;
        if (typeof r.key !== 'string' || !r.key) return;
        byKey[r.key] = r;
      });

      p.rows = PVA_DEFAULT_ROWS.map(function (def) {
        var existing = byKey[def.key] || {};
        var values = ensureArrayLen(existing.values, PVA_DAYS, 0).map(function (v) { return safeNum(v, 0); });
        return { key: def.key, label: def.label, type: def.type, values: values };
      });

      return p;
    }

    function ensurePva(obj) {
      obj.production = obj.production || {};
      obj.production.planVsActualShifts = obj.production.planVsActualShifts && typeof obj.production.planVsActualShifts === 'object'
        ? obj.production.planVsActualShifts
        : {};

      // Migration: if old single config exists, copy to Shift A once.
      if (!obj.production.planVsActualShifts.A && obj.production.planVsActual) {
        obj.production.planVsActualShifts.A = obj.production.planVsActual;
      }

      obj.production.planVsActualShifts.A = ensurePvaShape(obj.production.planVsActualShifts.A);
      obj.production.planVsActualShifts.B = ensurePvaShape(obj.production.planVsActualShifts.B);
      return obj;
    }

    function pvaComputeTotalDown(p) {
      if (!p || !Array.isArray(p.rows)) return;
      var totalRow = p.rows.find(function (r) { return r.key === 'totalDownHours'; });
      if (!totalRow) return;
      var startIdx = p.rows.findIndex(function (r) { return r.key === 'breakDown'; });
      if (startIdx < 0) startIdx = 0;
      var downRows = p.rows.slice(startIdx).filter(function (r) { return r.type === 'minutes'; });
      var vals = [];
      for (var d = 0; d < PVA_DAYS; d++) {
        var sum = 0;
        downRows.forEach(function (r) { sum += safeNum(r.values[d], 0); });
        vals.push(sum);
      }
      totalRow.values = vals;
    }

    function pvaComputeSuccessRate(p) {
      if (!p || !Array.isArray(p.rows)) return;
      var planRow = p.rows.find(function (r) { return r.key === 'plan'; });
      var achievedRow = p.rows.find(function (r) { return r.key === 'achieved'; });
      var successRow = p.rows.find(function (r) { return r.key === 'successRate'; });
      if (!planRow || !achievedRow || !successRow) return;
      var out = [];
      for (var d = 0; d < PVA_DAYS; d++) {
        var plan = safeNum(planRow.values[d], 0);
        var ach = safeNum(achievedRow.values[d], 0);
        out.push(plan > 0 ? (ach / plan) * 100 : 0);
      }
      successRow.values = out;
    }

    var pvaAdminThead = document.getElementById('pvaAdminThead');
    var pvaAdminTbody = document.getElementById('pvaAdminTbody');
    var pvaAdminWrap = document.getElementById('pvaAdminTableWrap');
    var pvaAdminStatus = document.getElementById('pvaAdminStatus');
    var pvaAdminShiftKey = document.getElementById('pvaAdminShiftKey');

    content = ensurePva(content);
    var currentShiftKey = pvaAdminShiftKey && pvaAdminShiftKey.value ? pvaAdminShiftKey.value : 'A';
    function currentPva() {
      return content.production.planVsActualShifts[currentShiftKey] || content.production.planVsActualShifts.A;
    }
    pvaComputeTotalDown(currentPva());
    pvaComputeSuccessRate(currentPva());

    function loadPvaFields() {
      var p = currentPva();
      setText('pvaAdminMonth', safeStr(p.meta.month));
      setText('pvaAdminShift', safeStr(p.meta.shift));
      setText('pvaAdminUnit', safeStr(p.meta.unit));
      setText('pvaAdminCell', safeStr(p.meta.cell));
      setText('pvaAdminProdYMax', String(p.y.productionMax || ''));
      setText('pvaAdminDownYMax', String(p.y.downtimeMaxHours || ''));
    }

    loadPvaFields();

    function renderPvaAdminTable() {
      if (!pvaAdminThead || !pvaAdminTbody) return;

      pvaAdminThead.innerHTML = '';
      pvaAdminTbody.innerHTML = '';

      var hr = document.createElement('tr');
      hr.innerHTML = '<th>DATE</th>' +
        (function () {
          var s = '';
          for (var d = 1; d <= PVA_DAYS; d++) s += '<th>' + d + '</th>';
          s += '<th>TOTAL</th>';
          return s;
        })();
      pvaAdminThead.appendChild(hr);

      currentPva().rows.forEach(function (row) {
        var tr = document.createElement('tr');
        tr.dataset.key = row.key;

        var html = '<td style="font-weight:700;white-space:nowrap">' + row.label + '</td>';

        var total = 0;
        for (var i = 0; i < PVA_DAYS; i++) {
          var v = safeNum(row.values[i], 0);
          if (row.type === 'computed_minutes_sum' || row.type === 'percent_computed') {
            html += '<td><input type="number" step="1" min="0" data-day="' + i + '" value="' + v + '" disabled></td>';
          } else if (row.type === 'minutes') {
            html += '<td><input type="number" step="1" min="0" data-day="' + i + '" value="' + v + '"></td>';
          } else {
            html += '<td><input type="number" step="1" min="0" data-day="' + i + '" value="' + v + '"></td>';
          }
          total += v;
        }

        html += '<td><input type="number" step="1" data-total="1" value="' + total + '" disabled></td>';
        tr.innerHTML = html;
        pvaAdminTbody.appendChild(tr);
      });
    }

    function reflectPvaComputedAndTotals() {
      if (!pvaAdminTbody) return;
      var p = currentPva();
      pvaComputeTotalDown(p);
      pvaComputeSuccessRate(p);

      // Update computed row cells
      var computedTr = pvaAdminTbody.querySelector('tr[data-key="totalDownHours"]');
      var computedRow = p.rows.find(function (r) { return r.key === 'totalDownHours'; });
      if (computedTr && computedRow) {
        var computedTotal = 0;
        Array.prototype.slice.call(computedTr.querySelectorAll('input[data-day]')).forEach(function (inp) {
          var d = safeNum(inp.dataset.day, -1);
          if (d < 0 || d >= PVA_DAYS) return;
          var v = safeNum(computedRow.values[d], 0);
          inp.value = String(v);
          computedTotal += v;
        });
        var ct = computedTr.querySelector('input[data-total="1"]');
        if (ct) ct.value = String(computedTotal);
      }

      // Update success rate row cells (computed)
      var srTr = pvaAdminTbody.querySelector('tr[data-key="successRate"]');
      var srRow = p.rows.find(function (r) { return r.key === 'successRate'; });
      if (srTr && srRow) {
        var sumPlan = 0;
        var sumAch = 0;
        var planRow = p.rows.find(function (r) { return r.key === 'plan'; });
        var achRow = p.rows.find(function (r) { return r.key === 'achieved'; });
        for (var dd = 0; dd < PVA_DAYS; dd++) {
          sumPlan += safeNum(planRow && planRow.values ? planRow.values[dd] : 0, 0);
          sumAch += safeNum(achRow && achRow.values ? achRow.values[dd] : 0, 0);
        }
        Array.prototype.slice.call(srTr.querySelectorAll('input[data-day]')).forEach(function (inp) {
          var d = safeNum(inp.dataset.day, -1);
          if (d < 0 || d >= PVA_DAYS) return;
          var v = safeNum(srRow.values[d], 0);
          inp.value = String(Math.round(v));
        });
        var srTotalInp = srTr.querySelector('input[data-total="1"]');
        if (srTotalInp) {
          var totalRate = sumPlan > 0 ? (sumAch / sumPlan) * 100 : 0;
          srTotalInp.value = String(Math.round(totalRate));
        }
      }

      // Update totals for all rows
      Array.prototype.slice.call(pvaAdminTbody.querySelectorAll('tr[data-key]')).forEach(function (tr) {
        var key = tr.dataset.key;
        if (key === 'successRate') return;
        var row = p.rows.find(function (r) { return r.key === key; });
        if (!row) return;
        var sum = 0;
        for (var i = 0; i < PVA_DAYS; i++) sum += safeNum(row.values[i], 0);
        var totalInp = tr.querySelector('input[data-total="1"]');
        if (totalInp) totalInp.value = String(sum);
      });
    }

    renderPvaAdminTable();
    reflectPvaComputedAndTotals();

    if (pvaAdminShiftKey) {
      pvaAdminShiftKey.addEventListener('change', function () {
        currentShiftKey = pvaAdminShiftKey.value === 'B' ? 'B' : 'A';
        loadPvaFields();
        renderPvaAdminTable();
        reflectPvaComputedAndTotals();
        if (pvaAdminStatus) pvaAdminStatus.textContent = '';
      });
    }

    if (pvaAdminTbody) {
      pvaAdminTbody.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || t.tagName !== 'INPUT' || !t.closest) return;
        var tr = t.closest('tr');
        if (!tr || !tr.dataset || !tr.dataset.key) return;
        var key = tr.dataset.key;
        var p = currentPva();
        var row = p.rows.find(function (r) { return r.key === key; });
        if (!row || row.type === 'computed_minutes_sum' || row.type === 'percent_computed') return;
        var day = safeNum(t.dataset.day, -1);
        if (day < 0 || day >= PVA_DAYS) return;
        row.values[day] = safeNum(t.value, 0);
        reflectPvaComputedAndTotals();
      });
    }

    var pvaAdminSave = document.getElementById('pvaAdminSave');
    if (pvaAdminSave) {
      pvaAdminSave.addEventListener('click', function () {
        var latest = ensurePva(loadContent());
        var shiftKey = (pvaAdminShiftKey && pvaAdminShiftKey.value === 'B') ? 'B' : 'A';
        latest.production.planVsActualShifts[shiftKey].meta.month = safeStr(document.getElementById('pvaAdminMonth').value).trim();
        latest.production.planVsActualShifts[shiftKey].meta.shift = safeStr(document.getElementById('pvaAdminShift').value).trim();
        latest.production.planVsActualShifts[shiftKey].meta.unit = safeStr(document.getElementById('pvaAdminUnit').value).trim();
        latest.production.planVsActualShifts[shiftKey].meta.cell = safeStr(document.getElementById('pvaAdminCell').value).trim();
        latest.production.planVsActualShifts[shiftKey].y.productionMax = safeNum(document.getElementById('pvaAdminProdYMax').value, 1000);
        latest.production.planVsActualShifts[shiftKey].y.downtimeMaxHours = safeNum(document.getElementById('pvaAdminDownYMax').value, 8);

        // take rows from in-memory content for the selected shift (already normalized + computed)
        latest.production.planVsActualShifts[shiftKey].rows = currentPva().rows;
        pvaComputeTotalDown(latest.production.planVsActualShifts[shiftKey]);
        pvaComputeSuccessRate(latest.production.planVsActualShifts[shiftKey]);

        saveContent(latest);
        if (pvaAdminStatus) pvaAdminStatus.textContent = 'Saved.';
      });
    }

    var pvaAdminReset = document.getElementById('pvaAdminReset');
    if (pvaAdminReset) {
      pvaAdminReset.addEventListener('click', function () {
        content = ensurePva(loadContent());
        var p = currentPva();
        p.rows.forEach(function (row) {
          row.values = Array.from({ length: PVA_DAYS }, function () { return 0; });
        });
        pvaComputeTotalDown(p);
        pvaComputeSuccessRate(p);
        saveContent(content);
        renderPvaAdminTable();
        reflectPvaComputedAndTotals();
        if (pvaAdminStatus) pvaAdminStatus.textContent = 'Reset to 0.';
      });
    }

    // ----------------------------
    // STD. Work - Daily process check plan (20 rows)
    // ----------------------------
    function ensureDpcStructure(obj) {
      obj.stdWork = obj.stdWork || {};
      obj.stdWork.dailyProcessCheck = obj.stdWork.dailyProcessCheck || {};
      var m = obj.stdWork.dailyProcessCheck;
      if (typeof m.shift !== 'string') m.shift = 'Day shift';
      if (typeof m.supervisor !== 'string') m.supervisor = 'G.T.Ram kannan';
      if (typeof m.month !== 'string') m.month = 'Jan-26';
      if (typeof m.issueNo !== 'string') m.issueNo = '2';
      if (typeof m.docNo !== 'string') m.docNo = 'CM / SW / 001';
      if (!Array.isArray(m.colors) || m.colors.length < 2) m.colors = ['#ff3040', '#00b050'];

      m.members = Array.isArray(m.members) ? m.members.slice(0) : [];
      while (m.members.length < DPC_MEMBER_COUNT) m.members.push('');
      m.members = m.members.slice(0, DPC_MEMBER_COUNT);

      m.processes = Array.isArray(m.processes) ? m.processes.slice(0) : [];
      while (m.processes.length < DPC_MEMBER_COUNT) m.processes.push({ plan: '', actual: '' });
      m.processes = m.processes.slice(0, DPC_MEMBER_COUNT).map(function (p) {
        return { plan: safeStr(p && p.plan), actual: safeStr(p && p.actual) };
      });

      // Keep grid aligned with frontend (members × 2 rows: plan+actual)
      var oldGrid = Array.isArray(m.grid) ? m.grid.slice(0) : [];
      m.grid = [];
      for (var i = 0; i < DPC_MEMBER_COUNT * 2; i++) {
        var sourceRow = [];
        if (oldGrid.length === DPC_MEMBER_COUNT * 2) {
          sourceRow = oldGrid[i];
        } else if (oldGrid.length === DPC_MEMBER_COUNT) {
          sourceRow = oldGrid[Math.floor(i / 2)];
        } else if (oldGrid.length === 32) {
          sourceRow = (i < 32) ? oldGrid[i] : [];
        } else if (oldGrid.length === 16) {
          sourceRow = oldGrid[Math.floor(i / 2)];
        }
        var r = Array.isArray(sourceRow) ? sourceRow.slice(0) : [];
        while (r.length < 31) r.push(0);
        m.grid.push(r.slice(0, 31).map(function (x) {
          var n = Number(x);
          return n === 1 || n === 2 ? n : 0;
        }));
      }

      return obj;
    }

    content = ensureDpcStructure(content);

    setText('dpcAdminShift', safeStr(content.stdWork.dailyProcessCheck.shift));
    setText('dpcAdminSupervisor', safeStr(content.stdWork.dailyProcessCheck.supervisor));
    setText('dpcAdminMonth', safeStr(content.stdWork.dailyProcessCheck.month));
    setText('dpcAdminIssue', safeStr(content.stdWork.dailyProcessCheck.issueNo));
    setText('dpcAdminDoc', safeStr(content.stdWork.dailyProcessCheck.docNo));
    setText('dpcAdminColor1', safeStr(content.stdWork.dailyProcessCheck.colors[0]));
    setText('dpcAdminColor2', safeStr(content.stdWork.dailyProcessCheck.colors[1]));

    var dpcAdminTbody = document.getElementById('dpcAdminTbody');
    var dpcAdminStatus = document.getElementById('dpcAdminStatus');

    function renderDpcRows() {
      if (!dpcAdminTbody) return;
      dpcAdminTbody.innerHTML = '';
      for (var i = 0; i < DPC_MEMBER_COUNT; i++) {
        var tr = document.createElement('tr');
        var member = safeStr(content.stdWork.dailyProcessCheck.members[i]);
        var proc = content.stdWork.dailyProcessCheck.processes[i] || { plan: '', actual: '' };
        tr.innerHTML =
          '<td style="text-align:center;font-weight:600">' + (i + 1) + '</td>' +
          '<td><input type="text" data-i="' + i + '" data-k="member" value="' + member + '"></td>' +
          '<td><input type="text" data-i="' + i + '" data-k="plan" value="' + safeStr(proc.plan) + '"></td>' +
          '<td><input type="text" data-i="' + i + '" data-k="actual" value="' + safeStr(proc.actual) + '"></td>';
        dpcAdminTbody.appendChild(tr);
      }
    }

    if (dpcAdminTbody) {
      dpcAdminTbody.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.dataset) return;
        var i = safeNum(t.dataset.i, -1);
        var k = t.dataset.k;
        if (i < 0 || !k) return;
        if (k === 'member') {
          content.stdWork.dailyProcessCheck.members[i] = t.value;
        } else if (k === 'plan') {
          content.stdWork.dailyProcessCheck.processes[i] = content.stdWork.dailyProcessCheck.processes[i] || { plan: '', actual: '' };
          content.stdWork.dailyProcessCheck.processes[i].plan = t.value;
        } else if (k === 'actual') {
          content.stdWork.dailyProcessCheck.processes[i] = content.stdWork.dailyProcessCheck.processes[i] || { plan: '', actual: '' };
          content.stdWork.dailyProcessCheck.processes[i].actual = t.value;
        }
      });
    }

    renderDpcRows();

    var dpcAdminSave = document.getElementById('dpcAdminSave');
    if (dpcAdminSave) {
      dpcAdminSave.addEventListener('click', function () {
        var latest = ensureDpcStructure(loadContent());
        latest.stdWork.dailyProcessCheck.shift = safeStr(document.getElementById('dpcAdminShift').value).trim();
        latest.stdWork.dailyProcessCheck.supervisor = safeStr(document.getElementById('dpcAdminSupervisor').value).trim();
        latest.stdWork.dailyProcessCheck.month = safeStr(document.getElementById('dpcAdminMonth').value).trim();
        latest.stdWork.dailyProcessCheck.issueNo = safeStr(document.getElementById('dpcAdminIssue').value).trim();
        latest.stdWork.dailyProcessCheck.docNo = safeStr(document.getElementById('dpcAdminDoc').value).trim();
        latest.stdWork.dailyProcessCheck.colors = [
          safeStr(document.getElementById('dpcAdminColor1').value).trim() || '#ff3040',
          safeStr(document.getElementById('dpcAdminColor2').value).trim() || '#00b050'
        ];
        latest.stdWork.dailyProcessCheck.members = content.stdWork.dailyProcessCheck.members.slice(0, DPC_MEMBER_COUNT);
        latest.stdWork.dailyProcessCheck.processes = content.stdWork.dailyProcessCheck.processes.slice(0, DPC_MEMBER_COUNT);
        latest.stdWork.dailyProcessCheck.grid = content.stdWork.dailyProcessCheck.grid;

        saveContent(latest);
        if (dpcAdminStatus) dpcAdminStatus.textContent = 'Saved.';
      });
    }

    // ----------------------------
    // STD. Work - Process Check Sheet (20 slides)
    // ----------------------------
    var defaultViewPoints = [
      'Ensure necessary safety PPE',
      'Follow safety rules',
      'Ensure guard available for moving parts',
      'Operator change pointability',
      'Check specific gauges as per standard',
      'Check special tools are available',
      'Ensure position welding standard',
      'Ensure CLERT',
      'Ensure clamp fixture condition',
      'Verify function of machines',
      'Verify fixture clamp condition',
      'Verify work instruction at station',
      'Verify 5S of quality zone',
      'Verify SPC follow up with time',
      'Spare row 15',
      'Spare row 16'
    ];

    function ensureProcessCheck(obj) {
      obj.stdWork = obj.stdWork || {};
      obj.stdWork.processCheck = obj.stdWork.processCheck || {};
      var m = obj.stdWork.processCheck;
      if (typeof m.dashDefaultV1Applied !== 'boolean') m.dashDefaultV1Applied = false;
      m.slides = Array.isArray(m.slides) ? m.slides.slice(0) : [];
      while (m.slides.length < 20) m.slides.push(null);
      m.slides = m.slides.slice(0, 20).map(function (slide, idx) {
        if (!slide || typeof slide !== 'object') slide = {};
        slide.shift = safeStr(slide.shift) || 'Day shift';
        slide.member = safeStr(slide.member) || 'Member ' + (idx + 1);
        slide.supervisor = safeStr(slide.supervisor) || 'G.T.Ram kannan';
        slide.month = safeStr(slide.month) || 'Jan-26';
        slide.issueNo = safeStr(slide.issueNo) || '2';
        slide.docNo = safeStr(slide.docNo) || 'CM / SW / 002';
        slide.processNames = Array.isArray(slide.processNames) ? slide.processNames.slice(0) : [];
        if (!slide.processNames.length) {
          var legacyFd = safeStr(slide.bottomHeaders && slide.bottomHeaders.fd) || 'Bracket line';
          var legacyFv = safeStr(slide.bottomHeaders && slide.bottomHeaders.fv) || 'Final viewing';
          for (var p = 0; p < 12; p++) slide.processNames.push(p < 6 ? legacyFd : legacyFv);
        }
        while (slide.processNames.length < 12) slide.processNames.push('Bracket line');
        slide.processNames = slide.processNames.slice(0, 12);
        slide.monthLabels = Array.isArray(slide.monthLabels) ? slide.monthLabels.slice(0) : [
          'Apr-25','May-25','Jun-25','Jul-25','Aug-25','Sep-25',
          'Oct-25','Nov-25','Dec-25','Jan-26','Feb-26','Mar-26'
        ];
        while (slide.monthLabels.length < 12) slide.monthLabels.push('');
        slide.monthLabels = slide.monthLabels.slice(0, 12);
        slide.values = Array.isArray(slide.values) ? slide.values.slice(0) : [];
        while (slide.values.length < defaultViewPoints.length) slide.values.push([]);
        slide.values = slide.values.slice(0, defaultViewPoints.length).map(function (row) {
          var r = Array.isArray(row) ? row.slice(0) : [];
          while (r.length < 12) r.push('-');
          return r.slice(0, 12).map(function (x) {
            var s = safeStr(x).toUpperCase();
            if (s === 'YES') return 'OK';
            if (s === 'OK') return 'OK';
            if (s === '-' || s === '') return '-';
            return 'NA';
          });
        });
        slide.bottom = slide.bottom || { operator: [], supervisor: [] };
        slide.bottom.operator = Array.isArray(slide.bottom.operator) ? slide.bottom.operator.slice(0) : [];
        slide.bottom.supervisor = Array.isArray(slide.bottom.supervisor) ? slide.bottom.supervisor.slice(0) : [];
        while (slide.bottom.operator.length < 12) slide.bottom.operator.push('');
        while (slide.bottom.supervisor.length < 12) slide.bottom.supervisor.push('');
        slide.bottom.operator = slide.bottom.operator.slice(0, 12);
        slide.bottom.supervisor = slide.bottom.supervisor.slice(0, 12);
        return slide;
      });

      // One-time migration: older versions defaulted many cells to "NA".
      // User requirement: default should be "-" everywhere unless explicitly set to OK/NA.
      if (!m.dashDefaultV1Applied) {
        m.slides.forEach(function (slide) {
          if (!slide || !Array.isArray(slide.values)) return;
          slide.values = slide.values.map(function (row) {
            if (!Array.isArray(row)) return row;
            return row.map(function (v) {
              var s = safeStr(v).toUpperCase();
              return (s === 'NA' || s === '') ? '-' : (s === 'YES' ? 'OK' : v);
            });
          });
        });
        m.dashDefaultV1Applied = true;
      }

      return obj;
    }

    content = ensureProcessCheck(content);

    var pcsAdminSlide = document.getElementById('pcsAdminSlide');
    var pcsAdminMonthsRow = document.getElementById('pcsAdminMonthsRow');
    var pcsAdminGridBody = document.getElementById('pcsAdminGridBody');
    var pcsAdminBottomOp = document.getElementById('pcsAdminBottomOp');
    var pcsAdminBottomSup = document.getElementById('pcsAdminBottomSup');
    var pcsAdminBottomHeadRow = document.getElementById('pcsAdminBottomHeadRow');
    var pcsAdminProcessCol = document.getElementById('pcsAdminProcessCol');
    var pcsAdminProcessLabel = document.getElementById('pcsAdminProcessLabel');
    var pcsAdminProcessSet = document.getElementById('pcsAdminProcessSet');
    var pcsAdminStatus = document.getElementById('pcsAdminStatus');

    function renderPcsAdmin() {
      var idx = safeNum(pcsAdminSlide && pcsAdminSlide.value, 1) - 1;
      if (idx < 0) idx = 0;
      if (idx > 19) idx = 19;
      if (pcsAdminSlide) pcsAdminSlide.value = String(idx + 1);

      var slide = content.stdWork.processCheck.slides[idx];

      setText('pcsAdminShift', safeStr(slide.shift));
      setText('pcsAdminMember', safeStr(slide.member));
      setText('pcsAdminSupervisor', safeStr(slide.supervisor));
      setText('pcsAdminMonth', safeStr(slide.month));
      setText('pcsAdminIssue', safeStr(slide.issueNo));
      setText('pcsAdminDoc', safeStr(slide.docNo));
      if (pcsAdminBottomHeadRow) {
        var headHtml = '<th>Process name</th>';
        for (var h = 0; h < 12; h++) {
          headHtml += '<th>' + safeStr(slide.processNames[h]) + '</th>';
        }
        pcsAdminBottomHeadRow.innerHTML = headHtml;
      }
      if (pcsAdminProcessCol) {
        var selectedCol = safeNum(pcsAdminProcessCol.value, 1);
        if (selectedCol < 1) selectedCol = 1;
        if (selectedCol > 12) selectedCol = 12;
        pcsAdminProcessCol.value = String(selectedCol);
        if (pcsAdminProcessLabel) pcsAdminProcessLabel.value = safeStr(slide.processNames[selectedCol - 1]);
      }

      if (pcsAdminMonthsRow) {
        pcsAdminMonthsRow.innerHTML = '';
        for (var m = 0; m < 12; m++) {
          var td = document.createElement('td');
          td.innerHTML = '<input type="text" data-m="' + m + '" value="' + safeStr(slide.monthLabels[m]) + '">';
          pcsAdminMonthsRow.appendChild(td);
        }
      }

      if (pcsAdminGridBody) {
        pcsAdminGridBody.innerHTML = '';
        defaultViewPoints.forEach(function (vp, rowIdx) {
          var tr = document.createElement('tr');
          var html = '<td>' + (rowIdx + 1) + '</td><td>' + vp + '</td>';
          for (var m = 0; m < 12; m++) {
            var val = slide.values[rowIdx] && slide.values[rowIdx][m];
            val = (val === 'OK' || val === 'NA' || val === '-') ? val : '-';
            html += '<td><select data-row="' + rowIdx + '" data-m="' + m + '">' +
              '<option value="-"' + (val === '-' ? ' selected' : '') + '>-</option>' +
              '<option value="OK"' + (val === 'OK' ? ' selected' : '') + '>OK</option>' +
              '<option value="NA"' + (val === 'NA' ? ' selected' : '') + '>NA</option>' +
              '</select></td>';
          }
          tr.innerHTML = html;
          pcsAdminGridBody.appendChild(tr);
        });
      }

      if (pcsAdminBottomOp) {
        var opHtml = '<td>Operator signature</td>';
        for (var i = 0; i < 12; i++) {
          opHtml += '<td><input type="text" data-k="op" data-i="' + i + '" value="' + safeStr(slide.bottom.operator[i]) + '"></td>';
        }
        pcsAdminBottomOp.innerHTML = opHtml;
      }
      if (pcsAdminBottomSup) {
        var supHtml = '<td>Supervisor initials</td>';
        for (var i = 0; i < 12; i++) {
          supHtml += '<td><input type="text" data-k="sup" data-i="' + i + '" value="' + safeStr(slide.bottom.supervisor[i]) + '"></td>';
        }
        pcsAdminBottomSup.innerHTML = supHtml;
      }
    }

    if (pcsAdminSlide) {
      pcsAdminSlide.addEventListener('change', renderPcsAdmin);
      pcsAdminSlide.addEventListener('input', renderPcsAdmin);
    }

    renderPcsAdmin();

    function pcsCurrentSlideIndex() {
      var idx = safeNum(pcsAdminSlide && pcsAdminSlide.value, 1) - 1;
      if (idx < 0) idx = 0;
      if (idx > 19) idx = 19;
      return idx;
    }

    function syncPcsProcessLabelInput() {
      var idx = pcsCurrentSlideIndex();
      var slide = content.stdWork.processCheck.slides[idx];
      var col = safeNum(pcsAdminProcessCol && pcsAdminProcessCol.value, 1);
      if (col < 1) col = 1;
      if (col > 12) col = 12;
      if (pcsAdminProcessCol) pcsAdminProcessCol.value = String(col);
      if (pcsAdminProcessLabel) pcsAdminProcessLabel.value = safeStr(slide.processNames[col - 1]);
    }

    if (pcsAdminProcessCol) {
      pcsAdminProcessCol.addEventListener('input', syncPcsProcessLabelInput);
      pcsAdminProcessCol.addEventListener('change', syncPcsProcessLabelInput);
    }

    if (pcsAdminProcessSet) {
      pcsAdminProcessSet.addEventListener('click', function () {
        var idx = pcsCurrentSlideIndex();
        var slide = content.stdWork.processCheck.slides[idx];
        var col = safeNum(pcsAdminProcessCol && pcsAdminProcessCol.value, 1);
        if (col < 1) col = 1;
        if (col > 12) col = 12;
        slide.processNames[col - 1] = safeStr(pcsAdminProcessLabel && pcsAdminProcessLabel.value).trim();
        renderPcsAdmin();
      });
    }

    document.getElementById('pcsAdminMonthsRow') && document.getElementById('pcsAdminMonthsRow').addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.dataset) return;
      var m = safeNum(t.dataset.m, -1);
      if (m < 0 || m > 11) return;
      var idx = pcsCurrentSlideIndex();
      content.stdWork.processCheck.slides[idx].monthLabels[m] = t.value;
    });

    pcsAdminGridBody && pcsAdminGridBody.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.tagName !== 'SELECT' || !t.dataset) return;
      var row = safeNum(t.dataset.row, -1);
      var m = safeNum(t.dataset.m, -1);
      if (row < 0 || row > 15 || m < 0 || m > 11) return;
      var idx = pcsCurrentSlideIndex();
      var slide = content.stdWork.processCheck.slides[idx];
      if (!slide.values[row]) slide.values[row] = [];
      slide.values[row][m] = t.value;
    });

    if (pcsAdminBottomOp && pcsAdminBottomOp.parentNode) {
      pcsAdminBottomOp.parentNode.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.dataset || !t.dataset.k) return;
        var i = safeNum(t.dataset.i, -1);
        if (i < 0 || i > 11) return;
        var idx = pcsCurrentSlideIndex();
        var slide = content.stdWork.processCheck.slides[idx];
        if (t.dataset.k === 'op') slide.bottom.operator[i] = t.value;
        else if (t.dataset.k === 'sup') slide.bottom.supervisor[i] = t.value;
      });
    }

    var pcsAdminSave = document.getElementById('pcsAdminSave');
    if (pcsAdminSave) {
      pcsAdminSave.addEventListener('click', function () {
        var latest = ensureProcessCheck(loadContent());
        var idx = safeNum(pcsAdminSlide && pcsAdminSlide.value, 1) - 1;
        if (idx < 0) idx = 0;
        if (idx > 19) idx = 19;

        latest.stdWork.processCheck.slides = content.stdWork.processCheck.slides;
        latest.stdWork.processCheck.slides[idx].shift = safeStr(document.getElementById('pcsAdminShift') && document.getElementById('pcsAdminShift').value).trim();
        latest.stdWork.processCheck.slides[idx].member = safeStr(document.getElementById('pcsAdminMember') && document.getElementById('pcsAdminMember').value).trim();
        latest.stdWork.processCheck.slides[idx].supervisor = safeStr(document.getElementById('pcsAdminSupervisor') && document.getElementById('pcsAdminSupervisor').value).trim();
        latest.stdWork.processCheck.slides[idx].month = safeStr(document.getElementById('pcsAdminMonth') && document.getElementById('pcsAdminMonth').value).trim();
        latest.stdWork.processCheck.slides[idx].issueNo = safeStr(document.getElementById('pcsAdminIssue') && document.getElementById('pcsAdminIssue').value).trim();
        latest.stdWork.processCheck.slides[idx].docNo = safeStr(document.getElementById('pcsAdminDoc') && document.getElementById('pcsAdminDoc').value).trim();

        saveContent(latest);
        if (pcsAdminStatus) pcsAdminStatus.textContent = 'Saved.';
      });
    }

    // ----------------------------
    // STD. Work - Problem Solving Sheet
    // ----------------------------
    function ensureSwps(obj) {
      obj.stdWork = obj.stdWork || {};
      obj.stdWork.problemSolvingSheet = obj.stdWork.problemSolvingSheet || {};
      var m = obj.stdWork.problemSolvingSheet;
      if (typeof m.unit !== 'string') m.unit = '18/SCS';
      if (typeof m.cell !== 'string') m.cell = 'BAL';
      if (typeof m.issueNo !== 'string') m.issueNo = '1';
      if (typeof m.docNo !== 'string') m.docNo = 'CM / SW / 003';
      m.rows = Array.isArray(m.rows) ? m.rows.slice(0) : [];
      while (m.rows.length < 18) m.rows.push(null);
      m.rows = m.rows.slice(0, 18).map(function (r, idx) {
        if (!r || typeof r !== 'object') r = {};
        return {
          sno: idx + 1,
          date: safeStr(r.date),
          process: safeStr(r.process),
          problem: safeStr(r.problem),
          counter: safeStr(r.counter),
          resp: safeStr(r.resp),
          targetDate: safeStr(r.targetDate),
          status: safeStr(r.status)
        };
      });
      return obj;
    }

    content = ensureSwps(content);

    setText('swpsAdminUnit', safeStr(content.stdWork.problemSolvingSheet.unit));
    setText('swpsAdminCell', safeStr(content.stdWork.problemSolvingSheet.cell));
    setText('swpsAdminIssue', safeStr(content.stdWork.problemSolvingSheet.issueNo));
    setText('swpsAdminDoc', safeStr(content.stdWork.problemSolvingSheet.docNo));

    var swpsAdminTbody = document.getElementById('swpsAdminTbody');
    var swpsAdminStatus = document.getElementById('swpsAdminStatus');

    function renderSwpsAdminRows() {
      if (!swpsAdminTbody) return;
      swpsAdminTbody.innerHTML = '';
      content.stdWork.problemSolvingSheet.rows.forEach(function (r, idx) {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td style="text-align:center;font-weight:600">' + (idx + 1) + '</td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="date" value="' + safeStr(r.date) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="process" value="' + safeStr(r.process) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="problem" value="' + safeStr(r.problem) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="counter" value="' + safeStr(r.counter) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="resp" value="' + safeStr(r.resp) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="targetDate" value="' + safeStr(r.targetDate) + '"></td>' +
          '<td><input type="text" data-row="' + idx + '" data-k="status" value="' + safeStr(r.status) + '"></td>';
        swpsAdminTbody.appendChild(tr);
      });
    }

    if (swpsAdminTbody) {
      swpsAdminTbody.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.dataset) return;
        var row = safeNum(t.dataset.row, -1);
        var k = t.dataset.k;
        if (row < 0 || row > 17 || !k) return;
        var r = content.stdWork.problemSolvingSheet.rows[row];
        if (!r) return;
        r[k] = t.value;
      });
    }

    renderSwpsAdminRows();

    var swpsAdminSave = document.getElementById('swpsAdminSave');
    if (swpsAdminSave) {
      swpsAdminSave.addEventListener('click', function () {
        var latest = ensureSwps(loadContent());
        latest.stdWork.problemSolvingSheet.unit = safeStr(document.getElementById('swpsAdminUnit').value).trim();
        latest.stdWork.problemSolvingSheet.cell = safeStr(document.getElementById('swpsAdminCell').value).trim();
        latest.stdWork.problemSolvingSheet.issueNo = safeStr(document.getElementById('swpsAdminIssue').value).trim();
        latest.stdWork.problemSolvingSheet.docNo = safeStr(document.getElementById('swpsAdminDoc').value).trim();
        latest.stdWork.problemSolvingSheet.rows = content.stdWork.problemSolvingSheet.rows;
        saveContent(latest);
        if (swpsAdminStatus) swpsAdminStatus.textContent = 'Saved.';
      });
    }

  }

  boot().catch(function (err) {
    setStatus(err && err.message ? err.message : 'Something went wrong', true);
  });
})();

/* global window, document, localStorage */
(function () {
  'use strict';

  var LOGIN_KEY = 'biAdminLoggedIn';
  var CONTENT_KEY = 'biContent';

  function readContent() {
    try {
      return JSON.parse(localStorage.getItem(CONTENT_KEY)) || {};
    } catch (err) {
      return {};
    }
  }

  function writeContent(content) {
    normalizeContent(content);
    localStorage.setItem(CONTENT_KEY, JSON.stringify(content));
  }

  function normalizeContent(content) {
    if (!content || typeof content !== 'object') return;
    if (Array.isArray(content.suggestionImages)) {
      content.suggestionImages = content.suggestionImages.slice(0, 2);
    }
    if (Array.isArray(content.pdcaImages)) {
      content.pdcaImages = content.pdcaImages.slice(0, 2);
    }
    if (Array.isArray(content.noticeImages)) {
      content.noticeImages = content.noticeImages.slice(0, 6);
    }
    if (Array.isArray(content.safetyPosters)) {
      content.safetyPosters = content.safetyPosters.slice(0, 6);
    }
    if (Array.isArray(content.guestsMulti)) {
      content.guestsMulti = content.guestsMulti.slice(0, 5);
    }
    // Remove legacy safety video blobs stored in localStorage
    if (content.safetyPledgeVideo) delete content.safetyPledgeVideo;
    if (content.safetyAwarenessVideos) delete content.safetyAwarenessVideos;
  }

  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(file);
    });
  }

  function openMediaDb() {
    return new Promise(function (resolve, reject) {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      var request = window.indexedDB.open('biMedia', 1);
      request.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files');
        }
      };
      request.onsuccess = function (event) { resolve(event.target.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  function storeMediaFile(key, file) {
    return openMediaDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('files', 'readwrite');
        var store = tx.objectStore('files');
        store.delete(key);
        store.put(file, key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function clearMediaDb() {
    return openMediaDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function formatDate(value) {
    if (!value) return '';
    var date = new Date(value + 'T00:00:00');
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function setStatus(el, message, isError) {
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('is-error', Boolean(isError));
  }

  function toggleRequiredSave(saveBtn, isReady) {
    if (!saveBtn) return;
    saveBtn.disabled = !isReady;
    saveBtn.classList.toggle('is-hidden', !isReady);
  }

  function requireFields(inputs) {
    return inputs.every(function (input) {
      if (!input) return false;
      if (input.type === 'file') return input.files && input.files.length > 0;
      return input.value.trim().length > 0;
    });
  }

  function setupLogin() {
    var loginForm = document.getElementById('adminLoginForm');
    if (!loginForm) return;

    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var username = document.getElementById('adminUsername').value.trim();
      var password = document.getElementById('adminPassword').value.trim();
      var errorEl = document.getElementById('adminLoginError');

      if (username === 'admin' && password === 'admin123') {
        localStorage.setItem(LOGIN_KEY, 'true');
        window.location.href = 'admin-dashboard.html';
      } else {
        setStatus(errorEl, 'Invalid credentials.', true);
      }
    });
  }

  function setupDashboard() {
    var logoutBtn = document.getElementById('adminLogout');
    if (!logoutBtn) return;

    if (localStorage.getItem(LOGIN_KEY) !== 'true') {
      window.location.href = 'admin-login.html';
      return;
    }

    logoutBtn.addEventListener('click', function () {
      localStorage.removeItem(LOGIN_KEY);
      window.location.href = 'index.html';
    });

    var clearBtn = document.getElementById('adminClearStorage');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        clearBtn.disabled = true;
        clearBtn.textContent = 'Clearing...';
        clearMediaDb().catch(function () {})
          .then(function () {
            localStorage.removeItem(CONTENT_KEY);
            setStatus(document.getElementById('safetyStatus'), 'Stored files cleared.', false);
            setStatus(document.getElementById('noticeStatus'), '', false);
            setStatus(document.getElementById('suggestionStatus'), '', false);
            setStatus(document.getElementById('guestStatus'), '', false);
            setStatus(document.getElementById('guestsStatus'), '', false);
            setStatus(document.getElementById('employeeStatus'), '', false);
            setStatus(document.getElementById('birthdayStatus'), '', false);
            setStatus(document.getElementById('pdcaStatus'), '', false);
            setStatus(document.getElementById('recognitionStatus'), '', false);
            setStatus(document.getElementById('achievementStatus'), '', false);
          })
          .finally(function () {
            clearBtn.disabled = false;
            clearBtn.textContent = 'Clear Stored Files';
          });
      });
    }

    var content = readContent();

    var guestInputs = [
      document.getElementById('guestName'),
      document.getElementById('guestRole'),
      document.getElementById('guestDateInput'),
      document.getElementById('guestImage')
    ];
    var guestSave = document.getElementById('guestSave');
    var guestStatus = document.getElementById('guestStatus');
    guestInputs.forEach(function (input) {
      input.addEventListener('input', function () {
        toggleRequiredSave(guestSave, requireFields(guestInputs));
      });
      input.addEventListener('change', function () {
        toggleRequiredSave(guestSave, requireFields(guestInputs));
      });
    });
    toggleRequiredSave(guestSave, requireFields(guestInputs));
    guestSave.addEventListener('click', function () {
      var file = guestInputs[3].files[0];
      var companyLogoInput = document.getElementById('guestCompanyLogo');
      var companyLogoFile = companyLogoInput && companyLogoInput.files && companyLogoInput.files[0];

      fileToDataUrl(file).then(function (dataUrl) {
        content.guest = {
          name: guestInputs[0].value.trim(),
          role: guestInputs[1].value.trim(),
          date: formatDate(guestInputs[2].value),
          image: dataUrl
        };
        if (companyLogoFile) {
          return fileToDataUrl(companyLogoFile).then(function (logoUrl) {
            content.companyLogo = logoUrl;
          }).catch(function () { /* keep existing logo on failure */ });
        }
      }).then(function () {
        writeContent(content);
        setStatus(guestStatus, 'Guest page updated.', false);
      }).catch(function () {
        setStatus(guestStatus, 'Failed to read guest image.', true);
      });
    });

    var guestsNameInputs = [
      document.getElementById('guestsName1'),
      document.getElementById('guestsName2'),
      document.getElementById('guestsName3'),
      document.getElementById('guestsName4'),
      document.getElementById('guestsName5')
    ];
    var guestsRoleInputs = [
      document.getElementById('guestsRole1'),
      document.getElementById('guestsRole2'),
      document.getElementById('guestsRole3'),
      document.getElementById('guestsRole4'),
      document.getElementById('guestsRole5')
    ];
    var guestsImageInputs = [
      document.getElementById('guestsImage1'),
      document.getElementById('guestsImage2'),
      document.getElementById('guestsImage3'),
      document.getElementById('guestsImage4'),
      document.getElementById('guestsImage5')
    ];
    var guestsDateInput = document.getElementById('guestsDateInput');
    var guestsSave = document.getElementById('guestsSave');
    var guestsStatus = document.getElementById('guestsStatus');

    function computeGuestRows() {
      var rows = [];
      var hasPartial = false;

      for (var i = 0; i < guestsNameInputs.length; i++) {
        var nameInput = guestsNameInputs[i];
        var roleInput = guestsRoleInputs[i];
        var imageInput = guestsImageInputs[i];

        if (!nameInput || !roleInput || !imageInput) continue;

        var name = nameInput.value.trim();
        var role = roleInput.value.trim();
        var hasFile = imageInput.files && imageInput.files.length > 0;
        var anyFilled = name || role || hasFile;
        var allFilled = name && role && hasFile;

        if (anyFilled && !allFilled) {
          hasPartial = true;
        }

        if (allFilled) {
          rows.push({
            name: name,
            role: role,
            file: imageInput.files[0]
          });
        }
      }

      return { rows: rows, hasPartial: hasPartial };
    }

    function updateGuestsSaveState() {
      if (!guestsSave) return;
      var result = computeGuestRows();
      var rows = result.rows;
      var hasPartial = result.hasPartial;
      var ready = !hasPartial && rows.length >= 2 && rows.length <= 5;

      toggleRequiredSave(guestsSave, ready);

      if (!guestsStatus) return;

      if (hasPartial) {
        setStatus(guestsStatus, 'For each used guest row, fill Name, Role and Image.', true);
      } else if (rows.length > 0 && rows.length < 2) {
        setStatus(guestsStatus, 'Add at least two complete guests.', true);
      } else {
        setStatus(guestsStatus, '', false);
      }
    }

    guestsNameInputs.concat(guestsRoleInputs, guestsImageInputs).forEach(function (input) {
      if (!input) return;
      input.addEventListener('input', updateGuestsSaveState);
      input.addEventListener('change', updateGuestsSaveState);
    });
    updateGuestsSaveState();

    if (guestsSave) {
      guestsSave.addEventListener('click', function () {
        var result = computeGuestRows();
        var rows = result.rows;

        if (result.hasPartial || rows.length < 2) {
          updateGuestsSaveState();
          return;
        }

        var updates = rows.map(function (row) {
          return fileToDataUrl(row.file).then(function (dataUrl) {
            return {
              name: row.name,
              role: row.role,
              image: dataUrl
            };
          });
        });

        Promise.all(updates).then(function (guestsData) {
          content.guestsMulti = guestsData;
          var guestsCompanyLogoInput = document.getElementById('guestsCompanyLogo');
          var guestsLogoFile = guestsCompanyLogoInput && guestsCompanyLogoInput.files && guestsCompanyLogoInput.files[0];
          if (guestsLogoFile) {
            return fileToDataUrl(guestsLogoFile).then(function (logoUrl) {
              content.guestsCompanyLogo = logoUrl;
            }).catch(function () { /* keep existing */ });
          }
        }).then(function () {
          writeContent(content);
          setStatus(guestsStatus, 'Guests updated.', false);
        }).catch(function () {
          setStatus(guestsStatus, 'Failed to read one or more guest images.', true);
        });
      });
    }

    var noticeInputs = [
      document.getElementById('noticeImg1'),
      document.getElementById('noticeImg2'),
      document.getElementById('noticeImg3'),
      document.getElementById('noticeImg4'),
      document.getElementById('noticeImg5'),
      document.getElementById('noticeImg6')
    ];
    var noticeSave = document.getElementById('noticeSave');
    var noticeStatus = document.getElementById('noticeStatus');

    function anyNoticeSelected() {
      return noticeInputs.some(function (input) {
        return input && input.files && input.files.length > 0;
      });
    }

    noticeInputs.forEach(function (input) {
      input.addEventListener('change', function () {
        toggleRequiredSave(noticeSave, anyNoticeSelected());
      });
    });
    toggleRequiredSave(noticeSave, anyNoticeSelected());
    noticeSave.addEventListener('click', function () {
      if (!anyNoticeSelected()) {
        setStatus(noticeStatus, 'Select at least one notice image to update.', true);
        return;
      }
      if (!content.noticeImages) content.noticeImages = [];
      var updates = [];
      noticeInputs.forEach(function (input, index) {
        var file = input.files[0];
        if (file) {
          updates.push(fileToDataUrl(file).then(function (url) {
            content.noticeImages[index] = url;
          }));
        }
      });
      Promise.all(updates).then(function () {
        writeContent(content);
        setStatus(noticeStatus, 'Notice images updated.', false);
      }).catch(function () {
        setStatus(noticeStatus, 'Failed to read notice images.', true);
      });
    });

    var suggestionSave = document.getElementById('suggestionSave');
    var suggestionStatus = document.getElementById('suggestionStatus');
    suggestionSave.addEventListener('click', function () {
      var updates = [];
      var img1 = document.getElementById('suggestionImg1').files[0];
      if (!img1) {
        setStatus(suggestionStatus, 'Select an image to update.', true);
        return;
      }
      if (!content.suggestionImages) content.suggestionImages = [];
      updates.push(fileToDataUrl(img1).then(function (url) { content.suggestionImages[0] = url; }));
      Promise.all(updates).then(function () {
        writeContent(content);
        setStatus(suggestionStatus, 'Suggestion images updated.', false);
      }).catch(function () {
        setStatus(suggestionStatus, 'Failed to read suggestion images.', true);
      });
    });

    var suggestStatsSave = document.getElementById('suggestStatsSave');
    var suggestStatsReset = document.getElementById('suggestStatsReset');
    var suggestStatsStatus = document.getElementById('suggestStatsStatus');
    if (suggestStatsSave) {
      (function initSuggestionStatsForm() {
        var existing = content.suggestionStats || null;
        if (!existing) return;

        var chartTitleInput = document.getElementById('suggestChartTitle');
        var yAxisLabelInput = document.getElementById('suggestYAxisLabel');
        var prevLabelInput = document.getElementById('suggestPrevLabel');
        var prevTotalInput = document.getElementById('suggestPrevTotal');

        if (chartTitleInput && typeof existing.chartTitle === 'string') {
          chartTitleInput.value = existing.chartTitle;
        }
        if (yAxisLabelInput && typeof existing.yAxisLabel === 'string') {
          yAxisLabelInput.value = existing.yAxisLabel;
        }

        if (existing.previousYear) {
          if (prevLabelInput) prevLabelInput.value = existing.previousYear.label || '';
          if (prevTotalInput && typeof existing.previousYear.total !== 'undefined') {
            prevTotalInput.value = existing.previousYear.total;
          }
        }
        if (existing.months && existing.months.length === 12) {
          var monthIds = [
            'suggestApr',
            'suggestMay',
            'suggestJun',
            'suggestJul',
            'suggestAug',
            'suggestSep',
            'suggestOct',
            'suggestNov',
            'suggestDec',
            'suggestJan',
            'suggestFeb',
            'suggestMar'
          ];
          monthIds.forEach(function (id, index) {
            var input = document.getElementById(id);
            if (!input) return;
            var m = existing.months[index];
            if (!m) return;
            if (typeof m.value !== 'undefined') {
              input.value = m.value;
            }
          });
        }
      })();

      suggestStatsSave.addEventListener('click', function () {
        var existingStats = content.suggestionStats || {};
        var hasExisting = Boolean(existingStats && Object.keys(existingStats).length);

        var chartTitleInput = document.getElementById('suggestChartTitle');
        var yAxisLabelInput = document.getElementById('suggestYAxisLabel');
        var prevLabelInput = document.getElementById('suggestPrevLabel');
        var prevTotalInput = document.getElementById('suggestPrevTotal');

        var chartTitleRaw = chartTitleInput ? chartTitleInput.value.trim() : '';
        var yAxisLabelRaw = yAxisLabelInput ? yAxisLabelInput.value.trim() : '';
        var prevLabelRaw = prevLabelInput ? prevLabelInput.value.trim() : '';
        var prevTotalRaw = prevTotalInput ? prevTotalInput.value : '';

        function toNumberOrNull(raw) {
          var n = Number(raw);
          return Number.isFinite(n) && n >= 0 ? n : null;
        }

        var prevTotalNew = toNumberOrNull(prevTotalRaw);

        var monthConfig = [
          { id: 'suggestApr', label: 'Apr' },
          { id: 'suggestMay', label: 'May' },
          { id: 'suggestJun', label: 'Jun' },
          { id: 'suggestJul', label: 'Jul' },
          { id: 'suggestAug', label: 'Aug' },
          { id: 'suggestSep', label: 'Sep' },
          { id: 'suggestOct', label: 'Oct' },
          { id: 'suggestNov', label: 'Nov' },
          { id: 'suggestDec', label: 'Dec' },
          { id: 'suggestJan', label: 'Jan' },
          { id: 'suggestFeb', label: 'Feb' },
          { id: 'suggestMar', label: 'Mar' }
        ];

        var existingMonths = Array.isArray(existingStats.months) ? existingStats.months.slice(0, 12) : [];

        var months = monthConfig.map(function (cfg, index) {
          var input = document.getElementById(cfg.id);
          var raw = input ? input.value : '';
          var n = toNumberOrNull(raw);
          var existingMonth = existingMonths[index] || {};
          var existingValue = typeof existingMonth.value === 'number' ? existingMonth.value : 0;
          return {
            label: cfg.label,
            value: n !== null ? n : existingValue
          };
        });

        var prevLabel = prevLabelRaw || (existingStats.previousYear && existingStats.previousYear.label) || '';
        var prevTotal = prevTotalNew !== null
          ? prevTotalNew
          : (existingStats.previousYear && typeof existingStats.previousYear.total === 'number'
            ? existingStats.previousYear.total
            : 0);

        var anyNewInput = monthConfig.some(function (cfg) {
          var el = document.getElementById(cfg.id);
          return el && el.value;
        }) || prevLabelRaw || prevTotalRaw || chartTitleRaw || yAxisLabelRaw;

        if (!anyNewInput && !hasExisting) {
          setStatus(suggestStatsStatus, 'Enter at least one value before saving.', true);
          return;
        }

        content.suggestionStats = {
          chartTitle: chartTitleRaw || existingStats.chartTitle || '',
          yAxisLabel: yAxisLabelRaw || existingStats.yAxisLabel || '',
          previousYear: {
            label: prevLabel,
            total: prevTotal,
            seriesLabel: 'Previous Total'
          },
          currentSeriesLabel: 'Current Monthly',
          months: months
        };

        writeContent(content);
        setStatus(suggestStatsStatus, 'Suggestion statistics updated.', false);
      });

      if (suggestStatsReset) {
        suggestStatsReset.addEventListener('click', function () {
          delete content.suggestionStats;
          writeContent(content);

          var idsToClear = [
            'suggestPrevLabel',
            'suggestPrevTotal',
            'suggestApr',
            'suggestMay',
            'suggestJun',
            'suggestJul',
            'suggestAug',
            'suggestSep',
            'suggestOct',
            'suggestNov',
            'suggestDec',
            'suggestJan',
            'suggestFeb',
            'suggestMar'
          ];
          idsToClear.forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.value = '';
          });

          setStatus(suggestStatsStatus, 'Suggestion statistics reset. Enter new values to start a fresh graph.', false);
        });
      }
    }

    var employeeInputs = [
      document.getElementById('employeeName'),
      document.getElementById('employeeId'),
      document.getElementById('employeePhoto')
    ];
    var employeeSave = document.getElementById('employeeSave');
    var employeeStatus = document.getElementById('employeeStatus');
    employeeInputs.forEach(function (input) {
      input.addEventListener('input', function () {
        toggleRequiredSave(employeeSave, requireFields(employeeInputs));
      });
      input.addEventListener('change', function () {
        toggleRequiredSave(employeeSave, requireFields(employeeInputs));
      });
    });
    toggleRequiredSave(employeeSave, requireFields(employeeInputs));
    employeeSave.addEventListener('click', function () {
      var photo = employeeInputs[2].files[0];
      fileToDataUrl(photo).then(function (dataUrl) {
        content.employeeOfMonth = {
          name: employeeInputs[0].value.trim(),
          id: employeeInputs[1].value.trim(),
          photo: dataUrl
        };
        writeContent(content);
        setStatus(employeeStatus, 'Employee of the month updated.', false);
      }).catch(function () {
        setStatus(employeeStatus, 'Failed to read employee photo.', true);
      });
    });

    var birthdayInputs = [
      document.getElementById('birthdayName'),
      document.getElementById('birthdayId'),
      document.getElementById('birthdayPhoto')
    ];
    var birthdaySave = document.getElementById('birthdaySave');
    var birthdayStatus = document.getElementById('birthdayStatus');
    birthdayInputs.forEach(function (input) {
      input.addEventListener('input', function () {
        toggleRequiredSave(birthdaySave, requireFields(birthdayInputs));
      });
      input.addEventListener('change', function () {
        toggleRequiredSave(birthdaySave, requireFields(birthdayInputs));
      });
    });
    toggleRequiredSave(birthdaySave, requireFields(birthdayInputs));
    birthdaySave.addEventListener('click', function () {
      var photo = birthdayInputs[2].files[0];
      fileToDataUrl(photo).then(function (dataUrl) {
        content.birthday = {
          name: birthdayInputs[0].value.trim(),
          id: birthdayInputs[1].value.trim(),
          photo: dataUrl
        };
        writeContent(content);
        setStatus(birthdayStatus, 'Birthday updated.', false);
      }).catch(function () {
        setStatus(birthdayStatus, 'Failed to read birthday photo.', true);
      });
    });

    var pdcaSave = document.getElementById('pdcaSave');
    var pdcaStatus = document.getElementById('pdcaStatus');
    pdcaSave.addEventListener('click', function () {
      var img1 = document.getElementById('pdcaImg1').files[0];
      var img2 = document.getElementById('pdcaImg2').files[0];
      if (!img1 && !img2) {
        setStatus(pdcaStatus, 'Select at least one image to update.', true);
        return;
      }
      if (!content.pdcaImages) content.pdcaImages = [];
      var updates = [];
      if (img1) updates.push(fileToDataUrl(img1).then(function (url) { content.pdcaImages[0] = url; }));
      if (img2) updates.push(fileToDataUrl(img2).then(function (url) { content.pdcaImages[1] = url; }));
      Promise.all(updates).then(function () {
        writeContent(content);
        setStatus(pdcaStatus, 'PDCA images updated.', false);
      }).catch(function () {
        setStatus(pdcaStatus, 'Failed to read PDCA images.', true);
      });
    });

    var recognitionInputs = [
      document.getElementById('recognitionName'),
      document.getElementById('recognitionId'),
      document.getElementById('recognitionDate'),
      document.getElementById('recognitionLine'),
      document.getElementById('recognitionDefect'),
      document.getElementById('recognitionBenefit'),
      document.getElementById('recognitionPhoto')
    ];
    var recognitionSave = document.getElementById('recognitionSave');
    var recognitionStatus = document.getElementById('recognitionStatus');
    recognitionInputs.forEach(function (input) {
      input.addEventListener('input', function () {
        toggleRequiredSave(recognitionSave, requireFields(recognitionInputs));
      });
      input.addEventListener('change', function () {
        toggleRequiredSave(recognitionSave, requireFields(recognitionInputs));
      });
    });
    toggleRequiredSave(recognitionSave, requireFields(recognitionInputs));
    recognitionSave.addEventListener('click', function () {
      var photo = recognitionInputs[6].files[0];
      fileToDataUrl(photo).then(function (dataUrl) {
        content.recognition = {
          name: recognitionInputs[0].value.trim(),
          id: recognitionInputs[1].value.trim(),
          date: formatDate(recognitionInputs[2].value),
          line: recognitionInputs[3].value.trim(),
          defect: recognitionInputs[4].value.trim(),
          benefit: recognitionInputs[5].value.trim(),
          photo: dataUrl
        };
        writeContent(content);
        setStatus(recognitionStatus, 'Recognition updated.', false);
      }).catch(function () {
        setStatus(recognitionStatus, 'Failed to read recognition photo.', true);
      });
    });

    var achievementSave = document.getElementById('achievementSave');
    var achievementStatus = document.getElementById('achievementStatus');
    achievementSave.addEventListener('click', function () {
      var file = document.getElementById('achievementImg').files[0];
      if (!file) {
        setStatus(achievementStatus, 'Select an image to update.', true);
        return;
      }
      fileToDataUrl(file).then(function (dataUrl) {
        content.achievementImage = dataUrl;
        writeContent(content);
        setStatus(achievementStatus, 'Achievement updated.', false);
      }).catch(function () {
        setStatus(achievementStatus, 'Failed to read achievement image.', true);
      });
    });

    var safetySave = document.getElementById('safetySave');
    var safetyStatus = document.getElementById('safetyStatus');
    safetySave.addEventListener('click', function () {
      var updates = [];
      if (!content.safetyPosters) content.safetyPosters = [];
      var posterInputs = [
        document.getElementById('safetyPoster1'),
        document.getElementById('safetyPoster2'),
        document.getElementById('safetyPoster3'),
        document.getElementById('safetyPoster4'),
        document.getElementById('safetyPoster5'),
        document.getElementById('safetyPoster6')
      ];
      posterInputs.forEach(function (input, index) {
        var file = input.files[0];
        if (file) {
          updates.push({
            label: 'Poster ' + (index + 1),
            promise: fileToDataUrl(file).then(function (url) { content.safetyPosters[index] = url; })
          });
        }
      });
      var pledgeVideo = document.getElementById('safetyPledgeVideo').files[0];
      if (pledgeVideo) {
        updates.push({
          label: 'Pledge Video',
          promise: storeMediaFile('safetyPledgeVideo', pledgeVideo)
        });
        content.safetyPledgeVideoStored = true;
      }
      var awareness1 = document.getElementById('safetyAwarenessVideo1').files[0];
      if (awareness1) {
        updates.push({
          label: 'Awareness Video 1',
          promise: storeMediaFile('safetyAwarenessVideo1', awareness1)
        });
        content.safetyAwarenessVideo1Stored = true;
      }
      var awareness2 = document.getElementById('safetyAwarenessVideo2').files[0];
      if (awareness2) {
        updates.push({
          label: 'Awareness Video 2',
          promise: storeMediaFile('safetyAwarenessVideo2', awareness2)
        });
        content.safetyAwarenessVideo2Stored = true;
      }

      if (!updates.length) {
        setStatus(safetyStatus, 'Select at least one poster or video to update.', true);
        return;
      }

      Promise.allSettled(updates.map(function (item) { return item.promise; }))
        .then(function (results) {
          var failed = [];
          results.forEach(function (result, index) {
            if (result.status === 'rejected') failed.push(updates[index].label);
          });

          if (results.every(function (result) { return result.status === 'rejected'; })) {
            setStatus(safetyStatus, 'Failed to read safety files.', true);
            return;
          }

          try {
            writeContent(content);
            if (failed.length) {
              setStatus(safetyStatus, 'Updated with errors: ' + failed.join(', ') + '.', true);
            } else {
              setStatus(safetyStatus, 'Safety content updated.', false);
            }
          } catch (err) {
            setStatus(safetyStatus, 'Storage full. Try smaller files (especially videos).', true);
          }
        });
    });
  }

  setupLogin();
  setupDashboard();
})();
