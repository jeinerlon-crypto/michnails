{
const API = window.MichDatos;
const WA_MICH = (window.MICH_CONFIG || {}).whatsapp || "";
const CATS = ["Manos", "Pies", "Extras"];
const PASO = 30;
const DS = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"], MS = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const ES = ["Pendiente","Confirmada","Completada","Cancelada"];

const $ = i => document.getElementById(i);
const money = n => "$" + Number(n || 0).toLocaleString("es-CO");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ld = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const pad = n => String(n).padStart(2, "0");
const isoD = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const hm = m => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
const toM = h => { const p = String(h).split(":"); return (+p[0]) * 60 + (+p[1] || 0); };
const largo = f => new Date(f + "T12:00").toLocaleDateString("es-CO", {weekday:"long", day:"numeric", month:"long"});
const hoy = () => isoD(new Date());

let AJ = {margen_min: 15, horas_cancelar: 24, dias_max: 60, max_citas: 3}, BLOQ = new Set(), VISTAS = null, BL = [];
let SV = [], HOR = {}, OCUP = {}, sel = {}, dia = "", hora = "", conf = null, auth = false, ultima = null, enviando = false, ADM = [];
let misCod = ld("michcodigos", []); if (!Array.isArray(misCod)) misCod = [];

const elegidos = () => SV.filter(s => sel[s.id]);
const durTot = () => elegidos().reduce((a, s) => a + (+s.minutos || 0), 0);
const totTot = () => elegidos().reduce((a, s) => a + (+s.precio || 0), 0);
const cerrado = f => !(HOR[new Date(f + "T12:00").getDay()] || []).length || BLOQ.has(f);
const hayDesde = () => elegidos().some(s => s.desde);
const precio = (n, d) => (d ? '<span class="desde">desde</span>' : '') + money(n);
const precioTxt = (n, d) => (d ? "desde " : "") + money(n);

function libres(f, dur) {
  if (!f || !dur || !OCUP[f]) return [];
  const M = +AJ.margen_min || 0;
  const oc = OCUP[f].map(c => [toM(c.hora), toM(c.hora) + c.dur, c.tipo === "bloqueo"]);
  const n = new Date(), min = f === hoy() ? n.getHours() * 60 + n.getMinutes() + 30 : 0, out = [];
  (HOR[new Date(f + "T12:00").getDay()] || []).forEach(b => {
    for (let t = b[0]; t + dur <= b[1]; t += PASO) out.push({t, ok: t >= min && !oc.some(o => t < o[1] && t + dur + (o[2] ? 0 : M) > o[0])});
  });
  return out;
}

function pintarServicios() {
  if (!SV.length) { $("svcs").innerHTML = '<p class="hint">No hay servicios disponibles por ahora.</p>'; return; }
  $("svcs").innerHTML = CATS.map(cat => {
    const l = SV.filter(s => (s.grupo || "Extras") === cat); if (!l.length) return "";
    return '<h3>' + cat + '</h3><div class="grid">' + l.map(s =>
      '<label class="svc' + (sel[s.id] ? ' on' : '') + '"><input type="checkbox" class="vh" data-id="' + esc(s.id) + '"' + (sel[s.id] ? ' checked' : '') + '>'
      + '<span class="ck" aria-hidden="true"></span><span class="sn"><b>' + esc(s.nombre) + '</b><small>' + esc(s.descripcion ? s.descripcion + ' · ' : '') + esc(s.minutos) + ' min</small></span>'
      + '<span class="pr">' + precio(s.precio, s.desde) + '</span></label>').join("") + '</div>';
  }).join("");
}
function pintarDias() {
  const d = new Date(), out = [];
  for (let i = 0; i < 14; i++) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i), f = isoD(x), cerr = cerrado(f);
    if (!dia && !cerr) dia = f;
    out.push('<button type="button" class="day' + (f === dia ? ' on' : '') + '" data-f="' + f + '"' + (cerr ? ' disabled' : '') + ' aria-pressed="' + (f === dia) + '" aria-label="' + largo(f) + (cerr ? ', cerrado' : '') + '"><small>' + (i === 0 ? 'Hoy' : DS[x.getDay()]) + '</small><b>' + x.getDate() + '</b><small>' + (cerr ? 'Cerrado' : MS[x.getMonth()]) + '</small></button>');
  }
  $("dias").innerHTML = out.join("");
}
async function cargarDia(f, forzar) {
  if (!f) return;
  if (OCUP[f] && !forzar) return pintarHoras();
  $("horas").innerHTML = '<p class="hint">Buscando horas libres…</p>';
  try { OCUP[f] = await API.ocupadas(f); }
  catch (e) { $("horas").innerHTML = '<p class="hint">No pudimos cargar las horas. Revisa tu conexión y vuelve a tocar el día.</p>'; return; }
  if (f === dia) pintarHoras();
}
function pintarHoras() {
  const dur = durTot(), H = $("horas");
  if (!dur) { hora = ""; H.innerHTML = '<p class="hint">Elige al menos un servicio para ver las horas libres.</p>'; $("fin").textContent = ""; pintarResumen(); return; }
  if (!OCUP[dia]) { cargarDia(dia); return; }
  const L = libres(dia, dur);
  if (hora && !L.some(s => s.ok && hm(s.t) === hora)) hora = "";
  if (!L.some(s => s.ok)) {
    H.innerHTML = '<p class="hint">' + (dur > 240 ? 'Tu combinación dura ' + dur + ' min y no cabe en un solo bloque. Escríbenos para agendarla.' : 'No quedan horas libres de ' + dur + ' min este día. Prueba otro día.') + '</p>';
  } else {
    H.innerHTML = L.map(s => { const h = hm(s.t); return '<button type="button" class="chip' + (h === hora ? ' on' : '') + '" data-h="' + h + '"' + (s.ok ? '' : ' disabled') + ' aria-pressed="' + (h === hora) + '">' + h + '</button>'; }).join("");
  }
  $("fin").textContent = hora ? 'De ' + hora + ' a ' + hm(toM(hora) + dur) + ' · ' + largo(dia) : "";
  pintarResumen();
}
function pintarResumen() {
  const e = elegidos();
  $("sumL").innerHTML = e.length ? e.map(s => '<li><span>' + esc(s.nombre) + '</span><span>' + precioTxt(s.precio, s.desde) + '</span></li>').join("") : '<li class="hint">Aún no eliges servicios.</li>';
  $("sumD").textContent = durTot() + " min";
  $("sumT").textContent = (hayDesde() ? "Desde " : "") + money(totTot());
  $("bar").hidden = !e.length || location.hash === "#admin";
  $("bc").textContent = e.length + (e.length === 1 ? " servicio" : " servicios") + " · " + durTot() + " min";
  $("bt").textContent = (hayDesde() ? "Desde " : "") + money(totTot());
  $("bgo").textContent = hora ? "Confirmar cita" : "Elegir hora";
}
async function pintarCitas() {
  const L = $("lista");
  if (!misCod.length) { L.innerHTML = '<p class="empty">Aquí verás las citas que reserves desde este celular.</p>'; return; }
  let l;
  try { l = await API.verCitas(misCod); } catch (e) { L.innerHTML = '<p class="empty">No pudimos cargar tus citas.</p>'; return; }
  l = l.filter(c => c.estado !== "Cancelada" && c.fecha >= hoy()).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  L.innerHTML = l.length ? l.map(c => {
    const fin = hm(toM(c.hora) + c.dur), k = esc(c.codigo);
    return '<div class="ap"><div><b class="cap">' + esc(largo(c.fecha)) + '</b> · ' + esc(c.hora) + '–' + fin + ' <span class="st">' + esc(c.estado) + '</span><br><small>' + esc(c.servicios) + ' · ' + precioTxt(c.total, c.desde) + ' · Código ' + k + '</small></div>'
      + (conf === c.codigo ? '<div class="q">¿Cancelar esta cita? <button class="ghost" type="button" data-si="' + k + '">Sí, cancelar</button><button class="ghost" type="button" data-no="1">No</button></div>'
        : '<button class="ghost" type="button" data-c="' + k + '">Cancelar</button>') + '</div>';
  }).join("") : '<p class="empty">No tienes citas próximas.</p>';
}
function err(id, t) { const e = $(id + "E"); if (e) e.textContent = t || ""; const i = $(id); if (i && i.tagName === "INPUT") i.setAttribute("aria-invalid", t ? "true" : "false"); }

async function reservar(ev) {
  if (ev) ev.preventDefault();
  if (enviando) return;
  const e = elegidos(), n = $("nom").value.trim(), t = $("tel").value.replace(/\D/g, ""); let first = null;
  const chk = (ok, id, m) => { err(id, ok ? "" : m); if (!ok && !first) first = id; };
  chk(e.length, "svc", "Elige al menos un servicio.");
  chk(!!hora, "hor", "Elige una hora libre.");
  chk(n.length >= 2, "nom", "Escribe tu nombre.");
  chk(t.length === 10 || (t.length === 12 && t.startsWith("57")), "tel", "Escribe un celular de 10 dígitos.");
  chk($("acp").checked, "acp", "Necesitamos tu autorización para guardar tus datos.");
  if (first) { $(first + "E").scrollIntoView({behavior: "smooth", block: "center"}); if ($(first) && $(first).focus) $(first).focus({preventScroll: true}); return; }
  enviando = true; document.querySelectorAll(".go").forEach(b => b.disabled = true);
  try {
    const c = await API.reservar({nombre: n, tel: t, fecha: dia, hora, ids: e.map(s => +s.id)});
    misCod = misCod.filter(x => x !== c.codigo).concat(c.codigo).slice(-20); put("michcodigos", misCod);
    ultima = c; sel = {}; hora = ""; $("nom").value = ""; $("tel").value = ""; $("acp").checked = false;
    pintarServicios(); await cargarDia(dia, true); pintarCitas(); abrirOk(c);
  } catch (x) {
    err("hor", x.message); $("horE").scrollIntoView({behavior: "smooth", block: "center"});
    if (/ocupar|pasó|horario/.test(x.message)) { hora = ""; cargarDia(dia, true); }
  } finally {
    enviando = false; document.querySelectorAll(".go").forEach(b => b.disabled = false); pintarResumen();
  }
}
function resumenTxt(c) { return "Hola Mich, reservé una cita:\n" + c.nombre + "\n" + largo(c.fecha) + ", " + c.hora + "–" + hm(toM(c.hora) + c.dur) + "\n" + c.servicios + "\nTotal: " + precioTxt(c.total, c.desde) + "\nCódigo: " + c.codigo; }
function abrirOk(c) {
  $("okN").textContent = "Te esperamos, " + c.nombre + ".";
  $("okW").textContent = largo(c.fecha) + " · " + c.hora + " a " + hm(toM(c.hora) + c.dur);
  $("okS").textContent = c.servicios; $("okD").textContent = c.dur + " min"; $("okP").textContent = precioTxt(c.total, c.desde); $("okC").textContent = c.codigo;
  const wa = $("okWa"); wa.hidden = !WA_MICH; if (WA_MICH) wa.href = "https://wa.me/" + WA_MICH + "?text=" + encodeURIComponent(resumenTxt(c));
  const st = c.fecha.replace(/-/g, "") + "T" + c.hora.replace(":", "") + "00", en = c.fecha.replace(/-/g, "") + "T" + hm(toM(c.hora) + c.dur).replace(":", "") + "00";
  $("okCal").href = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("Cita Mich Nails") + "&dates=" + st + "/" + en + "&ctz=America/Bogota&details=" + encodeURIComponent(c.servicios + " · Código " + c.codigo);
  $("okCp").textContent = "Copiar resumen";
  $("ov").hidden = false; $("okT").focus();
}
function cerrarOk() { $("ov").hidden = true; $("lista").scrollIntoView({behavior: "smooth", block: "center"}); }

/* eventos cliente */
$("svcs").addEventListener("change", e => { const c = e.target; if (!c.dataset.id) return; sel[c.dataset.id] = c.checked; c.closest(".svc").classList.toggle("on", c.checked); if (c.checked) err("svc", ""); pintarHoras(); });
$("dias").addEventListener("click", e => { const b = e.target.closest(".day"); if (!b || b.disabled) return; dia = b.dataset.f; hora = ""; pintarDias(); cargarDia(dia, true); });
$("horas").addEventListener("click", e => { const b = e.target.closest(".chip"); if (!b || b.disabled) return; hora = b.dataset.h; err("hor", ""); pintarHoras(); });
$("paso2").addEventListener("submit", reservar);
$("bgo").addEventListener("click", () => { if (hora) reservar(); else $("paso2").scrollIntoView({behavior: "smooth"}); });
["nom", "tel"].forEach(i => $(i).addEventListener("input", () => err(i, "")));
$("acp").addEventListener("change", () => err("acp", ""));
$("buscar").addEventListener("click", async () => {
  const k = $("buscaCod").value.trim().toUpperCase(); if (!k) return;
  const r = await API.verCitas([k]).catch(() => []);
  if (!r.length) { $("buscaE").textContent = "No encontramos una cita con ese código."; return; }
  $("buscaE").textContent = ""; $("buscaCod").value = "";
  if (!misCod.includes(k)) { misCod.push(k); put("michcodigos", misCod); }
  pintarCitas();
});
$("buscaCod").addEventListener("keydown", e => { if (e.key === "Enter") $("buscar").click(); });
$("lista").addEventListener("click", async e => {
  const d = e.target.dataset;
  if (d.c) { conf = d.c; pintarCitas(); }
  else if (d.no) { conf = null; pintarCitas(); }
  else if (d.si) {
    e.target.disabled = true;
    $("buscaE").textContent = "";
    try { const okc = await API.cancelar(d.si); if (!okc) $("buscaE").textContent = "Esa cita ya no se puede cancelar desde aquí."; }
    catch (x) { $("buscaE").textContent = x.message; }
    conf = null; await pintarCitas(); OCUP = {}; cargarDia(dia);
  }
});
$("okX").addEventListener("click", cerrarOk);
$("ov").addEventListener("click", e => { if (e.target.id === "ov") cerrarOk(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("ov").hidden) cerrarOk(); });
$("okCp").addEventListener("click", () => { if (!ultima) return; const b = $("okCp");
  try { navigator.clipboard.writeText(resumenTxt(ultima)).then(() => { b.textContent = "Copiado ✓"; }, () => { b.textContent = "No se pudo copiar"; }); } catch (x) { b.textContent = "No se pudo copiar"; } });

/* admin */
function aviso(t) { $("pmsg").textContent = t || ""; }
async function pintarAdmin() {
  $("login").hidden = auth; $("panel").hidden = !auth; if (!auth) return;
  try {
    [ADM, SV, BL, AJ] = await Promise.all([API.admin.citas(), API.servicios(), API.admin.bloqueos(hoy()), API.ajustes()]);
  } catch (x) { $("tb").innerHTML = '<tbody><tr><td class="empty">No se pudieron cargar las citas: ' + esc(x.message) + '</td></tr></tbody>'; return; }
  if (!VISTAS) VISTAS = new Set(ADM.map(c => String(c.id))); else ADM.forEach(c => VISTAS.add(String(c.id)));
  $("ajM").value = AJ.margen_min; $("ajH").value = AJ.horas_cancelar; $("ajD").value = AJ.dias_max; $("ajC").value = AJ.max_citas;
  pintarTabla(); pintarBloqueos();
}
function pintarTabla() {
  const ff = $("afec").value, fe = $("aest").value, h = hoy();
  const hoyN = ADM.filter(c => c.fecha === h && c.estado !== "Cancelada").length;
  const pend = ADM.filter(c => c.estado === "Pendiente").length;
  const ing = ADM.filter(c => c.estado === "Completada").reduce((a, c) => a + (+c.total || 0), 0);
  $("stats").innerHTML = [["Citas hoy", hoyN], ["Pendientes", pend], ["Ingresos (completadas)", money(ing)]].map(x => '<div class="sb"><b>' + x[1] + '</b>' + x[0] + '</div>').join("");
  const l = ADM.filter(c => (!ff || c.fecha === ff) && (!fe || c.estado === fe));
  $("tb").innerHTML = '<thead><tr><th>Fecha</th><th>Hora</th><th>Cliente</th><th>Servicios</th><th>Total</th><th>Estado</th><th></th></tr></thead><tbody>' + (l.length ? l.map(c => {
    const w = "https://wa.me/57" + String(c.tel).replace(/\D/g, "");
    return '<tr><td data-l="Fecha" class="nw">' + esc(c.fecha) + '</td><td data-l="Hora" class="nw">' + esc(c.hora) + '–' + hm(toM(c.hora) + c.dur) + '</td><td data-l="Cliente">' + esc(c.nombre) + '<br><a href="' + esc(w) + '" target="_blank" rel="noopener">' + esc(c.tel) + '</a></td><td data-l="Servicios">' + esc(c.servicios) + '<br><small style="color:var(--muted)">Código ' + esc(c.codigo) + '</small></td><td data-l="Total" class="nw">' + precioTxt(c.total, c.desde) + '</td><td data-l="Estado"><select data-id="' + esc(c.id) + '" aria-label="Estado">' + ES.map(s => '<option' + (s === c.estado ? ' selected' : '') + '>' + s + '</option>').join("") + '</select></td><td data-l=""><button class="ghost" type="button" data-del="' + esc(c.id) + '">Borrar</button></td></tr>';
  }).join("") : '<tr><td colspan="7" class="empty">Sin citas para este filtro.</td></tr>') + '</tbody>';
  $("asv").innerHTML = SV.map(s => '<div class="svr"><b>' + esc(s.nombre) + ' <small style="color:var(--muted);font-weight:400">· ' + esc(s.grupo) + '</small></b><span><input type="number" min="0" step="1000" value="' + esc(s.precio) + '" data-s="' + esc(s.id) + '" data-k="precio" aria-label="Precio"> $ <input type="number" min="5" step="5" value="' + esc(s.minutos) + '" data-s="' + esc(s.id) + '" data-k="minutos" aria-label="Minutos" style="width:80px!important"> min <label class="chk"><input type="checkbox" data-s="' + esc(s.id) + '" data-k="desde"' + (s.desde ? ' checked' : '') + '> desde</label> <button class="ghost" type="button" data-ds="' + esc(s.id) + '">Quitar</button></span></div>').join("");
}
async function adm(fn) { try { await fn(); } catch (x) { alertaAdm(x.message); } await pintarAdmin(); }
let tAdm; function alertaAdm(t) { $("amsg").textContent = t; clearTimeout(tAdm); tAdm = setTimeout(() => { $("amsg").textContent = ""; }, 9000); }

$("entrar").addEventListener("click", async () => {
  aviso("");
  try { await API.admin.entrar($("correo").value.trim(), $("pin").value); auth = true; $("pin").value = ""; pintarAdmin(); }
  catch (x) { aviso(x.message); }
});
$("pin").addEventListener("keydown", e => { if (e.key === "Enter") $("entrar").click(); });
$("salir").addEventListener("click", async () => { await API.admin.salir(); auth = false; pintarAdmin(); });
$("afec").addEventListener("change", pintarTabla); $("aest").addEventListener("change", pintarTabla);
$("tb").addEventListener("change", e => { const id = e.target.dataset.id; if (!id) return; adm(() => API.admin.estado(id, e.target.value)); });
$("tb").addEventListener("click", e => { const d = e.target.dataset.del; if (!d) return;
  if (e.target.dataset.ok !== "1") { e.target.dataset.ok = "1"; e.target.textContent = "¿Seguro?"; return; }
  adm(() => API.admin.borrar(d)); });
$("asv").addEventListener("change", e => { const t = e.target, id = t.dataset.s; if (!id) return; adm(() => API.admin.servicio(+id, {[t.dataset.k]: t.type === "checkbox" ? t.checked : Math.max(0, +t.value || 0)})); });
$("asv").addEventListener("click", e => { const d = e.target.dataset.ds; if (!d) return; adm(() => API.admin.quitarServicio(+d)); });
$("addsv").addEventListener("click", () => { const n = $("sn").value.trim(), p = +$("sp").value, m = +$("sm").value; if (n.length < 2 || !p || m < 5) return alertaAdm("Escribe nombre, precio y minutos.");
  adm(async () => { await API.admin.nuevoServicio({grupo: $("sc").value, nombre: n, precio: p, minutos: m}); $("sn").value = ""; $("sp").value = ""; $("sm").value = ""; }); });

/* bloqueos, ajustes, limpieza y avisos */
function pintarBloqueos() {
  $("abl").innerHTML = BL.length ? BL.map(b => '<div class="bl"><div><b class="cap">' + esc(largo(b.fecha)) + '</b> · ' + (b.inicio ? esc(b.inicio) + '–' + esc(b.fin) : 'todo el día') + (b.motivo ? '<br><small>' + esc(b.motivo) + '</small>' : '') + '</div><button class="ghost" type="button" data-qb="' + esc(b.id) + '">Quitar</button></div>').join("")
    : '<p class="empty">No hay días ni horas bloqueadas.</p>';
}
async function recargarBloq() { BLOQ = new Set(await API.diasBloqueados(hoy(), isoD(new Date(Date.now() + 14 * 864e5))).catch(() => [])); OCUP = {}; }
$("btodo").addEventListener("change", () => { $("bi").disabled = $("bh").disabled = $("btodo").checked; });
$("addbl").addEventListener("click", () => {
  const f = $("bf").value, todo = $("btodo").checked, i = $("bi").value, h = $("bh").value, m = $("bm").value.trim();
  if (!f) return alertaAdm("Elige la fecha que quieres bloquear.");
  if (f < hoy()) return alertaAdm("Esa fecha ya pasó.");
  if (!todo && (!i || !h || h <= i)) return alertaAdm("Revisa las horas: \"hasta\" debe ser después de \"desde\".");
  const choques = ADM.filter(c => c.fecha === f && (c.estado === "Pendiente" || c.estado === "Confirmada") && (todo || (toM(c.hora) < toM(h) && toM(c.hora) + c.dur > toM(i))));
  adm(async () => {
    await API.admin.nuevoBloqueo(todo ? {fecha: f, motivo: m} : {fecha: f, inicio: i, fin: h, motivo: m});
    $("bf").value = ""; $("bm").value = "";
    await recargarBloq();
    if (choques.length) setTimeout(() => alertaAdm("Ojo: ese tramo ya tiene " + choques.length + (choques.length === 1 ? " cita activa" : " citas activas") + " (" + choques.map(c => c.nombre + " " + c.hora).join(", ") + "). Avísales y cancélalas en la tabla de citas."), 50);
  });
});
$("abl").addEventListener("click", e => { const id = e.target.dataset.qb; if (!id) return; adm(async () => { await API.admin.quitarBloqueo(+id); await recargarBloq(); }); });
$("ajG").addEventListener("click", () => {
  const a = {margen_min: +$("ajM").value, horas_cancelar: +$("ajH").value, dias_max: +$("ajD").value, max_citas: +$("ajC").value};
  if (Object.values(a).some(v => !Number.isInteger(v) || v < 0) || a.dias_max < 1 || a.max_citas < 1 || a.margen_min > 120 || a.horas_cancelar > 168 || a.dias_max > 180 || a.max_citas > 20)
    return alertaAdm("Revisa los ajustes: hay un valor fuera de rango.");
  adm(async () => { await API.admin.guardarAjustes(a); OCUP = {}; ($("hCan") || {}).textContent = a.horas_cancelar; setTimeout(() => alertaAdm("Ajustes guardados."), 50); });
});
$("limpiar").addEventListener("click", e => {
  const b = e.currentTarget, base = "Borrar citas de hace más de 12 meses";
  if (b.dataset.ok !== "1") { b.dataset.ok = "1"; b.textContent = "¿Seguro? Toca otra vez para borrar"; setTimeout(() => { b.dataset.ok = ""; b.textContent = base; }, 6000); return; }
  b.dataset.ok = ""; b.textContent = base;
  const d = new Date(); d.setFullYear(d.getFullYear() - 1);
  adm(async () => { const n = await API.admin.borrarAntiguas(isoD(d)); setTimeout(() => alertaAdm(n ? "Se borraron " + n + " citas antiguas." : "No había citas de hace más de 12 meses."), 50); });
});
const TITULO = document.title;
function avisosTexto() {
  if (!("Notification" in window)) { $("avisosBtn").hidden = true; return; }
  const p = Notification.permission;
  $("avisosBtn").hidden = p !== "default";
  $("avisosTxt").textContent = p === "granted" ? "Notificaciones activadas: te avisamos cuando entre una cita nueva, mientras el panel esté abierto."
    : p === "denied" ? "Las notificaciones están bloqueadas en este navegador. Igual verás un aviso dentro del panel."
    : "Mientras tengas este panel abierto, te avisamos cuando entre una cita nueva.";
}
$("avisosBtn").addEventListener("click", async () => { try { await Notification.requestPermission(); } catch (x) {} avisosTexto(); });
$("nueva").addEventListener("click", () => { $("nueva").hidden = true; document.title = TITULO; });
async function revisarNuevas() {
  if (!auth || location.hash !== "#admin" || !VISTAS) return;
  let l; try { l = await API.admin.citas(); } catch (x) { return; }
  const n = l.filter(c => !VISTAS.has(String(c.id)) && c.estado !== "Cancelada");
  l.forEach(c => VISTAS.add(String(c.id)));
  ADM = l; pintarTabla();
  if (!n.length) return;
  const txt = n.length === 1 ? "Nueva cita: " + n[0].nombre + ", " + largo(n[0].fecha) + " a las " + n[0].hora : n.length + " citas nuevas";
  $("nueva").textContent = txt + " (toca para ocultar)"; $("nueva").hidden = false;
  document.title = "(" + n.length + ") " + TITULO;
  try { if ("Notification" in window && Notification.permission === "granted") new Notification("Mich Nails", {body: txt, icon: "img/icons/icon-192.png"}); } catch (x) {}
}
setInterval(revisarNuevas, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) revisarNuevas(); });

const ICONOS = {
  instagram: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",
  tiktok: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
  facebook: "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z",
  whatsapp: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
};
const NOMBRES = {instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", whatsapp: "WhatsApp"};
function pintarRedes() {
  const C = window.MICH_CONFIG || {}, R = Object.assign({}, C.redes || {});
  if (WA_MICH && !R.whatsapp) R.whatsapp = "https://wa.me/" + String(WA_MICH).replace(/\D/g, "");
  const l = ["instagram", "tiktok", "facebook", "whatsapp"].filter(k => /^https:\/\//.test(R[k] || ""));
  $("redes").hidden = !l.length;
  $("redesL").innerHTML = l.map(k => '<a href="' + esc(R[k]) + '" target="_blank" rel="noopener" aria-label="' + NOMBRES[k] + ' de Mich Nails"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONOS[k] + '"/></svg></a>').join("");
}

/* arranque */
async function ruta() {
  const a = location.hash === "#admin";
  $("cli").hidden = a; $("adm").hidden = !a; $("bar").hidden = true;
  $("admBtn").href = a ? "#" : "#admin"; $("admTxt").textContent = a ? "Ver reservas" : "Admin";
  $("admBtn").setAttribute("aria-label", a ? "Volver a las reservas" : "Panel de administración");
  if (a) { auth = await API.admin.sesion().catch(() => false); avisosTexto(); pintarAdmin(); }
  else { pintarServicios(); pintarDias(); pintarHoras(); pintarCitas(); }
  window.scrollTo(0, 0);
}
async function iniciar() {
  if (API.sinConexion) {
    $("svcs").innerHTML = '<p class="hint">No pudimos conectar con el sistema de reservas. Recarga la página en un momento.</p>';
    document.querySelectorAll(".go").forEach(b => b.disabled = true);
    return;
  }
  pintarRedes();
  if (WA_MICH) { const w = document.createElement("a"); w.href = "https://wa.me/" + String(WA_MICH).replace(/\D/g, ""); w.target = "_blank"; w.rel = "noopener"; w.textContent = "WhatsApp"; $("perdWa").append(" por ", w); }
  $("modo").textContent = API.nube ? "" : "Modo demo: las citas se guardan solo en este navegador.";
  $("correoW").hidden = !API.nube;
  $("pinL").textContent = API.nube ? "Contraseña" : "Contraseña (demo: 1234)";
  try {
    const [s, h, aj] = await Promise.all([API.servicios(), API.horario(), API.ajustes().catch(() => AJ)]);
    SV = s; HOR = {}; AJ = aj; ($("hCan") || {}).textContent = AJ.horas_cancelar;
    const hasta = new Date(); hasta.setDate(hasta.getDate() + 14);
    BLOQ = new Set(await API.diasBloqueados(hoy(), isoD(hasta)).catch(() => []));
    h.forEach(b => { (HOR[b.dia] = HOR[b.dia] || []).push([toM(b.inicio), toM(b.fin)]); });
  } catch (x) {
    $("svcs").innerHTML = '<p class="hint">No pudimos cargar los servicios. Revisa tu conexión y recarga la página.</p>';
  }
  window.addEventListener("hashchange", ruta);
  ruta();
}
iniciar();
}
