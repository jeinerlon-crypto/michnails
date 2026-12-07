/* =====================================================================
   Mich Nails · Capa de datos
   Misma interfaz para dos modos:
   - nube: Supabase (citas compartidas entre todos los celulares)
   - demo: localStorage (solo este navegador, para probar)
   Todas las funciones devuelven promesas.
   ===================================================================== */
window.MichDatos = (function () {
  "use strict";
  var CFG = window.MICH_CONFIG || {};
  var nube = !!(CFG.supabaseUrl && CFG.supabaseKey && window.supabase && window.supabase.createClient);
  var sb = nube ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey) : null;
  var sinConexion = !!(CFG.supabaseUrl && CFG.supabaseKey && !nube);  // hay claves pero no cargó la librería
  var AJ_DEF = { margen_min: 15, horas_cancelar: 24, dias_max: 60, max_citas: 3 };

  function hm5(h) { return String(h || "").slice(0, 5); }
  function cita(c) { return Object.assign({}, c, { hora: hm5(c.hora) }); }
  function err(e) { throw new Error((e && e.message) || "Algo salió mal. Intenta de nuevo."); }
  function minutos(h) { var p = String(h).split(":"); return (+p[0]) * 60 + (+p[1] || 0); }
  function r(q) { return q.then(function (x) { if (x.error) err(x.error); return x.data; }); }

  /* ------------------------------ Supabase ------------------------------ */
  var api = {
    nube: true,
    servicios: function () { return r(sb.from("servicios").select("*").eq("activo", true).order("orden").order("id")); },
    horario: function () { return r(sb.from("horario").select("dia,inicio,fin").order("dia").order("inicio")); },
    ajustes: function () {
      return r(sb.from("ajustes").select("margen_min,horas_cancelar,dias_max,max_citas").eq("id", 1).maybeSingle())
        .then(function (a) { return Object.assign({}, AJ_DEF, a || {}); });
    },
    diasBloqueados: function (desde, hasta) {
      return r(sb.rpc("dias_bloqueados", { p_desde: desde, p_hasta: hasta }))
        .then(function (d) { return (d || []).map(function (x) { return typeof x === "string" ? x : x.dias_bloqueados; }); });
    },
    ocupadas: function (fecha) { return r(sb.rpc("horas_ocupadas", { p_fecha: fecha })).then(function (d) { return d.map(cita); }); },
    reservar: function (d) {
      return r(sb.rpc("reservar", { p_nombre: d.nombre, p_tel: d.tel, p_fecha: d.fecha, p_hora: d.hora, p_servicios: d.ids }))
        .then(function (x) { return cita(x[0]); });
    },
    verCitas: function (codigos) {
      if (!codigos.length) return Promise.resolve([]);
      return r(sb.rpc("ver_citas", { p_codigos: codigos })).then(function (d) { return d.map(cita); });
    },
    cancelar: function (codigo) { return r(sb.rpc("cancelar_cita", { p_codigo: codigo })); },
    admin: {
      sesion: function () {
        return sb.auth.getSession().then(function (x) {
          if (!(x.data && x.data.session)) return false;
          return sb.rpc("es_admin").then(function (a) { return a.data === true; });
        });
      },
      entrar: function (correo, clave) {
        return sb.auth.signInWithPassword({ email: correo, password: clave }).then(function (x) {
          if (x.error) throw new Error("Correo o contraseña incorrectos.");
          return sb.rpc("es_admin");
        }).then(function (a) {
          if (a.data === true) return true;
          return sb.auth.signOut().then(function () { throw new Error("Esta cuenta no tiene permiso de administradora."); });
        });
      },
      salir: function () { return sb.auth.signOut(); },
      citas: function () {
        return r(sb.from("citas").select("id,codigo,nombre,tel,fecha,hora,dur,margen,servicios,total,desde,estado,creada")
          .order("fecha").order("hora")).then(function (d) { return d.map(cita); });
      },
      estado: function (id, estado) {
        return sb.from("citas").update({ estado: estado }).eq("id", id).select("id").then(function (x) {
          if (x.error) err(x.error.code === "23P01" ? { message: "Esa cita choca con otra activa." } : x.error);
          if (!x.data.length) err({ message: "Tu usuario no tiene permiso de administradora." });
        });
      },
      borrar: function (id) { return r(sb.from("citas").delete().eq("id", id)); },
      borrarAntiguas: function (antesDe) {
        return r(sb.from("citas").delete().lt("fecha", antesDe).select("id")).then(function (d) { return d.length; });
      },
      servicio: function (id, campos) { return r(sb.from("servicios").update(campos).eq("id", id)); },
      nuevoServicio: function (s) { return r(sb.from("servicios").insert(s)); },
      quitarServicio: function (id) { return r(sb.from("servicios").update({ activo: false }).eq("id", id)); },
      bloqueos: function (desde) {
        return r(sb.from("bloqueos").select("*").gte("fecha", desde).order("fecha").order("inicio", { nullsFirst: true }))
          .then(function (d) { return d.map(function (b) { return Object.assign({}, b, { inicio: b.inicio && hm5(b.inicio), fin: b.fin && hm5(b.fin) }); }); });
      },
      nuevoBloqueo: function (b) { return r(sb.from("bloqueos").insert(b)); },
      quitarBloqueo: function (id) { return r(sb.from("bloqueos").delete().eq("id", id)); },
      guardarAjustes: function (a) { return r(sb.from("ajustes").update(a).eq("id", 1).select("id")).then(function (d) { if (!d.length) err({ message: "No se pudieron guardar los ajustes." }); }); }
    }
  };
  if (nube) return api;

  /* ------------------------- Modo demo (local) -------------------------- */
  var DEF = [
    { id: 1, grupo: "Manos", nombre: "Manicure clásico", descripcion: "Limado, cutícula e hidratación", precio: 25000, minutos: 45, orden: 1 },
    { id: 2, grupo: "Manos", nombre: "Manicure semipermanente", descripcion: "Esmalte en gel de larga duración", precio: 45000, minutos: 60, orden: 2 },
    { id: 3, grupo: "Manos", nombre: "Uñas acrílicas", descripcion: "Extensión y diseño a tu gusto", precio: 80000, minutos: 120, orden: 3, desde: true },
    { id: 4, grupo: "Pies", nombre: "Pedicure clásico", descripcion: "Cuidado completo de pies", precio: 35000, minutos: 60, orden: 4 },
    { id: 5, grupo: "Pies", nombre: "Pedicure spa", descripcion: "Exfoliación, masaje e hidratación", precio: 55000, minutos: 75, orden: 5 },
    { id: 6, grupo: "Extras", nombre: "Decoración (nail art)", descripcion: "Detalles, piedras y diseños", precio: 15000, minutos: 20, orden: 6, desde: true }
  ];
  var HOR = [];
  [1, 2, 3, 4, 5, 6].forEach(function (d) { HOR.push({ dia: d, inicio: "09:00", fin: "13:00" }, { dia: d, inicio: "14:00", fin: "18:00" }); });

  function ld(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function svs() {
    var s = ld("michsv3", null);
    return Array.isArray(s) && s.length ? s : DEF.map(function (x) { return Object.assign({ activo: true, desde: false }, x); });
  }
  function citasL() { var c = ld("michcitas2", []); return Array.isArray(c) ? c : []; }
  function bloqL() { var b = ld("michbloq", []); return Array.isArray(b) ? b : []; }
  function ajL() { return Object.assign({}, AJ_DEF, ld("michaj", {})); }
  function codigo() { return Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, "X"); }
  function pad(n) { return String(n).padStart(2, "0"); }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function cuando(c) { return new Date(c.fecha + "T" + c.hora + ":00"); }
  function ok(v) { return Promise.resolve(v); }
  function no(m) { return Promise.reject(new Error(m)); }
  var adminIn = false;

  return {
    nube: false,
    sinConexion: sinConexion,
    servicios: function () { return ok(svs().filter(function (s) { return s.activo !== false; })); },
    horario: function () { return ok(HOR); },
    ajustes: function () { return ok(ajL()); },
    diasBloqueados: function (desde, hasta) {
      return ok(bloqL().filter(function (b) { return !b.inicio && b.fecha >= desde && b.fecha <= hasta; }).map(function (b) { return b.fecha; }));
    },
    ocupadas: function (f) {
      var c = citasL().filter(function (x) { return x.fecha === f && x.estado !== "Cancelada"; })
        .map(function (x) { return { hora: x.hora, dur: x.dur + (x.margen || 0), tipo: "cita" }; });
      var b = bloqL().filter(function (x) { return x.fecha === f; })
        .map(function (x) { return x.inicio ? { hora: x.inicio, dur: minutos(x.fin) - minutos(x.inicio), tipo: "bloqueo" } : { hora: "00:00", dur: 1440, tipo: "bloqueo" }; });
      return ok(c.concat(b));
    },
    reservar: function (d) {
      var aj = ajL();
      var tel = String(d.tel || "").replace(/\D/g, "");
      if (tel.length === 12 && tel.indexOf("57") === 0) tel = tel.slice(2);
      var nombre = String(d.nombre || "").trim();
      if (nombre.length < 2) return no("Escribe tu nombre.");
      if (!/^\d{10}$/.test(tel)) return no("Escribe un celular de 10 dígitos.");
      var el = svs().filter(function (s) { return s.activo !== false && d.ids.indexOf(s.id) > -1; });
      if (!el.length) return no("Elige al menos un servicio.");
      var dur = el.reduce(function (a, s) { return a + s.minutos; }, 0);
      var ini = minutos(d.hora), dia = new Date(d.fecha + "T12:00").getDay();
      var lim = new Date(); lim.setDate(lim.getDate() + aj.dias_max);
      if (cuando(d) < new Date(Date.now() + 30 * 60000)) return no("Esa hora ya pasó. Elige otra.");
      if (d.fecha > iso(lim)) return no("Elige una fecha dentro de los próximos " + aj.dias_max + " días.");
      if (!HOR.some(function (h) { return h.dia === dia && ini >= minutos(h.inicio) && ini + dur <= minutos(h.fin); }))
        return no("Esa hora está fuera del horario de atención.");
      if (bloqL().some(function (b) { return b.fecha === d.fecha && (!b.inicio || (ini < minutos(b.fin) && ini + dur > minutos(b.inicio))); }))
        return no("Ese horario no está disponible. Elige otro.");
      var cs = citasL();
      if (cs.filter(function (c) { return c.tel === tel && (c.estado === "Pendiente" || c.estado === "Confirmada") && cuando(c) > new Date(); }).length >= aj.max_citas)
        return no("Ya tienes " + aj.max_citas + " citas próximas. Escríbele a Mich para agendar más.");
      var fin = ini + dur + aj.margen_min;
      if (cs.some(function (c) { return c.fecha === d.fecha && c.estado !== "Cancelada" && ini < minutos(c.hora) + c.dur + (c.margen || 0) && fin > minutos(c.hora); }))
        return no("Esa hora se acaba de ocupar. Elige otra.");
      var c = { id: String(Date.now()), codigo: codigo(), nombre: nombre, tel: tel, fecha: d.fecha, hora: d.hora, dur: dur, margen: aj.margen_min,
        servicios: el.map(function (s) { return s.nombre; }).join(", "), total: el.reduce(function (a, s) { return a + s.precio; }, 0),
        desde: el.some(function (s) { return s.desde; }), estado: "Pendiente", creada: new Date().toISOString() };
      cs.push(c); put("michcitas2", cs);
      return ok(c);
    },
    verCitas: function (cods) {
      var up = cods.map(function (x) { return String(x).trim().toUpperCase(); });
      return ok(citasL().filter(function (c) { return up.indexOf(c.codigo) > -1; }));
    },
    cancelar: function (cod) {
      var cs = citasL(), c = cs.filter(function (x) { return x.codigo === String(cod).toUpperCase(); })[0], h = ajL().horas_cancelar;
      if (!c || (c.estado !== "Pendiente" && c.estado !== "Confirmada") || cuando(c) <= new Date()) return ok(false);
      if (cuando(c) - new Date() < h * 3600000) return no("Faltan menos de " + h + " horas para tu cita. Para cancelarla, escríbele a Mich por WhatsApp.");
      c.estado = "Cancelada"; put("michcitas2", cs); return ok(true);
    },
    admin: {
      sesion: function () { return ok(adminIn); },
      entrar: function (correo, clave) {
        if (clave === "1234") { adminIn = true; return ok(true); }
        return no("Contraseña incorrecta. En modo demo es 1234.");
      },
      salir: function () { adminIn = false; return ok(); },
      citas: function () { return ok(citasL().slice().sort(function (a, b) { return (a.fecha + a.hora).localeCompare(b.fecha + b.hora); })); },
      estado: function (id, e) { var cs = citasL(); cs.forEach(function (c) { if (c.id === id) c.estado = e; }); put("michcitas2", cs); return ok(); },
      borrar: function (id) { put("michcitas2", citasL().filter(function (c) { return c.id !== id; })); return ok(); },
      borrarAntiguas: function (antesDe) {
        var cs = citasL(), q = cs.filter(function (c) { return c.fecha >= antesDe; });
        put("michcitas2", q); return ok(cs.length - q.length);
      },
      servicio: function (id, campos) { var s = svs(); s.forEach(function (x) { if (x.id === id) Object.assign(x, campos); }); put("michsv3", s); return ok(); },
      nuevoServicio: function (n) { var s = svs(); s.push(Object.assign({ id: Date.now(), activo: true, orden: 99, descripcion: "", desde: false }, n)); put("michsv3", s); return ok(); },
      quitarServicio: function (id) { var s = svs(); s.forEach(function (x) { if (x.id === id) x.activo = false; }); put("michsv3", s); return ok(); },
      bloqueos: function (desde) {
        return ok(bloqL().filter(function (b) { return b.fecha >= desde; }).sort(function (a, b) { return (a.fecha + (a.inicio || "")).localeCompare(b.fecha + (b.inicio || "")); }));
      },
      nuevoBloqueo: function (b) { var l = bloqL(); l.push(Object.assign({ id: Date.now() }, b)); put("michbloq", l); return ok(); },
      quitarBloqueo: function (id) { put("michbloq", bloqL().filter(function (b) { return b.id !== id; })); return ok(); },
      guardarAjustes: function (a) { put("michaj", Object.assign(ajL(), a)); return ok(); }
    }
  };
})();
