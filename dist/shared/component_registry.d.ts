export type RegistryKind = 'field' | 'column' | 'entry';
/**
 * One map per kind. The same component registered again is a no-op so a
 * startup module can be evaluated twice. A different component under the
 * same name is a mistake and throws.
 */
export declare function registerComponents(kind: RegistryKind, components: Record<string, object> | undefined): void;
export declare function resolveComponent(kind: RegistryKind, name: string): object | undefined;
