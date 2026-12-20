import { db, porId, imovelDe, inquilinoDe } from '../db.js';
import { ic } from '../icones.js';
import { esc, topo, modal, erro, vazio } from '../ui.js';
import { itemDocumento, ligarAcoesDocs, enviarDocumentos, tamanhoLegivel } from '../documentos.js';

const NOMES = { imovel: 'Imóvel', inquilino: 'Inquilino', contrato: 'Contrato' };

function nomeEntidade(d) {
  if (d.entidade === 'imovel') return porId('imoveis', d.entidade_id)?.apelido || 'Imóvel excluído';
  if (d.entidade === 'inquilino') return porId('inquilinos', d.entidade_id)?.nome || 'Inquilino excluído';
  const c = porId('contratos', d.entidade_id);
  return c ? `Contrato · ${imovelDe(c).apelido}` : 'Contrato excluído';
}

let filtro = '';

function novoUpload(ctx) {
  const opcoes = [
    ...db.imoveis.map((i) => [`imovel:${i.id}`, `Imóvel · ${i.apelido}`]),
    ...db.inquilinos.map((i) => [`inquilino:${i.id}`, `Inquilino · ${i.nome}`]),
    ...db.contratos.map((c) => [`contrato:${c.id}`, `Contrato · ${imovelDe(c).apelido} (${inquilinoDe(c).nome})`]),
  ];
  if (!opcoes.length) { erro(new Error('Cadastre um imóvel, inquilino ou contrato primeiro.')); return; }
  const m = modal({
    titulo: 'Anexar documento',
    corpo: `<form class="form">
      <div class="campo"><label for="d-ent">Ligar a</label><select id="d-ent" required><option value="">Selecione…</option>${opcoes.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></div>
      <div class="campo"><label for="d-arq">Arquivos</label><input id="d-arq" type="file" multiple required accept="image/*,application/pdf,.doc,.docx">
        <span class="ajuda">Fotos são reduzidas automaticamente para economizar espaço. Máx. 10 MB por arquivo.</span></div>
    </form>`,
    rodape: `<button class="btn claro" data-c>Cancelar</button><button class="btn" data-ok>${ic.enviar} Enviar</button>`,
  });
  m.el.querySelector('[data-c]').onclick = m.fechar;
  m.el.querySelector('[data-ok]').onclick = async (e) => {
    const sel = m.el.querySelector('#d-ent'), arq = m.el.querySelector('#d-arq');
    if (!sel.reportValidity() || !arq.reportValidity()) return;
    e.target.disabled = true;
    try { const [ent, id] = sel.value.split(':'); await enviarDocumentos(ent, id, [...arq.files]); m.fechar(); ctx.render(); }
    catch (er) { erro(er); e.target.disabled = false; }
  };
}

export async function render(el, rota, ctx) {
  const docs = [...db.documentos].sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  const vis = filtro ? docs.filter((d) => d.entidade === filtro) : docs;
  const total = docs.reduce((s, d) => s + (d.tamanho || 0), 0);
  el.innerHTML = `
    ${topo('Documentos', `${docs.length} ${docs.length === 1 ? 'arquivo' : 'arquivos'} · ${tamanhoLegivel(total)} de 1 GB usados`, `<button class="btn" data-up>${ic.anexo} Anexar</button>`)}
    <div class="conteudo">
      <div class="busca">
        <select data-filtro aria-label="Filtrar por tipo">
          <option value="">Todos os documentos</option>
          ${Object.entries(NOMES).map(([v, t]) => `<option value="${v}" ${filtro === v ? 'selected' : ''}>${t}s</option>`).join('')}
        </select>
      </div>
      <section class="cartao">
        ${vis.length ? `<ul class="lista docs-lista">${vis.map((d) => itemDocumento(d, nomeEntidade(d))).join('')}</ul>`
          : vazio(ic.pasta, 'Nenhum documento', 'Anexe RG, comprovantes, contratos assinados e fotos dos imóveis.', `<button class="btn" data-up>${ic.anexo} Anexar</button>`)}
      </section>
    </div>`;
  el.querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => novoUpload(ctx); });
  el.querySelector('[data-filtro]').onchange = (e) => { filtro = e.target.value; ctx.render(); };
  ligarAcoesDocs(el, () => ctx.render());
  if (rota.query?.get('novo')) { history.replaceState(null, '', '#/documentos'); novoUpload(ctx); }
}
