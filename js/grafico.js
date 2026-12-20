// Gráfico de colunas empilhadas: recebido x em aberto, por mês. SVG puro, com dica ao passar o dedo/mouse.
import { brl } from './calc.js';
import { esc } from './ui.js';

export const CORES = { recebido: '#183B63', aberto: '#F2B93B' };

const curto = (v) => (v >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : String(Math.round(v)));

function passoBonito(max, n = 4) {
  if (max <= 0) return 500;
  const bruto = max / n;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / pot;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pot;
}

// Retângulo com cantos superiores arredondados (ponta do dado), base reta.
function colunaPath(x, y, w, h, r) {
  if (h <= 0) return '';
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** dados: [{ rotulo, titulo, recebido, aberto }] */
export function graficoColunas(dados, largura = 720) {
  const W = Math.max(300, Math.min(720, Math.round(largura))), H = W < 500 ? 220 : 260, ME = W < 500 ? 46 : 56, MD = 8, MT = 10, MB = 26;
  const pw = W - ME - MD, ph = H - MT - MB;
  const max = Math.max(0, ...dados.map((d) => d.recebido + d.aberto));
  const passo = passoBonito(max);
  const topo = Math.max(passo, Math.ceil(max / passo) * passo);
  const y = (v) => MT + ph - (v / topo) * ph;
  const banda = pw / dados.length;
  const bw = Math.min(30, banda * 0.56);
  const GAP = 2;

  let grade = '';
  for (let v = 0; v <= topo + 0.001; v += passo) {
    grade += `<line class="grade-linha" x1="${ME}" x2="${W - MD}" y1="${y(v)}" y2="${y(v)}"/>
      <text x="${ME - 8}" y="${y(v) + 4}" text-anchor="end">${v === 0 ? '0' : 'R$ ' + curto(v)}</text>`;
  }

  const colunas = dados.map((d, i) => {
    const x = ME + banda * i + (banda - bw) / 2;
    const hR = (d.recebido / topo) * ph;
    const hA = (d.aberto / topo) * ph;
    const base = MT + ph;
    const temA = hA > 0.5;
    const pathR = temA ? `M${x},${base}V${base - hR}H${x + bw}V${base}Z` : colunaPath(x, base - hR, bw, hR, 4);
    const yA = base - hR - hA;
    const pathA = temA ? colunaPath(x, yA, bw, Math.max(0, hA - (hR > 0 ? GAP : 0)), 4) : '';
    return `<g class="coluna" data-i="${i}">
      <rect class="alvo" x="${ME + banda * i}" y="${MT}" width="${banda}" height="${ph + MB}"/>
      ${hR > 0 ? `<path d="${pathR}" fill="${CORES.recebido}" pointer-events="none"/>` : ''}
      ${pathA ? `<path d="${pathA}" fill="${CORES.aberto}" pointer-events="none"/>` : ''}
      <text x="${ME + banda * i + banda / 2}" y="${H - 6}" text-anchor="middle" class="rot-x">${esc(d.rotulo)}</text>
    </g>`;
  }).join('');

  return `<div class="grafico" data-grafico>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Aluguéis recebidos e em aberto por mês">
      <g class="eixo">${grade}</g>
      <g class="eixo">${colunas}</g>
    </svg>
  </div>`;
}

export function legendaGrafico() {
  return `<div class="legenda">
    <span><i style="background:${CORES.recebido}"></i>Recebido</span>
    <span><i style="background:${CORES.aberto}"></i>Em aberto</span>
  </div>`;
}

export function ligarGrafico(raiz, dados) {
  const g = raiz.querySelector('[data-grafico]');
  if (!g) return;
  const svg = g.querySelector('svg');
  let dica;
  const mostrar = (el) => {
    const d = dados[Number(el.dataset.i)];
    dica?.remove();
    dica = document.createElement('div');
    dica.className = 'dica-grafico';
    dica.innerHTML = `<b>${esc(d.titulo)}</b><br>
      <i style="background:${CORES.recebido}"></i>Recebido: ${brl(d.recebido)}<br>
      <i style="background:${CORES.aberto}"></i>Em aberto: ${brl(d.aberto)}`;
    const alvo = el.querySelector('.alvo');
    const rs = svg.getBoundingClientRect(), ra = alvo.getBoundingClientRect(), rg = g.getBoundingClientRect();
    // posiciona acima do topo da coluna (ou da linha de base, se o mês estiver zerado)
    dica.style.left = `${ra.left - rg.left + ra.width / 2}px`;
    const caminho = el.querySelector('path:last-of-type');
    const topoY = caminho ? caminho.getBoundingClientRect().top - rg.top : (rs.bottom - rg.top - 30);
    dica.style.top = `${Math.max(40, topoY)}px`;
    g.appendChild(dica);
    // evita que a dica saia da tela
    const rd = dica.getBoundingClientRect();
    if (rd.left < 4) dica.style.left = `${parseFloat(dica.style.left) + (4 - rd.left)}px`;
    if (rd.right > innerWidth - 4) dica.style.left = `${parseFloat(dica.style.left) - (rd.right - innerWidth + 4)}px`;
  };
  g.querySelectorAll('.coluna').forEach((el) => {
    el.addEventListener('mouseenter', () => mostrar(el));
    el.addEventListener('click', () => mostrar(el));
  });
  g.addEventListener('mouseleave', () => { dica?.remove(); dica = null; });
}

/** Largura aproximada disponível para o gráfico, para o texto sair no tamanho real. */
export function larguraGrafico(fracao = 0.6) {
  const w = innerWidth;
  if (w <= 900) return w - 66;           // celular: margens + padding do cartão
  if (w <= 1100) return w - 248 - 106;   // computador com cartões empilhados
  return (Math.min(1280, w - 248) - 64) * fracao - 40;
}
