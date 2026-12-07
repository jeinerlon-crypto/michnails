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

let SV = [], HOR = {}, OCUP = {}, sel = {}, dia = "", hora = "", conf = null, auth = false, ultima = null, enviando = false, ADM = [];
let misCod = ld("michcodigos", []); if (!Array.isArray(misCod)) misCod = [];

const elegidos = () => SV.filter(s => sel[s.id]);
const durTot = () => elegidos().reduce((a, s) => a + (+s.minutos || 0), 0);
const totTot = () => elegidos().reduce((a, s) => a + (+s.precio || 0), 0);
const cerrado = f => !(HOR[new Date(f + "T12:00").getDay()] || []).length;

function libres(f, dur) {
  if (!f || !dur || !OCUP[f]) return [];
  const oc = OCUP[f].map(c => [toM(c.hora), toM(c.hora) + c.dur]);
  const n = new Date(), min = f === hoy() ? n.getHours() * 60 + n.getMinutes() + 30 : 0, out = [];
  (HOR[new Date(f + "T12:00").getDay()] || []).forEach(b => {
    for (let t = b[0]; t + dur <= b[1]; t += PASO) out.push({t, ok: t >= min && !oc.some(o => t < o[1] && t + dur > o[0])});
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
      + '<span class="pr">' + money(s.precio) + '</span></label>').join("") + '</div>';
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
  $("sumL").innerHTML = e.length ? e.map(s => '<li><span>' + esc(s.nombre) + '</span><span>' + money(s.precio) + '</span></li>').join("") : '<li class="hint">Aún no eliges servicios.</li>';
  $("sumD").textContent = durTot() + " min";
  $("sumT").textContent = money(totTot());
  $("bar").hidden = !e.length || location.hash === "#admin";
  $("bc").textContent = e.length + (e.length === 1 ? " servicio" : " servicios") + " · " + durTot() + " min";
  $("bt").textContent = money(totTot());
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
    return '<div class="ap"><div><b class="cap">' + esc(largo(c.fecha)) + '</b> · ' + esc(c.hora) + '–' + fin + ' <span class="st">' + esc(c.estado) + '</span><br><small>' + esc(c.servicios) + ' · ' + money(c.total) + ' · Código ' + k + '</small></div>'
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
function resumenTxt(c) { return "Hola Mich, reservé una cita:\n" + c.nombre + "\n" + largo(c.fecha) + ", " + c.hora + "–" + hm(toM(c.hora) + c.dur) + "\n" + c.servicios + "\nTotal: " + money(c.total) + "\nCódigo: " + c.codigo; }
function abrirOk(c) {
  $("okN").textContent = "Te esperamos, " + c.nombre + ".";
  $("okW").textContent = largo(c.fecha) + " · " + c.hora + " a " + hm(toM(c.hora) + c.dur);
  $("okS").textContent = c.servicios; $("okD").textContent = c.dur + " min"; $("okP").textContent = money(c.total); $("okC").textContent = c.codigo;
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
    try { await API.cancelar(d.si); } catch (x) {}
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
  try { ADM = await API.admin.citas(); SV = await API.servicios(); }
  catch (x) { $("tb").innerHTML = '<tbody><tr><td class="empty">No se pudieron cargar las citas: ' + esc(x.message) + '</td></tr></tbody>'; return; }
  pintarTabla();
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
    return '<tr><td data-l="Fecha" class="nw">' + esc(c.fecha) + '</td><td data-l="Hora" class="nw">' + esc(c.hora) + '–' + hm(toM(c.hora) + c.dur) + '</td><td data-l="Cliente">' + esc(c.nombre) + '<br><a href="' + esc(w) + '" target="_blank" rel="noopener">' + esc(c.tel) + '</a></td><td data-l="Servicios">' + esc(c.servicios) + '<br><small style="color:var(--muted)">Código ' + esc(c.codigo) + '</small></td><td data-l="Total" class="nw">' + money(c.total) + '</td><td data-l="Estado"><select data-id="' + esc(c.id) + '" aria-label="Estado">' + ES.map(s => '<option' + (s === c.estado ? ' selected' : '') + '>' + s + '</option>').join("") + '</select></td><td data-l=""><button class="ghost" type="button" data-del="' + esc(c.id) + '">Borrar</button></td></tr>';
  }).join("") : '<tr><td colspan="7" class="empty">Sin citas para este filtro.</td></tr>') + '</tbody>';
  $("asv").innerHTML = SV.map(s => '<div class="svr"><b>' + esc(s.nombre) + ' <small style="color:var(--muted);font-weight:400">· ' + esc(s.grupo) + '</small></b><span><input type="number" min="0" step="1000" value="' + esc(s.precio) + '" data-s="' + esc(s.id) + '" data-k="precio" aria-label="Precio"> $ <input type="number" min="5" step="5" value="' + esc(s.minutos) + '" data-s="' + esc(s.id) + '" data-k="minutos" aria-label="Minutos" style="width:80px!important"> min <button class="ghost" type="button" data-ds="' + esc(s.id) + '">Quitar</button></span></div>').join("");
}
async function adm(fn) { try { await fn(); } catch (x) { alertaAdm(x.message); } await pintarAdmin(); }
function alertaAdm(t) { $("amsg").textContent = t; setTimeout(() => { $("amsg").textContent = ""; }, 6000); }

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
$("asv").addEventListener("change", e => { const t = e.target, id = t.dataset.s; if (!id) return; adm(() => API.admin.servicio(+id, {[t.dataset.k]: Math.max(0, +t.value || 0)})); });
$("asv").addEventListener("click", e => { const d = e.target.dataset.ds; if (!d) return; adm(() => API.admin.quitarServicio(+d)); });
$("addsv").addEventListener("click", () => { const n = $("sn").value.trim(), p = +$("sp").value, m = +$("sm").value; if (n.length < 2 || !p || m < 5) return alertaAdm("Escribe nombre, precio y minutos.");
  adm(async () => { await API.admin.nuevoServicio({grupo: $("sc").value, nombre: n, precio: p, minutos: m}); $("sn").value = ""; $("sp").value = ""; $("sm").value = ""; }); });

/* arranque */
async function ruta() {
  const a = location.hash === "#admin";
  $("cli").hidden = a; $("adm").hidden = !a; $("bar").hidden = true;
  if (a) { auth = await API.admin.sesion().catch(() => false); pintarAdmin(); }
  else { pintarServicios(); pintarDias(); pintarHoras(); pintarCitas(); }
  window.scrollTo(0, 0);
}
async function iniciar() {
  if (API.sinConexion) {
    $("svcs").innerHTML = '<p class="hint">No pudimos conectar con el sistema de reservas. Recarga la página en un momento.</p>';
    document.querySelectorAll(".go").forEach(b => b.disabled = true);
    return;
  }
  $("modo").textContent = API.nube ? "" : "Modo demo: las citas se guardan solo en este navegador.";
  $("correoW").hidden = !API.nube;
  $("pinL").textContent = API.nube ? "Contraseña" : "Contraseña (demo: 1234)";
  try {
    const [s, h] = await Promise.all([API.servicios(), API.horario()]);
    SV = s; HOR = {};
    h.forEach(b => { (HOR[b.dia] = HOR[b.dia] || []).push([toM(b.inicio), toM(b.fin)]); });
  } catch (x) {
    $("svcs").innerHTML = '<p class="hint">No pudimos cargar los servicios. Revisa tu conexión y recarga la página.</p>';
  }
  window.addEventListener("hashchange", ruta);
  ruta();
}
iniciar();
}
