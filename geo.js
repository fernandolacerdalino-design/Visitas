// Localiza fazenda e talhão a partir do GPS, usando a base AREAS (talhoes.js, gerada do KMZ).
const GEO = (() => {
  const RAIO_PROX = 300; // m – até essa distância, indica "próximo ao talhão"
  const areas = (typeof AREAS !== 'undefined' ? AREAS : []).map(a => {
    const pts = []; for (let i = 0; i < a.c.length; i += 2) pts.push([a.c[i], a.c[i + 1]]);
    let ar = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) ar += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
    return { fazenda: a.f, nome: a.n, perimetro: !!a.p, pts, area: Math.abs(ar) };
  });
  function dentro(x, y, pts) {
    let r = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r;
    }
    return r;
  }
  function distancia(lng, lat, pts) { // metros até a borda
    const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540;
    let best = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const x1 = (pts[i - 1][0] - lng) * kx, y1 = (pts[i - 1][1] - lat) * ky, x2 = (pts[i][0] - lng) * kx, y2 = (pts[i][1] - lat) * ky;
      const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / ((dx * dx + dy * dy) || 1)));
      best = Math.min(best, Math.hypot(x1 + t * dx, y1 + t * dy));
    }
    return best;
  }
  // retorna { fazenda, talhao, dist, tipo: 'talhao'|'proximo'|'perimetro'|'fora', texto }
  function localizar(lat, lng) {
    if (lat == null || lng == null) return null;
    const talhoes = areas.filter(a => !a.perimetro && dentro(lng, lat, a.pts)).sort((a, b) => a.area - b.area);
    if (talhoes.length) { const t = talhoes[0]; return { fazenda: t.fazenda, talhao: t.nome, dist: 0, tipo: 'talhao', texto: t.nome }; }
    let prox = null;
    for (const a of areas) if (!a.perimetro) { const d = distancia(lng, lat, a.pts); if (!prox || d < prox.d) prox = { a, d }; }
    const per = areas.find(a => a.perimetro && dentro(lng, lat, a.pts));
    if (prox && prox.d <= RAIO_PROX) {
      const d = Math.round(prox.d);
      return { fazenda: prox.a.fazenda, talhao: prox.a.nome, dist: d, tipo: 'proximo', texto: `próx. ${prox.a.nome} (${d} m)` };
    }
    if (per) return { fazenda: per.fazenda, talhao: '', dist: null, tipo: 'perimetro', texto: `${per.fazenda}, fora de talhão mapeado` };
    return { fazenda: '', talhao: '', dist: null, tipo: 'fora', texto: 'fora das áreas mapeadas' };
  }
  const talhoesDa = fazenda => [...new Set(areas.filter(a => !a.perimetro && a.fazenda === fazenda).map(a => a.nome))].sort((a, b) => a.localeCompare(b, 'pt', { numeric: true }));
  return { localizar, talhoesDa };
})();
