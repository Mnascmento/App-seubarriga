import { db, recarregar, porId, imovelDe } from '../db.js';
import { ic } from '../icones.js';
import { esc, topo, modalForm, confirmar, aviso, erro, vazio, iniciais, linkWhats } from '../ui.js';
import { hojeBR, contratoAtivo, brl, dataBR } from '../calc.js';
import { cartaoDocumentos, ligarDocumentos } from '../documentos.js';

const ESTADO_CIVIL = ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Viúvo(a)'].map((e) => [e, e]);

const CAMPOS = [
  { nome: 'nome', rotulo: 'Nome completo', obrigatorio: true, col: 6 },
  { nome: 'cpf', rotulo: 'CPF', col: 3, placeholder: '000.000.000-00' },
  { nome: 'rg', rotulo: 'RG', col: 3 },
  { nome: 'telefone', rotulo: 'Celular / WhatsApp', tipo: 'tel', col: 3, placeholder: '(00) 90000-0000', ajuda: 'Usado no botão de WhatsApp.' },
  { nome: 'email', rotulo: 'E-mail', tipo: 'email', col: 3 },
  { nome: 'profissao', rotulo: 'Profissão', col: 3 },
  { nome: 'estado_civil', rotulo: 'Estado civil', tipo: 'select', opcoes: ESTADO_CIVIL, col: 3 },
  { secao: 'Fiador (opcional)' },
  { nome: 'fiador_nome', rotulo: 'Nome do fiador', col: 6 },
  { nome: 'fiador_cpf', rotulo: 'CPF do fiador', col: 3 },
  { nome: 'fiador_telefone', rotulo: 'Telefone do fiador', tipo: 'tel', col: 3 },
  { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea', col: 6 },
];

export function formInquilino(inq, aoSalvar) {
  modalForm({
    titulo: inq ? 'Editar inquilino' : 'Novo inquilino', campos: CAMPOS, valores: inq || {},
    aoSalvar: async (d) => {
      const r = inq ? await db.motor.atualizar('inquilinos', inq.id, d) : await db.motor.inserir('inquilinos', d);
      await recarregar('inquilinos');
      aviso(inq ? 'Inquilino atualizado.' : 'Inquilino cadastrado!');
      aoSalvar?.(r);
    },
  });
}

function lista(el, rota, ctx) {
  const hoje = hojeBR();
  const q = (rota.query.get('q') || '').toLowerCase();
  const itens = db.inquilinos.filter((i) => !q || [i.nome, i.cpf, i.telefone].some((v) => (v || '').toLowerCase().includes(q)));
  el.innerHTML = `
    ${topo('Inquilinos', `${db.inquilinos.length} ${db.inquilinos.length === 1 ? 'inquilino cadastrado' : 'inquilinos cadastrados'}`, `<button class="btn" data-novo-inq>${ic.mais} Novo inquilino</button>`)}
    <div class="conteudo">
      ${db.inquilinos.length > 6 ? `<div class="busca"><input type="search" placeholder="Buscar por nome, CPF ou telefone" value="${esc(q)}" data-busca></div>` : ''}
      ${itens.length ? `<div class="itens">${itens.map((i) => {
        const ativos = db.contratos.filter((c) => c.inquilino_id === i.id && contratoAtivo(c, hoje));
        return `<a class="item" href="#/inquilinos/${i.id}">
          <div class="avatar">${esc(iniciais(i.nome))}</div>
          <div class="info"><div class="t">${esc(i.nome)}</div><div class="s">${esc(i.telefone || i.email || 'Sem contato')}</div>
            <div class="rodape-item">${ativos.length ? ativos.map((c) => `<span class="etiqueta azul">${esc(imovelDe(c).apelido)}</span>`).join('') : '<span class="etiqueta neutra">Sem contrato ativo</span>'}</div>
          </div></a>`;
      }).join('')}</div>` : `<div class="cartao">${vazio(ic.pessoa, q ? 'Ninguém encontrado' : 'Nenhum inquilino ainda', q ? 'Tente outra busca.' : 'Cadastre seu primeiro inquilino.', q ? '' : `<button class="btn" data-novo-inq>${ic.mais} Novo inquilino</button>`)}</div>`}
    </div>`;
  el.querySelectorAll('[data-novo-inq]').forEach((b) => { b.onclick = () => formInquilino(null, (r) => ctx.irPara(`#/inquilinos/${r.id}`)); });
  const busca = el.querySelector('[data-busca]');
  if (busca) {
    let t; busca.oninput = () => { clearTimeout(t); t = setTimeout(() => { history.replaceState(null, '', `#/inquilinos?q=${encodeURIComponent(busca.value)}`); ctx.render().then(() => { const b = el.querySelector('[data-busca]'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }); }, 250); };
  }
  if (rota.query.get('novo')) { history.replaceState(null, '', '#/inquilinos'); formInquilino(null, (r) => ctx.irPara(`#/inquilinos/${r.id}`)); }
}

function detalhe(el, rota, ctx) {
  const i = porId('inquilinos', rota.id);
  if (!i) { el.innerHTML = `<div class="conteudo">${vazio(ic.pessoa, 'Inquilino não encontrado', '')}</div>`; return; }
  const hoje = hojeBR();
  const contratos = db.contratos.filter((c) => c.inquilino_id === i.id).sort((a, b) => b.data_inicio.localeCompare(a.data_inicio));
  const campo = (r, v) => (v ? `<div><dt>${r}</dt><dd>${esc(v)}</dd></div>` : '');
  const whats = linkWhats(i.telefone, `Olá, ${i.nome.split(' ')[0]}!`);

  el.innerHTML = `
    <div class="topo"><div><a class="voltar" href="#/inquilinos">${ic.esquerda} Inquilinos</a><h1>${esc(i.nome)}</h1></div>
      <div class="acoes">
        ${whats ? `<a class="btn whats" href="${esc(whats)}" target="_blank" rel="noopener">${ic.whats} WhatsApp</a>` : ''}
        <button class="btn claro" data-editar>${ic.editar} Editar</button><button class="btn perigo" data-excluir>${ic.lixeira} Excluir</button></div></div>
    <div class="conteudo pilha">
      <div class="grade meio">
        <section class="cartao"><div class="cab"><h2>Dados pessoais</h2></div>
          <dl class="dados">
            ${campo('CPF', i.cpf)}${campo('RG', i.rg)}${campo('Celular', i.telefone)}${campo('E-mail', i.email)}
            ${campo('Profissão', i.profissao)}${campo('Estado civil', i.estado_civil)}
            ${campo('Fiador', i.fiador_nome)}${campo('CPF do fiador', i.fiador_cpf)}${campo('Tel. do fiador', i.fiador_telefone)}
          </dl>
          ${i.observacoes ? `<p style="white-space:pre-wrap;margin:14px 0 0;color:var(--texto-2)">${esc(i.observacoes)}</p>` : ''}
        </section>
        <section class="cartao"><div class="cab"><h2>Contratos</h2>
          <a class="btn claro pequeno" href="#/contratos?novo=1&inquilino=${i.id}">${ic.mais} Novo contrato</a></div>
          ${contratos.length ? `<ul class="lista">${contratos.map((c) => `<li><div class="avatar">${ic.casa}</div>
              <div class="info"><div class="t">${esc(imovelDe(c).apelido)}</div><div class="s">${dataBR(c.data_inicio)} a ${dataBR(c.encerrado_em || c.data_fim) || 'indeterminado'} · ${brl(c.valor_aluguel)}</div></div>
              <div class="acoes-li">${contratoAtivo(c, hoje) ? '<span class="etiqueta pago">Ativo</span>' : '<span class="etiqueta neutra">Encerrado</span>'}<a class="btn claro pequeno" href="#/contratos/${c.id}">Ver</a></div></li>`).join('')}</ul>`
            : vazio(ic.contrato, 'Sem contratos', 'Este inquilino ainda não tem contrato.')}
        </section>
      </div>
      ${cartaoDocumentos('inquilino', i.id)}
    </div>`;

  el.querySelector('[data-editar]').onclick = () => formInquilino(i, () => ctx.render());
  el.querySelector('[data-excluir]').onclick = async () => {
    if (contratos.length) { aviso('Este inquilino tem contratos. Exclua os contratos antes.', 'erro'); return; }
    if (!(await confirmar(`Excluir "${i.nome}"?`, { titulo: 'Excluir inquilino', ok: 'Excluir', perigo: true }))) return;
    try { await db.motor.excluir('inquilinos', i.id); await recarregar('inquilinos'); aviso('Inquilino excluído.'); ctx.irPara('#/inquilinos'); } catch (e) { erro(e); }
  };
  ligarDocumentos(el, () => ctx.render());
}

export async function render(el, rota, ctx) {
  if (rota.id) detalhe(el, rota, ctx); else lista(el, rota, ctx);
}
