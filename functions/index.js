import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineString } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp();

const db = getFirestore();
const webApiKey = defineString('FIREBASE_WEB_API_KEY');
const MENSAJE_ACCESO = 'No se pudo validar el acceso o la cuenta no está habilitada.';

async function consultarIdentityToolkit(endpoint, body, apiKey) {
  const response = await fetch(
    'https://identitytoolkit.googleapis.com/v1/' + endpoint + '?key=' + encodeURIComponent(apiKey),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }
  );
  let data = {};
  try { data = await response.json(); } catch (_) {}
  return { ok: response.ok, data };
}

/**
 * Resuelve un nombre de usuario privado y autentica la contraseña contra
 * Firebase Authentication. Nunca devuelve el correo al navegador.
 *
 * La función requiere App Check y solo emite un custom token cuando:
 * - la reserva username pertenece al UID del perfil;
 * - el correo autenticado coincide con el perfil;
 * - Firebase Authentication confirma la contraseña y el correo verificado;
 * - el perfil está aprobado.
 */
export const loginWithUsername = onCall(
  { enforceAppCheck: true, maxInstances: 10, timeoutSeconds: 15 },
  async request => {
    const username = typeof request.data?.username === 'string'
      ? request.data.username.trim().toLowerCase()
      : '';
    const password = typeof request.data?.password === 'string'
      ? request.data.password
      : '';

    if (!/^[a-z0-9._-]{3,24}$/.test(username) || password.length < 8 || password.length > 256) {
      throw new HttpsError('unauthenticated', MENSAJE_ACCESO);
    }

    try {
      const reservation = await db.doc('usernames/' + username).get();
      if (!reservation.exists) throw new Error('invalid-account');
      const uid = reservation.get('uid');
      if (typeof uid !== 'string' || !uid) throw new Error('invalid-account');

      const profileSnapshot = await db.doc('users/' + uid).get();
      if (!profileSnapshot.exists) throw new Error('invalid-account');
      const profile = profileSnapshot.data();
      const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
      if (!email || profile.uid !== uid || profile.username !== username) {
        throw new Error('invalid-account');
      }

      const apiKey = webApiKey.value();
      if (!apiKey) throw new Error('identity-service-not-configured');

      const signIn = await consultarIdentityToolkit('accounts:signInWithPassword', {
        email,
        password,
        returnSecureToken: true
      }, apiKey);
      if (!signIn.ok || signIn.data.localId !== uid || !signIn.data.idToken) {
        throw new Error('invalid-account');
      }

      const account = await consultarIdentityToolkit('accounts:lookup', {
        idToken: signIn.data.idToken
      }, apiKey);
      const authenticatedUser = account.data.users?.[0];
      if (!account.ok ||
          authenticatedUser?.localId !== uid ||
          authenticatedUser?.emailVerified !== true ||
          String(authenticatedUser?.email || '').trim().toLowerCase() !== email ||
          profile.status !== 'approved') {
        throw new Error('invalid-account');
      }

      const customToken = await getAuth().createCustomToken(uid);
      return { customToken };
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      // No distinguir usuario inexistente, contraseña incorrecta, correo no
      // verificado o cuenta pendiente/suspendida: evita enumeración de cuentas.
      console.warn('Intento de acceso por nombre de usuario rechazado.');
      throw new HttpsError('unauthenticated', MENSAJE_ACCESO);
    }
  }
);
