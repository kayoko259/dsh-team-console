import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

// The browser bundle is an IIFE registered with DSH's module loader. Evaluate
// the real factory with a tiny React stub and expose its private request helper
// to this test only; production exports are unchanged.
function loadRequest(overrides = {}) {
  let definition
  const React = {
    Fragment: Symbol('Fragment'),
    createElement() {},
    useCallback(fn) { return fn },
    useEffect() {},
    useRef() {},
    useState() {},
  }
  const context = vm.createContext({
    AbortController,
    URL,
    clearTimeout,
    console,
    fetch: overrides.fetch,
    setTimeout: overrides.setTimeout ?? setTimeout,
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
    },
  })
  const instrumented = source.replace(
    'return { name: BRAND, inject: [\'slots\'], apply }',
    'return { name: BRAND, inject: [\'slots\'], apply, __request: request }',
  )
  assert.notEqual(instrumented, source, '客户端请求测试钩子未匹配：请更新测试加载方式')
  vm.runInContext(instrumented, context, { filename: 'lib/client.js' })
  const plugin = definition.factory(() => React)
  return { request: plugin.__request, context }
}

test('调席使用 POST，携带 JSON 席位与会话 ID，而不是只拼 URL 查询串', async () => {
  const calls = []
  const payload = { ok: true, state: { desiredSeats: 3 } }
  const { request } = loadRequest({
    fetch: async (url, init) => {
      calls.push({ url, init })
      return { ok: true, status: 200, json: async () => payload }
    },
  })
  const result = await request('session/一', 'seats', { seats: 3 })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'api/dsh-team-console/seats')
  assert.equal(calls[0].init.method, 'POST')
  assert.deepEqual({ ...calls[0].init.headers }, { 'Content-Type': 'application/json' })
  assert.equal(calls[0].init.body, JSON.stringify({ seats: 3, sessionId: 'session/一' }))
  assert.equal(calls[0].init.cache, 'no-store')
  assert.equal(calls[0].init.credentials, 'same-origin')
  assert.equal(calls[0].init.signal.aborted, false)
  assert.equal(result, payload)
})

test('读取状态使用 GET，并把编码后的会话放进查询串', async () => {
  const calls = []
  const { request } = loadRequest({
    fetch: async (url, init) => {
      calls.push({ url, init })
      return { ok: true, status: 200, json: async () => ({ ok: true, state: {} }) }
    },
  })
  await request('session/a b', 'state')
  assert.equal(calls[0].url, 'api/dsh-team-console/state?sessionId=session%2Fa%20b')
  assert.equal(calls[0].init.method, 'GET')
  assert.equal(calls[0].init.headers, undefined)
  assert.equal(calls[0].init.body, undefined)
})

test('服务端拒绝调席时显示返回的中文原因，并保留 HTTP 状态与响应体', async () => {
  const payload = { ok: false, error: '席位必须是 1 到 8 的整数。' }
  const { request } = loadRequest({
    fetch: async () => ({ ok: false, status: 409, json: async () => payload }),
  })
  await assert.rejects(
    request('session-1', 'seats', { seats: 99 }),
    (error) => {
      assert.equal(error.message, payload.error)
      assert.equal(error.status, 409)
      assert.equal(error.payload, payload)
      return true
    },
  )
})

test('调席超时提示会说明秒数和重试方式，不泄露 ReferenceError', async () => {
  const fetch = (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => {
      const error = new Error('aborted')
      error.name = 'AbortError'
      reject(error)
    }, { once: true })
  })
  const fakeSetTimeout = (callback, delay) => {
    if (delay === 45000) queueMicrotask(callback)
    return 1
  }
  const { request } = loadRequest({ fetch, setTimeout: fakeSetTimeout })
  await assert.rejects(
    request('session-timeout', 'seats', { seats: 4 }),
    { message: '调整席位超时（45 秒），请点击重试。' },
  )
})
