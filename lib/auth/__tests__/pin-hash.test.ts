import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashPin, isHashedPin, isBcryptPinHash, verifyPin } from '../pin-hash.ts';

describe('Salted PIN Hashing Utility', () => {
  it('hashes PINs with unique per-call random salts', () => {
    const h1 = hashPin('1234');
    const h2 = hashPin('1234');

    assert.ok(h1.startsWith('scrypt$'));
    assert.ok(h2.startsWith('scrypt$'));
    assert.notEqual(h1, h2, 'Identical PINs must produce different salted hashes');
    assert.equal(isHashedPin(h1), true);
    assert.equal(isHashedPin('1234'), false);
  });

  it('verifies matching PINs and rejects non-matching PINs', () => {
    const hashed = hashPin('4829');

    assert.equal(verifyPin('4829', hashed), true);
    assert.equal(verifyPin(' 4829 ', hashed), true);
    assert.equal(verifyPin('4828', hashed), false);
    assert.equal(verifyPin('0000', hashed), false);
    assert.equal(verifyPin('', hashed), false);
  });

  it('supports legacy plaintext fallback comparison safely', () => {
    assert.equal(verifyPin('1234', '1234'), true);
    assert.equal(verifyPin('9999', '1234'), false);
    assert.equal(verifyPin('12345', '1234'), false);
  });

  it('detects pgcrypto bcrypt hashes without throwing', () => {
    const fakeBcrypt = '$2a$10$abcdefghijklmnopqrstuv1234567890123456789012345678901';
    assert.equal(isHashedPin(fakeBcrypt), true);
    assert.equal(isBcryptPinHash(fakeBcrypt), true);
    assert.equal(verifyPin('1234', fakeBcrypt), false);
  });
});
