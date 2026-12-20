<p align="center"><img src="icons/logo.svg" width="96" alt="Seu Barriga"></p>

# Seu Barriga — gestão de aluguéis

App pessoal (PWA) para controlar casas de aluguel: imóveis, inquilinos, contratos, aluguéis do mês,
recibos em PDF, avisos de vencimento/atraso/fim de contrato (no app e por e-mail), relatórios e documentos.

- **Interface:** GitHub Pages (grátis), funciona no computador e instala no celular como app.
- **Dados:** Supabase, plano grátis (banco + login + 1 GB para documentos). Celular e computador ficam sincronizados.
- **E-mails e "manter acordado":** GitHub Actions (grátis) roda uma vez por dia.

Quer só ver como é antes de configurar? Enquanto o `config.js` estiver vazio, a tela de primeiro acesso tem o link **"Abrir com dados de exemplo"**: o app abre com dados fictícios, salvos só no seu navegador. Depois de configurado, a tela de login mostra apenas e-mail e senha.

---

## Configuração (uma vez só, uns 15 minutos)

### 1. Criar o banco no Supabase
1. Crie uma conta em **supabase.com** e clique em **New project**. Região: *South America (São Paulo)*. Anote a senha do banco.
2. No menu do projeto, abra **SQL Editor**, cole todo o conteúdo do arquivo [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
3. Em **Authentication → Users → Add user → Create new user**, crie o **seu** usuário (e-mail e senha) e marque *Auto Confirm User*.
4. Em **Authentication → Sign In / Providers**, **desligue "Allow new users to sign up"**. Assim ninguém mais consegue criar conta.
5. Em **Authentication → URL Configuration**, coloque em *Site URL* o endereço do app: `https://SEU-USUARIO.github.io/app-seubarriga/` (serve para o link de "esqueci minha senha").
6. Em **Project Settings → API**, copie a **Project URL** e a chave **anon / publishable**.

### 2. Ligar o app ao Supabase
Escolha **uma** das opções:
- **Opção A (recomendada):** no GitHub, edite o arquivo [`config.js`](config.js) e cole a URL e a chave pública. A chave *anon/publishable* pode ficar no repositório sem problema, porque a segurança vem das regras do banco: cada usuário só vê os próprios dados.
- **Opção B:** deixe o `config.js` em branco. Na primeira vez que abrir o app em cada aparelho, ele pede esses dois dados.

### 3. Publicar no GitHub Pages
Repositório → **Settings → Pages** → *Source: Deploy from a branch* → Branch **main**, pasta **/ (root)** → **Save**.
Em 1 ou 2 minutos o app fica em `https://SEU-USUARIO.github.io/app-seubarriga/`.

### 4. Avisos por e-mail (e Supabase sempre ativo)
1. Crie uma conta grátis em **resend.com**, **com o mesmo e-mail em que você quer receber os avisos**. No plano grátis, sem domínio próprio, ela só envia para o e-mail da própria conta, o que basta para um app pessoal. Depois crie uma **API Key**.
2. No Supabase, em **Project Settings → API**, copie a chave **service_role / secret**. Essa é secreta: **nunca** coloque no código.
3. No GitHub, abra **Settings → Secrets and variables → Actions → New repository secret** e crie os três secrets:
   | Nome | Valor |
   |---|---|
   | `SUPABASE_URL` | a Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | a chave service_role / secret |
   | `RESEND_API_KEY` | a chave da Resend |
4. No app, em **Configurações → Avisos**, preencha o e-mail.
5. Para testar: aba **Actions → Avisos diários → Run workflow**.

A tarefa roda **todo dia às 07:17** (horário de Brasília). Ela só manda e-mail quando há novidade:
- **Aluguel vencendo:** quando faltam 5 dias (ajustável em Configurações).
- **Aluguel atrasado:** no 1º dia de atraso, e depois a cada 7 dias enquanto não for pago.
- **Fim de contrato:** aos 60 dias (ajustável), depois aos 30, aos 7 e no próprio dia; e de novo se o contrato vencer sem ser renovado ou encerrado.

### 5. Instalar no celular
- **iPhone:** abra o endereço no **Safari** → botão Compartilhar → **Adicionar à Tela de Início**.
- **Android:** abra no **Chrome** → menu ⋮ → **Instalar app**.
- **Computador (Chrome/Edge):** ícone de instalar na barra de endereço.

---

## Atualizações do banco

Se você criou o banco antes de uma destas novidades, rode o comando no Supabase (**SQL Editor → New query → Run**). Rodar de novo não faz mal.

**Mensagens do WhatsApp editáveis** (dezembro/2026):
```sql
alter table public.configuracoes add column if not exists mensagens jsonb;
notify pgrst, 'reload schema';
```

---

## Perguntas frequentes

**O Supabase grátis "pausa" o projeto?**
Pausa sim, depois de 7 dias sem nenhum acesso. Mas a tarefa diária do GitHub consulta o banco todo dia, então isso não acontece.
Se um dia acontecer, **nenhum dado é perdido**: basta entrar no painel do Supabase e clicar em **Restore project**, que ele volta em poucos minutos.
Atenção: projetos pausados há mais de 90 dias não podem mais ser restaurados pelo botão, só é possível baixar o backup.
Por isso, de vez em quando, use **Configurações → Baixar cópia de segurança** no app.

**Por que existe um commit automático "Sinal de vida mensal"?**
O GitHub desliga tarefas agendadas em repositórios sem nenhum commit há 60 dias. Por isso, no dia 1º de cada mês, a tarefa grava a data em `.github/ultima-execucao.txt`.

**Como o app sabe os aluguéis de cada mês?**
A partir dos contratos: valor, dia de vencimento, início e fim. Você só registra o pagamento ("Recebi").
Se o contrato passar da data de término sem ser encerrado, o app considera que ele foi prorrogado: continua gerando aluguéis e mostra o aviso para renovar ou encerrar.

**O modelo de contrato é válido juridicamente?**
Ele segue a estrutura comum de locação residencial da Lei nº 8.245/1991 e pode ser editado em Configurações.
Mesmo assim, **peça a um advogado para revisar o texto uma vez** antes de usar.

---

## Estrutura do código
Sem etapa de build: é HTML, CSS e JavaScript puro (módulos ES). As bibliotecas ficam em `vendor/`.

| Caminho | Conteúdo |
|---|---|
| `index.html`, `css/app.css` | Página e estilos (paleta: azul `#183B63`, amarelo `#F2B93B`, creme `#F5F1E8`, verde `#477C69`) |
| `js/app.js` | Navegação, login e layout |
| `js/calc.js` | Regras de cobrança, status e alertas (usado pelo app **e** pelo script de e-mail) |
| `js/db.js`, `js/demo.js` | Acesso ao Supabase e modo demonstração |
| `js/views/*` | Telas: painel, aluguéis, contratos, imóveis, inquilinos, documentos, relatórios, configurações |
| `js/pdf.js`, `js/contrato-modelo.js`, `js/extenso.js` | Recibo e contrato em PDF, valor por extenso |
| `supabase/schema.sql` | Tabelas, segurança (RLS) e armazenamento |
| `scripts/avisos.mjs`, `.github/workflows/avisos.yml` | Aviso diário por e-mail |
| `sw.js`, `manifest.webmanifest`, `icons/` | Instalação como app (PWA) |

Para rodar localmente: `python3 -m http.server` na pasta e abra `http://localhost:8000`.
