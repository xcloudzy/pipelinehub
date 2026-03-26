'use strict';

/**
 * Unit tests for admin-access-control feature
 * Tasks: 15.1 – 15.5
 */

// ─── Helpers ────────────────────────────────────────────────────────────────

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

// ─── 15.1  requireAdmin middleware ──────────────────────────────────────────

describe('requireAdmin middleware', () => {
  let requireAdmin;

  beforeEach(() => {
    jest.resetModules();
    // requireAdmin has no DB dependency — import directly
    requireAdmin = require('../middleware/auth').requireAdmin;
  });

  test('returns 403 for normal_user', () => {
    const req = { user: { role: 'normal_user' } };
    const res = mockRes();
    const next = jest.fn();

    requireAdmin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: 'Admin access required' });
    expect(next).not.toHaveBeenCalled();
  });

  test('calls next() for super_admin', () => {
    const req = { user: { role: 'super_admin' } };
    const res = mockRes();
    const next = jest.fn();

    requireAdmin(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  test('returns 403 when role is missing (undefined)', () => {
    const req = { user: {} };
    const res = mockRes();
    const next = jest.fn();

    requireAdmin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 403 when role is null', () => {
    const req = { user: { role: null } };
    const res = mockRes();
    const next = jest.fn();

    requireAdmin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 403 when req.user is undefined', () => {
    const req = {};
    const res = mockRes();
    const next = jest.fn();

    requireAdmin(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});

// ─── 15.2  authenticate — banned user check ─────────────────────────────────

describe('authenticate middleware — banned user check', () => {
  let authenticate;
  let mockDbQuery;

  beforeEach(() => {
    jest.resetModules();

    mockDbQuery = jest.fn();
    jest.mock('../config/database', () => ({ query: mockDbQuery }));

    // jwt.verify must succeed so we reach the banned check
    jest.mock('jsonwebtoken', () => ({
      verify: jest.fn().mockReturnValue({ userId: 42 }),
    }));

    authenticate = require('../middleware/auth').authenticate;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('returns 403 with ban message when banned_at is set', async () => {
    mockDbQuery.mockResolvedValueOnce({
      rows: [{
        id: 42,
        email: 'banned@example.com',
        name: 'Banned User',
        role: 'normal_user',
        banned_at: new Date('2024-01-01'),
        ban_reason: 'Violation of ToS',
        created_at: new Date(),
      }],
    });

    const req = { headers: { authorization: 'Bearer validtoken' } };
    const res = mockRes();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'Account banned' })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('calls next() when banned_at is null', async () => {
    const user = {
      id: 42,
      email: 'active@example.com',
      name: 'Active User',
      role: 'normal_user',
      banned_at: null,
      ban_reason: null,
      created_at: new Date(),
    };
    mockDbQuery.mockResolvedValueOnce({ rows: [user] });

    const req = { headers: { authorization: 'Bearer validtoken' } };
    const res = mockRes();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
    expect(req.user).toMatchObject({ id: 42, banned_at: null });
  });

  test('returns 401 when no Authorization header', async () => {
    const req = { headers: {} };
    const res = mockRes();
    const next = jest.fn();

    await authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});

// ─── 15.3  Last-super-admin guard in role update route ──────────────────────

describe('PUT /api/admin/users/:id/role — last super_admin guard', () => {
  let router;
  let mockDbQuery;

  beforeEach(() => {
    jest.resetModules();
    mockDbQuery = jest.fn();
    jest.mock('../config/database', () => ({ query: mockDbQuery }));
    jest.mock('../utils/auditLog', () => ({ logAdminAction: jest.fn().mockResolvedValue(undefined) }));
    router = require('../routes/admin/users');
  });

  /**
   * Simulate calling the PUT /:id/role handler directly by finding it on the router stack.
   * We locate the layer whose route path matches '/:id/role' and method is 'put'.
   */
  async function callRoleHandler(req, res) {
    const layer = router.stack.find(
      (l) => l.route && l.route.path === '/:id/role' && l.route.methods.put
    );
    if (!layer) throw new Error('Route handler not found');
    const handler = layer.route.stack[0].handle;
    await handler(req, res, () => {});
  }

  test('returns 409 when trying to remove the last super_admin', async () => {
    // First query: find user (is super_admin)
    mockDbQuery
      .mockResolvedValueOnce({ rows: [{ id: 1, email: 'admin@example.com', role: 'super_admin' }] })
      // Second query: count super_admins → only 1
      .mockResolvedValueOnce({ rows: [{ count: '1' }] });

    const req = { params: { id: '1' }, body: { role: 'normal_user' }, user: { id: 99 } };
    const res = mockRes();

    await callRoleHandler(req, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.stringContaining('last super_admin') })
    );
  });

  test('allows role change when multiple super_admins exist', async () => {
    mockDbQuery
      .mockResolvedValueOnce({ rows: [{ id: 1, email: 'admin@example.com', role: 'super_admin' }] })
      .mockResolvedValueOnce({ rows: [{ count: '2' }] })
      // UPDATE query
      .mockResolvedValueOnce({ rows: [] });

    const req = { params: { id: '1' }, body: { role: 'normal_user' }, user: { id: 99 } };
    const res = mockRes();

    await callRoleHandler(req, res);

    expect(res.status).not.toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('Role updated') })
    );
  });

  test('returns 400 for invalid role value', async () => {
    const req = { params: { id: '1' }, body: { role: 'hacker' }, user: { id: 99 } };
    const res = mockRes();

    await callRoleHandler(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
  });
});

// ─── 15.4  Token grant validation — no active subscription → 422 ────────────

describe('POST /api/admin/subscriptions/:userId/grant-tokens — no active subscription', () => {
  let router;
  let mockDbQuery;

  beforeEach(() => {
    jest.resetModules();
    mockDbQuery = jest.fn();
    jest.mock('../config/database', () => ({ query: mockDbQuery }));
    jest.mock('../utils/auditLog', () => ({ logAdminAction: jest.fn().mockResolvedValue(undefined) }));
    router = require('../routes/admin/subscriptions');
  });

  async function callGrantHandler(req, res) {
    const layer = router.stack.find(
      (l) => l.route && l.route.path === '/:userId/grant-tokens' && l.route.methods.post
    );
    if (!layer) throw new Error('Route handler not found');
    const handler = layer.route.stack[0].handle;
    await handler(req, res, () => {});
  }

  test('returns 422 when user has no active subscription', async () => {
    mockDbQuery.mockResolvedValueOnce({ rows: [] }); // no active subscription

    const req = { params: { userId: '5' }, body: { amount: 100 }, user: { id: 99 } };
    const res = mockRes();

    await callGrantHandler(req, res);

    expect(res.status).toHaveBeenCalledWith(422);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.stringContaining('No active subscription') })
    );
  });

  test('grants tokens when active subscription exists', async () => {
    mockDbQuery
      .mockResolvedValueOnce({ rows: [{ id: 10, tokens_limit: 500, tokens_used: 100 }] })
      .mockResolvedValueOnce({ rows: [] }); // UPDATE

    const req = { params: { userId: '5' }, body: { amount: 200 }, user: { id: 99 } };
    const res = mockRes();

    await callGrantHandler(req, res);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ tokens_limit: 700 })
    );
  });
});

// ─── 15.5  Announcement active/expiry filter logic ──────────────────────────

describe('GET /api/announcements/active — active/expiry filter', () => {
  let router;
  let mockDbQuery;

  beforeEach(() => {
    jest.resetModules();
    mockDbQuery = jest.fn();
    jest.mock('../config/database', () => ({ query: mockDbQuery }));
    router = require('../routes/announcements');
  });

  async function callActiveHandler(req, res) {
    const layer = router.stack.find(
      (l) => l.route && l.route.path === '/active' && l.route.methods.get
    );
    if (!layer) throw new Error('Route handler not found');
    const handler = layer.route.stack[0].handle;
    await handler(req, res, () => {});
  }

  test('returns only active non-expired announcements from DB', async () => {
    const activeAnnouncements = [
      { id: 1, title: 'Hello', active: true, expires_at: null },
      { id: 2, title: 'World', active: true, expires_at: new Date(Date.now() + 86400000) },
    ];
    mockDbQuery.mockResolvedValueOnce({ rows: activeAnnouncements });

    const req = {};
    const res = mockRes();

    await callActiveHandler(req, res);

    expect(res.json).toHaveBeenCalledWith({ announcements: activeAnnouncements });
    // Verify the SQL query uses the correct filter
    const sqlCall = mockDbQuery.mock.calls[0][0];
    expect(sqlCall).toMatch(/active\s*=\s*true/i);
    expect(sqlCall).toMatch(/expires_at/i);
  });

  test('returns empty array when no active announcements', async () => {
    mockDbQuery.mockResolvedValueOnce({ rows: [] });

    const req = {};
    const res = mockRes();

    await callActiveHandler(req, res);

    expect(res.json).toHaveBeenCalledWith({ announcements: [] });
  });

  test('returns 500 on DB error', async () => {
    mockDbQuery.mockRejectedValueOnce(new Error('DB down'));

    const req = {};
    const res = mockRes();

    await callActiveHandler(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
  });
});
