import type { HttpContext } from '@adonisjs/core/http';
export type WidgetValueFn = (ctx: HttpContext) => number | string | Promise<number | string>;
export type WidgetVisibleFn = (ctx: HttpContext) => boolean | Promise<boolean>;
/**
 * One stat. `kind` is the discriminator so `chart()` and `table()` can join
 * the same dashboard list later. The value closure is app code: Lucid and
 * ApiSource are not imported here.
 */
export declare class StatWidgetDef {
    #private;
    readonly kind: "stat";
    readonly label: string;
    constructor(label: string, value: WidgetValueFn);
    description(text: string): this;
    /** Throws unless `url` is `/`-absolute or `http(s)://`. */
    url(url: string): this;
    /** Stable id. Defaults to the snake_case of the label. */
    key(key: string): this;
    /** When this returns false, or throws, the value closure does not run. */
    visible(fn: WidgetVisibleFn): this;
    /** Milliseconds. The default is {@link DEFAULT_WIDGET_TIMEOUT_MS}. */
    timeout(ms: number): this;
    id(): string;
    descriptionText(): string | undefined;
    href(): string | undefined;
    visibleFn(): WidgetVisibleFn | undefined;
    timeoutMs(): number;
    value(ctx: HttpContext): number | string | Promise<number | string>;
}
export type WidgetDef = StatWidgetDef;
export declare function stat(label: string, value: WidgetValueFn): StatWidgetDef;
/** Registration check. The message names both widgets and the shared key. */
export declare function assertUniqueWidgetKeys(widgets: readonly WidgetDef[]): void;
