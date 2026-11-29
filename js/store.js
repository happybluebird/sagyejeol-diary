"use strict";
/* 저장소: Claude 아티팩트의 개인 데이터 저장소(db)를 쓰고, 없으면 이 브라우저에만 저장한다 */
const Store = (() => {
  const LS = "sagyejeol:";
  let backend = "local";
  let mainRef = null;
  let settings = null;
  let status = "saved";
  let onStatus = () => {};
  const months = new Map();
  const loading = new Map();
  const pending = new Map();
  const mem = {};

  const defaults = () => ({
    v: 1, weekStart: 0, season: "auto", gcal: false, gcalDefault: false,
    sound: true, tray: false, board: null, alarms: []
  });
  const emptyMonth = () => ({ events: {}, todos: {}, diary: {}, gmeta: {} });

  function lsGet(k) {
    try {
      const v = localStorage.getItem(LS + k);
      return v ? JSON.parse(v) : mem[k] || null;
    } catch (e) {
      return mem[k] || null;
    }
  }
  function lsSet(k, v) {
    mem[k] = v;
    try {
      localStorage.setItem(LS + k, JSON.stringify(v));
    } catch (e) { /* 저장 공간이 없으면 이번 방문 동안만 기억한다 */ }
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function retry(fn) {
    try {
      return await fn();
    } catch (e) {
      if (e && e.code === "unavailable") {
        await sleep(600 + Math.random() * 600);
        return await fn();
      }
      throw e;
    }
  }
  function setStatus(s) {
    status = s;
    onStatus(s);
  }

  async function init() {
    try {
      if (window.claude && typeof window.claude.use === "function") {
        const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
        const id = user ? await user.id() : null;
        if (db && id) {
          mainRef = db.doc("data/users/" + id + "/main");
          backend = "db";
        }
      }
    } catch (e) {
      backend = "local";
    }
    let loaded = null;
    if (backend === "db") {
      try {
        const snap = await retry(() => mainRef.get());
        loaded = snap.exists ? U.clone(snap.data()) : null;
      } catch (e) {
        backend = "local-fallback";
      }
    }
    if (backend !== "db") loaded = lsGet("main");
    settings = Object.assign(defaults(), loaded || {});
    if (!Array.isArray(settings.alarms)) settings.alarms = [];
    return backend;
  }

  function month(key) {
    if (months.has(key)) return Promise.resolve(months.get(key));
    if (loading.has(key)) return loading.get(key);
    const p = (async () => {
      let data = null;
      if (backend === "db") {
        const snap = await retry(() => mainRef.collection("months").doc(key).get());
        data = snap.exists ? U.clone(snap.data()) : null;
      } else {
        data = lsGet("m:" + key);
      }
      const m = Object.assign(emptyMonth(), data || {});
      for (const k of ["events", "todos", "diary", "gmeta"]) if (!m[k] || typeof m[k] !== "object") m[k] = {};
      months.set(key, m);
      return m;
    })();
    loading.set(key, p);
    p.then(() => loading.delete(key), () => loading.delete(key));
    return p;
  }
  const cached = (key) => months.get(key) || null;

  /* 문서 하나에는 한 번에 한 건만 쓴다: 잠깐 모았다가 마지막 상태를 한 번에 저장 */
  function schedule(key, write) {
    let p = pending.get(key);
    if (!p) {
      p = { timer: 0, writing: false, dirty: false };
      pending.set(key, p);
    }
    p.dirty = true;
    p.write = write;
    clearTimeout(p.timer);
    setStatus("saving");
    p.timer = setTimeout(() => flush(key), 500);
  }
  async function flush(key) {
    const p = pending.get(key);
    if (!p || p.writing) return;
    p.writing = true;
    let failed = false;
    while (p.dirty) {
      p.dirty = false;
      try {
        await p.write();
      } catch (e) {
        failed = true;
        break;
      }
    }
    p.writing = false;
    const busy = Array.from(pending.values()).some((x) => x.dirty || x.writing);
    if (failed) setStatus("error");
    else if (!busy) setStatus("saved");
  }

  /** 기다리는 저장을 지금 바로 시작한다. 이 기기 저장은 이 호출 안에서 끝난다(화면을 떠나기 직전에 부른다) */
  function flushAll() {
    pending.forEach((p, key) => {
      if (!p.dirty || p.writing) return;
      clearTimeout(p.timer);
      flush(key);
    });
  }
  function saveSettings() {
    schedule("main", async () => {
      const data = U.clone(settings);
      if (backend === "db") await retry(() => mainRef.set(data));
      else lsSet("main", data);
    });
  }
  function saveMonth(key) {
    if (!months.has(key)) return;
    schedule("m:" + key, async () => {
      const data = U.clone(months.get(key));
      if (backend === "db") await retry(() => mainRef.collection("months").doc(key).set(data));
      else lsSet("m:" + key, data);
    });
  }

  async function exportAll() {
    const out = { exportedAt: new Date().toISOString(), settings: U.clone(settings), months: {} };
    if (backend === "db") {
      const snap = await retry(() => mainRef.collection("months").get());
      snap.docs.forEach((d) => { out.months[d.id] = U.clone(d.data()); });
    } else {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(LS + "m:")) out.months[k.slice((LS + "m:").length)] = JSON.parse(localStorage.getItem(k));
        }
      } catch (e) { /* 읽을 수 없으면 불러온 달만 담는다 */ }
    }
    months.forEach((v, k) => { out.months[k] = U.clone(v); });
    return out;
  }

  /** 백업 파일의 설정과 달별 기록으로 덮어쓴다(사진 파일은 백업에 들어 있지 않다) */
  function importAll(data) {
    settings = Object.assign(defaults(), data.settings || {});
    if (!Array.isArray(settings.alarms)) settings.alarms = [];
    saveSettings();
    Object.keys(data.months || {}).forEach((key) => {
      if (!/^\d{4}-\d{2}$/.test(key)) return;
      const m = Object.assign(emptyMonth(), data.months[key] || {});
      for (const k of ["events", "todos", "diary", "gmeta"]) if (!m[k] || typeof m[k] !== "object") m[k] = {};
      months.set(key, m);
      saveMonth(key);
    });
  }

  return {
    init, month, cached, saveSettings, saveMonth, exportAll, importAll, flushAll,
    get settings() { return settings; },
    get backend() { return backend; },
    get status() { return status; },
    set onStatus(fn) { onStatus = fn; }
  };
})();

/* 사진: 올리기 전에 크기를 줄이고, 아티팩트 저장소가 있으면 거기에 둔다 */
const Img = (() => {
  let assets = null;
  let ready = null;
  let idb = null;
  let local = Promise.resolve();
  const cache = new Map();
  const urls = new Map();

  /* Claude 밖에서 열었을 때 사진을 두는 곳: 이 기기의 IndexedDB */
  function openIdb() {
    return new Promise((resolve) => {
      try {
        const rq = indexedDB.open("sagyejeol", 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore("img");
        rq.onsuccess = () => resolve(rq.result);
        rq.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }
  async function loadLocal() {
    idb = await openIdb();
    if (!idb) return;
    await new Promise((resolve) => {
      try {
        const tx = idb.transaction("img");
        const rq = tx.objectStore("img").openCursor();
        rq.onsuccess = () => {
          const c = rq.result;
          if (!c) return;
          try { urls.set(String(c.key), URL.createObjectURL(c.value)); } catch (e) { /* 읽을 수 없는 사진은 건너뛴다 */ }
          c.continue();
        };
        tx.oncomplete = resolve;
        tx.onerror = resolve;
        tx.onabort = resolve;
      } catch (e) {
        resolve();
      }
    });
  }
  function idbRun(mode, fn) {
    return new Promise((resolve, reject) => {
      const tx = idb.transaction("img", mode);
      fn(tx.objectStore("img"));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  function init() {
    local = loadLocal();
    ready = (async () => {
      try {
        assets = window.claude && window.claude.use ? await window.claude.use("assets") : null;
      } catch (e) {
        assets = null;
      }
    })();
    return ready;
  }
  function fileToImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
      im.src = url;
    });
  }
  function shrink(im, maxDim) {
    const k = Math.min(1, maxDim / Math.max(im.naturalWidth, im.naturalHeight));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(im.naturalWidth * k));
    cv.height = Math.max(1, Math.round(im.naturalHeight * k));
    cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
    return cv;
  }
  /** 파일을 저장하고 {ref, ar}을 돌려준다. ref는 "a:<id>" 또는 data URL, ar은 세로/가로 비율 */
  async function put(file) {
    await ready;
    const im = await fileToImage(file);
    const keepAlpha = /png|webp|gif/.test(file.type);
    const type = keepAlpha ? "image/png" : "image/jpeg";
    const ar = im.naturalHeight / im.naturalWidth;
    if (assets) {
      try {
        const cv = shrink(im, 1800);
        const blob = await new Promise((r) => cv.toBlob(r, type, 0.88));
        const res = await assets.upload(blob, { type });
        return { ref: "a:" + res.id, ar };
      } catch (e) {
        if (e && (e.code === "too_large" || e.code === "quota_or_state")) throw e;
      }
    }
    if (idb && Store.backend !== "db") {
      try {
        const cv = shrink(im, 1600);
        const blob = await new Promise((r) => cv.toBlob(r, type, 0.88));
        const id = U.uid();
        await idbRun("readwrite", (st) => st.put(blob, id));
        urls.set(id, URL.createObjectURL(blob));
        return { ref: "i:" + id, ar };
      } catch (e) { /* 기기 저장소에 못 넣으면 아래의 작은 사본으로 저장한다 */ }
    }
    const small = shrink(im, 720);
    return { ref: small.toDataURL(keepAlpha ? "image/png" : "image/jpeg", 0.8), ar };
  }
  const url = (ref) => (!ref ? "" : ref.startsWith("a:") ? "/_blob/" + ref.slice(2) : ref.startsWith("i:") ? urls.get(ref.slice(2)) || "" : ref);

  function load(ref) {
    let e = cache.get(ref);
    if (!e) {
      const im = new Image();
      e = { im, ok: false, failed: false };
      e.promise = new Promise((resolve) => {
        im.onload = () => { e.ok = true; resolve(im); };
        im.onerror = () => { e.failed = true; resolve(null); };
      });
      im.src = url(ref);
      cache.set(ref, e);
    }
    return e;
  }
  /** 이미 불러온 이미지면 돌려주고, 아니면 불러온 뒤 onReady를 부른다 */
  function get(ref, onReady) {
    if (!ref) return null;
    const known = cache.has(ref);
    const e = load(ref);
    if (e.ok) return e.im;
    if (!known && onReady) e.promise.then(onReady);
    return null;
  }
  const whenLoaded = (ref) => Promise.race([load(ref).promise, new Promise((r) => setTimeout(r, 8000))]);
  async function remove(ref) {
    await ready;
    if (assets && ref && ref.startsWith("a:")) {
      try { await assets.delete(ref.slice(2)); } catch (e) { /* 이미 없으면 넘어간다 */ }
    }
    if (idb && ref && ref.startsWith("i:")) {
      const id = ref.slice(2);
      try { await idbRun("readwrite", (st) => st.delete(id)); } catch (e) { /* 이미 없으면 넘어간다 */ }
      if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
    }
    cache.delete(ref);
  }
  return { init, put, url, get, whenLoaded, remove, localReady: () => local };
})();
