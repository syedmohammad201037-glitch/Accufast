import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// Structural guards on the real firestore.rules file (not an emulator run).
const rules = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf-8');
const section = (start: string, end: string) => {
  const a = rules.indexOf(start);
  const b = rules.indexOf(end, a + start.length);
  expect(a).toBeGreaterThan(-1);
  return rules.slice(a, b === -1 ? undefined : b);
};

describe('firestore.rules hardening', () => {
  it('user registration cannot claim another tenant or self-approve as owner', () => {
    const create = section('allow create: if isAuthenticated() && isValidId(userId)', '// Updates:');
    expect(create).toContain('ownsTenantDoc');
    expect(create).toContain("== 'cashier'");
    expect(create).not.toMatch(/approved == true\s*\)\s*\n\s*\)/);
    expect(create).toContain('hasOnly');
  });

  it('listing users is scoped to the caller tenant', () => {
    const list = section('allow list: if isAuthenticated() && (\n        isGlobalAdmin() ||\n        (hasUserData()', 'allow create');
    expect(list).toContain('resource.data.tenantId == getUserData().tenantId');
  });

  it('tenant admins cannot reassign ownerId', () => {
    const upd = section('// Update: Only owner or tenant admin', 'Delete: Only verified owner');
    expect(upd).toContain('request.resource.data.ownerId == resource.data.ownerId');
  });

  it('secrets are admin-only and financial collections are not cashier-writable', () => {
    const op = section('match /{operationalCollection}/{docId}', '8. Public Sales Inquiries');
    expect(op).toMatch(/\['api_keys', 'webhooks'\][\s\S]*isTenantAdmin/);
    const cashierBlock = op.slice(op.indexOf('Day-to-day operational data'), op.indexOf('Financial records that are not'));
    for (const c of ['ledgerEntries', 'incomes', 'transfers', 'bankAccounts', 'api_keys', 'webhooks', 'approvals', 'uniqueness']) {
      expect(cashierBlock).not.toContain(`'${c}'`);
    }
  });

  it('payments are immutable for cashiers and sales totals cannot be rewritten by them', () => {
    const pay = section('match /payments/{paymentId}', 'match /expenses');
    expect(pay).toMatch(/allow update:[^\n]*isTenantAccountant/);
    const sales = section('match /sales/{saleId}', 'match /purchases');
    expect(sales).toContain("get('totalAmount', null)");
  });

  it('invite directory exists and cannot be listed', () => {
    const inv = section('match /inviteCodes/{code}', '8. Public Sales Inquiries');
    expect(inv).toContain('allow get:');
    expect(inv).not.toMatch(/allow (read|list)/);
  });

  it('main admin account requires a verified email', () => {
    const fn = section('function isMainAdminAccount()', 'function isGlobalAdmin()');
    expect(fn).toContain("email_verified");
    expect(fn).toContain("designclub076@gmail.com");
    expect(section('function isGlobalAdmin()', 'function isMemberOfTenant')).toContain('isMainAdminAccount()');
  });
});
