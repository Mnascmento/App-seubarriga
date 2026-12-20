import { ic } from './icones.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export function iniciais(nome = '') {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
}

let timerAviso;
export function aviso(msg, tipo = '') {
  document.querySelector('.aviso')?.remove();
  const el = document.createElement('div');
  el.className = `aviso ${tipo}`;
  el.setAttribute('role', 'status');
  el.textContent = msg;
  document.body.appendChild(el);
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => el.remove(), tipo === 'erro' ? 6000 : 3000);
}

export function erro(e) {
  console.error(e);
  let msg = e?.message || String(e);
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) msg = 'Sem conexão com a internet. Tente novamente.';
  if (/violates foreign key|restrict/i.test(msg)) msg = 'Não é possível excluir: existem registros ligados a este item (ex.: contratos).';
  if (/duplicate key|unique/i.test(msg)) msg = 'Já existe um registro igual.';
  aviso(msg, 'erro');
}

/** Abre um modal. Retorna { el, fechar }. */
export function modal({ titulo, corpo, rodape = '', tamanho = '' , aoFechar }) {
  const fundo = document.createElement('div');
  fundo.className = 'fundo-modal';
  fundo.innerHTML = `
    <div class="modal ${tamanho}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <header><h2>${esc(titulo)}</h2><button class="fechar" type="button" aria-label="Fechar">${ic.fechar}</button></header>
      <div class="corpo">${corpo}</div>
      ${rodape ? `<footer>${rodape}</footer>` : ''}
    </div>`;
  const fechar = () => { fundo.remove(); document.removeEventListener('keydown', tecla); aoFechar?.(); };
  const tecla = (e) => { if (e.key === 'Escape') fechar(); };
  fundo.addEventListener('mousedown', (e) => { if (e.target === fundo) fechar(); });
  fundo.querySelector('.fechar').onclick = fechar;
  document.addEventListener('keydown', tecla);
  document.body.appendChild(fundo);
  setTimeout(() => fundo.querySelector('input:not([type=hidden]), select, textarea')?.focus(), 50);
  return { el: fundo, fechar };
}

export function confirmar(mensagem, { titulo = 'Confirmar', ok = 'Confirmar', perigo = false } = {}) {
  return new Promise((resolve) => {
    let resp = false;
    const m = modal({
      titulo, tamanho: 'pequeno',
      corpo: `<p style="margin:0">${esc(mensagem)}</p>`,
      rodape: `<button class="btn claro" data-n>Cancelar</button><button class="btn ${perigo ? 'perigo' : ''}" data-s>${esc(ok)}</button>`,
      aoFechar: () => resolve(resp),
    });
    m.el.querySelector('[data-n]').onclick = () => m.fechar();
    m.el.querySelector('[data-s]').onclick = () => { resp = true; m.fechar(); };
  });
}

/**
 * Monta campos de formulário.
 * campo: { nome, rotulo, tipo, obrigatorio, opcoes:[[valor,texto]], col: 2|3|4|6, ajuda, passo, placeholder, secao }
 */
export function camposHTML(campos, valores = {}) {
  return campos.map((c) => {
    if (c.secao) return `<div class="secao-form">${esc(c.secao)}</div>`;
    const v = valores[c.nome] ?? c.padrao ?? '';
    const id = `f_${c.nome}`;
    const req = c.obrigatorio ? 'required' : '';
    let input;
    if (c.tipo === 'select') {
      input = `<select id="${id}" name="${c.nome}" ${req}>
        ${c.obrigatorio ? '<option value="">Selecione…</option>' : '<option value="">—</option>'}
        ${c.opcoes.map(([val, txt]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(txt)}</option>`).join('')}
      </select>`;
    } else if (c.tipo === 'textarea') {
      input = `<textarea id="${id}" name="${c.nome}" ${req} class="${c.classe || ''}" placeholder="${esc(c.placeholder || '')}">${esc(v)}</textarea>`;
    } else {
      const extra = c.tipo === 'number' ? `step="${c.passo || 'any'}" min="${c.min ?? ''}" max="${c.max ?? ''}" inputmode="decimal"` : '';
      input = `<input id="${id}" name="${c.nome}" type="${c.tipo || 'text'}" value="${esc(v)}" ${req} ${extra} placeholder="${esc(c.placeholder || '')}" ${c.tipo === 'tel' ? 'inputmode="tel"' : ''} autocomplete="${c.autocomplete || 'off'}">`;
    }
    return `<div class="campo ${c.col ? 'c' + c.col : ''}">
      <label for="${id}">${esc(c.rotulo)} ${c.obrigatorio ? '<span class="req">*</span>' : ''}</label>
      ${input}
      ${c.ajuda ? `<span class="ajuda">${esc(c.ajuda)}</span>` : ''}
    </div>`;
  }).join('');
}

/** Lê os valores do formulário convertendo tipos (vazio vira null). */
export function lerForm(form, campos) {
  const out = {};
  for (const c of campos) {
    if (c.secao) continue;
    const el = form.elements[c.nome];
    if (!el) continue;
    let v = el.value.trim();
    if (v === '') v = null;
    else if (c.tipo === 'number') v = Number(v);
    out[c.nome] = v;
  }
  return out;
}

/** Modal com formulário. aoSalvar(dados) deve retornar promise; fecha se der certo. */
export function modalForm({ titulo, campos, valores, textoSalvar = 'Salvar', aoSalvar, extraRodape = '', intro = '', perigo = false }) {
  const m = modal({
    titulo,
    corpo: `${intro}<form class="form" novalidate>${camposHTML(campos, valores)}<button type="submit" hidden></button></form>`,
    rodape: `${extraRodape}<button class="btn claro" type="button" data-cancelar>Cancelar</button><button class="btn ${perigo ? 'perigo' : ''}" type="button" data-salvar>${esc(textoSalvar)}</button>`,
  });
  const form = m.el.querySelector('form');
  const btn = m.el.querySelector('[data-salvar]');
  m.el.querySelector('[data-cancelar]').onclick = m.fechar;
  const enviar = async () => {
    if (!form.reportValidity()) return;
    btn.disabled = true;
    try { if ((await aoSalvar(lerForm(form, campos), form)) !== false) m.fechar(); }
    catch (e) { erro(e); }
    finally { btn.disabled = false; }
  };
  btn.onclick = enviar;
  form.onsubmit = (e) => { e.preventDefault(); enviar(); };
  return m;
}

export function vazio(icone, titulo, texto, botao = '') {
  return `<div class="vazio">${icone}<div style="font-weight:700;color:var(--texto)">${esc(titulo)}</div><p>${esc(texto)}</p>${botao}</div>`;
}

export function etiquetaStatus(status, diasAtraso = 0) {
  if (status === 'pago') return `<span class="etiqueta pago">${ic.check}Pago</span>`;
  if (status === 'atrasado') return `<span class="etiqueta atrasado">${ic.alerta}Atrasado${diasAtraso ? ` · ${diasAtraso}d` : ''}</span>`;
  return `<span class="etiqueta pendente">${ic.relogio}Pendente</span>`;
}

/** Link do WhatsApp com mensagem pronta. Aceita telefone com ou sem DDI. */
export function linkWhats(telefone, texto) {
  let n = String(telefone || '').replace(/\D/g, '');
  if (!n) return null;
  if (n.length <= 11) n = '55' + n.replace(/^0+/, '');
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}

/** Mostra um seletor de ações (usado no celular para "Mais"). */
export function baixarBlob(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Compartilha arquivo (celular) ou baixa (computador). */
export async function compartilharOuBaixar(blob, nome, titulo) {
  const arquivo = new File([blob], nome, { type: blob.type });
  const celular = matchMedia('(max-width: 900px)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
  if (celular && navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo], title: titulo }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  baixarBlob(blob, nome);
}

/** Cabeçalho da página. */
export function topo(titulo, sub = '', acoes = '') {
  return `<div class="topo"><div><h1>${esc(titulo)}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${acoes ? `<div class="acoes">${acoes}</div>` : ''}</div>`;
}
