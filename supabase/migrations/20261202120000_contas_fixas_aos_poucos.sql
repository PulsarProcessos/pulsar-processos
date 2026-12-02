-- Conta fixa paga aos poucos (ex.: mercado): o valor da conta é o previsto do mês e cada compra
-- vira um lançamento "parcial" ligado a ela (conta_fixa_id + competência). As contas pagas de uma
-- vez continuam como antes: um único pagamento por mês.

alter table public.pessoal_contas_fixas
  add column em_partes boolean not null default false;

alter table public.pessoal_lancamentos
  add column parcial boolean not null default false;

-- Antes: um lançamento por conta e mês. Agora o limite vale só para o pagamento inteiro (protege
-- contra "Paguei" duas vezes); as compras parciais podem ser várias no mesmo mês.
alter table public.pessoal_lancamentos
  drop constraint pessoal_lancamentos_conta_fixa_id_competencia_key;

create unique index pessoal_lancamentos_conta_fixa_mes_inteiro
  on public.pessoal_lancamentos (conta_fixa_id, competencia)
  where not parcial;

-- Soma das compras de uma conta no mês.
create index idx_pessoal_lancamentos_conta_fixa
  on public.pessoal_lancamentos (conta_fixa_id, competencia)
  where parcial;
