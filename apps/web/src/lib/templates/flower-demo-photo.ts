import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Own chrysanthemum bouquet illustration PNG for demo photo confirm. */
export async function flowerDemoBouquetPng(): Promise<Buffer> {
  const relative = join('public', 'template-media', 'flower', 'bouquet-demo.png')
  return readFile(join(process.cwd(), relative)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
    return readFile(join(process.cwd(), 'apps', 'web', relative))
  })
}
