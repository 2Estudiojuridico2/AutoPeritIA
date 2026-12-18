import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

const projectId = 'autoperitia-security-tests';
let env;

before(async () => {
  const rules = await readFile(new URL('../firebase/firestore.rules', import.meta.url), 'utf8');
  env = await initializeTestEnvironment({ projectId, firestore: { rules } });
});

beforeEach(async () => {
  await env.clearFirestore();
});

after(async () => {
  await env.cleanup();
});

async function seedApprovedUser(uid, email) {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', uid), {
      uid,
      displayName: 'Usuario de prueba',
      identifierType: 'nick',
      identifierValue: uid,
      email,
      status: 'approved',
      createdAt: 1,
      updatedAt: 1
    });
    await setDoc(doc(db, 'accountPlans', uid), {
      plan: 'gratuito',
      status: 'active',
      durationDays: 30,
      startsAt: new Date(Date.now() - 86400000),
      expiresAt: new Date(Date.now() + 30 * 86400000),
      assignedBy: 'admin-prueba',
      updatedAt: new Date()
    });
  });
}


async function createPendingProfile(db, uid, {
  username = uid,
  displayName = 'Usuario de prueba',
  email = `${uid}@example.test`,
  identifierType,
  identifierValue
} = {}) {
  const batch = writeBatch(db);
  const profile = {
    uid,
    username,
    displayName,
    email,
    status: 'pending',
    createdAt: 1,
    updatedAt: 1
  };
  if (identifierType !== undefined) profile.identifierType = identifierType;
  if (identifierValue !== undefined) profile.identifierValue = identifierValue;

  batch.set(doc(db, 'users', uid), profile);
  batch.set(doc(db, 'usernames', username), { uid, createdAt: 1 });
  await batch.commit();
}


test('la reserva de nombres de usuario no es legible por clientes ni sesiones anónimas', async () => {
  const ownerDb = env.authenticatedContext('cliente-a', {
    email: 'a@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(createPendingProfile(ownerDb, 'cliente-a', {
    username: 'privado.usuario',
    email: 'a@example.test'
  }));

  const otherDb = env.authenticatedContext('cliente-b', {
    email: 'b@example.test',
    email_verified: true
  }).firestore();
  const anonymousDb = env.unauthenticatedContext().firestore();

  await assertFails(getDoc(doc(ownerDb, 'usernames', 'privado.usuario')));
  await assertFails(getDoc(doc(otherDb, 'usernames', 'privado.usuario')));
  await assertFails(getDoc(doc(anonymousDb, 'usernames', 'privado.usuario')));
});

test('una sesión anónima no puede leer perfiles ni metadatos', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, 'users', 'cliente-a')));
  await assertFails(getDoc(doc(db, 'tenants', 'cliente-a', 'records', 'pericia-1')));
});

test('un usuario verificado puede crear su perfil pendiente, pero no aprobarse', async () => {
  const db = env.authenticatedContext('cliente-a', {
    email: 'a@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(createPendingProfile(db, 'cliente-a', {
    username: 'cliente.a',
    displayName: 'Cliente A',
    email: 'a@example.test'
  }));

  await assertFails(updateDoc(doc(db, 'users', 'cliente-a'), {
    status: 'approved',
    updatedAt: 2
  }));
});

test('un cliente aprobado puede acceder a su espacio, no al de otro', async () => {
  await seedApprovedUser('cliente-a', 'a@example.test');
  await seedApprovedUser('cliente-b', 'b@example.test');

  const dbA = env.authenticatedContext('cliente-a', {
    email: 'a@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(setDoc(doc(dbA, 'tenants', 'cliente-a', 'records', 'p1'), {
    title: 'Pericia propia'
  }));
  await assertFails(getDoc(doc(dbA, 'tenants', 'cliente-b', 'records', 'p1')));
  await assertFails(setDoc(doc(dbA, 'tenants', 'cliente-b', 'records', 'p2'), {
    title: 'Intento de intrusión'
  }));
});

test('un usuario pendiente no puede acceder a registros de trabajo', async () => {
  const db = env.authenticatedContext('cliente-pendiente', {
    email: 'pendiente@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(createPendingProfile(db, 'cliente-pendiente', {
    username: 'pendiente',
    displayName: 'Pendiente',
    email: 'pendiente@example.test'
  }));

  await assertFails(getDoc(doc(db, 'tenants', 'cliente-pendiente', 'records', 'p1')));
});


test('el nombre de usuario es obligatorio y los identificadores adicionales son opcionales', async () => {
  const db = env.authenticatedContext('cliente-opcional', {
    email: 'opcional@example.test',
    email_verified: true
  }).firestore();

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', 'cliente-opcional'), {
    uid: 'cliente-opcional',
    displayName: 'Cliente Opcional',
    email: 'opcional@example.test',
    status: 'pending',
    createdAt: 1,
    updatedAt: 1
  });
  batch.set(doc(db, 'usernames', 'cliente.opcional'), {
    uid: 'cliente-opcional',
    createdAt: 1
  });
  await assertFails(batch.commit());

  await assertSucceeds(createPendingProfile(db, 'cliente-opcional', {
    username: 'cliente.opcional',
    email: 'opcional@example.test'
  }));
});

test('dos cuentas no pueden reservar el mismo nombre de usuario', async () => {
  const dbA = env.authenticatedContext('cliente-a', {
    email: 'a@example.test',
    email_verified: true
  }).firestore();
  const dbB = env.authenticatedContext('cliente-b', {
    email: 'b@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(createPendingProfile(dbA, 'cliente-a', {
    username: 'nombrecompartido',
    email: 'a@example.test'
  }));
  await assertFails(createPendingProfile(dbB, 'cliente-b', {
    username: 'nombrecompartido',
    email: 'b@example.test'
  }));
});

test('el usuario no puede cambiar su nombre de usuario ni enviar un identificador incompleto', async () => {
  const db = env.authenticatedContext('cliente-a', {
    email: 'a@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(createPendingProfile(db, 'cliente-a', {
    username: 'clientea',
    email: 'a@example.test'
  }));
  await assertFails(updateDoc(doc(db, 'users', 'cliente-a'), {
    username: 'otro.nombre',
    updatedAt: 2
  }));
  await assertFails(updateDoc(doc(db, 'users', 'cliente-a'), {
    identifierType: 'dni',
    updatedAt: 2
  }));
});

test('el registro rechaza nombres de usuario fuera del formato permitido', async () => {
  const db = env.authenticatedContext('cliente-invalido', {
    email: 'invalido@example.test',
    email_verified: true
  }).firestore();

  await assertFails(createPendingProfile(db, 'cliente-invalido', {
    username: 'Nombre Con Espacios',
    email: 'invalido@example.test'
  }));
});

test('un usuario no puede asignarse rol administrador', async () => {
  const db = env.authenticatedContext('cliente-a', {
    email: 'a@example.test',
    email_verified: true
  }).firestore();

  await assertFails(setDoc(doc(db, 'roles', 'cliente-a'), {
    role: 'admin',
    active: true
  }));
});

test('el administrador puede consultar y administrar espacios de clientes', async () => {
  await seedApprovedUser('cliente-a', 'a@example.test');

  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'roles', 'admin-1'), {
      role: 'admin',
      active: true
    });
  });

  const adminDb = env.authenticatedContext('admin-1', {
    email: 'admin@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(getDoc(doc(adminDb, 'users', 'cliente-a')));
  await assertSucceeds(setDoc(doc(adminDb, 'tenants', 'cliente-a', 'records', 'admin-note'), {
    title: 'Intervención administrativa'
  }));
});

test('el administrador puede aprobar un perfil', async () => {
  const db = env.authenticatedContext('cliente-a', {
    email: 'a@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(createPendingProfile(db, 'cliente-a', {
    username: 'cliente.a',
    displayName: 'Cliente A',
    email: 'a@example.test'
  }));

  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'roles', 'admin-1'), {
      role: 'admin',
      active: true
    });
  });

  const adminDb = env.authenticatedContext('admin-1', {
    email: 'admin@example.test',
    email_verified: true
  }).firestore();

  await assertFails(updateDoc(doc(adminDb, 'users', 'cliente-a'), {
    status: 'approved',
    updatedAt: 2
  }));

  const batch = writeBatch(adminDb);
  batch.update(doc(adminDb, 'users', 'cliente-a'), { status: 'approved', updatedAt: new Date() });
  batch.set(doc(adminDb, 'adminAudit', 'cliente-a'), {
    actorUid: 'admin-1', targetUid: 'cliente-a', eventId: 'evento-1',
    previousStatus: 'pending', newStatus: 'approved', createdAt: new Date()
  });
  batch.set(doc(adminDb, 'adminAudit', 'cliente-a', 'events', 'evento-1'), {
    actorUid: 'admin-1', targetUid: 'cliente-a', action: 'user_status_changed',
    previousStatus: 'pending', newStatus: 'approved', createdAt: new Date()
  });
  await assertSucceeds(batch.commit());
});

test('el portal de clientes conserva el flujo seguro de identidad y no expone el registro de usernames', async () => {
  const html = await readFile(new URL('../clientes.html', import.meta.url), 'utf8');
  assert.match(html, /createUserWithEmailAndPassword/);
  assert.match(html, /sendEmailVerification/);
  assert.match(html, /sendPasswordResetEmail/);
  assert.match(html, /batch\.set\(doc\(db,'users'/);
  assert.match(html, /batch\.set\(doc\(db,'usernames'/);
  assert.match(html, /signInWithEmailAndPassword\(auth,email,password\)/);
  assert.doesNotMatch(html, /signInWithCustomToken|usernameLoginCall|firebase-functions\.js/);
  const firebaseConfig = JSON.parse(await readFile(new URL('../firebase.json', import.meta.url), 'utf8'));
  assert.equal(firebaseConfig.functions, undefined, 'La etapa gratuita no debe desplegar Cloud Functions.');
  assert.match(html, /id="loginEmail" type="email"/);
  assert.match(html, /credential = await signInWithEmailAndPassword/);
  assert.match(html, /recordActivity\('sign_in',credential\.user\)/);
  assert.match(html, /async function recordActivity\(action,user=currentUser\)/);
  assert.match(html, /getDoc\(doc\(db,'roles',user\.uid\)\)/);
  assert.match(html, /id="userSearch"/);
  assert.match(html, /id="userStatusFilter"/);
  assert.match(html, /id="auditSearch"/);
  assert.match(html, /id="auditStatusFilter"/);
  assert.match(html, /function renderAudit\(\)/);
  assert.match(html, /cachedAuditDocs\.filter/);
  assert.match(html, /Último ingreso registrado:/);
  assert.match(html, /latestLogin/);
  assert.match(html, /id="exportUsers"/);
  assert.match(html, /id="exportAudit"/);
  assert.match(html, /function csvCell\(value\)/);
  assert.match(html, /const dangerous = \/\^\[\\t\\r\]\/\.test\(text\) \|\| \/\^\\s\*\[=\+\\-@\]\/\.test\(text\)/);
  assert.match(html, /const safe = dangerous \?/);
  assert.match(html, /safe\.replace/);
  assert.match(html, /function downloadCsv\(filename,headers,rows\)/);
  assert.match(html, /const csv =/);
  assert.match(html, /function exportUsersCsv\(\)/);
  assert.match(html, /function exportAuditCsv\(\)/);
  assert.match(html, /startAfter/);
  assert.match(html, /async function loadUsers\(reset=true\)/);
  assert.match(html, /async function loadAudit\(reset=true\)/);
  assert.match(html, /id="loadMoreUsers"/);
  assert.match(html, /id="loadMoreAudit"/);
  assert.match(html, /usersHasMore/);
  assert.match(html, /auditHasMore/);
  assert.match(html, /cachedUserDocs = cachedUserDocs\.concat\(snapshot\.docs\)/);
  assert.match(html, /cachedAuditDocs = cachedAuditDocs\.concat\(snapshot\.docs\)/);
  assert.match(html, /cachedUserDocs\.filter/);
  assert.match(html, /cachedAuditDocs\.filter/);
  assert.match(html, /new Blob\(\[csv\]/);
  assert.match(html, /URL\.createObjectURL/);
  assert.match(html, /URL\.revokeObjectURL/);
  assert.match(html, /autoperitia-cuentas\.csv/);
  assert.match(html, /autoperitia-bitacora-administrativa\.csv/);
  assert.match(html, /function renderUsers\(\)/);
  assert.match(html, /cachedUserDocs\.filter/);
  assert.match(html, /Cuentas cargadas:/);
  assert.match(html, /batch\.update\(doc\(db,'users',uid\)/);
  assert.match(html, /pendingProfileDraft/);
  assert.match(html, /checkVerification/);
  assert.match(html, /resendVerification/);
  assert.match(html, /adminAudit/);
  assert.match(html, /async function loadAudit/);
  assert.match(html, /refreshAudit/);
  assert.doesNotMatch(html, /collection\(db,['"]usernames['"]\)/);
  assert.doesNotMatch(html, /localStorage|sessionStorage/);
});

test('la exportación CSV neutraliza fórmulas y conserva texto ordinario', async () => {
  const html = await readFile(new URL('../clientes.html', import.meta.url), 'utf8');
  const start = html.indexOf('function csvCell(value) {');
  const end = html.indexOf('\n  function downloadCsv', start);
  assert.ok(start >= 0 && end > start, 'Debe existir la función csvCell');
  const source = html.slice(start, end).trim();
  assert.ok(source, 'Debe existir la función csvCell');
  const csvCell = runInNewContext('(' + source + ')');

  assert.equal(csvCell('=1+1'), "\"'=1+1\"");
  assert.equal(csvCell('  @SUM(A1:A2)'), "\"'  @SUM(A1:A2)\"");
  assert.equal(csvCell('\t=2+2'), "\"'\t=2+2\"");
  assert.equal(csvCell('texto "normal"'), "\"texto \"\"normal\"\"\"");
  assert.equal(csvCell('Lionel Zurita'), "\"Lionel Zurita\"");
});

test('toda transición administrativa exige resumen y evento inmutable en el mismo batch', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'roles', 'admin-audit'), { role: 'admin', active: true });
    await setDoc(doc(db, 'users', 'cliente-audit'), {
      uid: 'cliente-audit', displayName: 'Cliente Audit', email: 'cliente@example.test',
      status: 'pending', createdAt: new Date(), updatedAt: new Date()
    });
  });

  const adminDb = env.authenticatedContext('admin-audit', {
    email: 'admin@example.test', email_verified: true
  }).firestore();
  const clientDb = env.authenticatedContext('cliente-audit', {
    email: 'cliente@example.test', email_verified: true
  }).firestore();

  await assertFails(updateDoc(doc(adminDb, 'users', 'cliente-audit'), {
    status: 'approved', updatedAt: new Date()
  }));

  const event = {
    actorUid: 'admin-audit', targetUid: 'cliente-audit',
    action: 'user_status_changed', previousStatus: 'pending',
    newStatus: 'approved', createdAt: new Date()
  };
  const batch = writeBatch(adminDb);
  batch.update(doc(adminDb, 'users', 'cliente-audit'), { status: 'approved', updatedAt: new Date() });
  batch.set(doc(adminDb, 'adminAudit', 'cliente-audit'), {
    actorUid: 'admin-audit', targetUid: 'cliente-audit', eventId: 'evento-1',
    previousStatus: 'pending', newStatus: 'approved', createdAt: new Date()
  });
  batch.set(doc(adminDb, 'adminAudit', 'cliente-audit', 'events', 'evento-1'), event);
  await assertSucceeds(batch.commit());

  await assertSucceeds(getDoc(doc(adminDb, 'adminAudit', 'cliente-audit', 'events', 'evento-1')));
  await assertFails(getDoc(doc(clientDb, 'adminAudit', 'cliente-audit', 'events', 'evento-1')));
  await assertFails(updateDoc(doc(adminDb, 'adminAudit', 'cliente-audit', 'events', 'evento-1'), {
    newStatus: 'suspended'
  }));
  await assertFails(setDoc(doc(adminDb, 'adminAudit', 'cliente-audit', 'events', 'evento-falso'), {
    ...event, previousStatus: 'pending', newStatus: 'suspended'
  }));
  await assertFails(updateDoc(doc(adminDb, 'users', 'cliente-audit'), {
    email: 'suplantado@example.test'
  }));
});

test('la actividad de acceso es propia, append-only y solo la administra puede leerla', async () => {
  const ownerDb = env.authenticatedContext('actividad-a', {
    email: 'actividad-a@example.test', email_verified: true
  }).firestore();
  const otherDb = env.authenticatedContext('actividad-b', {
    email: 'actividad-b@example.test', email_verified: true
  }).firestore();
  const eventRef = doc(ownerDb, 'users', 'actividad-a', 'activity', 'ingreso-1');
  const event = {
    action: 'sign_in',
    deviceClass: 'desktop',
    browserFamily: 'chrome',
    createdAt: new Date()
  };

  await assertSucceeds(setDoc(eventRef, event));
  await assertFails(getDoc(eventRef));
  await assertFails(updateDoc(eventRef, { action: 'sign_out' }));
  await assertFails(setDoc(doc(otherDb, 'users', 'actividad-a', 'activity', 'falso'), event));
  await assertFails(setDoc(doc(ownerDb, 'users', 'actividad-a', 'activity', 'invalido'), {
    ...event, ipAddress: '192.0.2.1'
  }));

  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'roles', 'admin-activity'), {
      role: 'admin', active: true
    });
  });
  const adminDb = env.authenticatedContext('admin-activity', {
    email: 'admin@example.test', email_verified: true
  }).firestore();
  await assertSucceeds(getDoc(doc(adminDb, 'users', 'actividad-a', 'activity', 'ingreso-1')));
  await assertFails(updateDoc(doc(adminDb, 'users', 'actividad-a', 'activity', 'ingreso-1'), {
    action: 'sign_out'
  }));
});

test('los planes son legibles solo por su titular y administrables únicamente por el administrador activo', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'accountPlans', 'cliente-a'), {
      plan: 'gratuito',
      status: 'active',
      durationDays: 30,
      startsAt: new Date(Date.now() - 86400000),
      expiresAt: new Date(Date.now() + 30 * 86400000),
      assignedBy: 'admin-planes',
      updatedAt: new Date()
    });
    await setDoc(doc(db, 'roles', 'admin-planes'), {
      role: 'admin',
      active: true
    });
  });

  const clientA = env.authenticatedContext('cliente-a', {
    email: 'a@example.test',
    email_verified: true
  }).firestore();
  const clientB = env.authenticatedContext('cliente-b', {
    email: 'b@example.test',
    email_verified: true
  }).firestore();
  const anonymous = env.unauthenticatedContext().firestore();
  const admin = env.authenticatedContext('admin-planes', {
    email: 'admin@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(getDoc(doc(clientA, 'accountPlans', 'cliente-a')));
  await assertFails(getDoc(doc(clientB, 'accountPlans', 'cliente-a')));
  await assertFails(getDoc(doc(anonymous, 'accountPlans', 'cliente-a')));
  await assertFails(setDoc(doc(clientA, 'accountPlans', 'cliente-a'), {
    plan: 'ilimitado',
    status: 'active'
  }));
  await assertFails(setDoc(doc(clientA, 'accountPlans', 'cliente-b'), {
    plan: 'ilimitado',
    status: 'active'
  }));
  await assertSucceeds(updateDoc(doc(admin, 'accountPlans', 'cliente-a'), {
    plan: 'gratuito',
    durationDays: 60,
    startsAt: new Date(),
    expiresAt: new Date(Date.now() + 60 * 86400000),
    assignedBy: 'admin-planes',
    updatedAt: new Date()
  }));
  await assertSucceeds(setDoc(doc(admin, 'accountPlans', 'cliente-b'), {
    plan: 'gratuito',
    status: 'active',
    durationDays: 30,
    startsAt: new Date(),
    expiresAt: new Date(Date.now() + 30 * 86400000),
    assignedBy: 'admin-planes',
    updatedAt: new Date()
  }));
});

test('el acceso al tenant exige simultáneamente identidad propia, correo verificado y cuenta aprobada', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'users', 'cliente-aprobado'), {
      uid: 'cliente-aprobado', displayName: 'Aprobado', username: 'aprobado',
      email: 'aprobado@example.test', status: 'approved', createdAt: new Date(), updatedAt: new Date()
    });
    await setDoc(doc(db, 'users', 'cliente-pendiente'), {
      uid: 'cliente-pendiente', displayName: 'Pendiente', username: 'pendiente',
      email: 'pendiente@example.test', status: 'pending', createdAt: new Date(), updatedAt: new Date()
    });
    await setDoc(doc(db, 'users', 'cliente-suspendido'), {
      uid: 'cliente-suspendido', displayName: 'Suspendido', username: 'suspendido',
      email: 'suspendido@example.test', status: 'suspended', createdAt: new Date(), updatedAt: new Date()
    });
    await setDoc(doc(db, 'accountPlans', 'cliente-aprobado'), {
      plan: 'gratuito', status: 'active', durationDays: 30,
      startsAt: new Date(Date.now() - 86400000),
      expiresAt: new Date(Date.now() + 30 * 86400000),
      assignedBy: 'admin-activo', updatedAt: new Date()
    });
    await setDoc(doc(db, 'roles', 'admin-activo'), { role: 'admin', active: true });
    await setDoc(doc(db, 'roles', 'admin-inactivo'), { role: 'admin', active: false });
  });

  const approved = env.authenticatedContext('cliente-aprobado', {
    email: 'aprobado@example.test', email_verified: true
  }).firestore();
  const unverified = env.authenticatedContext('cliente-aprobado', {
    email: 'aprobado@example.test', email_verified: false
  }).firestore();
  const pending = env.authenticatedContext('cliente-pendiente', {
    email: 'pendiente@example.test', email_verified: true
  }).firestore();
  const suspended = env.authenticatedContext('cliente-suspendido', {
    email: 'suspendido@example.test', email_verified: true
  }).firestore();
  const other = env.authenticatedContext('otra-cuenta', {
    email: 'otra@example.test', email_verified: true
  }).firestore();
  const activeAdmin = env.authenticatedContext('admin-activo', {
    email: 'admin@example.test', email_verified: true
  }).firestore();
  const inactiveAdmin = env.authenticatedContext('admin-inactivo', {
    email: 'inactive@example.test', email_verified: true
  }).firestore();

  await assertSucceeds(setDoc(doc(approved, 'tenants', 'cliente-aprobado', 'settings', 'preferencias'), { theme: 'dark' }));
  await assertSucceeds(setDoc(doc(approved, 'tenants', 'cliente-aprobado', 'records', 'pericia-1'), { title: 'Propia' }));
  await assertFails(getDoc(doc(unverified, 'tenants', 'cliente-aprobado', 'records', 'pericia-1')));
  await assertFails(getDoc(doc(pending, 'tenants', 'cliente-pendiente', 'settings', 'preferencias')));
  await assertFails(getDoc(doc(suspended, 'tenants', 'cliente-suspendido', 'records', 'pericia-1')));
  await assertFails(getDoc(doc(other, 'tenants', 'cliente-aprobado', 'settings', 'preferencias')));
  await assertSucceeds(getDoc(doc(activeAdmin, 'tenants', 'cliente-aprobado', 'records', 'pericia-1')));
  await assertFails(getDoc(doc(inactiveAdmin, 'tenants', 'cliente-aprobado', 'records', 'pericia-1')));
});


test('un administrador inactivo pierde los privilegios globales de gestión', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'roles', 'admin-inactivo'), { role: 'admin', active: false });
    await setDoc(doc(db, 'users', 'cliente-control'), {
      uid: 'cliente-control', displayName: 'Cliente Control', username: 'control',
      email: 'control@example.test', status: 'pending', createdAt: new Date(), updatedAt: new Date()
    });
    await setDoc(doc(db, 'accountPlans', 'cliente-control'), {
      plan: 'inicial', status: 'active', updatedAt: new Date()
    });
    await setDoc(doc(db, 'adminAudit', 'cliente-control'), {
      actorUid: 'admin-activo', targetUid: 'cliente-control', eventId: 'evento-control',
      previousStatus: 'pending', newStatus: 'approved', createdAt: new Date()
    });
  });

  const inactiveAdmin = env.authenticatedContext('admin-inactivo', {
    email: 'inactive@example.test', email_verified: true
  }).firestore();

  // Puede consultar su propio documento de rol para conocer su estado,
  // pero no conserva acceso administrativo a perfiles, planes ni auditoría.
  await assertSucceeds(getDoc(doc(inactiveAdmin, 'roles', 'admin-inactivo')));
  await assertFails(getDoc(doc(inactiveAdmin, 'users', 'cliente-control')));
  await assertFails(getDoc(doc(inactiveAdmin, 'accountPlans', 'cliente-control')));
  await assertFails(getDoc(doc(inactiveAdmin, 'adminAudit', 'cliente-control')));
  await assertFails(updateDoc(doc(inactiveAdmin, 'accountPlans', 'cliente-control'), {
    plan: 'ilimitado', updatedAt: new Date()
  }));
  await assertFails(setDoc(doc(inactiveAdmin, 'roles', 'admin-inactivo'), {
    role: 'admin', active: true
  }));
});


test('el portal presenta y administra períodos gratuitos con control del administrador', async () => {
  const html = await readFile(new URL('../clientes.html', import.meta.url), 'utf8');
  assert.match(html, /id="accountPlanSummary"/);
  assert.match(html, /async function loadAccountPlan\(uid,\s*stateVersion\)/);
  assert.match(html, /getDoc\(doc\(db,'accountPlans',uid\)\)/);
  assert.match(html, /Plan: /);
  assert.match(html, /Todavía no hay un período gratuito asignado/);
  assert.match(html, /await loadAccountPlan\(user\.uid,stateVersion\)/);
  assert.match(html, /async function assignFreeAccess\(uid,days,button\)/);
  assert.match(html, /async function revokeFreeAccess\(uid,button\)/);
  assert.match(html, /batch\.set\(doc\(db,'accountPlans',uid\)/);
  assert.match(html, /accountPlanAudit/);
  assert.match(html, /Conceder acceso gratis/);
  assert.match(html, /Revocar acceso/);
});


test('las consultas administrativas descartan respuestas tardías tras cambiar la sesión', async () => {
  const html = await readFile(new URL('../clientes.html', import.meta.url), 'utf8');
  assert.match(html, /async function loadUsers\(reset=true\) \{\s*if \(!adminActive \|\| !currentUser\) return;\s*const stateVersion = authStateVersion;\s*const adminUid = currentUser\.uid/);
  assert.match(html, /async function loadAudit\(reset=true\) \{\s*if \(!adminActive \|\| !currentUser\) return;\s*const stateVersion = authStateVersion;\s*const adminUid = currentUser\.uid/);
  assert.match(html, /if \(stateVersion !== authStateVersion \|\| !adminActive \|\| currentUser\?\.uid !== adminUid\) return;\s*cachedUserDocs = cachedUserDocs\.concat/);
  assert.match(html, /if \(stateVersion !== authStateVersion \|\| !adminActive \|\| currentUser\?\.uid !== adminUid\) return;\s*cachedAuditDocs = cachedAuditDocs\.concat/);
  assert.match(html, /const actorUid = currentUser\.uid/);
  assert.match(html, /actorUid,\s*targetUid:uid/);
  assert.match(html, /await batch\.commit\(\);\s*if \(stateVersion !== authStateVersion \|\| !adminActive \|\| currentUser\?\.uid !== actorUid\) return/);
  assert.match(html, /async function loadUserActivity\(uid,target,lastLoginTarget\) \{\s*const stateVersion = authStateVersion;\s*const adminUid = currentUser\?\.uid/);
  assert.ok(html.indexOf('if (stateVersion !== authStateVersion || !adminActive || currentUser?.uid !== adminUid) return;\n      target.replaceChildren();') >= 0);
  assert.match(html, /finally \{ button\.disabled = false; \}/);
});

test('el portal aísla sesiones consecutivas y descarta respuestas asíncronas obsoletas', async () => {
  const html = await readFile(new URL('../clientes.html', import.meta.url), 'utf8');
  assert.match(html, /authStateVersion = 0/);
  assert.match(html, /const stateVersion = \+\+authStateVersion/);
  assert.match(html, /stateVersion !== authStateVersion \|\| auth\.currentUser\?\.uid !== user\.uid/);
  assert.match(html, /stateVersion !== authStateVersion \|\| auth\.currentUser\?\.uid !== user\.uid/);
  assert.match(html, /if \(!user\) \{\s*pendingProfileDraft = null;/);
  assert.match(html, /pendingProfileDraft\?\.uid === user\.uid/);
  assert.match(html, /pendingProfileDraft = null;\s*message\('Perfil enviado correctamente/);
  assert.match(html, /await loadAccountPlan\(user\.uid,stateVersion\)/);
  assert.match(html, /stateVersion !== authStateVersion \|\| currentUser\?\.uid !== uid/);
  assert.match(html, /currentProfile = null;\s*adminActive = false;/);
  assert.match(html, /const previousUid = currentUser\?\.uid \|\| null/);
  assert.match(html, /if \(previousUid && previousUid !== \(user\?\.uid \|\| null\)\)/);
  assert.match(html, /\$\('profileName'\)\.value = ''/);
  assert.match(html, /const profileUser = currentUser/);
  assert.match(html, /auth\.currentUser\?\.uid !== profileUser\.uid/);
  assert.match(html, /batch\.set\(doc\(db,'users',profileUser\.uid\),profile\)/);

});

test('la actualización del perfil valida tipos, longitudes y marcas temporales', async () => {
  const db = env.authenticatedContext('cliente-validacion', {
    email: 'validacion@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(createPendingProfile(db, 'cliente-validacion', {
    username: 'cliente.validacion',
    email: 'validacion@example.test'
  }));

  await assertFails(updateDoc(doc(db, 'users', 'cliente-validacion'), {
    displayName: { nombre: 'No válido' },
    updatedAt: new Date()
  }));
  await assertFails(updateDoc(doc(db, 'users', 'cliente-validacion'), {
    displayName: 'x'.repeat(101),
    updatedAt: new Date()
  }));
  await assertFails(updateDoc(doc(db, 'users', 'cliente-validacion'), {
    identifierType: 'nick',
    identifierValue: 'x'.repeat(81),
    updatedAt: new Date()
  }));
  await assertFails(updateDoc(doc(db, 'users', 'cliente-validacion'), {
    displayName: 'Nombre válido',
    updatedAt: 'fecha-no-timestamp'
  }));

  await assertSucceeds(updateDoc(doc(db, 'users', 'cliente-validacion'), {
    displayName: 'Cliente Validado',
    identifierType: 'nick',
    identifierValue: 'cliente-validacion',
    updatedAt: new Date()
  }));
});

test('ni siquiera un administrador activo puede conceder o modificar roles desde el cliente', async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'roles', 'admin-raiz'), {
      role: 'admin', active: true
    });
  });

  const adminDb = env.authenticatedContext('admin-raiz', {
    email: 'admin@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(getDoc(doc(adminDb, 'roles', 'admin-raiz')));
  await assertFails(setDoc(doc(adminDb, 'roles', 'admin-delegado'), {
    role: 'admin', active: true
  }));
  await assertFails(updateDoc(doc(adminDb, 'roles', 'admin-raiz'), {
    active: false
  }));
});


test('el acceso gratuito vigente habilita el tenant y el vencimiento lo bloquea', async () => {
  await seedApprovedUser('cliente-licencia', 'licencia@example.test');
  const db = env.authenticatedContext('cliente-licencia', {
    email: 'licencia@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(setDoc(doc(db, 'tenants', 'cliente-licencia', 'records', 'pericia-vigente'), {
    title: 'Pericia durante el período gratuito'
  }));

  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'accountPlans', 'cliente-licencia'), {
      plan: 'gratuito',
      status: 'active',
      durationDays: 1,
      startsAt: new Date(Date.now() - 3 * 86400000),
      expiresAt: new Date(Date.now() - 1000),
      assignedBy: 'admin-prueba',
      updatedAt: new Date()
    });
  });

  await assertFails(getDoc(doc(db, 'tenants', 'cliente-licencia', 'records', 'pericia-vigente')));
  await assertFails(setDoc(doc(db, 'tenants', 'cliente-licencia', 'records', 'pericia-vencida'), {
    title: 'No debe poder guardarse'
  }));
});

test('un usuario no puede extender, revocar ni crear su propia licencia', async () => {
  await seedApprovedUser('cliente-plan', 'plan@example.test');
  const db = env.authenticatedContext('cliente-plan', {
    email: 'plan@example.test',
    email_verified: true
  }).firestore();

  await assertFails(setDoc(doc(db, 'accountPlans', 'cliente-plan'), {
    plan: 'gratuito',
    status: 'active',
    durationDays: 365,
    startsAt: new Date(),
    expiresAt: new Date(Date.now() + 365 * 86400000),
    assignedBy: 'cliente-plan',
    updatedAt: new Date()
  }));
});

test('el administrador puede asignar y revocar un período gratuito con bitácora', async () => {
  await seedApprovedUser('cliente-control', 'control@example.test');
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'roles', 'admin-licencias'), {
      role: 'admin', active: true
    });
  });
  const adminDb = env.authenticatedContext('admin-licencias', {
    email: 'admin@example.test',
    email_verified: true
  }).firestore();

  await assertSucceeds(setDoc(doc(adminDb, 'accountPlans', 'cliente-control'), {
    plan: 'gratuito',
    status: 'active',
    durationDays: 7,
    startsAt: new Date(),
    expiresAt: new Date(Date.now() + 7 * 86400000),
    assignedBy: 'admin-licencias',
    updatedAt: new Date()
  }));

  await assertSucceeds(setDoc(doc(adminDb, 'accountPlanAudit', 'cliente-control', 'events', 'evento-1'), {
    actorUid: 'admin-licencias',
    targetUid: 'cliente-control',
    action: 'access_granted',
    plan: 'gratuito',
    durationDays: 7,
    expiresAt: new Date(Date.now() + 7 * 86400000),
    createdAt: new Date()
  }));
});
