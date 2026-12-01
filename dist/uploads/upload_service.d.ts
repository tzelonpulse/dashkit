export interface UploadServiceConfig {
    /** Where temp files + sidecar metadata live until promotion or expiry */
    tmpDir: string;
    /** Root of permanent storage; promoted keys are relative to it */
    permanentDir: string;
    /** Temp lifetime — an un-promoted upload always expires (§11.4) */
    ttlMs: number;
    /** Millisecond clock. Production uses Date.now; tests inject a frozen one. */
    now?: () => number;
}
export interface TempUploadInfo {
    token: string;
    name: string;
    mime: string;
    size: number;
    userId?: string | number;
    expiresAt: number;
    /** Absolute path of the temp file */
    path: string;
}
export interface StoredUpload {
    token: string;
    name: string;
    size: number;
    mime: string;
}
/**
 * Upload-first, reference-inform, promote-on-save (§11.2). Ownership and
 * expiry are tracked in sidecar JSON files next to the temp payloads — no
 * database table, so the library needs no migration to ship.
 */
export declare class UploadService {
    private config;
    private now;
    constructor(config: UploadServiceConfig);
    isTempToken(value: string): boolean;
    /** Register an already-received file (moves it into the temp area). */
    store(sourcePath: string, meta: {
        name: string;
        mime: string;
        size: number;
        userId?: string | number;
    }): Promise<StoredUpload>;
    info(token: string): Promise<TempUploadInfo | null>;
    /**
     * Token in → permanent key out; existing permanent keys pass through.
     * Verifies the destination actually exists and throws loudly otherwise —
     * a silent temp→permanent failure is §11's lesson 2.
     */
    promote(value: string, options: {
        dir: string;
    }): Promise<string>;
    /** Delete a permanent file by its key (explicit replace/remove — never GC) */
    remove(key: string): Promise<void>;
    /** Cancellation needs no cleanup code: expired temp files are swept here. */
    pruneExpired(): Promise<number>;
    absolutePathFor(key: string): string;
    private tempPath;
    private metaPath;
}
