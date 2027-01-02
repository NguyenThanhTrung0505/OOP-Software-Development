// Read-only integration checks against an actual Gateway. No accounts or secrets required.
import assert from 'node:assert/strict'

const base = (process.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1').replace(/\/+$/, '')
const origin = process.env.WEB_ORIGIN || 'http://localhost:5173'
const list = (s) =>
  (s || '')
    .toLowerCase()
    .split(',')
    .map((part) => part.trim())
const call = (path, options) =>
  fetch(base + path, { ...options, signal: AbortSignal.timeout(10000), redirect: 'error' })
function checkOrigin(response) {
  const allowed = response.headers.get('access-control-allow-origin')
  assert.ok(allowed === origin || allowed === '*', 'Origin Web không được phép')
  return allowed
}
async function preflight(path, method, headers) {
  const res = await call(path, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': method,
      'Access-Control-Request-Headers': headers.join(', '),
    },
  })
  assert.ok(res.ok, 'Preflight HTTP ' + res.status)
  const allowed = checkOrigin(res)
  const methods = list(res.headers.get('access-control-allow-methods'))
  const names = list(res.headers.get('access-control-allow-headers'))
  assert.ok(methods.includes(method.toLowerCase()) || methods.includes('*'), method)
  for (const header of headers) {
    // Browsers require an explicit Authorization entry even with wildcard headers.
    assert.ok(names.includes(header) || (header !== 'authorization' && names.includes('*')), header)
  }
  console.log('OPTIONS', method, path, res.status, 'origin', allowed)
}
await preflight('/auth/login', 'POST', ['content-type'])
await preflight('/game/state', 'GET', ['authorization'])
await preflight('/game/progress', 'PUT', ['authorization', 'content-type', 'idempotency-key'])
for (const path of ['/auth/me', '/game/state']) {
  const res = await call(path, { headers: { Origin: origin } })
  checkOrigin(res)
  assert.equal(res.status, 401, path + ' phải từ chối yêu cầu thiếu JWT')
  console.log('GET', path, '401 (thiếu JWT)')
}
console.log('Đã kiểm tra CORS và yêu cầu đăng nhập. OPTIONS chưa xác nhận Core hỗ trợ lưu.')
