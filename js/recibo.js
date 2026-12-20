// Recibo: gera o PDF, salva em Documentos (ligado ao contrato) e envia ao inquilino pelo WhatsApp.
import { db, recarregar, porId, imovelDe, inquilinoDe } from './db.js';
import { ic } from './icones.js';
import { esc, aviso, erro, modal, linkWhats, compartilharOuBaixar, baixarBlob } from './ui.js';
import { partes, brl, dataBR, competenciaExtenso, vencimentoNoMes } from './calc.js';
import { gerarRecibo } from './pdf.js';

const numero = (pag) => String(pag.numero_recibo || '').padStart(6, '0');
const prefixoDoc = (pag) => `Recibo nº ${numero(pag)}`;

/** Documento salvo deste recibo (se existir). */
export function docDoRecibo(pag) {
  return db.documentos.find((d) => d.entidade === 'contrato' && d.entidade_id === pag.contrato_id && d.nome.startsWith(prefixoDoc(pag)));
}

/** Apaga o PDF salvo do recibo (usado ao desfazer um pagamento). */
export async function apagarReciboSalvo(pag) {
  const d = docDoRecibo(pag);
  if (!d) return;
  await db.motor.excluirArquivo(d.caminho).catch(() => {});
  await db.motor.excluir('documentos', d.id);
  await recarregar('documentos');
}

/** Gera o PDF e salva em Documentos, substituindo a versão anterior do mesmo recibo. */
async function gerarESalvar(pag) {
  const contrato = porId('contratos', pag.contrato_id);
  const [a, m] = partes(pag.competencia);
  const { blob, nome } = await gerarRecibo({
    pagamento: { ...pag, _vencimento: vencimentoNoMes(contrato, a, m) },
    contrato, imovel: imovelDe(contrato), inquilino: inquilinoDe(contrato), config: db.config,
  });
  await apagarReciboSalvo(pag);
  const caminho = `${db.user.id}/contrato/${contrato.id}/${nome}`;
  await db.motor.enviarArquivo(caminho, blob);
  await db.motor.inserir('documentos', {
    entidade: 'contrato', entidade_id: contrato.id,
    nome: `${prefixoDoc(pag)} – ${competenciaExtenso(pag.competencia)}.pdf`,
    caminho, tipo_mime: 'application/pdf', tamanho: blob.size,
  });
  await recarregar('documentos');
  return { blob, nome, caminho, contrato };
}

function mensagemRecibo(pag, contrato, link) {
  const inq = inquilinoDe(contrato), imo = imovelDe(contrato);
  const primeiro = (inq.nome || '').split(' ')[0];
  return `Olá, ${primeiro}! Segue o recibo do aluguel de ${competenciaExtenso(pag.competencia)} do imóvel ${imo.apelido}, no valor de ${brl(pag.valor_pago)}, pago em ${dataBR(pag.data_pagamento)}.`
    + (link ? `\n\nRecibo (PDF): ${link}` : '')
    + '\n\nObrigado!';
}

/**
 * Gera, salva e envia o recibo.
 * modo 'whats': abre a conversa do inquilino com a mensagem e o link do PDF.
 * modo 'arquivo': abre o compartilhamento do celular (ou baixa no computador).
 * Precisa ser chamado direto do toque no botão, para o navegador permitir abrir o WhatsApp.
 */
export async function enviarRecibo(pag, modo = 'whats') {
  const contrato = porId('contratos', pag.contrato_id);
  const inq = inquilinoDe(contrato);
  const temTelefone = !!linkWhats(inq.telefone, '.');
  // Abre a aba já no toque (senão o navegador bloqueia) e depois aponta para o WhatsApp.
  let janela = null;
  if (modo === 'whats' && temTelefone) {
    janela = window.open('', '_blank');
    try { janela?.document.write('<p style="font:16px sans-serif;padding:24px">Gerando o recibo…</p>'); } catch { /* ignora */ }
  }
  try {
    const r = await gerarESalvar(pag);
    if (modo === 'arquivo') { await compartilharOuBaixar(r.blob, r.nome, 'Recibo de aluguel'); aviso('Recibo salvo em Documentos.'); return; }
    if (!temTelefone) {
      aviso('Recibo salvo em Documentos. Cadastre o celular do inquilino para enviar pelo WhatsApp.', 'erro');
      await compartilharOuBaixar(r.blob, r.nome, 'Recibo de aluguel');
      return;
    }
    const link = await db.motor.linkPublico(r.caminho);
    const url = linkWhats(inq.telefone, mensagemRecibo(pag, contrato, link));
    if (janela && !janela.closed) { janela.location.href = url; aviso('Recibo salvo em Documentos.'); }
    else telaReciboPronto(pag, r, url);
  } catch (e) { janela?.close(); erro(e); }
}

/** Plano B, se o navegador bloquear a abertura automática: um botão para abrir o WhatsApp. */
function telaReciboPronto(pag, r, url) {
  const m = modal({
    titulo: 'Recibo pronto', tamanho: 'pequeno',
    corpo: `<p style="margin:0">O recibo nº ${numero(pag)} foi salvo em Documentos. Toque para enviar ao inquilino.</p>`,
    rodape: `<button class="btn claro" data-baixar>${ic.baixar} Baixar</button>
      <a class="btn whats cheio" href="${esc(url)}" target="_blank" rel="noopener" data-whats>${ic.whats} Enviar no WhatsApp</a>`,
  });
  m.el.querySelector('[data-baixar]').onclick = () => baixarBlob(r.blob, r.nome);
  m.el.querySelector('[data-whats]').onclick = () => setTimeout(m.fechar, 300);
}

/** Janela de opções do recibo (botão "Recibo" nas listas e logo depois de registrar o pagamento). */
export function opcoesRecibo(pag, { titulo = `Recibo nº ${numero(pag)}`, texto = '' } = {}) {
  const contrato = porId('contratos', pag.contrato_id);
  const inq = inquilinoDe(contrato);
  const salvo = docDoRecibo(pag);
  const m = modal({
    titulo, tamanho: 'pequeno',
    corpo: `${texto ? `<p style="margin:0 0 10px">${esc(texto)}</p>` : ''}
      <p style="margin:0;color:var(--texto-2)">${esc(competenciaExtenso(pag.competencia))} · ${brl(pag.valor_pago)} · ${esc(inq.nome || '')}</p>
      ${!inq.telefone ? '<p class="etiqueta pendente" style="white-space:normal;border-radius:10px;padding:8px 12px;margin:12px 0 0">Inquilino sem celular cadastrado: o recibo será salvo e baixado.</p>' : ''}
      <p style="margin:12px 0 0;font-size:13px;color:var(--texto-3)">${salvo ? 'Este recibo já está em Documentos e será atualizado.' : 'O PDF fica salvo automaticamente em Documentos.'}</p>`,
    rodape: `<button class="btn claro" data-arquivo>${ic.recibo} ${/Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Compartilhar PDF' : 'Baixar PDF'}</button>
      <button class="btn whats cheio" data-whats>${ic.whats} Enviar no WhatsApp</button>`,
  });
  m.el.querySelector('[data-whats]').onclick = () => { m.fechar(); enviarRecibo(pag, 'whats'); };
  m.el.querySelector('[data-arquivo]').onclick = () => { m.fechar(); enviarRecibo(pag, 'arquivo'); };
}
