# Mich Nails · Reservas de manicure y pedicure

Página de reservas en línea para un servicio de manicure y pedicure en Soledad y Barranquilla. Las clientas agendan su cita sola, sin escribir por WhatsApp, y la dueña administra todo desde un panel.

> Proyecto para un cliente real. En desarrollo: la versión pública sale cuando termine la configuración final.

![Reserva y panel de administración](docs/captura.png)
<!-- Agrega tus capturas en la carpeta docs/ -->

## El problema

Las citas se agendaban por mensajes. Eso traía cruces de horario, preguntas repetidas por precios y disponibilidad, y ningún registro ordenado de las citas.

## La solución

**Para las clientas**
- Eligen servicios de manos, pies y extras y ven el precio y la duración total.
- Ven solo los horarios **realmente libres**: el sistema descuenta las citas tomadas, los bloqueos y un margen entre citas para preparar el lugar.
- Reciben un **código de cita** para consultarla o cancelarla, con un límite de horas de anticipación para cancelar.

**Para la administradora** (panel en `#admin`)
- Inicio de sesión seguro.
- Tabla de citas con filtros por fecha y estado (Pendiente, Confirmada, Completada, Cancelada).
- Resumen del día: citas de hoy, pendientes e ingresos de citas completadas.
- Bloqueo de días u horas (vacaciones, imprevistos), con aviso si ya hay citas en ese rango.
- Ajustes sin tocar código: margen entre citas, horas para cancelar, días máximos para reservar y citas por clienta.
- Aviso cuando entran citas nuevas.

## Tecnologías

| Parte | Tecnologías |
|---|---|
| Frontend | HTML, CSS y JavaScript sin frameworks ni build |
| Base de datos y login | Supabase (PostgreSQL + Auth) |
| Seguridad | Políticas RLS: las clientas solo pueden reservar; ver y editar citas es solo para la administradora |
| Publicación | Netlify, con despliegue automático en cada `git push` |

## Probarlo en tu computador (modo demo)

No necesitas cuenta de Supabase: si `js/config.js` no tiene datos de conexión, la página funciona en **modo demo** y guarda todo en tu navegador.

1. Clona el repo y ábrelo en VS Code.
2. En `js/config.js`, deja vacíos `supabaseUrl` y `supabaseKey`.
3. Ábrelo con la extensión **Live Server**.
4. Haz una reserva y entra al panel en `index.html#admin`.

## Conectarlo a Supabase

Sigue la guía de [`supabase/LEEME.md`](supabase/LEEME.md): corre los scripts SQL en orden, crea la cuenta de administración y copia en `js/config.js` la URL y la clave **publishable** del proyecto. Nunca uses la clave `service_role`.

## Estructura

```
index.html        página de reservas + panel de administración (#admin)
privacidad.html   aviso de privacidad
css/styles.css    estilos (fuentes locales en fonts/)
js/config.js      conexión a Supabase, WhatsApp y redes
js/datos.js       capa de datos: Supabase o navegador (modo demo)
js/main.js        lógica de reservas, horarios libres y panel
supabase/         scripts SQL (esquema, permisos, mejoras) y guía
```

## Próximas mejoras

- Recordatorio por WhatsApp el día anterior a la cita.
- Captcha en la reserva si aparecen citas falsas.
- Galería de trabajos reales.

## Autor

**Jeiner Camacho** · Desarrollador Full Stack Junior · Medellín, Colombia
[Portafolio](https://jeinerlon-crypto.github.io/portafolio) · [GitHub](https://github.com/jeinerlon-crypto)
