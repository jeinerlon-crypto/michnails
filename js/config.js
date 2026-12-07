/* =====================================================================
   Mich Nails · Configuración
   - Si supabaseUrl y supabaseKey están vacíos, la página funciona en
     "modo demo": todo se guarda solo en este navegador.
   - Para usar Supabase, copia los datos de Project Settings > API.
     Usa la clave "anon" / "publishable" (es pública a propósito).
     NUNCA pongas aquí la clave "service_role" / "secret".
   ===================================================================== */
window.MICH_CONFIG = {
  supabaseUrl: "https://qhtfxsswziaufhejiblh.supabase.co",
  supabaseKey: "sb_publishable_irTzab_bfz5WtfyCWTQQ-w_BOIRzEwY",
  whatsapp: "",       // WhatsApp de Mich con indicativo, ej. "573001234567"
  // Nombre completo de Mich (o del negocio) para el aviso de privacidad.
  responsable: "Angie Michel Camacho",
  // Redes sociales: pega el enlace completo del perfil (https://...).
  // Las que queden vacías no se muestran. WhatsApp sale solo si llenas "whatsapp".
  redes: {
    instagram: "",   // ej. "https://www.instagram.com/michnails"
    tiktok: "",      // ej. "https://www.tiktok.com/@michnails"
    facebook: ""
  }
};
