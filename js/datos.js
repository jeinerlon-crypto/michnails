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

  function hm5(h) { return String(h || "").slice(0, 5); }
  function cita(c) { return Object.assign({}, c, { hora: hm5(c.hora) }); }
  function err(e) { throw new Error((e && e.message) || "Algo salió mal. Intenta de nuevo."); }
  function minutos(h) { var p = String(h).split(":"); return (+p[0]) * 60 + (+p[1] || 0); }

  /* ------------------------------ Supabase ------------------------------ */
  var api = {
    nube: true,
    servicios: function () {
      return sb.from("servicios").select("*").eq("activo", true).order("orden").order("id")
        .then(function (r) { if (r.error) err(r.error); return r.data; });
    },
    horario: function () {
      return sb.from("horario").select("dia,inicio,fin").order("dia").order("inicio")
        .then(function (r) { if (r.error) err(r.error); return r.data; });
    },
    ocupadas: function (fecha) {
      return sb.rpc("horas_ocupadas", { p_fecha: fecha })
        .then(function (r) { if (r.error) err(r.error); return r.data.map(cita); });
    },
    reservar: function (d) {
      return sb.rpc("reservar", { p_nombre: d.nombre, p_tel: d.tel, p_fecha: d.fecha, p_hora: d.hora, p_servicios: d.ids })
        .then(function (r) { if (r.error) err(r.error); return cita(r.data[0]); });
    },
    verCitas: function (codigos) {
      if (!codigos.length) return Promise.resolve([]);
      return sb.rpc("ver_citas", { p_codigos: codigos })
        .then(function (r) { if (r.error) err(r.error); return r.data.map(cita); });
    },
    cancelar: function (codigo) {
      return sb.rpc("cancelar_cita", { p_codigo: codigo })
        .then(function (r) { if (r.error) err(r.error); return r.data; });
    },
    admin: {
      sesion: function () {
        return sb.auth.getSession().then(function (r) {
          if (!(r.data && r.data.session)) return false;
          return sb.rpc("es_admin").then(function (a) { return a.data === true; });
        });
      },
      entrar: function (correo, clave) {
        return sb.auth.signInWithPassword({ email: correo, password: clave }).then(function (r) {
          if (r.error) throw new Error("Correo o contraseña incorrectos.");
          return sb.rpc("es_admin");
        }).then(function (a) {
          if (a.data === true) return true;
          return sb.auth.signOut().then(function () { throw new Error("Esta cuenta no tiene permiso de administradora."); });
        });
      },
      salir: function () { return sb.auth.signOut(); },
      citas: function () {
        return sb.from("citas").select("id,codigo,nombre,tel,fecha,hora,dur,servicios,total,estado")
          .order("fecha").order("hora")
          .then(function (r) {
            if (r.error) err(r.error);
            return r.data.map(cita);
          });
      },
      estado: function (id, estado) {
        return sb.from("citas").update({ estado: estado }).eq("id", id).select("id")
          .then(function (r) {
            if (r.error) err(r.error.code === "23P01" ? { message: "Esa cita choca con otra activa." } : r.error);
            if (!r.data.length) err({ message: "Tu usuario no tiene permiso de administradora." });
          });
      },
      borrar: function (id) {
        return sb.from("citas").delete().eq("id", id).then(function (r) { if (r.error) err(r.error); });
      },
      servicio: function (id, campos) {
        return sb.from("servicios").update(campos).eq("id", id).then(function (r) { if (r.error) err(r.error); });
      },
      nuevoServicio: function (s) {
        return sb.from("servicios").insert(s).then(function (r) { if (r.error) err(r.error); });
      },
      quitarServicio: function (id) {
        return sb.from("servicios").update({ activo: false }).eq("id", id).then(function (r) { if (r.error) err(r.error); });
      }
    }
  };
  if (nube) return api;

  /* ------------------------- Modo demo (local) -------------------------- */
  var DEF = [
    { id: 1, grupo: "Manos", nombre: "Manicure clásico", descripcion: "Limado, cutícula e hidratación", precio: 25000, minutos: 45, orden: 1 },
    { id: 2, grupo: "Manos", nombre: "Manicure semipermanente", descripcion: "Esmalte en gel de larga duración", precio: 45000, minutos: 60, orden: 2 },
    { id: 3, grupo: "Manos", nombre: "Uñas acrílicas", descripcion: "Extensión y diseño a tu gusto", precio: 80000, minutos: 120, orden: 3 },
    { id: 4, grupo: "Pies", nombre: "Pedicure clásico", descripcion: "Cuidado completo de pies", precio: 35000, minutos: 60, orden: 4 },
    { id: 5, grupo: "Pies", nombre: "Pedicure spa", descripcion: "Exfoliación, masaje e hidratación", precio: 55000, minutos: 75, orden: 5 },
    { id: 6, grupo: "Extras", nombre: "Decoración (nail art)", descripcion: "Detalles, piedras y diseños", precio: 15000, minutos: 20, orden: 6 }
  ];
  var HOR = [];
  [1, 2, 3, 4, 5, 6].forEach(function (d) { HOR.push({ dia: d, inicio: "09:00", fin: "13:00" }, { dia: d, inicio: "14:00", fin: "18:00" }); });

  function ld(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function svs() {
    var s = ld("michsv2", null);
    return Array.isArray(s) && s.length ? s : DEF.map(function (x) { return Object.assign({ activo: true }, x); });
  }
  function citasL() { var c = ld("michcitas2", []); return Array.isArray(c) ? c : []; }
  function codigo() { return Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, "X"); }
  function hoyISO() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function ok(v) { return Promise.resolve(v); }
  function no(m) { return Promise.reject(new Error(m)); }

  return {
    nube: false,
    sinConexion: sinConexion,
    servicios: function () { return ok(svs().filter(function (s) { return s.activo !== false; })); },
    horario: function () { return ok(HOR); },
    ocupadas: function (f) {
      return ok(citasL().filter(function (c) { return c.fecha === f && c.estado !== "Cancelada"; })
        .map(function (c) { return { hora: c.hora, dur: c.dur }; }));
    },
    reservar: function (d) {
      var tel = String(d.tel || "").replace(/\D/g, "");
      if (tel.length === 12 && tel.indexOf("57") === 0) tel = tel.slice(2);
      var nombre = String(d.nombre || "").trim();
      if (nombre.length < 2) return no("Escribe tu nombre.");
      if (!/^\d{10}$/.test(tel)) return no("Escribe un celular de 10 dígitos.");
      var el = svs().filter(function (s) { return s.activo !== false && d.ids.indexOf(s.id) > -1; });
      if (!el.length) return no("Elige al menos un servicio.");
      var dur = el.reduce(function (a, s) { return a + s.minutos; }, 0);
      var ini = minutos(d.hora), dia = new Date(d.fecha + "T12:00").getDay();
      if (d.fecha < hoyISO()) return no("Esa hora ya pasó. Elige otra.");
      if (!HOR.some(function (h) { return h.dia === dia && ini >= minutos(h.inicio) && ini + dur <= minutos(h.fin); }))
        return no("Esa hora está fuera del horario de atención.");
      var cs = citasL();
      if (cs.some(function (c) { return c.fecha === d.fecha && c.estado !== "Cancelada" && ini < minutos(c.hora) + c.dur && ini + dur > minutos(c.hora); }))
        return no("Esa hora se acaba de ocupar. Elige otra.");
      var c = { id: String(Date.now()), codigo: codigo(), nombre: nombre, tel: tel, fecha: d.fecha, hora: d.hora, dur: dur,
        servicios: el.map(function (s) { return s.nombre; }).join(", "), total: el.reduce(function (a, s) { return a + s.precio; }, 0), estado: "Pendiente" };
      cs.push(c); put("michcitas2", cs);
      return ok(c);
    },
    verCitas: function (cods) {
      var up = cods.map(function (x) { return String(x).trim().toUpperCase(); });
      return ok(citasL().filter(function (c) { return up.indexOf(c.codigo) > -1; }));
    },
    cancelar: function (cod) {
      var cs = citasL(), hit = false;
      cs.forEach(function (c) { if (c.codigo === String(cod).toUpperCase() && (c.estado === "Pendiente" || c.estado === "Confirmada")) { c.estado = "Cancelada"; hit = true; } });
      put("michcitas2", cs); return ok(hit);
    },
    admin: {
      _in: false,
      sesion: function () { return ok(this._in); },
      entrar: function (correo, clave) {
        if (clave === "1234") { this._in = true; return ok(true); }
        return no("Contraseña incorrecta. En modo demo es 1234.");
      },
      salir: function () { this._in = false; return ok(); },
      citas: function () { return ok(citasL().slice().sort(function (a, b) { return (a.fecha + a.hora).localeCompare(b.fecha + b.hora); })); },
      estado: function (id, e) { var cs = citasL(); cs.forEach(function (c) { if (c.id === id) c.estado = e; }); put("michcitas2", cs); return ok(); },
      borrar: function (id) { put("michcitas2", citasL().filter(function (c) { return c.id !== id; })); return ok(); },
      servicio: function (id, campos) { var s = svs(); s.forEach(function (x) { if (x.id === id) Object.assign(x, campos); }); put("michsv2", s); return ok(); },
      nuevoServicio: function (n) { var s = svs(); s.push(Object.assign({ id: Date.now(), activo: true, orden: 99, descripcion: "" }, n)); put("michsv2", s); return ok(); },
      quitarServicio: function (id) { var s = svs(); s.forEach(function (x) { if (x.id === id) x.activo = false; }); put("michsv2", s); return ok(); }
    }
  };
})();
