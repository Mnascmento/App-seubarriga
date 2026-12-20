// Assinatura do proprietário: desenhada no app ou tirada de uma foto do papel.
// Fica guardada como PNG transparente no Storage (pasta do usuário) e entra nos recibos.
import { db } from './db.js';
import { ic } from './icones.js';
import { modal, aviso, erro } from './ui.js';

let cache; // undefined = ainda não carregou; null = não tem

const caminho = () => `${db.user?.id || 'demo'}/config/assinatura.png`;

const paraDataURL = (blob) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = falha; r.readAsDataURL(blob); });

/** Assinatura salva (data URL PNG) ou null. */
export async function carregarAssinatura() {
  if (cache !== undefined) return cache;
  try {
    const url = await db.motor.urlArquivo(caminho());
    if (!url) { cache = null; return cache; }
    if (url.startsWith('data:')) { cache = url; return cache; }
    const r = await fetch(url);
    cache = r.ok ? await paraDataURL(await r.blob()) : null;
  } catch { cache = null; }
  return cache;
}

export async function salvarAssinatura(blob) {
  await db.motor.excluirArquivo(caminho()).catch(() => {});
  await db.motor.enviarArquivo(caminho(), blob);
  cache = await paraDataURL(blob);
}

export async function removerAssinatura() {
  await db.motor.excluirArquivo(caminho()).catch(() => {});
  cache = null;
}

// ---------- Processamento de imagem ----------
const TINTA = [24, 36, 66]; // azul bem escuro, cor de caneta

/** Recorta a área com tinta (alfa > 0) e devolve um canvas no máximo com `larg` px. */
function recortar(cv, larg = 700) {
  const ctx = cv.getContext('2d');
  const { width: w, height: h } = cv;
  const px = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04) + 4;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const esc = Math.min(1, larg / cw);
  const out = document.createElement('canvas');
  out.width = Math.round(cw * esc); out.height = Math.round(ch * esc);
  const o = out.getContext('2d'); o.imageSmoothingQuality = 'high';
  o.drawImage(cv, x0, y0, cw, ch, 0, 0, out.width, out.height);
  return out;
}

const paraBlob = (cv) => new Promise((ok) => cv.toBlob(ok, 'image/png'));

/** Limiar de Otsu sobre o histograma de luminância (separa tinta do papel). */
function otsu(hist, total) {
  let soma = 0; for (let i = 0; i < 256; i++) soma += i * hist[i];
  let sB = 0, wB = 0, melhor = 0, limiar = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sB += t * hist[t];
    const mB = sB / wB, mF = (soma - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > melhor) { melhor = v; limiar = t; }
  }
  return limiar;
}

/**
 * Foto do papel → assinatura transparente.
 * ajuste: -40 (pega só o traço mais escuro) a +40 (pega traços mais claros).
 */
function limparFoto(img, ajuste = 0) {
  const max = 1600, esc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.naturalWidth * esc); cv.height = Math.round(img.naturalHeight * esc);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  const dados = ctx.getImageData(0, 0, cv.width, cv.height), px = dados.data;
  const lum = new Uint8Array(px.length / 4), hist = new Array(256).fill(0);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) { const l = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]); lum[j] = l; hist[l]++; }
  const t = Math.min(230, Math.max(40, otsu(hist, lum.length) - 12 + ajuste));
  const suave = 28; // borda macia para o traço não ficar serrilhado
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    const a = Math.max(0, Math.min(1, (t - lum[j]) / suave + 0.5));
    px[i] = TINTA[0]; px[i + 1] = TINTA[1]; px[i + 2] = TINTA[2]; px[i + 3] = Math.round(a * 255);
  }
  ctx.putImageData(dados, 0, 0);
  return recortar(cv);
}

const carregarImagem = (arquivo) => new Promise((ok, falha) => {
  const img = new Image(); img.onload = () => ok(img); img.onerror = () => falha(new Error('Não consegui abrir essa imagem.'));
  img.src = URL.createObjectURL(arquivo);
});

// ---------- Telas ----------
/** Desenhar com o dedo (ou mouse). aoSalvar() é chamado depois de salvar. */
export function desenharAssinatura(aoSalvar) {
  const m = modal({
    titulo: 'Desenhe sua assinatura', tamanho: 'pequeno',
    corpo: `<p class="ajuda-assin">Use o dedo (ou o mouse). Dica: gire o celular para ter mais espaço.</p>
      <div class="area-assin"><canvas></canvas><span class="linha-assin"></span></div>`,
    rodape: `<button class="btn claro" data-limpar>${ic.desfazer} Limpar</button><button class="btn" data-ok>Salvar assinatura</button>`,
  });
  const cv = m.el.querySelector('canvas');
  const caixa = cv.parentElement;
  const dpr = Math.max(2, window.devicePixelRatio || 1);
  const ajustar = () => { cv.width = caixa.clientWidth * dpr; cv.height = caixa.clientHeight * dpr; };
  requestAnimationFrame(ajustar);
  const ctx = cv.getContext('2d');
  let desenhando = false, vazio = true, ultimo = null;
  const ponto = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
  cv.addEventListener('pointerdown', (e) => { desenhando = true; ultimo = ponto(e); cv.setPointerCapture(e.pointerId); e.preventDefault(); });
  cv.addEventListener('pointermove', (e) => {
    if (!desenhando) return;
    const p = ponto(e);
    ctx.strokeStyle = `rgb(${TINTA.join(',')})`; ctx.lineWidth = 2.6 * dpr; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(...ultimo); ctx.lineTo(...p); ctx.stroke();
    ultimo = p; vazio = false;
  });
  const parar = () => { desenhando = false; };
  cv.addEventListener('pointerup', parar); cv.addEventListener('pointercancel', parar);
  m.el.querySelector('[data-limpar]').onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); vazio = true; };
  m.el.querySelector('[data-ok]').onclick = async (e) => {
    if (vazio) { aviso('Desenhe a assinatura primeiro.', 'erro'); return; }
    e.target.disabled = true;
    try { await salvarAssinatura(await paraBlob(recortar(cv))); m.fechar(); aviso('Assinatura salva! Ela já sai nos próximos recibos.'); aoSalvar?.(); }
    catch (er) { erro(er); e.target.disabled = false; }
  };
}

/** Foto da assinatura no papel: remove o fundo e mostra a prévia com ajuste. */
export async function fotoAssinatura(arquivo, aoSalvar) {
  let img;
  try { img = await carregarImagem(arquivo); } catch (e) { erro(e); return; }
  const m = modal({
    titulo: 'Confira a assinatura', tamanho: 'pequeno',
    corpo: `<p class="ajuda-assin">O fundo foi removido. Se faltou parte do traço ou apareceu sujeira, use o ajuste.</p>
      <div class="area-assin previa"><img alt="Prévia da assinatura"><span class="linha-assin"></span></div>
      <label class="ajuste-assin"><span>Traço mais fino</span><input type="range" min="-40" max="40" step="4" value="0" aria-label="Ajuste do traço"><span>Mais grosso</span></label>`,
    rodape: `<button class="btn claro" data-cancelar>Cancelar</button><button class="btn" data-ok>Usar esta assinatura</button>`,
  });
  const prev = m.el.querySelector('img');
  let atual = null;
  const gerar = (aj) => {
    atual = limparFoto(img, aj);
    if (atual) prev.src = atual.toDataURL('image/png'); else prev.removeAttribute('src');
  };
  gerar(0);
  m.el.querySelector('input[type=range]').oninput = (e) => gerar(Number(e.target.value));
  m.el.querySelector('[data-cancelar]').onclick = m.fechar;
  m.el.querySelector('[data-ok]').onclick = async (e) => {
    if (!atual) { aviso('Não encontrei a assinatura na foto. Tente uma foto mais próxima, em papel branco.', 'erro'); return; }
    e.target.disabled = true;
    try { await salvarAssinatura(await paraBlob(atual)); m.fechar(); aviso('Assinatura salva! Ela já sai nos próximos recibos.'); aoSalvar?.(); }
    catch (er) { erro(er); e.target.disabled = false; }
  };
}
