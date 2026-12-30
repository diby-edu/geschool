-- 0179 — Un SMS refusé est rendu à la réserve ; une école ne s'efface plus avec ses paiements.

-- 1. Un SMS acheté était retiré de la réserve même si l'opérateur refusait l'envoi.
create or replace function public.sms_credit_refund(p_school uuid, p_parts integer)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.sms_credit_balances
     set balance = balance + p_parts, updated_at = now()
   where school_id = p_school and p_parts > 0;
  return found;
end;
$$;
revoke all on function public.sms_credit_refund(uuid, integer) from public, anon, authenticated;
grant execute on function public.sms_credit_refund(uuid, integer) to service_role;

-- 2. Supprimer une école effaçait en cascade ses paiements et ses reçus, des pièces
-- comptables. La base refuse désormais : il faut d'abord les traiter exprès.
alter table payments
  drop constraint payments_school_id_fkey,
  add constraint payments_school_id_fkey foreign key (school_id) references schools(id) on delete restrict;
alter table payment_receipts
  drop constraint payment_receipts_school_id_fkey,
  add constraint payment_receipts_school_id_fkey foreign key (school_id) references schools(id) on delete restrict,
  drop constraint payment_receipts_payment_id_fkey,
  add constraint payment_receipts_payment_id_fkey foreign key (payment_id) references payments(id) on delete restrict;
