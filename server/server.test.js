import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';

process.env.NODE_ENV = 'test';
process.env.VERCEL = '1';
process.env.ADMIN_PASSWORD = 'a-test-only-admin-password';
process.env.EMAIL_USER = '';
process.env.EMAIL_PASS = '';

const { default: app } = await import('./server.js');
const server = app.listen(0);
await once(server, 'listening');
const baseUrl = `http://127.0.0.1:${server.address().port}`;

test('user and admin sessions are server-verified and revocable', async () => {
  try {
    // 1. Admin login with wrong password
    const wrongAdminLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong-password' }),
    });
    assert.equal(wrongAdminLogin.status, 401);

    // 2. Admin login with correct password
    const adminLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: process.env.ADMIN_PASSWORD }),
    });
    assert.equal(adminLogin.status, 200);
    const { token: adminToken } = await adminLogin.json();

    // 3. Admin verify session
    const adminCheck = await fetch(`${baseUrl}/api/admin/verify-session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminCheck.status, 200);

    // 4. Content phase update without auth fails
    const unauthenticatedSave = await fetch(`${baseUrl}/api/admin/content/phase2`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questions: [] }),
    });
    assert.equal(unauthenticatedSave.status, 401);

    // 5. Content phase update with auth succeeds
    const authenticatedSave = await fetch(`${baseUrl}/api/admin/content/phase2`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ questions: [{ id: 1, prompt: 'Q', answer: 'A' }] }),
    });
    assert.equal(authenticatedSave.status, 200);

    // 6. Request OTP with invalid email
    const invalidEmailReq = await fetch(`${baseUrl}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'notanemail' }),
    });
    assert.equal(invalidEmailReq.status, 400);

    // 7. Request OTP with valid email
    const email = `test-${Date.now()}@example.com`;
    const validEmailReq = await fetch(`${baseUrl}/api/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    assert.equal(validEmailReq.status, 200);
    const otpResponse = await validEmailReq.json();
    assert.equal(otpResponse.success, true);
    assert.ok(otpResponse.otp);

    // 8. Verify OTP with invalid format
    const malformedOtp = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp: 'abc' }),
    });
    assert.equal(malformedOtp.status, 400);

    // 9. Verify OTP with incorrect code
    const failedOtpLogin = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp: '000000' }),
    });
    assert.equal(failedOtpLogin.status, 401);

    // 10. Verify OTP with correct code
    const userLogin = await fetch(`${baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp: otpResponse.otp }),
    });
    assert.equal(userLogin.status, 200);
    const { token: userToken } = await userLogin.json();
    assert.ok(userToken);

    // 11. User verify session
    const userCheck = await fetch(`${baseUrl}/api/auth/verify-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: userToken }),
    });
    assert.equal(userCheck.status, 200);

    // 12. User logout
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: userToken }),
    });
    const revokedUserCheck = await fetch(`${baseUrl}/api/auth/verify-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: userToken }),
    });
    assert.equal(revokedUserCheck.status, 401);

    // 13. Admin logout
    await fetch(`${baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const revokedAdminCheck = await fetch(`${baseUrl}/api/admin/verify-session`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(revokedAdminCheck.status, 401);

    // 14. Non-string token does not crash verify-session
    const badTokenRes = await fetch(`${baseUrl}/api/auth/verify-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 12345 }),
    });
    assert.equal(badTokenRes.status, 401);

    // 15. Health and email config routes
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    const testEmailRes = await fetch(`${baseUrl}/api/auth/test-email`);
    assert.equal(testEmailRes.status, 200);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
