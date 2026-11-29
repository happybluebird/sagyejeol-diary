"use strict";
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const { parse, addDays, monthKey, shiftMonth, esc, clamp } = U;

  /* 종류 체계: 중요(파스텔 레드) · 할 일(파스텔 블루) · 금액(파스텔 옐로우), 나머지는 기본 일정(회색) */
  const CAT = {
    normal: { name: "일정", bar: "#ab9f8f" },
    important: { name: "중요", bar: "#e07b74" },
    todo: { name: "할 일", bar: "#6f9be0" },
    money: { name: "금액", bar: "#d9ad2c" }
  };
  const CAT_ORDER = ["important", "normal", "money", "todo"];
  const catOf = (e) => (e && e.cat && CAT[e.cat] && e.cat !== "todo" ? e.cat : "normal");
  const MONEY_RE = /💳|결제|구독|납부|이체|송금|월세|관리비|요금|카드값|적금|월급|급여|용돈|입금/;
  /** 구글 일정 제목에서 금액 일정인지, 금액·통화·수입/지출·분류를 짐작한다 */
  function guessMoney(title) {
    const a = U.findAmount(title);
    const flow = Money.guessFlow(title);
    return { money: a.amount != null || MONEY_RE.test(title), amount: a.amount, cur: a.cur, flow, kind: Money.guessKind(title, flow) };
  }
  const amountOf = (v) => {
    const n = Number(String(v == null ? "" : v).replace(/[^\d.]/g, ""));
    return n > 0 ? Math.round(n * 100) / 100 : null;
  };
  /** 금액 일정의 통화·수입/지출·분류를 정리한다 */
  function moneyFields(e) {
    const flow = e.flow === "in" ? "in" : "out";
    return {
      amount: amountOf(e.amount), cur: e.cur === "USD" ? "USD" : "KRW", flow,
      kind: Money.validKind(e.kind, flow) || Money.guessKind(e.title || "", flow)
    };
  }
  /** 금액 입력 묶음: 지출/수입, 금액+통화, 분류. 일정 편집·묶어서 추가·가계부 기록에서 함께 쓴다 */
  function moneyInputs(p, e) {
    const flow = e.flow === "in" ? "in" : "out";
    const kind = Money.validKind(e.kind, flow) || "";
    const amt = e.amountText != null ? e.amountText : e.amount ? (e.cur === "USD" ? String(e.amount) : Number(e.amount).toLocaleString("ko-KR")) : "";
    const rate = Money.getRate();
    return `<div class="moneyonly mbox">
      <div class="radios"><label><input type="radio" name="${p}flow" value="out" id="${p}-flow-out" ${flow === "out" ? "checked" : ""} data-on="money-flow"><span>지출</span></label>
        <label><input type="radio" name="${p}flow" value="in" id="${p}-flow-in" ${flow === "in" ? "checked" : ""} data-on="money-flow"><span>수입</span></label></div>
      <div class="amt"><label class="f"><span>금액</span><input id="${p}-amount" name="amount" type="text" inputmode="decimal" autocomplete="off" value="${esc(amt)}" placeholder="${e.cur === "USD" ? "예: 12.99" : "예: 13,500"}"></label>
        <label class="f"><span>통화</span><select id="${p}-cur" name="cur" data-on="money-cur"><option value="KRW" ${e.cur !== "USD" ? "selected" : ""}>원</option><option value="USD" ${e.cur === "USD" ? "selected" : ""}>달러</option></select></label></div>
      ${e.cur === "USD" ? `<p class="hint">${rate ? `1달러 = ${rate.toLocaleString("ko-KR")}원으로 원화 환산해 가계부에 더해요.` : "환율이 아직 없어요. 설정 → 환율에서 불러오거나 직접 넣어 주세요."}</p>` : ""}
      <label class="f"><span>분류</span><select id="${p}-kind" name="kind"><option value="">자동으로 고르기</option>${Money.kinds(flow).map((k) =>
        `<option value="${k}" ${k === kind ? "selected" : ""}>${k}</option>`).join("")}</select></label></div>`;
  }
  function catPills(name, cur, withTodo, on) {
    return `<div class="cats" role="radiogroup">${CAT_ORDER.filter((c) => withTodo || c !== "todo").map((c) =>
      `<label class="catpill c-${c}"><input type="radio" name="${name}" value="${c}" id="${name}-${c}" ${c === cur ? "checked" : ""} data-on="${on}"><span>${CAT[c].name}</span></label>`).join("")}</div>`;
  }
  const GCOLOR = "#7d9be0";
  const BG_COLORS = ["#f6e3cf", "#fbe3ea", "#d9eef6", "#e1e8f6", "#e4efd9", "#f3ecd9", "#2a2724", "#ffffff"];
  const ALARM_OPTS = [["", "알림 없음"], ["0", "정시"], ["5", "5분 전"], ["10", "10분 전"], ["30", "30분 전"], ["60", "1시간 전"], ["1440", "하루 전"]];
  const TABS = [["home", "홈"], ["calendar", "캘린더"], ["diary", "다이어리"], ["ledger", "가계부"], ["alarms", "알람"], ["prefs", "설정"]];
  const MOODS = [["great", "😆", "최고"], ["good", "🙂", "좋음"], ["soso", "😐", "보통"], ["sad", "😢", "슬픔"], ["angry", "😠", "화남"]];
  const WEATHERS = [["sun", "☀️", "맑음"], ["cloud", "☁️", "흐림"], ["rain", "🌧️", "비"], ["snow", "❄️", "눈"], ["wind", "🍃", "바람"]];
  const WNAME = { agenda: "오늘·내일", photo: "사진", date: "날짜", month: "미니 달력", today: "오늘 일정", mascot: "캐릭터", text: "글귀" };
  const WSIZE = { agenda: 0.86, photo: 0.42, date: 0.36, month: 0.36, today: 0.42, mascot: 0.3, text: 0.5 };
  const REPEAT = { once: "한 번", daily: "매일", weekdays: "평일", weekend: "주말", custom: "요일 선택" };
  const ICONS = {
    ledger: '<rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M3.5 10h17M16 14.5h1.5M6.5 6l9-2.5 1 2.5"/>',
    home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    diary: '<path d="M6 4h11a1 1 0 0 1 1 1v15H7.5A1.5 1.5 0 0 1 6 18.5z"/><path d="M6 18.5A1.5 1.5 0 0 1 7.5 17H18M9.5 8h5M9.5 11.5h5"/>',
    alarms: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    prefs: '<path d="M5 7h8M17 7h2M5 12h2M11 12h8M5 17h8M17 17h2"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="17" r="2"/>'
  };

  const S = {
    tab: "home", ym: U.today().slice(0, 7), sel: U.today(), diaryDate: U.today(),
    edit: false, selW: null, confirmReset: false, sheet: null, quickType: "normal", hide: {}, lym: U.today().slice(0, 7), fxBusy: false,
    gBusy: false, gErr: null, gAt: 0, gRange: "", layout: {}, ringing: [], snooze: [], alarmMode: "daily"
  };
  let ST = null;
  let dataVer = 0;
  let memo = { key: "", items: [], marks: new Set() };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MQ = window.matchMedia("(max-width: 899px)");
  const mobile = () => MQ.matches;
  /* Claude 밖(깃허브 페이지, 홈 화면 앱)에서 열렸는지 */
  const STANDALONE = !(window.claude && typeof window.claude.use === "function");
  const installed = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const VERSION = "ver1.3 (1.3.0)";
  let installEvt = null;
  /** Claude 밖에서 파일 저장: 휴대폰은 공유 시트, 그 밖에는 내려받기 */
  async function saveBlob(blob, filename) {
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return true;
      }
    } catch (e) {
      if (e && e.name === "AbortError") return true;
    }
    try {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ---------- 공통 ---------- */
  const season = () => (ST.season === "auto" ? U.seasonOf(new Date()) : ST.season);
  const boardSeason = () => {
    const s = ST.board.bg.season;
    return !s || s === "auto" ? season() : s;
  };
  const col = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : GCOLOR);
  const mdata = (key) => Store.cached(key);
  let toastTimer = 0;
  function toast(msg, ms) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("on"), ms || 3400);
  }
  function seg(name, opts, value, cls) {
    return `<div class="seg ${cls || ""}" role="group">${opts.map(([v, l]) =>
      `<button type="button" class="${String(v) === String(value) ? "on" : ""}" aria-pressed="${String(v) === String(value)}" data-act="seg" data-name="${name}" data-v="${v}">${l}</button>`).join("")}</div>`;
  }

  /* ---------- 데이터 읽기 ---------- */
  function localEventsOn(date) {
    const out = [];
    const mk = monthKey(date);
    for (const key of [mk, shiftMonth(mk, -1)]) {
      const m = mdata(key);
      if (!m) continue;
      for (const id in m.events) {
        const e = m.events[id];
        if (e.date <= date && date <= (e.endDate || e.date)) out.push(e);
      }
    }
    return out;
  }
  function decorate(g) {
    const m = mdata(monthKey(g.date));
    const meta = (m && m.gmeta && m.gmeta[g.gid]) || {};
    const guess = guessMoney(g.title);
    const cat = CAT[meta.cat] ? meta.cat : guess.money ? "money" : "normal";
    const out = Object.assign({}, g, { cat, alarm: meta.alarm == null ? "" : meta.alarm });
    if (cat === "money") {
      const has = meta.cat === "money";
      Object.assign(out, moneyFields({
        title: g.title, amount: has ? meta.amount : guess.amount, cur: has ? meta.cur : guess.cur,
        flow: has ? meta.flow : guess.flow, kind: has ? meta.kind : guess.kind
      }));
    }
    return out;
  }
  function eventsOn(date) {
    const list = localEventsOn(date).concat(ST.gcal ? G.eventsOn(date).map(decorate) : []);
    return list.sort((a, b) => (a.allDay === b.allDay ? (a.start || "").localeCompare(b.start || "") || a.title.localeCompare(b.title) : a.allDay ? -1 : 1));
  }
  function todosOn(date) {
    const m = mdata(monthKey(date));
    return m ? Object.values(m.todos).filter((t) => t.date === date).sort((a, b) => (a.id < b.id ? -1 : 1)) : [];
  }
  function diaryOn(date) {
    const m = mdata(monthKey(date));
    return (m && m.diary[date.slice(8)]) || null;
  }
  const timeLabel = (e) => (e.allDay ? "종일" : U.fmtTime(e.start) + (e.end ? ` – ${U.fmtTime(e.end)}` : ""));

  async function ensure(keys, quiet) {
    try {
      await Promise.all(keys.map((k) => Store.month(k)));
      return true;
    } catch (e) {
      if (!quiet) toast("데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.");
      return false;
    }
  }
  /** 한 번만 울리는 알람이 다음에 울릴 날짜: 오늘 그 시간이 지났으면 내일 */
  function nextOnceDate(time) {
    const t = U.today();
    return time > U.hm(new Date()) ? t : addDays(t, 1);
  }
  function dataChanged() {
    dataVer++;
    render();
  }

  /* ---------- 구글 캘린더 ---------- */
  function gRange() {
    const t = U.today();
    if (S.tab === "calendar") {
      const [y, m] = S.ym.split("-").map(Number);
      const grid = U.monthGrid(y, m - 1, ST.weekStart);
      return [grid[0], addDays(grid[grid.length - 1], 1)];
    }
    if (S.tab === "ledger") {
      const [y, m] = S.lym.split("-").map(Number);
      const a = `${S.lym}-01`, b = U.ymd(new Date(y, m, 1));
      return [a < addDays(t, -1) ? a : addDays(t, -1), b > addDays(t, 32) ? b : addDays(t, 32)];
    }
    return [addDays(t, -1), addDays(t, 9)];
  }
  async function loadG(force) {
    if (!ST.gcal || !G.available() || !G.ready()) return;
    const [a, b] = gRange();
    const key = a + "~" + b;
    if (!force && key === S.gRange && Date.now() - S.gAt < 60000 && !S.gErr) return;
    S.gBusy = true;
    updateGStatus();
    try {
      await G.load(a, b, force);
      const t = U.today();
      if (!(a <= addDays(t, -1) && addDays(t, 3) <= b)) await G.load(addDays(t, -1), addDays(t, 3), force);
      S.gErr = null;
      S.gAt = Date.now();
      S.gRange = key;
    } catch (e) {
      S.gErr = G.message(e);
    }
    S.gBusy = false;
    dataChanged();
  }
  function gStatusHtml() {
    if (!G.available()) return "";
    if (!ST.gcal || !G.ready()) return `<button class="btn sm" data-act="g-connect">${ST.gcal && G.isRest() ? "구글 다시 연결" : "구글 캘린더 연결"}</button>`;
    if (S.gBusy) return `<span class="gstat">구글 일정 불러오는 중…</span>`;
    if (S.gErr) return `<span class="gstat err">${esc(S.gErr)}</span><button class="btn sm" data-act="g-refresh">다시 시도</button>`;
    const at = S.gAt ? `${U.fmtTime(U.hm(new Date(S.gAt)))} 동기화` : "연결됨";
    return `<button class="btn sm ghost" data-act="g-refresh" title="구글 일정 새로고침"><i class="gdot"></i>구글 캘린더 · ${at}</button>`;
  }
  function updateGStatus() {
    $$(".gbox").forEach((el) => { el.innerHTML = gStatusHtml(); });
  }
  function setGmeta(date, gid, meta, oldDate) {
    if (oldDate && monthKey(oldDate) !== monthKey(date)) {
      const om = mdata(monthKey(oldDate));
      if (om && om.gmeta[gid]) { delete om.gmeta[gid]; Store.saveMonth(monthKey(oldDate)); }
    }
    const m = mdata(monthKey(date));
    if (!m) return;
    m.gmeta[gid] = Object.assign({ cat: catOf(meta), alarm: meta.alarm == null ? "" : meta.alarm }, meta.cat === "money" ? moneyFields(meta) : {});
    Store.saveMonth(monthKey(date));
  }

  /* ---------- 목록 조각 ---------- */
  function evRow(e, showDate) {
    return `<li class="ev"><button class="ev-main" data-act="ev-open" data-id="${esc(e.id)}" data-date="${e.date}">
      <i class="dot" style="--c:${CAT[catOf(e)].bar}"></i>
      <span class="ev-t">${esc(e.title)}</span>
      <span class="ev-s">${showDate ? U.fmtShort(e.date) + " · " : ""}${timeLabel(e)}${e.place ? " · " + esc(e.place) : ""}</span></button>
      ${catOf(e) === "money" && e.amount ? `<span class="badge c-money ${e.flow === "in" ? "inc" : ""}">${Money.fmt(e, e.flow === "in")}</span>` : catOf(e) === "important" ? '<span class="badge c-important">중요</span>' : ""}
      ${e.alarm !== "" && e.alarm != null ? '<span class="badge bell">알림</span>' : ""}${e.g ? '<span class="badge g" title="구글 캘린더 일정">G</span>' : ""}</li>`;
  }
  function todoRow(t) {
    return `<li class="todo ${t.done ? "done" : ""}"><label><input type="checkbox" data-on="todo-toggle" data-id="${t.id}" data-date="${t.date}" ${t.done ? "checked" : ""}><span>${esc(t.title)}</span></label>
      <button class="x" data-act="todo-del" data-id="${t.id}" data-date="${t.date}" aria-label="할 일 삭제">×</button></li>`;
  }
  const QUICK_HINT = { normal: "예: 오후 3시 회의", important: "예: 오후 2시 면접", todo: "할 일을 적어 주세요", money: "예: 넷플릭스 13,500 · ChatGPT $20" };
  function quickAdd(date) {
    return `<form class="quick" data-form="quick" data-date="${date}">
      ${seg("quick", CAT_ORDER.map((c) => [c, CAT[c].name]), S.quickType, "sm qcat")}
      <input id="quick-input" data-keep name="q" type="text" autocomplete="off" maxlength="200" aria-label="${CAT[S.quickType].name} 빠른 입력" placeholder="${QUICK_HINT[S.quickType]}">
      <button class="btn primary sm" type="submit">추가</button></form>`;
  }
  function dayBlocks(date) {
    const evs = eventsOn(date), tds = todosOn(date);
    const done = tds.filter((t) => t.done).length;
    const sum = evs.filter((e) => catOf(e) === "money" && e.flow !== "in" && e.date === date).reduce((a, e) => a + (Money.krw(e) || 0), 0);
    return `<div class="blk"><div class="blk-h"><h3>일정${sum ? ` <span class="count">지출 ${U.won(sum)}</span>` : ""}</h3>
        <div class="btnrow"><button class="btn sm ghost" data-act="bulk-open" data-date="${date}">묶어서 추가</button><button class="btn sm ghost" data-act="ev-new" data-date="${date}">자세히</button></div></div>
      ${evs.length ? `<ul class="list">${evs.map((e) => evRow(e)).join("")}</ul>` : '<p class="empty">일정이 없어요.</p>'}</div>
      <div class="blk"><div class="blk-h"><h3>할 일</h3>${tds.length ? `<span class="count">${done}/${tds.length}</span>` : ""}</div>
      ${tds.length ? `<ul class="list">${tds.map(todoRow).join("")}</ul>` : '<p class="empty">할 일이 없어요.</p>'}</div>
      ${quickAdd(date)}
      ${AI.usable ? `<div class="btnrow"><button class="btn sm ghost" data-act="ai-open" data-date="${date}">AI로 여러 일정 한 번에 입력</button></div>` : ""}`;
  }

  /* ---------- 홈 ---------- */
  function hello() {
    const h = new Date().getHours();
    return h < 6 ? "고요한 새벽이에요" : h < 11 ? "좋은 아침이에요" : h < 18 ? "좋은 오후예요" : h < 22 ? "좋은 저녁이에요" : "오늘도 수고했어요";
  }
  function upcoming(from, days, limit) {
    const out = [];
    for (let i = 1; i <= days && out.length < limit; i++) {
      const d = addDays(from, i);
      for (const e of eventsOn(d)) if (e.date === d && out.length < limit) out.push(e);
    }
    return out;
  }
  function todayPanel() {
    const t = U.today(), d = new Date();
    const hol = U.holiday(t);
    const up = upcoming(t, 7, 4);
    return `<div class="panel">
      <p class="hello">${hello()}</p>
      <h1 class="bigdate">${d.getMonth() + 1}월 ${d.getDate()}일 <span class="${d.getDay() === 0 || hol ? "sun" : d.getDay() === 6 ? "sat" : ""}">${U.DOW[d.getDay()]}요일</span></h1>
      ${hol ? `<p class="holname">${esc(hol)}</p>` : ""}
      <div class="gbox">${gStatusHtml()}</div>
      ${dayBlocks(t)}
      <div class="blk"><div class="blk-h"><h3>다가오는 일정</h3></div>
      ${up.length ? `<ul class="list">${up.map((e) => evRow(e, true)).join("")}</ul>` : '<p class="empty">앞으로 7일 동안 잡힌 일정이 없어요.</p>'}</div>
    </div>`;
  }
  function inspector(w) {
    return `<div class="insp"><h3>${WNAME[w.type]} 위젯</h3>
      <label class="f"><span>크기</span><input id="w-size" type="range" min="8" max="160" value="${Math.round(w.w * 100)}" data-on="w-size"></label>
      <label class="f"><span>기울기</span><input id="w-rot" type="range" min="-30" max="30" value="${Math.round(w.rot || 0)}" data-on="w-rot"></label>
      ${w.type === "photo" ? `<div class="f"><span>모양</span>${seg("w-shape", [["card", "테두리"], ["plain", "사진만"], ["circle", "동그라미"]], w.shape || "card", "sm")}</div>` : ""}
      ${w.type === "text" ? `<label class="f"><span>글</span><textarea id="w-text" data-keep rows="2" maxlength="120" data-on="w-text">${esc(w.text || "오늘도 한 걸음")}</textarea></label>
        <div class="f"><span>글자 모양</span>${seg("w-tone", [["card", "카드"], ["dark", "진한 글씨"], ["light", "흰 글씨"]], w.tone || "card", "sm")}</div>` : ""}
      <div class="btnrow"><button class="btn sm" data-act="w-front">맨 앞으로</button><button class="btn sm danger ghost" data-act="w-del">위젯 삭제</button></div></div>`;
  }
  function editPanel() {
    const b = ST.board;
    const w = b.widgets.find((x) => x.id === S.selW);
    return `<div class="panel">
      <h2 class="ptitle">홈 화면 꾸미기</h2>
      <div class="f"><span>화면 비율</span>${seg("aspect", [["phone", "휴대폰"], ["desktop", "PC"], ["square", "정사각"]], b.aspect)}</div>
      <div class="f"><span>배경</span>${seg("bgtype", [["season", "계절"], ["color", "단색"], ["photo", "내 사진"]], b.bg.type)}</div>
      ${b.bg.type === "season" ? `<div class="f"><span>계절 풍경</span>${seg("bgseason", [["auto", "자동"], ["spring", "봄"], ["summer", "여름"], ["autumn", "가을"], ["winter", "겨울"]], b.bg.season || "auto", "sm")}</div>` : ""}
      ${b.bg.type === "color" ? `<div class="f"><span>배경색</span><div class="swatches">${BG_COLORS.map((c) =>
        `<button type="button" class="sw ${c === b.bg.color ? "on" : ""}" style="--c:${c}" data-act="bg-swatch" data-v="${c}" aria-label="배경색 ${c}"></button>`).join("")}
        <input id="bg-color" type="color" value="${col(b.bg.color)}" data-on="bg-color" aria-label="직접 고르기"></div></div>` : ""}
      ${b.bg.type === "photo" ? `<div class="f"><span>배경 사진</span><label class="btn sm filebtn"><input id="bg-photo" type="file" accept="image/*" data-on="bg-photo">${b.bg.photo ? "사진 바꾸기" : "사진 고르기"}</label></div>` : ""}
      <label class="f"><span>밝기</span><input id="bg-dim" type="range" min="-50" max="50" value="${Number(b.bg.dim) || 0}" data-on="bg-dim"></label>
      <div class="f"><span>위젯 추가</span><div class="adds">
        <label class="btn sm filebtn"><input id="add-photo" type="file" accept="image/*" data-on="add-photo">내 사진</label>
        ${["agenda", "date", "month", "today", "mascot", "text"].map((t) => `<button class="btn sm" data-act="add-w" data-t="${t}">${WNAME[t]}</button>`).join("")}</div></div>
      ${w ? inspector(w) : '<p class="hint">위젯을 누르면 크기·기울기·모양을 바꿀 수 있어요. 끌어서 옮기고, 오른쪽 아래 손잡이로 크기를 조절하세요.</p>'}
      <div class="btnrow"><button class="btn sm ghost" data-act="board-reset">${S.confirmReset ? "정말 처음 배치로 되돌리기" : "처음 배치로 되돌리기"}</button></div>
    </div>`;
  }
  const boardTools = () => (S.edit
    ? '<button class="btn primary" data-act="edit-done">꾸미기 완료</button>'
    : '<label class="btn filebtn"><input id="add-photo-quick" type="file" accept="image/*" data-on="add-photo">내 사진 추가</label><button class="btn" data-act="edit-start">꾸미기</button>')
    + '<button class="btn" data-act="export-open">배경화면으로 저장</button>';
  const todayTitle = () => { const d = new Date(); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${U.DOW[d.getDay()]}요일`; };
  function viewHome() {
    return `<div class="home ${S.edit ? "is-edit" : ""}">
      <header class="cal-head mhead"><div class="navs"><h1 id="mhead-t">${todayTitle()}</h1></div></header>
      <section class="board-area" id="board-area">
        <div class="board" id="board"><canvas id="board-canvas" role="img" aria-label="계절 홈 화면"></canvas><div class="handles" id="handles"></div></div>
        <div class="board-tools" id="board-tools">${boardTools()}</div>
      </section>
      <aside class="side" id="side">${S.edit ? editPanel() : todayPanel()}</aside></div>`;
  }

  /* ---------- 홈 화면 그리기 ---------- */
  let raf = 0, lastFrame = 0, dirty = true;
  function envData() {
    const t = U.today();
    const key = t + "|" + dataVer + "|" + ST.weekStart;
    if (memo.key !== key) {
      const itemsOf = (day) => eventsOn(day).map((e) => ({
        title: catOf(e) === "money" && e.amount ? `${e.title} ${Money.fmt(e, e.flow === "in")}` : e.title,
        time: e.allDay ? "종일" : U.fmtTime(e.start), color: CAT[catOf(e)].bar
      })).concat(todosOn(day).map((x) => ({ title: x.title, time: x.done ? "완료" : "할 일", color: CAT.todo.bar, done: x.done })));
      const items = itemsOf(t), items2 = itemsOf(addDays(t, 1));
      const marks = new Set();
      const [y, m] = t.split("-").map(Number);
      const days = new Date(y, m, 0).getDate();
      for (let i = 1; i <= days; i++) {
        const d = `${t.slice(0, 8)}${U.pad(i)}`;
        if (eventsOn(d).length) marks.add(d);
      }
      memo = { key, items, items2, marks };
    }
    return memo;
  }
  function boardEnv(t) {
    const d = envData();
    return {
      season: boardSeason(), now: new Date(), today: U.today(), tomorrow: addDays(U.today(), 1), weekStart: ST.weekStart, t,
      items: d.items, items2: d.items2, marks: d.marks, holiday: U.holiday, img: (ref) => Img.get(ref, requestRender)
    };
  }
  const animated = () => ST.board.bg.type === "season" && !reduced;
  function requestRender() {
    dirty = true;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame(ts) {
    raf = 0;
    const cv = $("#board-canvas");
    if (!cv || S.tab !== "home") return;
    const anim = animated();
    if (dirty || (anim && ts - lastFrame > 33)) {
      lastFrame = ts;
      dirty = false;
      S.layout = Board.render(cv.getContext("2d"), cv.width, cv.height, ST.board, boardEnv(ts / 1000));
      syncHandles();
    }
    if (anim && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function fitBoard() {
    const area = $("#board-area"), el = $("#board"), cv = $("#board-canvas");
    if (!area || !el) return;
    const ar = Board.ASPECT[ST.board.aspect] || Board.ASPECT.desktop;
    const wide = window.matchMedia("(min-width: 900px)").matches;
    const maxW = area.clientWidth;
    const maxH = wide ? Math.max(260, area.clientHeight - 64) : Math.round(window.innerHeight * 0.6);
    let w = maxW, h = w / ar;
    if (h > maxH) { h = maxH; w = h * ar; }
    el.style.width = Math.round(w) + "px";
    el.style.height = Math.round(h) + "px";
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(2, Math.round(w * dpr));
    cv.height = Math.max(2, Math.round(h * dpr));
    requestRender();
  }
  function syncHandles() {
    const box = $("#handles"), cv = $("#board-canvas");
    if (!box || !cv) return;
    if (!S.edit) { if (box.firstChild) box.innerHTML = ""; return; }
    const k = cv.width / (cv.clientWidth || cv.width);
    const ids = ST.board.widgets.map((w) => w.id);
    $$(".h", box).forEach((el) => { if (!ids.includes(el.dataset.id)) el.remove(); });
    ST.board.widgets.forEach((wd, i) => {
      const L = S.layout[wd.id];
      if (!L) return;
      let el = $$(".h", box).find((x) => x.dataset.id === wd.id);
      if (!el) {
        el = document.createElement("div");
        el.className = "h";
        el.dataset.id = wd.id;
        el.tabIndex = 0;
        el.setAttribute("role", "button");
        el.setAttribute("aria-label", WNAME[wd.type] + " 위젯. 화살표 키로 옮기고 Delete 키로 지웁니다");
        el.innerHTML = '<i class="knob" aria-hidden="true"></i>';
        box.appendChild(el);
      }
      el.classList.toggle("on", wd.id === S.selW);
      el.style.zIndex = String(i + 1);
      el.style.width = L.w / k + "px";
      el.style.height = L.h / k + "px";
      el.style.left = (L.cx - L.w / 2) / k + "px";
      el.style.top = (L.cy - L.h / 2) / k + "px";
      el.style.transform = `rotate(${L.rot}deg)`;
    });
  }
  function selectWidget(id) {
    if (S.selW === id) return;
    S.selW = id;
    S.confirmReset = false;
    const side = $("#side");
    if (side && S.edit) side.innerHTML = editPanel();
    syncHandles();
  }
  function onHandleDown(e) {
    if (!S.edit) return;
    const h = e.target.closest(".h");
    if (!h) { selectWidget(null); return; }
    const wd = ST.board.widgets.find((x) => x.id === h.dataset.id);
    if (!wd) return;
    e.preventDefault();
    selectWidget(wd.id);
    const resize = e.target.classList.contains("knob");
    const rect = $("#board").getBoundingClientRect();
    const st = { x: e.clientX, y: e.clientY, wx: wd.x, wy: wd.y, ww: wd.w, cx: rect.left + wd.x * rect.width, cy: rect.top + wd.y * rect.height };
    const d0 = Math.hypot(st.x - st.cx, st.y - st.cy) || 1;
    const move = (ev) => {
      if (resize) {
        wd.w = clamp(st.ww * (Math.hypot(ev.clientX - st.cx, ev.clientY - st.cy) / d0), 0.08, 1.6);
        const r = $("#w-size");
        if (r) r.value = String(Math.round(wd.w * 100));
      } else {
        wd.x = clamp(st.wx + (ev.clientX - st.x) / rect.width, 0, 1);
        wd.y = clamp(st.wy + (ev.clientY - st.y) / rect.height, 0, 1);
      }
      requestRender();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      Store.saveSettings();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }
  function removeWidget(id) {
    const i = ST.board.widgets.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [wd] = ST.board.widgets.splice(i, 1);
    if (wd.type === "photo" && wd.src) Img.remove(wd.src);
    if (S.selW === id) S.selW = null;
    Store.saveSettings();
    render();
  }
  async function pickImage(input) {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return null;
    try {
      toast("사진을 넣는 중이에요…");
      return await Img.put(file);
    } catch (e) {
      const code = e && e.code;
      toast(code === "too_large" ? "사진이 너무 커요. 더 작은 사진으로 올려 주세요."
        : code === "quota_or_state" ? "저장 공간이 가득 찼어요. 안 쓰는 사진을 지운 뒤 다시 올려 주세요."
        : "이 사진은 열 수 없어요. JPG나 PNG 파일로 올려 주세요.");
      return null;
    }
  }

  /* ---------- 캘린더 ---------- */
  function viewCalendar() {
    const [y, m] = S.ym.split("-").map(Number);
    const grid = U.monthGrid(y, m - 1, ST.weekStart);
    const t = U.today();
    const dows = Array.from({ length: 7 }, (_, i) => (ST.weekStart + i) % 7);
    const cells = grid.map((date) => {
      const d = parse(date);
      const hol = U.holiday(date);
      const evs = eventsOn(date), tds = todosOn(date), di = diaryOn(date);
      const cls = ["cell", date.slice(0, 7) !== S.ym && "out", date === t && "today", date === S.sel && "sel",
        !evs.length && !tds.length && "empty",
        (d.getDay() === 0 || hol) && "sun", d.getDay() === 6 && !hol && "sat"].filter(Boolean).join(" ");
      const list = CAT_ORDER.filter((c) => c !== "todo" && !S.hide[c]).flatMap((c) => evs.filter((e) => catOf(e) === c).map((e) => [c, e.title, false]))
        .concat(S.hide.todo ? [] : tds.map((x) => ["todo", x.title, x.done]));
      const chips = list.slice(0, 3).map(([c, title, done]) => `<span class="chip c-${c}${done ? " done" : ""}">${esc(title)}</span>`).join("");
      const more = list.length > 3 ? `<span class="more">+${list.length - 3}</span>` : "";
      const marks = di && (di.text || di.mood) ? '<span class="mark pen" title="일기 있음">일기</span>' : "";
      return `<button class="${cls}" data-act="pick" data-date="${date}" aria-pressed="${date === S.sel}" aria-label="${U.fmtDate(date)}${hol ? ", " + esc(hol) : ""}, 일정 ${evs.length}개, 할 일 ${tds.length}개">
        <span class="top"><span class="num">${d.getDate()}</span>${hol ? `<span class="hol">${esc(hol)}</span>` : ""}</span>
        <span class="chips">${chips}${more}</span><span class="marks">${marks}</span></button>`;
    }).join("");
    const selHol = U.holiday(S.sel);
    const mob = mobile();
    return `<div class="calwrap">
      <section class="cal">
        <header class="cal-head">
          <div class="navs"><button class="ibtn" data-act="month" data-v="-1" aria-label="이전 달">‹</button>
            <h1>${y}년 ${m}월</h1>
            <button class="ibtn" data-act="month" data-v="1" aria-label="다음 달">›</button>
            <button class="btn sm" data-act="month-today">오늘</button></div>
          ${mob ? "" : `<div class="tools"><button class="btn sm" data-act="bulk-open" data-date="${S.sel}">묶어서 추가</button><div class="gbox">${gStatusHtml()}</div>${seg("weekstart", [[0, "일요일 시작"], [1, "월요일 시작"]], ST.weekStart, "sm")}</div>`}
        </header>
        ${legendHtml(y, m)}
        <div class="grid" style="--rows:${grid.length / 7}">
          ${dows.map((dw) => `<div class="dow ${dw === 0 ? "sun" : dw === 6 ? "sat" : ""}">${U.DOW[dw]}</div>`).join("")}
          ${cells}
        </div>
      </section>
      ${mob ? "" : `<aside class="side"><div class="panel">
        <h2 class="ptitle">${U.fmtDate(S.sel)}</h2>
        ${selHol ? `<p class="holname">${esc(selHol)}</p>` : ""}
        ${dayBlocks(S.sel)}
        ${diaryBlock(S.sel)}
      </div></aside>`}</div>`;
  }
  /** 달 요약 겸 범례. 누르면 그 종류를 달력에서 숨기거나 다시 보인다 */
  function legendHtml(y, m) {
    const days = new Date(y, m, 0).getDate();
    let imp = 0, norm = 0, money = 0, moneyN = 0, td = 0, tdDone = 0;
    for (let i = 1; i <= days; i++) {
      const d = `${y}-${U.pad(m)}-${U.pad(i)}`;
      eventsOn(d).forEach((e) => {
        if (e.date !== d) return;
        const c = catOf(e);
        if (c === "important") imp++;
        else if (c === "money") { moneyN++; if (e.flow !== "in") money += Money.krw(e) || 0; }
        else norm++;
      });
      todosOn(d).forEach((x) => { td++; if (x.done) tdDone++; });
    }
    const label = { important: `중요 ${imp}`, todo: `할 일 ${tdDone}/${td}`, money: money ? `지출 ${U.won(money)}` : `금액 ${moneyN}`, normal: `일정 ${norm}` };
    return `<div class="legend" role="group" aria-label="이번 달 요약, 누르면 달력에서 숨기기">${CAT_ORDER.map((c) =>
      `<button type="button" class="lg c-${c} ${S.hide[c] ? "off" : ""}" data-act="cat-filter" data-v="${c}" aria-pressed="${!S.hide[c]}"><i></i>${label[c]}</button>`).join("")}</div>`;
  }
  function diaryBlock(date) {
    const di = diaryOn(date);
    const has = di && (di.text || di.mood);
    return `<div class="blk"><div class="blk-h"><h3>일기</h3><button class="btn sm ghost" data-act="diary-go" data-date="${date}">${has ? "이어 쓰기" : "일기 쓰기"}</button></div>
      ${has ? `<p class="snip">${di.mood ? (MOODS.find((x) => x[0] === di.mood) || [])[1] + " " : ""}${esc((di.text || "").slice(0, 120))}</p>` : '<p class="empty">아직 쓴 일기가 없어요.</p>'}</div>`;
  }

  /* ---------- 다이어리 ---------- */
  function setDiary(date, patch) {
    const m = mdata(monthKey(date));
    if (!m) return;
    const k = date.slice(8);
    const next = Object.assign({}, m.diary[k] || {}, patch);
    if (!next.text && !next.mood && !next.weather && !next.photo) delete m.diary[k];
    else m.diary[k] = next;
    Store.saveMonth(monthKey(date));
    dataVer++;
  }
  function viewDiary() {
    const date = S.diaryDate, t = U.today();
    const ws = U.weekStartOf(date, ST.weekStart);
    const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    const e = diaryOn(date) || {};
    const m = mdata(monthKey(date));
    const keys = m ? Object.keys(m.diary).filter((k) => m.diary[k].text || m.diary[k].mood || m.diary[k].photo).sort().reverse() : [];
    const strip = days.map((d) => {
      const dd = parse(d), x = diaryOn(d), hol = U.holiday(d);
      return `<button class="wd ${d === date ? "on" : ""} ${d === t ? "today" : ""} ${dd.getDay() === 0 || hol ? "sun" : dd.getDay() === 6 ? "sat" : ""}" data-act="diary-go" data-date="${d}" aria-pressed="${d === date}" aria-label="${U.fmtDate(d)}">
        <span>${U.DOW[dd.getDay()]}</span><b>${dd.getDate()}</b><i class="${x && (x.text || x.mood || x.photo) ? "has" : ""}"></i></button>`;
    }).join("");
    return `<div class="diary">
      <section class="dmain">
        <header class="cal-head"><div class="navs">
          <button class="ibtn" data-act="diary-week" data-v="-7" aria-label="이전 주">‹</button>
          <h1>${parse(date).getFullYear()}년 ${parse(date).getMonth() + 1}월</h1>
          <button class="ibtn" data-act="diary-week" data-v="7" aria-label="다음 주">›</button>
          <button class="btn sm" data-act="diary-go" data-date="${t}">오늘</button></div>
          <div class="tools"><label class="jump">날짜로 가기 <input id="diary-jump" type="date" value="${date}" data-on="diary-jump"></label></div></header>
        <div class="week">${strip}</div>
        <article class="entry">
          <div class="entry-h"><h2>${U.fmtDate(date)}</h2><span class="saved" id="diary-saved">쓰는 대로 자동 저장</span></div>
          <div class="pickrow"><span class="lab">기분</span>${MOODS.map(([k, em, l]) =>
            `<button class="pick ${e.mood === k ? "on" : ""}" data-act="diary-mood" data-v="${k}" aria-pressed="${e.mood === k}" title="${l}"><span aria-hidden="true">${em}</span><small>${l}</small></button>`).join("")}</div>
          <div class="pickrow"><span class="lab">날씨</span>${WEATHERS.map(([k, em, l]) =>
            `<button class="pick ${e.weather === k ? "on" : ""}" data-act="diary-weather" data-v="${k}" aria-pressed="${e.weather === k}" title="${l}"><span aria-hidden="true">${em}</span><small>${l}</small></button>`).join("")}</div>
          <textarea id="diary-text" data-keep data-on="diary-input" rows="9" maxlength="20000" aria-label="일기 내용" placeholder="오늘 하루는 어땠나요?">${esc(e.text || "")}</textarea>
          ${e.photo ? `<figure class="dphoto"><img src="${esc(Img.url(e.photo))}" alt="일기 사진"><button class="btn sm ghost danger" data-act="diary-photo-del">사진 지우기</button></figure>`
            : '<label class="btn sm filebtn"><input id="diary-photo" type="file" accept="image/*" data-on="diary-photo">사진 추가</label>'}
          ${AI.usable ? `<div class="aibox"><div class="btnrow">
            <button class="btn sm" data-act="ai-diary" data-v="draft" ${S.aiDiary && S.aiDiary.busy ? "disabled" : ""}>AI 초안 쓰기</button>
            <button class="btn sm" data-act="ai-diary" data-v="week" ${S.aiDiary && S.aiDiary.busy ? "disabled" : ""}>이번 주 요약</button></div>${aiDiaryHtml()}</div>` : ""}
        </article>
      </section>
      <aside class="side"><div class="panel"><h2 class="ptitle">${parse(date).getMonth() + 1}월에 쓴 일기 <span class="count">${keys.length}</span></h2>
        ${keys.length ? `<ul class="dlist">${keys.map((k) => {
          const x = m.diary[k], d = `${monthKey(date)}-${k}`;
          return `<li><button data-act="diary-go" data-date="${d}" class="${d === date ? "on" : ""}">
            <b>${Number(k)}일 ${U.DOW[parse(d).getDay()]}요일 ${x.mood ? (MOODS.find((q) => q[0] === x.mood) || [])[1] : ""}${x.weather ? (WEATHERS.find((q) => q[0] === x.weather) || [])[1] : ""}</b>
            <span>${esc((x.text || (x.photo ? "사진 한 장" : "")).slice(0, 80))}</span></button></li>`;
        }).join("")}</ul>` : '<p class="empty">이번 달 첫 일기를 남겨 보세요.</p>'}
      </div></aside></div>`;
  }

  function aiDiaryHtml() {
    const a = S.aiDiary;
    if (!a) return "";
    if (a.busy) return '<p class="hint">AI가 쓰는 중이에요…</p>';
    if (a.needKey) return '<p class="hint">이 기능은 Gemini API 키를 넣어야 쓸 수 있어요.</p><div class="btnrow"><button class="btn sm primary" data-act="tab" data-v="prefs">설정에서 키 넣기</button></div>';
    if (a.err) return `<p class="errmsg" role="alert">${esc(a.err)}</p>`;
    return `<div class="aiout"><h3>${a.kind === "draft" ? "AI 초안" : "이번 주 요약"}</h3><p>${esc(a.text)}</p>
      <div class="btnrow">${a.kind === "draft" ? '<button class="btn sm primary" data-act="ai-diary-insert">일기에 넣기</button>' : ""}<button class="btn sm ghost" data-act="ai-diary-close">닫기</button></div></div>`;
  }

  /* ---------- 가계부 ---------- */
  function moneyIn(from, to) {
    const out = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      eventsOn(d).forEach((e) => { if (e.date === d && catOf(e) === "money" && Number(e.amount) > 0) out.push(e); });
    }
    return out;
  }
  function viewLedger() {
    const [y, m] = S.lym.split("-").map(Number);
    const first = `${S.lym}-01`, last = `${S.lym}-${U.pad(new Date(y, m, 0).getDate())}`;
    const list = moneyIn(first, last);
    let inc = 0, out = 0, missing = 0;
    const byKind = {};
    list.forEach((e) => {
      const k = Money.krw(e);
      if (k == null) { missing++; return; }
      if (e.flow === "in") inc += k;
      else { out += k; byKind[e.kind] = (byKind[e.kind] || 0) + k; }
    });
    const net = inc - out;
    const kinds = Object.entries(byKind).sort((a, b) => b[1] - a[1]);
    const max = kinds.length ? kinds[0][1] : 1;
    const t = U.today();
    const soon = moneyIn(t, addDays(t, 30)).filter((e) => e.flow !== "in").slice(0, 6);
    const days = Array.from(new Set(list.map((e) => e.date))).sort().reverse();
    const rate = Money.getRate(), fx = ST.fx || {};
    const row = (e) => `<li><button class="lrow" data-act="ev-open" data-id="${esc(e.id)}" data-date="${e.date}">
        <i class="dot" style="--c:${e.flow === "in" ? "var(--ok)" : CAT.money.bar}"></i>
        <span class="lt">${esc(e.title)}</span><span class="ls">${esc(e.kind)}${e.g ? " · 구글" : ""}${e.cur === "USD" ? " · " + Money.usd(e.amount) : ""}</span>
        <b class="amt ${e.flow === "in" ? "inc" : ""}">${Money.krw(e) == null ? Money.usd(e.amount) : (e.flow === "in" ? "+" : "−") + U.won(Money.krw(e))}</b></button></li>`;
    return `<div class="ledger">
      <section class="lmain">
        <header class="cal-head"><div class="navs"><button class="ibtn" data-act="lmonth" data-v="-1" aria-label="이전 달">‹</button>
          <h1>${y}년 ${m}월</h1><button class="ibtn" data-act="lmonth" data-v="1" aria-label="다음 달">›</button></div>
          <div class="tools"><button class="btn sm primary" data-act="led-new">+ 기록</button><button class="btn sm" data-act="led-csv">CSV로 받기</button></div></header>
        <div class="ltiles">
          <div class="tile"><span>수입</span><b class="inc">+${U.won(inc)}</b></div>
          <div class="tile"><span>지출</span><b>−${U.won(out)}</b></div>
          <div class="tile"><span>남은 돈</span><b class="${net >= 0 ? "inc" : ""}">${net >= 0 ? "+" : "−"}${U.won(Math.abs(net))}</b></div>
        </div>
        ${missing ? `<p class="warn">환율이 없어 달러 기록 ${missing}건은 합계에서 빠졌어요. <button class="btn sm" data-act="tab" data-v="prefs">환율 설정</button></p>` : ""}
        ${days.length ? days.map((d) => `<div class="lday"><h3>${U.fmtShort(d)}</h3><ul>${list.filter((e) => e.date === d).map(row).join("")}</ul></div>`).join("")
          : '<p class="empty">이 달의 기록이 없어요. + 기록을 누르거나, 캘린더에서 금액 일정을 넣으면 여기에 모여요.</p>'}
      </section>
      <aside class="side"><div class="panel">
        <h2 class="ptitle">분류별 지출</h2>
        ${kinds.length ? `<ul class="kbars">${kinds.map(([k, v]) => `<li><span class="kn">${esc(k)}</span><span class="kb"><i style="width:${Math.max(4, Math.round((v / max) * 100))}%"></i></span><b>${U.won(v)}</b><small>${out ? Math.round((v / out) * 100) : 0}%</small></li>`).join("")}</ul>`
          : '<p class="empty">지출 기록이 없어요.</p>'}
        <div class="blk"><div class="blk-h"><h3>환율</h3><button class="btn sm ghost" data-act="fx-refresh" ${S.fxBusy || fx.manual ? "disabled" : ""}>${S.fxBusy ? "불러오는 중…" : "새로고침"}</button></div>
          <p class="snip">${rate ? `1달러 = <b>${rate.toLocaleString("ko-KR")}원</b>` : "환율 없음"}</p>
          <p class="hint">${rate ? `${fx.manual ? "직접 입력한 값" : `${esc(fx.src || "")} ${fx.date ? fx.date + " 기준" : ""}`} · 모든 달러 기록에 같은 환율을 써요. 카드사 청구액과 다를 수 있어요.` : "설정 → 환율에서 불러오거나 직접 넣어 주세요."}</p></div>
        <div class="blk"><div class="blk-h"><h3>앞으로 30일 결제</h3></div>
          ${soon.length ? `<ul class="list">${soon.map((e) => evRow(e, true)).join("")}</ul>` : '<p class="empty">예정된 결제가 없어요.</p>'}</div>
      </div></aside></div>`;
  }
  function sheetLedger() {
    const sh = S.sheet;
    return `<div class="sheet-back ${mobile() ? "bottom" : ""}" data-act="sheet-back"><div class="sheet day" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <header><h2 id="sheet-title">가계부 기록</h2><span class="sp"></span><button class="x" data-act="sheet-close" aria-label="닫기">×</button></header>
      <form id="led-form" data-form="ledger" class="cat-money">
        <label class="f"><span>날짜</span><input id="led-date" name="date" type="date" value="${sh.date}"></label>
        <label class="f"><span>내용</span><input id="led-title" name="title" type="text" maxlength="200" autocomplete="off" value="${esc(sh.title)}" placeholder="예: 점심, 넷플릭스, 월급"></label>
        ${moneyInputs("led", sh)}
        ${sh.err ? `<p class="errmsg" role="alert">${esc(sh.err)}</p>` : ""}
        <div class="btnrow"><button class="btn primary" type="submit">저장</button><span class="hint">캘린더에도 금액 일정으로 보여요.</span></div>
      </form></div></div>`;
  }
  function readLedgerForm() {
    const sh = S.sheet, f = $("#led-form");
    if (!sh || sh.type !== "ledger" || !f) return;
    const v = (n) => (f.elements[n] ? f.elements[n].value : "");
    sh.date = v("date") || sh.date;
    sh.title = v("title");
    sh.amountText = v("amount");
    sh.cur = v("cur") === "USD" ? "USD" : "KRW";
    const fl = f.querySelector('input[name="ledflow"]:checked');
    if (fl) sh.flow = fl.value;
    sh.kind = v("kind");
  }
  function ledgerCsv() {
    const [y, m] = S.lym.split("-").map(Number);
    const list = moneyIn(`${S.lym}-01`, `${S.lym}-${U.pad(new Date(y, m, 0).getDate())}`);
    const q = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const lines = [["날짜", "구분", "분류", "내용", "통화", "금액", "원화 환산"].map(q).join(",")].concat(list.map((e) =>
      [e.date, e.flow === "in" ? "수입" : "지출", e.kind, e.title, e.cur, e.amount, Money.krw(e) == null ? "" : Money.krw(e)].map(q).join(",")));
    return "\uFEFF" + lines.join("\r\n");
  }
  async function offerFile(blob, filename) {
    let dl = null;
    try { dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null; } catch (e) { dl = null; }
    if (!dl && STANDALONE) return saveBlob(blob, filename);
    if (!dl) { toast("이 화면에서는 파일을 받을 수 없어요."); return false; }
    try { await dl.save({ filename, data: blob }); return true; } catch (e) { return !!(e && e.code === "declined"); }
  }
  async function refreshFx(force) {
    const fx = ST.fx || {};
    if (fx.manual && !force) return;
    if (!force && fx.at && Date.now() - fx.at < 6 * 3600000) return;
    S.fxBusy = true;
    if (S.tab === "ledger" || S.tab === "prefs") render();
    try {
      const r = await Money.fetchRate();
      ST.fx = { rate: r.rate, date: r.date, src: r.src, manual: false, at: Date.now() };
      Money.setRate(r.rate);
      Store.saveSettings();
      if (force) toast(`환율을 불러왔어요. 1달러 = ${r.rate.toLocaleString("ko-KR")}원`);
    } catch (e) {
      if (force) toast(STANDALONE ? "환율을 불러오지 못했어요. 인터넷 연결을 확인하거나 직접 넣어 주세요." : "이 화면에서는 환율을 불러올 수 없어요. 설정에서 직접 넣어 주세요.", 5000);
    }
    S.fxBusy = false;
    dataChanged();
  }

  /* ---------- 알람 ---------- */
  const alarmOn = (a, date) => {
    const dw = parse(date).getDay();
    return a.repeat === "once" ? a.date === date : a.repeat === "daily" ? true : a.repeat === "weekdays" ? dw >= 1 && dw <= 5
      : a.repeat === "weekend" ? dw === 0 || dw === 6 : Array.isArray(a.days) && a.days.includes(dw);
  };
  function repeatText(a) {
    if (a.repeat === "once") return U.fmtShort(a.date || U.today()) + " 한 번";
    if (a.repeat === "custom") return (a.days || []).slice().sort().map((d) => U.DOW[d]).join("·") + "요일마다";
    return REPEAT[a.repeat];
  }
  function eventTriggerAt(e) {
    if (e.alarm === "" || e.alarm == null) return null;
    const at = parse(e.date);
    const [h, m] = (e.allDay ? "09:00" : e.start || "09:00").split(":").map(Number);
    at.setHours(h, m, 0, 0);
    return new Date(at.getTime() - Number(e.alarm) * 60000);
  }
  function collectTriggers(from, days) {
    const out = [];
    for (let i = 0; i < days; i++) {
      const d = addDays(from, i);
      for (const e of eventsOn(d)) {
        if (e.date !== d) continue;
        const at = eventTriggerAt(e);
        if (at) out.push({ at, title: e.title, sub: `${U.fmtShort(e.date)} ${e.allDay ? "종일" : U.fmtTime(e.start)} 일정`, key: "e:" + e.id + ":" + d });
      }
      for (const a of ST.alarms) {
        if (!a.on || !alarmOn(a, d)) continue;
        const at = parse(d);
        const [h, m] = a.time.split(":").map(Number);
        at.setHours(h, m, 0, 0);
        out.push({ at, title: a.label || "알람", sub: U.fmtTime(a.time) + " 알람", key: "a:" + a.id + ":" + d, alarmId: a.id, once: a.repeat === "once" });
      }
    }
    return out.concat(S.snooze).sort((x, y) => x.at - y.at);
  }
  function viewAlarms() {
    const now = Date.now();
    const next = collectTriggers(U.today(), 3).filter((x) => x.at.getTime() > now).slice(0, 6);
    const list = ST.alarms.slice().sort((a, b) => a.time.localeCompare(b.time));
    const d = new Date(now + 3600000);
    const mode = S.alarmMode;
    return `<div class="alarms">
      <section class="amain">
        <header class="cal-head"><div class="navs"><h1>알람</h1></div></header>
        <form class="card aform" data-form="alarm" data-mode="${mode}">
          <h2>새 알람</h2>
          <div class="row2"><label class="f"><span>시간</span><input id="al-time" name="time" type="time" required value="${U.pad(d.getHours())}:00"></label>
            <label class="f"><span>이름</span><input id="al-label" data-keep name="label" type="text" maxlength="60" placeholder="예: 물 마시기"></label></div>
          <div class="f"><span>반복</span>${seg("alarm-mode", Object.entries(REPEAT), mode, "sm")}</div>
          ${mode === "once" ? `<label class="f"><span>날짜</span><input id="al-date" name="date" type="date" value="${U.today()}"></label>` : ""}
          ${mode === "custom" ? `<div class="f"><span>요일</span><div class="days">${[0, 1, 2, 3, 4, 5, 6].map((i) => (ST.weekStart + i) % 7).map((dw) =>
            `<label><input type="checkbox" name="day" value="${dw}" id="al-day-${dw}"><span>${U.DOW[dw]}</span></label>`).join("")}</div></div>` : ""}
          <div class="btnrow"><button class="btn primary" type="submit">알람 추가</button></div>
        </form>
        <div class="card"><h2>내 알람 <span class="count">${list.length}</span></h2>
          ${list.length ? `<ul class="alist">${list.map((a) => `<li class="${a.on ? "" : "off"}">
            <div class="atime">${U.fmtTime(a.time)}</div>
            <div class="ainfo"><b>${esc(a.label || "알람")}</b><span>${esc(repeatText(a))}</span></div>
            <label class="switch"><input type="checkbox" data-on="alarm-toggle" data-id="${a.id}" ${a.on ? "checked" : ""} aria-label="${esc(a.label || "알람")} 켜기"><i></i></label>
            <button class="x" data-act="alarm-del" data-id="${a.id}" aria-label="알람 삭제">×</button></li>`).join("")}</ul>`
            : '<p class="empty">아직 알람이 없어요. 위에서 시간을 정해 추가해 보세요.</p>'}</div>
      </section>
      <aside class="side"><div class="panel"><h2 class="ptitle">곧 울릴 알림</h2>
        ${next.length ? `<ul class="list">${next.map((x) => `<li class="ev"><div class="ev-main static"><i class="dot" style="--c:var(--accent)"></i>
          <span class="ev-t">${esc(x.title)}</span><span class="ev-s">${U.fmtShort(U.ymd(x.at))} ${U.fmtTime(U.hm(x.at))}에 울림 · ${esc(x.sub)}</span></div></li>`).join("")}</ul>`
          : '<p class="empty">3일 안에 울릴 알림이 없어요.</p>'}
        <p class="hint">알람은 이 앱이 열려 있는 동안 울립니다. 일정을 구글 캘린더에 저장하면 휴대폰 구글 캘린더 알림도 함께 받아요.</p>
        ${deskAlarmHtml()}
      </div></aside></div>`;
  }

  /* ---------- 설정 ---------- */
  function deskAlarmHtml() {
    if (!Desk.api || !Desk.api.notification) return "";
    const st = Desk.perm.notifications;
    if (st === "granted") return '<p class="hint ok">데스크톱 알림이 켜져 있어요.</p>';
    if (st === "unavailable") return "";
    return `<div class="btnrow"><button class="btn sm" data-act="desk-notif">${st === "denied" ? "데스크톱 알림 권한 열기" : "데스크톱 알림 켜기"}</button></div>`;
  }
  function googlePrefs() {
    if (!G.available()) return '<section class="card"><h2>구글 캘린더</h2><p class="hint">이 화면에서는 구글 캘린더 연동을 쓸 수 없어요. Claude에서 이 앱을 열고, 구글 캘린더 커넥터가 연결되어 있는지 확인해 주세요.</p></section>';
    return `<section class="card"><h2>구글 캘린더</h2>
      <div class="prow"><div><b>양방향 연동</b><span>구글 일정을 불러오고, 여기서 만든 일정을 구글 캘린더에 저장합니다.</span></div><div class="gbox">${gStatusHtml()}</div></div>
      ${G.isRest() ? `<form class="keyform" data-form="gclient"><label class="f"><span>구글 OAuth 클라이언트 ID</span>
          <input id="key-gclient" data-keep name="gclient" type="text" autocomplete="off" spellcheck="false" value="${esc(G.clientId())}" placeholder="….apps.googleusercontent.com"></label>
          <button class="btn sm" type="submit">저장</button></form>
        <details class="guide"><summary>클라이언트 ID 발급 방법</summary><ol>
          <li>Google Cloud Console(console.cloud.google.com)에서 프로젝트를 만듭니다.</li>
          <li>API 라이브러리에서 Google Calendar API를 사용 설정합니다.</li>
          <li>OAuth 동의 화면을 만들고, 테스트 사용자에 내 구글 계정을 추가합니다.</li>
          <li>사용자 인증 정보에서 웹 애플리케이션 유형의 OAuth 클라이언트 ID를 만듭니다.</li>
          <li>승인된 JavaScript 원본에 이 주소를 넣습니다. 끝에 /를 붙이지 않습니다.<br><code>${esc(location.origin)}</code></li>
          <li>승인된 리디렉션 URI에 이 주소를 그대로 넣습니다. 끝의 /까지 같아야 합니다.<br><code>${esc(G.redirectUri())}</code></li>
          <li>만들어진 클라이언트 ID를 위 칸에 붙여 넣어 저장하고, 구글 캘린더 연결을 누릅니다.</li></ol>
          <p class="hint">구글 화면에 400 오류가 뜨면 위 두 주소가 글자 하나까지 같은지, 클라이언트 유형이 웹 애플리케이션인지 확인해 주세요. 콘솔의 메뉴 이름은 구글 개편에 따라 다를 수 있어요. 연결은 구글이 정한 시간(보통 1시간) 동안 유지되고, 끝나면 구글 다시 연결을 한 번 누르면 됩니다.</p></details>` : ""}
      ${ST.gcal ? `${G.ready() ? `<div class="prow"><div><b>새 일정을 저장할 곳</b><span>일정을 만들 때마다 바꿀 수도 있어요.</span></div>${seg("gdefault", [["0", "이 앱"], ["1", "구글 캘린더"]], ST.gcalDefault ? "1" : "0")}</div>` : ""}
        <div class="btnrow"><button class="btn sm ghost" data-act="g-off">연동 끄기</button></div>` : ""}
      <p class="hint">구글 일정은 구글에 그대로 있어요. 이 앱에서 고치거나 지우면 구글 캘린더에도 바로 반영됩니다.</p></section>`;
  }
  function aiPrefs() {
    if (!AI.usable) return '<section class="card"><h2>AI 기능</h2><p class="hint">AI 일정 입력과 AI 일기 도우미는 깃허브 주소로 여는 홈 화면 앱에서 Gemini API 키를 넣어 씁니다.</p></section>';
    const models = Array.isArray(Keys.get("models")) ? Keys.get("models") : [];
    return `<section class="card"><h2>AI 기능</h2>
      <div class="prow"><div><b>Gemini API 키</b><span>AI 일정 입력과 AI 일기 도우미는 키를 넣어야 열립니다.</span></div>${AI.ready() ? '<span class="badge ok">연결됨</span>' : '<span class="badge">키 필요</span>'}</div>
      ${AI.ready() ? `<div class="prow"><div><b>모델</b><span>응답이 빠른 flash 계열을 기본으로 골랐어요.</span></div>
          <select id="ai-model" data-on="ai-model" aria-label="Gemini 모델">${models.map((m) => `<option value="${esc(m)}" ${m === Keys.get("model") ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></div>
        <div class="btnrow"><button class="btn sm ghost danger" data-act="ai-key-clear">키 지우기</button></div>`
      : `<form class="keyform" data-form="gemini-key"><label class="f"><span>API 키</span>
          <input id="key-gemini" data-keep name="key" type="password" autocomplete="off" spellcheck="false" placeholder="Gemini API 키 붙여넣기"></label>
          <button class="btn sm primary" type="submit" ${S.aiBusy ? "disabled" : ""}>${S.aiBusy ? "확인 중…" : "연결 확인"}</button></form>
        ${S.aiErr ? `<p class="errmsg" role="alert">${esc(S.aiErr)}</p>` : ""}`}
      <p class="hint">키는 이 기기에만 저장하고 백업 파일에 넣지 않습니다. AI를 쓰면 입력한 문장, 그날 일정·할 일, 일기 내용이 이 기기에서 Google Gemini로 전송됩니다. 요금과 무료 한도는 키를 발급한 구글 계정 기준입니다.
        <a class="link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio에서 키 발급</a></p></section>`;
  }
  function fxPrefs() {
    const fx = ST.fx || {}, rate = Money.getRate();
    return `<section class="card"><h2>환율</h2>
      <div class="prow"><div><b>${rate ? `1달러 = ${rate.toLocaleString("ko-KR")}원` : "환율 없음"}</b>
        <span>${rate ? (fx.manual ? "직접 입력한 값으로 계산 중" : `${esc(fx.src || "")} ${fx.date ? fx.date + " 기준" : ""}, 6시간마다 새로 받음`) : "달러 금액을 원화로 바꾸려면 환율이 필요해요."}</span></div>
        <div class="btnrow">${fx.manual ? '<button class="btn sm" data-act="fx-auto">자동으로 받기</button>' : `<button class="btn sm" data-act="fx-refresh" ${S.fxBusy ? "disabled" : ""}>${S.fxBusy ? "불러오는 중…" : "지금 불러오기"}</button>`}</div></div>
      <form class="keyform" data-form="fx-manual"><label class="f"><span>직접 입력(1달러당 원)</span>
        <input id="fx-rate" data-keep name="rate" type="text" inputmode="decimal" autocomplete="off" placeholder="예: 1,380"></label><button class="btn sm" type="submit">이 값으로 계산</button></form>
      <p class="hint">자동 환율은 유럽중앙은행 기준값(영업일마다 1번 갱신)이에요. 카드사 청구 환율·수수료와 다를 수 있어서, 실제 청구액에 맞추려면 직접 넣어 주세요.</p></section>`;
  }
  function viewPrefs() {
    const where = Store.backend === "db" ? "Claude 계정의 이 앱 전용 저장소에 저장돼요. 다른 기기에서 열어도 같은 내용이 보입니다."
      : Store.backend === "local-fallback" ? "저장소에 연결하지 못해 지금은 이 브라우저에만 저장하고 있어요. 새로고침하면 다시 연결을 시도합니다."
      : "이 브라우저에만 저장돼요.";
    const canInstall = Desk.install === "available";
    return `<div class="prefs">
      <header class="cal-head"><div class="navs"><h1>설정</h1></div></header>
      <section class="card"><h2>달력</h2>
        <div class="prow"><div><b>한 주의 시작</b><span>캘린더, 다이어리, 미니 달력 위젯에 함께 적용돼요.</span></div>${seg("weekstart", [[0, "일요일"], [1, "월요일"]], ST.weekStart)}</div>
        <div class="prow"><div><b>계절 테마</b><span>자동은 3~5월 봄, 6~8월 여름, 9~11월 가을, 12~2월 겨울이에요.</span></div>${seg("season", [["auto", "자동"], ["spring", "봄"], ["summer", "여름"], ["autumn", "가을"], ["winter", "겨울"]], ST.season, "sm")}</div>
        <p class="hint">공휴일은 2026·2027년 월력요항 기준으로 표시합니다(대체공휴일 포함). 다른 해는 날짜가 고정된 공휴일만 나와요.</p>
      </section>
      ${googlePrefs()}
      ${aiPrefs()}
      ${fxPrefs()}
      <section class="card"><h2>알람</h2>
        <div class="prow"><div><b>알람 소리</b><span>알림이 울릴 때 짧은 벨 소리를 냅니다.</span></div>
          <div class="btnrow"><button class="btn sm" data-act="sound-test">소리 들어보기</button><label class="switch"><input id="pref-sound" type="checkbox" data-on="sound" ${ST.sound ? "checked" : ""} aria-label="알람 소리"><i></i></label></div></div>
        ${Desk.api && Desk.api.tray ? `<div class="prow"><div><b>메뉴 막대에 두기</b><span>맥에서는 창을 닫아도 앱이 남아 알람을 계속 울려요.</span></div>
          <label class="switch"><input id="pref-tray" type="checkbox" data-on="tray" ${ST.tray ? "checked" : ""} aria-label="메뉴 막대에 두기"><i></i></label></div>` : ""}
        ${deskAlarmHtml()}
        <p class="hint">알람은 이 앱이 열려 있는 동안 울립니다.</p>
      </section>
      ${canInstall ? `<section class="card"><h2>컴퓨터 앱으로 설치</h2>
        <div class="prow"><div><b>사계절 다이어리 앱</b><span>따로 뜨는 창과 아이콘으로 쓰고, 데스크톱 알림을 받을 수 있어요.</span></div><button class="btn primary sm" data-act="desk-install">앱으로 설치</button></div></section>` : ""}
      ${STANDALONE && !installed() ? `<section class="card"><h2>홈 화면에 추가</h2>
        ${installEvt ? '<div class="prow"><div><b>앱으로 설치</b><span>홈 화면 아이콘으로 열고 전체 화면으로 씁니다.</span></div><button class="btn primary sm" data-act="pwa-install">설치</button></div>' : ""}
        <p class="hint">아이폰: Safari 아래쪽 공유 버튼 → 홈 화면에 추가. 안드로이드: Chrome 메뉴(⋮) → 홈 화면에 추가 또는 앱 설치.</p></section>` : ""}
      <section class="card"><h2>데이터</h2>
        <div class="prow"><div><b>저장 위치</b><span>${where}</span></div>
          <div class="btnrow"><button class="btn sm" data-act="backup">백업 파일 받기</button>
          <label class="btn sm filebtn"><input id="restore-file" type="file" accept="application/json,.json" data-on="restore">백업 불러오기</label></div></div>
        ${S.restore ? `<div class="prow"><div><b>백업으로 덮어쓸까요?</b><span>${esc(S.restore.label)} 지금 설정과 같은 달의 기록이 백업 내용으로 바뀝니다. 사진은 백업에 들어 있지 않아요.</span></div>
          <div class="btnrow"><button class="btn sm danger" data-act="restore-yes">덮어쓰기</button><button class="btn sm ghost" data-act="restore-no">취소</button></div></div>` : ""}
        <p class="hint">${VERSION}${STANDALONE ? " · 기록은 이 기기에만 있으니 가끔 백업 파일을 받아 두세요." : ""}</p>
      </section></div>`;
  }

  /* ---------- 시트(일정 편집, 배경화면 저장) ---------- */
  function newEvent(date, patch) {
    return Object.assign({
      id: U.uid(), title: "", date, endDate: date, allDay: true, start: "09:00", end: "10:00",
      cat: "normal", amount: null, cur: "KRW", flow: "out", kind: "", grp: null,
      alarm: "", place: "", memo: "", target: ST.gcal && ST.gcalDefault && G.ready() ? "google" : "local"
    }, patch || {});
  }
  function openEvent(ev, isNew) {
    const back = S.sheet && S.sheet.type === "day" ? S.sheet.date : null;
    S.sheet = { type: "event", ev: U.clone(ev), orig: U.clone(ev), isNew, del: false, busy: false, err: null, back };
    renderSheet();
    const el = $("#ev-title");
    if (el && isNew) el.focus();
  }
  function readEventForm() {
    const f = $("#ev-form"), sh = S.sheet;
    if (!f || !sh || sh.type !== "event") return;
    const e = sh.ev, v = (n) => (f.elements[n] ? f.elements[n].value : "");
    e.title = v("title");
    e.allDay = f.elements.allDay.checked;
    e.date = v("date") || e.date;
    e.endDate = v("endDate") || e.date;
    e.start = v("start") || e.start;
    e.end = v("end") || e.end;
    e.alarm = v("alarm");
    const c = f.querySelector('input[name="evcat"]:checked');
    if (c) e.cat = c.value;
    if (e.cat === "money") {
      e.amount = amountOf(v("amount"));
      e.cur = v("cur") === "USD" ? "USD" : "KRW";
      const fl = f.querySelector('input[name="evflow"]:checked');
      e.flow = fl && fl.value === "in" ? "in" : "out";
      e.kind = v("kind") || "";
    } else e.amount = null;
    e.place = v("place");
    e.memo = v("memo");
    if (f.elements.target) e.target = f.elements.target.value;
  }
  function sheetEvent() {
    const sh = S.sheet, e = sh.ev;
    const canG = ST.gcal && G.ready();
    return `<div class="sheet-back" data-act="sheet-back"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <form id="ev-form" data-form="event" class="${e.allDay ? "allday" : ""} cat-${catOf(e)}">
        <header><h2 id="sheet-title">${sh.isNew ? "새 일정" : "일정 수정"}</h2>${e.g ? '<span class="badge g">구글 캘린더</span>' : ""}</header>
        <label class="f"><span>제목</span><input id="ev-title" name="title" type="text" maxlength="200" value="${esc(e.title)}" placeholder="무슨 일정인가요?"></label>
        <label class="check"><input id="ev-allday" name="allDay" type="checkbox" ${e.allDay ? "checked" : ""} data-on="ev-allday"><span>하루 종일</span></label>
        <div class="row2"><label class="f"><span>시작 날짜</span><input id="ev-date" name="date" type="date" value="${e.date}"></label>
          <label class="f timeonly"><span>시작 시간</span><input id="ev-start" name="start" type="time" value="${e.start || "09:00"}"></label></div>
        <div class="row2"><label class="f"><span>끝 날짜</span><input id="ev-enddate" name="endDate" type="date" value="${e.endDate || e.date}"></label>
          <label class="f timeonly"><span>끝 시간</span><input id="ev-end" name="end" type="time" value="${e.end || "10:00"}"></label></div>
        <div class="f"><span>종류</span>${catPills("evcat", catOf(e), false, "ev-cat")}</div>
        ${moneyInputs("ev", e)}
        <label class="f"><span>알림</span><select id="ev-alarm" name="alarm">${ALARM_OPTS.map(([v, l]) =>
          `<option value="${v}" ${String(e.alarm == null ? "" : e.alarm) === v ? "selected" : ""}>${l}</option>`).join("")}</select>
          <small>하루 종일 일정은 오전 9시를 기준으로 알려요.</small></label>
        <label class="f"><span>장소</span><input id="ev-place" name="place" type="text" maxlength="200" value="${esc(e.place || "")}"></label>
        <label class="f"><span>메모</span><textarea id="ev-memo" name="memo" rows="3" maxlength="4000">${esc(e.memo || "")}</textarea></label>
        ${sh.isNew && canG ? `<div class="f"><span>저장할 곳</span><div class="radios">
          <label><input type="radio" name="target" value="local" id="ev-t-local" ${e.target !== "google" ? "checked" : ""}><span>이 앱</span></label>
          <label><input type="radio" name="target" value="google" id="ev-t-google" ${e.target === "google" ? "checked" : ""}><span>구글 캘린더</span></label></div></div>` : ""}
        ${!e.g && e.grp && ST.groups && ST.groups[e.grp] ? '<p class="hint">묶어서 추가한 일정이에요. 삭제할 때 묶음 전체를 한 번에 지울 수 있어요.</p>' : ""}
        ${e.g && e.recurring ? '<p class="hint">반복 일정이에요. 여기서 바꾸면 이 날짜의 일정만 바뀝니다.</p>' : ""}
        ${e.g && e.link ? `<p><a class="link" href="${esc(e.link)}" target="_blank" rel="noopener">구글 캘린더에서 열기</a></p>` : ""}
        ${sh.err ? `<p class="errmsg" role="alert">${esc(sh.err)}</p>` : ""}
        <footer>${sh.isNew ? "" : sh.del
          ? `<button type="button" class="btn danger" data-act="ev-del-yes" ${sh.busy ? "disabled" : ""}>${e.g ? "구글 캘린더에서도 삭제" : !e.g && e.grp && ST.groups && ST.groups[e.grp] ? "이 일정만 삭제" : "정말 삭제"}</button>${!e.g && e.grp && ST.groups && ST.groups[e.grp] ? '<button type="button" class="btn danger ghost" data-act="ev-del-grp">묶음 전체 삭제</button>' : ""}`
          : '<button type="button" class="btn ghost danger" data-act="ev-del">삭제</button>'}
          <span class="sp"></span><button type="button" class="btn ghost" data-act="sheet-close">취소</button>
          <button type="submit" class="btn primary" ${sh.busy ? "disabled" : ""}>${sh.busy ? "저장 중…" : "저장"}</button></footer>
      </form></div></div>`;
  }
  function sheetExport() {
    const sh = S.sheet, b = ST.board;
    const name = { phone: "휴대폰(세로)", desktop: "PC(가로)", square: "정사각" }[b.aspect];
    return `<div class="sheet-back" data-act="sheet-back"><div class="sheet sm" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <header><h2 id="sheet-title">배경화면으로 저장</h2></header>
      <p>지금 홈 화면을 PNG 이미지로 저장합니다. 비율은 <b>${name}</b>이에요. 다른 비율은 홈 화면 꾸미기에서 바꿀 수 있어요.</p>
      <div class="sizes">${Board.SIZES[b.aspect].map(([w, h, l]) =>
        `<button class="btn" data-act="export-go" data-w="${w}" data-h="${h}" ${sh.busy ? "disabled" : ""}>${l}<small>${w}×${h}</small></button>`).join("")}</div>
      <p class="hint">날짜·오늘 일정 위젯은 저장하는 순간의 내용이 그대로 담겨요.</p>
      ${sh.err ? `<p class="errmsg" role="alert">${esc(sh.err)}</p>` : ""}
      ${sh.preview ? `<img class="preview" src="${sh.preview}" alt="저장할 배경화면 미리보기">${sh.manual ? '<p class="hint">저장 창이 뜨지 않으면 이미지를 길게 누르거나 마우스 오른쪽 버튼으로 저장해 주세요.</p>' : ""}` : ""}
      <footer><span class="sp"></span><button class="btn ghost" data-act="sheet-close">닫기</button></footer></div></div>`;
  }
  function sheetDay() {
    const date = S.sheet.date, hol = U.holiday(date);
    return `<div class="sheet-back bottom" data-act="sheet-back"><div class="sheet day" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <header><h2 id="sheet-title">${U.fmtDate(date)}</h2>${hol ? `<span class="holtag">${esc(hol)}</span>` : ""}<span class="sp"></span><button class="x" data-act="sheet-close" aria-label="닫기">×</button></header>
      ${dayBlocks(date)}${diaryBlock(date)}</div></div>`;
  }
  function sheetMenu() {
    return `<div class="sheet-back bottom" data-act="sheet-back"><div class="sheet day" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <header><h2 id="sheet-title">메뉴</h2><span class="sp"></span><button class="x" data-act="sheet-close" aria-label="닫기">×</button></header>
      <div class="mlist">
        <button class="mrow" data-act="menu-today">오늘로 이동</button>
        <button class="mrow" data-act="bulk-open" data-date="${S.sel}">묶어서 일정 추가</button>
        ${AI.usable ? `<button class="mrow" data-act="ai-open" data-date="${U.today()}">AI 일정 입력</button>` : ""}
        <div class="prow"><div><b>한 주의 시작</b></div>${seg("weekstart", [[0, "일요일"], [1, "월요일"]], ST.weekStart)}</div>
        ${G.available() ? `<div class="prow"><div><b>구글 캘린더</b></div><div class="gbox">${gStatusHtml()}</div></div>` : ""}
        <button class="mrow" data-act="tab" data-v="ledger">가계부</button>
        <button class="mrow" data-act="tab" data-v="alarms">알람</button>
        <button class="mrow" data-act="tab" data-v="prefs">설정</button>
      </div></div></div>`;
  }
  function sheetAi() {
    const sh = S.sheet;
    const head = `<div class="sheet-back ${mobile() ? "bottom" : ""}" data-act="sheet-back"><div class="sheet day" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <header><h2 id="sheet-title">AI 일정 입력</h2><span class="sp"></span><button class="x" data-act="sheet-close" aria-label="닫기">×</button></header>`;
    if (!AI.ready()) {
      return `${head}<p>이 기능은 Gemini API 키를 넣어야 쓸 수 있어요. 키는 이 기기에만 저장됩니다.</p>
        <div class="btnrow"><button class="btn primary" data-act="tab" data-v="prefs">설정에서 키 넣기</button></div></div></div>`;
    }
    const items = sh.items;
    const line = (it) => `${CAT[it.cat].name}${it.amount ? " " + Money.fmt(it) : ""} · ${U.fmtShort(it.date)}${it.endDate > it.date ? " ~ " + U.fmtShort(it.endDate) : ""}${it.allDay ? "" : " " + U.fmtTime(it.start) + (it.end ? " – " + U.fmtTime(it.end) : "")}${it.place ? " · " + esc(it.place) : ""}`;
    return `${head}
      <form data-form="ai-run"><label class="f"><span>문장으로 적어 주세요</span>
        <textarea id="ai-text" name="text" rows="3" maxlength="1000" placeholder="예: 다음 주 화요일 오후 3시 교수님 미팅, 금요일까지 논문 제출">${esc(sh.text)}</textarea></label>
        <div class="btnrow"><button class="btn primary" type="submit" ${sh.busy ? "disabled" : ""}>${sh.busy ? "정리하는 중…" : items ? "다시 정리" : "정리하기"}</button>
          <span class="hint">${U.fmtShort(sh.date)} 기준 · 문장이 Google Gemini로 전송돼요</span></div></form>
      ${sh.err ? `<p class="errmsg" role="alert">${esc(sh.err)}</p>` : ""}
      ${!items ? "" : !items.length ? '<p class="empty">문장에서 일정이나 할 일을 찾지 못했어요.</p>'
        : `<ul class="ailist">${items.map((it, i) => `<li><label><input type="checkbox" name="ai-item" value="${i}" id="ai-item-${i}" checked>
            <span class="ai-main"><b>${esc(it.title)}</b><small>${line(it)}</small></span></label></li>`).join("")}</ul>
          <div class="btnrow"><button class="btn primary" data-act="ai-add">고른 항목 추가</button></div>`}
      </div></div>`;
  }
  /* ---------- 묶어서 추가 ---------- */
  function bulkCal(sh) {
    const [y, m] = sh.ym.split("-").map(Number);
    const grid = U.monthGrid(y, m - 1, ST.weekStart);
    const dows = Array.from({ length: 7 }, (_, i) => (ST.weekStart + i) % 7);
    const picked = new Set(sh.dates);
    return `<div class="bnav"><button type="button" class="ibtn" data-act="bulk-month" data-v="-1" aria-label="이전 달">‹</button>
        <b>${y}년 ${m}월</b><button type="button" class="ibtn" data-act="bulk-month" data-v="1" aria-label="다음 달">›</button></div>
      <div class="bcal">${dows.map((dw) => `<button type="button" class="bdow ${dw === 0 ? "sun" : dw === 6 ? "sat" : ""}" data-act="bulk-dow" data-v="${dw}" title="이 달의 ${U.DOW[dw]}요일 모두 고르기">${U.DOW[dw]}</button>`).join("")}
      ${grid.map((d) => {
        if (d.slice(0, 7) !== sh.ym) return '<span class="bd pad" aria-hidden="true"></span>';
        const dw = parse(d).getDay(), hol = U.holiday(d);
        return `<button type="button" class="bd ${picked.has(d) ? "on" : ""} ${dw === 0 || hol ? "sun" : dw === 6 ? "sat" : ""}" data-act="bulk-day" data-date="${d}" aria-pressed="${picked.has(d)}" aria-label="${U.fmtDate(d)}">${parse(d).getDate()}</button>`;
      }).join("")}</div>
      <div class="btnrow"><span class="hint">요일 글자를 누르면 이 달의 그 요일을 모두 고릅니다.</span>${sh.dates.length ? '<button type="button" class="btn sm ghost" data-act="bulk-clear">선택 지우기</button>' : ""}</div>`;
  }
  function bulkTarget(sh) {
    if (!(ST.gcal && G.ready())) return "";
    return `<div class="f"><span>일정을 저장할 곳 <small>(할 일은 이 앱에 저장)</small></span><div class="radios">
      <label><input type="radio" name="btarget" value="local" id="b-t-local" ${sh.target !== "google" ? "checked" : ""}><span>이 앱</span></label>
      <label><input type="radio" name="btarget" value="google" id="b-t-google" ${sh.target === "google" ? "checked" : ""}><span>구글 캘린더</span></label></div></div>`;
  }
  function sheetBulk() {
    const sh = S.sheet;
    const head = `<div class="sheet-back ${mobile() ? "bottom" : ""}" data-act="sheet-back"><div class="sheet day bulk" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <header><h2 id="sheet-title">묶어서 일정 추가</h2><span class="sp"></span><button class="x" data-act="sheet-close" aria-label="닫기">×</button></header>
      ${seg("bulk-mode", [["dates", "같은 일정 여러 날짜"], ["lines", "여러 줄로 입력"]], sh.mode)}`;
    const err = sh.err ? `<p class="errmsg" role="alert">${esc(sh.err)}</p>` : "";
    if (sh.mode === "dates") {
      const n = sh.dates.length;
      return `${head}<form id="bulk-form" data-form="bulk-dates" class="bform cat-${sh.cat} ${sh.allDay ? "allday" : ""}">
        <label class="f"><span>제목</span><input id="b-title" name="title" type="text" maxlength="200" autocomplete="off" value="${esc(sh.title)}" placeholder="예: 아르바이트, 운동, 관리비"></label>
        <div class="f"><span>종류</span>${catPills("bcat", sh.cat, true, "b-cat")}</div>
        ${moneyInputs("b", { amountText: sh.amountText, cur: sh.cur, flow: sh.flow, kind: sh.kind })}
        <label class="check notodo"><input id="b-allday" name="allDay" type="checkbox" ${sh.allDay ? "checked" : ""} data-on="b-allday"><span>하루 종일</span></label>
        <div class="row2 timeonly notodo"><label class="f"><span>시작 시간</span><input id="b-start" name="start" type="time" value="${sh.start}"></label>
          <label class="f"><span>끝 시간</span><input id="b-end" name="end" type="time" value="${sh.end}"></label></div>
        <div class="f"><span>날짜 <b class="count">${n}개 고름</b></span>${bulkCal(sh)}</div>
        ${sh.cat === "todo" ? "" : bulkTarget(sh)}
        ${err}
        <div class="btnrow"><button class="btn primary" type="submit" ${sh.busy || !n ? "disabled" : ""}>${sh.busy ? "추가하는 중…" : n ? `${n}개 날짜에 추가` : "날짜를 골라 주세요"}</button></div>
      </form></div></div>`;
    }
    const items = sh.items;
    const on = items ? items.filter((x) => x.on).length : 0;
    const line = (it) => `${CAT[it.cat].name}${it.amount ? " " + Money.fmt(it) : ""} · ${U.fmtShort(it.date)}${it.hadDate ? "" : " (날짜 없음)"}${it.allDay ? "" : " " + U.fmtTime(it.start) + (it.end ? " – " + U.fmtTime(it.end) : "")}`;
    return `${head}<form id="bulk-form" data-form="bulk-lines" class="bform">
        <label class="f"><span>한 줄에 하나씩 적어 주세요</span>
          <textarea id="b-lines" name="lines" rows="6" maxlength="5000" placeholder="12/3 오후 3시 교수님 미팅&#10;12/5 넷플릭스 13,500원&#10;[중요] 12/10 논문 마감&#10;[할일] 내일 장보기">${esc(sh.text)}</textarea></label>
        <details class="guide"><summary>쓰는 법</summary><ul>
          <li>날짜: 12/3, 12월 3일, 3일, 내일, 다음 주 화요일</li>
          <li>시간: 오후 3시, 15:30, 15:00~16:00</li>
          <li>종류: 줄 앞에 [중요] [할일] [금액]. 끝에 ○○원이 있으면 금액으로 넣어요.</li>
          <li>날짜가 없는 줄은 ${U.fmtShort(sh.date)}에 들어가요.</li></ul></details>
        <div class="btnrow"><button class="btn" type="submit">미리 보기</button></div></form>
      ${err}
      ${!items ? "" : !items.length ? '<p class="empty">읽을 수 있는 줄이 없어요. 쓰는 법을 확인해 주세요.</p>'
        : `<ul class="ailist">${items.map((it, i) => `<li><label><input type="checkbox" name="b-item" value="${i}" id="b-item-${i}" ${it.on ? "checked" : ""}>
            <span class="ai-main"><b><i class="dot" style="--c:${CAT[it.cat].bar}"></i>${esc(it.title)}</b><small>${line(it)}</small></span></label></li>`).join("")}</ul>
          ${items.some((x) => x.cat !== "todo") ? bulkTarget(sh) : ""}
          <div class="btnrow"><button class="btn primary" data-act="bulk-add-lines" ${sh.busy ? "disabled" : ""}>${sh.busy ? "추가하는 중…" : `고른 ${on}개 추가`}</button></div>`}
      </div></div>`;
  }
  function readAnySheet() {
    const t = S.sheet && S.sheet.type;
    if (t === "event") readEventForm();
    else if (t === "bulk") readBulkForm();
    else if (t === "ledger") readLedgerForm();
  }
  function readBulkForm() {
    const sh = S.sheet, f = $("#bulk-form");
    if (!sh || sh.type !== "bulk" || !f) return;
    const v = (n) => (f.elements[n] ? f.elements[n].value : null);
    if (sh.mode === "dates") {
      sh.title = v("title");
      const c = f.querySelector('input[name="bcat"]:checked');
      if (c) sh.cat = c.value;
      sh.amountText = v("amount") || "";
      sh.cur = v("cur") === "USD" ? "USD" : "KRW";
      const fl = f.querySelector('input[name="bflow"]:checked');
      if (fl) sh.flow = fl.value;
      sh.kind = v("kind") || "";
      if (f.elements.allDay) sh.allDay = f.elements.allDay.checked;
      sh.start = v("start") || sh.start;
      sh.end = v("end") || sh.end;
    } else {
      sh.text = v("lines");
      if (sh.items) $$('input[name="b-item"]').forEach((x) => { const it = sh.items[Number(x.value)]; if (it) it.on = x.checked; });
    }
    const t = $('input[name="btarget"]:checked');
    if (t) sh.target = t.value;
  }
  /** 여러 항목을 한 묶음으로 추가한다. 이 앱에 넣은 항목이 2개 이상이면 묶음으로 기억해 한 번에 지울 수 있다 */
  async function addBatch(items, target) {
    if (!(await ensure(Array.from(new Set(items.map((it) => monthKey(it.date))))))) return null;
    const toG = target === "google" && ST.gcal && G.ready();
    const local = items.filter((it) => it.cat === "todo" || !toG), remote = items.filter((it) => it.cat !== "todo" && toG);
    const grp = local.length > 1 ? "g" + U.uid() : null;
    const evOf = (it) => newEvent(it.date, {
      title: it.title, cat: it.cat, amount: it.cat === "money" ? it.amount : null, cur: it.cur || "KRW",
      flow: it.flow || Money.guessFlow(it.title), kind: it.kind || "", endDate: it.endDate || it.date,
      allDay: !!it.allDay, start: it.start || "09:00", end: it.end || (it.start ? U.addMinutes(it.start, 60) : "10:00"),
      place: it.place || "", grp, target: "local"
    });
    if (grp) { ST.groups = ST.groups || {}; ST.groups[grp] = { title: local[0].title, months: Array.from(new Set(local.map((it) => monthKey(it.date)))) }; Store.saveSettings(); }
    local.forEach((it) => {
      if (it.cat === "todo") {
        const id = U.uid();
        mdata(monthKey(it.date)).todos[id] = { id, title: it.title, date: it.date, done: false, grp };
        Store.saveMonth(monthKey(it.date));
      } else saveLocalEvent(evOf(it), null);
    });
    let gOk = 0, gErr = null;
    for (const it of remote) {
      try {
        const ev = evOf(it);
        const gid = await G.create(ev);
        if (gid) setGmeta(it.date, gid, Object.assign({}, ev, { alarm: "" }));
        gOk++;
      } catch (e) { gErr = e; break; }
    }
    if (remote.length) { S.gRange = ""; loadG(true); }
    return { local: local.length, gOk, gTotal: remote.length, gErr };
  }
  function batchMessage(r) {
    if (!r.gTotal) return `${r.local}개를 추가했어요.`;
    if (!r.gErr) return `${r.local ? r.local + "개는 이 앱에, " : ""}${r.gOk}개는 구글 캘린더에 추가했어요.`;
    return `구글 캘린더에 ${r.gTotal}개 중 ${r.gOk}개만 저장했어요. ${G.ambiguous(r.gErr) ? "나머지는 반영 여부를 확인하지 못했으니 새로고침해 확인해 주세요." : G.message(r.gErr)}`;
  }
  async function finishBatch(items, target) {
    const sh = S.sheet;
    sh.busy = true;
    sh.err = null;
    renderSheet();
    const r = await addBatch(items, target);
    if (!r) { sh.busy = false; renderSheet(); return; }
    if (r.gErr) {
      sh.busy = false;
      sh.err = batchMessage(r);
      renderSheet();
      dataChanged();
      return;
    }
    S.sheet = null;
    renderSheet();
    toast(batchMessage(r), 4200);
    load();
  }

  const SHEETS = { event: sheetEvent, export: sheetExport, day: sheetDay, menu: sheetMenu, ai: sheetAi, bulk: sheetBulk, ledger: sheetLedger };
  const liveSheet = () => S.sheet && (S.sheet.type === "day" || S.sheet.type === "menu");
  function renderSheet() {
    const root = $("#sheet-root");
    if (!S.sheet) { root.innerHTML = ""; return; }
    root.innerHTML = SHEETS[S.sheet.type]();
  }
  function closeSheet() {
    const sh = S.sheet;
    if (sh && sh.preview) URL.revokeObjectURL(sh.preview);
    S.sheet = sh && sh.type === "event" && sh.back && mobile() && S.tab === "calendar" ? { type: "day", date: sh.back } : null;
    renderSheet();
  }

  function saveLocalEvent(e, orig) {
    const cat = catOf(e);
    const rec = Object.assign({ id: e.id, title: e.title, date: e.date, endDate: e.endDate, allDay: !!e.allDay, start: e.start, end: e.end, cat, amount: null, grp: e.grp || null, alarm: e.alarm, place: e.place, memo: e.memo },
      cat === "money" ? moneyFields(e) : {});
    const mk = monthKey(e.date);
    const reg = rec.grp && ST.groups && ST.groups[rec.grp];
    if (reg && !reg.months.includes(mk)) { reg.months.push(mk); Store.saveSettings(); }
    if (orig && monthKey(orig.date) !== mk) {
      const om = mdata(monthKey(orig.date));
      if (om) { delete om.events[e.id]; Store.saveMonth(monthKey(orig.date)); }
    }
    mdata(mk).events[e.id] = rec;
    Store.saveMonth(mk);
  }
  async function submitEvent() {
    const sh = S.sheet;
    if (!sh || sh.busy) return;
    readEventForm();
    const e = sh.ev;
    e.title = e.title.trim();
    if (!e.title) { sh.err = "제목을 적어 주세요."; renderSheet(); $("#ev-title").focus(); return; }
    if (!e.endDate || e.endDate < e.date) e.endDate = e.date;
    if (!e.allDay && (!e.end || (e.endDate === e.date && e.end <= e.start))) e.end = U.addMinutes(e.start, 60);
    if (!(await ensure([monthKey(e.date)]))) return;
    const toGoogle = e.g || (sh.isNew && e.target === "google");
    if (!toGoogle) {
      saveLocalEvent(e, sh.isNew ? null : sh.orig);
      afterEventSaved(e, "일정을 저장했어요.");
      return;
    }
    sh.busy = true;
    sh.err = null;
    renderSheet();
    try {
      let gid = e.gid;
      if (sh.isNew) gid = await G.create(e);
      else await G.update(e, sh.orig);
      S.gRange = "";
      await loadG(true);
      if (!gid) {
        const hit = G.eventsOn(e.date).find((x) => x.title === e.title && x.allDay === !!e.allDay && (e.allDay || x.start === e.start));
        gid = hit && hit.gid;
      }
      if (gid) setGmeta(e.date, gid, Object.assign({}, e, { cat: catOf(e) }), sh.isNew ? null : sh.orig.date);
      afterEventSaved(e, sh.isNew ? "구글 캘린더에 저장했어요." : "구글 캘린더 일정을 고쳤어요.");
    } catch (err) {
      sh.busy = false;
      sh.err = G.ambiguous(err) ? "구글 캘린더에 반영됐는지 확인하지 못했어요. 새로고침으로 확인한 뒤 다시 시도해 주세요." : G.message(err);
      renderSheet();
    }
  }
  function afterEventSaved(e, msg) {
    if (S.sheet && S.sheet.back) S.sheet.back = e.date;
    closeSheet();
    if (S.tab === "calendar") { S.sel = e.date; S.ym = e.date.slice(0, 7); }
    toast(msg);
    load();
  }
  async function deleteEvent() {
    const sh = S.sheet, e = sh.orig;
    if (!e.g) {
      const m = mdata(monthKey(e.date));
      if (m) { delete m.events[e.id]; Store.saveMonth(monthKey(e.date)); }
      closeSheet();
      toast("일정을 지웠어요.");
      dataChanged();
      return;
    }
    readEventForm();
    sh.busy = true;
    sh.err = null;
    renderSheet();
    try {
      await G.remove(e.gid);
      const m = mdata(monthKey(e.date));
      if (m && m.gmeta[e.gid]) { delete m.gmeta[e.gid]; Store.saveMonth(monthKey(e.date)); }
      closeSheet();
      toast("구글 캘린더에서 일정을 지웠어요.");
      S.gRange = "";
      dataChanged();
      loadG(true);
    } catch (err) {
      sh.busy = false;
      sh.err = G.ambiguous(err) ? "구글 캘린더에서 지워졌는지 확인하지 못했어요. 새로고침으로 확인해 주세요." : G.message(err);
      renderSheet();
    }
  }
  async function exportBoard(W, H) {
    const sh = S.sheet;
    sh.busy = true;
    sh.err = null;
    renderSheet();
    try {
      const refs = ST.board.widgets.filter((w) => w.type === "photo" && w.src).map((w) => w.src);
      if (ST.board.bg.type === "photo" && ST.board.bg.photo) refs.push(ST.board.bg.photo);
      await Promise.all(refs.map((r) => Img.whenLoaded(r)));
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      Board.render(cv.getContext("2d"), W, H, ST.board, boardEnv(4.2));
      const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
      if (!blob) throw new Error("blob");
      if (sh.preview) URL.revokeObjectURL(sh.preview);
      sh.preview = URL.createObjectURL(blob);
      let dl = null;
      try { dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null; } catch (e) { dl = null; }
      if (!dl) {
        sh.manual = true;
        if (STANDALONE) await saveBlob(blob, `sagyejeol-wallpaper-${U.today()}-${W}x${H}.png`);
      } else {
        try {
          await dl.save({ filename: `사계절-배경화면-${U.today()}-${W}x${H}.png`, data: blob });
          toast("배경화면 이미지를 저장했어요.");
        } catch (e) {
          if (e && e.code === "declined") { /* 저장을 취소함 */ }
          else if (e && e.code === "rate_limited") sh.err = "저장 창이 이미 열려 있어요. 잠시 뒤 다시 눌러 주세요.";
          else sh.manual = true;
        }
      }
    } catch (e) {
      sh.err = "이미지를 만들지 못했어요. 사진 위젯을 줄이고 다시 시도해 주세요.";
    }
    if (S.sheet === sh) { sh.busy = false; renderSheet(); }
  }

  /* ---------- 알람 엔진 ---------- */
  let actx = null;
  function unlockAudio() {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume().catch(() => {});
    } catch (e) { actx = null; }
  }
  function chime(force) {
    if (!actx || (!ST.sound && !force)) return;
    try {
      const t0 = actx.currentTime + 0.02;
      [880, 1174.7, 1318.5, 1760].forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.17);
        g.gain.exponentialRampToValueAtTime(0.22, t0 + i * 0.17 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.17 + 0.5);
        o.connect(g).connect(actx.destination);
        o.start(t0 + i * 0.17);
        o.stop(t0 + i * 0.17 + 0.55);
      });
    } catch (e) { /* 소리를 낼 수 없으면 화면 알림만 보여 준다 */ }
  }
  let lastCheck = Date.now(), lastDay = U.today(), ringTimer = 0;
  async function alarmTick() {
    const now = Date.now();
    const from = Math.max(lastCheck, now - 10 * 60000);
    lastCheck = now;
    const t = U.today();
    await ensure(Array.from(new Set([monthKey(addDays(t, -1)), monthKey(t), monthKey(addDays(t, 3))])), true);
    if (t !== lastDay) { lastDay = t; dataChanged(); }
    const due = collectTriggers(addDays(t, -1), 4).filter((x) => x.at.getTime() > from && x.at.getTime() <= now);
    S.snooze = S.snooze.filter((x) => x.at.getTime() > now);
    if (due.length) fire(due);
    if (S.tab === "home" && !animated()) requestRender();
  }
  function fire(list) {
    const keys = new Set(S.ringing.map((x) => x.key));
    list.forEach((x) => { if (!keys.has(x.key)) S.ringing.push(x); });
    let changed = false;
    list.forEach((x) => {
      if (!x.once) return;
      const a = ST.alarms.find((q) => q.id === x.alarmId);
      if (a && a.on) { a.on = false; changed = true; }
    });
    if (changed) Store.saveSettings();
    if (S.tab === "alarms") render();
    renderRing();
    chime();
    clearInterval(ringTimer);
    let n = 0;
    ringTimer = setInterval(() => { if (!S.ringing.length || ++n > 4) clearInterval(ringTimer); else chime(); }, 4000);
    Desk.notify(list.map((x) => `${x.title} · ${x.sub}`).join("\n"));
    try { document.title = "⏰ " + list[0].title; } catch (e) { /* 제목을 바꿀 수 없어도 알림은 뜬다 */ }
  }
  function renderRing() {
    const root = $("#ring-root");
    if (!S.ringing.length) { root.innerHTML = ""; document.title = "사계절 다이어리"; return; }
    root.innerHTML = `<div class="sheet-back ring-back"><div class="ring" role="alertdialog" aria-modal="true" aria-labelledby="ring-t">
      <canvas id="ring-mascot" width="220" height="220" aria-hidden="true"></canvas>
      <p class="ring-k">알림</p>
      ${S.ringing.map((x, i) => `<${i ? "p" : "h2"} class="ring-t" ${i ? "" : 'id="ring-t"'}>${esc(x.title)}</${i ? "p" : "h2"}><p class="ring-s">${esc(x.sub)}</p>`).join("")}
      <div class="btnrow center"><button class="btn" data-act="ring-snooze">5분 뒤 다시</button><button class="btn primary" data-act="ring-ok" id="ring-ok">확인</button></div></div></div>`;
    const cv = $("#ring-mascot");
    Scene.drawMascot(cv.getContext("2d"), 110, 108, 200, season());
    $("#ring-ok").focus();
  }

  /* ---------- 데스크톱 앱(설치했을 때만) ---------- */
  const Desk = {
    api: null, install: null, perm: {},
    async init() {
      try { this.api = window.claude && window.claude.use ? await window.claude.use("desktop") : null; } catch (e) { this.api = null; }
      if (!this.api) return;
      try { this.install = this.api.install ? await this.api.install.state() : null; } catch (e) { this.install = null; }
      if (this.api.app && this.api.app.dock) this.api.app.dock.setIcon(appIcon()).catch(() => {});
      await this.refresh();
      if (ST.tray && this.perm["menu-bar"] === "granted") this.tray(true);
      if (S.tab === "prefs" || S.tab === "alarms") render();
    },
    async refresh() {
      try { this.perm = this.api.permissions ? await this.api.permissions.state() : {}; } catch (e) { this.perm = {}; }
    },
    notify(body) {
      if (!this.api || !this.api.notification || this.perm.notifications !== "granted") return;
      this.api.notification.show({ body: String(body).slice(0, 300) }).catch(() => {});
    },
    async tray(on) {
      if (!this.api || !this.api.tray) return false;
      try {
        if (!on) { await this.api.tray.remove(); return true; }
        await this.api.tray.set({
          icon: trayIcon(), toolTip: "사계절 다이어리",
          menu: [{ label: "사계절 다이어리 열기", click: () => { this.api.window.show().catch(() => {}); } }]
        });
        return true;
      } catch (e) {
        return false;
      }
    }
  };
  function appIcon() {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 256;
    const c = cv.getContext("2d");
    const s = season();
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, Scene.PAL[s].sky[0]);
    g.addColorStop(1, Scene.PAL[s].sky[1]);
    c.beginPath();
    c.moveTo(56, 0); c.arcTo(256, 0, 256, 256, 56); c.arcTo(256, 256, 0, 256, 56); c.arcTo(0, 256, 0, 0, 56); c.arcTo(0, 0, 256, 0, 56);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    Scene.drawMascot(c, 128, 132, 210, s);
    return cv.toDataURL("image/png");
  }
  function trayIcon() {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 36;
    const c = cv.getContext("2d");
    c.strokeStyle = "#000";
    c.fillStyle = "#000";
    c.lineWidth = 3;
    c.strokeRect(6, 8, 24, 22);
    c.fillRect(6, 8, 24, 7);
    c.fillRect(11, 4, 3, 7);
    c.fillRect(22, 4, 3, 7);
    c.fillRect(12, 20, 4, 4);
    c.fillRect(20, 20, 4, 4);
    return cv.toDataURL("image/png");
  }

  /* ---------- 화면 전환과 렌더 ---------- */
  const VIEWS = { home: viewHome, calendar: viewCalendar, diary: viewDiary, ledger: viewLedger, alarms: viewAlarms, prefs: viewPrefs };
  function applySeason() {
    document.documentElement.dataset.season = season();
  }
  function navHtml() {
    return TABS.map(([k, l]) => `<button class="nav-b ${k === S.tab ? "on" : ""} ${k === "alarms" || k === "prefs" ? "more" : ""}" data-act="tab" data-v="${k}" aria-label="${l}" aria-current="${k === S.tab ? "page" : "false"}">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg><span>${l}</span></button>`).join("");
  }
  function saveChip(s) {
    const el = $("#save-chip");
    if (!el) return;
    const local = Store.backend !== "db";
    el.className = "chipstat " + s;
    el.textContent = s === "saving" ? "저장 중…" : s === "error" ? "저장 실패" : local ? "이 기기에 저장됨" : "저장됨";
    el.title = s === "error" ? "저장하지 못했어요. 내용을 한 번 더 고치면 다시 저장을 시도합니다." : "";
    if (s === "error" && S.lastStatus !== "error") toast("저장하지 못했어요. 인터넷 연결을 확인하고 내용을 한 번 더 고쳐 주세요.", 5000);
    S.lastStatus = s;
    const ds = $("#diary-saved");
    if (ds) ds.textContent = s === "saving" ? "저장 중…" : s === "error" ? "저장하지 못했어요" : "저장됨";
  }
  function keepSnap() {
    const a = document.activeElement;
    return $$("[data-keep]").filter((el) => el.id).map((el) => ({
      id: el.id, value: el.value, focus: el === a, s: el === a ? el.selectionStart : null, e: el === a ? el.selectionEnd : null
    }));
  }
  function keepRestore(list) {
    list.forEach((k) => {
      const el = document.getElementById(k.id);
      if (!el) return;
      el.value = k.value;
      if (k.focus) {
        el.focus();
        try { el.setSelectionRange(k.s, k.e); } catch (e) { /* 선택 범위를 지원하지 않는 입력 */ }
      }
    });
  }
  function render() {
    if (!ST) return;
    applySeason();
    $("#nav-items").innerHTML = navHtml();
    const view = $("#view");
    const keep = S.keepSkip ? [] : keepSnap();
    S.keepSkip = false;
    if (S.tab === "home" && $("#board", view)) {
      $(".home", view).classList.toggle("is-edit", S.edit);
      $("#board-tools").innerHTML = boardTools();
      $("#side").innerHTML = S.edit ? editPanel() : todayPanel();
      $("#mhead-t").textContent = todayTitle();
    } else {
      const top = S.shown === S.tab ? view.scrollTop : 0;
      view.innerHTML = VIEWS[S.tab]();
      if (S.tab === "home") fitBoard();
      view.scrollTop = top;
      S.shown = S.tab;
    }
    if (liveSheet()) renderSheet();
    keepRestore(keep);
    if (S.tab === "home") requestRender();
  }
  async function load() {
    const t = U.today();
    const keys = new Set([monthKey(addDays(t, -1)), monthKey(t), monthKey(addDays(t, 9)), shiftMonth(monthKey(t), -1)]);
    if (S.tab === "calendar") [shiftMonth(S.ym, -1), S.ym, shiftMonth(S.ym, 1), monthKey(S.sel)].forEach((k) => keys.add(k));
    if (S.tab === "ledger") [shiftMonth(S.lym, -1), S.lym, monthKey(addDays(t, 31))].forEach((k) => keys.add(k));
    if (S.tab === "diary") {
      const ws = U.weekStartOf(S.diaryDate, ST.weekStart);
      [monthKey(S.diaryDate), monthKey(ws), monthKey(addDays(ws, 6))].forEach((k) => keys.add(k));
    }
    await ensure(Array.from(keys));
    dataVer++;
    render();
    if (S.tab !== "diary" && S.tab !== "prefs") loadG(false);
  }
  function go(tab, fresh) {
    if (S.tab !== tab || fresh) S.keepSkip = true;
    S.tab = tab;
    if (tab !== "home") { S.edit = false; S.selW = null; }
    if (liveSheet() || (S.sheet && ["ai", "bulk", "ledger"].includes(S.sheet.type))) { S.sheet = null; renderSheet(); }
    if (location.hash.slice(1) !== tab) { try { location.hash = tab; } catch (e) { /* 주소를 바꿀 수 없어도 화면은 바뀐다 */ } }
    load();
  }

  /* ---------- 동작 ---------- */
  const SEG = {
    quick(v) {
      S.quickType = CAT[v] ? v : "normal";
      if (liveSheet()) renderSheet();
      render();
      const q = $("#quick-input");
      if (q) q.focus();
    },
    "bulk-mode"(v) { readBulkForm(); S.sheet.mode = v; S.sheet.err = null; renderSheet(); },
    weekstart(v) { ST.weekStart = Number(v) ? 1 : 0; Store.saveSettings(); S.gRange = ""; load(); },
    season(v) { ST.season = v; Store.saveSettings(); render(); },
    gdefault(v) { ST.gcalDefault = v === "1"; Store.saveSettings(); render(); },
    aspect(v) {
      ST.board.aspect = v;
      Store.saveSettings();
      render();
      fitBoard();
    },
    bgtype(v) { ST.board.bg.type = v; Store.saveSettings(); render(); },
    bgseason(v) { ST.board.bg.season = v; Store.saveSettings(); render(); },
    "w-shape"(v) { const w = selW(); if (w) { w.shape = v; Store.saveSettings(); render(); } },
    "w-tone"(v) { const w = selW(); if (w) { w.tone = v; Store.saveSettings(); render(); } },
    "alarm-mode"(v) { S.alarmMode = v; render(); }
  };
  const selW = () => ST.board.widgets.find((x) => x.id === S.selW) || null;

  const ACT = {
    tab(el) { go(el.dataset.v); },
    seg(el) { const f = SEG[el.dataset.name]; if (f) f(el.dataset.v); },
    pick(el) {
      S.sel = el.dataset.date;
      if (mobile()) S.sheet = { type: "day", date: S.sel };
      if (S.sel.slice(0, 7) !== S.ym) { S.ym = S.sel.slice(0, 7); renderSheet(); load(); } else render();
    },
    "menu-open"() { S.sheet = { type: "menu" }; renderSheet(); },
    "menu-today"() { S.ym = U.today().slice(0, 7); S.sel = U.today(); go("calendar", true); },
    month(el) { S.ym = shiftMonth(S.ym, Number(el.dataset.v)); S.sel = S.ym === U.today().slice(0, 7) ? U.today() : S.ym + "-01"; load(); },
    "month-today"() { S.ym = U.today().slice(0, 7); S.sel = U.today(); load(); },
    "ev-new"(el) { openEvent(newEvent(el.dataset.date), true); },
    "ev-open"(el) {
      const e = eventsOn(el.dataset.date).find((x) => x.id === el.dataset.id);
      if (e) openEvent(e, false);
    },
    lmonth(el) { S.lym = shiftMonth(S.lym, Number(el.dataset.v)); S.gRange = ""; load(); },
    "led-new"() {
      const t = U.today();
      S.sheet = { type: "ledger", date: S.lym === t.slice(0, 7) ? t : `${S.lym}-01`, title: "", amountText: "", cur: "KRW", flow: "out", kind: "", err: null };
      renderSheet();
      const el = $("#led-title");
      if (el) el.focus();
    },
    async "led-csv"() {
      const ok = await offerFile(new Blob([ledgerCsv()], { type: "text/csv" }), `sagyejeol-ledger-${S.lym}.csv`);
      if (!ok) toast("CSV 파일을 저장하지 못했어요.");
    },
    "fx-refresh"() { refreshFx(true); },
    "fx-auto"() { ST.fx = Object.assign({}, ST.fx || {}, { manual: false, at: 0 }); Store.saveSettings(); refreshFx(true); },
    "cat-filter"(el) { S.hide[el.dataset.v] = !S.hide[el.dataset.v]; render(); },
    "bulk-open"(el) {
      const date = el.dataset.date || S.sel || U.today();
      S.sheet = {
        type: "bulk", mode: "dates", date, ym: date.slice(0, 7), dates: [date], title: "", cat: "normal", amountText: "", cur: "KRW", flow: "out", kind: "",
        allDay: true, start: "09:00", end: "10:00", target: ST.gcal && ST.gcalDefault && G.ready() ? "google" : "local",
        text: "", items: null, busy: false, err: null
      };
      renderSheet();
    },
    "bulk-day"(el) {
      readBulkForm();
      const sh = S.sheet, d = el.dataset.date;
      sh.dates = sh.dates.includes(d) ? sh.dates.filter((x) => x !== d) : sh.dates.concat([d]).sort();
      renderSheet();
    },
    "bulk-month"(el) { readBulkForm(); S.sheet.ym = shiftMonth(S.sheet.ym, Number(el.dataset.v)); renderSheet(); },
    "bulk-dow"(el) {
      readBulkForm();
      const sh = S.sheet, dw = Number(el.dataset.v);
      const [y, m] = sh.ym.split("-").map(Number);
      const days = [];
      for (let i = 1; i <= new Date(y, m, 0).getDate(); i++) {
        const d = `${sh.ym}-${U.pad(i)}`;
        if (parse(d).getDay() === dw) days.push(d);
      }
      const all = days.every((d) => sh.dates.includes(d));
      sh.dates = all ? sh.dates.filter((d) => !days.includes(d)) : Array.from(new Set(sh.dates.concat(days))).sort();
      renderSheet();
    },
    "bulk-clear"() { readBulkForm(); S.sheet.dates = []; renderSheet(); },
    "bulk-add-lines"() {
      readBulkForm();
      const sh = S.sheet;
      if (!sh || !sh.items || sh.busy) return;
      const picked = sh.items.filter((x) => x.on);
      if (!picked.length) { sh.err = "추가할 줄을 골라 주세요."; renderSheet(); return; }
      finishBatch(picked, sh.target);
    },
    async "ev-del-grp"() {
      const sh = S.sheet, grp = sh.orig.grp, reg = ST.groups && ST.groups[grp];
      if (!reg) return;
      if (!(await ensure(reg.months))) return;
      let n = 0;
      reg.months.forEach((k) => {
        const m = mdata(k);
        if (!m) return;
        for (const id in m.events) if (m.events[id].grp === grp) { delete m.events[id]; n++; }
        for (const id in m.todos) if (m.todos[id].grp === grp) { delete m.todos[id]; n++; }
        Store.saveMonth(k);
      });
      delete ST.groups[grp];
      Store.saveSettings();
      closeSheet();
      toast(`묶음 ${n}개를 지웠어요.`);
      dataChanged();
    },
    "ev-del"() { readEventForm(); S.sheet.del = true; renderSheet(); },
    "ev-del-yes"() { deleteEvent(); },
    "sheet-close"() { closeSheet(); },
    "sheet-back"(el, e) { if (e.target === el && !(S.sheet && S.sheet.busy)) closeSheet(); },
    "todo-del"(el) {
      const m = mdata(monthKey(el.dataset.date));
      if (m) { delete m.todos[el.dataset.id]; Store.saveMonth(monthKey(el.dataset.date)); dataChanged(); }
    },
    "diary-go"(el) { S.diaryDate = el.dataset.date; S.aiDiary = null; go("diary", true); },
    "diary-week"(el) { S.diaryDate = addDays(S.diaryDate, Number(el.dataset.v)); S.aiDiary = null; go("diary", true); },
    "ai-open"(el) {
      S.sheet = { type: "ai", date: el.dataset.date || U.today(), text: "", busy: false, err: null, items: null };
      renderSheet();
      const t = $("#ai-text");
      if (t) t.focus();
    },
    async "ai-add"() {
      const sh = S.sheet;
      if (!sh || sh.type !== "ai" || !sh.items || sh.busy) return;
      const picked = $$('input[name="ai-item"]:checked').map((x) => sh.items[Number(x.value)]).filter(Boolean);
      if (!picked.length) { toast("추가할 항목을 골라 주세요."); return; }
      finishBatch(picked, "local");
    },
    async "ai-diary"(el) {
      const kind = el.dataset.v, date = S.diaryDate;
      if (!AI.ready()) { S.aiDiary = { needKey: true }; render(); return; }
      const label = (list, k) => (list.find((x) => x[0] === k) || [])[2] || "";
      let job;
      if (kind === "draft") {
        const cur = diaryOn(date) || {};
        const ta = $("#diary-text");
        const ctx = {
          date: U.fmtDate(date, true),
          events: eventsOn(date).slice(0, 20).map((e) => `${e.title}(${timeLabel(e)})`),
          todos: todosOn(date).slice(0, 20).map((t) => `${t.title}(${t.done ? "완료" : "미완료"})`),
          mood: label(MOODS, cur.mood), weather: label(WEATHERS, cur.weather),
          notes: (ta ? ta.value : cur.text || "").trim().slice(0, 2000)
        };
        if (!ctx.events.length && !ctx.todos.length && !ctx.mood && !ctx.notes) {
          S.aiDiary = { err: "초안을 쓸 기록이 없어요. 일정, 할 일, 기분 중 하나를 먼저 남겨 주세요." };
          render();
          return;
        }
        job = () => AI.diaryDraft(ctx);
      } else {
        const ws = U.weekStartOf(date, ST.weekStart);
        const entries = [];
        for (let i = 0; i < 7; i++) {
          const d = addDays(ws, i), x = diaryOn(d);
          if (x && (x.text || x.mood)) entries.push(`${U.fmtDate(d)}: ${x.mood ? "[기분 " + label(MOODS, x.mood) + "] " : ""}${(x.text || "").slice(0, 1500)}`);
        }
        if (!entries.length) { S.aiDiary = { err: "이번 주에 쓴 일기가 없어요." }; render(); return; }
        job = () => AI.weekSummary(entries);
      }
      const a = S.aiDiary = { kind, busy: true };
      render();
      try { a.text = await job(); } catch (e) { a.err = AI.message(e); }
      a.busy = false;
      if (S.aiDiary === a && S.tab === "diary") render();
    },
    "ai-diary-insert"() {
      const a = S.aiDiary;
      if (!a || !a.text) return;
      const ta = $("#diary-text");
      const cur = (ta ? ta.value : "").trimEnd();
      setDiary(S.diaryDate, { text: (cur ? cur + "\n\n" : "") + a.text });
      S.aiDiary = null;
      S.keepSkip = true;
      render();
    },
    "ai-diary-close"() { S.aiDiary = null; render(); },
    "ai-key-clear"() { AI.clear(); S.aiErr = null; render(); toast("Gemini API 키를 지웠어요."); },
    "diary-mood"(el) { const cur = diaryOn(S.diaryDate) || {}; setDiary(S.diaryDate, { mood: cur.mood === el.dataset.v ? "" : el.dataset.v }); render(); },
    "diary-weather"(el) { const cur = diaryOn(S.diaryDate) || {}; setDiary(S.diaryDate, { weather: cur.weather === el.dataset.v ? "" : el.dataset.v }); render(); },
    "diary-photo-del"() {
      const cur = diaryOn(S.diaryDate);
      if (cur && cur.photo) { Img.remove(cur.photo); setDiary(S.diaryDate, { photo: "" }); render(); }
    },
    "alarm-del"(el) { ST.alarms = ST.alarms.filter((a) => a.id !== el.dataset.id); Store.settings.alarms = ST.alarms; Store.saveSettings(); render(); },
    "g-connect"() {
      if (G.isRest()) {
        if (!G.clientId()) {
          toast("먼저 설정에서 구글 OAuth 클라이언트 ID를 넣어 주세요.", 5000);
          if (S.tab !== "prefs") go("prefs");
          return;
        }
        Store.flushAll();
        G.signIn();
        return;
      }
      ST.gcal = true;
      Store.saveSettings();
      S.gRange = "";
      render();
      loadG(true);
    },
    "g-refresh"() { S.gRange = ""; loadG(true); },
    "g-off"() { if (G.isRest()) G.signOut(); ST.gcal = false; ST.gcalDefault = false; S.gErr = null; Store.saveSettings(); dataChanged(); },
    "edit-start"() { S.edit = true; S.selW = null; S.confirmReset = false; render(); },
    "edit-done"() { S.edit = false; S.selW = null; S.confirmReset = false; render(); },
    "export-open"() { S.sheet = { type: "export", busy: false, err: null, preview: null, manual: false }; renderSheet(); },
    "export-go"(el) { exportBoard(Number(el.dataset.w), Number(el.dataset.h)); },
    "bg-swatch"(el) { ST.board.bg.color = el.dataset.v; Store.saveSettings(); render(); },
    "add-w"(el) {
      if (ST.board.widgets.length >= 14) { toast("위젯은 14개까지 올릴 수 있어요."); return; }
      const type = el.dataset.t;
      const wd = { id: U.uid(), type, x: 0.5, y: 0.5, w: WSIZE[type], rot: 0 };
      if (type === "text") { wd.text = "오늘도 한 걸음"; wd.tone = "card"; }
      ST.board.widgets.push(wd);
      S.selW = wd.id;
      Store.saveSettings();
      render();
    },
    "w-front"() {
      const w = selW();
      if (!w) return;
      ST.board.widgets = ST.board.widgets.filter((x) => x !== w).concat([w]);
      Store.saveSettings();
      requestRender();
    },
    "w-del"() { if (S.selW) removeWidget(S.selW); },
    "board-reset"() {
      if (!S.confirmReset) { S.confirmReset = true; render(); return; }
      ST.board.widgets.forEach((w) => { if (w.type === "photo" && w.src) Img.remove(w.src); });
      const keep = ST.board.bg;
      ST.board = Board.defaults(ST.board.aspect, season());
      ST.board.bg = keep;
      S.selW = null;
      S.confirmReset = false;
      Store.saveSettings();
      render();
    },
    "ring-ok"() { S.ringing = []; clearInterval(ringTimer); renderRing(); },
    "ring-snooze"() {
      const at = new Date(Date.now() + 5 * 60000);
      S.ringing.forEach((x) => S.snooze.push({ at, title: x.title, sub: "다시 알림", key: "s:" + x.key + ":" + at.getTime() }));
      S.ringing = [];
      clearInterval(ringTimer);
      renderRing();
      toast("5분 뒤에 다시 알려 드릴게요.");
    },
    "sound-test"() { unlockAudio(); chime(true); },
    async "pwa-install"() {
      if (!installEvt) return;
      try { installEvt.prompt(); await installEvt.userChoice; } catch (e) { /* 설치 창을 닫음 */ }
      installEvt = null;
      render();
    },
    "restore-no"() { S.restore = null; render(); },
    "restore-yes"() {
      if (!S.restore) return;
      Store.importAll(S.restore.data);
      S.restore = null;
      ST = Store.settings;
      if (!ST.board || !Array.isArray(ST.board.widgets) || !ST.board.bg) ST.board = Board.defaults(mobile() ? "phone" : "desktop", season());
      toast("백업 내용을 불러왔어요.");
      load();
    },
    async "desk-notif"() {
      if (!Desk.api || !Desk.api.permissions) return;
      try {
        if (Desk.perm.notifications === "denied") await Desk.api.permissions.manage();
        else await Desk.api.permissions.request(["notifications"]);
      } catch (e) { toast("권한 창을 열지 못했어요. 앱 창이 보이는 상태에서 다시 눌러 주세요."); }
      await Desk.refresh();
      render();
    },
    async "desk-install"() {
      try {
        const r = await Desk.api.install.request();
        if (r === "failed" || r === "unavailable") toast("지금은 설치할 수 없어요. Claude 데스크톱 앱에서 다시 시도해 주세요.");
      } catch (e) { toast("설치 창을 열지 못했어요."); }
    },
    async backup() {
      let dl = null;
      try { dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null; } catch (e) { dl = null; }
      if (!dl && STANDALONE) {
        try {
          const data = await Store.exportAll();
          const ok = await saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `sagyejeol-backup-${U.today()}.json`);
          if (!ok) toast("백업 파일을 저장하지 못했어요.");
        } catch (e) { toast("백업 파일을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요."); }
        return;
      }
      if (!dl) { toast("이 화면에서는 파일을 받을 수 없어요. Claude에서 열어 다시 시도해 주세요."); return; }
      try {
        const data = await Store.exportAll();
        await dl.save({ filename: `사계절-다이어리-백업-${U.today()}.json`, data: JSON.stringify(data, null, 2) });
        toast("백업 파일을 저장했어요.");
      } catch (e) {
        if (!(e && e.code === "declined")) toast("백업 파일을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      }
    }
  };

  const ON = {
    "todo-toggle"(el) {
      const m = mdata(monthKey(el.dataset.date));
      const t = m && m.todos[el.dataset.id];
      if (t) { t.done = el.checked; Store.saveMonth(monthKey(el.dataset.date)); dataChanged(); }
    },
    "ev-allday"(el) { $("#ev-form").classList.toggle("allday", el.checked); },
    "ev-cat"(el) {
      const f = $("#ev-form");
      CAT_ORDER.forEach((c) => f.classList.toggle("cat-" + c, c === el.value));
    },
    "b-cat"() { readBulkForm(); renderSheet(); },
    "money-flow"() { readAnySheet(); renderSheet(); },
    "money-cur"() { readAnySheet(); renderSheet(); },
    "b-allday"(el) { $("#bulk-form").classList.toggle("allday", el.checked); },
    "diary-input"(el) { setDiary(S.diaryDate, { text: el.value }); },
    "diary-jump"(el) { if (el.value) { S.diaryDate = el.value; go("diary", true); } },
    async "diary-photo"(el) {
      const date = S.diaryDate;
      const r = await pickImage(el);
      if (r) { setDiary(date, { photo: r.ref }); render(); }
    },
    "alarm-toggle"(el) {
      const a = ST.alarms.find((x) => x.id === el.dataset.id);
      if (!a) return;
      a.on = el.checked;
      if (a.on && a.repeat === "once" && `${a.date}T${a.time}` <= `${U.today()}T${U.hm(new Date())}`) a.date = nextOnceDate(a.time);
      Store.saveSettings();
      render();
    },
    sound(el) { ST.sound = el.checked; Store.saveSettings(); },
    "ai-model"(el) { Keys.set("model", el.value); },
    async restore(el) {
      const file = el.files && el.files[0];
      el.value = "";
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!data || typeof data !== "object" || typeof data.months !== "object" || typeof data.settings !== "object") throw new Error("shape");
        const n = Object.keys(data.months).length;
        S.restore = { data, label: `${String(data.exportedAt || "").slice(0, 10)} 백업, ${n}개 달의 기록.` };
        render();
      } catch (e) {
        toast("사계절 다이어리 백업 파일이 아니에요. 설정에서 받은 .json 파일을 골라 주세요.", 5000);
      }
    },
    async tray(el) {
      const ok = await Desk.tray(el.checked);
      await Desk.refresh();
      ST.tray = el.checked && ok;
      Store.saveSettings();
      if (el.checked && !ok) toast("메뉴 막대에 올리지 못했어요. 앱 권한에서 메뉴 막대 사용을 허용해 주세요.");
      render();
    },
    "bg-color"(el) { ST.board.bg.color = el.value; requestRender(); },
    "bg-dim"(el) { ST.board.bg.dim = Number(el.value); requestRender(); },
    async "bg-photo"(el) {
      const r = await pickImage(el);
      if (!r) return;
      if (ST.board.bg.photo) Img.remove(ST.board.bg.photo);
      ST.board.bg.photo = r.ref;
      Store.saveSettings();
      render();
    },
    async "add-photo"(el) {
      if (ST.board.widgets.length >= 14) { el.value = ""; toast("위젯은 14개까지 올릴 수 있어요."); return; }
      const r = await pickImage(el);
      if (!r) return;
      const wd = { id: U.uid(), type: "photo", x: 0.5, y: 0.5, w: WSIZE.photo, rot: -3, src: r.ref, ar: r.ar, shape: "card" };
      ST.board.widgets.push(wd);
      S.selW = wd.id;
      S.edit = true;
      Store.saveSettings();
      render();
    },
    "w-size"(el) { const w = selW(); if (w) { w.w = Number(el.value) / 100; requestRender(); } },
    "w-rot"(el) { const w = selW(); if (w) { w.rot = Number(el.value); requestRender(); } },
    "w-text"(el) { const w = selW(); if (w) { w.text = el.value; requestRender(); } }
  };
  const SAVE_ON_CHANGE = new Set(["bg-color", "bg-dim", "w-size", "w-rot", "w-text"]);

  const FORMS = {
    async quick(form) {
      const date = form.dataset.date;
      const input = form.elements.q;
      const text = input.value.trim();
      if (!text) { input.focus(); return; }
      if (!(await ensure([monthKey(date)]))) return;
      input.value = "";
      const type = CAT[S.quickType] ? S.quickType : "normal";
      if (type === "todo") {
        const id = U.uid();
        mdata(monthKey(date)).todos[id] = { id, title: text, date, done: false };
        Store.saveMonth(monthKey(date));
        dataChanged();
      } else {
        let title = text, amount = null, cur = "KRW";
        if (type === "money") { const p = U.parseAmount(text); title = p.title; amount = p.amount; cur = p.cur; }
        const q = U.parseQuick(title);
        const ev = newEvent(date, Object.assign({ title: q.title, cat: type, amount, cur, flow: Money.guessFlow(q.title) },
          q.time ? { allDay: false, start: q.time, end: U.addMinutes(q.time, 60) } : {}));
        if (ev.target === "google") {
          try {
            const gid = await G.create(ev);
            if (gid) setGmeta(date, gid, Object.assign({}, ev, { alarm: "" }));
            S.gRange = "";
            toast("구글 캘린더에 저장했어요.");
            await loadG(true);
          } catch (err) {
            toast(G.ambiguous(err) ? "구글 캘린더에 반영됐는지 확인하지 못했어요. 새로고침으로 확인해 주세요." : G.message(err), 5000);
          }
        } else {
          saveLocalEvent(ev, null);
          dataChanged();
        }
      }
      const q2 = $("#quick-input");
      if (q2) q2.focus();
    },
    event() { submitEvent(); },
    async ledger() {
      readLedgerForm();
      const sh = S.sheet;
      const title = (sh.title || "").trim(), amount = amountOf(sh.amountText);
      if (!title) { sh.err = "내용을 적어 주세요."; renderSheet(); $("#led-title").focus(); return; }
      if (!amount) { sh.err = "금액을 적어 주세요."; renderSheet(); $("#led-amount").focus(); return; }
      if (!(await ensure([monthKey(sh.date)]))) return;
      saveLocalEvent(newEvent(sh.date, { title, cat: "money", amount, cur: sh.cur, flow: sh.flow, kind: sh.kind, target: "local" }), null);
      S.sheet = null;
      renderSheet();
      toast("가계부에 기록했어요.");
      if (monthKey(sh.date) !== S.lym && S.tab === "ledger") S.lym = monthKey(sh.date);
      load();
    },
    "fx-manual"(form) {
      const r = Number(String(form.elements.rate.value).replace(/[^\d.]/g, ""));
      if (!(r >= 100 && r <= 10000)) { toast("1달러가 몇 원인지 숫자로 넣어 주세요. 예: 1,380"); return; }
      ST.fx = { rate: Math.round(r * 100) / 100, date: U.today(), src: "직접 입력", manual: true, at: Date.now() };
      Money.setRate(ST.fx.rate);
      Store.saveSettings();
      toast(`1달러 = ${ST.fx.rate.toLocaleString("ko-KR")}원으로 계산해요.`);
      dataChanged();
    },
    "bulk-dates"() {
      readBulkForm();
      const sh = S.sheet;
      if (!sh || sh.busy) return;
      const title = (sh.title || "").trim();
      if (!title) { sh.err = "제목을 적어 주세요."; renderSheet(); $("#b-title").focus(); return; }
      if (!sh.dates.length) { sh.err = "날짜를 하나 이상 골라 주세요."; renderSheet(); return; }
      if (sh.dates.length > 62) { sh.err = "한 번에 62개 날짜까지 추가할 수 있어요."; renderSheet(); return; }
      const timed = sh.cat !== "todo" && !sh.allDay;
      let end = sh.end;
      if (timed && (!end || end <= sh.start)) end = U.addMinutes(sh.start, 60);
      const items = sh.dates.map((date) => ({
        cat: sh.cat, title, date, allDay: !timed, start: timed ? sh.start : "", end: timed ? end : "",
        amount: sh.cat === "money" ? amountOf(sh.amountText) : null, cur: sh.cur, flow: sh.flow, kind: sh.kind
      }));
      finishBatch(items, sh.target);
    },
    "bulk-lines"() {
      readBulkForm();
      const sh = S.sheet;
      const lines = String(sh.text || "").split(/\n/).map((l) => l.trim()).filter(Boolean).slice(0, 100);
      if (!lines.length) { sh.err = "한 줄 이상 적어 주세요."; sh.items = null; renderSheet(); return; }
      sh.items = lines.map((l) => U.parseLine(l, sh.date)).filter(Boolean).map((it) => Object.assign(it, { on: true }));
      sh.err = null;
      renderSheet();
    },
    async "gemini-key"(form) {
      const key = form.elements.key.value.trim();
      if (!key) { form.elements.key.focus(); return; }
      S.aiBusy = true;
      S.aiErr = null;
      render();
      let ok = false;
      try {
        await AI.connect(key);
        ok = true;
      } catch (e) {
        S.aiErr = AI.message(e);
      }
      S.aiBusy = false;
      if (ok) { S.keepSkip = true; toast("Gemini에 연결했어요. AI 기능을 쓸 수 있어요."); }
      render();
    },
    gclient(form) {
      const id = form.elements.gclient.value.trim();
      Keys.set("gclient", id);
      if (!id) { G.signOut(); toast("클라이언트 ID를 지웠어요."); }
      else if (!/\.apps\.googleusercontent\.com$/.test(id)) toast("저장했어요. 다만 클라이언트 ID는 보통 .apps.googleusercontent.com으로 끝나요.", 5000);
      else toast("클라이언트 ID를 저장했어요. 구글 캘린더 연결을 눌러 주세요.", 5000);
      render();
    },
    async "ai-run"(form) {
      const sh = S.sheet;
      if (!sh || sh.type !== "ai" || sh.busy) return;
      sh.text = form.elements.text.value.trim();
      if (!sh.text) { sh.err = "정리할 문장을 적어 주세요."; renderSheet(); return; }
      sh.busy = true;
      sh.err = null;
      renderSheet();
      try { sh.items = await AI.parseSchedule(sh.text, sh.date); } catch (e) { sh.err = AI.message(e); }
      sh.busy = false;
      if (S.sheet === sh) renderSheet();
    },
    alarm(form) {
      const time = form.elements.time.value;
      if (!time) { toast("알람 시간을 정해 주세요."); return; }
      const a = { id: U.uid(), time, label: form.elements.label.value.trim(), repeat: S.alarmMode, on: true };
      if (a.repeat === "once") {
        a.date = (form.elements.date && form.elements.date.value) || nextOnceDate(time);
        if (`${a.date}T${time}` <= `${U.today()}T${U.hm(new Date())}`) { toast("이미 지난 시간이에요. 날짜나 시간을 다시 골라 주세요."); return; }
      }
      if (a.repeat === "custom") {
        a.days = $$('input[name="day"]:checked', form).map((x) => Number(x.value));
        if (!a.days.length) { toast("알람이 울릴 요일을 골라 주세요."); return; }
      }
      ST.alarms.push(a);
      Store.saveSettings();
      S.keepSkip = true;
      render();
      toast(`${U.fmtTime(time)} 알람을 추가했어요.`);
    }
  };

  function bind() {
    document.addEventListener("click", (e) => {
      const el = e.target.closest("[data-act]");
      if (!el || el.disabled) return;
      const f = ACT[el.dataset.act];
      if (f) f(el, e);
    });
    document.addEventListener("submit", (e) => {
      const form = e.target.closest("[data-form]");
      if (!form) return;
      e.preventDefault();
      const f = FORMS[form.dataset.form];
      if (f) f(form);
    });
    const onInput = (e) => {
      const el = e.target;
      if (!el.dataset || !el.dataset.on) return;
      const name = el.dataset.on;
      const live = el.type === "range" || el.type === "color" || el.tagName === "TEXTAREA";
      if (e.type === "input" && !live) return;
      if (e.type === "change" && live) { if (SAVE_ON_CHANGE.has(name)) Store.saveSettings(); return; }
      const f = ON[name];
      if (f) f(el, e);
    };
    document.addEventListener("input", onInput);
    document.addEventListener("change", onInput);
    document.addEventListener("pointerdown", (e) => {
      unlockAudio();
      if (e.target.closest("#handles")) onHandleDown(e);
    });
    document.addEventListener("keydown", (e) => {
      unlockAudio();
      if (e.key === "Escape") {
        if (S.ringing.length) ACT["ring-ok"]();
        else if (S.sheet && !S.sheet.busy) closeSheet();
        return;
      }
      const h = e.target.closest && e.target.closest(".h");
      if (!h || !S.edit) return;
      const wd = ST.board.widgets.find((x) => x.id === h.dataset.id);
      if (!wd) return;
      const step = e.shiftKey ? 0.05 : 0.01;
      const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (mv) {
        e.preventDefault();
        selectWidget(wd.id);
        wd.x = clamp(wd.x + mv[0], 0, 1);
        wd.y = clamp(wd.y + mv[1], 0, 1);
        Store.saveSettings();
        requestRender();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectWidget(wd.id);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        removeWidget(wd.id);
      }
    });
    let rz = 0;
    window.addEventListener("resize", () => {
      cancelAnimationFrame(rz);
      rz = requestAnimationFrame(() => { if (S.tab === "home") fitBoard(); });
    });
    const onMq = () => {
      if (!ST) return;
      if (liveSheet()) { S.sheet = null; renderSheet(); }
      $("#view").innerHTML = "";
      render();
    };
    if (MQ.addEventListener) MQ.addEventListener("change", onMq);
    let sw = null;
    document.addEventListener("touchstart", (e) => {
      sw = mobile() && S.tab === "calendar" && !S.sheet && e.target.closest(".grid") ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    }, { passive: true });
    document.addEventListener("touchend", (e) => {
      if (!sw) return;
      const t = e.changedTouches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
      sw = null;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) ACT.month({ dataset: { v: dx < 0 ? "1" : "-1" } });
    }, { passive: true });
    window.addEventListener("hashchange", () => {
      const h = location.hash.slice(1);
      if (TABS.some((t) => t[0] === h) && h !== S.tab) go(h);
    });
    window.addEventListener("pagehide", () => Store.flushAll());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { Store.flushAll(); return; }
      alarmTick();
      requestRender();
      if (ST.gcal && Date.now() - S.gAt > 120000) loadG(false);
    });
  }

  async function boot() {
    Store.onStatus = saveChip;
    Img.init();
    await Promise.all([Store.init(), Img.localReady()]);
    ST = Store.settings;
    const b = ST.board;
    const valid = b && Array.isArray(b.widgets) && b.bg;
    /* 사진을 넣지 않은 첫 버전 홈 화면은 단순한 기본 틀로 바꾼다 */
    const plainV1 = valid && b.v !== 2 && !b.bg.photo && !b.widgets.some((w) => w.type === "photo");
    if (!valid || plainV1) ST.board = Board.defaults(mobile() ? "phone" : "desktop", season());
    else b.v = 2;
    if (ST.fx && ST.fx.rate) Money.setRate(ST.fx.rate);
    const gret = G.handleRedirect();
    if (gret === "ok") { ST.gcal = true; Store.saveSettings(); }
    const h = location.hash.slice(1);
    if (TABS.some((t) => t[0] === h)) S.tab = h;
    else if (mobile()) S.tab = "calendar";
    bind();
    document.body.classList.remove("booting");
    saveChip(Store.status);
    await load();
    refreshFx(false);
    if (gret === "ok") toast("구글 캘린더에 연결했어요.");
    if (gret === "error") toast("구글 연결을 마치지 못했어요. 클라이언트 ID와 리디렉션 주소를 확인해 주세요.", 6000);
    if (document.fonts) {
      if (document.fonts.ready) document.fonts.ready.then(requestRender);
      if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", requestRender);
    }
    setInterval(alarmTick, 15000);
    if (STANDALONE) {
      window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (S.tab === "prefs") render(); });
      if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    }
    G.init().then((ok) => { if (ok) { render(); loadG(false); } });
    Desk.init();
  }
  boot();
})();
