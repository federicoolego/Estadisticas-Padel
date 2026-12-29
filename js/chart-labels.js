// ===== Etiquetas de los gráficos de barras (Partidos y Torneos) =====
// Dentro de cada tramo: su cantidad (PG / PP, o campeón / sub / tercero / sin podio).
// Arriba de cada barra: el total. Arriba de cada punto de la línea: el porcentaje (efectividad o % podios).
(function () {
  "use strict";

  const PX_POR_BARRA = 38;   // ancho mínimo de cada barra antes de activar el scroll horizontal
  const ALTO_BARRAS = 0.42;  // fracción del alto que puede ocupar la barra más alta
  const FONT = "Inter, sans-serif";

  const esClaro = () => !!window.THEME && window.THEME.get() === "light";

  // Color del número según el fondo del tramo
  function colorSobre(bg) {
    const h = String(bg).replace("#", "");
    if (h.length !== 6) return "#fff";
    const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
    return (r * 299 + g * 587 + b * 114) / 1000 > 120 ? "#0d1117" : "#fff";
  }

  const plugin = {
    id: "barLabels",
    afterDatasetsDraw(chart) {
      const sets = chart.data.datasets;
      const typeOf = d => d.type || chart.config.type;
      const bars = sets.map((d, i) => ({ d, i })).filter(x => typeOf(x.d) === "bar");
      const lineIdx = sets.findIndex(d => typeOf(d) === "line");
      const ctx = chart.ctx;
      const claro = esClaro();
      ctx.save();
      ctx.textAlign = "center";

      chart.data.labels.forEach((_, idx) => {
        let total = 0, top = Infinity, x = null;
        bars.forEach(({ d, i }) => {
          const v = d.data[idx] || 0;
          total += v;
          if (!chart.isDatasetVisible(i)) return;
          const el = chart.getDatasetMeta(i).data[idx];
          if (!el) return;
          x = el.x;
          if (!v) return;
          top = Math.min(top, el.y, el.base);
          // Con una sola serie alcanza con el número de arriba
          if (bars.length === 1 || Math.abs(el.base - el.y) < 11) return;
          ctx.font = `700 11px ${FONT}`;
          ctx.textBaseline = "middle";
          ctx.fillStyle = colorSobre(Array.isArray(d.backgroundColor) ? d.backgroundColor[idx] : d.backgroundColor);
          ctx.fillText(v, el.x, (el.y + el.base) / 2 + 0.5);
        });
        if (x === null || top === Infinity) return;

        ctx.textBaseline = "alphabetic";
        ctx.font = `700 12px ${FONT}`;
        ctx.fillStyle = claro ? "#1b2230" : "#e6edf3";
        ctx.fillText(total, x, top - 5);
      });

      // Porcentaje arriba de cada punto de la línea (si está visible en la leyenda)
      if (lineIdx >= 0 && chart.isDatasetVisible(lineIdx)) {
        const puntos = chart.getDatasetMeta(lineIdx).data;
        ctx.textBaseline = "alphabetic";
        ctx.font = `700 11px ${FONT}`;
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.strokeStyle = claro ? "#ffffff" : "#161b22"; // halo: la línea no tacha el número
        sets[lineIdx].data.forEach((p, idx) => {
          const el = puntos[idx];
          if (!el || p == null) return;
          const txt = Math.round(p) + "%";
          ctx.fillStyle = p >= 50 ? (claro ? "#15803d" : "#4ade80") : (claro ? "#b91c1c" : "#f87171");
          ctx.strokeText(txt, el.x, el.y - 9);
          ctx.fillText(txt, el.x, el.y - 9);
        });
      }
      ctx.restore();
    }
  };

  // Separa barras (abajo) de la línea de porcentaje (arriba) para que no se pisen las etiquetas.
  function separarLinea(options) {
    const { y, y1 } = options.scales;
    let tope = 0; // barra más alta, sin el aire extra
    y.afterDataLimits = s => { tope = s.max; s.max = s.max / ALTO_BARRAS; };
    y.ticks = Object.assign({}, y.ticks, {
      callback: v => (Number.isInteger(v) && v <= tope ? v : "")
    });
    y.grid = Object.assign({}, y.grid);
    y1.min = -130;
    y1.max = 120; // aire para la etiqueta del punto al 100%
    delete y1.beginAtZero;
    y1.afterBuildTicks = s => { s.ticks = [0, 25, 50, 75, 100].map(value => ({ value })); };
    return options;
  }

  // Si hay muchas barras, el gráfico se ensancha y se desplaza en horizontal.
  function ajustarAncho(canvas, cantidad, irAlFinal) {
    let inner = canvas.parentElement;
    if (!inner.classList.contains("chart-inner")) {
      const nuevo = document.createElement("div");
      nuevo.className = "chart-inner";
      inner.insertBefore(nuevo, canvas);
      nuevo.appendChild(canvas);
      inner = nuevo;
    }
    const box = inner.parentElement;
    box.classList.add("scroll-x");
    inner.style.minWidth = (cantidad * PX_POR_BARRA + 100) + "px";
    if (irAlFinal) requestAnimationFrame(() => { box.scrollLeft = box.scrollWidth; });
  }

  window.BAR_LABELS = { plugin, separarLinea, ajustarAncho };
})();
