import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'

export interface UploadServiceConfig {
  /** Where temp files + sidecar metadata live until promotion or expiry */
  tmpDir: string
  /** Root of permanent storage; promoted keys are relative to it */
  permanentDir: string
  /** Temp lifetime — an un-promoted upload always expires (§11.4) */
  ttlMs: number
  /** Millisecond clock. Production uses Date.now; tests inject a frozen one. */
  now?: () => number
}

export interface TempUploadInfo {
  token: string
  name: string
  mime: string
  size: number
  userId?: string | number
  expiresAt: number
  /** Absolute path of the temp file */
  path: string
}

export interface StoredUpload {
  token: string
  name: string
  size: number
  mime: string
}

/**
 * Upload-first, reference-inform, promote-on-save (§11.2). Ownership and
 * expiry are tracked in sidecar JSON files next to the temp payloads — no
 * database table, so the library needs no migration to ship.
 */
export class UploadService {
  private now = () => (this.config.now ?? Date.now)()

  constructor(private config: UploadServiceConfig) {}

  isTempToken(value: string): boolean {
    return value.startsWith('upl_')
  }

  /** Register an already-received file (moves it into the temp area). */
  async store(
    sourcePath: string,
    meta: { name: string; mime: string; size: number; userId?: string | number }
  ): Promise<StoredUpload> {
    const token = `upl_${randomUUID().replaceAll('-', '')}`
    await mkdir(this.config.tmpDir, { recursive: true })

    const target = this.tempPath(token)
    await rename(sourcePath, target)

    const info: TempUploadInfo = {
      token,
      name: meta.name,
      mime: meta.mime,
      size: meta.size,
      userId: meta.userId,
      expiresAt: this.now() + this.config.ttlMs,
      path: target,
    }
    await writeFile(this.metaPath(token), JSON.stringify(info))

    return { token, name: meta.name, size: meta.size, mime: meta.mime }
  }

  async info(token: string): Promise<TempUploadInfo | null> {
    try {
      const raw = await readFile(this.metaPath(token), 'utf-8')
      return JSON.parse(raw) as TempUploadInfo
    } catch {
      return null
    }
  }

  /**
   * Token in → permanent key out; existing permanent keys pass through.
   * Verifies the destination actually exists and throws loudly otherwise —
   * a silent temp→permanent failure is §11's lesson 2.
   */
  async promote(value: string, options: { dir: string }): Promise<string> {
    if (!this.isTempToken(value)) return value

    const info = await this.info(value)
    if (!info) {
      throw new Error(
        `Dashkit uploads: temp token "${value}" is unknown or expired — cannot promote`
      )
    }

    const extension = extname(info.name)
    const key = join(options.dir, `${randomUUID().replaceAll('-', '')}${extension}`)
    const destination = join(this.config.permanentDir, key)

    await mkdir(dirname(destination), { recursive: true })
    await rename(info.path, destination)

    const verification = await stat(destination).catch(() => null)
    if (!verification || verification.size !== info.size) {
      throw new Error(`Dashkit uploads: promotion of "${value}" to "${key}" failed verification`)
    }

    await rm(this.metaPath(value), { force: true })
    return key
  }

  /** Delete a permanent file by its key (explicit replace/remove — never GC) */
  async remove(key: string): Promise<void> {
    if (this.isTempToken(key)) return
    await rm(join(this.config.permanentDir, key), { force: true })
  }

  /** Cancellation needs no cleanup code: expired temp files are swept here. */
  async pruneExpired(): Promise<number> {
    let pruned = 0
    const entries = await readdir(this.config.tmpDir).catch(() => [] as string[])

    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue
      const token = entry.slice(0, -'.json'.length)
      const info = await this.info(token)
      if (!info || info.expiresAt > this.now()) continue

      await rm(info.path, { force: true })
      await rm(this.metaPath(token), { force: true })
      pruned += 1
    }

    return pruned
  }

  absolutePathFor(key: string): string {
    return join(this.config.permanentDir, key)
  }

  private tempPath(token: string): string {
    return join(this.config.tmpDir, token)
  }

  private metaPath(token: string): string {
    return join(this.config.tmpDir, `${token}.json`)
  }
}
