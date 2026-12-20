// Anexos (fotos e PDFs) ligados a imóveis, inquilinos e contratos.
import { db, recarregar } from './db.js';
import { ic } from './icones.js';
import { esc, aviso, erro, confirmar, vazio } from './ui.js';
import { dataBR } from './calc.js';

const LIMITE = 10 * 1024 * 1024;

/** Reduz fotos para no máximo 1800px e JPEG 80% (economiza o espaço grátis). */
async function comprimir(arquivo) {
  if (!arquivo.type.startsWith('image/') || arquivo.type === 'image/gif') return arquivo;
  try {
    const bmp = await createImageBitmap(arquivo);
    const max = 1800;
    const esc_ = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * esc_); c.height = Math.round(bmp.height * esc_);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
    if (!blob || blob.size >= arquivo.size) return arquivo;
    return new File([blob], arquivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return arquivo; }
}

const limparNome = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').slice(-80);

export async function enviarDocumentos(entidade, entidadeId, arquivos) {
  let enviados = 0;
  for (const original of arquivos) {
    const arq = await comprimir(original);
    if (arq.size > LIMITE) { aviso(`"${original.name}" passa de 10 MB e não foi enviado.`, 'erro'); continue; }
    const caminho = `${db.user.id}/${entidade}/${entidadeId}/${Date.now()}-${limparNome(arq.name)}`;
    await db.motor.enviarArquivo(caminho, arq);
    try {
      await db.motor.inserir('documentos', { entidade, entidade_id: entidadeId, nome: original.name, caminho, tipo_mime: arq.type, tamanho: arq.size });
    } catch (e) { await db.motor.excluirArquivo(caminho).catch(() => {}); throw e; }
    enviados++;
  }
  await recarregar('documentos');
  if (enviados) aviso(enviados === 1 ? 'Documento anexado.' : `${enviados} documentos anexados.`);
}

export async function abrirDocumento(doc) {
  // Abre a janela antes (evita bloqueio de pop-up no iPhone) e depois aponta para o arquivo.
  const janela = window.open('', '_blank');
  try {
    const url = await db.motor.urlArquivo(doc.caminho);
    if (url.startsWith('data:')) {
      const blob = await (await fetch(url)).blob();
      const obj = URL.createObjectURL(blob);
      if (janela) janela.location = obj; else location.href = obj;
    } else if (janela) janela.location = url; else location.href = url;
  } catch (e) { janela?.close(); erro(e); }
}

export async function excluirDocumento(doc) {
  if (!(await confirmar(`Excluir o documento "${doc.nome}"?`, { titulo: 'Excluir documento', ok: 'Excluir', perigo: true }))) return false;
  await db.motor.excluirArquivo(doc.caminho).catch(() => {});
  await db.motor.excluir('documentos', doc.id);
  await recarregar('documentos');
  aviso('Documento excluído.');
  return true;
}

export const tamanhoLegivel = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const iconeDoc = (d) => (d.tipo_mime?.startsWith('image/') ? ic.imagem : ic.arquivo);

export function itemDocumento(d, extra = '') {
  return `<li data-doc="${d.id}">
    <div class="avatar">${iconeDoc(d)}</div>
    <div class="info"><div class="t">${esc(d.nome)}</div><div class="s">${extra ? esc(extra) + ' · ' : ''}${tamanhoLegivel(d.tamanho || 0)} · ${dataBR(String(d.criado_em || '').slice(0, 10))}</div></div>
    <div class="acoes-li">
      <button class="btn claro pequeno" data-abrir="${d.id}">Abrir</button>
      <button class="btn perigo pequeno icone" data-excluir-doc="${d.id}" aria-label="Excluir">${ic.lixeira}</button>
    </div>
  </li>`;
}

/** Cartão de documentos para as telas de detalhe. */
export function cartaoDocumentos(entidade, entidadeId) {
  const docs = db.documentos.filter((d) => d.entidade === entidade && d.entidade_id === entidadeId)
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  return `<section class="cartao" data-docs="${entidade}:${entidadeId}">
    <div class="cab"><h2>Documentos</h2>
      <label class="btn claro pequeno">${ic.anexo} Anexar
        <input type="file" multiple accept="image/*,application/pdf,.doc,.docx" hidden data-upload>
      </label>
    </div>
    ${docs.length ? `<ul class="lista docs-lista">${docs.map((d) => itemDocumento(d)).join('')}</ul>`
      : vazio(ic.pasta, 'Nenhum documento', 'Anexe fotos ou PDFs (RG, comprovantes, contrato assinado, fotos do imóvel).')}
  </section>`;
}

/** Liga os eventos de um cartão de documentos. aoMudar() re-renderiza a tela. */
export function ligarDocumentos(raiz, aoMudar) {
  raiz.querySelectorAll('[data-docs]').forEach((sec) => {
    const [entidade, id] = sec.dataset.docs.split(':');
    const input = sec.querySelector('[data-upload]');
    input.onchange = async () => {
      if (!input.files.length) return;
      const rot = input.parentElement;
      rot.style.opacity = '.6'; rot.style.pointerEvents = 'none';
      try { await enviarDocumentos(entidade, id, [...input.files]); aoMudar(); }
      catch (e) { erro(e); rot.style.opacity = ''; rot.style.pointerEvents = ''; }
    };
  });
  ligarAcoesDocs(raiz, aoMudar);
}

export function ligarAcoesDocs(raiz, aoMudar) {
  raiz.querySelectorAll('[data-abrir]').forEach((b) => { b.onclick = () => abrirDocumento(db.documentos.find((d) => d.id === b.dataset.abrir)); });
  raiz.querySelectorAll('[data-excluir-doc]').forEach((b) => {
    b.onclick = async () => { try { if (await excluirDocumento(db.documentos.find((d) => d.id === b.dataset.excluirDoc))) aoMudar(); } catch (e) { erro(e); } };
  });
}
