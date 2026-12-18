// Configuración WEB pública compartida por el portal de cuentas y la plataforma.
// No incluir claves privadas, credenciales de servicio ni contraseñas.
export const firebaseConfig = {
  apiKey: 'COMPLETAR_API_KEY',
  authDomain: 'COMPLETAR_AUTH_DOMAIN',
  projectId: 'COMPLETAR_PROJECT_ID',
  appId: 'COMPLETAR_APP_ID'
};

// Clave pública de reCAPTCHA v3 registrada en Firebase App Check.
export const recaptchaSiteKey = 'COMPLETAR_RECAPTCHA_SITE_KEY';

// ID público de cliente OAuth de Google Drive. Se comparte como configuración de la aplicación;
// cada profesional autoriza su propia cuenta de Google y mantiene su token separado en sesión.
export const googleDriveClientId = 'COMPLETAR_GOOGLE_OAUTH_CLIENT_ID';
