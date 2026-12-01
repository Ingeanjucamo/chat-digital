-- AMV CRM | Diagnóstico de mensajes privados en Supabase
-- Este archivo SOLO CONSULTA. No cambia datos, políticas ni permisos.
-- Ejecutar en Supabase > SQL Editor y compartir los resultados.

-- 1) Columnas reales de la tabla que usa el chat
SELECT
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'mensajes'
ORDER BY ordinal_position;

-- 2) Estado de Row Level Security (RLS)
SELECT
  c.relname AS tabla,
  c.relrowsecurity AS rls_habilitado,
  c.relforcerowsecurity AS rls_forzado
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'mensajes';

-- 3) Políticas actuales de la tabla mensajes
SELECT
  policyname,
  permissive,
  roles,
  cmd,
  qual AS using_expression,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'mensajes'
ORDER BY policyname;

-- 4) Confirmar que mensajes está agregado a Supabase Realtime
SELECT
  pubname,
  schemaname,
  tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
  AND tablename = 'mensajes';

-- 5) Últimos 30 mensajes (verificar IDs y destinatarios).
-- No muestra contraseñas ni tokens.
SELECT
  id,
  emisor_id,
  receptor_id,
  grupo,
  left(coalesce(texto, ''), 100) AS texto_resumen,
  leido,
  created_at
FROM public.mensajes
WHERE grupo IS NULL
ORDER BY created_at DESC
LIMIT 30;
