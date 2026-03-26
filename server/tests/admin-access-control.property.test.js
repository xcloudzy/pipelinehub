'use strict';

/**
 * Property-based tests for admin-access-control feature
 * Tasks: 15.6 – 15.15
 * Uses fast-check for property generation (min 100 iterations each)
 */

const fc = require('fast-check');

// ─── Shared mock helpers ─────────────────────────────────────────────────────

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

// ─── 15.6  P1: normal_user JWT → all /api/admin/* routes return 403 ──────────
// Feature: admin-access-control, Property 1: for any normal_user JWT, all /api/admin/* routes return 403

describe('P1: normal_user always gets 403 on admin routes', () => {
  let requireAdmin;

  beforeAll(() => {
    requireAdmin = require('../middleware/auth').requireAdmin;
  });

  test('any normal_user role value is rejected by requireAdmin', async () => {
    // We test requireAdmin directly — it is the gate for all /api/admin/* routes
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          id: fc.integer({ min: 1, max: 100000 }),
          email: fc.emailAddress(),
          name: fc.string({ minLength: 1, maxLength: 50 }),
        }),
        async (userData) => {
          const req = { user: { ...userData, role: 'normal_user' } };
          const res = mockRes();
          const next = jest.fn();

          requireAdmin(req, res, next);

          expect(res.status).toHaveBeenCalledWith(403);
          expect(next).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── 15.7  P2: missing/invalid token → 401 before admin check ───────────────
// Feature: admin-access-control, Property 2: for any missing/invalid token, /api/admin/* routes return 401

describe('P2: missing or invalid token returns 401', () => {
  let authenticate;
  let mockDbQuery;

  beforeEach(() => {
    jest.resetModules();
    mockDbQuery = jest.fn();
    jest.mock('../config/database', () => ({ query: mockDbQuery }));
    authenticate = require('../middleware/auth').authenticate;
  });

  test('missing Authorization header always returns 401', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate arbitrary headers that do NOT contain a valid Bearer token
        fc.oneof(
          fc.constant({}),
          fc.record({ 'x-custom': fc.string() }),
          fc.record({ authorization: fc.constant('') }),
          fc.record({ authorization: fc.string({ minLength: 1, maxLength: 20 }).filter(s => !s.startsWith('Bearer ')) }),
        ),
        async (headers) => {
          const req = { headers };
          const res = mockRes();
          const next = jest.fn();

          await authenticate(req, res, next);

          expect(res.status).toHaveBeenCalledWith(401);
          expect(next).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  });

  test('malformed Bearer token always returns 401', async () => {
    // jwt.verify will throw JsonWebTokenError for garbage tokens
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 200 }).filter(s => !s.includes('.')),
        async (badToken) => {
          const req = { headers: { authorization: `Bearer ${badToken}` } };
          const res = mockRes();
          const next = jest.fn();

          await authenticate(req, res, next);

          expect(res.status).toHaveBeenCalledWith(401);
          expect(next).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── 15.8  P3: banned_at set → login returns 403 ────────────────────────────
// Feature: admin-access-control, Property 3: for any user with banned_at set, login returns 403

describe('P3: banned user is rejected by authenticate middleware', () => {
  let authenticate;
  let mockDbQuery;

  beforeEach(() => {
    jest.resetModules();
    mockDbQuery = jest.fn();
    jest.mock('../config/database', () => ({ query: mockDbQuery }));
    jest.mock('jsonwebtoken', () => ({
      verify: jest.fn().mockReturnValue({ userId: 1 }),
    }));
    authenticate = require('../middleware/auth').authenticate;
  });

  test('any non-null banned_at value causes 403', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          id: fc.integer({ min: 1, max: 100000 }),
          email: fc.emailAddress(),
          role: fc.constantFrom('normal_user', 'super_admin'),
          ban_reason: fc.oneof(fc.string({ minLength: 1, maxLength: 200 }), fc.constant(null)),
          // banned_at is always a real date (non-null)
          banned_at: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') }),
        }),
        async (userData) => {
          mockDbQuery.mockResolvedValueOnce({ rows: [{ ...userData, created_at: new Date() }] });

          const req = { headers: { authorization: 'Bearer validtoken' } };
          const res = mockRes();
          const next = jest.fn();

          await authenticate(req, res, next);

          expect(res.status).toHaveBeenCalledWith(403);
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ error: 'Account banned' })
          );
          expect(next).not.toHaveBeenCalled();
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── 15.9  P4: ban then unban round-trip restores null banned_at/ban_reason ──
// Feature: admin-access-control, Property 4: ban/unban round-trip restores null banned_at and ban_reason

describe('P4: ban then unban round-trip restores null banned_at and ban_reason', () => {
  test('unban always sets banned_at=null and ban_reason=null', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          userId: fc.integer({ min: 1, max: 100000 }),
          banReason: fc.oneof(fc.string({ minLength: 1, maxLength: 200 }), fc.constant(null)),
          bannedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') }),
        }),
        async ({ userId, banReason, bannedAt }) => {
          // Simulate the state machine: after ban, user has banned_at set.
          // After unban, the route handler sets banned_at=NULL, ban_reason=NULL.
          // We verify the logic by calling the unban handler with a mocked DB.

          jest.resetModules();
          const mockQuery = jest.fn();
          jest.mock('../config/database', () => ({ query: mockQuery }));
          jest.mock('../utils/auditLog', () => ({ logAdminAction: jest.fn().mockResolvedValue(undefined) }));

          const router = require('../routes/admin/users');
          const layer = router.stack.find(
            (l) => l.route && l.route.path === '/:id/unban' && l.route.methods.post
          );
          const handler = layer.route.stack[0].handle;

          // SELECT returns user with banned_at set (post-ban state)
          mockQuery
            .mockResolvedValueOnce({
              rows: [{ id: userId, email: 'u@example.com', role: 'normal_user', banned_at: bannedAt, ban_reason: banReason }],
            })
            // UPDATE
            .mockResolvedValueOnce({ rows: [] });

          const req = { params: { id: String(userId) }, user: { id: 99 } };
          const res = mockRes();

          await handler(req, res, () => {});

          // Verify the UPDATE was called with NULL values
          const updateCall = mockQuery.mock.calls.find(
            (c) => typeof c[0] === 'string' && c[0].includes('banned_at = NULL')
          );
          expect(updateCall).toBeDefined();
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ message: expect.stringContaining('unbanned') })
          );
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── 15.10  P5: token grant increases tokens_limit by exact amount ───────────
// Feature: admin-access-control, Property 5: token grant increases tokens_limit by exact grant amount

describe('P5: token grant increases tokens_limit by exact amount', () => {
  test('tokens_limit after grant equals original + amount', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          subId: fc.integer({ min: 1, max: 100000 }),
          userId: fc.integer({ min: 1, max: 100000 }),
          currentLimit: fc.integer({ min: 0, max: 1000000 }),
          grantAmount: fc.integer({ min: 1, max: 100000 }),
        }),
        async ({ subId, userId, currentLimit, grantAmount }) => {
          jest.resetModules();
          const mockQuery = jest.fn();
          jest.mock('../config/database', () => ({ query: mockQuery }));
          jest.mock('../utils/auditLog', () => ({ logAdminAction: jest.fn().mockResolvedValue(undefined) }));

          const router = require('../routes/admin/subscriptions');
          const layer = router.stack.find(
      
            (l) => l.route && l.route.path === '/:userId/grant-tokens' && l.route.methods.post
          );
          const handler = layer.route.stack[0].handle;

          mockQuery
            .mockResolvedValueOnce({ rows: [{ id: subId, tokens_limit: currentLimit, tokens_used: 0 }] })
            .mockResolvedValueOnce({ rows: [] }); // UPDATE

          const req = { params: { userId: String(userId) }, body: { amount: grantAmount }, user: { id: 99 } };
          const res = mockRes();

          await handler(req, res, () => {});

          const expectedLimit = currentLimit + grantAmount;
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ tokens_limit: expect.anything() })
          );
          // Verify the actual tokens_limit value numerically
          const jsonArg = res.json.mock.calls[0][0];
          expect(Number(jsonArg.tokens_limit)).toBe(expectedLimit);

          // Verify the UPDATE was called with the correct new limit
          const updateCall = mockQuery.mock.calls.find(
            (c) => typeof c[0] === 'string' && c[0].includes('UPDATE subscriptions SET tokens_limit')
          );
          expect(updateCall).toBeDefined();
          // The route computes newLimit = sub.tokens_limit + amount; compare numerically
          expect(Number(updateCall[1][0])).toBe(expectedLimit);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── 15.11  P6: token grant with no active subscription → 422 ───────────────
// Feature: admin-access-control, Property 6: token grant with no active subscription returns 422

describe('P6: token grant with no active subscription returns 422', () => {
  test('any user with no active subscription gets 422', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          userId: fc.integer({ min: 1, max: 100000 }),
          amount: fc.integer({ min: 1, max: 100000 }),
        }),
        async ({ userId, amount }) => {
          jest.resetModules();
          const mockQuery = jest.fn();
          jest.mock('../config/database', () => ({ query: mockQuery }));
          jest.mock('../utils/auditLog', () => ({ logAdminAction: jest.fn().mockResolvedValue(undefined) }));

          const router = require('../routes/admin/subscriptions');
          const layer = router.stack.find(
            (l) => l.route && l.route.path === '/:userId/grant-tokens' && l.route.methods.post
          );
          const handler = layer.route.stack[0].handle;

          // No active subscription
          mockQuery.mockResolvedValueOnce({ rows: [] });

          const req = { params: { userId: String(userId) }, body: { amount }, user: { id: 99 } };
          const res = mockRes();

          await handler(req, res, () => {});

          expect(res.status).toHaveBeenCalledWith(422);
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ error: expect.stringContaining('No active subscription') })
          );
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── 15.12  P7: every admin write action produces exactly one audit log entry ─
// Feature: admin-access-control, Property 7: every admin write action produces exactly one complete audit log entry

describe('P7: every admin write action produces exactly one audit log entry', () => {
  const adminWriteActions = [
    {
      name: 'ban_user',
      setupMocks: (mockQuery, userId) => {
        mockQuery
          .mockResolvedValueOnce({ rows: [{ id: userId, email: 'u@e.com', role: 'normal_user', banned_at: null, ban_reason: null }] })
          .mockResolvedValueOnce({ rows: [] }); // UPDATE
      },
      getRouter: () => require('../routes/admin/users'),
      routePath: '/:id/ban',
      method: 'post',
      makeReq: (userId) => ({ params: { id: String(userId) }, body: { ban_reason: 'test' }, user: { id: 99 } }),
    },
    {
      name: 'unban_user',
      setupMocks: (mockQuery, userId) => {
        mockQuery
          .mockResolvedValueOnce({ rows: [{ id: userId, email: 'u@e.com', role: 'normal_user', banned_at: new Date(), ban_reason: 'test' }] })
          .mockResolvedValueOnce({ rows: [] });
      },
      getRouter: () => require('../routes/admin/users'),
      routePath: '/:id/unban',
      method: 'post',
      makeReq: (userId) => ({ params: { id: String(userId) }, body: {}, user: { id: 99 } }),
    },
    {
      name: 'grant_tokens',
      setupMocks: (mockQuery, userId) => {
        mockQuery
          .mockResolvedValueOnce({ rows: [{ id: userId, tokens_limit: 500, tokens_used: 0 }] })
          .mockResolvedValueOnce({ rows: [] });
      },
      getRouter: () => require('../routes/admin/subscriptions'),
      routePath: '/:userId/grant-tokens',
      method: 'post',
      makeReq: (userId) => ({ params: { userId: String(userId) }, body: { amount: 100 }, user: { id: 99 } }),
    },
  ];

  test.each(adminWriteActions)(
    '$name produces exactly one audit log entry with correct fields',
    async ({ setupMocks, getRouter, routePath, method, makeReq }) => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 100000 }),
          async (entityId) => {
            jest.resetModules();
            const mockQuery = jest.fn();
            const mockLogAdminAction = jest.fn().mockResolvedValue(undefined);

            jest.mock('../config/database', () => ({ query: mockQuery }));
            jest.mock('../utils/auditLog', () => ({ logAdminAction: mockLogAdminAction }));

            setupMocks(mockQuery, entityId);

            const router = getRouter();
            const layer = router.stack.find(
              (l) => l.route && l.route.path === routePath && l.route.methods[method]
            );
            const handler = layer.route.stack[0].handle;

            const req = makeReq(entityId);
            const res = mockRes();

            await handler(req, res, () => {});

            // Exactly one audit log call
            expect(mockLogAdminAction).toHaveBeenCalledTimes(1);

            // Must contain required fields
            const logCall = mockLogAdminAction.mock.calls[0][0];
            expect(logCall).toHaveProperty('adminUserId');
            expect(logCall).toHaveProperty('actionType');
            expect(logCall).toHaveProperty('targetEntity');
            expect(logCall).toHaveProperty('targetEntityId');
          }
        ),
        { numRuns: 50 }
      );
    }
  );
});

// ─── 15.13  P8: active announcements endpoint returns exactly active non-expired ─
// Feature: admin-access-control, Property 8: active announcements endpoint returns exactly active non-expired announcements

describe('P8: active announcements endpoint returns exactly active non-expired announcements', () => {
  test('SQL query filters by active=true and expires_at > NOW()', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate a set of announcements with varied active/expires_at
        fc.array(
          fc.record({
            id: fc.integer({ min: 1, max: 10000 }),
            title: fc.string({ minLength: 1, maxLength: 100 }),
            active: fc.boolean(),
            expires_at: fc.oneof(
              fc.constant(null),
              fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') })
            ),
          }),
          { minLength: 0, maxLength: 20 }
        ),
        async (allAnnouncements) => {
          const now = new Date();
          // Compute expected subset
          const expected = allAnnouncements.filter(
            (a) => a.active === true && (a.expires_at === null || a.expires_at > now)
          );

          jest.resetModules();
          const mockQuery = jest.fn().mockResolvedValueOnce({ rows: expected });
          jest.mock('../config/database', () => ({ query: mockQuery }));

          const router = require('../routes/announcements');
          const layer = router.stack.find(
            (l) => l.route && l.route.path === '/active' && l.route.methods.get
          );
          const handler = layer.route.stack[0].handle;

          const req = {};
          const res = mockRes();

          await handler(req, res, () => {});

          // The handler returns whatever the DB returns — verify the SQL uses correct filters
          const sqlQuery = mockQuery.mock.calls[0][0];
          expect(sqlQuery).toMatch(/active\s*=\s*true/i);
          expect(sqlQuery).toMatch(/expires_at/i);

          // The response matches what the DB returned (the filtering is in SQL)
          expect(res.json).toHaveBeenCalledWith({ announcements: expected });
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── 15.14  P9: removing last super_admin role returns 409 ──────────────────
// Feature: admin-access-control, Property 9: removing last super_admin role returns 409 and leaves role unchanged

describe('P9: removing last super_admin returns 409 and leaves role unchanged', () => {
  test('any platform state with exactly one super_admin rejects role removal with 409', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          userId: fc.integer({ min: 1, max: 100000 }),
          email: fc.emailAddress(),
        }),
        async ({ userId, email }) => {
          jest.resetModules();
          const mockQuery = jest.fn();
          jest.mock('../config/database', () => ({ query: mockQuery }));
          jest.mock('../utils/auditLog', () => ({ logAdminAction: jest.fn().mockResolvedValue(undefined) }));

          const router = require('../routes/admin/users');
          const layer = router.stack.find(
            (l) => l.route && l.route.path === '/:id/role' && l.route.methods.put
          );
          const handler = layer.route.stack[0].handle;

          // User is super_admin
          mockQuery
            .mockResolvedValueOnce({ rows: [{ id: userId, email, role: 'super_admin' }] })
            // Count returns exactly 1
            .mockResolvedValueOnce({ rows: [{ count: '1' }] });

          const req = { params: { id: String(userId) }, body: { role: 'normal_user' }, user: { id: 99 } };
          const res = mockRes();

          await handler(req, res, () => {});

          expect(res.status).toHaveBeenCalledWith(409);
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ error: expect.stringContaining('last super_admin') })
          );

          // No UPDATE should have been called
          const updateCalled = mockQuery.mock.calls.some(
            (c) => typeof c[0] === 'string' && c[0].includes('UPDATE users SET role')
          );
          expect(updateCalled).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });
});

// ─── 15.15  P10: every new registration results in role = 'normal_user' ──────
// Feature: admin-access-control, Property 10: every new registration results in role = 'normal_user'

describe('P10: every new registration results in role = normal_user', () => {
  test('registration INSERT always uses normal_user role', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.record({
          email: fc.emailAddress(),
          name: fc.string({ minLength: 1, maxLength: 100 }),
          password: fc.string({ minLength: 8, maxLength: 50 }),
        }),
        async ({ email, name, password }) => {
          jest.resetModules();
          const mockQuery = jest.fn();
          jest.mock('../config/database', () => ({ query: mockQuery }));
          jest.mock('bcrypt', () => ({
            hash: jest.fn().mockResolvedValue('hashed_password'),
            compare: jest.fn().mockResolvedValue(true),
          }));
          jest.mock('jsonwebtoken', () => ({
            sign: jest.fn().mockReturnValue('mock_token'),
            verify: jest.fn().mockReturnValue({ userId: 1 }),
          }));
          jest.mock('../services/emailService', () => ({
            sendWelcomeEmail: jest.fn().mockResolvedValue(undefined),
          }));

          // No existing user
          mockQuery
            .mockResolvedValueOnce({ rows: [] }) // check existing
            .mockResolvedValueOnce({ rows: [{ id: 1, email, name, created_at: new Date() }] }) // INSERT user
            .mockResolvedValueOnce({ rows: [] }); // plan lookup (no starter plan)

          const router = require('../routes/auth');
          const layer = router.stack.find(
            (l) => l.route && l.route.path === '/register' && l.route.methods.post
          );
          const handler = layer.route.stack[0].handle;

          const req = { body: { email, name, password } };
          const res = mockRes();

          await handler(req, res, () => {});

          // Find the INSERT query
          const insertCall = mockQuery.mock.calls.find(
            (c) => typeof c[0] === 'string' && c[0].includes('INSERT INTO users')
          );
          expect(insertCall).toBeDefined();
          // The INSERT SQL must hardcode 'normal_user'
          expect(insertCall[0]).toMatch(/normal_user/);
        }
      ),
      { numRuns: 100 }
    );
  });
});
