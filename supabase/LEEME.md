# Conectar Mich Nails a Supabase

Mientras `js/config.js` esté vacío, la página funciona en **modo demo**
(las citas quedan solo en el navegador). Estos pasos la pasan a la nube.

## 1. Crear el proyecto

1. Entra a https://supabase.com y crea una cuenta (puede ser con GitHub).
2. **New project**: nombre `mich-nails`, región **East US** (la más cercana a Colombia),
   y una contraseña de base de datos fuerte. Guárdala en un lugar seguro.
3. Espera 1–2 minutos a que termine de crearse.

## 2. Crear las tablas

1. Menú izquierdo > **SQL Editor** > **New query**.
2. Pega todo el contenido de `01-esquema.sql` y dale **Run**.
3. Debe decir *Success. No rows returned*. En **Table Editor** verás
   `servicios`, `horario`, `citas` y `admins`.

## 2b. Aplicar las mejoras

1. **SQL Editor** > **New query**, pega todo `03-mejoras.sql` y dale **Run**.
2. Debe decir *Success*. Verás dos tablas nuevas: `ajustes` y `bloqueos`.

Esto agrega el margen de 15 minutos entre citas, el bloqueo de días u horas,
la regla de cancelar con 24 horas de anticipación y los precios "desde".
Si ya habías corrido `01-esquema.sql` antes, solo corre este. Se puede
correr más de una vez sin dañar nada.

## 2c. Dar permisos a la API (proyectos nuevos de Supabase)

Desde 2026, en los proyectos nuevos de Supabase las tablas no quedan visibles
para la página hasta darles permiso. Si no haces este paso, la página dice
"No hay servicios disponibles", todos los días salen "Cerrado" y la consola
muestra errores 401.

1. **SQL Editor** > **New query**, pega todo `04-permisos.sql` y dale **Run**.
2. Recarga la página: deben aparecer los servicios y las horas.

Las reglas de seguridad (RLS) siguen igual: las clientas no ven citas ajenas.

## 3. Crear la cuenta de Mich (administradora)

1. **Authentication** > **Users** > **Add user** > **Create new user**.
   Correo y contraseña de Mich, con **Auto Confirm User** marcado.
2. Abre `02-crear-admin.sql`, cambia `CORREO-DE-MICH@ejemplo.com` por ese correo,
   pégalo en el SQL Editor y dale **Run**. Debe mostrar 1 fila con el correo.
3. **Authentication** > **Sign In / Providers** > desactiva **Allow new users to sign up**.
   Así nadie más puede crearse una cuenta desde afuera.

## 4. Conectar la página

1. **Project Settings** > **API** (o **API Keys**).
2. Copia la **Project URL** y la clave **anon / publishable**.
3. Pégalas en `js/config.js`:
   ```js
   supabaseUrl: "https://xxxxxxxx.supabase.co",
   supabaseKey: "eyJhbGciOi...",   // anon / publishable
   whatsapp: "573001234567"
   ```
4. `git add . && git commit -m "Conectar Supabase" && git push` y Netlify publica solo.
5. Abre la página: el aviso de "Modo demo" del pie desaparece.
   Entra a `#admin` con el correo y la contraseña de Mich.

## Qué protege este esquema

- Las clientas **no pueden leer la tabla de citas** ni los motivos de los bloqueos. Solo ven horas ocupadas
  (sin nombres ni celulares) y sus propias citas con el código de 8 letras.
- El precio y la duración los calcula la base de datos, no la página:
  nadie puede reservar con un precio inventado.
- La base de datos **no permite dos citas cruzadas**, aunque dos personas
  reserven en el mismo segundo.
- Solo usuarios que estén en la tabla `admins` ven, cambian o borran citas.

## ⚠️ Cuidados

- **Nunca** pongas la clave `service_role` / `secret` en la página ni en GitHub:
  esa clave se salta todas las reglas de seguridad.
- La clave `anon` sí es pública. Está bien que esté en `config.js`.
- **Plan gratis:** el proyecto se pausa si pasa una semana sin actividad
  (te llega un correo antes). Abrir el panel o recibir reservas cuenta como actividad.
- **Sin copias automáticas** en el plan gratis: de vez en cuando exporta la
  tabla `citas` desde Table Editor > Export to CSV.
- **Spam:** la base ya limita a 3 citas próximas por celular, pero alguien
  podría usar varios números. Si aparecen citas falsas, el siguiente paso es
  agregar un captcha (Cloudflare Turnstile) a la reserva.
- **Datos personales (Ley 1581):** guarda solo nombre y celular, y borra
  citas viejas que ya no necesites.

## Lo que Mich puede manejar desde el panel

- **Días y horas sin atención:** festivos, vacaciones o imprevistos.
  Si ya hay citas en ese tramo, el panel avisa para que les escriba.
- **Ajustes:** minutos entre citas, horas mínimas para cancelar, hasta
  cuántos días adelante se puede reservar y máximo de citas por celular.
- **Precios "desde"** por servicio.
- **Avisos de citas nuevas** mientras el panel esté abierto (con sonido
  del sistema si activa las notificaciones del navegador).
- **Borrar citas de hace más de 12 meses**, como promete el aviso de privacidad.
