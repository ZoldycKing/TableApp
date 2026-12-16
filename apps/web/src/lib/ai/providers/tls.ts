import { readFileSync, existsSync } from 'node:fs'
import https from 'node:https'
import path from 'node:path'
import tls from 'node:tls'
import { fileURLToPath } from 'node:url'

/**
 * TLS для GigaChat: корневой сертификат НУЦ Минцифры.
 *
 * Без него OAuth и chat к api.giga.chat / ngw.devices.sberbank.ru падают
 * на проверке цепочки. Путь можно переопределить через GIGACHAT_CA_BUNDLE;
 * иначе берём вшитый PEM рядом с модулем certs/.
 */

let cachedAgent: https.Agent | null = null
let cachedCa: string | null = null

function bundledCaPath(): string {
  const here = path.dirname(fileURLToPath(import.meta.url))
  return path.resolve(here, '../certs/russian-trusted-root-ca.pem')
}

export function gigachatCaPem(): string {
  if (cachedCa) return cachedCa
  const override = process.env.GIGACHAT_CA_BUNDLE?.trim()
  const file = override && existsSync(override) ? override : bundledCaPath()
  cachedCa = readFileSync(file, 'utf8')
  return cachedCa
}

/** HTTPS-агент с системными корнями + НУЦ Минцифры. */
export function gigachatHttpsAgent(): https.Agent {
  if (cachedAgent) return cachedAgent
  const extra = gigachatCaPem()
  cachedAgent = new https.Agent({
    ca: [...tls.rootCertificates, extra],
    keepAlive: true,
  })
  return cachedAgent
}

/** Сброс кэша — только для тестов. */
export function resetGigachatTlsForTests(): void {
  cachedAgent?.destroy()
  cachedAgent = null
  cachedCa = null
}

export type HttpsJsonResult = {
  status: number
  body: string
}

/** POST/GET JSON через агент с российским CA. */
export function gigachatHttpsJson(
  url: string,
  init: {
    method?: string
    headers?: Record<string, string>
    body?: string
  },
): Promise<HttpsJsonResult> {
  const agent = gigachatHttpsAgent()
  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: init.method ?? 'GET',
        headers: init.headers,
        agent,
      },
      (response) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk: Buffer) => chunks.push(chunk))
        response.on('end', () => {
          resolve({
            status: response.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        })
      },
    )
    request.on('error', reject)
    if (init.body) request.write(init.body)
    request.end()
  })
}
