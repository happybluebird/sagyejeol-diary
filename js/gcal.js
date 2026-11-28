"use strict";
/* 구글 캘린더 양방향 연동: Claude에 연결된 Google Calendar 커넥터를 보는 사람 계정으로 호출한다 */
const G = (() => {
  const SERVER = "Google Calendar";
  let mcp = null;
  const events = new Map();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function init() {
    try {
      mcp = window.claude && window.claude.use ? await window.claude.use("mcp") : null;
    } catch (e) {
      mcp = null;
    }
    return !!mcp;
  }
  const available = () => !!mcp;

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
    const input = { startTime: a + "T00:00:00", endTime: b + "T00:00:00", orderBy: "startTime", pageSize: 250 };
    const cache = { staleTime: 60000, gcTime: 600000 };
    if (force) cache.refresh = true;
    const got = [];
    let token = null, page = 0;
    do {
      const res = await call("list_events", token ? Object.assign({ pageToken: token }, input) : input, { cache }, true);
      const p = payloadOf(res);
      (Array.isArray(p.events) ? p.events : []).forEach((x) => {
        const n = norm(x);
        if (n) got.push(n);
      });
      token = typeof p.nextPageToken === "string" && p.nextPageToken ? p.nextPageToken : null;
      page++;
    } while (token && page < 4);
    for (const [k, v] of events) if (v.date < b && v.endDate >= a) events.delete(k);
    got.forEach((v) => events.set(v.gid, v));
  }
  function eventsOn(date) {
    const out = [];
    for (const v of events.values()) if (v.date <= date && date <= v.endDate) out.push(v);
    return out;
  }
  const find = (gid) => events.get(gid) || null;

  function times(ev) {
    if (ev.allDay) {
      return { allDay: true, startTime: ev.date + "T00:00:00", endTime: U.addDays(ev.endDate || ev.date, 1) + "T00:00:00" };
    }
    return { startTime: `${ev.date}T${ev.start}:00`, endTime: `${ev.endDate || ev.date}T${ev.end}:00` };
  }
  async function invalidate() {
    try { await mcp.invalidate(SERVER, "list_events"); } catch (e) { /* 캐시가 없으면 그대로 둔다 */ }
  }
  async function create(ev) {
    const input = Object.assign({ summary: ev.title }, times(ev));
    if (ev.place) input.location = ev.place;
    if (ev.memo) input.description = ev.memo;
    if (!ev.allDay && ev.alarm !== "" && ev.alarm != null) {
      input.overrideReminders = [{ method: "popup", minutes: Number(ev.alarm) }];
    }
    const res = await call("create_event", input, { cache: false }, false);
    await invalidate();
    const p = payloadOf(res);
    return (p.id && String(p.id)) || (p.event && p.event.id && String(p.event.id)) || null;
  }
  async function update(ev, orig) {
    const input = Object.assign({ eventId: ev.gid, summary: ev.title }, times(ev));
    if (!ev.allDay) input.allDay = false;
    if (ev.place !== orig.place) input.location = ev.place;
    if (ev.memo !== orig.memo) input.description = ev.memo;
    if (!ev.allDay && ev.alarm !== "" && ev.alarm != null && String(ev.alarm) !== String(orig.alarm)) {
      input.overrideReminders = [{ method: "popup", minutes: Number(ev.alarm) }];
    }
    await call("update_event", input, { cache: false }, false);
    await invalidate();
  }
  async function remove(gid) {
    await call("delete_event", { eventId: gid }, { cache: false }, false);
    events.delete(gid);
    await invalidate();
  }

  function message(e) {
    switch (e && e.code) {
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

  return { init, available, load, eventsOn, find, create, update, remove, message, ambiguous };
})();
