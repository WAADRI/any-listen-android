import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { STATE_VERSION, createStateStore } from '../lib/state.mjs'

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'al-relay-state-'))
  t.after(() => { rmSync(dir, { recursive: true, force: true }) })
  return dir
}

test('保存后能读回 token / serverId / serverUrl', (t) => {
  const file = join(tempDir(t), 'state.json')
  const store = createStateStore(file)
  store.save({ token: 'jwt-token', serverId: 'sid-1', serverUrl: 'http://127.0.0.1:8080' })

  const raw = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(raw.version, STATE_VERSION)
  assert.equal(raw.token, 'jwt-token')
  assert.equal(raw.serverId, 'sid-1')
  assert.equal(raw.serverUrl, 'http://127.0.0.1:8080')
  assert.equal(raw.password, undefined, '绝不能把密码写进状态文件')

  const loaded = createStateStore(file).load()
  assert.deepEqual(
    { token: loaded.token, serverId: loaded.serverId, serverUrl: loaded.serverUrl },
    { token: 'jwt-token', serverId: 'sid-1', serverUrl: 'http://127.0.0.1:8080' },
  )
})

test('重复保存会覆盖旧状态', (t) => {
  const file = join(tempDir(t), 'state.json')
  const store = createStateStore(file)
  store.save({ token: 'old', serverUrl: 'http://a' })
  store.save({ token: 'new', serverId: 'sid-2', serverUrl: 'http://b' })
  assert.equal(store.load().token, 'new')
  assert.equal(store.load().serverUrl, 'http://b')
})

test('状态文件权限为 0600（POSIX）', { skip: process.platform === 'win32' }, (t) => {
  const file = join(tempDir(t), 'state.json')
  createStateStore(file).save({ token: 'tok' })
  const mode = statSync(file).mode & 0o777
  assert.equal(mode, 0o600)
})

test('文件损坏时 load 返回 null，不抛错', (t) => {
  const file = join(tempDir(t), 'state.json')
  writeFileSync(file, '{ not json', 'utf8')
  const warnings = []
  const store = createStateStore(file, { logger: { warn: (msg) => warnings.push(msg) } })
  assert.equal(store.load(), null)
  assert.equal(warnings.length, 1)
})

test('缺少 token 的历史/空文件按未保存处理', (t) => {
  const file = join(tempDir(t), 'state.json')
  writeFileSync(file, JSON.stringify({ serverId: 'sid' }), 'utf8')
  assert.equal(createStateStore(file).load(), null)
})

test('空路径表示禁用持久化', () => {
  assert.equal(createStateStore(''), null)
  assert.equal(createStateStore(null), null)
})
