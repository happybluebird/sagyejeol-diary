"use strict";
/* 구글 캘린더 양방향 연동.
   - Claude 안: 연결된 Google Calendar 커넥터를 보는 사람 계정으로 호출한다(mcp).
   - Claude 밖(홈 화면 앱): 사용자가 넣은 OAuth 클라이언트 ID로 구글에 로그인해 Calendar API를 직접 부른다(rest). */
const G = (() => {
  const SERVER = "Google Calendar";
  const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
  const SCOPE = "https://www.googleapis.com/auth/calendar.events";
  let mcp = null;
  let mode = null;
  const events = new Map();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const outside = !(window.claude && typeof window.claude.use === "function");

  async function init() {
    if (outside) { mode = "rest"; return true; }
    try {
      mcp = await window.claude.use("mcp");
    } catch (e) {
      mcp = null;
    }
    mode = mcp ? "mcp" : null;
    return !!mode;
  }
  const available = () => !!mode;
  const isRest = () => mode === "rest" || (outside && !mode);

  /* ---------- 홈 화면 앱용 로그인 ---------- */
  const clientId = () => Keys.get("gclient");
  const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, "");
  function token() {
    const t = Keys.get("gtoken");
    return t && t.exp > Date.now() + 30000 ? t.t : "";
  }
  const ready = () => mode === "mcp" || (mode === "rest" && !!token());
  function signIn() {
    const state = U.uid() + U.uid();
    try { localStorage.setItem("sagyejeol:gstate", state); } catch (e) { /* 저장하지 못하면 돌아왔을 때 연결을 거절한다 */ }
    const p = new URLSearchParams({
      client_id: clientId(), redirect_uri: redirectUri(), response_type: "token",
      scope: SCOPE, include_granted_scopes: "true", state
    });
    location.assign("https://accounts.google.com/o/oauth2/v2/auth?" + p.toString());
  }
  /** 구글 로그인에서 돌아온 주소를 처리한다. "ok" | "error" | null(해당 없음) */
  function handleRedirect() {
    const h = location.hash.slice(1);
    if (!outside || !/(^|&)(access_token|error)=/.test(h)) return null;
    const p = new URLSearchParams(h);
    let saved = "";
    try {
      saved = localStorage.getItem("sagyejeol:gstate") || "";
      localStorage.removeItem("sagyejeol:gstate");
    } catch (e) { saved = ""; }
    try { history.replaceState(null, "", location.pathname + location.search + "#calendar"); } catch (e) { location.hash = "calendar"; }
    if (p.get("error") || !p.get("access_token") || !saved || p.get("state") !== saved) return "error";
    Keys.set("gtoken", { t: p.get("access_token"), exp: Date.now() + (Number(p.get("expires_in")) || 3600) * 1000 });
    return "ok";
  }
  function signOut() {
    Keys.set("gtoken", "");
    events.clear();
  }

  async function rest(method, url, body) {
    const tk = token();
    if (!tk) throw { code: "needs_reauth" };
    let res;
    try {
      res = await fetch(url, {
        method,
        headers: Object.assign({ Authorization: "Bearer " + tk }, body ? { "Content-Type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw { code: "server_unavailable" };
    }
    if (res.status === 401) { Keys.set("gtoken", ""); throw { code: "needs_reauth" }; }
    if (res.status === 403) throw { code: "blocked_by_policy" };
    if (res.status === 429 || res.status >= 500) throw { code: "server_unavailable" };
    if (!res.ok) throw { code: "tool_error" };
    if (res.status === 204) return {};
    try { return await res.json(); } catch (e) { return {}; }
  }

  /* ---------- Claude 커넥터 호출 ---------- */
  async function call(tool, input, opts, isRead) {
    try {
      return await mcp.callTool(SERVER, tool, input, opts);
    } catch (e) {
      /* 읽기만 한 번 다시 시도한다. 쓰기는 실행 여부를 알 수 없어 자동으로 반복하지 않는다 */
      if (isRead && e && e.retryable) {
        await sleep(Math.min(e.retryAfterMs || 1200, 8000) + Math.random() * 400);
        return await mcp.callTool(SERVER, tool, input, opts);
      }
      throw e;
    }
  }
  function payloadOf(res) {
    let p = res && res.payload;
    if (typeof p === "string") {
      try { p = JSON.parse(p); } catch (e) { p = null; }
    }
    if (Array.isArray(p)) p = { events: p };
    return p && typeof p === "object" ? p : {};
  }

  function plain(html) {
    if (!html) return "";
    const s = String(html).replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>\s*<p[^>]*>/gi, "\n\n");
    try {
      return (new DOMParser().parseFromString(s, "text/html").body.textContent || "").trim();
    } catch (e) {
      return s.replace(/<[^>]+>/g, "").trim();
    }
  }
  function norm(r) {
    if (!r || !r.id || r.status === "cancelled") return null;
    const s = r.start || {}, e = r.end || {};
    let date, endDate, allDay, start = "", end = "";
    if (s.date) {
      allDay = true;
      date = s.date;
      endDate = e.date ? U.addDays(e.date, -1) : s.date;
    } else if (s.dateTime) {
      const sd = new Date(s.dateTime), ed = new Date(e.dateTime || s.dateTime);
      if (isNaN(sd) || isNaN(ed)) return null;
      allDay = false;
      date = U.ymd(sd);
      start = U.hm(sd);
      endDate = U.ymd(ed);
      end = U.hm(ed);
      if (endDate > date && end === "00:00") endDate = U.addDays(endDate, -1);
    } else return null;
    if (endDate < date) endDate = date;
    return {
      id: "g:" + r.id, gid: String(r.id), g: true,
      title: r.summary ? String(r.summary) : "(제목 없음)",
      date, endDate, allDay, start, end,
      place: r.location ? String(r.location) : "",
      memo: plain(r.description),
      link: typeof r.htmlLink === "string" && r.htmlLink.startsWith("https://") ? r.htmlLink : "",
      recurring: !!r.recurringEventId
    };
  }

  /** a일 0시부터 b일 0시 전까지의 구글 일정을 불러온다 */
  async function load(a, b, force) {
    const got = [];
    let token2 = null, page = 0;
    do {
      let list, next;
      if (mode === "rest") {
        const q = new URLSearchParams({
          timeMin: new Date(a + "T00:00:00").toISOString(), timeMax: new Date(b + "T00:00:00").toISOString(),
          singleEvents: "true", orderBy: "startTime", maxResults: "250"
        });
        if (token2) q.set("pageToken", token2);
        let data;
        try {
          data = await rest("GET", API + "?" + q.toString());
        } catch (e) {
          if (e.code !== "server_unavailable" || page) throw e;
          await sleep(1200);
          data = await rest("GET", API + "?" + q.toString());
        }
        list = data.items;
        next = data.nextPageToken;
      } else {
        const input = { startTime: a + "T00:00:00", endTime: b + "T00:00:00", orderBy: "startTime", pageSize: 250 };
        const cache = { staleTime: 60000, gcTime: 600000 };
        if (force) cache.refresh = true;
        const p = payloadOf(await call("list_events", token2 ? Object.assign({ pageToken: token2 }, input) : input, { cache }, true));
        list = p.events;
        next = p.nextPageToken;
      }
      (Array.isArray(list) ? list : []).forEach((x) => {
        const n = norm(x);
        if (n) got.push(n);
      });
      token2 = typeof next === "string" && next ? next : null;
      page++;
    } while (token2 && page < 4);
    for (const [k, v] of events) if (v.date < b && v.endDate >= a) events.delete(k);
    got.forEach((v) => events.set(v.gid, v));
  }
  function eventsOn(date) {
    const out = [];
    for (const v of events.values()) if (v.date <= date && date <= v.endDate) out.push(v);
    return out;
  }

  const hasAlarm = (ev) => !ev.allDay && ev.alarm !== "" && ev.alarm != null;
  function times(ev) {
    if (ev.allDay) {
      return { allDay: true, startTime: ev.date + "T00:00:00", endTime: U.addDays(ev.endDate || ev.date, 1) + "T00:00:00" };
    }
    return { startTime: `${ev.date}T${ev.start}:00`, endTime: `${ev.endDate || ev.date}T${ev.end}:00` };
  }
  function restTimes(ev) {
    if (ev.allDay) return { start: { date: ev.date }, end: { date: U.addDays(ev.endDate || ev.date, 1) } };
    let timeZone = "Asia/Seoul";
    try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || timeZone; } catch (e) { /* 기본 시간대를 쓴다 */ }
    return {
      start: { dateTime: `${ev.date}T${ev.start}:00`, timeZone },
      end: { dateTime: `${ev.endDate || ev.date}T${ev.end}:00`, timeZone }
    };
  }
  async function invalidate() {
    if (mode !== "mcp") return;
    try { await mcp.invalidate(SERVER, "list_events"); } catch (e) { /* 캐시가 없으면 그대로 둔다 */ }
  }
  async function create(ev) {
    if (mode === "rest") {
      const body = Object.assign({ summary: ev.title }, restTimes(ev));
      if (ev.place) body.location = ev.place;
      if (ev.memo) body.description = ev.memo;
      if (hasAlarm(ev)) body.reminders = { useDefault: false, overrides: [{ method: "popup", minutes: Number(ev.alarm) }] };
      const data = await rest("POST", API, body);
      return data.id ? String(data.id) : null;
    }
    const input = Object.assign({ summary: ev.title }, times(ev));
    if (ev.place) input.location = ev.place;
    if (ev.memo) input.description = ev.memo;
    if (hasAlarm(ev)) input.overrideReminders = [{ method: "popup", minutes: Number(ev.alarm) }];
    const res = await call("create_event", input, { cache: false }, false);
    await invalidate();
    const p = payloadOf(res);
    return (p.id && String(p.id)) || (p.event && p.event.id && String(p.event.id)) || null;
  }
  async function update(ev, orig) {
    const alarmChanged = hasAlarm(ev) && String(ev.alarm) !== String(orig.alarm);
    if (mode === "rest") {
      const body = Object.assign({ summary: ev.title }, restTimes(ev));
      if (ev.place !== orig.place) body.location = ev.place;
      if (ev.memo !== orig.memo) body.description = ev.memo;
      if (alarmChanged) body.reminders = { useDefault: false, overrides: [{ method: "popup", minutes: Number(ev.alarm) }] };
      await rest("PATCH", API + "/" + encodeURIComponent(ev.gid), body);
      return;
    }
    const input = Object.assign({ eventId: ev.gid, summary: ev.title }, times(ev));
    if (!ev.allDay) input.allDay = false;
    if (ev.place !== orig.place) input.location = ev.place;
    if (ev.memo !== orig.memo) input.description = ev.memo;
    if (alarmChanged) input.overrideReminders = [{ method: "popup", minutes: Number(ev.alarm) }];
    await call("update_event", input, { cache: false }, false);
    await invalidate();
  }
  async function remove(gid) {
    if (mode === "rest") await rest("DELETE", API + "/" + encodeURIComponent(gid));
    else await call("delete_event", { eventId: gid }, { cache: false }, false);
    events.delete(gid);
    await invalidate();
  }

  function message(e) {
    const code = e && e.code;
    if (mode === "rest") {
      if (code === "needs_reauth") return "구글 연결 시간이 끝났어요. 구글 다시 연결을 눌러 주세요.";
      if (code === "blocked_by_policy") return "구글이 요청을 거절했어요. 구글 클라우드에서 Calendar API 사용 설정과 테스트 사용자 등록을 확인해 주세요.";
      if (code === "tool_error") return "구글 캘린더가 요청을 처리하지 못했어요. 입력 내용을 확인해 주세요.";
      return "구글 캘린더에 잠시 연결하지 못했어요. 조금 뒤 다시 시도해 주세요.";
    }
    switch (code) {
      case "needs_reauth": return "구글 캘린더 연결이 만료됐어요. claude.ai 설정의 커넥터에서 다시 연결해 주세요.";
      case "server_not_connected":
      case "selection_required":
      case "server_not_found": return "구글 캘린더 커넥터가 연결되어 있지 않아요. claude.ai 설정의 커넥터에서 추가해 주세요.";
      case "not_in_manifest":
      case "consent_required": return "이 앱에서 구글 캘린더를 쓰도록 허용되지 않았어요. 다시 연결을 눌러 허용해 주세요.";
      case "approval_required": return "구글 캘린더 사용 승인이 필요해요. 다시 시도를 눌러 승인해 주세요.";
      case "blocked_by_policy": return "조직 정책 때문에 구글 캘린더를 쓸 수 없어요.";
      case "tool_error": return "구글 캘린더가 요청을 처리하지 못했어요. 입력 내용을 확인해 주세요.";
      case "not_granted":
      case "capability_disabled":
      case "capability_removed": return "이 화면에서는 구글 캘린더를 쓸 수 없어요.";
      default: return "구글 캘린더에 잠시 연결하지 못했어요. 조금 뒤 다시 시도해 주세요.";
    }
  }
  /** 쓰기 요청이 실패했을 때, 실제로는 반영됐을 수도 있는 오류인지 */
  const ambiguous = (e) => !e || !e.code || e.code === "server_unavailable" || e.code === "upstream_error" || e.code === "cancelled";

  return {
    init, available, ready, isRest, clientId, redirectUri, signIn, signOut, handleRedirect,
    load, eventsOn, create, update, remove, message, ambiguous
  };
})();
