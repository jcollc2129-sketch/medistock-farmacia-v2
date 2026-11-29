/* MediStock functions/api/sync.js — v59
 * Resumen: validación estricta del body POST; console.warn en errores de parseo/validación/KV.
 * Verificar: POST basura → 400; GET/POST normales OK con KV.
 */
// Cloudflare Pages Function — sincronización entre dispositivos
// Requiere un KV namespace enlazado como binding: MEDISTOCK_KV
// Resumen: valida cuerpo POST, evita guardar basura, log de errores.

const KEY = "farmacia-data";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json",
};

function isValidBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  // Campos opcionales pero si vienen deben ser arrays
  const arrays = [
    "users",
    "medicamentos",
    "lotes",
    "movimientos",
    "materiales",
    "lotesMaterial",
    "movimientosMaterial",
    "laboratorio",
    "vacunas",
    "kits",
  ];
  for (const k of arrays) {
    if (body[k] != null && !Array.isArray(body[k])) return false;
  }
  const hasData = arrays.some((k) => Array.isArray(body[k]) && body[k].length > 0);
  // Permitir payload vacío solo si trae version/updatedAt (reset consciente)
  if (!hasData && body.version == null && !body.updatedAt && !body.medicamentos && !body.users) {
    return false;
  }
  return true;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  const kv = env.MEDISTOCK_KV || env.KV;
  if (!kv) {
    return new Response(
      JSON.stringify({ error: "KV no configurado", localOnly: true }),
      { status: 503, headers: cors }
    );
  }

  try {
    if (request.method === "GET") {
      const raw = await kv.get(KEY);
      let data = null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch (e) {
        console.warn("KV JSON parse error", e);
        data = null;
      }
      return new Response(JSON.stringify(data), { status: 200, headers: cors });
    }

    if (request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch (e) {
        console.warn("POST body parse error", e);
        return new Response(JSON.stringify({ error: "JSON inválido" }), {
          status: 400,
          headers: cors,
        });
      }
      if (!isValidBody(body)) {
        console.warn("POST body validation failed");
        return new Response(JSON.stringify({ error: "Invalid body" }), {
          status: 400,
          headers: cors,
        });
      }
      body.syncedAt = new Date().toISOString();
      if (!body.updatedAt) body.updatedAt = body.syncedAt;
      await kv.put(KEY, JSON.stringify(body));
      return new Response(
        JSON.stringify({ ok: true, syncedAt: body.syncedAt }),
        { status: 200, headers: cors }
      );
    }

    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: cors,
    });
  } catch (err) {
    console.warn("sync API error", err);
    return new Response(
      JSON.stringify({ error: String(err.message || err) }),
      { status: 500, headers: cors }
    );
  }
}
