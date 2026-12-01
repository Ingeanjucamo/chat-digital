-- Diagnóstico de mensajes privados (solo lectura).
-- IDs confirmados: Laura Cortes=48, Laura Escobar=19, Cristian Dussan=53.
SELECT
  id, emisor_id, receptor_id, texto, archivo, leido, created_at
FROM public.mensajes
WHERE (emisor_id IN (19, 53) AND receptor_id = 48)
   OR (emisor_id = 48 AND receptor_id IN (19, 53))
ORDER BY created_at DESC
LIMIT 100;

-- Verificar columnas reales de mensajes.
SELECT ordinal_position, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'mensajes'
ORDER BY ordinal_position;

-- Revisar políticas RLS sin modificarlas.
SELECT policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'mensajes'
ORDER BY policyname;
