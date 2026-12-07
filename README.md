# Mich Nails

Página de reservas para un servicio de manicure y pedicure.
Sitio estático (HTML + CSS + JS, sin build), publicado con Netlify.

## Estructura

```
index.html        página (clientes + panel admin en #admin)
css/styles.css    estilos y fuentes locales
js/config.js      datos de Supabase y WhatsApp (vacío = modo demo)
js/datos.js       conexión a Supabase o al navegador (modo demo)
js/main.js        lógica de reservas y panel admin
supabase/         SQL de la base de datos y guía (LEEME.md)
fonts/            Playfair Display y DM Sans (woff2)
img/icons/        favicon e íconos (pendiente: cuando se elija el logo)
```

## Publicar en Netlify (plan gratis)

1. Crear el repo `michnails` en GitHub (jeinerlon-crypto) y subir esta carpeta:
   ```
   git init
   git add .
   git commit -m "Primera versión de Mich Nails"
   git branch -M main
   git remote add origin https://github.com/jeinerlon-crypto/michnails.git
   git push -u origin main
   ```
2. En Netlify: Add new site > Import an existing project > GitHub > `michnails`.
3. Build command: vacío. Publish directory: `.` (la raíz).
4. Site configuration > Change site name: `michnails` (si está libre queda en michnails.netlify.app).

Cada `git push` a `main` vuelve a publicar la página sola.

## Pendiente por configurar

- Supabase: seguir `supabase/LEEME.md` y llenar `js/config.js`.
- Número de WhatsApp de Mich en `whatsapp` (js/config.js).
- Horario real: tabla `horario` en Supabase.
- Logo elegido > favicon, íconos e imagen para compartir.
- Fotos de trabajos reales y dirección o zona.

## Próximos pasos

1. ~~Base de datos compartida y login real para el admin~~ (listo: Supabase).
2. Captcha en la reserva si aparecen citas falsas.
3. Recordatorio por WhatsApp el día anterior.
