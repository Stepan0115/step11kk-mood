-- ============================================================================
-- Step11kk Mood — планировщик Web Push-напоминаний (pg_cron + pg_net)
-- Выполните ПОСЛЕ деплоя Edge Function send-reminders и настройки секретов.
--
-- 1) Включите расширения pg_cron и pg_net (Dashboard → Database → Extensions
--    или SQL ниже).
-- 2) Замените <PROJECT_REF> и <SERVICE_ROLE_KEY> своими значениями
--    (Project Settings → API). Service role key — секрет, не публикуйте его!
-- 3) Выполните этот скрипт в SQL Editor. Функция будет запускаться каждые
--    5 минут и рассылать напоминания пользователям, у которых наступило
--    их локальное время напоминания.
-- ============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Секреты храним в Supabase Vault, чтобы не светить ключ в тексте задания.
select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'step11kk_project_url')
where not exists (select 1 from vault.secrets where name = 'step11kk_project_url');

select vault.create_secret('<SERVICE_ROLE_KEY>', 'step11kk_service_role_key')
where not exists (select 1 from vault.secrets where name = 'step11kk_service_role_key');

-- Если задания с таким именем уже было — пересоздаём.
select cron.unschedule('step11kk-send-reminders')
where exists (select 1 from cron.job where jobname = 'step11kk-send-reminders');

select cron.schedule(
  'step11kk-send-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'step11kk_project_url')
           || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'step11kk_service_role_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  );
  $$
);

-- Проверка: последние запуски задания и ответы pg_net.
-- select * from cron.job_run_details order by start_time desc limit 10;
-- select * from net._http_response order by created desc limit 10;
-- Удалить задание: select cron.unschedule('step11kk-send-reminders');
