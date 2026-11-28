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
  const addMinutes = (t, n) => {
    const [h, m] = t.split(":").map(Number);
    const v = Math.min(23 * 60 + 59, h * 60 + m + n);
    return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`;
  };

  return {
    pad, ymd, parse, addDays, today, monthKey, shiftMonth, hm, DOW, esc, uid, clamp, clone,
    monthGrid, weekStartOf, fmtTime, fmtDate, fmtShort, holiday, seasonOf, SEASON_NAME,
    parseQuick, addMinutes
  };
})();
