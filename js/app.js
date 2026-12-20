import { db, iniciarMotor, carregarTudo, lerConfigSupabase, salvarConfigSupabase, modoDemo, ativarDemo } from './db.js';
import { ic } from './icones.js';
import { esc, aviso, erro, modal, $ } from './ui.js';

import * as painel from './views/painel.js';
import * as alugueis from './views/alugueis.js';
import * as imoveis from './views/imoveis.js';
import * as inquilinos from './views/inquilinos.js';
import * as contratos from './views/contratos.js';
import { encerrarContrato } from './views/contratos.js';
import * as documentos from './views/documentos.js';
import * as relatorios from './views/relatorios.js';
import * as config from './views/config.js';
import * as mais from './views/mais.js';

const app = document.getElementById('app');

const ROTAS = {
  painel: { view: painel, titulo: 'Painel', icone: ic.painel },
  alugueis: { view: alugueis, titulo: 'Aluguéis', icone: ic.dinheiro },
  contratos: { view: contratos, titulo: 'Contratos', icone: ic.contrato },
  imoveis: { view: imoveis, titulo: 'Imóveis', icone: ic.casa },
  inquilinos: { view: inquilinos, titulo: 'Inquilinos', icone: ic.pessoa },
  documentos: { view: documentos, titulo: 'Documentos', icone: ic.pasta },
  relatorios: { view: relatorios, titulo: 'Relatórios', icone: ic.grafico },
  config: { view: config, titulo: 'Configurações', icone: ic.config },
  mais: { view: mais, titulo: 'Mais', icone: ic.menu },
};
const MENU_LATERAL = ['painel', 'alugueis', 'contratos', 'imoveis', 'inquilinos', 'documentos', 'relatorios'];
const NAV_MOVEL = ['painel', 'alugueis', 'contratos', 'relatorios'];
const MAIS_MOVEL = ['mais', 'imoveis', 'inquilinos', 'documentos', 'config'];

function lerRota() {
  const h = location.hash.replace(/^#\/?/, '');
  const [caminho, qs] = h.split('?');
  const [nome, id] = caminho.split('/');
  return { nome: ROTAS[nome] ? nome : 'painel', id: id || null, query: new URLSearchParams(qs || '') };
}

export function irPara(hash) { location.hash = hash; }

// ---------- Layout ----------
function layout() {
  app.innerHTML = `
    <div class="layout">
      <aside class="lateral">
        <button class="btn amarelo btn-novo-lateral" data-novo>${ic.mais} Novo</button>
        <div class="rotulo">Menu</div>
        <ul class="menu">${MENU_LATERAL.map((r) => `<li><a href="#/${r}" data-rota="${r}">${ROTAS[r].icone}${ROTAS[r].titulo}</a></li>`).join('')}</ul>
        <div class="rodape">
          ${modoDemo() ? '<div class="etiqueta pendente" style="margin:0 0 10px 10px">Modo demonstração</div>' : ''}
          <ul class="menu">
            <li><a href="#/config" data-rota="config">${ic.config}Configurações</a></li>
            <li><a href="#" data-sair>${ic.sair}Sair</a></li>
          </ul>
        </div>
      </aside>
      <div class="principal">
        <div class="barra-movel" aria-hidden="true"></div>
        <main id="pagina"></main>
      </div>
      <button class="fab" data-novo aria-label="Novo">${ic.mais}</button>
      <nav class="nav-movel" aria-label="Navegação">
        ${NAV_MOVEL.map((r) => `<a href="#/${r}" data-rota="${r}">${ROTAS[r].icone}${ROTAS[r].titulo}</a>`).join('')}
        <a href="#/mais" data-mais>${ic.menu}Mais</a>
      </nav>
    </div>`;
  app.querySelectorAll('[data-novo]').forEach((b) => { b.onclick = menuNovo; });
  app.querySelectorAll('[data-sair]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); sair(); }; });
}

function marcarAtivo(nome) {
  app.querySelectorAll('[data-rota]').forEach((a) => a.classList.toggle('ativo', a.dataset.rota === nome));
  const mais = app.querySelector('[data-mais]');
  mais?.classList.toggle('ativo', MAIS_MOVEL.includes(nome));
  const fab = app.querySelector('.fab');
  if (fab) fab.hidden = nome === 'mais';
}

function menuNovo() {
  const opcoes = [
    [ic.dinheiro, 'Registrar pagamento', 'Marcar um aluguel como recebido', '#/alugueis'],
    [ic.contrato, 'Novo contrato', 'Ligar um imóvel a um inquilino', '#/contratos?novo=1'],
    [ic.casa, 'Novo imóvel', 'Cadastrar uma casa ou apartamento', '#/imoveis?novo=1'],
    [ic.pessoa, 'Novo inquilino', 'Cadastrar os dados de quem aluga', '#/inquilinos?novo=1'],
    [ic.anexo, 'Enviar documento', 'Guardar foto ou PDF', '#/documentos?novo=1'],
  ];
  const item = (i, t, s, attr) => `<li><${attr.startsWith('href') ? 'a' : 'button type="button"'} ${attr}>
    <span class="mm-ico">${i}</span><span class="mm-txt"><b>${t}</b><small>${s}</small></span><span class="mm-seta">${ic.seta}</span></${attr.startsWith('href') ? 'a' : 'button'}></li>`;
  const m = modal({
    titulo: 'O que você quer fazer?', tamanho: 'pequeno folha',
    corpo: `<ul class="menu-mais menu-novo">
      ${opcoes.map(([i, t, s, h]) => item(i, t, s, `href="${h}" data-ir`)).join('')}
      ${item(ic.chave, 'Encerrar contrato', 'O inquilino saiu da casa', 'data-encerrar class="perigo"')}
    </ul>`,
  });
  m.el.querySelectorAll('[data-ir]').forEach((a) => { a.onclick = () => { m.fechar(); if (location.hash === a.getAttribute('href')) render(); }; });
  m.el.querySelector('[data-encerrar]').onclick = () => { m.fechar(); encerrarContrato(null, (c) => irPara(`#/contratos/${c.id}`)); };
}

async function sair() {
  if (modoDemo()) { ativarDemo(false); location.hash = ''; location.reload(); return; }
  await db.motor.sair();
  location.hash = '';
  location.reload();
}

// ---------- Renderização ----------
let renderizando = 0;
export async function render() {
  const pagina = document.getElementById('pagina');
  if (!pagina) return;
  const rota = lerRota();
  marcarAtivo(rota.nome);
  const n = ++renderizando;
  try {
    await ROTAS[rota.nome].view.render(pagina, rota, { render, irPara, sair });
    if (n === renderizando) {
      document.title = `${ROTAS[rota.nome].titulo} · Seu Barriga`;
    }
  } catch (e) {
    erro(e);
    pagina.innerHTML = `<div class="conteudo"><div class="cartao">Algo deu errado ao abrir esta tela: ${esc(e.message)}</div></div>`;
  }
}

// ---------- Telas de entrada ----------
function telaConfigurar() {
  app.innerHTML = `
    <div class="tela-login"><div class="caixa-login" style="max-width:460px">
      <div class="logo"><img src="icons/logo.svg" alt=""><h1>Seu Barriga</h1><p>Primeiro acesso neste aparelho</p></div>
      <form class="form" id="f-cfg">
        <div class="campo"><label for="c-url">URL do projeto Supabase</label><input id="c-url" required placeholder="https://xxxx.supabase.co" type="url"></div>
        <div class="campo"><label for="c-key">Chave pública (anon key)</label><textarea id="c-key" required style="min-height:70px" placeholder="eyJhbGciOi..."></textarea>
          <span class="ajuda">No Supabase: Project Settings → API. Fica salvo só neste aparelho.</span></div>
        <div class="campo"><button class="btn" type="submit">Continuar</button></div>
      </form>
      <p style="text-align:center;margin:16px 0 0;color:var(--texto-2);font-size:14px">Só quer conhecer o app?<br><button class="link-btn" id="b-demo">Abrir com dados de exemplo</button></p>
    </div></div>`;
  $('#f-cfg').onsubmit = (e) => {
    e.preventDefault();
    salvarConfigSupabase($('#c-url').value, $('#c-key').value);
    iniciar();
  };
  $('#b-demo').onclick = () => { ativarDemo(true); iniciar(); };
}

function telaLogin() {
  const cfg = lerConfigSupabase();
  app.innerHTML = `
    <div class="tela-login"><div class="caixa-login">
      <div class="logo"><img src="icons/logo.svg" alt=""><h1>Seu Barriga</h1><p>Gestão dos seus aluguéis</p></div>
      <form class="form" id="f-login">
        <div class="campo"><label for="l-email">E-mail</label><input id="l-email" type="email" required autocomplete="username"></div>
        <div class="campo"><label for="l-senha">Senha</label><input id="l-senha" type="password" required autocomplete="current-password"></div>
        <div class="campo"><button class="btn" type="submit" id="b-entrar">Entrar</button></div>
      </form>
      <p style="text-align:center;margin:14px 0 0"><button class="link-btn" id="b-esqueci">Esqueci minha senha</button></p>
      <p style="text-align:center;margin:4px 0 0;font-size:13px">
        <button class="link-btn" id="b-demo" style="font-weight:500;color:var(--texto-2)">Ver demonstração</button>
        ${cfg && !cfg.fixa ? `· <button class="link-btn" id="b-trocar" style="font-weight:500;color:var(--texto-2)">Trocar projeto</button>` : ''}
      </p>
    </div></div>`;
  $('#f-login').onsubmit = async (e) => {
    e.preventDefault();
    const b = $('#b-entrar'); b.disabled = true;
    try { await db.motor.entrar($('#l-email').value.trim(), $('#l-senha').value); await iniciar(); }
    catch (er) { aviso(/invalid/i.test(er.message) ? 'E-mail ou senha incorretos.' : er.message, 'erro'); }
    finally { b.disabled = false; }
  };
  $('#b-esqueci').onclick = async () => {
    const email = $('#l-email').value.trim();
    if (!email) { aviso('Digite seu e-mail primeiro.', 'erro'); $('#l-email').focus(); return; }
    try { await db.motor.recuperarSenha(email); aviso('Enviamos um link para redefinir a senha no seu e-mail.'); } catch (er) { erro(er); }
  };
  $('#b-demo').onclick = () => { ativarDemo(true); iniciar(); };
  const trocar = $('#b-trocar');
  if (trocar) trocar.onclick = () => { localStorage.removeItem('seubarriga:supabase'); iniciar(); };
}

function pedirNovaSenha() {
  const m = modal({
    titulo: 'Definir nova senha', tamanho: 'pequeno',
    corpo: `<form class="form"><div class="campo"><label for="n-s">Nova senha</label><input id="n-s" type="password" minlength="8" required autocomplete="new-password"><span class="ajuda">Mínimo de 8 caracteres.</span></div></form>`,
    rodape: `<button class="btn" data-ok>Salvar senha</button>`,
  });
  m.el.querySelector('[data-ok]').onclick = async () => {
    const v = m.el.querySelector('#n-s');
    if (!v.reportValidity()) return;
    try { await db.motor.novaSenha(v.value); m.fechar(); aviso('Senha alterada!'); } catch (e) { erro(e); }
  };
}

async function iniciar() {
  app.innerHTML = '<div class="carregando"><div class="giro"></div></div>';
  if (!iniciarMotor()) return telaConfigurar();
  db.motor.aoRecuperarSenha(() => setTimeout(pedirNovaSenha, 300));
  try {
    db.user = await db.motor.usuario();
    if (!db.user) return telaLogin();
    await carregarTudo();
  } catch (e) {
    erro(e);
    if (!db.user) return telaLogin();
    app.innerHTML = `<div class="tela-login"><div class="caixa-login"><div class="logo"><img src="icons/logo.svg" alt=""><h1>Sem conexão</h1>
      <p>Não foi possível carregar seus dados. Verifique a internet.</p></div><button class="btn" onclick="location.reload()">Tentar de novo</button></div></div>`;
    return;
  }
  layout();
  render();
}

window.addEventListener('hashchange', () => { document.querySelector('.fundo-modal')?.remove(); render(); window.scrollTo(0, 0); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

iniciar();
