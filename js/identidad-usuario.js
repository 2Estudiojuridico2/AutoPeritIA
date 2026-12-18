// Identidad y configuración profesional por cuenta.
// Este módulo no habilita cuentas cliente sobre la base privada compartida.
// El acceso al espacio de trabajo cliente queda condicionado al aislamiento por UID.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'COMPLETAR_API_KEY',
  authDomain: 'COMPLETAR_AUTH_DOMAIN',
  projectId: 'COMPLETAR_PROJECT_ID',
  appId: 'COMPLETAR_APP_ID'
};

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
function stopForAccount(message, type='warn') {
  activeUid = null;
  activeProfile = null;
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
    const profileSnap = await getDoc(doc(firestore, 'users', user.uid));
    if (!profileSnap.exists()) {
      stopForAccount('La cuenta todavía no tiene un perfil de usuario completo. Finalizá el registro en el portal de cuentas.');
      loginLink.hidden = false;
      return;
    }
    const account = profileSnap.data();
    const roleSnap = await getDoc(doc(firestore, 'roles', user.uid));
    const isAdmin = roleSnap.exists() && roleSnap.data().role === 'admin' && roleSnap.data().active === true;
    activeRole = isAdmin ? 'admin' : 'client';
    if (!isAdmin && account.status !== 'approved') {
      stopForAccount(account.status === 'suspended'
        ? 'La cuenta está suspendida. Contactá al administrador.'
        : account.status === 'rejected'
          ? 'La solicitud de acceso no fue aprobada. Contactá al administrador.'
          : 'Tu cuenta está pendiente de aprobación administrativa. La plataforma se habilitará cuando sea aprobada.');
      return;
    }

    const settingsRef = doc(firestore, 'tenants', user.uid, 'settings', 'professionalProfile');
    let settingsSnap;
    try { settingsSnap = await getDoc(settingsRef); }
    catch (error) {
      const cached = getCachedProfile(user.uid);
      if (!cached || !isAdmin) throw error;
      activeProfile = cached;
      window.AutoPeritIAIdentity = { uid: user.uid, role: activeRole, getProfile: () => activeProfile };
      updateActuanteLabel(cached);
      formPanel.hidden = false;
      setFormValues(cached);
      if (isAdmin) {
        showGate(false);
        if (editProfileButton) editProfileButton.hidden = false;
        setStatus('Sin conexión: se recuperó tu configuración profesional local. El trabajo permanece en el dispositivo.', 'warn');
      }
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
    activeProfile = saved;
    cacheProfile(user.uid, saved);
    window.AutoPeritIAIdentity = { uid: user.uid, role: activeRole, getProfile: () => activeProfile };
    updateActuanteLabel(saved);
    formPanel.hidden = false;
    setFormValues(saved);

    if (!isAdmin) {
      stopForAccount('Tu perfil profesional está configurado y tu cuenta aprobada. El espacio de trabajo individual se habilitará cuando finalice la separación técnica de bases por usuario. Tus datos no se expondrán a otros usuarios.', 'warn');
      return;
    }
    showGate(false);
    if (editProfileButton) editProfileButton.hidden = false;
    if (logoutWorkspaceButton) logoutWorkspaceButton.hidden = false;
    setStatus('Cuenta administradora verificada. Configuración profesional aplicada.', 'good');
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
    if (activeRole === 'admin') {
      showGate(false);
      if (editProfileButton) editProfileButton.hidden = false;
      if (logoutWorkspaceButton) logoutWorkspaceButton.hidden = false;
      setStatus('Configuración guardada. Tu identidad profesional se aplicará a los informes sin alterar su diseño.', 'good');
    } else {
      stopForAccount('Configuración guardada. Tu espacio individual se habilitará cuando esté terminada la separación de datos por usuario.', 'good');
    }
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
    if (!activeProfile || activeRole !== 'admin') return;
    setFormValues(activeProfile);
    formPanel.hidden = false;
    showGate(true);
    setStatus('Actualizá tus datos profesionales. Los cambios se aplicarán a los próximos informes; los documentos ya emitidos no se modificarán.', 'info');
  });
}
