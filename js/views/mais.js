// Tela "Mais": perfil do proprietário e atalhos para as demais áreas do app.
import { db, modoDemo } from '../db.js';
import { ic } from '../icones.js';
import { esc, iniciais } from '../ui.js';

const ITENS = [
  { href: '#/imoveis', icone: 'casa', texto: 'Imóveis' },
  { href: '#/inquilinos', icone: 'pessoa', texto: 'Inquilinos' },
  { href: '#/documentos', icone: 'pasta', texto: 'Documentos' },
  { href: '#/config?secao=prop', icone: 'perfil', texto: 'Meus dados' },
  { href: '#/config?secao=assinatura', icone: 'editar', texto: 'Assinatura dos recibos' },
  { href: '#/config?secao=avisos', icone: 'sino', texto: 'Avisos e notificações' },
  { href: '#/config?secao=mensagens', icone: 'whats', texto: 'Mensagens do WhatsApp' },
  { href: '#/config?secao=modelo', icone: 'contrato', texto: 'Modelo de contrato' },
  { href: '#/config?secao=conta', icone: 'cadeado', texto: 'Conta e segurança' },
];

export async function render(el, rota, ctx) {
  const nome = db.config.proprietario_nome || 'Proprietário';
  const email = db.user?.email || '';
  el.innerHTML = `
    <div class="conteudo tela-mais">
      <h1 class="mais-titulo">Mais</h1>
      <a class="perfil" href="#/config?secao=prop">
        <span class="perfil-avatar">${esc(iniciais(nome))}</span>
        <span class="perfil-info"><b>${esc(nome)}</b><span>${esc(modoDemo() ? 'Modo demonstração' : email)}</span></span>
      </a>
      <ul class="menu-mais">
        ${ITENS.map((i) => `<li><a href="${i.href}"><span class="mm-ico">${ic[i.icone]}</span><span class="mm-txt">${i.texto}</span><span class="mm-seta">${ic.seta}</span></a></li>`).join('')}
        <li><button type="button" class="sair" data-sair-mais><span class="mm-ico">${ic.sair}</span><span class="mm-txt">Sair</span></button></li>
      </ul>
    </div>`;
  el.querySelector('[data-sair-mais]').onclick = () => ctx.sair();
}
