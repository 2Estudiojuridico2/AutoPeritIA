import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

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
  });
}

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

  await assertSucceeds(setDoc(doc(db, 'users', 'cliente-a'), {
    uid: 'cliente-a',
    displayName: 'Cliente A',
    identifierType: 'nick',
    identifierValue: 'cliente-a',
    email: 'a@example.test',
    status: 'pending',
    createdAt: 1,
    updatedAt: 1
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

  await assertSucceeds(setDoc(doc(db, 'users', 'cliente-pendiente'), {
    uid: 'cliente-pendiente',
    displayName: 'Pendiente',
    identifierType: 'nick',
    identifierValue: 'pendiente',
    email: 'pendiente@example.test',
    status: 'pending',
    createdAt: 1,
    updatedAt: 1
  }));

  await assertFails(getDoc(doc(db, 'tenants', 'cliente-pendiente', 'records', 'p1')));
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

  await assertSucceeds(setDoc(doc(db, 'users', 'cliente-a'), {
    uid: 'cliente-a',
    displayName: 'Cliente A',
    identifierType: 'nick',
    identifierValue: 'cliente-a',
    email: 'a@example.test',
    status: 'pending',
    createdAt: 1,
    updatedAt: 1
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

  await assertSucceeds(updateDoc(doc(adminDb, 'users', 'cliente-a'), {
    status: 'approved',
    updatedAt: 2
  }));
});
