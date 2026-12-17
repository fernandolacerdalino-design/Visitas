// Geração do PDF offline (jsPDF + autoTable) no padrão do projeto "Visitas Técnicas".
async function gerarPDF(v, midias, responsavel) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 15, CW = W - 2 * M, RODAPE = 14;
  const ESCURO = [30, 54, 56], VERDE = [66, 138, 100], CINZA = [93, 107, 105];
  const COR = { ok: [46, 125, 79], atencao: [199, 119, 0], critico: [198, 40, 40] };
  const NOME = { ok: 'OK', atencao: 'Atenção', critico: 'Crítico' };
  const NI = 'Não informado';
  const fData = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : NI;
  const p2 = n => String(n).padStart(2, '0');
  const fTs = ts => { const d = new Date(ts); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const fPrazo = s => s ? fData(s) : 'A definir';
  const unidade = v.fazenda || NI;
  let y = M;

  const espaco = h => { if (y + h > H - RODAPE - 4) { doc.addPage(); y = M; } };
  const texto = (t, { size = 10.5, bold = false, cor = [20, 28, 27], x = M, w = CW, gap = 1.5 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...cor);
    const linhas = doc.splitTextToSize(String(t), w);
    const lh = size * 0.42;
    linhas.forEach(l => { espaco(lh); doc.text(l, x, y + lh * 0.8); y += lh; });
    y += gap;
  };
  const titulo = (t, reserva = 16) => {
    espaco(reserva); y += 3;
    doc.setFillColor(...VERDE); doc.rect(M, y, 1.6, 6.5, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...ESCURO);
    doc.text(t, M + 4, y + 5); y += 10;
  };
  const subtitulo = t => {
    espaco(10);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...VERDE);
    doc.text(t, M, y + 4); y += 6.5;
  };
  const tabelaBase = {
    margin: { left: M, right: M, bottom: RODAPE + 4 },
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 2.2, textColor: [20, 28, 27], lineColor: [210, 218, 215], lineWidth: 0.1, valign: 'top' },
    headStyles: { fillColor: ESCURO, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [238, 244, 241] }
  };

  // carrega imagens
  const dataURL = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  const logo = await fetch('logo.jpg').then(r => r.blob()).then(dataURL).catch(() => null);
  const fotos = midias.filter(m => m.tipo === 'foto').sort((a, b) => a.takenAt - b.takenAt);
  for (const f of fotos) f._url = await dataURL(f.blob);
  const audios = midias.filter(m => m.tipo === 'audio');

  // 1. Cabeçalho
  if (logo) doc.addImage(logo, 'JPEG', M, y, 22, 22);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(19); doc.setTextColor(...ESCURO);
  doc.text('Relatório de Visita Técnica', M + 27, y + 10);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(...CINZA);
  doc.text(`${unidade} · ${fData(v.data)}`, M + 27, y + 17);
  y += 27;
  const infos = [
    ['Unidade', unidade],
    ['Data', v.data ? `${fData(v.data)} às ${v.data.slice(11, 16)}` : NI],
    ['Responsável', responsavel],
    ['Participantes', v.participantes.trim() || NI],
    ['Objetivo', v.objetivo.trim() || NI]
  ];
  if (v.talhao.trim()) infos.push(['Talhão / setor', v.talhao.trim()]);
  const locTxt = l => !l ? '' : (l.fazenda && l.fazenda !== v.fazenda ? `${l.fazenda} – ` : '') + l.texto + (l.fazenda && v.fazenda && l.fazenda !== v.fazenda ? ' [confirmar fazenda]' : '');
  if (v.gps) infos.push(['Localização', `${v.gps.lat}, ${v.gps.lng}${v.gpsLocal ? ' · ' + locTxt(v.gpsLocal) : ''}`]);
  doc.autoTable({ ...tabelaBase, startY: y, body: infos, theme: 'plain',
    styles: { ...tabelaBase.styles, fontSize: 10, cellPadding: 1.6 },
    columnStyles: { 0: { fontStyle: 'bold', textColor: ESCURO, cellWidth: 32 } } });
  y = doc.lastAutoTable.finalY + 2;

  // dados do checklist
  const avaliados = v.checklist.filter(i => i.status);
  const ordem = { critico: 0, atencao: 1, ok: 2 };
  const atencao = avaliados.filter(i => i.status !== 'ok').sort((a, b) => ordem[a.status] - ordem[b.status]);
  const numPA = new Map(atencao.map((i, n) => [i.id, n + 1]));
  const nomeIt = i => (i.nome && i.nome !== 'Avaliação geral') ? i.nome : i.tema;
  const talDo = i => i.talhao.trim() || [...new Set(fotos.filter(f => f.itemId === i.id && f.local && f.local.tipo === 'talhao' && f.local.fazenda === v.fazenda).map(f => f.local.talhao))].join(', ');
  const k = { ok: 0, atencao: 0, critico: 0 }; avaliados.forEach(i => k[i.status]++);

  // 2. Resumo
  titulo('Resumo da visita');
  if (v.resumo.trim()) texto(v.resumo.trim());
  texto(`Itens avaliados: ${avaliados.length} — Críticos: ${k.critico} · Atenção: ${k.atencao} · OK: ${k.ok}. Ações registradas: ${v.acoes.length}.`, { size: 10, cor: CINZA });
  const crit = atencao.filter(i => i.status === 'critico');
  if (crit.length) texto(`Pontos críticos: ${crit.map(i => nomeIt(i) === i.tema ? i.tema : `${nomeIt(i)} (${i.tema})`).join('; ')}.`, { bold: true, cor: COR.critico });

  // 3. Observações por tema
  const temasUsados = [...new Set(v.checklist.map(i => i.tema))];
  const fotoNum = new Map(fotos.map((f, n) => [f.id, n + 1]));
  const blocoFotos = lista => {
    const gap = 6, bw = (CW - gap) / 2, maxH = 58;
    for (let i = 0; i < lista.length; i += 2) {
      const par = lista.slice(i, i + 2).map(f => {
        const r = (f.w && f.h) ? f.h / f.w : 0.75;
        let w = bw, h = bw * r; if (h > maxH) { h = maxH; w = h / r; }
        return { f, w, h };
      });
      const hMax = Math.max(...par.map(p => p.h));
      espaco(hMax + 16);
      par.forEach((p, j) => {
        const x0 = M + j * (bw + gap);
        doc.addImage(p.f._url, 'JPEG', x0 + (bw - p.w) / 2, y, p.w, p.h);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...ESCURO);
        const leg = doc.splitTextToSize(`Foto ${fotoNum.get(p.f.id)}${p.f.legenda ? ' – ' + p.f.legenda : ''}`, bw)[0];
        doc.text(leg, x0, y + hMax + 4);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...CINZA);
        const loc = p.f.local ? `  ·  ${locTxt(p.f.local)}` : '';
        const l2 = doc.splitTextToSize(`${fTs(p.f.takenAt)}${loc}${p.f.gps ? `  ·  GPS ${p.f.gps.lat}, ${p.f.gps.lng}` : ''}`, bw);
        doc.text(l2.slice(0, 2), x0, y + hMax + 8);
      });
      y += hMax + 15;
    }
  };
  const blocos = temasUsados.map(t => {
    const itens = v.checklist.filter(i => i.tema === t && (i.status || i.obs.trim()));
    const fs = fotos.filter(f => v.checklist.some(i => i.id === f.itemId && i.tema === t));
    return { t, itens, fs };
  }).filter(b => b.itens.length || b.fs.length);
  const soltas = fotos.filter(f => !v.checklist.some(i => i.id === f.itemId));

  if (blocos.length || soltas.length) {
    titulo('Observações por tema');
    for (const b of blocos) {
      subtitulo(b.t);
      for (const i of b.itens) {
        espaco(8);
        let x = M + 2;
        if (i.status) {
          const lbl = NOME[i.status];
          doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
          const lw = doc.getTextWidth(lbl) + 4;
          doc.setFillColor(...COR[i.status]); doc.roundedRect(x, y + 0.3, lw, 4.6, 1, 1, 'F');
          doc.setTextColor(255); doc.text(lbl, x + 2, y + 3.6);
          x += lw + 2.5;
        }
        const tal = talDo(i) ? ` (${talDo(i)})` : '';
        const n = numPA.get(i.id);
        const corpo = n ? `${nomeIt(i)}${tal} — ver ponto de atenção ${n}.` : `${nomeIt(i)}${tal}${i.obs.trim() ? ': ' + i.obs.trim() : ''}`;
        texto(corpo, { x, w: CW - (x - M), gap: 1.8 });
      }
      if (b.fs.length) { y += 1; blocoFotos(b.fs); }
    }
    if (soltas.length) { subtitulo('Registros gerais'); blocoFotos(soltas); }
  }

  // 4. Pontos de atenção
  if (atencao.length) {
    titulo('Pontos de atenção', 34);
    doc.autoTable({ ...tabelaBase, startY: y,
      head: [['Nº', 'Item', 'Descrição', 'Criticidade']],
      body: atencao.map((i, n) => [n + 1, [nomeIt(i), nomeIt(i) === i.tema ? '' : i.tema, talDo(i)].filter(Boolean).join('\n'), i.obs.trim() || '[confirmar]', i.status === 'critico' ? 'Alta' : 'Média']),
      columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 48, fontStyle: 'bold' }, 3: { cellWidth: 24, fontStyle: 'bold' } },
      didParseCell: d => { if (d.section === 'body' && d.column.index === 3) d.cell.styles.textColor = d.cell.raw === 'Alta' ? COR.critico : COR.atencao; } });
    y = doc.lastAutoTable.finalY + 3;
  }

  // 5. Plano de ação
  if (v.acoes.length) {
    titulo('Plano de ação / encaminhamentos', 34);
    const pr = { Alta: 0, 'Média': 1, Baixa: 2 };
    const acoes = [...v.acoes].sort((a, b) => pr[a.prioridade] - pr[b.prioridade]);
    doc.autoTable({ ...tabelaBase, startY: y,
      head: [['Ação', 'Responsável', 'Prazo', 'Prioridade', 'Status']],
      body: acoes.map(a => [a.acao.trim() || '[confirmar]', a.responsavel.trim() || 'A definir', fPrazo(a.prazo), a.prioridade, a.status]),
      columnStyles: { 1: { cellWidth: 32 }, 2: { cellWidth: 22 }, 3: { cellWidth: 21 }, 4: { cellWidth: 25 } } });
    y = doc.lastAutoTable.finalY + 3;
  }

  // 6. Pontos positivos
  if (v.positivos.trim()) { titulo('Pontos positivos'); texto(v.positivos.trim()); }

  // 7. Considerações finais
  if (v.consideracoes.trim() || audios.length) {
    titulo('Considerações finais');
    if (v.consideracoes.trim()) texto(v.consideracoes.trim());
    if (audios.length) texto(`${audios.length} áudio(s) gravado(s) na visita, com transcrição pendente.`, { size: 9, cor: CINZA });
  }

  // Rodapé
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setDrawColor(...VERDE); doc.setLineWidth(0.3); doc.line(M, H - RODAPE + 2, W - M, H - RODAPE + 2);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...CINZA);
    doc.text(`Relatório de Visita Técnica – ${unidade} – ${fData(v.data)}`, M, H - RODAPE + 7);
    doc.text(`Página ${p} de ${total}`, W - M, H - RODAPE + 7, { align: 'right' });
  }

  const nome = `Visita_${(v.fazenda || 'Nao_informado').normalize('NFC').replace(/\s+/g, '_')}_${(v.data || '').slice(0, 10)}.pdf`;
  return { blob: doc.output('blob'), nome };
}
