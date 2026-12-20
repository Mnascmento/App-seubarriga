import { db, modoDemo, ativarDemo } from '../db.js';
import { ic } from '../icones.js';
import { esc, topo, camposHTML, lerForm, aviso, erro, confirmar, modal, baixarBlob } from '../ui.js';
import { MODELO_PADRAO, CAMPOS_CONTRATO } from '../contrato-modelo.js';
import { hojeBR } from '../calc.js';

const CAMPOS_PROP = [
  { nome: 'proprietario_nome', rotulo: 'Nome completo', col: 6, ajuda: 'Sai nos recibos e contratos como quem recebe (locador).' },
  { nome: 'proprietario_documento', rotulo: 'CPF ou CNPJ', col: 3 },
  { nome: 'proprietario_cidade', rotulo: 'Cidade/UF', col: 3, placeholder: 'Ex.: Campinas/SP', ajuda: 'Local nos recibos e foro do contrato.' },
  { nome: 'proprietario_endereco', rotulo: 'Endereço', col: 6 },
];
const CAMPOS_AVISOS = [
  { nome: 'email_avisos', rotulo: 'E-mail para receber os avisos', tipo: 'email', col: 6, ajuda: 'Um resumo diário chega neste e-mail quando houver aluguel vencendo, atrasado ou contrato terminando.' },
  { nome: 'dias_aviso_vencimento', rotulo: 'Avisar vencimento com quantos dias?', tipo: 'number', passo: '1', min: 0, max: 30, col: 3 },
  { nome: 'dias_aviso_fim_contrato', rotulo: 'Avisar fim de contrato com quantos dias?', tipo: 'number', passo: '1', min: 1, max: 365, col: 3 },
];

async function salvar(dados, msg = 'Configurações salvas.') {
  db.config = await db.motor.salvarConfig({ ...dados });
  aviso(msg);
}

export async function render(el, rota, ctx) {
  const cfg = { dias_aviso_vencimento: 5, dias_aviso_fim_contrato: 60, ...db.config };
  const modelo = cfg.modelo_contrato || MODELO_PADRAO;
  el.innerHTML = `
    <div class="topo"><div><a class="voltar so-celular" href="#/mais">${ic.esquerda} Mais</a><h1>Configurações</h1><div class="sub">Seus dados, avisos e modelo de contrato.</div></div></div>
    <div class="conteudo pilha" style="max-width:900px">
      <section class="cartao" data-secao="prop"><div class="cab"><h2>Proprietário</h2></div>
        <form class="form" data-f="prop">${camposHTML(CAMPOS_PROP, cfg)}
          <div class="campo"><div><button class="btn" type="submit">Salvar</button></div></div></form>
      </section>

      <section class="cartao" data-secao="avisos"><div class="cab"><h2>Avisos</h2></div>
        <form class="form" data-f="avisos">${camposHTML(CAMPOS_AVISOS, cfg)}
          <div class="campo"><div><button class="btn" type="submit">Salvar</button></div>
          <span class="ajuda">Os avisos também aparecem no Painel sempre que você abre o app. O envio por e-mail depende da configuração do GitHub descrita no README.</span></div></form>
      </section>

      <section class="cartao" data-secao="modelo"><div class="cab"><h2>Modelo de contrato</h2>
        <button class="btn claro pequeno" data-campos>Ver campos disponíveis</button></div>
        <p style="margin:0 0 12px;color:var(--texto-2);font-size:14px">Campos entre <code>{{ }}</code> são preenchidos com os dados do contrato. Linhas que começam com "CLÁUSULA" saem em negrito; "# " vira título; <code>[ASSINATURAS]</code> insere as linhas de assinatura.
          <b>Recomendo que um advogado revise o texto uma vez.</b></p>
        <textarea class="grande" data-modelo aria-label="Texto do modelo de contrato">${esc(modelo)}</textarea>
        <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap">
          <button class="btn" data-salvar-modelo>Salvar modelo</button>
          <button class="btn claro" data-restaurar>Restaurar modelo padrão</button>
        </div>
      </section>

      <section class="cartao" data-secao="conta"><div class="cab"><h2>Conta e dados</h2></div>
        <dl class="dados" style="margin-bottom:16px">
          <div><dt>Conectado como</dt><dd>${esc(db.user?.email || '')}</dd></div>
          <div><dt>Armazenamento</dt><dd>${modoDemo() ? 'Modo demonstração (só neste navegador)' : 'Supabase (nuvem)'}</dd></div>
        </dl>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn claro" data-backup>${ic.baixar} Baixar cópia de segurança</button>
          ${modoDemo() ? `<button class="btn claro" data-reset-demo>${ic.desfazer} Recomeçar demonstração</button><button class="btn" data-sair-demo>Sair da demonstração</button>`
            : `<button class="btn claro" data-senha>Trocar senha</button>`}
        </div>
      </section>
    </div>`;

  const secao = rota.query.get('secao');
  if (secao) requestAnimationFrame(() => el.querySelector(`[data-secao="${secao}"]`)?.scrollIntoView({ block: 'start' }));

  el.querySelectorAll('[data-f]').forEach((f) => {
    const campos = f.dataset.f === 'prop' ? CAMPOS_PROP : CAMPOS_AVISOS;
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!f.reportValidity()) return;
      const b = f.querySelector('[type=submit]'); b.disabled = true;
      try { await salvar(lerForm(f, campos)); } catch (er) { erro(er); } finally { b.disabled = false; }
    };
  });
  el.querySelector('[data-salvar-modelo]').onclick = async () => {
    const t = el.querySelector('[data-modelo]').value;
    try { await salvar({ modelo_contrato: t.trim() === MODELO_PADRAO.trim() ? null : t }, 'Modelo de contrato salvo.'); } catch (e) { erro(e); }
  };
  el.querySelector('[data-restaurar]').onclick = async () => {
    if (!(await confirmar('Voltar ao modelo padrão? Suas alterações no texto serão perdidas.', { titulo: 'Restaurar modelo', ok: 'Restaurar', perigo: true }))) return;
    try { await salvar({ modelo_contrato: null }, 'Modelo padrão restaurado.'); ctx.render(); } catch (e) { erro(e); }
  };
  el.querySelector('[data-campos]').onclick = () => modal({
    titulo: 'Campos do contrato',
    corpo: `<table class="tabela"><tbody>${CAMPOS_CONTRATO.map(([k, d]) => `<tr><td><code>{{${k}}}</code></td><td>${esc(d)}</td></tr>`).join('')}</tbody></table>`,
  });
  el.querySelector('[data-backup]').onclick = () => {
    const { motor, user, ...dados } = db; // eslint-disable-line no-unused-vars
    const json = JSON.stringify({ app: 'seu-barriga', gerado_em: new Date().toISOString(), ...dados }, null, 2);
    baixarBlob(new Blob([json], { type: 'application/json' }), `seu-barriga-backup-${hojeBR()}.json`);
    aviso('Cópia baixada (dados; os arquivos anexados continuam no Supabase).');
  };
  el.querySelector('[data-senha]')?.addEventListener('click', () => {
    const m = modal({
      titulo: 'Trocar senha', tamanho: 'pequeno',
      corpo: `<form class="form"><div class="campo"><label for="ns">Nova senha</label><input id="ns" type="password" minlength="8" required autocomplete="new-password"><span class="ajuda">Mínimo de 8 caracteres.</span></div></form>`,
      rodape: `<button class="btn" data-ok>Salvar</button>`,
    });
    m.el.querySelector('[data-ok]').onclick = async () => {
      const i = m.el.querySelector('#ns'); if (!i.reportValidity()) return;
      try { await db.motor.novaSenha(i.value); m.fechar(); aviso('Senha alterada.'); } catch (e) { erro(e); }
    };
  });
  el.querySelector('[data-reset-demo]')?.addEventListener('click', async () => {
    if (!(await confirmar('Apagar os dados de exemplo e começar de novo?', { ok: 'Recomeçar', perigo: true }))) return;
    db.motor.apagarTudo(); location.reload();
  });
  el.querySelector('[data-sair-demo]')?.addEventListener('click', () => { ativarDemo(false); location.hash = ''; location.reload(); });
}
