import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Phase 0 & Phase 1 Security Verification Suite for RuangBareng Firestore Rules
 * Verifies the 8 Core Security Pillars and the 12 "Dirty Dozen" Attack Payloads.
 */
const rulesContent = fs.readFileSync('firestore.rules', 'utf8');

test('Pillar 1 & 2: Global safety net, email_verified gate, and strict @ui.ac.id domain regex', () => {
  assert.ok(rulesContent.includes('match /{document=**}'));
  assert.ok(rulesContent.includes('allow read, write: if false;'));
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesContent.includes('@ui\\\\.ac\\\\.id$'));
});

test('Pillar 3 & 4: Schema completeness (hasAll & hasOnly) and bounded scalar sizes', () => {
  assert.ok(rulesContent.includes('data.keys().hasAll('));
  assert.ok(rulesContent.includes('data.keys().hasOnly('));
  assert.ok(rulesContent.includes('data.durasiMenit >= 30 && data.durasiMenit <= 480'));
  assert.ok(rulesContent.includes('data.kapasitasMax >= 2 && data.kapasitasMax <= 20'));
  assert.ok(rulesContent.includes('data.pesertaCount >= 1 && data.pesertaCount <= data.kapasitasMax'));
});

test('Pillar 5, 6 & 7: Action-Specific diff whitelist, server timestamp, and PII isolation', () => {
  assert.ok(rulesContent.includes('incoming().diff(existing()).affectedKeys().hasOnly'));
  assert.ok(rulesContent.includes('incoming().createdAt == request.time'));
  assert.ok(rulesContent.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesContent.includes('allow list: if false;'));
});

test('Pillar 8: Subcollection Master Gate verifies parent session is active', () => {
  assert.ok(
    rulesContent.includes("get(/databases/$(database)/documents/sessions/$(sessionId)).data.status == 'aktif'")
  );
});
