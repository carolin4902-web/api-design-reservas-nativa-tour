const $ = s => document.querySelector(s), S = {};
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nm = x => x ? `${x.nombre} ${x.apellido || ""}`.trim() : "—";
const money = n => "$ " + Number(n).toLocaleString("es-CO");
const find = (k, f, id) => S[k].find(x => x[f] === id);
const del = p => `<button class="ghost" data-act="del" data-path="${p}">Eliminar</button>`;

// Llamada genérica a la API: devuelve JSON o lanza Error con el mensaje "detail"
async function api(path, method = "GET", body) {
  const r = await fetch(API + path, {
    method, headers: {"Content-Type": "application/json"},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return null;
  const d = await r.json().catch(() => null);
  if (!r.ok) {
    let m = d && d.detail;
    if (Array.isArray(m)) m = m.map(e => e.loc.slice(1).join(".") + ": " + e.msg).join(" | ");
    throw new Error(m || "Error " + r.status);
  }
  return d;
}

function toast(m, err) {
  const t = $("#toast"); t.textContent = m; t.className = err ? "err show" : "show";
  clearTimeout(toast.h); toast.h = setTimeout(() => t.className = "", 4000);
}

const tab = n => {
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("on", p.id === n));
  document.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === n));
};

const tabla = (h, r) => r.length
  ? `<div class="scroll"><table><tr>${h.map(x => `<th>${x}</th>`).join("")}</tr>${r.map(c => `<tr>${c.map(x => `<td>${x}</td>`).join("")}</tr>`).join("")}</table></div>`
  : "<p>Sin datos todavía.</p>";

const fill = (n, l, f) => document.querySelectorAll(`select[name=${n}]`).forEach(s => {
  const v = s.value;
  s.innerHTML = l.map(x => { const [a, b] = f(x); return `<option value="${a}">${esc(b)}</option>`; }).join("") || '<option value="">— sin opciones —</option>';
  if ([...s.options].some(o => o.value === v)) s.value = v;
});

function draw() {
  $("#lista-tours").innerHTML = S.tours.map(t => `<article class="card tour"><h3>${esc(t.nombre)}</h3>
    <p>${esc(t.descripcion)}</p><p class="meta">📍 ${esc(t.ubicacion)} · Guía: ${esc(nm(find("guias", "id_guia", t.id_guia)))}</p>
    <p class="precio">${money(t.precio)}</p>
    <p>${t.cupos_disponibles > 0 ? `Cupos: ${t.cupos_disponibles}/${t.capacidad}` : "<b>Agotado</b>"}</p>
    <button data-act="reservar" data-id="${t.id_tour}" ${t.cupos_disponibles > 0 ? "" : "disabled"}>Reservar</button> ${del("/tours/" + t.id_tour)}</article>`).join("") || "<p>Sin tours todavía.</p>";

  $("#lista-reservas").innerHTML = tabla(["#", "Turista", "Tour", "Fecha", "Personas", "Total", "Estado", ""],
    S.reservas.map(r => [r.id_reserva, esc(nm(find("turistas", "id_turista", r.id_turista))),
      esc(find("tours", "id_tour", r.id_tour)?.nombre || "—"), r.fecha_reserva, r.cantidad_personas, money(r.precio_total),
      `<span class="b ${r.estado === "cancelada" ? "" : "ok"}">${esc(r.estado)}</span>`,
      (r.estado !== "cancelada" ? `<button class="ghost" data-act="cancel" data-id="${r.id_reserva}">Cancelar</button> ` : "") + del("/reservas/" + r.id_reserva)]));

  $("#lista-turistas").innerHTML = tabla(["Nombre", "Correo", "Teléfono", ""],
    S.turistas.map(t => [esc(nm(t)), esc(t.correo), esc(t.telefono), del("/turistas/" + t.id_turista)]));

  $("#lista-guias").innerHTML = tabla(["Nombre", "Correo", "Teléfono", "Especialidad", "Estado", ""],
    S.guias.map(g => [esc(nm(g)), esc(g.correo), esc(g.telefono), esc(g.especialidad),
      g.verificado ? '<span class="b ok">Verificado</span>' : '<span class="b">Pendiente</span>',
      `<button class="ghost" data-act="ver" data-id="${g.id_guia}">${g.verificado ? "Quitar verificación" : "Verificar"}</button> ${del("/guias/" + g.id_guia)}`]));

  fill("id_guia", S.guias.filter(g => g.verificado), g => [g.id_guia, nm(g)]);
  fill("id_turista", S.turistas, t => [t.id_turista, nm(t)]);
  fill("id_tour", S.tours.filter(t => t.activo && t.cupos_disponibles > 0), t => [t.id_tour, `${t.nombre} (${t.cupos_disponibles} cupos)`]);
}

async function load() {
  const e = $("#estado");
  if (!S.tours) { e.textContent = "⏳ Conectando con la API… si estaba dormida puede tardar ~1 minuto"; e.hidden = false; }
  try {
    [S.tours, S.guias, S.turistas, S.reservas] = await Promise.all(["/tours", "/guias", "/turistas", "/reservas"].map(p => api(p)));
    e.hidden = true; draw();
  } catch (err) {
    e.hidden = false; e.innerHTML = `⚠️ No se pudo conectar con la API: ${esc(err.message)} <button onclick="load()">Reintentar</button>`;
  }
}

// Formularios: convierten los campos a JSON y hacen POST
document.querySelectorAll("form[data-path]").forEach(f => f.addEventListener("submit", async e => {
  e.preventDefault();
  const body = {};
  for (const el of f.elements) if (el.name) body[el.name] = (el.type === "number" || el.dataset.num) ? Number(el.value) : el.value;
  try { await api(f.dataset.path, "POST", body); f.reset(); toast("Guardado ✓"); await load(); }
  catch (err) { toast(err.message, true); }
}));

// Botones de las listas y pestañas
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]");
  if (b) {
    const a = b.dataset.act, id = +b.dataset.id;
    try {
      if (a === "reservar") { tab("reservas"); $("#form-reserva").open = true; $("select[name=id_tour]").value = id; return; }
      if (a === "del") { if (!confirm("¿Eliminar este registro?")) return; await api(b.dataset.path, "DELETE"); }
      if (a === "ver") await api("/guias/" + id, "PATCH", {verificado: !find("guias", "id_guia", id).verificado});
      if (a === "cancel") await api("/reservas/" + id, "PATCH", {estado: "cancelada"});
      toast("Listo ✓"); await load();
    } catch (err) { toast(err.message, true); }
    return;
  }
  const t = e.target.closest("[data-tab]"); if (t) tab(t.dataset.tab);
});

$("[name=fecha_reserva]").min = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
load();