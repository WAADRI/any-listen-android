/**
 * any-listen token 的只读解析。
 *
 * 握手返回的 token 是 JWT，payload 里有 `clientId`（any-listen 设备列表里的
 * 那个 ID）与 `timestamp`。中转不需要验证签名（token 由上游签发，验证是上游
 * 的事），只需要把 clientId 读出来用于日志和 /healthz，方便确认「设备 ID
 * 确实固定了」。
 */
export function decodeJwtPayload(token) {
  if (typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length < 2) return null
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8')
    const payload = JSON.parse(json)
    return payload && typeof payload === 'object' ? payload : null
  } catch {
    return null
  }
}

/** 从 token 里取 any-listen 的 clientId；取不到返回空串。 */
export function clientIdOf(token) {
  const payload = decodeJwtPayload(token)
  return payload && typeof payload.clientId === 'string' ? payload.clientId : ''
}
