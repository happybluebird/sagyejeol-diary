"use strict";
/* 이 기기에만 두는 키 보관함. 설정·백업과 따로 저장하고, 내보내기에 넣지 않는다 */
const Keys = (() => {
  const K = "sagyejeol:keys";
  let v = {};
  try { v = JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { v = {}; }
  return {
    get: (name) => (v[name] == null ? "" : v[name]),
    set(name, value) {
      if (value == null || value === "") delete v[name];
      else v[name] = value;
      try { localStorage.setItem(K, JSON.stringify(v)); } catch (e) { /* 저장할 수 없으면 이번 방문 동안만 쓴다 */ }
    }
  };
})();

/* AI 기능: 사용자가 넣은 Gemini API 키로 이 기기에서 Google에 바로 요청한다(Claude 안에서는 쓰지 않는다) */
const AI = (() => {
  const BASE = "https://generativelanguage.googleapis.com/v1beta";
  const usable = !(window.claude && typeof window.claude.use === "function");
  const ready = () => usable && !!Keys.get("gemini") && !!Keys.get("model");
  const fail = (code, detail) => Object.assign(new Error(code), { code, detail: detail || "" });

  async function req(path, key, body) {
    let res;
    try {
      res = await fetch(BASE + path, {
        method: body ? "POST" : "GET",
        headers: Object.assign({ "x-goog-api-key": key }, body ? { "Content-Type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (e) {
      throw fail("network");
    }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.ok) return data || {};
    const info = (data && data.error) || {};
    const text = `${info.status || ""} ${info.message || ""}`;
    if (res.status === 401 || res.status === 403 || /API key not valid|API_KEY_INVALID/i.test(text)) throw fail("bad_key");
    if (res.status === 429) throw fail("quota");
    if (res.status === 404) throw fail("no_model");
    if (res.status === 400) throw fail("bad_request", info.message);
    throw fail("server");
  }

  /* 글 생성용 모델만 남기고, 최신 flash 계열을 기본으로 고른다 */
  function pick(list) {
    const score = (n) => {
      const ver = parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || "0");
      return ver * 10 + (/flash/.test(n) ? 5 : 0) - (/lite/.test(n) ? 2 : 0) - (/preview|exp|latest/.test(n) ? 3 : 0);
    };
    return list.slice().sort((a, b) => score(b) - score(a))[0];
  }
  /** 키가 맞는지 확인하고 쓸 수 있는 모델 목록을 저장한다 */
  async function connect(key) {
    const data = await req("/models?pageSize=200", key);
    const list = (Array.isArray(data.models) ? data.models : [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => String(m.name || "").replace(/^models\//, ""))
      .filter((n) => /^gemini-[\w.-]+$/.test(n) && !/(tts|live|image|embedding|transcribe|audio|robotics|computer-use|omni)/.test(n));
    if (!list.length) throw fail("no_model");
    Keys.set("gemini", key);
    Keys.set("models", list);
    if (!list.includes(Keys.get("model"))) Keys.set("model", pick(list));
    return list;
  }
  function clear() {
    Keys.set("gemini", "");
    Keys.set("models", "");
    Keys.set("model", "");
  }

  async function generate(system, user, schema) {
    const key = Keys.get("gemini"), model = Keys.get("model");
    if (!usable || !key || !model) throw fail("no_key");
    const path = `/models/${encodeURIComponent(model)}:generateContent`;
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: schema ? { temperature: 0.2, responseMimeType: "application/json", responseSchema: schema } : { temperature: 0.7 }
    };
    let data;
    try {
      data = await req(path, key, body);
    } catch (e) {
      /* 모델이 응답 형식 지정을 받지 않으면 형식 없이 한 번 더 요청한다 */
      if (e.code !== "bad_request" || !schema) throw e;
      delete body.generationConfig;
      data = await req(path, key, body);
    }
    const c = data.candidates && data.candidates[0];
    const parts = c && c.content && Array.isArray(c.content.parts) ? c.content.parts : [];
    const text = parts.filter((p) => !p.thought).map((p) => p.text || "").join("").trim();
    if (!text) throw fail("empty");
    return text;
  }
  function parseJson(text) {
    const t = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    try { return JSON.parse(t); } catch (e) { throw fail("empty"); }
  }

  const ITEM_SCHEMA = {
    type: "OBJECT",
    properties: {
      items: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            kind: { type: "STRING", enum: ["event", "important", "todo", "money"] },
            title: { type: "STRING" },
            date: { type: "STRING" },
            endDate: { type: "STRING" },
            allDay: { type: "BOOLEAN" },
            start: { type: "STRING" },
            end: { type: "STRING" },
            place: { type: "STRING" },
            amount: { type: "NUMBER" },
            currency: { type: "STRING", enum: ["KRW", "USD"] },
            flow: { type: "STRING", enum: ["out", "in"] }
          },
          required: ["kind", "title", "date", "allDay"]
        }
      }
    },
    required: ["items"]
  };
  const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && U.ymd(U.parse(s)) === s;
  const validTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || "");

  /** 문장을 일정·할 일 목록으로 바꾼다. base는 사용자가 보고 있던 날짜 */
  async function parseSchedule(text, base) {
    const today = U.today();
    const days = Array.from({ length: 28 }, (_, i) => {
      const d = U.addDays(today, i);
      return `${d} ${U.DOW[U.parse(d).getDay()]}`;
    }).join(", ");
    const system = [
      "너는 한국어 문장에서 일정과 할 일을 뽑아 정리하는 도우미다.",
      `오늘은 ${today} ${U.DOW[U.parse(today).getDay()]}요일이고 시간대는 한국 표준시다. 사용자가 보고 있는 날짜는 ${base}이다.`,
      `앞으로 4주의 날짜와 요일: ${days}.`,
      "규칙:",
      "- kind는 네 가지다. 시험·면접·발표처럼 놓치면 안 되거나 사용자가 중요하다고 한 일은 important,",
      "  결제·구독·납부·송금·월세처럼 돈이 오가는 일은 money, 해야 할 일·준비물은 todo, 나머지 약속·모임·수업은 event.",
      "- money는 문장에 금액이 있으면 amount에 숫자로 넣고, 달러($, US$, 달러)면 currency를 USD로, 원이면 KRW로 한다. 금액이 없으면 amount를 넣지 않는다.",
      "- money 중 월급·용돈·환급·입금처럼 들어오는 돈은 flow를 in, 나가는 돈은 out으로 한다.",
      "- date와 endDate는 YYYY-MM-DD, start와 end는 24시간 HH:MM으로 쓴다.",
      "- 시간이 없으면 allDay를 true로 하고 start와 end를 넣지 않는다. 끝나는 시간이 없으면 end를 넣지 않는다.",
      "- '~까지'로 적힌 마감은 그 날짜의 todo로 한다.",
      "- 날짜가 없으면 사용자가 보고 있는 날짜로 한다. '이번 주'와 '다음 주'는 월요일에 시작하는 주로 계산한다.",
      "- title은 짧은 명사구로 쓰고, 문장에 없는 일정·장소·시간을 만들지 않는다.",
      "- 일정이나 할 일이 없으면 items를 빈 배열로 둔다."
    ].join("\n");
    const out = parseJson(await generate(system, text, ITEM_SCHEMA));
    const list = Array.isArray(out) ? out : Array.isArray(out.items) ? out.items : [];
    return list.slice(0, 20).map((x) => {
      if (!x || typeof x.title !== "string" || !x.title.trim() || !validDate(x.date)) return null;
      const timed = !x.allDay && validTime(x.start);
      const cat = { important: "important", todo: "todo", money: "money" }[x.kind] || "normal";
      const amount = cat === "money" && Number(x.amount) > 0 ? Math.round(Number(x.amount) * 100) / 100 : null;
      return {
        cat, amount, cur: x.currency === "USD" ? "USD" : "KRW", flow: x.flow === "in" ? "in" : "out",
        title: x.title.trim().slice(0, 200),
        date: x.date,
        endDate: validDate(x.endDate) && x.endDate >= x.date ? x.endDate : x.date,
        allDay: !timed,
        start: timed ? x.start : "",
        end: timed && validTime(x.end) ? x.end : "",
        place: typeof x.place === "string" ? x.place.trim().slice(0, 200) : ""
      };
    }).filter(Boolean);
  }

  /** 그날의 일정·할 일·기분으로 일기 초안을 쓴다 */
  function diaryDraft(ctx) {
    const system = [
      "너는 사용자의 하루 기록을 바탕으로 한국어 일기 초안을 쓴다.",
      "1인칭 평서문으로 3~5문장을 쓴다. 꾸밈말을 줄이고 담백하게 쓴다.",
      "주어진 기록에 없는 사건, 사람, 감정을 지어내지 않는다. 기록이 거의 없으면 2문장으로 짧게 쓴다.",
      "제목, 날짜, 머리말, 따옴표 없이 본문만 쓴다."
    ].join("\n");
    const lines = [`날짜: ${ctx.date}`];
    if (ctx.events.length) lines.push("일정: " + ctx.events.join(" / "));
    if (ctx.todos.length) lines.push("할 일: " + ctx.todos.join(" / "));
    if (ctx.mood) lines.push("기분: " + ctx.mood);
    if (ctx.weather) lines.push("날씨: " + ctx.weather);
    if (ctx.notes) lines.push("이미 적어 둔 메모: " + ctx.notes);
    return generate(system, lines.join("\n"));
  }
  /** 한 주 일기를 3줄로 요약한다 */
  function weekSummary(entries) {
    const system = [
      "너는 사용자의 한 주 일기를 한국어로 요약한다.",
      "세 줄로 쓴다. 첫 줄은 이번 주에 있었던 일, 둘째 줄은 기분의 흐름, 셋째 줄은 다음 주에 이어서 챙길 일이다.",
      "일기에 없는 내용을 지어내지 않고, 조언이나 평가를 덧붙이지 않는다. 머리말 없이 세 줄만 쓴다."
    ].join("\n");
    return generate(system, entries.join("\n"));
  }

  function message(e) {
    switch (e && e.code) {
      case "no_key": return "Gemini API 키가 필요해요. 설정에서 키를 넣어 주세요.";
      case "bad_key": return "API 키가 맞지 않거나 이 키로는 Gemini를 쓸 수 없어요. 키를 다시 확인해 주세요.";
      case "quota": return "요청 한도를 넘었어요. 잠시 뒤 다시 시도하거나 Google AI Studio에서 사용량을 확인해 주세요.";
      case "no_model": return "고른 모델을 쓸 수 없어요. 설정에서 다른 모델을 골라 주세요.";
      case "network": return "Google에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.";
      case "empty": return "AI가 답을 주지 않았어요. 문장을 조금 바꿔 다시 시도해 주세요.";
      default: return "AI 요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
    }
  }

  return { usable, ready, connect, clear, parseSchedule, diaryDraft, weekSummary, message };
})();
