-- =========================================================
-- Seu Barriga — estrutura do banco de dados (Supabase)
-- Cole tudo no "SQL Editor" do Supabase e clique em "Run".
-- Pode rodar de novo sem problema: nada é apagado.
-- =========================================================

-- Configurações do proprietário (uma linha por usuário)
create table if not exists public.configuracoes (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  proprietario_nome text,
  proprietario_documento text,      -- CPF ou CNPJ
  proprietario_endereco text,
  proprietario_cidade text,
  email_avisos text,
  dias_aviso_vencimento int not null default 5,
  dias_aviso_fim_contrato int not null default 60,
  modelo_contrato text,             -- texto do contrato com {{campos}}; vazio = modelo padrão
  mensagens jsonb,                  -- mensagens de WhatsApp personalizadas; vazio = padrão
  atualizado_em timestamptz not null default now()
);

-- Atualização para quem criou o banco antes desta coluna existir
alter table public.configuracoes add column if not exists mensagens jsonb;

create table if not exists public.imoveis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  apelido text not null,            -- ex.: "Casa da Rua A"
  tipo text,                        -- casa, apartamento, kitnet, sala...
  endereco text,
  bairro text,
  cidade text,
  uf text,
  cep text,
  observacoes text,
  criado_em timestamptz not null default now()
);

create table if not exists public.inquilinos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null,
  cpf text,
  rg text,
  telefone text,                    -- WhatsApp
  email text,
  profissao text,
  estado_civil text,
  fiador_nome text,
  fiador_cpf text,
  fiador_telefone text,
  observacoes text,
  criado_em timestamptz not null default now()
);

create table if not exists public.contratos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  imovel_id uuid not null references public.imoveis on delete restrict,
  inquilino_id uuid not null references public.inquilinos on delete restrict,
  valor_aluguel numeric(12,2) not null check (valor_aluguel >= 0),
  dia_vencimento int not null check (dia_vencimento between 1 and 31),
  caucao numeric(12,2),
  data_inicio date not null,
  data_fim date,
  encerrado_em date,                -- preenchido quando o contrato é encerrado antes/no fim
  observacoes text,
  criado_em timestamptz not null default now()
);

create table if not exists public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  contrato_id uuid not null references public.contratos on delete cascade,
  competencia date not null,        -- sempre o dia 1 do mês de referência
  valor_pago numeric(12,2) not null check (valor_pago >= 0),
  data_pagamento date not null,
  forma text,                       -- Pix, dinheiro, transferência...
  observacoes text,
  numero_recibo bigint generated always as identity,
  criado_em timestamptz not null default now(),
  unique (contrato_id, competencia)
);

create table if not exists public.documentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  entidade text not null check (entidade in ('imovel','inquilino','contrato')),
  entidade_id uuid not null,
  nome text not null,
  caminho text not null,            -- caminho no Storage
  tipo_mime text,
  tamanho bigint,
  criado_em timestamptz not null default now()
);

create index if not exists contratos_user_idx on public.contratos (user_id);
create index if not exists pagamentos_contrato_idx on public.pagamentos (contrato_id, competencia);
create index if not exists documentos_entidade_idx on public.documentos (entidade, entidade_id);

-- ---------- Segurança: cada usuário só enxerga os próprios dados ----------
do $$
declare t text;
begin
  foreach t in array array['configuracoes','imoveis','inquilinos','contratos','pagamentos','documentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "dono" on public.%I', t);
    execute format('create policy "dono" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- ---------- Armazenamento de arquivos (documentos) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documentos', 'documentos', false, 10485760)   -- até 10 MB por arquivo
on conflict (id) do nothing;

drop policy if exists "documentos do dono" on storage.objects;
create policy "documentos do dono" on storage.objects for all to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Controle dos avisos por e-mail (usado só pelo robô do GitHub) ----------
-- Evita mandar o mesmo aviso duas vezes. Sem política de acesso: só a chave secreta (service_role) lê/escreve.
create table if not exists public.avisos_enviados (
  chave text primary key,
  user_id uuid not null references auth.users on delete cascade,
  enviado_em timestamptz not null default now()
);
alter table public.avisos_enviados enable row level security;
