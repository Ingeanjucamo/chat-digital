import React, { useState } from "react";
import { supabase } from "../../lib/supabase";
import "./Respaldos.css";

const esSuperAdmin = (usuario) =>
  usuario?.esSuperAdmin === true || usuario?.es_super_admin === true;

const fechaVenta = (venta) =>
  String(venta?.fecha_llamada || venta?.created_at || venta?.fecha_activacion || "").slice(0, 10);

const meses = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

// ZIP sin dependencias externas: empaqueta archivos originales sin modificarlos.
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function crearZip(archivos) {
  const encoder = new TextEncoder();
  const locales = [];
  const centrales = [];
  let offset = 0;

  const u16 = (view, pos, value) => view.setUint16(pos, value, true);
  const u32 = (view, pos, value) => view.setUint32(pos, value, true);

  for (const archivo of archivos) {
    const nombre = encoder.encode(archivo.nombre);
    const datos = archivo.datos instanceof Uint8Array
      ? archivo.datos
      : encoder.encode(String(archivo.datos ?? ""));
    const crc = crc32(datos);

    const local = new Uint8Array(30 + nombre.length);
    const lv = new DataView(local.buffer);
    u32(lv, 0, 0x04034b50); u16(lv, 4, 20); u16(lv, 6, 0x0800);
    u16(lv, 8, 0); u16(lv, 10, 0); u16(lv, 12, 0);
    u32(lv, 14, crc); u32(lv, 18, datos.length); u32(lv, 22, datos.length);
    u16(lv, 26, nombre.length); u16(lv, 28, 0); local.set(nombre, 30);
    locales.push(local, datos);

    const central = new Uint8Array(46 + nombre.length);
    const cv = new DataView(central.buffer);
    u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20);
    u16(cv, 8, 0x0800); u16(cv, 10, 0); u16(cv, 12, 0); u16(cv, 14, 0);
    u32(cv, 16, crc); u32(cv, 20, datos.length); u32(cv, 24, datos.length);
    u16(cv, 28, nombre.length); u16(cv, 30, 0); u16(cv, 32, 0);
    u16(cv, 34, 0); u16(cv, 36, 0); u32(cv, 38, 0); u32(cv, 42, offset);
    central.set(nombre, 46);
    centrales.push(central);
    offset += local.length + datos.length;
  }

  const centralSize = centrales.reduce((sum, item) => sum + item.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  u32(ev, 0, 0x06054b50); u16(ev, 4, 0); u16(ev, 6, 0);
  u16(ev, 8, archivos.length); u16(ev, 10, archivos.length);
  u32(ev, 12, centralSize); u32(ev, 16, offset); u16(ev, 20, 0);
  return new Blob([...locales, ...centrales, end], { type: "application/zip" });
}

async function traerTodasLasFilas(tabla, columnas = "*") {
  const acumulado = [];
  const tamano = 1000;
  for (let inicio = 0; ; inicio += tamano) {
    const { data, error } = await supabase
      .from(tabla).select(columnas)
      .order("id", { ascending: true })
      .range(inicio, inicio + tamano - 1);
    if (error) throw error;
    acumulado.push(...(data || []));
    if (!data || data.length < tamano) break;
  }
  return acumulado;
}

export default function Respaldos({ usuario }) {
  const permitido = esSuperAdmin(usuario);
  const hoy = new Date();
  const [mes, setMes] = useState(String(hoy.getMonth() + 1).padStart(2, "0"));
  const [anio, setAnio] = useState(String(hoy.getFullYear()));
  const [procesando, setProcesando] = useState(false);
  const [estado, setEstado] = useState("");
  const [error, setError] = useState("");

  if (!permitido) {
    return <section className="respaldos-page"><div className="respaldos-alerta">No tienes permisos para acceder a los respaldos.</div></section>;
  }

  async function descargarBackup() {
    setProcesando(true); setEstado("Consultando ventas..."); setError("");
    try {
      const periodo = `${anio}-${mes}`;
      const ventasTodas = await traerTodasLasFilas("ventas", "*");
      const ventasMes = ventasTodas.filter((venta) => fechaVenta(venta).startsWith(`${periodo}-`));
      if (!ventasMes.length) throw new Error(`No se encontraron ventas para ${meses[Number(mes) - 1]} de ${anio}.`);

      // Las ventas cantadas se guardan en una tabla diaria independiente.
      const cantadasTodas = await traerTodasLasFilas("ventas_cantadas_diarias", "*");
      const cantadasMes = cantadasTodas.filter((fila) => String(fila?.fecha || "").slice(0, 7) === periodo);

      const ids = ventasMes.map((venta) => venta.id);
      const soportes = [];
      for (let i = 0; i < ids.length; i += 100) {
        const lote = ids.slice(i, i + 100);
        const { data, error: soporteError } = await supabase
          .from("venta_soportes").select("*").in("venta_id", lote);
        if (soporteError) throw soporteError;
        soportes.push(...(data || []));
      }

      const archivos = [
        { nombre: "datos/ventas.json", datos: JSON.stringify(ventasMes, null, 2) },
        { nombre: "datos/venta_soportes.json", datos: JSON.stringify(soportes, null, 2) },
        { nombre: "datos/ventas_cantadas_diarias.json", datos: JSON.stringify(cantadasMes, null, 2) },
        { nombre: "datos/ventas.csv", datos: jsonACsv(ventasMes) },
        { nombre: "datos/venta_soportes.csv", datos: jsonACsv(soportes) },
        { nombre: "datos/ventas_cantadas_diarias.csv", datos: jsonACsv(cantadasMes) },
      ];

      let descargados = 0;
      for (const soporte of soportes) {
        if (!soporte.ruta_storage) continue;
        setEstado(`Descargando soportes ${descargados + 1} de ${soportes.length}...`);
        const { data: archivo, error: descargaError } = await supabase
          .storage.from("venta-soportes").download(soporte.ruta_storage);
        if (descargaError) throw new Error(`No se pudo descargar ${soporte.nombre_archivo || soporte.ruta_storage}: ${descargaError.message}`);
        const bytes = new Uint8Array(await archivo.arrayBuffer());
        const nombreSeguro = String(soporte.nombre_archivo || "soporte").replace(/[\\/:*?"<>|]/g, "_");
        const idVenta = soporte.venta_id;
        archivos.push({ nombre: `soportes/venta_${idVenta}/${soporte.tipo || "SOPORTE"}_${nombreSeguro}`, datos: bytes });
        descargados++;
      }

      const leeme = [
        `RESPALDO AMV CRM - ${meses[Number(mes) - 1]} ${anio}`,
        `Generado: ${new Date().toISOString()}`,
        `Generado por: ${usuario?.nombre || usuario?.usuario || "SuperAdmin"}`,
        `Ventas incluidas: ${ventasMes.length}`,
        `Registros de soportes: ${soportes.length}`,
        `Registros de ventas cantadas diarias: ${cantadasMes.length}`,
        `Archivos descargados: ${descargados}`,
        "",
        "Este respaldo contiene datos JSON/CSV y los archivos originales de Supabase Storage.",
        "No modifica ni elimina información del sistema.",
        "La restauración debe realizarse verificando primero la estructura y las relaciones de la base de datos.",
      ].join("\n");
      archivos.push({ nombre: "LEEME.txt", datos: leeme });

      setEstado("Creando archivo ZIP...");
      const zip = crearZip(archivos);
      const url = URL.createObjectURL(zip);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = `AMV_BACKUP_${anio}_${mes}.zip`;
      document.body.appendChild(enlace); enlace.click(); enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setEstado(`Respaldo descargado. ${ventasMes.length} ventas, ${soportes.length} soportes registrados y ${descargados} archivos incluidos.`);
    } catch (err) {
      console.error("Error creando respaldo mensual:", err);
      setError(err?.message || "No fue posible crear el respaldo.");
      setEstado("");
    } finally {
      setProcesando(false);
    }
  }

  return (
    <section className="respaldos-page">
      <div className="respaldos-header">
        <div><span className="respaldos-kicker">ADMINISTRACIÓN SEGURA</span><h1>Respaldos mensuales</h1><p>Descarga las ventas del período junto con sus soportes originales.</p></div>
        <span className="respaldos-superadmin">🔒 Solo SuperAdmin</span>
      </div>
      <div className="respaldos-card">
        <h2>Generar respaldo</h2>
        <p>El ZIP incluye registros de ventas, información de soportes y archivos originales del bucket <b>venta-soportes</b>.</p>
        <div className="respaldos-campos">
          <label>Mes<select value={mes} onChange={(e) => setMes(e.target.value)} disabled={procesando}>{meses.map((nombre, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>{nombre}</option>)}</select></label>
          <label>Año<select value={anio} onChange={(e) => setAnio(e.target.value)} disabled={procesando}>{Array.from({ length: 8 }, (_, i) => hoy.getFullYear() - i).map((valor) => <option key={valor} value={String(valor)}>{valor}</option>)}</select></label>
        </div>
        <button className="respaldos-descargar" onClick={descargarBackup} disabled={procesando}>
          {procesando ? "Preparando respaldo..." : "⬇ Descargar respaldo completo ZIP"}
        </button>
        {estado && <div className="respaldos-estado">{estado}</div>}
        {error && <div className="respaldos-error">{error}</div>}
        <div className="respaldos-nota">La descarga es de solo lectura: no elimina, modifica ni mueve ventas ni imágenes en Supabase.</div>
      </div>
    </section>
  );
}

function jsonACsv(filas) {
  if (!filas?.length) return "";
  const columnas = [...new Set(filas.flatMap((fila) => Object.keys(fila)))];
  const escapar = (valor) => {
    const texto = valor == null ? "" : typeof valor === "object" ? JSON.stringify(valor) : String(valor);
    return `"${texto.replace(/"/g, '""')}"`;
  };
  return [columnas.map(escapar).join(","), ...filas.map((fila) => columnas.map((columna) => escapar(fila[columna])).join(","))].join("\r\n");
}
