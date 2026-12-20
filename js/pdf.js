// Geração de PDFs (recibo e contrato) no próprio navegador, com jsPDF.
import { brl, dataBR, competenciaExtenso, hojeBR } from './calc.js';
import { valorPorExtenso } from './extenso.js';
import { enderecoCompleto } from './db.js';
import { dataExtenso } from './contrato-modelo.js';

const AZUL = [24, 59, 99];
const AMARELO = [242, 185, 59];
const CINZA = [91, 101, 118];

let logoCache;
async function logo() {
  if (logoCache !== undefined) return logoCache;
  try {
    const r = await fetch('icons/icon-192.png');
    const b = await r.blob();
    logoCache = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
  } catch { logoCache = null; }
  return logoCache;
}

function novoDoc() {
  const { jsPDF } = window.jspdf;
  return new jsPDF({ unit: 'mm', format: 'a4' });
}

export async function gerarRecibo({ pagamento, contrato, imovel, inquilino, config, assinatura = null }) {
  const doc = novoDoc();
  const L = 210, M = 20;
  const img = await logo();

  // Cabeçalho
  doc.setFillColor(...AZUL);
  doc.rect(0, 0, L, 34, 'F');
  doc.setFillColor(...AMARELO);
  doc.rect(0, 34, L, 1.5, 'F');
  if (img) { doc.setFillColor(255, 255, 255); doc.roundedRect(M, 8, 18, 18, 3, 3, 'F'); doc.addImage(img, 'PNG', M + 1.5, 9.5, 15, 15); }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
  doc.text('RECIBO DE ALUGUEL', M + 24, 17);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(`Nº ${String(pagamento.numero_recibo || '').padStart(6, '0')}`, M + 24, 24);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text(brl(pagamento.valor_pago), L - M, 20, { align: 'right' });

  // Corpo
  let y = 52;
  doc.setTextColor(30, 42, 58);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(12);
  const cpf = inquilino.cpf ? `, CPF ${inquilino.cpf},` : '';
  const texto = `Recebi de ${inquilino.nome || '—'}${cpf} a importância de ${brl(pagamento.valor_pago)} (${valorPorExtenso(pagamento.valor_pago)}), referente ao aluguel do mês de ${competenciaExtenso(pagamento.competencia)} do imóvel situado em ${enderecoCompleto(imovel) || imovel.apelido || '—'}, dando por este a devida quitação.`;
  const linhas = doc.splitTextToSize(texto, L - 2 * M);
  doc.text(linhas, M, y, { lineHeightFactor: 1.6 });
  y += linhas.length * 12 * 0.3528 * 1.6 + 10;

  // Quadro de detalhes
  const det = [
    ['Referência', competenciaExtenso(pagamento.competencia)],
    ['Vencimento', dataBR(pagamento._vencimento) || '—'],
    ['Data do pagamento', dataBR(pagamento.data_pagamento)],
    ['Forma de pagamento', pagamento.forma || '—'],
  ];
  if (Number(pagamento.valor_pago) !== Number(contrato.valor_aluguel)) det.push(['Valor do aluguel no contrato', brl(contrato.valor_aluguel)]);
  if (pagamento.observacoes) det.push(['Observações', pagamento.observacoes]);
  doc.setDrawColor(230, 224, 211); doc.setFillColor(250, 248, 243);
  const alt = det.length * 8 + 6;
  doc.roundedRect(M, y, L - 2 * M, alt, 3, 3, 'FD');
  doc.setFontSize(10.5);
  det.forEach(([k, v], i) => {
    const yy = y + 9 + i * 8;
    doc.setTextColor(...CINZA); doc.setFont('helvetica', 'normal'); doc.text(k, M + 6, yy);
    doc.setTextColor(30, 42, 58); doc.setFont('helvetica', 'bold'); doc.text(String(v), L - M - 6, yy, { align: 'right' });
  });
  y += alt + 22;

  // Local, data e assinatura
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(30, 42, 58);
  const cidade = config.proprietario_cidade ? `${config.proprietario_cidade}, ` : '';
  doc.text(`${cidade}${dataExtenso(pagamento.data_pagamento || hojeBR())}.`, M, y);
  y += 30;
  if (assinatura) {
    // Assinatura sobre a linha, proporcional, no máximo 70 × 24 mm
    try {
      const { width: iw, height: ih } = doc.getImageProperties(assinatura);
      const esc = Math.min(70 / iw, 24 / ih);
      const w = iw * esc, h = ih * esc;
      doc.addImage(assinatura, 'PNG', L / 2 - w / 2, y - h + 3, w, h);
    } catch { /* sem assinatura se a imagem falhar */ }
  }
  doc.setDrawColor(30, 42, 58); doc.line(L / 2 - 45, y, L / 2 + 45, y);
  doc.setFont('helvetica', 'bold'); doc.text(config.proprietario_nome || 'Locador(a)', L / 2, y + 6, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...CINZA);
  if (config.proprietario_documento) doc.text(`CPF/CNPJ ${config.proprietario_documento}`, L / 2, y + 11, { align: 'center' });
  doc.text('Locador(a)', L / 2, y + (config.proprietario_documento ? 16 : 11), { align: 'center' });

  doc.setFontSize(8); doc.setTextColor(150, 150, 150);
  doc.text('Emitido pelo app Seu Barriga', L / 2, 287, { align: 'center' });

  const nome = `recibo-${String(pagamento.numero_recibo || '').padStart(6, '0')}-${pagamento.competencia.slice(0, 7)}.pdf`;
  return { blob: doc.output('blob'), nome };
}

export async function gerarContrato({ texto, valores, titulo = 'contrato' }) {
  const doc = novoDoc();
  const L = 210, M = 22, ALT = 297, BASE = 275;
  const largura = L - 2 * M;
  let y = 24;
  const quebra = (h) => { if (y + h > BASE) { doc.addPage(); y = 22; } };
  const lh = (tam) => tam * 0.3528 * 1.5;

  for (const bruto of texto.split('\n')) {
    const linha = bruto.trimEnd();
    if (!linha.trim()) { y += 3; continue; }
    if (linha.trim() === '[ASSINATURAS]') { assinaturas(); continue; }
    if (linha.startsWith('# ')) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...AZUL);
      const ls = doc.splitTextToSize(linha.slice(2), largura);
      quebra(ls.length * lh(14) + 6);
      doc.text(ls, L / 2, y, { align: 'center', lineHeightFactor: 1.5 });
      y += ls.length * lh(14) + 6;
      continue;
    }
    const negrito = /^(CLÁUSULA|PARÁGRAFO)/i.test(linha.trim());
    if (/^CLÁUSULA/i.test(linha.trim())) y += 2;
    doc.setFont('helvetica', negrito && /^CLÁUSULA/i.test(linha.trim()) ? 'bold' : 'normal');
    doc.setFontSize(10.5); doc.setTextColor(30, 42, 58);
    const ls = doc.splitTextToSize(linha, largura);
    for (const l of ls) {
      quebra(lh(10.5));
      doc.text(l, M, y);
      y += lh(10.5);
    }
    y += 1.2;
  }

  function assinaturas() {
    const blocos = [
      [valores.proprietario_nome || 'LOCADOR(A)', `LOCADOR(A)${valores.proprietario_documento ? ' – CPF/CNPJ ' + valores.proprietario_documento : ''}`],
      [valores.inquilino_nome || 'LOCATÁRIO(A)', `LOCATÁRIO(A)${valores.inquilino_cpf ? ' – CPF ' + valores.inquilino_cpf : ''}`],
    ];
    if (valores.fiador_nome) blocos.push([valores.fiador_nome, `FIADOR(A)${valores.fiador_cpf ? ' – CPF ' + valores.fiador_cpf : ''}`]);
    y += 8;
    for (const [nome, papel] of blocos) {
      quebra(26);
      y += 14;
      doc.setDrawColor(30, 42, 58); doc.line(L / 2 - 50, y, L / 2 + 50, y);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(nome, L / 2, y + 5, { align: 'center' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...CINZA); doc.text(papel, L / 2, y + 9.5, { align: 'center' });
      doc.setTextColor(30, 42, 58);
      y += 12;
    }
    quebra(34);
    y += 10;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('TESTEMUNHAS', M, y);
    y += 16;
    const w = (largura - 10) / 2;
    [M, M + w + 10].forEach((x, i) => {
      doc.line(x, y, x + w, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
      doc.text(`${i + 1}. Nome:`, x, y + 5);
      doc.text('CPF:', x, y + 10);
    });
    y += 14;
  }

  // Numeração de páginas
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(150, 150, 150);
    doc.text(`Página ${i} de ${n}`, L / 2, ALT - 12, { align: 'center' });
  }
  return { blob: doc.output('blob'), nome: `${titulo}.pdf` };
}
