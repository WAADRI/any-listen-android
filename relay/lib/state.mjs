/**
 * 中转的持久化状态：只存「设备凭据」（token）与 serverId。
 *
 * ## 为什么需要它
 *
 * any-listen 的 clientId 是**服务端在每次握手时随机生成**的，客户端无法指定。
 * 中转如果每次重启都重新握手，any-listen 的登录设备列表就会多一条新记录，
 * 旧记录变成一堆再也不会上线的「幽灵设备」。
 *
 * token 本身没有过期时间，并且服务端只校验 token 里的 clientId 是否还在
 * clientInfo 列表里，所以只要把 token 存下来、重启后继续用，设备 ID 就不会变。
 *
 * ## 安全
 *
 * token 等价于一张长期访问凭证（能读写曲库）。状态文件必须以 0600 创建，
 * 和密码同等对待；不要提交到 git，不要放在公开目录。
 *
 * ## 容错
 *
 * 文件不存在、损坏、无权限都只当作「没有保存过」：中转继续走一次新握手，
 * 不会因为状态文件坏了就起不来。
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export const STATE_VERSION = 1

/**
 * @param {string} filePath 状态文件路径；空字符串返回 null（禁用持久化）
 * @param {{ logger?: { warn?: Function, info?: Function } }} [options]
 */
export function createStateStore(filePath, options = {}) {
  if (!filePath) return null
  const log = options.logger ?? {}

  let loaded = null
  let didLoad = false

  const store = {
    filePath,

    /** 读取保存的 token。读不到/损坏都返回 null，不抛错。 */
    load() {
      if (didLoad) return loaded
      didLoad = true

      try {
        if (!existsSync(filePath)) return null
        const raw = readFileSync(filePath, 'utf8')
        const data = JSON.parse(raw)
        if (!data || typeof data.token !== 'string' || !data.token) {
          log.warn?.(`[state] ${filePath} 里没有可用的 token，忽略`)
          return null
        }
        loaded = {
          token: data.token,
          serverId: typeof data.serverId === 'string' ? data.serverId : '',
          serverUrl: typeof data.serverUrl === 'string' ? data.serverUrl : '',
          savedAt: typeof data.savedAt === 'string' ? data.savedAt : '',
        }
        return loaded
      } catch (err) {
        log.warn?.(`[state] 读取 ${filePath} 失败（将重新握手）：${err instanceof Error ? err.message : String(err)}`)
        return null
      }
    },

    /** 原子写入状态；失败抛错，由调用方决定是否只是告警。 */
    save(data) {
      if (!data || typeof data.token !== 'string' || !data.token) {
        throw new Error('拒绝保存空 token')
      }

      const payload = JSON.stringify({
        version: STATE_VERSION,
        token: data.token,
        serverId: data.serverId ?? '',
        serverUrl: data.serverUrl ?? '',
        savedAt: new Date().toISOString(),
      }, null, 2)

      const dir = dirname(filePath)
      if (dir && dir !== '.') mkdirSync(dir, { recursive: true })

      const tmpPath = `${filePath}.${process.pid}.tmp`
      writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: 0o600 })
      try {
        chmodSync(tmpPath, 0o600)
      } catch {
        /* Windows 上 chmod 基本无效，忽略 */
      }
      renameSync(tmpPath, filePath)
      try {
        chmodSync(filePath, 0o600)
      } catch {
        /* ignore */
      }

      loaded = {
        token: data.token,
        serverId: data.serverId ?? '',
        serverUrl: data.serverUrl ?? '',
        savedAt: new Date().toISOString(),
      }
      didLoad = true
      return loaded
    },

    /** 仅供测试/运维：删除状态文件。 */
    clear() {
      try {
        if (existsSync(filePath)) unlinkSync(filePath)
      } catch {
        /* ignore */
      }
      loaded = null
      didLoad = true
    },
  }

  return store
}
