// ===== Infografía =====
// Genera 3 imágenes PNG (Resumen · Desglose · Historial) con todos los partidos y torneos
// que cumplan los filtros elegidos (Año, Mes, Formato, Cancha, Compañero, Rival). Sin filtros = todo el historial.
// Todo se dibuja en <canvas> (sin librerías) y siempre en tema oscuro, igual que las imágenes de WhatsApp.
(function () {
  "use strict";

  // ---------- Constantes ----------
  const MESES = ["", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const MES_AB = ["", "Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  const ETAPAS = ["zona", "octavos", "cuartos", "semifinal", "final"];
  const ETAPA_LBL = { zona: "Zona", octavos: "Octavos", cuartos: "Cuartos", semifinal: "Semi", final: "Final" };

  // Paleta semántica
  const C = {
    bg: "#0d1117", bg2: "#0a0e14", panel: "#161b22", panel2: "#1c2230", track: "#222b38", border: "#2a313c",
    text: "#e6edf3", muted: "#8b949e", soft: "#9aa4b0",
    win: "#4ade80", winD: "#06210f", loss: "#f87171", lossD: "#2a0a0a",
    gold: "#fbbf24", silver: "#cbd5e1", bronze: "#d97706", blue: "#60a5fa"
  };
  const F_NUM = "'Barlow Condensed', 'Arial Narrow', sans-serif";
  const F_BODY = "Inter, system-ui, -apple-system, sans-serif";

  const LINEA_EFF = "#15803d";
  const W = 1080, PAD = 56, IW = W - PAD * 2, DPR = 2;

  const WA_ICON = '<svg viewBox="0 0 32 32" width="17" height="17" aria-hidden="true"> <path fill="currentColor" d="M16 3C9.4 3 4 8.4 4 15c0 2.1.6 4.2 1.6 6L4 27l6.2-1.6c1.7 1 3.7 1.5 5.8 1.5 6.6 0 12-5.4 12-12S22.6 3 16 3zm0 21.8c-1.9 0-3.7-.5-5.3-1.5l-.4-.2-3.7 1 1-3.6-.2-.4c-1-1.6-1.6-3.5-1.6-5.5C5.8 9.4 10.4 4.8 16 4.8S26.2 9.4 26.2 15 21.6 24.8 16 24.8zm5.6-7.3c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-.9 1.1-.2.2-.3.2-.6.1-.3-.2-1.3-.5-2.5-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6.1-.1.3-.3.4-.5.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.7-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.6-.4z" /> </svg>';

  // ---------- Estado ----------
  let P = [];            // partidos
  let T = [];            // torneos
  let tournamentMatches = new Map(); // fecha -> partidos de formato TORNEO
  const filters = { anio: [], mes: [], formato: [], cancha: [], companiero: [], rival: [] };
  const combos = {};
  let pagesOut = [];     // [{name, canvas}]
  let renderToken = 0;
  let timer = null;
  let bound = false;

  const $ = id => document.getElementById(id);

  // ====================================================================
  //  Datos y filtros
  // ====================================================================
  async function loadData() {
    const [p, t] = await Promise.all([
      window.APP_ENV.loadTable("partidos"),
      window.APP_ENV.loadTable("torneos")
    ]);
    P = p || [];
    T = t || [];
    tournamentMatches = new Map();
    P.forEach(m => {
      if (m.formato !== "TORNEO") return;
      if (!tournamentMatches.has(m.fecha)) tournamentMatches.set(m.fecha, []);
      tournamentMatches.get(m.fecha).push(m);
    });
  }

  // Cancha(s) donde se jugó un torneo: la de los partidos de formato TORNEO de esa fecha
  // (priorizando los del mismo compañero); si no hay, se usa el organizador.
  function torneoCanchas(t) {
    const ms = tournamentMatches.get(t.fecha) || [];
    const same = ms.filter(m => m.companiero === t.companiero);
    const src = same.length ? same : ms;
    const set = [...new Set(src.map(m => m.cancha).filter(Boolean))];
    return set.length ? set : (t.organizador ? [t.organizador] : []);
  }

  function uniqueSorted(list, key) {
    return [...new Set(list.map(m => m[key]).filter(v => v !== null && v !== undefined && v !== ""))]
      .sort((a, b) => String(a).localeCompare(String(b), "es", { numeric: true }));
  }

  const inF = (arr, v) => !arr.length || arr.includes(v);

  function applyFilters() {
    const f = filters;
    const ps = P.filter(m =>
      inF(f.anio, String(m.anio)) && inF(f.mes, String(m.mes)) &&
      inF(f.formato, m.formato) && inF(f.cancha, m.cancha) && inF(f.companiero, m.companiero) &&
      (!f.rival.length || splitRivals(m.rivales).some(r => f.rival.includes(r))));
    // Los torneos solo entran si el filtro Formato está vacío o incluye TORNEO
    // y no hay filtro Rival (los torneos no registran rivales)
    const incluyeTorneos = (!f.formato.length || f.formato.includes("TORNEO")) && !f.rival.length;
    const ts = !incluyeTorneos ? [] : T.filter(t =>
      inF(f.anio, String(t.anio)) && inF(f.mes, String(t.mes)) && inF(f.companiero, t.companiero) &&
      (!f.cancha.length || torneoCanchas(t).some(c => f.cancha.includes(c))));
    return { ps, ts };
  }

  function splitRivals(s) { return s ? s.split(" - ").map(x => x.trim()).filter(Boolean) : []; }

  function groupBy(list, keyFn) {
    const map = new Map();
    list.forEach(m => {
      const k = keyFn(m);
      if (k === null || k === undefined || k === "") return;
      const g = map.get(k) || { key: k, pg: 0, pp: 0, n: 0 };
      g.n++; if (m.resultado === "PG") g.pg++; else g.pp++;
      map.set(k, g);
    });
    return [...map.values()];
  }

  function streaks(seq) {
    let bw = 0, bl = 0, rw = 0, rl = 0;
    seq.forEach(m => {
      if (m.resultado === "PG") { rw++; rl = 0; if (rw > bw) bw = rw; }
      else { rl++; rw = 0; if (rl > bl) bl = rl; }
    });
    const last = seq[seq.length - 1];
    return { bw, bl, cur: last ? (last.resultado === "PG" ? rw : rl) : 0, curType: last ? last.resultado : null };
  }

  function buildModel(ps, ts) {
    const seq = [...ps].sort((a, b) => a.id - b.id);
    const pj = seq.length;
    const pg = seq.filter(m => m.resultado === "PG").length;
    const pp = pj - pg;

    // Meses contiguos entre el primero y el último partido
    const byMonth = new Map();
    seq.forEach(m => {
      const k = m.anio * 100 + m.mes;
      const g = byMonth.get(k) || { anio: m.anio, mes: m.mes, pg: 0, pp: 0, n: 0 };
      g.n++; if (m.resultado === "PG") g.pg++; else g.pp++;
      byMonth.set(k, g);
    });
    const months = [];
    if (byMonth.size) {
      const keys = [...byMonth.keys()].sort((a, b) => a - b);
      let y = Math.floor(keys[0] / 100), mo = keys[0] % 100;
      const endY = Math.floor(keys[keys.length - 1] / 100), endM = keys[keys.length - 1] % 100;
      while (y < endY || (y === endY && mo <= endM)) {
        months.push(byMonth.get(y * 100 + mo) || { anio: y, mes: mo, pg: 0, pp: 0, n: 0 });
        mo++; if (mo > 12) { mo = 1; y++; }
      }
    }

    // Rivales: cada partido cuenta una vez por rival individual
    const rivMap = new Map();
    seq.forEach(m => splitRivals(m.rivales).forEach(r => {
      const g = rivMap.get(r) || { key: r, pg: 0, pp: 0, n: 0 };
      g.n++; if (m.resultado === "PG") g.pg++; else g.pp++;
      rivMap.set(r, g);
    }));

    const dias = groupBy(seq, m => m.dia);
    dias.sort((a, b) => DIAS.indexOf(a.key) - DIAS.indexOf(b.key));
    const monthsByName = groupBy(seq, m => m.anio * 100 + m.mes).map(g => ({
      ...g, label: MES_AB[g.key % 100] + " " + Math.floor(g.key / 100)
    }));

    const campeon = ts.filter(t => t.puesto === "campeon").length;
    const sub = ts.filter(t => t.puesto === "subcampeon").length;
    const tercero = ts.filter(t => t.puesto === "tercero").length;
    const podios = campeon + sub + tercero;

    const fechas = seq.map(m => m.fecha).filter(Boolean).sort();
    const allDates = [...fechas, ...ts.map(t => t.fecha).filter(Boolean)].sort();

    return {
      ps: seq, ts: [...ts].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id),
      pj, pg, pp, eff: pj ? pg / pj : 0,
      st: streaks(seq),
      months, perMonth: months.length ? pj / months.length : 0,
      anios: groupBy(seq, m => String(m.anio)).sort((a, b) => a.key.localeCompare(b.key)),
      formatos: groupBy(seq, m => m.formato).sort((a, b) => b.n - a.n),
      canchas: groupBy(seq, m => m.cancha).sort((a, b) => b.n - a.n),
      dias,
      comps: groupBy(seq, m => m.companiero).sort((a, b) => b.n - a.n),
      rivs: [...rivMap.values()].sort((a, b) => b.n - a.n),
      monthsByName,
      first: fechas[0] || null, last: fechas[fechas.length - 1] || null,
      period: allDates.length ? [allDates[0], allDates[allDates.length - 1]] : null,
      tj: ts.length, campeon, sub, tercero, podios, tEff: ts.length ? podios / ts.length : 0
    };
  }

  // ====================================================================
  //  Utilidades de dibujo
  // ====================================================================
  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(ctx, x, y, w, h, o = {}) {
    rr(ctx, x, y, w, h, o.r ?? 20);
    ctx.fillStyle = o.fill || C.panel; ctx.fill();
    ctx.strokeStyle = o.stroke || C.border; ctx.lineWidth = 1; ctx.stroke();
  }
  function text(ctx, s, x, y, font, color, align) {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || "left"; ctx.textBaseline = "alphabetic";
    ctx.fillText(s, x, y);
  }
  function tw(ctx, s, font) { ctx.font = font; return ctx.measureText(s).width; }
  function fit(ctx, s, maxW, font) {
    ctx.font = font;
    s = String(s);
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  }
  function fd(iso) { // yyyy-mm-dd -> dd/mm/yy
    if (!iso) return "–";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y.slice(2)}`;
  }
  function fdl(iso) {
    if (!iso) return "–";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }
  const pct = v => Math.round(v * 100) + "%";
  const effColor = v => (v >= 0.5 ? C.win : C.loss);

  function background(ctx, H) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, C.bg); g.addColorStop(1, C.bg2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const rg = ctx.createRadialGradient(150, -40, 0, 150, -40, 560);
    rg.addColorStop(0, "rgba(74,222,128,0.16)"); rg.addColorStop(1, "rgba(74,222,128,0)");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    const rg2 = ctx.createRadialGradient(W, H, 0, W, H, 520);
    rg2.addColorStop(0, "rgba(248,113,113,0.07)"); rg2.addColorStop(1, "rgba(248,113,113,0)");
    ctx.fillStyle = rg2; ctx.fillRect(0, 0, W, H);
  }

  function filterTokens() {
    const out = [];
    const sum = (arr, map, singular, plural) => {
      const labels = arr.map(map);
      return labels.length <= 2 ? labels.join(", ") : `${labels.length} ${plural}`;
    };
    if (filters.anio.length) out.push("Año: " + sum(filters.anio, v => v, "", "años"));
    if (filters.mes.length) out.push("Mes: " + sum(filters.mes, v => MES_AB[+v], "", "meses"));
    if (filters.formato.length) out.push("Formato: " + sum(filters.formato, v => v, "", "formatos"));
    if (filters.cancha.length) out.push("Cancha: " + sum(filters.cancha, v => v, "", "canchas"));
    if (filters.companiero.length) out.push("Compañero: " + sum(filters.companiero, v => v, "", "compañeros"));
    if (filters.rival.length) out.push("Rival: " + sum(filters.rival, v => v, "", "rivales"));
    return out;
  }

  // Cabecera común. Devuelve la y donde puede empezar el contenido.
  function header(ctx, env, eyebrow, title) {
    text(ctx, eyebrow, PAD, 88, `600 22px ${F_BODY}`, C.win);
    text(ctx, title, PAD, 160, `700 74px ${F_NUM}`, C.text);
    const per = env.M.period
      ? `Federico Olego  ·  ${fdl(env.M.period[0])} al ${fdl(env.M.period[1])}`
      : "Federico Olego";
    text(ctx, per, PAD, 200, `500 22px ${F_BODY}`, C.muted);

    // Filtros como pills (en varias líneas si hace falta)
    const tokens = env.tokens.length ? env.tokens : ["Sin filtros · todo el historial"];
    const all = !env.tokens.length;
    let x = PAD, y = 226;
    const ph = 36, gap = 10;
    tokens.forEach(t => {
      const font = `600 17px ${F_BODY}`;
      const w = tw(ctx, t, font) + 28;
      if (x + w > W - PAD) { x = PAD; y += ph + gap; }
      rr(ctx, x, y, w, ph, ph / 2);
      ctx.fillStyle = all ? "rgba(74,222,128,0.12)" : C.panel2; ctx.fill();
      ctx.strokeStyle = all ? "rgba(74,222,128,0.45)" : C.border; ctx.lineWidth = 1; ctx.stroke();
      text(ctx, t, x + 14, y + 24, font, all ? C.win : C.text);
      x += w + gap;
    });
    return y + ph + 28;
  }

  function footer(ctx, env, y) {
    text(ctx, "Estadísticas de Pádel · Federico Olego", PAD, y + 28, `500 18px ${F_BODY}`, C.muted);
    text(ctx, `${env.pageNo} / ${env.total}`, W - PAD, y + 28, `600 18px ${F_BODY}`, C.muted, "right");
    return y + 64;
  }

  function cardTitle(ctx, x, y, label, color) {
    rr(ctx, x, y - 15, 5, 18, 2); ctx.fillStyle = color || C.win; ctx.fill();
    text(ctx, label, x + 16, y, `700 16px ${F_BODY}`, C.soft);
  }

  function legendDot(ctx, x, y, color, label, ring) {
    rr(ctx, x, y - 12, 14, 14, 4);
    ctx.fillStyle = color; ctx.fill();
    if (ring) { rr(ctx, x - 1, y - 13, 16, 16, 5); ctx.strokeStyle = C.gold; ctx.lineWidth = 2.5; ctx.stroke(); }
    text(ctx, label, x + 22, y, `500 15px ${F_BODY}`, C.muted);
    return x + 22 + tw(ctx, label, `500 15px ${F_BODY}`) + 22;
  }
  function legendWidth(ctx, items) {
    return items.reduce((s, it) => s + 22 + tw(ctx, it, `500 15px ${F_BODY}`) + 22, 0) - 22;
  }

  // ---- Tarjetas KPI ----
  function kpiRow(ctx, y, cards, h) {
    h = h || 118;
    const gap = 16, n = cards.length;
    const cw = (IW - gap * (n - 1)) / n;
    cards.forEach((c, i) => {
      const x = PAD + i * (cw + gap);
      panel(ctx, x, y, cw, h, { r: 18 });
      rr(ctx, x, y, 6, h, 3); ctx.fillStyle = c.color; ctx.fill();
      text(ctx, c.label, x + 22, y + 32, `600 14px ${F_BODY}`, C.muted);
      const vf = `700 ${c.size || 56}px ${F_NUM}`;
      text(ctx, fit(ctx, c.value, cw - 40, vf), x + 22, y + h - (c.sub ? 34 : 26), vf, c.color);
      if (c.sub) text(ctx, fit(ctx, c.sub, cw - 40, `500 14px ${F_BODY}`), x + 22, y + h - 14, `500 14px ${F_BODY}`, C.soft);
    });
    return y + h + 16;
  }

  // ---- Dona ganados / perdidos ----
  function donut(ctx, cx, cy, r, th, pg, pp) {
    const total = pg + pp;
    ctx.lineWidth = th; ctx.lineCap = "butt";
    if (!total) {
      ctx.strokeStyle = C.track; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      return;
    }
    const start = -Math.PI / 2;
    const gapA = pg && pp ? 0.045 : 0;
    const a1 = (pg / total) * Math.PI * 2;
    if (pg) {
      ctx.strokeStyle = C.win; ctx.beginPath();
      ctx.arc(cx, cy, r, start + gapA / 2, start + a1 - gapA / 2); ctx.stroke();
    }
    if (pp) {
      ctx.strokeStyle = C.loss; ctx.beginPath();
      ctx.arc(cx, cy, r, start + a1 + gapA / 2, start + Math.PI * 2 - gapA / 2); ctx.stroke();
    }
  }

  // ---- Barra horizontal ganados/perdidos ----
  function splitBar(ctx, x, y, w, h, pg, pp, scale) {
    const n = pg + pp;
    rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = C.track; ctx.fill();
    if (!n) return;
    const fw = Math.max(h, w * scale);
    const wW = fw * pg / n, lW = fw - wW;
    ctx.save();
    rr(ctx, x, y, fw, h, h / 2); ctx.clip();
    if (pg) { ctx.fillStyle = C.win; ctx.fillRect(x, y, wW, h); }
    if (pp) { ctx.fillStyle = C.loss; ctx.fillRect(x + wW, y, lW, h); }
    ctx.restore();
    const f = `700 13px ${F_BODY}`;
    if (pg && wW >= 26) text(ctx, String(pg), x + wW / 2, y + h - 5, f, C.winD, "center");
    if (pp && lW >= 26) text(ctx, String(pp), x + wW + lW / 2, y + h - 5, f, C.lossD, "center");
  }

  // ====================================================================
  //  PÁGINA 1 · Resumen general
  // ====================================================================
  function drawResumen(ctx, env) {
    const M = env.M;
    let y = header(ctx, env, "RENDIMIENTO TOTAL", "RESUMEN GENERAL");

    // --- Héroe: dona + cifras grandes
    const hh = 292;
    panel(ctx, PAD, y, IW, hh);
    const cx = PAD + 190, cy = y + hh / 2;
    donut(ctx, cx, cy, 106, 32, M.pg, M.pp);
    text(ctx, M.pj ? pct(M.eff) : "–", cx, cy + 20, `700 70px ${F_NUM}`, M.pj ? effColor(M.eff) : C.muted, "center");
    text(ctx, "EFECTIVIDAD", cx, cy + 46, `600 14px ${F_BODY}`, C.muted, "center");

    const bx = PAD + 400, bw = 270, bh = 112;
    const dif = M.pg - M.pp;
    const blocks = [
      { l: "PARTIDOS JUGADOS", v: String(M.pj), c: C.text },
      { l: "GANADOS", v: String(M.pg), c: C.win },
      { l: "PERDIDOS", v: String(M.pp), c: C.loss },
      { l: "DIFERENCIA", v: (dif > 0 ? "+" : "") + dif, c: dif > 0 ? C.win : dif < 0 ? C.loss : C.text }
    ];
    blocks.forEach((b, i) => {
      const x = bx + (i % 2) * bw, yy = y + 36 + Math.floor(i / 2) * (bh + 4);
      text(ctx, b.l, x, yy + 22, `600 14px ${F_BODY}`, C.muted);
      text(ctx, b.v, x, yy + 92, `700 84px ${F_NUM}`, b.c);
    });
    y += hh + 18;

    // --- KPIs
    const s = M.st;
    const curLbl = s.curType === "PG" ? "ganados seguidos" : s.curType === "PP" ? "perdidos seguidos" : "";
    y = kpiRow(ctx, y, [
      { label: "MEJOR RACHA", value: String(s.bw), sub: "ganados seguidos", color: C.win },
      { label: "PEOR RACHA", value: String(s.bl), sub: "perdidos seguidos", color: C.loss },
      { label: "RACHA ACTUAL", value: String(s.cur), sub: curLbl, color: s.curType === "PP" ? C.loss : C.win },
      { label: "PARTIDOS POR MES", value: M.perMonth.toFixed(1).replace(".", ","), sub: `en ${M.months.length} mes${M.months.length === 1 ? "" : "es"}`, color: C.blue }
    ]);
    y = kpiRow(ctx, y, [
      { label: "COMPAÑEROS", value: String(M.comps.length), size: 44, sub: "distintos", color: C.blue },
      { label: "RIVALES", value: String(M.rivs.length), size: 44, sub: "distintos", color: C.blue },
      { label: "PRIMER PARTIDO", value: fd(M.first), size: 46, color: C.soft },
      { label: "ÚLTIMO PARTIDO", value: fd(M.last), size: 46, color: C.soft }
    ], 104);

    // --- Forma reciente
    if (M.pj) {
      const n = Math.min(20, M.pj);
      const recent = M.ps.slice(-n);
      panel(ctx, PAD, y, IW, 118);
      cardTitle(ctx, PAD + 24, y + 36, `FORMA RECIENTE · ÚLTIMOS ${n}`);
      const sq = 34, gap = Math.min(12, (IW - 48 - sq * n) / Math.max(n - 1, 1));
      const total = sq * n + gap * (n - 1);
      let x = PAD + (IW - total) / 2;
      recent.forEach(m => {
        const win = m.resultado === "PG";
        rr(ctx, x, y + 58, sq, sq, 9); ctx.fillStyle = win ? C.win : C.loss; ctx.fill();
        text(ctx, win ? "G" : "P", x + sq / 2, y + 58 + 24, `700 18px ${F_BODY}`, win ? C.winD : C.lossD, "center");
        x += sq + gap;
      });
      y += 118 + 18;
    }

    // --- Evolución mensual
    if (M.months.length) {
      y = monthlyChart(ctx, y, M.months) + 18;
    }

    // --- Torneos
    if (M.tj) {
      panel(ctx, PAD, y, IW, 190);
      cardTitle(ctx, PAD + 24, y + 38, "TORNEOS", C.gold);
      const cells = [
        { l: "JUGADOS", v: String(M.tj), c: C.text },
        { l: "CAMPEÓN", v: String(M.campeon), c: C.gold, medal: C.gold },
        { l: "SUBCAMPEÓN", v: String(M.sub), c: C.silver, medal: C.silver },
        { l: "PODIOS", v: String(M.podios), c: C.text },
        { l: "% PODIOS", v: pct(M.tEff), c: M.tEff >= 0.5 ? C.win : C.gold }
      ];
      const cw = (IW - 48) / cells.length;
      cells.forEach((c, i) => {
        const x = PAD + 24 + i * cw;
        if (c.medal) {
          ctx.beginPath(); ctx.arc(x + 8, y + 82, 8, 0, Math.PI * 2); ctx.fillStyle = c.medal; ctx.fill();
          text(ctx, c.l, x + 24, y + 88, `600 14px ${F_BODY}`, C.muted);
        } else {
          text(ctx, c.l, x, y + 88, `600 14px ${F_BODY}`, C.muted);
        }
        text(ctx, c.v, x, y + 152, `700 66px ${F_NUM}`, c.c);
      });
      y += 190 + 18;
    }

    return footer(ctx, env, y);
  }

  function monthlyChart(ctx, y, months) {
    const h = 460;
    panel(ctx, PAD, y, IW, h);
    cardTitle(ctx, PAD + 24, y + 38, "EVOLUCIÓN MENSUAL · PARTIDOS Y EFECTIVIDAD");
    const lw = legendWidth(ctx, ["Ganados", "Perdidos", "Efectividad"]);
    let lx = PAD + IW - 24 - lw;
    lx = legendDot(ctx, lx, y + 38, C.win, "Ganados");
    lx = legendDot(ctx, lx, y + 38, C.loss, "Perdidos");
    legendDot(ctx, lx, y + 38, LINEA_EFF, "Efectividad");

    // Barras abajo y línea de efectividad arriba, para que no se pisen las etiquetas
    const bottom = y + h - 62;
    const plotH = 140;                    // alto de la barra más alta
    const effTop = y + 96;                // 100%
    const effBottom = bottom - plotH - 34; // 0%
    const puntos = [];
    const maxN = Math.max(...months.map(m => m.n), 1);
    const left = PAD + 24 + 34, right = PAD + IW - 24;

    // grilla
    [0, 0.5, 1].forEach(f => {
      const gy = bottom - plotH * f;
      ctx.strokeStyle = f === 0 ? "#3a4352" : "#222b38"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(left, gy); ctx.lineTo(right, gy); ctx.stroke();
      text(ctx, String(Math.round(maxN * f)), left - 10, gy + 5, `500 13px ${F_BODY}`, C.muted, "right");
    });

    const slot = (right - left) / months.length;
    const bw = Math.min(54, slot * 0.7);
    const fsz = slot < 36 ? 11 : 14; // con muchos meses se achica para que no se pisen
    months.forEach((m, i) => {
      const bx = left + slot * i + (slot - bw) / 2;
      const hw = plotH * m.pg / maxN, hl = plotH * m.pp / maxN;
      if (m.n) {
        ctx.save();
        rr(ctx, bx, bottom - hw - hl, bw, hw + hl, 8); ctx.clip();
        ctx.fillStyle = C.win; ctx.fillRect(bx, bottom - hw, bw, hw);
        ctx.fillStyle = C.loss; ctx.fillRect(bx, bottom - hw - hl, bw, hl);
        ctx.restore();
        const f = `700 14px ${F_BODY}`;
        if (hw >= 13) text(ctx, String(m.pg), bx + bw / 2, bottom - hw / 2 + 5, f, C.winD, "center");
        if (hl >= 13) text(ctx, String(m.pp), bx + bw / 2, bottom - hw - hl / 2 + 5, f, C.lossD, "center");
        text(ctx, String(m.n), bx + bw / 2, bottom - hw - hl - 8, `700 ${fsz + 3}px ${F_BODY}`, C.text, "center");
        const e = m.pg / m.n;
        puntos.push({ x: bx + bw / 2, y: effBottom - (effBottom - effTop) * e, e });
      } else {
        text(ctx, "–", bx + bw / 2, bottom - 6, `500 14px ${F_BODY}`, C.muted, "center");
      }
      text(ctx, MES_AB[m.mes], bx + bw / 2, bottom + 24, `600 15px ${F_BODY}`, C.soft, "center");
      if (i === 0 || m.mes === 1) text(ctx, String(m.anio), bx + bw / 2, bottom + 44, `500 13px ${F_BODY}`, C.muted, "center");
    });
    effLine(ctx, puntos, fsz);
    return y + h;
  }

  // Línea de efectividad: misma lógica que en Partidos / Torneos (curva suave,
  // punto verde si >= 50% y rojo si no, porcentaje arriba de cada punto).
  // Los meses sin partidos no tienen punto: la línea une los meses jugados.
  function effLine(ctx, pts, fsz) {
    if (!pts.length) return;
    // Puntos de control con el mismo cálculo que usa Chart.js para tension 0.35
    const ctrl = pts.map((p, i) => {
      const a = pts[i - 1] || p, b = pts[i + 1] || p;
      const d1 = Math.hypot(p.x - a.x, p.y - a.y), d2 = Math.hypot(b.x - p.x, b.y - p.y);
      const sum = d1 + d2 || 1;
      const f1 = 0.35 * d1 / sum, f2 = 0.35 * d2 / sum;
      return {
        prev: { x: p.x - f1 * (b.x - a.x), y: p.y - f1 * (b.y - a.y) },
        next: { x: p.x + f2 * (b.x - a.x), y: p.y + f2 * (b.y - a.y) }
      };
    });
    ctx.save();
    ctx.strokeStyle = LINEA_EFF; ctx.lineWidth = 3; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const c1 = ctrl[i - 1].next, c2 = ctrl[i].prev;
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, pts[i].x, pts[i].y);
    }
    ctx.stroke();
    pts.forEach(p => {
      ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = p.e >= 0.5 ? "#15803d" : "#b91c1c"; ctx.fill();
    });
    ctx.font = `700 ${fsz}px ${F_BODY}`;
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.lineWidth = 4; ctx.strokeStyle = C.panel; // halo: la línea no tacha el número
    pts.forEach(p => {
      ctx.strokeText(pct(p.e), p.x, p.y - 11);
      ctx.fillStyle = effColor(p.e); ctx.fillText(pct(p.e), p.x, p.y - 11);
    });
    ctx.restore();
  }

  // ====================================================================
  //  PÁGINA 2 · Desglose
  // ====================================================================
  function drawDesglose(ctx, env) {
    const M = env.M;
    let y = header(ctx, env, "ANÁLISIS", "DESGLOSE");

    // --- Destacados
    const best = (rows, min) => {
      const ok = rows.filter(r => r.n >= min);
      if (!ok.length) return null;
      return ok.sort((a, b) => (b.pg / b.n) - (a.pg / a.n) || b.n - a.n)[0];
    };
    const cards = [];
    const bc = best(M.comps, 5), bca = best(M.canchas, 5), bm = best(M.monthsByName, 5);
    if (bc) cards.push({ label: "MEJOR COMPAÑERO", value: bc.key, sub: `${pct(bc.pg / bc.n)} · ${bc.pg}G - ${bc.pp}P`, color: C.win });
    if (bca) cards.push({ label: "MEJOR CANCHA", value: bca.key, sub: `${pct(bca.pg / bca.n)} · ${bca.pg}G - ${bca.pp}P`, color: C.win });
    if (bm) cards.push({ label: "MEJOR MES", value: bm.label, sub: `${pct(bm.pg / bm.n)} · ${bm.pg}G - ${bm.pp}P`, color: C.win });
    if (M.rivs.length) { const r = M.rivs[0]; cards.push({ label: "RIVAL MÁS FRECUENTE", value: r.key, sub: `${r.n} partidos · ${r.pg}G - ${r.pp}P`, color: C.blue }); }
    if (cards.length) {
      const gap = 16, cw = (IW - gap * (cards.length - 1)) / cards.length;
      cards.forEach((c, i) => {
        const x = PAD + i * (cw + gap), h = 112;
        panel(ctx, x, y, cw, h, { r: 18 });
        rr(ctx, x, y, 6, h, 3); ctx.fillStyle = c.color; ctx.fill();
        text(ctx, c.label, x + 22, y + 32, `600 13px ${F_BODY}`, C.muted);
        let sz = 32, vf = `700 ${sz}px ${F_NUM}`;
        while (sz > 20 && tw(ctx, c.value, vf) > cw - 36) { sz--; vf = `700 ${sz}px ${F_NUM}`; }
        text(ctx, fit(ctx, c.value, cw - 36, vf), x + 22, y + 72, vf, C.text);
        text(ctx, fit(ctx, c.sub, cw - 36, `600 14px ${F_BODY}`), x + 22, y + 98, `600 14px ${F_BODY}`, c.color);
      });
      y += 112 + 20;
    }

    // --- Tarjetas de barras (de a dos)
    const colW = (IW - 20) / 2;
    const row = (a, b) => {
      const rows = (r) => (r ? r.rows.length : 0);
      const h = 66 + Math.max(rows(a), rows(b), 1) * 46 + 12;
      [a, b].forEach((card, i) => { if (card) barsCard(ctx, PAD + i * (colW + 20), y, colW, h, card); });
      y += h + 20;
    };
    const top8 = (arr, label) => ({ title: `${label}${arr.length > 8 ? ` · TOP 8 DE ${arr.length}` : ""}`, rows: arr.slice(0, 8) });
    row({ title: "POR AÑO", rows: M.anios }, { title: "POR FORMATO", rows: M.formatos });
    row({ title: "POR CANCHA", rows: M.canchas }, { title: "POR DÍA DE LA SEMANA", rows: M.dias });
    row(top8(M.comps, "COMPAÑEROS"), top8(M.rivs, "RIVALES"));

    // leyenda final
    let lx = PAD;
    lx = legendDot(ctx, lx, y + 14, C.win, "Ganados");
    lx = legendDot(ctx, lx, y + 14, C.loss, "Perdidos");
    text(ctx, "Largo de la barra = cantidad de partidos · % = efectividad", lx, y + 14, `500 15px ${F_BODY}`, C.muted);
    y += 34;

    return footer(ctx, env, y);
  }

  function barsCard(ctx, x, y, w, h, card) {
    panel(ctx, x, y, w, h);
    cardTitle(ctx, x + 22, y + 38, card.title);
    const rows = card.rows;
    if (!rows.length) { text(ctx, "Sin datos", x + 22, y + 90, `500 16px ${F_BODY}`, C.muted); return; }
    const maxN = Math.max(...rows.map(r => r.n), 1);
    const labelW = 142, statsW = 96;
    const barX = x + 22 + labelW + 8, barW = w - 22 - labelW - 8 - statsW - 22;
    rows.forEach((r, i) => {
      const ry = y + 66 + i * 46;
      const lf = `600 16px ${F_BODY}`;
      text(ctx, fit(ctx, r.label || r.key, labelW, lf), x + 22, ry + 20, lf, C.text);
      splitBar(ctx, barX, ry + 4, barW, 22, r.pg, r.pp, r.n / maxN);
      const e = r.pg / r.n;
      const ef = `700 17px ${F_BODY}`;
      text(ctx, pct(e), x + w - 22, ry + 21, ef, effColor(e), "right");
      text(ctx, r.n + " ·", x + w - 22 - tw(ctx, pct(e), ef) - 6, ry + 21, `500 15px ${F_BODY}`, C.muted, "right");
    });
  }

  // ====================================================================
  //  PÁGINA 3 · Historial (todos los partidos + torneos)
  // ====================================================================
  function drawHistorial(ctx, env) {
    const M = env.M;
    let y = header(ctx, env, "HISTORIAL COMPLETO", "PARTIDOS Y TORNEOS");

    if (M.pj) y = matchMap(ctx, y, M) + 20;
    if (M.tj) y = torneosTable(ctx, y, M) + 20;
    if (!M.pj && !M.tj) {
      text(ctx, "No hay partidos ni torneos con estos filtros.", PAD, y + 40, `500 24px ${F_BODY}`, C.muted);
      y += 90;
    }
    return footer(ctx, env, y);
  }

  function matchMap(ctx, y, M) {
    const chip = 22, gap = 6, labelW = 126;
    const areaX = PAD + 24 + labelW, areaW = IW - 48 - labelW;
    const perRow = Math.max(1, Math.floor((areaW + gap) / (chip + gap)));

    // agrupar por mes (cronológico)
    const groups = [];
    M.ps.forEach(m => {
      const k = m.anio * 100 + m.mes;
      let g = groups[groups.length - 1];
      if (!g || g.k !== k) { g = { k, anio: m.anio, mes: m.mes, list: [] }; groups.push(g); }
      g.list.push(m);
    });
    const rowsOf = g => Math.ceil(g.list.length / perRow);
    const gh = g => Math.max(rowsOf(g) * (chip + gap) - gap, 40) + 24;
    const bodyH = groups.reduce((s, g) => s + gh(g), 0);
    const h = 74 + bodyH + 22;

    panel(ctx, PAD, y, IW, h);
    cardTitle(ctx, PAD + 24, y + 38, `MAPA DE PARTIDOS · ${M.pj} EN TOTAL`);
    const lw = legendWidth(ctx, ["Ganado", "Perdido", "Torneo"]);
    let lx = PAD + IW - 24 - lw - 14;
    lx = legendDot(ctx, lx, y + 38, C.win, "Ganado");
    lx = legendDot(ctx, lx, y + 38, C.loss, "Perdido");
    legendDot(ctx, lx, y + 38, "#2d3646", "Torneo", true);

    let gy = y + 74;
    groups.forEach((g, gi) => {
      const pg = g.list.filter(m => m.resultado === "PG").length;
      if (gi > 0) {
        ctx.strokeStyle = "#222b38"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(PAD + 24, gy - 12); ctx.lineTo(PAD + IW - 24, gy - 12); ctx.stroke();
      }
      text(ctx, `${MES_AB[g.mes]} ${g.anio}`, PAD + 24, gy + 17, `700 17px ${F_BODY}`, C.text);
      text(ctx, `${pg}G · ${g.list.length - pg}P`, PAD + 24, gy + 37, `500 13px ${F_BODY}`, C.muted);
      g.list.forEach((m, i) => {
        const cx = areaX + (i % perRow) * (chip + gap);
        const cy = gy + Math.floor(i / perRow) * (chip + gap);
        const win = m.resultado === "PG";
        rr(ctx, cx, cy, chip, chip, 6); ctx.fillStyle = win ? C.win : C.loss; ctx.fill();
        if (m.formato === "TORNEO") {
          rr(ctx, cx - 1, cy - 1, chip + 2, chip + 2, 7); ctx.strokeStyle = C.gold; ctx.lineWidth = 2.5; ctx.stroke();
        }
      });
      gy += gh(g);
    });
    return y + h;
  }

  function torneosTable(ctx, y, M) {
    const rowH = 56, headH = 98;
    const h = headH + M.ts.length * rowH + 14;
    panel(ctx, PAD, y, IW, h);
    cardTitle(ctx, PAD + 24, y + 38, `TORNEOS · ${M.tj} EN TOTAL`, C.gold);

    // leyenda de etapas
    const lw = legendWidth(ctx, ["Superada", "Eliminado", "Campeón", "No jugada"]);
    let lx = PAD + IW - 24 - lw - 14;
    lx = legendDot(ctx, lx, y + 38, C.win, "Superada");
    lx = legendDot(ctx, lx, y + 38, C.loss, "Eliminado");
    lx = legendDot(ctx, lx, y + 38, C.gold, "Campeón");
    legendDot(ctx, lx, y + 38, "#2d3646", "No jugada");

    const X = { fecha: PAD + 24, torneo: PAD + 24 + 84, comp: PAD + 24 + 292, etapas: PAD + 24 + 466, puesto: PAD + 24 + 466 + 5 * 60 + 4 * 6 + 12 };
    const hf = `700 12px ${F_BODY}`;
    const hy = y + 82;
    text(ctx, "FECHA", X.fecha, hy, hf, C.muted);
    text(ctx, "TORNEO", X.torneo, hy, hf, C.muted);
    text(ctx, "COMPAÑERO", X.comp, hy, hf, C.muted);
    text(ctx, "ETAPAS", X.etapas, hy, hf, C.muted);
    text(ctx, "PUESTO", X.puesto, hy, hf, C.muted);

    M.ts.forEach((t, i) => {
      const ry = y + headH + i * rowH;
      ctx.strokeStyle = "#222b38"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(PAD + 24, ry - 6); ctx.lineTo(PAD + IW - 24, ry - 6); ctx.stroke();

      text(ctx, fd(t.fecha), X.fecha, ry + 28, `600 17px ${F_BODY}`, C.text);
      const cancha = torneoCanchas(t)[0];
      text(ctx, fit(ctx, t.organizador || "—", 196, `700 17px ${F_BODY}`), X.torneo, ry + 20, `700 17px ${F_BODY}`, C.text);
      const sub = [t.categoria, cancha && cancha !== t.organizador ? cancha : null].filter(Boolean).join(" · ");
      text(ctx, fit(ctx, sub, 196, `500 14px ${F_BODY}`), X.torneo, ry + 40, `500 14px ${F_BODY}`, C.muted);
      text(ctx, fit(ctx, t.companiero || "—", 166, `600 16px ${F_BODY}`), X.comp, ry + 28, `600 16px ${F_BODY}`, C.soft);

      // píldoras de etapas
      ETAPAS.forEach((et, k) => {
        const px = X.etapas + k * 66, py = ry + 8, pw = 60, ph = 28;
        const v = t[et];
        let fill = "#2d3646", color = "#6b7686", stroke = null;
        if (v === true) { fill = C.win; color = C.winD; }
        if (v === false) { fill = C.loss; color = C.lossD; }
        if (v === null || v === undefined) { fill = "transparent"; stroke = "#2d3646"; }
        rr(ctx, px, py, pw, ph, 8);
        if (fill !== "transparent") { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
        text(ctx, ETAPA_LBL[et], px + pw / 2, py + 19, `700 13px ${F_BODY}`, stroke ? "#4a5465" : color, "center");
      });

      // puesto
      const pw = 124, ph = 30, py = ry + 7;
      let label = "SIN PODIO", fill = null, color = C.muted, stroke = "#3a4352";
      if (t.puesto === "campeon") { label = "CAMPEÓN"; fill = C.gold; color = "#1a1300"; stroke = null; }
      else if (t.puesto === "subcampeon") { label = "SUBCAMPEÓN"; fill = C.silver; color = "#0f172a"; stroke = null; }
      else if (t.puesto === "tercero") { label = "TERCERO"; fill = C.bronze; color = "#1a0d00"; stroke = null; }
      rr(ctx, X.puesto, py, pw, ph, 15);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
      text(ctx, label, X.puesto + pw / 2, py + 20, `700 14px ${F_BODY}`, color, "center");
    });
    return y + h;
  }

  function drawEmpty(ctx, env) {
    let y = header(ctx, env, "RENDIMIENTO TOTAL", "SIN RESULTADOS");
    panel(ctx, PAD, y, IW, 220);
    text(ctx, "No hay partidos ni torneos con estos filtros.", W / 2, y + 112, `600 28px ${F_BODY}`, C.text, "center");
    text(ctx, "Probá sacando alguno de los filtros.", W / 2, y + 156, `500 20px ${F_BODY}`, C.muted, "center");
    return footer(ctx, env, y + 240);
  }

  // ====================================================================
  //  Render de páginas
  // ====================================================================
  function buildCanvas(drawFn, env) {
    const probe = document.createElement("canvas");
    probe.width = W; probe.height = 10;
    const H = Math.ceil(drawFn(probe.getContext("2d"), env));
    const cv = document.createElement("canvas");
    cv.width = W * DPR; cv.height = H * DPR;
    const ctx = cv.getContext("2d");
    ctx.scale(DPR, DPR);
    background(ctx, H);
    drawFn(ctx, env);
    return cv;
  }

  async function ensureFonts() {
    if (!document.fonts || !document.fonts.load) return;
    try {
      await Promise.all([
        document.fonts.load(`700 40px 'Barlow Condensed'`),
        document.fonts.load(`500 16px Inter`),
        document.fonts.load(`600 16px Inter`),
        document.fonts.load(`700 16px Inter`)
      ]);
    } catch (_) { /* si falla, usa la fuente de respaldo */ }
  }

  async function render() {
    const token = ++renderToken;
    const box = $("info-pages");
    if (!box) return;
    const { ps, ts } = applyFilters();
    const M = buildModel(ps, ts);
    $("info-status").textContent =
      `${M.pj} partido${M.pj === 1 ? "" : "s"} · ${M.tj} torneo${M.tj === 1 ? "" : "s"}`;
    await ensureFonts();
    if (token !== renderToken) return;

    const tokens = filterTokens();
    const defs = (!M.pj && !M.tj)
      ? [{ name: "sin-resultados", title: "Sin resultados", fn: drawEmpty }]
      : [
        { name: "resumen", title: "1 · Resumen general", fn: drawResumen },
        { name: "desglose", title: "2 · Desglose", fn: drawDesglose },
        { name: "historial", title: "3 · Historial", fn: drawHistorial }
      ];

    pagesOut = defs.map((d, i) => ({
      name: d.name, title: d.title,
      canvas: buildCanvas(d.fn, { M, tokens, pageNo: i + 1, total: defs.length })
    }));

    box.innerHTML = "";
    pagesOut.forEach((p, i) => {
      const wrap = document.createElement("div");
      wrap.className = "info-page";
      const bar = document.createElement("div");
      bar.className = "info-page-bar";
      bar.innerHTML = `<span class="info-page-title"></span><span class="info-page-btns">
        <button type="button" class="info-btn info-wa" data-share="${i}" title="Compartir esta imagen por WhatsApp" aria-label="Compartir esta imagen por WhatsApp">${WA_ICON}</button>
        <button type="button" class="info-btn" data-i="${i}">⬇️ Descargar PNG</button></span>`;
      bar.querySelector(".info-page-title").textContent = p.title;
      wrap.appendChild(bar);
      p.canvas.className = "info-canvas";
      wrap.appendChild(p.canvas);
      box.appendChild(wrap);
    });
    box.querySelectorAll("[data-i]").forEach(b =>
      b.addEventListener("click", () => download(+b.dataset.i)));
    box.querySelectorAll("[data-share]").forEach(b =>
      b.addEventListener("click", () => shareOne(+b.dataset.share)));

    const hasFiles = pagesOut.length > 0 && M.pj + M.tj > 0;
    $("info-dl-all").disabled = !hasFiles;
    const share = $("info-share");
    if (share) share.disabled = !hasFiles;
  }

  function scheduleRender() {
    clearTimeout(timer);
    timer = setTimeout(render, 120);
  }

  // ---------- Descarga / compartir ----------
  const toBlob = cv => new Promise(res => cv.toBlob(res, "image/png"));
  const fileName = (i) => `padel-infografia-${i + 1}-${pagesOut[i].name}.png`;

  async function download(i) {
    saveBlob(await toBlob(pagesOut[i].canvas), fileName(i));
  }

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function downloadAll() {
    for (let i = 0; i < pagesOut.length; i++) {
      await download(i);
      await new Promise(r => setTimeout(r, 350)); // espaciar para que el navegador no bloquee
    }
  }

  const toFile = async (cv, name) => new File([await toBlob(cv)], name, { type: "image/png" });
  const SHARE_TEXT = "Mi infografía de pádel 🎾";

  // Menú de compartir del celu. Si el navegador no puede compartir archivos, se descargan.
  // waLink: además abre WhatsApp con el texto, para adjuntar la imagen descargada.
  async function shareFiles(files, waLink) {
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files, text: SHARE_TEXT }); return; }
      catch (e) {
        if (e && e.name === "AbortError") return; // canceló el usuario
        console.error(e);
      }
    }
    for (const f of files) {
      saveBlob(f, f.name);
      await new Promise(r => setTimeout(r, 350));
    }
    if (waLink) window.open("https://wa.me/?text=" + encodeURIComponent(SHARE_TEXT), "_blank");
  }

  async function shareOne(i) {
    await shareFiles([await toFile(pagesOut[i].canvas, fileName(i))], true);
  }

  async function shareSeparate() {
    const files = [];
    for (let i = 0; i < pagesOut.length; i++) files.push(await toFile(pagesOut[i].canvas, fileName(i)));
    await shareFiles(files);
  }

  // Une las páginas en una sola imagen, una al lado de la otra.
  function combinedCanvas() {
    const gap = 24 * DPR;
    const cvs = pagesOut.map(p => p.canvas);
    const w = cvs.reduce((s, c) => s + c.width, 0) + gap * (cvs.length - 1);
    const h = Math.max(...cvs.map(c => c.height));
    // Los celulares no permiten canvas de más de ~16 megapíxeles
    const scale = Math.min(1, Math.sqrt(16e6 / (w * h)));
    const out = document.createElement("canvas");
    out.width = Math.floor(w * scale); out.height = Math.floor(h * scale);
    const ctx = out.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = C.bg2; ctx.fillRect(0, 0, w, h);
    let x = 0;
    cvs.forEach(c => { ctx.drawImage(c, x, 0); x += c.width + gap; });
    return out;
  }

  async function shareCombined() {
    await shareFiles([await toFile(combinedCanvas(), "padel-infografia-completa.png")], true);
  }

  // Pregunta cómo compartir: todo en una imagen o las 3 por separado.
  function askShare() {
    if (pagesOut.length < 2) { shareSeparate(); return; }
    let dlg = $("info-share-dialog");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "info-share-dialog";
      dlg.className = "info-dialog";
      dlg.setAttribute("aria-labelledby", "info-share-title");
      dlg.innerHTML = `
        <h3 id="info-share-title">¿Cómo querés compartir?</h3>
        <button type="button" class="info-choice" data-mode="one"><b>🖼️ Una sola imagen</b><span>Las 3 imágenes juntas en un solo archivo</span></button>
        <button type="button" class="info-choice" data-mode="many"><b>🗂️ 3 imágenes separadas</b><span>Resumen, Desglose e Historial, como hasta ahora</span></button>
        <button type="button" class="info-btn info-dialog-cancel">Cancelar</button>`;
      document.body.appendChild(dlg);
      dlg.addEventListener("click", e => {
        if (e.target === dlg) return dlg.close(); // click afuera
        const choice = e.target.closest("[data-mode]");
        if (choice) {
          dlg.close();
          if (choice.dataset.mode === "one") shareCombined(); else shareSeparate();
        } else if (e.target.closest(".info-dialog-cancel")) dlg.close();
      });
    }
    dlg.showModal();
  }

  // ====================================================================
  //  Combos de filtros (misma UI que Partidos / Torneos)
  // ====================================================================
  function setupCombo(comboId, items, key, placeholder) {
    const root = $(comboId);
    if (!root) return;
    if (combos[comboId]) {       // ya existía: solo refrescar opciones
      combos[comboId].items = items;
      // descartar selecciones que ya no existen
      filters[key] = filters[key].filter(v => items.some(([val]) => val === v));
      renderList(comboId, "");
      updateInput(comboId);
      return;
    }
    const c = {
      root, key, placeholder, items,
      input: root.querySelector(".combo-input"),
      search: root.querySelector(".combo-search"),
      list: root.querySelector(".combo-list"),
      hasSearch: root.dataset.search === "1"
    };
    combos[comboId] = c;
    c.input.addEventListener("click", () => toggle(comboId));
    if (c.search) c.search.addEventListener("input", () => renderList(comboId, c.search.value));
    renderList(comboId, "");
    updateInput(comboId);
  }

  function renderList(comboId, q) {
    const c = combos[comboId];
    const query = (q || "").trim().toLowerCase();
    const sel = filters[c.key];
    const shown = c.items.filter(([, label]) => label.toLowerCase().includes(query));
    let html = `<li class="combo-opt combo-all" data-val="__all"><span class="chk${sel.length === 0 ? " on" : ""}"></span>Todos</li>`;
    html += shown.map(([val, label]) =>
      `<li class="combo-opt" data-val="${String(val).replace(/"/g, "&quot;")}"><span class="chk${sel.includes(val) ? " on" : ""}"></span>${label}</li>`).join("");
    if (!shown.length) html += '<li class="combo-empty">Sin resultados</li>';
    c.list.innerHTML = html;
    c.list.querySelectorAll(".combo-opt").forEach(li => li.addEventListener("click", ev => {
      ev.stopPropagation();
      const val = li.getAttribute("data-val");
      if (val === "__all") filters[c.key] = [];
      else {
        const arr = filters[c.key], i = arr.indexOf(val);
        if (i === -1) arr.push(val); else arr.splice(i, 1);
      }
      renderList(comboId, c.hasSearch && c.search ? c.search.value : "");
      updateInput(comboId);
      scheduleRender();
    }));
  }

  function updateInput(comboId) {
    const c = combos[comboId];
    const sel = filters[c.key];
    if (!sel.length) { c.input.value = ""; c.input.placeholder = c.placeholder; return; }
    const labels = sel.map(v => { const f = c.items.find(([val]) => val === v); return f ? f[1] : v; });
    c.input.value = labels.length <= 2 ? labels.join(", ") : `${labels.length} seleccionados`;
  }

  function toggle(comboId) {
    const c = combos[comboId];
    const open = c.root.classList.contains("open");
    closeAll();
    if (!open) {
      c.root.classList.add("open");
      if (c.hasSearch && c.search) {
        c.search.value = ""; renderList(comboId, "");
        setTimeout(() => c.search.focus(), 0);
      }
    }
  }
  function closeAll() { Object.values(combos).forEach(c => c.root.classList.remove("open")); }

  function buildOptions() {
    setupCombo("i-combo-anio", uniqueSorted(P, "anio").map(v => [String(v), String(v)]), "anio", "Todos");
    setupCombo("i-combo-mes", uniqueSorted(P, "mes").map(n => [String(n), MESES[n]]), "mes", "Todos");
    setupCombo("i-combo-formato", uniqueSorted(P, "formato").map(v => [v, v]), "formato", "Todos");
    setupCombo("i-combo-cancha", uniqueSorted(P, "cancha").map(v => [v, v]), "cancha", "Todas");
    // compañeros: de partidos y de torneos
    const comps = [...new Set([...P, ...T].map(x => x.companiero).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
    setupCombo("i-combo-companiero", comps.map(v => [v, v]), "companiero", "Todos");
    // rivales: personas individuales (cada partido tiene 2 rivales separados por " - ")
    const rivs = [...new Set(P.flatMap(m => splitRivals(m.rivales)))].sort((a, b) => a.localeCompare(b, "es"));
    setupCombo("i-combo-rival", rivs.map(v => [v, v]), "rival", "Todos");
  }

  function bind() {
    if (bound) return;
    bound = true;
    document.addEventListener("click", e => { if (!e.target.closest("#tab-infografia .combo")) closeAll(); });
    $("i-reset").addEventListener("click", () => {
      Object.keys(filters).forEach(k => { filters[k] = []; });
      Object.keys(combos).forEach(id => {
        if (combos[id].search) combos[id].search.value = "";
        renderList(id, ""); updateInput(id);
      });
      closeAll();
      scheduleRender();
    });
    $("info-dl-all").addEventListener("click", downloadAll);
    const share = $("info-share");
    if (share) share.addEventListener("click", askShare);
    document.addEventListener("themechange", () => { /* la infografía es siempre oscura */ });
  }

  // ====================================================================
  //  Init (se llama cada vez que se abre la pestaña para tomar datos nuevos)
  // ====================================================================
  async function init() {
    const box = $("info-pages");
    try {
      await loadData();
    } catch (e) {
      console.error("Error cargando datos para la infografía:", e);
      if (box) box.innerHTML = '<p class="empty">No se pudieron cargar los datos. Revisá la consola.</p>';
      return;
    }
    buildOptions();
    bind();
    render();
  }

  window.initInfografia = init;
})();
