# Soporte EXCLUSIÓN — Ventas Móvil

Se agregó el soporte opcional **EXCLUSIÓN** al formulario de Ventas Móvil.

## Funcionamiento

- Acepta imágenes (`image/*`), igual que los demás soportes UMG.
- Al registrar una venta, se carga en el bucket privado `venta-soportes` y se crea el registro correspondiente en `public.venta_soportes` con `tipo = 'EXCLUSION'`.
- Al corregir una venta, el soporte existente se conserva. Solo se reemplaza si el usuario selecciona una imagen nueva para EXCLUSIÓN.
- El soporte se muestra en la revisión de la venta con la etiqueta **EXCLUSIÓN**.
- No se modifican ni eliminan ventas o soportes anteriores.

## Supabase

La funcionalidad reutiliza el bucket `venta-soportes` y la tabla `venta_soportes` que ya usa el CRM. El archivo `REPARAR_STORAGE_SOPORTES_VENTAS.sql` ya contempla los formatos de imagen aceptados por el formulario. No se agrega una tabla ni una columna nueva.

Para comprobar si la tabla tiene alguna restricción CHECK que limite los valores permitidos en `tipo`, puedes ejecutar esta consulta de solo lectura en Supabase SQL Editor:

```sql
SELECT conname, pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE conrelid = 'public.venta_soportes'::regclass
  AND contype = 'c';
```

Si la consulta no devuelve restricciones que limiten `tipo`, no necesitas ejecutar SQL adicional para EXCLUSIÓN. Si aparece una restricción que enumera los tipos permitidos, comparte el resultado antes de modificarla para preparar un ajuste seguro y específico.

## Archivos modificados

- `src/components/Ventas/Ventas.jsx`
- `src/components/Ventas/Ventas.css`
