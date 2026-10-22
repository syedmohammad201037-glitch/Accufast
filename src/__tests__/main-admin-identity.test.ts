import { describe, it, expect } from 'vitest';
import { isMainAdminIdentity, MAIN_ADMIN_EMAIL } from '../lib/admin-config';

describe('main admin identity', () => {
  it('accepts the verified main admin email (case-insensitive)', () => {
    expect(isMainAdminIdentity(MAIN_ADMIN_EMAIL, true)).toBe(true);
    expect(isMainAdminIdentity('DesignClub076@Gmail.com', true)).toBe(true);
  });
  it('rejects unverified email, other emails and empty values', () => {
    expect(isMainAdminIdentity(MAIN_ADMIN_EMAIL, false)).toBe(false);
    expect(isMainAdminIdentity(MAIN_ADMIN_EMAIL, undefined)).toBe(false);
    expect(isMainAdminIdentity('someone@gmail.com', true)).toBe(false);
    expect(isMainAdminIdentity('', true)).toBe(false);
    expect(isMainAdminIdentity(null, true)).toBe(false);
  });
});
