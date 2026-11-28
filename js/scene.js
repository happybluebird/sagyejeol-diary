"use strict";
/* 계절 풍경과 캐릭터, 홈 화면(배경화면) 그리기. 화면 표시와 PNG 저장이 같은 코드를 쓴다 */
const Scene = (() => {
  const PAL = {
    spring: { sky: ["#f9d5e2", "#fff4ea"], orb: "#fff6cf", glow: "255,244,200", hills: ["#d9edc6", "#c2e2aa", "#a9d58f"] },
    summer: { sky: ["#86cdee", "#e6f7fb"], orb: "#fff2a0", glow: "255,240,150", hills: ["#f7e6ba", "#f1d9a0", "#ecd197"] },
    autumn: { sky: ["#f8d3a6", "#fdf1dc"], orb: "#ffb469", glow: "255,180,105", hills: ["#f0cf94", "#e6ab63", "#cf8a45"] },
    winter: { sky: ["#c5d6f0", "#f5f8fd"], orb: "#fffdf2", glow: "255,255,255", hills: ["#e9eff8", "#dde7f4", "#fbfcff"] }
  };
  const rnd = (i, k) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const hillY = (x, w, base, amp, freq, phase) => base - amp * Math.sin((x / w) * Math.PI * freq + phase);

  function hill(ctx, w, h, base, amp, freq, phase, color) {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i <= 48; i++) {
      const x = (w * i) / 48;
      ctx.lineTo(x, hillY(x, w, base, amp, freq, phase));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function circle(ctx, x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function cloud(ctx, x, y, s, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    circle(ctx, x, y, s * 0.5, "#fff");
    circle(ctx, x - s * 0.55, y + s * 0.12, s * 0.36, "#fff");
    circle(ctx, x + s * 0.58, y + s * 0.1, s * 0.4, "#fff");
    ctx.fillStyle = "#fff";
    ctx.fillRect(x - s * 0.6, y + s * 0.1, s * 1.25, s * 0.4);
    circle(ctx, x - s * 0.6, y + s * 0.3, s * 0.2, "#fff");
    circle(ctx, x + s * 0.65, y + s * 0.3, s * 0.2, "#fff");
    ctx.restore();
  }
  function roundTree(ctx, x, y, s, colors) {
    ctx.fillStyle = "#8a6243";
    ctx.fillRect(x - s * 0.06, y - s * 0.55, s * 0.12, s * 0.6);
    circle(ctx, x - s * 0.28, y - s * 0.62, s * 0.3, colors[1]);
    circle(ctx, x + s * 0.28, y - s * 0.62, s * 0.3, colors[2]);
    circle(ctx, x, y - s * 0.86, s * 0.38, colors[0]);
    circle(ctx, x - s * 0.12, y - s * 0.96, s * 0.13, "rgba(255,255,255,.28)");
  }
  function pine(ctx, x, y, s) {
    ctx.fillStyle = "#7a5a40";
    ctx.fillRect(x - s * 0.05, y - s * 0.2, s * 0.1, s * 0.25);
    for (let i = 0; i < 3; i++) {
      const top = y - s * (1.15 - i * 0.28);
      const half = s * (0.22 + i * 0.1);
      const bottom = top + s * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half, bottom);
      ctx.lineTo(x - half, bottom);
      ctx.closePath();
      ctx.fillStyle = "#6c9a86";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half * 0.55, top + s * 0.24);
      ctx.lineTo(x, top + s * 0.17);
      ctx.lineTo(x - half * 0.55, top + s * 0.24);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
  }
  function leaf(ctx, s, color) {
    ctx.beginPath();
    ctx.moveTo(-s, 0);
    ctx.quadraticCurveTo(0, -s * 0.8, s, 0);
    ctx.quadraticCurveTo(0, s * 0.8, -s, 0);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawScene(ctx, w, h, season, t) {
    const p = PAL[season] || PAL.autumn;
    const u = Math.min(w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, p.sky[0]);
    g.addColorStop(0.72, p.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const ox = w * 0.78, oy = h * 0.19, or = u * 0.08;
    const glow = ctx.createRadialGradient(ox, oy, or * 0.6, ox, oy, or * 3.2);
    glow.addColorStop(0, `rgba(${p.glow},.6)`);
    glow.addColorStop(1, `rgba(${p.glow},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(ox - or * 4, oy - or * 4, or * 8, or * 8);
    circle(ctx, ox, oy, or, p.orb);

    const drift = (t * 0.004) % 1.4;
    cloud(ctx, ((0.18 + drift) % 1.4 - 0.2) * w, h * 0.16, u * 0.11, 0.85);
    cloud(ctx, ((0.62 + drift * 0.6) % 1.4 - 0.2) * w, h * 0.3, u * 0.075, 0.7);
    cloud(ctx, ((1.02 + drift * 0.8) % 1.4 - 0.2) * w, h * 0.1, u * 0.06, 0.6);

    if (season === "summer") {
      const top = h * 0.55;
      const sea = ctx.createLinearGradient(0, top, 0, h * 0.8);
      sea.addColorStop(0, "#69c4e4");
      sea.addColorStop(1, "#3f9fcf");
      ctx.fillStyle = sea;
      ctx.fillRect(0, top, w, h - top);
      ctx.strokeStyle = "rgba(255,255,255,.55)";
      ctx.lineWidth = Math.max(1, u * 0.006);
      ctx.lineCap = "round";
      for (let r = 0; r < 4; r++) {
        const y = top + (h * 0.2 * (r + 0.6)) / 4;
        for (let i = 0; i < 6; i++) {
          const x = ((rnd(i, r + 1) + t * 0.01 * (r % 2 ? 1 : -1)) % 1 + 1) % 1 * w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + u * 0.03, y - u * 0.012, x + u * 0.06, y);
          ctx.stroke();
        }
      }
      for (let i = 0; i < 14; i++) {
        const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + i * 1.7));
        circle(ctx, rnd(i, 7) * w, top + rnd(i, 8) * h * 0.18, u * 0.004, `rgba(255,255,255,${a.toFixed(2)})`);
      }
      hill(ctx, w, h, h * 0.8, h * 0.025, 2.2, 0.6, p.hills[0]);
      hill(ctx, w, h, h * 0.88, h * 0.02, 1.6, 2.4, p.hills[2]);
      const px = w * 0.2, py = hillY(px, w, h * 0.8, h * 0.025, 2.2, 0.6) + u * 0.03, ps = u * 0.2;
      ctx.strokeStyle = "#9a7a55";
      ctx.lineWidth = ps * 0.035;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py - ps);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(px, py - ps);
        ctx.arc(px, py - ps * 0.98, ps * 0.62, Math.PI + (i * Math.PI) / 6, Math.PI + ((i + 1) * Math.PI) / 6);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? "#fffaf0" : "#f08a7a";
        ctx.fill();
      }
      for (let i = 0; i < 9; i++) {
        circle(ctx, rnd(i, 21) * w, h * (0.9 + rnd(i, 22) * 0.09), u * 0.005, "rgba(190,150,90,.35)");
      }
    } else {
      const H = [
        [h * 0.62, h * 0.05, 2.0, 0.4],
        [h * 0.72, h * 0.045, 2.6, 2.2],
        [h * 0.86, h * 0.03, 1.5, 4.1]
      ];
      hill(ctx, w, h, H[0][0], H[0][1], H[0][2], H[0][3], p.hills[0]);
      const back = [0.07, 0.3, 0.52, 0.93];
      const mid = [0.16, 0.42, 0.68, 0.86];
      const spring = [["#f6b3c9", "#f9c8d7", "#f3a2bd"], ["#f9c8d7", "#f6b3c9", "#fbd7e1"]];
      const autumn = [["#e2693c", "#ee8a3c", "#d9542f"], ["#f2bf42", "#f0a23a", "#f6d268"], ["#d9542f", "#e2693c", "#ee8a3c"]];
      back.forEach((fx, i) => {
        const x = fx * w, y = hillY(x, w, H[0][0], H[0][1], H[0][2], H[0][3]) + u * 0.01;
        const s = u * (0.1 + rnd(i, 3) * 0.03);
        if (season === "winter") pine(ctx, x, y, s * 1.1);
        else roundTree(ctx, x, y, s, season === "spring" ? spring[i % 2] : autumn[i % 3]);
      });
      hill(ctx, w, h, H[1][0], H[1][1], H[1][2], H[1][3], p.hills[1]);
      mid.forEach((fx, i) => {
        const x = fx * w, y = hillY(x, w, H[1][0], H[1][1], H[1][2], H[1][3]) + u * 0.012;
        const s = u * (0.14 + rnd(i, 5) * 0.04);
        if (season === "winter") pine(ctx, x, y, s * 1.1);
        else roundTree(ctx, x, y, s, season === "spring" ? spring[(i + 1) % 2] : autumn[(i + 1) % 3]);
      });
      hill(ctx, w, h, H[2][0], H[2][1], H[2][2], H[2][3], p.hills[2]);
      for (let i = 0; i < 16; i++) {
        const x = rnd(i, 11) * w;
        const y = hillY(x, w, H[2][0], H[2][1], H[2][2], H[2][3]) + (0.02 + rnd(i, 12) * 0.1) * h;
        if (season === "spring") {
          circle(ctx, x, y, u * 0.008, ["#ffffff", "#ffe37a", "#f7a8c2"][i % 3]);
        } else if (season === "autumn") {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rnd(i, 13) * 6);
          leaf(ctx, u * 0.012, ["#e2693c", "#f2bf42", "#d9542f"][i % 3]);
          ctx.restore();
        } else {
          circle(ctx, x, y, u * 0.004, "rgba(170,195,230,.6)");
        }
      }
    }

    if (season === "summer") return;
    const n = 26;
    for (let i = 0; i < n; i++) {
      const speed = 0.02 + rnd(i, 31) * 0.035;
      const y = ((rnd(i, 32) + t * speed) % 1) * h * 1.05 - h * 0.03;
      const x = (((rnd(i, 33) + Math.sin(t * (0.3 + rnd(i, 34) * 0.5) + i) * 0.03 + t * 0.006) % 1) + 1) % 1 * w;
      const s = u * (0.006 + rnd(i, 35) * 0.008);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * (0.4 + rnd(i, 36)) + i);
      if (season === "spring") {
        ctx.globalAlpha = 0.9;
        leaf(ctx, s * 1.2, i % 3 ? "#f7b6cb" : "#ffffff");
      } else if (season === "autumn") {
        ctx.globalAlpha = 0.92;
        leaf(ctx, s * 1.5, ["#e2693c", "#f2bf42", "#d9542f", "#ee8a3c"][i % 4]);
      } else {
        circle(ctx, 0, 0, s * 0.85, "rgba(255,255,255,.92)");
      }
      ctx.restore();
    }
  }

  /* 캐릭터 '몽글이': 둥근 곰 모양. 계절마다 소품이 바뀐다 */
  function drawMascot(ctx, cx, cy, s, season) {
    const line = "#5b4636";
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = s * 0.022;
    ctx.strokeStyle = line;
    const el = (x, y, rx, ry, fill, stroke) => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) ctx.stroke();
    };
    el(0, s * 0.45, s * 0.3, s * 0.035, "rgba(60,40,20,.14)");
    el(-s * 0.25, -s * 0.22, s * 0.1, s * 0.1, "#fff3dc", true);
    el(s * 0.25, -s * 0.22, s * 0.1, s * 0.1, "#fff3dc", true);
    el(-s * 0.25, -s * 0.22, s * 0.05, s * 0.05, "#f6c9c0");
    el(s * 0.25, -s * 0.22, s * 0.05, s * 0.05, "#f6c9c0");
    el(-s * 0.16, s * 0.42, s * 0.09, s * 0.045, "#fff3dc", true);
    el(s * 0.16, s * 0.42, s * 0.09, s * 0.045, "#fff3dc", true);
    el(0, s * 0.08, s * 0.38, s * 0.36, "#fff8ea", true);
    el(-s * 0.36, s * 0.14, s * 0.06, s * 0.09, "#fff3dc", true);
    el(s * 0.36, s * 0.14, s * 0.06, s * 0.09, "#fff3dc", true);
    el(-s * 0.13, s * 0.02, s * 0.028, s * 0.034, line);
    el(s * 0.13, s * 0.02, s * 0.028, s * 0.034, line);
    el(-s * 0.14, s * 0.008, s * 0.009, s * 0.009, "#fff");
    el(s * 0.12, s * 0.008, s * 0.009, s * 0.009, "#fff");
    el(-s * 0.23, s * 0.11, s * 0.055, s * 0.035, "rgba(244,150,150,.55)");
    el(s * 0.23, s * 0.11, s * 0.055, s * 0.035, "rgba(244,150,150,.55)");
    el(0, s * 0.075, s * 0.022, s * 0.015, line);
    ctx.beginPath();
    ctx.arc(-s * 0.03, s * 0.095, s * 0.03, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.03, s * 0.095, s * 0.03, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    if (season === "spring") {
      const fx = s * 0.2, fy = -s * 0.3;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        el(fx + Math.cos(a) * s * 0.055, fy + Math.sin(a) * s * 0.055, s * 0.045, s * 0.045, "#f7a8c2", true);
      }
      el(fx, fy, s * 0.032, s * 0.032, "#ffe37a", true);
    } else if (season === "summer") {
      el(0, -s * 0.24, s * 0.4, s * 0.075, "#ecc87a", true);
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.26, s * 0.22, s * 0.17, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = "#f3d58e";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e9756a";
      ctx.fillRect(-s * 0.215, -s * 0.3, s * 0.43, s * 0.04);
    } else if (season === "autumn") {
      ctx.beginPath();
      ctx.ellipse(0, s * 0.27, s * 0.3, s * 0.07, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#c9573f";
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.12, s * 0.29);
      ctx.lineTo(s * 0.2, s * 0.44);
      ctx.lineTo(s * 0.08, s * 0.44);
      ctx.closePath();
      ctx.fillStyle = "#c9573f";
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(-s * 0.43, s * 0.03);
      ctx.rotate(-0.7);
      leaf(ctx, s * 0.09, "#ee8a3c");
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.2, s * 0.27, s * 0.22, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = "#d9645a";
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.2, s * 0.29, s * 0.05, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#fffdf7";
      ctx.fill();
      ctx.stroke();
      el(0, -s * 0.43, s * 0.06, s * 0.06, "#fffdf7", true);
      ctx.beginPath();
      ctx.ellipse(0, s * 0.27, s * 0.3, s * 0.07, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#6f8fc9";
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  return { PAL, drawScene, drawMascot };
})();

const Board = (() => {
  const ASPECT = { phone: 9 / 19.5, desktop: 16 / 9, square: 1 };
  const SIZES = {
    phone: [[1290, 2796, "아이폰 큰 화면"], [1170, 2532, "아이폰 기본"], [1080, 2400, "안드로이드"]],
    desktop: [[1920, 1080, "FHD"], [2560, 1440, "QHD"], [3840, 2160, "4K"]],
    square: [[2048, 2048, "정사각"]]
  };
  const BODY = '"Pretendard","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const DISP = '"Jua",' + BODY;
  const INK = "#2a2724", SUB = "#7a746b", RED = "#d2544b", BLUE = "#3f77c6";
  const ACCENT = { spring: "#e0789a", summer: "#2f97c1", autumn: "#d9803f", winter: "#6b86c4" };

  const SOFT = { spring: "#fbe3ea", summer: "#d9eef6", autumn: "#f6e3cf", winter: "#e1e8f6" };
  /** 기본 틀: 단색 배경에 '오늘·내일' 위젯. 사진과 나머지 위젯은 사용자가 더한다 */
  function defaults(aspect, season) {
    const w = (type, x, y, size) => ({ id: U.uid() + type, type, x, y, w: size, rot: 0 });
    let widgets;
    if (aspect === "phone") widgets = [w("agenda", 0.5, 0.2, 0.88)];
    else if (aspect === "square") widgets = [w("agenda", 0.5, 0.26, 0.86)];
    else widgets = [w("agenda", 0.3, 0.3, 0.92), w("month", 0.8, 0.5, 0.56)];
    return { v: 2, aspect, bg: { type: "color", season: "auto", color: SOFT[season] || SOFT.autumn, photo: null, dim: 0 }, widgets };
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function card(ctx, w, h, fill) {
    ctx.save();
    ctx.shadowColor = "rgba(70,45,20,.2)";
    ctx.shadowBlur = w * 0.07;
    ctx.shadowOffsetY = w * 0.022;
    rr(ctx, -w / 2, -h / 2, w, h, w * 0.075);
    ctx.fillStyle = fill || "rgba(255,253,248,.93)";
    ctx.fill();
    ctx.restore();
  }
  function fit(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    let s = text;
    while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  }
  function cover(ctx, im, x, y, w, h) {
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const sw = w / k, sh = h / k;
    ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }

  const DRAW = {
    agenda(ctx, w, wd, env) {
      const n = Math.min(4, Math.max(env.items.length, env.items2.length));
      const h = w * Math.max(0.44, 0.27 + n * 0.085);
      card(ctx, w, h, "rgba(38,38,46,.95)");
      const top = -h / 2;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      [["오늘", env.today, env.items], ["내일", env.tomorrow, env.items2]].forEach(([label, date, items], c) => {
        const x = -w * 0.44 + c * w * 0.46, d = U.parse(date);
        ctx.fillStyle = "#ffffff";
        ctx.font = `600 ${w * 0.05}px ${BODY}`;
        ctx.fillText(label, x, top + w * 0.1);
        ctx.fillStyle = "rgba(255,255,255,.55)";
        ctx.font = `400 ${w * 0.034}px ${BODY}`;
        ctx.fillText(`${d.getMonth() + 1}월 ${d.getDate()}일 (${U.DOW[d.getDay()]})`, x, top + w * 0.152);
        if (!items.length) {
          ctx.fillStyle = "rgba(255,255,255,.45)";
          ctx.font = `400 ${w * 0.036}px ${BODY}`;
          ctx.fillText("일정 없음", x, top + w * 0.238);
          return;
        }
        items.slice(0, 4).forEach((it, i) => {
          const y = top + w * 0.238 + i * w * 0.085;
          rr(ctx, x, y - w * 0.036, w * 0.009, w * 0.046, w * 0.0045);
          ctx.fillStyle = it.color;
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.font = `400 ${w * 0.04}px ${BODY}`;
          ctx.fillText(fit(ctx, it.title, w * 0.37), x + w * 0.03, y);
        });
      });
      return h;
    },
    date(ctx, w, wd, env) {
      const h = w * 0.56;
      card(ctx, w, h);
      const d = env.now, dow = d.getDay();
      const hol = env.holiday(env.today);
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.fillStyle = ACCENT[env.season];
      ctx.font = `400 ${w * 0.36}px ${DISP}`;
      const num = String(d.getDate());
      ctx.fillText(num, -w * 0.42, h * 0.27);
      const nx = -w * 0.42 + ctx.measureText(num).width + w * 0.05;
      ctx.fillStyle = SUB;
      ctx.font = `600 ${w * 0.062}px ${BODY}`;
      ctx.fillText(`${d.getFullYear()}년 ${d.getMonth() + 1}월`, nx, -h * 0.12);
      ctx.fillStyle = dow === 0 || hol ? RED : dow === 6 ? BLUE : INK;
      ctx.font = `400 ${w * 0.12}px ${DISP}`;
      ctx.fillText(U.DOW[dow] + "요일", nx, h * 0.12);
      if (hol) {
        ctx.fillStyle = RED;
        ctx.font = `600 ${w * 0.052}px ${BODY}`;
        ctx.fillText(fit(ctx, hol, w * 0.45), nx, h * 0.27);
      }
      return h;
    },
    month(ctx, w, wd, env) {
      const d = env.now, y = d.getFullYear(), m = d.getMonth();
      const grid = U.monthGrid(y, m, env.weekStart);
      const rows = grid.length / 7;
      const h = w * (0.34 + rows * 0.118);
      card(ctx, w, h);
      const left = -w * 0.42, cw = (w * 0.84) / 7, top = -h / 2;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = INK;
      ctx.font = `400 ${w * 0.1}px ${DISP}`;
      const title = `${m + 1}월`;
      ctx.fillText(title, left + cw * 0.15, top + w * 0.15);
      const tw = ctx.measureText(title).width;
      ctx.fillStyle = SUB;
      ctx.font = `400 ${w * 0.05}px ${BODY}`;
      ctx.fillText(String(y), left + cw * 0.15 + tw + w * 0.03, top + w * 0.148);
      ctx.textAlign = "center";
      ctx.font = `600 ${w * 0.046}px ${BODY}`;
      for (let i = 0; i < 7; i++) {
        const dw = (env.weekStart + i) % 7;
        ctx.fillStyle = dw === 0 ? RED : dw === 6 ? BLUE : SUB;
        ctx.fillText(U.DOW[dw], left + cw * (i + 0.5), top + w * 0.25);
      }
      const rh = w * 0.118;
      grid.forEach((s, i) => {
        const dd = U.parse(s);
        if (dd.getMonth() !== m) return;
        const cx = left + cw * ((i % 7) + 0.5);
        const cy = top + w * 0.335 + Math.floor(i / 7) * rh;
        const dw = dd.getDay();
        const isToday = s === env.today;
        if (isToday) {
          ctx.beginPath();
          ctx.arc(cx, cy - w * 0.019, w * 0.05, 0, Math.PI * 2);
          ctx.fillStyle = ACCENT[env.season];
          ctx.fill();
        }
        ctx.fillStyle = isToday ? "#fff" : dw === 0 || env.holiday(s) ? RED : dw === 6 ? BLUE : INK;
        ctx.font = `${isToday ? 600 : 400} ${w * 0.056}px ${BODY}`;
        ctx.fillText(String(dd.getDate()), cx, cy);
        if (env.marks.has(s) && !isToday) {
          ctx.beginPath();
          ctx.arc(cx, cy + w * 0.026, w * 0.009, 0, Math.PI * 2);
          ctx.fillStyle = ACCENT[env.season];
          ctx.fill();
        }
      });
      return h;
    },
    today(ctx, w, wd, env) {
      const items = env.items.slice(0, 4);
      const n = Math.max(1, items.length);
      const h = w * (0.26 + n * 0.125);
      card(ctx, w, h);
      const left = -w * 0.42, top = -h / 2;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = INK;
      ctx.font = `400 ${w * 0.085}px ${DISP}`;
      ctx.fillText("오늘", left, top + w * 0.15);
      if (env.items.length > 4) {
        ctx.fillStyle = SUB;
        ctx.textAlign = "right";
        ctx.font = `400 ${w * 0.05}px ${BODY}`;
        ctx.fillText(`외 ${env.items.length - 4}개`, w * 0.42, top + w * 0.145);
        ctx.textAlign = "left";
      }
      if (!items.length) {
        ctx.fillStyle = SUB;
        ctx.font = `400 ${w * 0.058}px ${BODY}`;
        ctx.fillText("일정이 없는 하루예요", left, top + w * 0.29);
        return h;
      }
      items.forEach((it, i) => {
        const y = top + w * 0.28 + i * w * 0.125;
        ctx.beginPath();
        ctx.arc(left + w * 0.02, y - w * 0.02, w * 0.017, 0, Math.PI * 2);
        ctx.fillStyle = it.color || ACCENT[env.season];
        ctx.fill();
        ctx.fillStyle = it.done ? SUB : INK;
        ctx.font = `600 ${w * 0.058}px ${BODY}`;
        ctx.fillText(fit(ctx, it.title, w * 0.5), left + w * 0.065, y);
        ctx.fillStyle = SUB;
        ctx.textAlign = "right";
        ctx.font = `400 ${w * 0.048}px ${BODY}`;
        ctx.fillText(it.time, w * 0.42, y);
        ctx.textAlign = "left";
      });
      return h;
    },
    mascot(ctx, w, wd, env) {
      Scene.drawMascot(ctx, 0, 0, w, env.season);
      return w;
    },
    text(ctx, w, wd) {
      const fs = w * 0.13;
      ctx.font = `400 ${fs}px ${DISP}`;
      const tone = wd.tone || "card";
      const pad = tone === "card" ? w * 0.09 : 0;
      const lines = [];
      String(wd.text || "오늘도 한 걸음").split("\n").slice(0, 8).forEach((raw) => {
        let cur = "";
        for (const ch of raw) {
          if (ctx.measureText(cur + ch).width > w - pad * 2 && cur) { lines.push(cur); cur = ch; } else cur += ch;
        }
        lines.push(cur);
      });
      const h = lines.length * fs * 1.36 + pad * 2;
      if (tone === "card") card(ctx, w, h);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.save();
      if (tone !== "card") {
        ctx.shadowColor = tone === "light" ? "rgba(0,0,0,.35)" : "rgba(255,255,255,.7)";
        ctx.shadowBlur = fs * 0.25;
      }
      ctx.fillStyle = tone === "light" ? "#ffffff" : INK;
      lines.forEach((ln, i) => ctx.fillText(ln, 0, -h / 2 + pad + fs * 0.68 + i * fs * 1.36));
      ctx.restore();
      return h;
    },
    photo(ctx, w, wd, env) {
      const shape = wd.shape || "card";
      const ar = shape === "circle" ? 1 : U.clamp(wd.ar || 1, 0.3, 3);
      const im = env.img(wd.src);
      const b = shape === "card" ? w * 0.045 : 0;
      const h = (w - b * 2) * ar + b * 2;
      ctx.save();
      ctx.shadowColor = "rgba(50,35,20,.28)";
      ctx.shadowBlur = w * 0.07;
      ctx.shadowOffsetY = w * 0.025;
      if (shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, w / 2, 0, Math.PI * 2); } else rr(ctx, -w / 2, -h / 2, w, h, w * 0.06);
      ctx.fillStyle = "#fffdf8";
      ctx.fill();
      ctx.restore();
      ctx.save();
      if (shape === "circle") { ctx.beginPath(); ctx.arc(0, 0, w / 2 - w * 0.02, 0, Math.PI * 2); } else rr(ctx, -w / 2 + b, -h / 2 + b, w - b * 2, h - b * 2, w * 0.04);
      ctx.clip();
      if (im) cover(ctx, im, -w / 2 + b, -h / 2 + b, w - b * 2, h - b * 2);
      else { ctx.fillStyle = "#ece6da"; ctx.fillRect(-w / 2, -h / 2, w, h); }
      ctx.restore();
      return h;
    }
  };

  /** 홈 화면 한 장을 그리고, 위젯마다 차지한 자리를 돌려준다 */
  function render(ctx, W, H, board, env) {
    const bg = board.bg || {};
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (bg.type === "photo" && bg.photo && env.img(bg.photo)) {
      cover(ctx, env.img(bg.photo), 0, 0, W, H);
    } else if (bg.type === "color" || bg.type === "photo") {
      ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(bg.color || "") ? bg.color : "#f6e3cf";
      ctx.fillRect(0, 0, W, H);
    } else {
      Scene.drawScene(ctx, W, H, env.season, env.t);
    }
    const dim = Number(bg.dim) || 0;
    if (dim) {
      ctx.fillStyle = dim < 0 ? `rgba(0,0,0,${Math.min(0.6, -dim / 100)})` : `rgba(255,255,255,${Math.min(0.6, dim / 100)})`;
      ctx.fillRect(0, 0, W, H);
    }
    const unit = Math.min(W, H);
    const layout = {};
    for (const wd of board.widgets || []) {
      const draw = DRAW[wd.type];
      if (!draw) continue;
      const w = wd.w * unit;
      ctx.save();
      ctx.translate(wd.x * W, wd.y * H);
      ctx.rotate(((wd.rot || 0) * Math.PI) / 180);
      const h = draw(ctx, w, wd, env);
      ctx.restore();
      layout[wd.id] = { cx: wd.x * W, cy: wd.y * H, w, h, rot: wd.rot || 0 };
    }
    ctx.restore();
    return layout;
  }

  return { ASPECT, SIZES, ACCENT, defaults, render };
})();
