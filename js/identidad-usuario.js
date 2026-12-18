// Identidad y configuración profesional por cuenta.
// Este módulo habilita espacios privados por UID después de validar identidad, aprobación y licencia.
// El acceso al espacio de trabajo cliente queda condicionado al aislamiento por UID.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js';
import { firebaseConfig, googleDriveClientId } from './firebase-config.js?v=20261218-firebase-config-v2';
window.AutoPeritIAConfig = Object.freeze({ googleDriveClientId });
import { getAuth, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, serverTimestamp, onSnapshot } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js';

const gate = document.getElementById('identityGate');
const workspace = document.querySelector('.container');
const statusNode = document.getElementById('identityStatus');
const form = document.getElementById('professionalProfileForm');
const formPanel = document.getElementById('professionalSetup');
const loginLink = document.getElementById('identityLoginLink');
const logoutButton = document.getElementById('identityLogout');
const editProfileButton = document.getElementById('editIdentityProfile');
const logoutWorkspaceButton = document.getElementById('logoutWorkspace');
let auth = null;
let firestore = null;
let activeUid = null;
let activeProfile = null;
let activeRole = null;
let activePlan = null;
let unsubscribeAccess = [];
let expiryTimer = null;
let avisoEspacioPendiente = '';
let huboSesionEnPagina = false;

const $ = id => document.getElementById(id);
const DEFAULT_ADMIN_PROFILE = {
  displayName: 'Lionel Nicolás Zurita',
  rank: 'Oficial Mayor',
  licenseLabel: 'Legajo Nº',
  license: '11500',
  professionalTitle: 'Técnico Superior en Criminalística',
  specialty: 'especialización en Accidentología Vial',
  section: 'Sección Investigación Científica Vial',
  division: 'División Ingeniería Vial',
  superintendence: 'Superintendencia de Policía Científica',
  agency: 'Policía de la Ciudad',
  addressee: 'AL SEÑOR JEFE DE SECCION INVESTIGACION CIENTIFICA VIAL',
  encabezado: 'POLICÍA DE LA CIUDAD\nGOBIERNO DE LA CIUDAD AUTÓNOMA DE BUENOS AIRES\nMINISTERIO DE SEGURIDAD\n"2026 - Año del 30º Aniversario de la sanción de la Constitución de la Ciudad Autónoma de Buenos Aires."',
  firma: 'Oficial Mayor Lionel Nicolás ZURITA\nLegajo Nº 11500\nTécnico Superior en Criminalística con especialización en Accidentología Vial\nS.I.C.V. / División Ingeniería Vial\nSuperintendencia de Policía Científica\nPolicía de la Ciudad'
};

function setStatus(message, type='info') {
  statusNode.textContent = message;
  statusNode.dataset.type = type;
}
function showGate(show=true) {
  gate.hidden = !show;
  document.body.classList.toggle('identity-pending', show);
}
function setFormValues(profile) {
  const fields = ['displayName','rank','licenseLabel','license','professionalTitle','specialty','section','division','superintendence','agency','addressee','encabezado','firma'];
  fields.forEach(key => { $(key).value = profile?.[key] || ''; });
}
function updateActuanteLabel(profile) {
  const target = document.getElementById('peritoActuanteLabel');
  if (!target) return;
  const parts = [profile?.rank, profile?.displayName, profile?.license ? '(' + (profile.licenseLabel || 'Nº') + ' ' + profile.license + ')' : ''].filter(Boolean);
  target.textContent = 'Perito actuante: ' + (parts.join(' ') || 'cuenta activa');
  if (typeof cargarPlantillasGenericas === 'function') cargarPlantillasGenericas();
}
function readForm() {
  const fields = ['displayName','rank','licenseLabel','license','professionalTitle','specialty','section','division','superintendence','agency','addressee','encabezado','firma'];
  return Object.fromEntries(fields.map(key => [key, $(key).value.trim()]));
}
function validProfile(p) {
  return ['displayName','rank','professionalTitle','section','agency','addressee','encabezado','firma'].every(key => Boolean(p[key]));
}
function getCachedProfile(uid) {
  try { return JSON.parse(localStorage.getItem('autoperitia_profesional_' + uid) || 'null'); }
  catch (_) { return null; }
}
function cacheProfile(uid, profile) {
  try { localStorage.setItem('autoperitia_profesional_' + uid, JSON.stringify(profile)); } catch (_) {}
}
function getCachedAccount(uid) {
  try { return JSON.parse(localStorage.getItem('autoperitia_cuenta_' + uid) || 'null'); }
  catch (_) { return null; }
}
function cacheAccount(uid, account) {
  try {
    localStorage.setItem('autoperitia_cuenta_' + uid, JSON.stringify({
      status: account.status || 'pending',
      displayName: account.displayName || '',
      email: account.email || ''
    }));
  } catch (_) {}
}
function getCachedRole(uid) {
  try { return JSON.parse(localStorage.getItem('autoperitia_rol_' + uid) || 'null'); }
  catch (_) { return null; }
}
function cacheRole(uid, role) {
  try { localStorage.setItem('autoperitia_rol_' + uid, JSON.stringify(role)); } catch (_) {}
}
function getCachedPlan(uid) {
  try { return JSON.parse(localStorage.getItem('autoperitia_plan_' + uid) || 'null'); }
  catch (_) { return null; }
}
function cachePlan(uid, plan) {
  try { localStorage.setItem('autoperitia_plan_' + uid, JSON.stringify(plan)); } catch (_) {}
}
function fechaMillis(value) {
  if (value?.toMillis) return value.toMillis();
  if (value instanceof Date) return value.getTime();
  const parsed = value == null ? NaN : new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : NaN;
}
function normalizarPlan(plan) {
  if (!plan) return null;
  return {
    plan: String(plan.plan || 'gratuito'),
    status: String(plan.status || ''),
    startsAtMs: fechaMillis(plan.startsAt ?? plan.startsAtMs),
    expiresAtMs: fechaMillis(plan.expiresAt ?? plan.expiresAtMs)
  };
}
function planVigente(plan) {
  const normalized = normalizarPlan(plan);
  return Boolean(normalized && normalized.status === 'active' &&
    Number.isFinite(normalized.expiresAtMs) && normalized.expiresAtMs > Date.now() &&
    (!Number.isFinite(normalized.startsAtMs) || normalized.startsAtMs <= Date.now()));
}
function limpiarControlDeAcceso() {
  unsubscribeAccess.forEach(unsubscribe => { try { unsubscribe(); } catch (_) {} });
  unsubscribeAccess = [];
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = null;
}
function programarVencimiento(uid, expiresAtMs) {
  if (activeUid !== uid) return;
  const restante = expiresAtMs - Date.now();
  if (restante <= 0) {
    stopForAccount('El período gratuito de acceso finalizó. Contactá al administrador para solicitar una renovación.');
    return;
  }
  // Reprogramar en intervalos de hasta 24 horas evita desbordes de setTimeout
  // cuando el administrador concede licencias de varios meses.
  expiryTimer = setTimeout(() => programarVencimiento(uid, expiresAtMs), Math.min(restante, 86400000));
}
function activarEspacioProfesional(user, profile, isAdmin, aviso = '') {
  activeUid = user.uid;
  activeRole = isAdmin ? 'admin' : 'client';
  activeProfile = profile;
  window.AutoPeritIALocalStorage?.setIdentity(user.uid, activeRole);
  window.AutoPeritIAIdentity = { uid: user.uid, role: activeRole, getProfile: () => activeProfile };
  updateActuanteLabel(profile);
  formPanel.hidden = true;
  avisoEspacioPendiente = aviso;
  showGate(true);
  setStatus('Acceso verificado. Preparando tu base local independiente…', 'info');
  if (editProfileButton) editProfileButton.hidden = false;
  if (logoutWorkspaceButton) logoutWorkspaceButton.hidden = false;
  window.dispatchEvent(new CustomEvent('autoperitia:identity-ready', {
    detail: { uid: user.uid, role: activeRole, expiresAt: activePlan?.expiresAtMs || null }
  }));
  if (!isAdmin && activePlan?.expiresAtMs) {
    programarVencimiento(user.uid, activePlan.expiresAtMs);
    unsubscribeAccess.push(onSnapshot(doc(firestore, 'users', user.uid), snapshot => {
      if (activeUid === user.uid && (!snapshot.exists() || snapshot.data().status !== 'approved')) {
        try { localStorage.removeItem('autoperitia_cuenta_' + user.uid); localStorage.removeItem('autoperitia_plan_' + user.uid); } catch (_) {}
        stopForAccount('El administrador suspendió o revocó la autorización de esta cuenta.', 'warn');
      }
    }));
    unsubscribeAccess.push(onSnapshot(doc(firestore, 'accountPlans', user.uid), snapshot => {
      if (activeUid === user.uid && (!snapshot.exists() || !planVigente(snapshot.data()))) {
        try { localStorage.removeItem('autoperitia_plan_' + user.uid); } catch (_) {}
        stopForAccount('El acceso gratuito fue vencido o revocado por el administrador.', 'warn');
      }
    }));
  }
}
window.addEventListener('autoperitia:database-ready', event => {
  if (!activeUid || event.detail?.uid !== activeUid) return;
  showGate(false);
  setStatus(avisoEspacioPendiente || (activeRole === 'admin'
    ? 'Cuenta administradora verificada. Configuración profesional aplicada.'
    : 'Acceso gratuito vigente. Espacio de trabajo individual habilitado.'), avisoEspacioPendiente ? 'warn' : 'good');
});
window.addEventListener('autoperitia:database-error', event => {
  if (!activeUid || event.detail?.uid !== activeUid) return;
  showGate(true);
  setStatus(event.detail?.message || 'No se pudo preparar el espacio local. Tus datos existentes no fueron modificados.', 'bad');
});

function stopForAccount(message, type='warn') {
  limpiarControlDeAcceso();
  window.dispatchEvent(new CustomEvent('autoperitia:identity-logout'));
  window.AutoPeritIALocalStorage?.setIdentity(null, null);
  activeUid = null;
  activeProfile = null;
  activeRole = null;
  activePlan = null;
  window.AutoPeritIAIdentity = null;
  showGate(true);
  formPanel.hidden = true;
  loginLink.hidden = false;
  loginLink.textContent = auth?.currentUser ? 'Ir al portal de cuentas' : 'Ingresar / Crear cuenta';
  logoutButton.hidden = !auth?.currentUser;
  setStatus(message, type);
}
async function handleUser(user) {
  if (!user) {
    stopForAccount('Ingresá con tu cuenta AutoPeritIA para acceder a tu espacio profesional.');
    return;
  }
  if (activeUid && activeUid !== user.uid) {
    stopForAccount('La sesión cambió de usuario. Se recargará la aplicación para separar los datos en memoria.');
    location.reload();
    return;
  }
  if (huboSesionEnPagina && !activeUid) {
    // Después de cerrar sesión, vencer o revocar una cuenta, no reutilizar
    // objetos que pudieran seguir en memoria al ingresar otra cuenta.
    location.reload();
    return;
  }
  huboSesionEnPagina = true;
  activeUid = user.uid;
  showGate(true);
  loginLink.hidden = true;
  logoutButton.hidden = false;
  if (!user.emailVerified) {
    stopForAccount('Tu correo todavía no está verificado. Ingresá al portal de cuentas, verificá el correo y volvé a esta plataforma.');
    loginLink.hidden = false;
    return;
  }
  setStatus('Verificando autorización y configuración profesional…');
  try {
    let account;
    let isAdmin = false;
    let accesoSinConexion = false;
    try {
      const profileSnap = await getDoc(doc(firestore, 'users', user.uid));
      if (!profileSnap.exists()) {
        stopForAccount('La cuenta todavía no tiene un perfil de usuario completo. Finalizá el registro en el portal de cuentas.');
        loginLink.hidden = false;
        return;
      }
      account = profileSnap.data();
      cacheAccount(user.uid, account);
      const roleSnap = await getDoc(doc(firestore, 'roles', user.uid));
      const roleData = roleSnap.exists() ? roleSnap.data() : { role: 'client', active: false };
      cacheRole(user.uid, roleData);
      isAdmin = roleData.role === 'admin' && roleData.active === true;
    } catch (error) {
      account = getCachedAccount(user.uid);
      const roleData = getCachedRole(user.uid);
      if (!account || !roleData) throw error;
      isAdmin = roleData.role === 'admin' && roleData.active === true;
      accesoSinConexion = true;
    }
    activeRole = isAdmin ? 'admin' : 'client';
    if (!isAdmin && account.status !== 'approved') {
      try { localStorage.removeItem('autoperitia_cuenta_' + user.uid); localStorage.removeItem('autoperitia_plan_' + user.uid); } catch (_) {}
      stopForAccount(account.status === 'suspended'
        ? 'La cuenta está suspendida. Contactá al administrador.'
        : account.status === 'rejected'
          ? 'La solicitud de acceso no fue aprobada. Contactá al administrador.'
          : 'Tu cuenta está pendiente de aprobación administrativa. La plataforma se habilitará cuando sea aprobada.');
      return;
    }

    activePlan = null;
    if (!isAdmin) {
      try {
        const planSnap = await getDoc(doc(firestore, 'accountPlans', user.uid));
        activePlan = planSnap.exists() ? normalizarPlan(planSnap.data()) : null;
        if (activePlan) cachePlan(user.uid, activePlan);
        else try { localStorage.removeItem('autoperitia_plan_' + user.uid); } catch (_) {}
      } catch (_) {
        activePlan = getCachedPlan(user.uid);
      }
      if (!planVigente(activePlan)) {
        try { localStorage.removeItem('autoperitia_plan_' + user.uid); } catch (_) {}
        stopForAccount(activePlan?.status === 'revoked' || activePlan?.status === 'suspended'
          ? 'El acceso fue revocado o suspendido por el administrador.'
          : 'La cuenta está aprobada, pero no tiene un período gratuito vigente. Solicitá al administrador que autorice los días de acceso.', 'warn');
        return;
      }
    }

    const settingsRef = doc(firestore, 'tenants', user.uid, 'settings', 'professionalProfile');
    let settingsSnap;
    try { settingsSnap = await getDoc(settingsRef); }
    catch (error) {
      const cached = getCachedProfile(user.uid);
      if (!cached || (!isAdmin && !planVigente(activePlan))) throw error;
      activarEspacioProfesional(user, cached, isAdmin, 'Sin conexión: se recuperó la configuración profesional local. El trabajo permanece en este dispositivo y se sincronizará cuando vuelva la conexión.');
      return;
    }
    const saved = settingsSnap.exists() ? settingsSnap.data() : null;
    if (!saved) {
      formPanel.hidden = false;
      setFormValues(isAdmin ? DEFAULT_ADMIN_PROFILE : {
        displayName: account.displayName || '',
        addressee: 'AL SEÑOR RESPONSABLE DEL ÁREA TÉCNICA'
      });
      setStatus('Antes de comenzar, configurá tus datos profesionales y el texto de firma. Se aplicará el mismo diseño de informe de AutoPeritIA.', 'info');
      return;
    }
    cacheProfile(user.uid, saved);
    setFormValues(saved);
    activarEspacioProfesional(user, saved, isAdmin, accesoSinConexion ? 'Modo sin conexión: se habilitó el espacio local con la última autorización verificada.' : '');
  } catch (error) {
    stopForAccount('No se pudo verificar la cuenta o recuperar su configuración. Revisá la conexión y las reglas de seguridad de Firebase.', 'bad');
  }
}

if (Object.values(firebaseConfig).some(value => !value || value.startsWith('COMPLETAR_'))) {
  showGate(true);
  formPanel.hidden = true;
  loginLink.hidden = false;
  setStatus('La interfaz de inicio está preparada. Para activar el acceso real falta incorporar la configuración WEB del proyecto Firebase AutoPeritIA-Clientes.', 'warn');
} else {
  try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    firestore = getFirestore(app);
    onAuthStateChanged(auth, handleUser);
  } catch (error) {
    showGate(true);
    setStatus('No se pudo iniciar el servicio de identidad. Verificá la configuración de Firebase.', 'bad');
  }
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!auth?.currentUser || !firestore || !activeUid) {
    setStatus('Iniciá sesión nuevamente para guardar tu configuración.', 'bad');
    return;
  }
  const profile = readForm();
  if (!validProfile(profile)) {
    setStatus('Completá nombre, jerarquía, título, dependencia, organismo, destinatario y firma.', 'bad');
    return;
  }
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    await setDoc(doc(firestore, 'tenants', activeUid, 'settings', 'professionalProfile'), {
      ...profile,
      schemaVersion: 1,
      updatedAt: serverTimestamp()
    }, { merge: true });
    activeProfile = profile;
    cacheProfile(activeUid, profile);
    window.AutoPeritIAIdentity = { uid: activeUid, role: activeRole, getProfile: () => activeProfile };
    updateActuanteLabel(profile);
    activarEspacioProfesional(auth.currentUser, profile, activeRole === 'admin', 'Configuración profesional guardada. Se aplicará a las próximas pericias.');
  } catch (error) {
    setStatus('No se pudo guardar la configuración en tu cuenta. Verificá la conexión y los permisos de Firestore.', 'bad');
  } finally {
    submit.disabled = false;
  }
});

loginLink.addEventListener('click', () => { location.href = './clientes.html'; });
logoutButton.addEventListener('click', async () => {
  if (!auth?.currentUser) return;
  try { await signOut(auth); } catch (_) {}
  location.href = './clientes.html';
});

window.AutoPeritIAIdentity = {
  uid: null,
  role: null,
  getProfile: () => activeProfile
};

if (logoutWorkspaceButton) {
  logoutWorkspaceButton.addEventListener('click', async () => {
    if (!auth?.currentUser) return;
    try { await signOut(auth); } finally { location.href = './clientes.html'; }
  });
}

if (editProfileButton) {
  editProfileButton.addEventListener('click', () => {
    if (!activeProfile || !['admin', 'client'].includes(activeRole)) return;
    setFormValues(activeProfile);
    formPanel.hidden = false;
    showGate(true);
    setStatus('Actualizá tus datos profesionales. Los cambios se aplicarán a los próximos informes; los documentos ya emitidos no se modificarán.', 'info');
  });
}
