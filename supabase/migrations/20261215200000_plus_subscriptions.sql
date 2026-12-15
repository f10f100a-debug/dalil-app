-- اشتراكات دليل+ (آيفون). القراءة والكتابة من دالة dalil-plus فقط (service role)، ولا شي مكشوف للعامة.
create table if not exists public.plus_subs (
  original_tx text primary key,
  product text not null,
  expires_at timestamptz,
  revoked boolean not null default false,
  env text,
  family boolean not null default false,
  trial boolean not null default false,
  auto_renew boolean,
  last_tx text,
  last_kind text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.plus_tokens (
  tok uuid not null,
  original_tx text not null references public.plus_subs(original_tx) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tok, original_tx)
);
create index if not exists plus_tokens_tx on public.plus_tokens(original_tx);
alter table public.plus_subs enable row level security;
alter table public.plus_tokens enable row level security;
revoke all on public.plus_subs, public.plus_tokens from anon, authenticated;
