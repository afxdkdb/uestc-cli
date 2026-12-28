import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import {
  decodeWrdVpnHost,
  decryptLocalBlob,
  encodeWrdVpnHost,
  encryptIdasPassword,
  encryptLocalBlob,
  generateBfp,
  srunChecksum,
  srunCustomBase64,
  srunEncodeUserInfo,
  srunHmacMd5,
} from '../src/core/crypto.js';
import { AppError } from '../src/core/errors.js';

describe('core/crypto', () => {
  it('encryptIdasPassword supports 16/24/32-byte salts and round-trips with 64-char random prefix', () => {
    const salts = [
      '0123456789abcdef',
      '0123456789abcdefABCDEF12',
      '0123456789abcdef0123456789ABCDEF',
    ];
    for (const salt of salts) {
      const secret = 'P@ssw0rd!中文#2026';
      const cipherB64 = encryptIdasPassword(secret, salt);
      const alg =
        salt.length === 16 ? 'aes-128-cbc' : salt.length === 24 ? 'aes-192-cbc' : 'aes-256-cbc';
      const key = Buffer.from(salt, 'utf8');
      // Verify PKCS7 decrypt with arbitrary 16-byte IV matches suffix after 64 random chars
      // Note: first block depends on random IV, blocks 2..N depend only on previous ciphertext block
      const raw = Buffer.from(cipherB64, 'base64');
      assert.ok(raw.length >= 80 && raw.length % 16 === 0);
      const decipher = crypto.createDecipheriv(alg, key, Buffer.alloc(16, 0));
      const decrypted = Buffer.concat([decipher.update(raw), decipher.final()]).toString('utf8');
      // After block 0 (16 bytes), the remaining 48 prefix chars + full secret must match verbatim
      assert.ok(decrypted.endsWith(secret), `expected decrypted payload to end with secret for ${alg}`);
      // Same input produces different ciphertexts due to CSPRNG prefix & IV
      assert.notEqual(encryptIdasPassword(secret, salt), cipherB64);
    }
  });

  it('prepares the mobile login form without randomInt and stops if no usable bytes arrive', (t) => {
    t.mock.method(crypto, 'randomInt', () => { throw Error('unavailable on the emulator'); });
    const salt = '0123456789abcdef';
    assert.ok(encryptIdasPassword('fixture', salt));
    const bytes = t.mock.method(crypto, 'randomBytes', (size: number) => Buffer.alloc(size, 255));
    assert.throws(() => encryptIdasPassword('fixture', salt), /本机无法生成/);
    assert.equal(bytes.mock.callCount(), 3);
  });

  it('encryptIdasPassword rejects unsupported salt lengths', () => {
    assert.throws(
      () => encryptIdasPassword('abc', 'short'),
      (err: unknown) => err instanceof AppError && err.kind === 'service'
    );
  });

  it('generateBfp produces 32-char uppercase hex', () => {
    const a = generateBfp();
    const b = generateBfp();
    assert.match(a, /^[0-9A-F]{32}$/);
    assert.match(b, /^[0-9A-F]{32}$/);
    assert.notEqual(a, b);
  });

  it('encryptLocalBlob / decryptLocalBlob round-trips and detects wrong key or tampering', () => {
    const payload = JSON.stringify({ principal: '20230001', cookies: [{ name: 'CASTGC', value: 'TGT-xyz' }] });
    const key = 'test-secret-master-key-0123456789abcdef';
    const blob = encryptLocalBlob(payload, key);
    assert.equal(blob.v, 1);
    assert.equal(blob.alg, 'aes-256-gcm');
    assert.equal(decryptLocalBlob(blob, key), payload);

    assert.throws(
      () => decryptLocalBlob(blob, 'wrong-key-0123456789abcdef'),
      (err: unknown) => err instanceof AppError && err.kind === 'config'
    );

    // Tamper tag
    const tagBuf = Buffer.from(blob.tag, 'base64');
    tagBuf[0] = (tagBuf[0] ?? 0) ^ 0xff;
    assert.throws(
      () => decryptLocalBlob({ ...blob, tag: tagBuf.toString('base64') }, key),
      (err: unknown) => err instanceof AppError && err.kind === 'config'
    );

    // Tamper ciphertext
    const ctBuf = Buffer.from(blob.ciphertext, 'base64');
    ctBuf[0] = (ctBuf[0] ?? 0) ^ 0x01;
    assert.throws(
      () => decryptLocalBlob({ ...blob, ciphertext: ctBuf.toString('base64') }, key),
      (err: unknown) => err instanceof AppError && err.kind === 'config'
    );
  });

  it('encodeWrdVpnHost / decodeWrdVpnHost matches verified UESTC WebVPN vector and rejects invalid hex', () => {
    const encoded = encodeWrdVpnHost('idas.uestc.edu.cn');
    assert.equal(
      encoded,
      '77726476706e69737468656265737421f9f3408f69256d436a0bc7a99c406d3652'
    );
    assert.equal(decodeWrdVpnHost(encoded), 'idas.uestc.edu.cn');
    assert.equal(decodeWrdVpnHost(encodeWrdVpnHost('eams.uestc.edu.cn')), 'eams.uestc.edu.cn');
    assert.throws(
      () => decodeWrdVpnHost('77726476706e69737468656265737421zzzz'),
      (err: unknown) => err instanceof AppError && err.kind === 'input'
    );
  });

  it('srunCustomBase64, srunHmacMd5, srunEncodeUserInfo, srunChecksum match verified SRUN golden vectors bit-for-bit', () => {
    // Verified vector from SRUN custom alphabet
    assert.equal(srunCustomBase64(Buffer.from('123456', 'utf8')), '9F2z0JHI');
    assert.equal(srunCustomBase64(Buffer.from('', 'utf8')), '');

    // Verified SRUN XXTEA / HMAC-MD5 / SHA-1 golden vectors
    const challenge = 'd26466d4036507dadb17e87e23358126e0210cb289d19151f59bcfcefdcf345e';
    const userInfo = JSON.stringify({
      username: '2001010101001@dx-uestc',
      password: '1234567890',
      ip: '113.54.148.243',
      acid: '1',
      enc_ver: 'srun_bx1',
    });
    const hmd5 = srunHmacMd5('1234567890', challenge);
    assert.equal(hmd5, '91062ae815fb02d9d15aec834aafffd4');

    const encodedInfo = srunEncodeUserInfo(userInfo, challenge);
    assert.equal(
      encodedInfo,
      'CfVnZ9mvKmdgvm/ivovlPibZL6RLAWcx+nBTaYmWH3kmThco+eO4LVsCPFceSmM9PyI0UcMgLE7bmpfY9pr0EWnWdTncXrbW29Aydp+lw6QjxKMgNzgYd7uopiPbIyKpxvJZDHsGw5xh8rMEeq3JXrD2vex27xeI'
    );

    const chk = srunChecksum(challenge, '2001010101001@dx-uestc', hmd5, '1', '113.54.148.243', encodedInfo);
    assert.equal(chk, '64e8913b6019df98e3b807343b8785856909d745');

    // Non-4-byte-aligned challenge still encodes cleanly
    assert.ok(srunEncodeUserInfo(userInfo, 'tok123456').length > 20);
  });
});
