import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAFE_NAME_REGEX,
  SAFE_DESCRIPTION_REGEX,
  sanitizeNameInput,
  sanitizeDescriptionInput,
  hasDisallowedNameChars,
  hasDisallowedDescriptionChars,
} from '../input-sanitization.ts';

describe('Input Sanitization Utilities', () => {
  describe('Name sanitization (Customer Full Name)', () => {
    it('allows standard names including Filipino characters and periods', () => {
      assert.equal(SAFE_NAME_REGEX.test('Juan Dela Cruz'), true);
      assert.equal(SAFE_NAME_REGEX.test('Ma. Elena Peña'), true);
      assert.equal(SAFE_NAME_REGEX.test('Jose Rizal Jr.'), true);
      assert.equal(hasDisallowedNameChars('Juan Dela Cruz'), false);
    });

    it('strips special characters and numbers from names', () => {
      assert.equal(sanitizeNameInput('Juan <script>123'), 'Juan script');
      assert.equal(sanitizeNameInput('Juan; DROP TABLE users;--'), 'Juan DROP TABLE users');
      assert.equal(sanitizeNameInput('Maria@#\$%^&*()!'), 'Maria');
      assert.equal(hasDisallowedNameChars('Juan@123'), true);
    });
  });

  describe('Description sanitization (Complaints & Service Descriptions)', () => {
    it('allows alphanumeric text, spaces, newlines, commas, and periods', () => {
      const sample = 'Front brake squeaking, needs pad replacement.\nCheck rotor alignment.';
      assert.equal(SAFE_DESCRIPTION_REGEX.test(sample), true);
      assert.equal(sanitizeDescriptionInput(sample), sample);
      assert.equal(hasDisallowedDescriptionChars(sample), false);
    });

    it('strips special/reserved characters from descriptions', () => {
      assert.equal(
        sanitizeDescriptionInput('Brake issue <script>alert(1)</script>'),
        'Brake issue scriptalert1script'
      );
      assert.equal(
        sanitizeDescriptionInput("Oil change'; DROP TABLE work_orders;--"),
        'Oil change DROP TABLE workorders'
      );
      assert.equal(
        sanitizeDescriptionInput('Check ${env.SECRET} & %PATH% | /bin/sh'),
        'Check env.SECRET  PATH  binsh'
      );
      assert.equal(hasDisallowedDescriptionChars('Brake issue; --'), true);
      assert.equal(hasDisallowedDescriptionChars('Check <tag>'), true);
      assert.equal(hasDisallowedDescriptionChars('Noise @ 40kph!'), true);
    });
  });
});
