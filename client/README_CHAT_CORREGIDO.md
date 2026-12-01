# Corrección del chat privado AMV CRM

## Qué se corrigió
- El historial ya no reemplaza a ciegas los mensajes que llegaron por Supabase Realtime.
- Las actualizaciones del historial, Realtime y el envío local se fusionan por ID y se ordenan por fecha.
- Se conservan las reglas de contactos y permisos existentes. No se habilitaron chats generales entre asesores.

## Verificación de Supabase
El ZIP incluye `DIAGNOSTICO_CHAT_SUPABASE.sql`. Es un script de solo lectura: ejecútalo en Supabase > SQL Editor y comparte los resultados para confirmar columnas, RLS, políticas y publicación Realtime de `public.mensajes`.

No se cambiaron políticas RLS automáticamente porque el ZIP no contiene las políticas actuales de `public.mensajes` y no tenemos acceso directo a tu proyecto Supabase. Cambiarlas sin conocerlas podría abrir mensajes privados a otros usuarios.

## Aplicar
Reemplaza el proyecto local con este ZIP conservando tu archivo `.env`. Instala dependencias si hace falta (`npm install`) y ejecuta `npm run build` para validar antes de desplegar.
