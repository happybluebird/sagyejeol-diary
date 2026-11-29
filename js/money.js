"use strict";
/* 가계부 도우미: 통화·수입/지출·분류 짐작, 달러→원 환산, 환율 불러오기 */
const Money = (() => {
  const EXP = ["식비", "카페·간식", "교통", "쇼핑", "구독", "주거·통신", "생활", "의료", "교육", "여가", "기타"];
  const INC = ["월급", "용돈", "부수입", "환급", "기타 수입"];
  const KIND_RE = [
    [/구독|멤버십|넷플릭스|netflix|유튜브|youtube|spotify|스포티파이|icloud|아이클라우드|chatgpt|claude|aside|디즈니|왓챠|티빙|웨이브|쿠팡플레이|노션|notion|adobe|어도비|figma|피그마|github|깃허브/i, "구독"],
    [/월세|관리비|통신|휴대폰|핸드폰|인터넷|전기|가스|수도|보험/, "주거·통신"],
    [/식비|점심|저녁|아침|밥|식당|배달|치킨|피자|떡볶이|마트|장보기|편의점/, "식비"],
    [/카페|커피|스타벅스|메가커피|이디야|간식|디저트|빵|케이크/, "카페·간식"],
    [/교통|버스|지하철|택시|기차|ktx|srt|주유|톨게이트|따릉이|티머니/i, "교통"],
    [/쇼핑|옷|신발|쿠팡|무신사|올리브영|화장품|다이소/, "쇼핑"],
    [/병원|약국|치과|진료|한의원/, "의료"],
    [/학원|수강|강의|교재|등록금|응시료|자격증/, "교육"],
    [/영화|공연|여행|게임|헬스|필라테스|전시|콘서트/, "여가"],
    [/생활|세탁|미용|헤어|생필품/, "생활"]
  ];
  const INC_RE = /월급|급여|용돈|수입|입금|환급|정산|상여|보너스|알바비|이자|받음|받기/;

  const guessFlow = (title) => (INC_RE.test(String(title)) ? "in" : "out");
  function guessKind(title, flow) {
    const t = String(title);
    if (flow === "in") return /월급|급여|상여|보너스/.test(t) ? "월급" : /용돈/.test(t) ? "용돈" : /환급/.test(t) ? "환급" : "부수입";
    for (const [re, k] of KIND_RE) if (re.test(t)) return k;
    return "기타";
  }
  const kinds = (flow) => (flow === "in" ? INC : EXP);
  const validKind = (k, flow) => (kinds(flow).includes(k) ? k : null);

  let rate = null;
  const setRate = (r) => { rate = Number(r) > 0 ? Number(r) : null; };
  const getRate = () => rate;
  /** 원화로 바꾼 금액. 달러인데 환율이 없으면 null */
  function krw(e) {
    const a = Number(e && e.amount);
    if (!(a > 0)) return 0;
    if (e.cur === "USD") return rate ? Math.round(a * rate) : null;
    return Math.round(a);
  }
  const usd = (n) => "US$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  /** 화면에 보일 금액. 달러면 원화 환산을 함께 */
  function fmt(e, signed) {
    const a = Number(e && e.amount);
    if (!(a > 0)) return "";
    const sign = signed ? (e.flow === "in" ? "+" : "−") : "";
    if (e.cur === "USD") {
      const k = krw(e);
      return k == null ? sign + usd(a) : `${sign}${U.won(k)} (${usd(a)})`;
    }
    return sign + U.won(a);
  }

  /* 환율: Frankfurter(유럽중앙은행 기준)를 먼저, 안 되면 open.er-api.com */
  async function fetchRate() {
    const tries = [
      async () => {
        const r = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=KRW");
        const j = await r.json();
        if (!(j && j.rates && j.rates.KRW > 0)) throw new Error("rate");
        return { rate: j.rates.KRW, date: String(j.date || "").slice(0, 10), src: "유럽중앙은행(Frankfurter)" };
      },
      async () => {
        const r = await fetch("https://open.er-api.com/v6/latest/USD");
        const j = await r.json();
        if (!(j && j.result === "success" && j.rates && j.rates.KRW > 0)) throw new Error("rate");
        const d = j.time_last_update_unix ? U.ymd(new Date(j.time_last_update_unix * 1000)) : "";
        return { rate: j.rates.KRW, date: d, src: "ExchangeRate-API" };
      }
    ];
    for (const t of tries) {
      try {
        const res = await Promise.race([t(), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000))]);
        return Object.assign(res, { rate: Math.round(res.rate * 100) / 100 });
      } catch (e) { /* 다음 출처로 넘어간다 */ }
    }
    throw new Error("fx");
  }

  return { EXP, INC, kinds, validKind, guessFlow, guessKind, setRate, getRate, krw, fmt, usd, fetchRate };
})();
