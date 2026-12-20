import { db, recarregar, porId, inquilinoDe, enderecoCompleto } from '../db.js';
import { ic } from '../icones.js';
import { esc, topo, modalForm, confirmar, aviso, erro, vazio } from '../ui.js';
import { hojeBR, contratoAtivo, brl, dataBR } from '../calc.js';
import { cartaoDocumentos, ligarDocumentos } from '../documentos.js';

const TIPOS = ['Casa', 'Apartamento', 'Kitnet', 'Sobrado', 'Sala comercial', 'Loja', 'Galpão', 'Terreno', 'Outro'].map((t) => [t, t]);
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ').map((u) => [u, u]);

const CAMPOS = [
  { nome: 'apelido', rotulo: 'Nome do imóvel', obrigatorio: true, col: 4, placeholder: 'Ex.: Casa da Rua das Flores', ajuda: 'Como você chama esse imóvel no dia a dia.' },
  { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: TIPOS, col: 2 },
  { secao: 'Endereço' },
  { nome: 'endereco', rotulo: 'Rua, número e complemento', col: 6 },
  { nome: 'bairro', rotulo: 'Bairro', col: 2 },
  { nome: 'cidade', rotulo: 'Cidade', col: 2 },
  { nome: 'uf', rotulo: 'UF', tipo: 'select', opcoes: UFS, col: 1 },
  { nome: 'cep', rotulo: 'CEP', col: 1, placeholder: '00000-000' },
  { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea', col: 6, placeholder: 'Quartos, nº da matrícula, IPTU, relógio de luz…' },
];

export function formImovel(imovel, aoSalvar) {
  modalForm({
    titulo: imovel ? 'Editar imóvel' : 'Novo imóvel', campos: CAMPOS, valores: imovel || {},
    aoSalvar: async (d) => {
      const r = imovel ? await db.motor.atualizar('imoveis', imovel.id, d) : await db.motor.inserir('imoveis', d);
      await recarregar('imoveis');
      aviso(imovel ? 'Imóvel atualizado.' : 'Imóvel cadastrado!');
      aoSalvar?.(r);
    },
  });
}

function contratoAtual(imovelId, hoje) {
  return db.contratos.find((c) => c.imovel_id === imovelId && contratoAtivo(c, hoje));
}

function lista(el, rota, ctx) {
  const hoje = hojeBR();
  el.innerHTML = `
    ${topo('Imóveis', `${db.imoveis.length} ${db.imoveis.length === 1 ? 'imóvel cadastrado' : 'imóveis cadastrados'}`, `<button class="btn" data-novo-imovel>${ic.mais} Novo imóvel</button>`)}
    <div class="conteudo">
      ${db.imoveis.length ? `<div class="itens">${db.imoveis.map((i) => {
        const c = contratoAtual(i.id, hoje);
        const inq = c ? inquilinoDe(c) : null;
        return `<a class="item" href="#/imoveis/${i.id}">
          <div class="avatar">${ic.casa}</div>
          <div class="info">
            <div class="t">${esc(i.apelido)}</div>
            <div class="s">${esc(enderecoCompleto(i) || i.tipo || '')}</div>
            <div class="rodape-item">
              ${c ? `<span class="etiqueta pago">Alugado</span><span class="etiqueta neutra">${esc(inq.nome?.split(' ')[0] || '')} · ${brl(c.valor_aluguel)}</span>` : '<span class="etiqueta pendente">Disponível</span>'}
              ${i.tipo ? `<span class="etiqueta neutra">${esc(i.tipo)}</span>` : ''}
            </div>
          </div></a>`;
      }).join('')}</div>` : `<div class="cartao">${vazio(ic.casa, 'Nenhum imóvel ainda', 'Cadastre seu primeiro imóvel para começar.', `<button class="btn" data-novo-imovel>${ic.mais} Novo imóvel</button>`)}</div>`}
    </div>`;
  el.querySelectorAll('[data-novo-imovel]').forEach((b) => { b.onclick = () => formImovel(null, (r) => ctx.irPara(`#/imoveis/${r.id}`)); });
  if (rota.query.get('novo')) { history.replaceState(null, '', '#/imoveis'); formImovel(null, (r) => ctx.irPara(`#/imoveis/${r.id}`)); }
}

function detalhe(el, rota, ctx) {
  const i = porId('imoveis', rota.id);
  if (!i) { el.innerHTML = `<div class="conteudo">${vazio(ic.casa, 'Imóvel não encontrado', '')}</div>`; return; }
  const hoje = hojeBR();
  const contratos = db.contratos.filter((c) => c.imovel_id === i.id).sort((a, b) => b.data_inicio.localeCompare(a.data_inicio));
  const atual = contratoAtual(i.id, hoje);
  const campo = (r, v) => (v ? `<div><dt>${r}</dt><dd>${esc(v)}</dd></div>` : '');

  el.innerHTML = `
    <div class="topo"><div><a class="voltar" href="#/imoveis">${ic.esquerda} Imóveis</a><h1>${esc(i.apelido)}</h1>
      <div class="sub">${atual ? '<span class="etiqueta pago">Alugado</span>' : '<span class="etiqueta pendente">Disponível</span>'}</div></div>
      <div class="acoes"><button class="btn claro" data-editar>${ic.editar} Editar</button><button class="btn perigo" data-excluir>${ic.lixeira} Excluir</button></div></div>
    <div class="conteudo pilha">
      <div class="grade meio">
        <section class="cartao"><div class="cab"><h2>Dados do imóvel</h2></div>
          <dl class="dados">
            ${campo('Tipo', i.tipo)}${campo('Endereço', i.endereco)}${campo('Bairro', i.bairro)}
            ${campo('Cidade', [i.cidade, i.uf].filter(Boolean).join('/'))}${campo('CEP', i.cep)}
          </dl>
          ${i.observacoes ? `<p style="white-space:pre-wrap;margin:14px 0 0;color:var(--texto-2)">${esc(i.observacoes)}</p>` : ''}
        </section>
        <section class="cartao"><div class="cab"><h2>Contratos</h2>
          <a class="btn claro pequeno" href="#/contratos?novo=1&imovel=${i.id}">${ic.mais} Novo contrato</a></div>
          ${contratos.length ? `<ul class="lista">${contratos.map((c) => {
            const inq = inquilinoDe(c);
            const ativo = contratoAtivo(c, hoje);
            return `<li><div class="avatar">${ic.contrato}</div>
              <div class="info"><div class="t">${esc(inq.nome)}</div><div class="s">${dataBR(c.data_inicio)} a ${dataBR(c.encerrado_em || c.data_fim) || 'indeterminado'} · ${brl(c.valor_aluguel)}</div></div>
              <div class="acoes-li">${ativo ? '<span class="etiqueta pago">Ativo</span>' : '<span class="etiqueta neutra">Encerrado</span>'}<a class="btn claro pequeno" href="#/contratos/${c.id}">Ver</a></div></li>`;
          }).join('')}</ul>` : vazio(ic.contrato, 'Sem contratos', 'Este imóvel ainda não tem contrato.')}
        </section>
      </div>
      ${cartaoDocumentos('imovel', i.id)}
    </div>`;

  el.querySelector('[data-editar]').onclick = () => formImovel(i, () => ctx.render());
  el.querySelector('[data-excluir]').onclick = async () => {
    if (contratos.length) { aviso('Este imóvel tem contratos. Exclua os contratos antes.', 'erro'); return; }
    if (!(await confirmar(`Excluir o imóvel "${i.apelido}"?`, { titulo: 'Excluir imóvel', ok: 'Excluir', perigo: true }))) return;
    try { await db.motor.excluir('imoveis', i.id); await recarregar('imoveis'); aviso('Imóvel excluído.'); ctx.irPara('#/imoveis'); } catch (e) { erro(e); }
  };
  ligarDocumentos(el, () => ctx.render());
}

export async function render(el, rota, ctx) {
  if (rota.id) detalhe(el, rota, ctx); else lista(el, rota, ctx);
}
