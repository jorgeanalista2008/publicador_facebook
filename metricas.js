/** Extrae un resumen verificable de Meta y de las colas locales. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(root, 'config.json');
const config = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, 'utf8')) : {};
const paginas = [
  { id: process.env.PAGE_ID || config.PAGINAS?.huellas_con_proposito?.id || '1367888553074849', token: process.env.META_ACCESS_TOKEN || config.PAGINAS?.huellas_con_proposito?.token || config.ACCESS_TOKEN, nombre: 'Huellas con Propósito', archivo: 'noviembre/publicaciones.json' },
  { id: process.env.PAGE_ID_ACERO || config.PAGINAS?.mentalidad_de_acero?.id || '1375923958937880', token: process.env.META_ACCESS_TOKEN_ACERO || config.PAGINAS?.mentalidad_de_acero?.token, nombre: 'Metalidad de Acero', archivo: 'mentalidad_de_acero/publicaciones.json' }
];

async function consultar(id, campos, token) {
  if (!token) throw new Error('Credenciales no disponibles');
  const url = new URL(`https://graph.facebook.com/v19.0/${id}`);
  for (const [clave, valor] of Object.entries(campos)) url.searchParams.set(clave, valor);
  const respuesta = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw new Error(`Meta rechazó la consulta (código ${datos.error?.code ?? respuesta.status})`);
  return datos;
}

async function extraer(p) {
  const avisos = [];
  let info = null, publicados = null, programados = null;
  const consultas = await Promise.allSettled([
    consultar(p.id, { fields: 'name,followers_count,category,picture.type(large)' }, p.token),
    consultar(`${p.id}/published_posts`, { fields: 'id,message,created_time,shares,reactions.summary(true),comments.summary(true)', limit: '25' }, p.token),
    consultar(`${p.id}/scheduled_posts`, { fields: 'id,message,scheduled_publish_time', limit: '100' }, p.token)
  ]);
  for (let i = 0; i < consultas.length; i++) {
    if (consultas[i].status === 'rejected') avisos.push(`${['Datos de página', 'Publicaciones', 'Cola de Meta'][i]}: ${consultas[i].reason.message}`);
  }
  if (consultas[0].status === 'fulfilled') info = consultas[0].value;
  if (consultas[1].status === 'fulfilled') {
    const result = consultas[1].value;
    publicados = (result.data || []).map(post => ({
      id: post.id, mensaje: post.message || 'Publicación sin texto', fecha: post.created_time,
      url: `https://www.facebook.com/${encodeURIComponent(post.id)}`,
      reacciones: post.reactions?.summary?.total_count ?? null,
      comentarios: post.comments?.summary?.total_count ?? null,
      compartidos: post.shares?.count ?? null
    }));
    if (result.paging?.next) avisos.push('Se muestran solo las 25 publicaciones más recientes devueltas por Meta.');
  }
  if (consultas[2].status === 'fulfilled') {
    const result = consultas[2].value;
    programados = (result.data || []).map(post => ({ id: post.id, mensaje: post.message || 'Publicación programada', fecha: post.scheduled_publish_time ? new Date(post.scheduled_publish_time * 1000).toISOString() : null }));
    if (result.paging?.next) avisos.push('La cola de Meta tiene más resultados de los mostrados.');
  }
  let cola = [];
  try { cola = JSON.parse(fs.readFileSync(path.join(root, p.archivo), 'utf8')); }
  catch { avisos.push('No se pudo leer la cola local.'); }
  return {
    pagina: { id: p.id, nombre: info?.name || p.nombre, categoria: info?.category ?? null, foto_perfil: info?.picture?.data?.url ?? null, seguidores: info?.followers_count ?? null },
    actualizado: new Date().toISOString(), avisos,
    publicados, programados_meta: programados,
    cola_local: { total: cola.length, pendientes: cola.filter(x => x.estado === 'pendiente').length, programados: cola.filter(x => x.estado === 'programado').length, publicados: cola.filter(x => x.estado === 'publicado').length }
  };
}

const resultados = {};
for (const pagina of paginas) {
  resultados[pagina.id] = await extraer(pagina);
  console.log(`${pagina.nombre}: ${resultados[pagina.id].avisos.length ? resultados[pagina.id].avisos.join('; ') : 'consultas completadas'}`);
}
fs.writeFileSync(path.join(root, 'metricas.json'), JSON.stringify({ version: 2, paginas: resultados }, null, 2));
console.log('Resumen actualizado.');
