import { decryptSecret, encryptSecret } from './token-cipher.util';

describe('token-cipher.util', () => {
  it('encrypts and decrypts payloads using AES-256-GCM', () => {
    const key = 'test_encryption_key_material_32_bytes';
    const secret = JSON.stringify({ bearerToken: 'eyJhbGciOiJIUzI1NiJ9.payload.sig' });

    const encrypted = encryptSecret(secret, key);
    expect(encrypted).not.toContain('eyJhbGci');
    expect(decryptSecret(encrypted, key)).toBe(secret);
  });

  it('rejects tampered ciphertexts or wrong key', () => {
    const encrypted = encryptSecret('sensitive-token', 'key-1');
    expect(() => decryptSecret(encrypted, 'wrong-key')).toThrow();
  });
});
