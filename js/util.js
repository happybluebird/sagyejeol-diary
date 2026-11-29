"use strict";
/* 날짜·문자열 도우미와 공휴일 표 */
const U = (() => {
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const addDays = (s, n) => {
    const d = parse(s);
    d.setDate(d.getDate() + n);
    return ymd(d);
  };
  const today = () => ymd(new Date());
  const monthKey = (s) => s.slice(0, 7);
  const shiftMonth = (key, n) => {
    const [y, m] = key.split("-").map(Number);
    const d = new Date(y, m - 1 + n, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  };
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];

  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ESC[c]);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /** 달력 한 장에 들어갈 날짜들(5주 또는 6주). weekStart: 0=일요일, 1=월요일 */
  function monthGrid(year, month, weekStart) {
    const first = new Date(year, month, 1);
    const offset = (first.getDay() - weekStart + 7) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    const count = offset + days > 35 ? 42 : 35;
    const out = [];
    for (let i = 0; i < count; i++) out.push(ymd(new Date(year, month, 1 - offset + i)));
    return out;
  }
  const weekStartOf = (s, weekStart) => addDays(s, -((parse(s).getDay() - weekStart + 7) % 7));

  const fmtTime = (t) => {
    if (!t) return "";
    const [h, m] = t.split(":").map(Number);
    const ap = h < 12 ? "오전" : "오후";
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${ap} ${hh}:${pad(m)}`;
  };
  const fmtDate = (s, withYear) => {
    const d = parse(s);
    return `${withYear ? d.getFullYear() + "년 " : ""}${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`;
  };
  const fmtShort = (s) => {
    const d = parse(s);
    return `${d.getMonth() + 1}/${d.getDate()} (${DOW[d.getDay()]})`;
  };

  /* 공휴일: 2026·2027년은 우주항공청 월력요항 기준(대체공휴일, 노동절·제헌절 포함).
     그 밖의 해는 날짜가 고정된 공휴일만 표시한다(설날·추석·부처님오신날·대체공휴일 제외). */
  const HOL = {
    2026: {
      "01-01": "신정", "02-16": "설날 연휴", "02-17": "설날", "02-18": "설날 연휴",
      "03-01": "삼일절", "03-02": "대체공휴일", "05-01": "노동절", "05-05": "어린이날",
      "05-24": "부처님오신날", "05-25": "대체공휴일", "06-03": "지방선거", "06-06": "현충일",
      "07-17": "제헌절", "08-15": "광복절", "08-17": "대체공휴일", "09-24": "추석 연휴",
      "09-25": "추석", "09-26": "추석 연휴", "10-03": "개천절", "10-05": "대체공휴일",
      "10-09": "한글날", "12-25": "성탄절"
    },
    2027: {
      "01-01": "신정", "02-06": "설날 연휴", "02-07": "설날", "02-08": "설날 연휴",
      "02-09": "대체공휴일", "03-01": "삼일절", "05-01": "노동절", "05-03": "대체공휴일",
      "05-05": "어린이날", "05-13": "부처님오신날", "06-06": "현충일", "07-17": "제헌절",
      "07-19": "대체공휴일", "08-15": "광복절", "08-16": "대체공휴일", "09-14": "추석 연휴",
      "09-15": "추석", "09-16": "추석 연휴", "10-03": "개천절", "10-04": "대체공휴일",
      "10-09": "한글날", "10-11": "대체공휴일", "12-25": "성탄절", "12-27": "대체공휴일"
    }
  };
  const FIXED = {
    "01-01": "신정", "03-01": "삼일절", "05-05": "어린이날", "06-06": "현충일",
    "08-15": "광복절", "10-03": "개천절", "10-09": "한글날", "12-25": "성탄절"
  };
  function holiday(s) {
    const y = Number(s.slice(0, 4));
    const md = s.slice(5);
    if (HOL[y]) return HOL[y][md] || null;
    if (FIXED[md]) return FIXED[md];
    if (y > 2027 && md === "05-01") return "노동절";
    if (y > 2027 && md === "07-17") return "제헌절";
    return null;
  }

  const seasonOf = (d) => {
    const m = d.getMonth() + 1;
    return m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
  };
  const SEASON_NAME = { spring: "봄", summer: "여름", autumn: "가을", winter: "겨울" };

  /** "오후 3시 회의", "15:30 회의"처럼 앞머리에 적힌 시간을 읽는다 */
  function parseQuick(text) {
    const s = text.trim();
    let m = s.match(/^(\d{1,2}):(\d{2})\s+(.+)$/);
    if (m && Number(m[1]) < 24 && Number(m[2]) < 60) return { time: `${pad(Number(m[1]))}:${m[2]}`, title: m[3] };
    m = s.match(/^(오전|오후)\s*(\d{1,2})시\s*(?:(\d{1,2})분|(반))?\s+(.+)$/);
    if (m) {
      let h = Number(m[2]) % 12;
      if (m[1] === "오후") h += 12;
      const min = m[4] ? 30 : Number(m[3] || 0);
      if (min < 60) return { time: `${pad(h)}:${pad(min)}`, title: m[5] };
    }
    return { time: null, title: s };
  }
  const toNum = (s) => Number(String(s).replace(/,/g, ""));
  const USD_NUM = "(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)";
  /**
   * 끝에 붙은 금액을 떼어 낸다. "넷플릭스 13,500원", "관리비 · 50000" → 원화,
   * "Aside US$12", "ChatGPT $20", "도메인 12달러", "12 USD" → 달러
   */
  function parseAmount(text) {
    const s = String(text).trim();
    const tidy = (t) => t.trim().replace(/[\s·:-]+$/, "");
    let m = s.match(new RegExp("^(.*?)[\\s·:]*(?:US\\$|\\$|USD\\s*)\\s*" + USD_NUM + "\\s*$", "i"))
      || s.match(new RegExp("^(.*?)[\\s·:]*" + USD_NUM + "\\s*(?:달러|불|USD)\\s*$", "i"));
    if (m && m[1].trim()) return { title: tidy(m[1]), amount: toNum(m[2]), cur: "USD" };
    m = s.match(/^(.*?)[\s·:]*₩?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*(원)?$/);
    if (m && m[1].trim() && (m[3] || m[2].includes(",") || toNum(m[2]) >= 100)) {
      return { title: tidy(m[1]), amount: toNum(m[2]), cur: "KRW" };
    }
    m = s.match(/^₩?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*원\s+(.+)$/);
    if (m) return { title: m[2].trim(), amount: toNum(m[1]), cur: "KRW" };
    return { title: s, amount: null, cur: "KRW" };
  }
  /** 제목 어디에 있든 금액을 찾는다(구글 일정 제목용) */
  function findAmount(text) {
    const s = String(text);
    let m = s.match(new RegExp("(?:US\\$|\\$|USD\\s*)\\s*" + USD_NUM, "i")) || s.match(new RegExp(USD_NUM + "\\s*(?:달러|USD)", "i"));
    if (m) return { amount: toNum(m[1]), cur: "USD" };
    m = s.match(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/);
    if (m) return { amount: toNum(m[1]), cur: "KRW" };
    return { amount: null, cur: "KRW" };
  }
  function makeDate(y, m, d) {
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? ymd(dt) : null;
  }
  /**
   * 여러 줄 입력의 한 줄을 읽는다. 앞에 [중요]·[할일]·[금액] 태그와 날짜(12/3, 12월 3일, 3일, 내일, 다음 주 화요일)를 붙일 수 있다.
   * 날짜가 없으면 base 날짜로 넣는다.
   */
  function parseLine(raw, base) {
    let s = String(raw).trim().replace(/^[•*·]\s*/, "");
    if (!s) return null;
    let cat = null;
    const tag = s.match(/^(?:\[(중요|할\s?일|금액|일정)\]|(!)|([☐□]))\s*/);
    if (tag) {
      const t = (tag[1] || "").replace(/\s/g, "");
      cat = tag[2] || t === "중요" ? "important" : tag[3] || t === "할일" ? "todo" : t === "금액" ? "money" : "normal";
      s = s.slice(tag[0].length);
    }
    const bd = parse(base), by = bd.getFullYear(), bm = bd.getMonth() + 1;
    const md = (mo, d) => makeDate(mo < bm - 6 ? by + 1 : by, mo, d);
    let date = null, m;
    const take = (len) => { s = s.slice(len).replace(/^\s*(\([일월화수목금토]\))?[\s,]*/, ""); };
    if ((m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})\.?/))) { date = makeDate(+m[1], +m[2], +m[3]); take(m[0].length); }
    else if ((m = s.match(/^(\d{1,2})월\s*(\d{1,2})일/))) { date = md(+m[1], +m[2]); take(m[0].length); }
    else if ((m = s.match(/^(\d{1,2})[./](\d{1,2})\.?(?=[\s(,]|$)/))) { date = md(+m[1], +m[2]); take(m[0].length); }
    else if ((m = s.match(/^(\d{1,2})일(?=[\s(,]|$)/))) {
      date = makeDate(by, bm, +m[1]);
      if (date && date < base) date = makeDate(bm === 12 ? by + 1 : by, bm === 12 ? 1 : bm + 1, +m[1]);
      take(m[0].length);
    } else if ((m = s.match(/^(오늘|내일|모레)(?=[\s,]|$)/))) {
      date = addDays(today(), { 오늘: 0, 내일: 1, 모레: 2 }[m[1]]);
      take(m[0].length);
    } else if ((m = s.match(/^(?:(이번\s?주|다음\s?주)\s*)?([일월화수목금토])(요일)?(?=[\s,]|$)/)) && (m[1] || m[3])) {
      const dow = "일월화수목금토".indexOf(m[2]);
      if (m[1]) {
        const monday = addDays(base, -((bd.getDay() + 6) % 7));
        date = addDays(monday, (/다음/.test(m[1]) ? 7 : 0) + (dow + 6) % 7);
      } else date = addDays(base, (dow - bd.getDay() + 7) % 7);
      take(m[0].length);
    }
    if (!s) return null;
    let amount = null, cur = "KRW";
    if (cat === "money" || (!cat && /(원|달러|USD)\s*$|\$\s*\d/i.test(s))) {
      const p = parseAmount(s);
      if (p.amount != null) { s = p.title; amount = p.amount; cur = p.cur; if (!cat) cat = "money"; }
    }
    if (!cat) cat = "normal";
    let start = "", end = "";
    if (cat !== "todo") {
      const r = s.match(/^(\d{1,2}):(\d{2})\s*[~-]\s*(\d{1,2}):(\d{2})\s+(.+)$/);
      if (r && +r[1] < 24 && +r[3] < 24 && +r[2] < 60 && +r[4] < 60) {
        start = `${pad(+r[1])}:${r[2]}`;
        end = `${pad(+r[3])}:${r[4]}`;
        s = r[5];
      } else {
        const q = parseQuick(s);
        if (q.time) { start = q.time; s = q.title; }
      }
    }
    return { cat, title: s.trim().slice(0, 200), date: date || base, allDay: !start, start, end, amount, cur, hadDate: !!date };
  }
  const won = (n) => (Number(n) || 0).toLocaleString("ko-KR") + "원";
  const addMinutes = (t, n) => {
    const [h, m] = t.split(":").map(Number);
    const v = Math.min(23 * 60 + 59, h * 60 + m + n);
    return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`;
  };

  return {
    pad, ymd, parse, addDays, today, monthKey, shiftMonth, hm, DOW, esc, uid, clamp, clone,
    monthGrid, weekStartOf, fmtTime, fmtDate, fmtShort, holiday, seasonOf, SEASON_NAME,
    parseQuick, addMinutes, parseAmount, findAmount, parseLine, won
  };
})();
