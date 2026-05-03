// ============================================================
//  VakilConnect API Test Script
//  Run: node test-api.js  (while server is running on :4000)
// ============================================================

const BASE = 'http://localhost:4000';
let passed = 0, failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log('  \x1b[32m✓\x1b[0m ' + name);
    passed++;
  } catch (err) {
    console.log('  \x1b[31m✗\x1b[0m ' + name + ' — ' + err.message);
    failed++;
  }
}

async function req(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text();
  if (!r.ok) throw new Error(`${r.status}: ${JSON.stringify(data)}`);
  return data;
}

function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function run() {
  console.log('\n  VakilConnect API Test Suite\n  =============================\n');

  let token;

  await test('Health check', async () => {
    const r = await req('GET', '/api/health');
    assert(r.status === 'healthy', 'Health should be healthy');
  });

  await test('List advocates returns 12', async () => {
    const r = await req('GET', '/api/advocates?sort=rating');
    assert(r.total === 12, `Expected 12 advocates, got ${r.total}`);
    assert(r.advocates[0].rating === 4.9, 'Top-rated should be 4.9');
  });

  await test('Filter by city (Delhi)', async () => {
    const r = await req('GET', '/api/advocates?city=Delhi');
    assert(r.advocates.every(a => a.city === 'Delhi'), 'All should be Delhi');
  });

  await test('Filter by specialization', async () => {
    const r = await req('GET', '/api/advocates?specialization=Court%20Marriage');
    assert(r.total >= 2, 'Should find at least 2 Court Marriage advocates');
  });

  await test('Search by name', async () => {
    const r = await req('GET', '/api/advocates?search=Priya');
    assert(r.advocates.some(a => a.full_name.includes('Priya')), 'Should find Priya');
  });

  await test('Sort by price low-to-high', async () => {
    const r = await req('GET', '/api/advocates?sort=price-low');
    const fees = r.advocates.map(a => a.starting_fee);
    assert(fees[0] <= fees[fees.length - 1], 'Prices should be ascending');
  });

  await test('AI recommendation', async () => {
    const r = await req('GET', '/api/advocates/recommend/ai?case_type=Court%20Marriage&city=Delhi');
    assert(r.recommendations.length > 0, 'Should return recommendations');
    assert(r.recommendations[0].match_score > 0, 'Should have match score');
  });

  await test('Get single advocate', async () => {
    const r = await req('GET', '/api/advocates/1');
    assert(r.advocate.id === 1, 'Should fetch advocate 1');
  });

  await test('OTP send returns debug OTP', async () => {
    const r = await req('POST', '/api/auth/send-otp', { identifier: 'testuser@demo.in' });
    assert(r.debug_otp && r.debug_otp.length === 6, 'Should return 6-digit OTP');
  });

  await test('OTP verify returns JWT', async () => {
    const r = await req('POST', '/api/auth/verify-otp', {
      identifier: 'testuser@demo.in', otp: '123456', full_name: 'Test User'
    });
    assert(r.token, 'Should return JWT token');
    assert(r.user.email === 'testuser@demo.in', 'Email should match');
    token = r.token;
  });

  await test('JWT authenticated /me endpoint', async () => {
    const r = await req('GET', '/api/auth/me', null, token);
    assert(r.user.email === 'testuser@demo.in', 'Should return logged-in user');
  });

  await test('Reject unauthenticated request', async () => {
    try {
      await req('GET', '/api/auth/me');
      throw new Error('Should have failed');
    } catch (e) {
      assert(e.message.includes('401'), 'Should return 401');
    }
  });

  await test('Create new case', async () => {
    const r = await req('POST', '/api/cases', {
      case_type: 'Court Marriage',
      title: 'Test case via API',
      description: 'Need help with registration',
      city: 'Delhi',
      budget_min: 5000,
      budget_max: 15000,
      urgency: 'normal'
    }, token);
    assert(r.success, 'Should create case');
    assert(r.case.case_number.startsWith('VC-'), 'Case number should start with VC-');
  });

  await test('Get my cases', async () => {
    const r = await req('GET', '/api/cases/mine', null, token);
    assert(Array.isArray(r.cases), 'Should return cases array');
    assert(r.cases.length >= 1, 'Should have at least 1 case');
  });

  await test('Admin metrics', async () => {
    const r = await req('GET', '/api/admin/metrics');
    assert(typeof r.metrics.escrow_held === 'number', 'Should have numeric escrow');
    assert(r.metrics.pending_verifications === 5, 'Should have 5 pending');
  });

  await test('Admin revenue chart data', async () => {
    const r = await req('GET', '/api/admin/revenue');
    assert(r.data.length === 7, 'Should have 7 days of data');
  });

  await test('Admin verifications queue', async () => {
    const r = await req('GET', '/api/admin/verifications');
    assert(r.pending.length === 5, 'Should have 5 pending verifications');
  });

  await test('Admin approve advocate', async () => {
    const r = await req('POST', '/api/admin/verifications/13/approve');
    assert(r.success, 'Should approve');
    const v = await req('GET', '/api/admin/verifications');
    assert(v.pending.length === 4, 'Should now have 4 pending');
  });

  await test('Admin disputes', async () => {
    const r = await req('GET', '/api/admin/disputes');
    assert(Array.isArray(r.disputes), 'Should return disputes array');
  });

  await test('Admin subscriptions', async () => {
    const r = await req('GET', '/api/admin/subscriptions');
    assert(r.subscriptions.length === 4, 'Should have 4 subscriptions');
  });

  await test('Escrow summary', async () => {
    const r = await req('GET', '/api/escrow/summary', null, token);
    assert('in_escrow' in r.summary, 'Should return summary');
  });

  await test('Escrow mock order', async () => {
    const r = await req('POST', '/api/escrow/order', { milestone_id: 3 }, token);
    assert(r.order_id.startsWith('order_mock_'), 'Should return mock order');
  });

  console.log('\n  =============================');
  console.log(`  Passed: ${passed}  |  Failed: ${failed}`);
  console.log('  =============================\n');
  process.exit(failed ? 1 : 0);
}

run().catch(err => { console.error('Fatal:', err); process.exit(1); });
