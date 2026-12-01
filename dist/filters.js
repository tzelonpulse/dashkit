import { DateTime } from 'luxon';
import { RELATION_OPTIONS_LIMIT, } from "./data_source/types.js";
import {} from "./filter_indicators.js";
import { field, humanize } from "./fields.js";
import { DEFAULT_COLUMN_LOCALE, coerceBoolean, coerceNumber } from "./shared/column_format.js";
/**
 * Bounds `whereIn` (and the query string) for a multi-select. Extra values
 * past this cap are dropped, in the order they arrived.
 */
export const MULTI_SELECT_VALUE_CAP = 50;
/**
 * URL token for `.emptyOption()`. It is not a real id. An empty
 * `filter[key]=` still means "cleared", which is why this is a word and
 * not an empty string. The token is fixed for this slice.
 */
export const EMPTY_RELATION_TOKEN = '_none';
/**
 * Shared by every filter kind: identity, the optional callback, and the
 * chip text. Select, ternary, and relation stay on `FilterDef`. Form and
 * checkbox filters are separate subclasses. `TField` is the set of names
 * `.removeField()` accepts. It is `never` when the filter has no fields.
 */
export class BaseFilter {
    type;
    key;
    labelText;
    defaultValue;
    /** Stored wide so ListParams can carry it without a Lucid type. */
    queryFn;
    /** Static chip text. Set by `.indicator()`. Cleared by `.indicateUsing()`. */
    indicatorLabel;
    /**
     * Custom chips. Set by `.indicateUsing()`. Cleared by `.indicator()`.
     * Stored wide; the public method is typed with `TValue` and `TField`.
     */
    indicatorFn;
    /** Field names a chip may clear. Empty unless the filter declared fields. */
    indicatorFields = [];
    constructor(type, key) {
        this.type = type;
        this.key = key;
    }
    // fallow-ignore-next-line unused-class-member -- public filter DSL, called through FilterBuilder
    label(label) {
        this.labelText = label;
        return this;
    }
    /**
     * Static chip text, used when the filter is active. Replaces the
     * generated label and any `.indicateUsing()` callback.
     */
    // fallow-ignore-next-line unused-class-member -- public filter DSL, called through FilterBuilder
    indicator(label) {
        this.indicatorLabel = label;
        this.indicatorFn = undefined;
        return this;
    }
    /**
     * Builds the chips from the filter's data. Falsy entries are dropped.
     * `indicate(...).removeField(name)` only accepts `TField`. A name that
     * is not a declared field throws when the table is built.
     */
    // fallow-ignore-next-line unused-class-member -- public filter DSL, called through FilterBuilder
    indicateUsing(fn) {
        this.indicatorFn = fn;
        this.indicatorLabel = undefined;
        return this;
    }
}
/**
 * Select, ternary, and relation. `.multiple()` narrows the value to
 * `string[]` and `.query()` is typed with that value, so a callback does
 * not need a cast. Invalid `.default()` / `.multiple()` / `.options()`
 * calls throw before they change the definition.
 *
 * A relation filter's default query is `where` / `whereIn`, or
 * `whereNull` plus `orWhereIn` when `.emptyOption()` is selected. A custom
 * `.query()` replaces that callback and receives the values as parsed,
 * `_none` included.
 */
export class FilterDef extends BaseFilter {
    optionsList = [];
    isMultiple = false;
    isSearchable = false;
    isPreload = false;
    trueLabelText = 'Yes';
    falseLabelText = 'No';
    placeholderText = 'All';
    /** Set by `.emptyOption()`. Undefined means the filter has no empty option. */
    emptyOptionLabel;
    optionLabelFn;
    optionsQueryFn;
    /**
     * Stamped from the source's relation config every time the resource's
     * filters are read. Defaults to integer, which is Lucid's increment key.
     */
    relationKeyType = 'integer';
    constructor(type, key) {
        super(type, key);
        if (type === 'relation') {
            this.queryFn = (query, value) => {
                applyDefaultRelationQuery(query, this.key, value, this.relationKeyType);
            };
        }
    }
    /**
     * Static options. Select values that are not in this list are dropped
     * when the query string is parsed, and a default must be one of them.
     * Relation filters load options from the source, so this throws.
     */
    options(options) {
        if (this.type === 'relation') {
            throw new Error(`Filter "${this.key}": .options() does not apply to relation filters. Options come from the relation.`);
        }
        if (this.type !== 'select') {
            throw new Error(`Filter "${this.key}": .options() only applies to select filters.`);
        }
        if (this.defaultValue !== undefined) {
            const problem = defaultProblem(this, options, this.defaultValue);
            if (problem)
                throw new Error(`Filter "${this.key}": ${problem}`);
        }
        this.optionsList = options;
        return this;
    }
    /** Select and relation. Narrows the value (and `.query()` / `.default()`) to `string[]`. */
    multiple() {
        if (this.type !== 'select' && this.type !== 'relation') {
            throw new Error(`Filter "${this.key}": .multiple() only applies to select and relation filters.`);
        }
        if (this.defaultValue !== undefined && !Array.isArray(this.defaultValue)) {
            throw new Error(`Filter "${this.key}": .multiple() does not match the string default "${String(this.defaultValue)}". Call .multiple() before .default() and pass a string[].`);
        }
        this.isMultiple = true;
        return this;
    }
    /** Relation only. The dropdown searches `GET /:resource/filter-rel/:key?q=`. */
    searchable() {
        this.assertRelation('searchable');
        this.isSearchable = true;
        return this;
    }
    /** Relation only. The first page of options is embedded in the table schema. */
    preload() {
        this.assertRelation('preload');
        this.isPreload = true;
        return this;
    }
    /**
     * Relation only. Adds a choice that matches rows whose foreign key is
     * null. The URL value is `_none`, which is reserved for every key type.
     * A real id equal to that token cannot be selected.
     */
    emptyOption(label = 'None') {
        this.assertRelation('emptyOption');
        this.emptyOptionLabel = label;
        return this;
    }
    /**
     * Relation only. Requires `supportsLookupCallbacks` on the source.
     * Labels the dropdown and the chip.
     */
    optionLabel(fn) {
        this.assertRelation('optionLabel');
        this.optionLabelFn = fn;
        return this;
    }
    /**
     * Relation only. Requires `supportsLookupCallbacks` on the source.
     * Scopes the options lookup against the related model, not the resource's
     * query type, so `RelatedQ` is not checked against `QueryOf`. Pass
     * `LucidQuery<typeof Related>`. An omitted argument is `unknown`, not `any`.
     */
    optionsQuery(fn) {
        this.assertRelation('optionsQuery');
        this.optionsQueryFn = fn;
        return this;
    }
    /**
     * Callback for this filter. `NextQ` defaults to this filter's `Q`.
     * `FilterBuilder` sets `Q` to the resource's query, so an inline callback
     * needs no annotation. The global `filter` export leaves `Q` as `unknown`;
     * pass `LucidQuery<typeof Model>` there. LucidSource runs the callback
     * inside its own `where` group. ApiSource ignores it and forwards the value.
     * On a relation filter this replaces the generated `whereNull` / `whereIn`.
     */
    query(fn) {
        this.queryFn = fn;
        return this;
    }
    /** Applied when the query string does not mention this key. An empty value clears it. */
    default(value) {
        const problem = defaultProblem(this, this.optionsList, value);
        if (problem)
            throw new Error(`Filter "${this.key}": ${problem}`);
        this.defaultValue = normalizeDefault(this, value);
        return this;
    }
    assertRelation(method) {
        if (this.type !== 'relation') {
            throw new Error(`Filter "${this.key}": .${method}() only applies to relation filters.`);
        }
    }
}
/**
 * A one-click boolean filter. `.query()` runs only when the box is on, and
 * the callback takes no value. `.toggle()` changes the control, not the value.
 */
export class CheckboxFilter extends BaseFilter {
    isToggle = false;
    constructor(key) {
        super('checkbox', key);
    }
    // fallow-ignore-next-line unused-class-member -- public filter DSL, called through FilterBuilder
    toggle() {
        this.isToggle = true;
        return this;
    }
    /**
     * Runs only when the box is checked. `NextQ` defaults to this filter's
     * `Q`, so inside `defineResource` the callback needs no annotation.
     */
    // fallow-ignore-next-line unused-class-member -- public filter DSL, called through FilterBuilder
    query(fn) {
        this.queryFn = (query) => {
            fn(query);
        };
        return this;
    }
    /** Applied when the URL does not mention this key. An empty value clears it. */
    // fallow-ignore-next-line unused-class-member -- public filter DSL, called through FilterBuilder
    default(value) {
        if (typeof value !== 'boolean') {
            throw new Error(`Filter "${this.key}": checkbox default must be a boolean, received ${describe(value)}.`);
        }
        this.defaultValue = value;
        return this;
    }
}
/**
 * The app timezone is the process `TZ` variable (Adonis `.env` `TZ`).
 * Datetime cells still format in the browser; this is the zone used to
 * turn a date into a day boundary. An unset or unknown zone is UTC.
 */
export function appTimeZone() {
    const zone = process.env.TZ;
    if (!zone)
        return 'UTC';
    return DateTime.now().setZone(zone).isValid ? zone : 'UTC';
}
/**
 * Half-open day bounds in `zone`: `from` is `>= startOfDay(from)` and
 * `until` is `< startOfDay(until + 1 day)`. `{ time: true }` is exact
 * `>=` and `<=` in that same zone. An invalid timestamp is omitted. A
 * later `from` than `until` is not swapped. The result is an instant.
 * Dialect formatting belongs to the source.
 */
export function dateRangeBounds(data, options) {
    const bounds = {};
    if (options.time) {
        const from = exactBound(data.from, options.zone);
        const until = exactBound(data.until, options.zone);
        if (from)
            bounds.from = { operator: '>=', at: from };
        if (until)
            bounds.until = { operator: '<=', at: until };
        return bounds;
    }
    const from = dayBound(data.from, options.zone, false);
    const until = dayBound(data.until, options.zone, true);
    if (from)
        bounds.from = { operator: '>=', at: from };
    if (until)
        bounds.until = { operator: '<', at: until };
    return bounds;
}
function exactBound(iso, zone) {
    if (!iso)
        return undefined;
    const parsed = DateTime.fromISO(iso, { setZone: true }).setZone(zone);
    if (!parsed.isValid)
        return undefined;
    return parsed;
}
function dayBound(iso, zone, nextDay) {
    if (!iso)
        return undefined;
    let parsed = DateTime.fromISO(iso, { zone });
    if (!parsed.isValid)
        return undefined;
    parsed = parsed.startOf('day');
    if (nextDay)
        parsed = parsed.plus({ days: 1 });
    if (!parsed.isValid)
        return undefined;
    return parsed;
}
/**
 * A filter made of form fields. `.query()` receives every declared field,
 * already coerced, with `null` where the URL had no value.
 */
export class FormFilter extends BaseFilter {
    fields;
    /**
     * Set by `dateRange()`. When there is no custom `.query()`, the source
     * applies this range. Chips read `time` for the label.
     */
    range = null;
    constructor(key, fields) {
        super('form', key);
        this.fields = fields;
        this.indicatorFields = fields.map((item) => item.key);
    }
    /**
     * `NextQ` defaults to this filter's `Q`. Inside `defineResource` the
     * callback needs no annotation, and `data` is inferred from the fields.
     */
    // fallow-ignore-next-line unused-class-member -- public filter DSL, called through FilterBuilder
    query(fn) {
        this.queryFn = (query, value) => {
            fn(query, value);
        };
        return this;
    }
}
function makeFilterBuilder() {
    return {
        select: (key) => new FilterDef('select', key),
        ternary(key, options = {}) {
            const def = new FilterDef('ternary', key);
            if (options.trueLabel !== undefined)
                def.trueLabelText = options.trueLabel;
            if (options.falseLabel !== undefined)
                def.falseLabelText = options.falseLabel;
            if (options.placeholder !== undefined)
                def.placeholderText = options.placeholder;
            return def;
        },
        relation: (key) => new FilterDef('relation', key),
        checkbox: (key) => new CheckboxFilter(key),
        form(key, fields) {
            assertFormFields(key, fields);
            return new FormFilter(key, fields);
        },
        dateRange(key, options = {}) {
            return makeDateRange(key, options);
        },
    };
}
/**
 * `Q` is `unknown`. Use this for a filter declared outside `defineResource`,
 * and pass `LucidQuery` to `.query()` when the callback needs a builder.
 * Inside `defineResource`, take the `filter` argument instead: its `Q` is
 * the resource's source.
 */
export const filter = makeFilterBuilder();
/** A query-string object of filter values. Anything else is "no filter input". */
export function rawFilterBag(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return null;
    return value;
}
/**
 * Allow-list and coerce raw query input. `raw` is whatever the query parser
 * produced (`string`, array, or an index-object). Keys that are not declared
 * filters are ignored. A missing key uses the default; a present empty value
 * means the user cleared it.
 *
 * Relation values are shape-checked here and nothing else: a string or a
 * list of strings, the `_none` token when `.emptyOption()` is set, the
 * 50-value cap, and the relation key type. Existence and `.optionsQuery()`
 * scope are `resolveRelationFilters`, which runs before `list()`.
 */
export function parseFilterInput(defs, raw) {
    const input = raw ?? {};
    const values = {};
    const echo = {};
    const filterQueries = {};
    const dateRanges = {};
    for (const wide of defs) {
        if (wide instanceof CheckboxFilter) {
            parseCheckbox(wide, input, values, echo, filterQueries);
            continue;
        }
        if (wide instanceof FormFilter) {
            parseForm(wide, input, values, echo, filterQueries, dateRanges);
            continue;
        }
        if (!(wide instanceof FilterDef))
            continue;
        const def = wide;
        if (!Object.prototype.hasOwnProperty.call(input, def.key)) {
            if (def.defaultValue !== undefined)
                rememberChoice(def, def.defaultValue, values, echo, filterQueries);
            continue;
        }
        const rawValue = input[def.key];
        if (isCleared(rawValue)) {
            echo[def.key] = '';
            continue;
        }
        const parsed = coerceFilterValue(def, rawValue);
        if (parsed === undefined) {
            if (def.defaultValue !== undefined)
                rememberChoice(def, def.defaultValue, values, echo, filterQueries);
            continue;
        }
        rememberChoice(def, parsed, values, echo, filterQueries);
    }
    return {
        values,
        echo,
        ...(Object.keys(filterQueries).length > 0 ? { filterQueries } : {}),
        ...(Object.keys(dateRanges).length > 0 ? { dateRanges } : {}),
    };
}
export async function resolveRelationFilters(defs, parsed, source, logger) {
    const selectedLabels = {};
    const preloaded = {};
    const tasks = [];
    const failed = new Set();
    const labelResults = new Map();
    const preloadResults = new Map();
    function noteFailure(key, error) {
        failed.add(key);
        logger?.error({ err: error, filter: key }, 'dashkit: relation filter lookup failed');
    }
    for (const wide of defs) {
        const def = asRelationFilter(wide);
        if (!def)
            continue;
        selectedLabels[def.key] = {};
        const lookup = lookupOptions(def);
        if (def.isPreload && source.options) {
            tasks.push(source
                .options(def.key, '', { ...lookup, limit: RELATION_OPTIONS_LIMIT })
                .then((rows) => {
                preloadResults.set(def.key, rows);
            })
                .catch((error) => {
                noteFailure(def.key, error);
            }));
        }
        const raw = parsed.values[def.key];
        if (typeof raw !== 'string' && !Array.isArray(raw))
            continue;
        const all = Array.isArray(raw) ? raw : [raw];
        const ids = all.filter((item) => item !== EMPTY_RELATION_TOKEN);
        if (ids.length === 0 || !source.optionLabels)
            continue;
        tasks.push(source
            .optionLabels(def.key, ids, lookup)
            .then((map) => {
            labelResults.set(def.key, { map, all, ids });
        })
            .catch((error) => {
            noteFailure(def.key, error);
        }));
    }
    await Promise.all(tasks);
    for (const wide of defs) {
        const def = asRelationFilter(wide);
        if (!def)
            continue;
        if (failed.has(def.key))
            continue;
        const labels = labelResults.get(def.key);
        if (labels?.map) {
            const keptIds = new Set();
            const resolved = {};
            for (const id of labels.ids) {
                if (!labels.map.has(id))
                    continue;
                resolved[id] = labels.map.get(id) ?? '';
                keptIds.add(id);
            }
            const ordered = labels.all.filter((item) => item === EMPTY_RELATION_TOKEN || keptIds.has(item));
            writeRelationValue(def, parsed, ordered);
            selectedLabels[def.key] = resolved;
        }
        const rows = preloadResults.get(def.key);
        if (rows)
            preloaded[def.key] = rows;
    }
    return { selectedLabels, preloaded };
}
export function toFilterSpec(wide, context = {}) {
    const label = wide.labelText ?? humanize(wide.key);
    if (wide instanceof FormFilter) {
        return wide.range
            ? {
                type: 'dateRange',
                key: wide.key,
                label,
                time: wide.range.time,
                fields: formFieldNodes(wide),
            }
            : {
                type: 'form',
                key: wide.key,
                label,
                fields: formFieldNodes(wide),
            };
    }
    if (wide instanceof CheckboxFilter) {
        return {
            type: 'checkbox',
            key: wide.key,
            label,
            toggle: wide.isToggle,
            ...(typeof wide.defaultValue === 'boolean' ? { default: wide.defaultValue } : {}),
        };
    }
    if (!(wide instanceof FilterDef)) {
        throw new Error(`Filter "${wide.key}": a ${wide.type} filter has no control yet.`);
    }
    const def = wide;
    if (def.type === 'ternary') {
        return {
            type: 'ternary',
            key: def.key,
            label,
            trueLabel: def.trueLabelText,
            falseLabel: def.falseLabelText,
            placeholder: def.placeholderText,
            ...(typeof def.defaultValue === 'boolean' ? { default: def.defaultValue } : {}),
        };
    }
    if (def.type === 'relation') {
        return {
            type: 'relation',
            key: def.key,
            label,
            multiple: def.isMultiple,
            searchable: def.isSearchable,
            preload: def.isPreload,
            ...(def.emptyOptionLabel !== undefined ? { emptyOption: { label: def.emptyOptionLabel } } : {}),
            optionsUrl: context.optionsUrl ?? '',
            ...(def.isPreload ? { options: context.preloadedOptions ?? [] } : {}),
            selectedLabels: context.selectedLabels ?? {},
            ...(typeof def.defaultValue === 'string' || Array.isArray(def.defaultValue)
                ? { default: def.defaultValue }
                : {}),
        };
    }
    return {
        type: 'select',
        key: def.key,
        label,
        options: def.optionsList,
        multiple: def.isMultiple,
        ...(typeof def.defaultValue === 'string' || Array.isArray(def.defaultValue)
            ? { default: def.defaultValue }
            : {}),
    };
}
/**
 * Copy each relation filter's key type off the source. `filters()` builds
 * new definitions on every call, so this has to run every time, not only
 * when the resource is defined.
 */
export function stampRelationFilters(defs, source) {
    for (const def of defs) {
        if (!(def instanceof FilterDef) || def.type !== 'relation')
            continue;
        if (source.hasRelation?.(def.key)) {
            def.relationKeyType = source.relationKeyType?.(def.key) ?? 'integer';
        }
    }
    return defs;
}
/**
 * Duplicate keys, ApiSource reserved names, relation config, and defaults
 * that would not survive parsing. Called from `defineResource` so a bad
 * resource fails when it is defined. A throw leaves every filter as the
 * failing call left it.
 */
export function assertResourceFilters(defs, source) {
    stampRelationFilters(defs, source);
    const reserved = new Set(source.reservedFilterKeys ?? []);
    const seen = new Set();
    for (const wide of defs) {
        if (seen.has(wide.key)) {
            throw new Error(`Filter "${wide.key}" is declared more than once.`);
        }
        seen.add(wide.key);
        if (reserved.has(wide.key)) {
            throw new Error(`Filter "${wide.key}" collides with reserved source parameter "${wide.key}" (${[...reserved].join(', ')}).`);
        }
        assertNeedsQuery(wide, source);
        const def = asChoiceFilter(wide);
        if (!def)
            continue;
        assertRelationConfig(def, source);
        if (def.defaultValue !== undefined) {
            const problem = defaultProblem(def, def.optionsList, def.defaultValue);
            if (problem)
                throw new Error(`Filter "${def.key}": ${problem}`);
        }
    }
}
function assertNeedsQuery(def, source) {
    if (def.type !== 'form' && def.type !== 'checkbox')
        return;
    if (def.queryFn || !source.requiresFilterQuery)
        return;
    // A date range with no custom query is applied by the source.
    if (def instanceof FormFilter && def.range)
        return;
    throw new Error(`Filter "${def.key}": ${def.type} filters need .query() on LucidSource. ApiSource forwards the value.`);
}
function assertRelationConfig(def, source) {
    if (def.type !== 'relation')
        return;
    if (!source.hasRelation?.(def.key)) {
        throw new Error(`Filter "${def.key}": no relation configured for "${def.key}". Add it to the source's relations config.`);
    }
    if (def.optionsQueryFn && source.supportsLookupCallbacks !== true) {
        throw new Error(`Filter "${def.key}": .optionsQuery() requires supportsLookupCallbacks on the source. ApiSource loads options from /rel/${def.key}.`);
    }
    if (def.optionLabelFn && source.supportsLookupCallbacks !== true) {
        throw new Error(`Filter "${def.key}": .optionLabel() requires supportsLookupCallbacks on the source. ApiSource uses the label from /rel/${def.key}.`);
    }
    if (def.defaultValue === undefined)
        return;
    const problem = relationDefaultKeyProblem(def);
    if (problem)
        throw new Error(`Filter "${def.key}": ${problem}`);
}
function asChoiceFilter(def) {
    return def instanceof FilterDef ? def : null;
}
function asRelationFilter(def) {
    if (!(def instanceof FilterDef) || def.type !== 'relation')
        return null;
    return def;
}
/**
 * `whereNull` and `orWhereIn` share the callback's own group. LucidSource
 * wraps the callback in `where`, so the `or` cannot escape into search or
 * another filter. `_none` alone is just `whereNull`.
 */
function applyDefaultRelationQuery(query, key, value, keyType) {
    const list = Array.isArray(value) ? value.map(String) : [String(value)];
    const wantsNull = list.includes(EMPTY_RELATION_TOKEN);
    const ids = list
        .filter((item) => item !== EMPTY_RELATION_TOKEN)
        .map((item) => (keyType === 'integer' ? Number(item) : item));
    if (!wantsNull && ids.length === 0)
        return;
    if (wantsNull) {
        query.whereNull(key);
        if (ids.length > 0)
            query.orWhereIn(key, ids);
        return;
    }
    if (ids.length === 1) {
        query.where(key, ids[0]);
        return;
    }
    query.whereIn(key, ids);
}
function lookupOptions(def) {
    return {
        ...(def.optionsQueryFn ? { scope: def.optionsQueryFn } : {}),
        ...(def.optionLabelFn ? { label: def.optionLabelFn } : {}),
    };
}
function writeRelationValue(def, parsed, kept) {
    if (kept.length === 0) {
        delete parsed.values[def.key];
        delete parsed.echo[def.key];
        if (parsed.filterQueries) {
            delete parsed.filterQueries[def.key];
            if (Object.keys(parsed.filterQueries).length === 0)
                delete parsed.filterQueries;
        }
        return;
    }
    const next = def.isMultiple ? kept : kept[0];
    parsed.values[def.key] = next;
    parsed.echo[def.key] = next;
}
function defaultProblem(def, options, value) {
    if (def.type === 'ternary') {
        if (typeof value !== 'boolean') {
            return `ternary default must be a boolean, received ${describe(value)}.`;
        }
        return null;
    }
    if (def.type === 'relation') {
        return relationDefaultProblem(def, value);
    }
    if (def.isMultiple) {
        if (!isStringArray(value)) {
            return `multi-select default must be a string[], received ${describe(value)}.`;
        }
        const unique = uniqueStrings(value);
        if (unique.length === 0)
            return 'multi-select default must not be empty.';
        if (unique.length !== value.length) {
            return 'multi-select default must not contain empty or duplicate values.';
        }
        if (unique.length > MULTI_SELECT_VALUE_CAP) {
            return `multi-select default lists ${unique.length} values, over the limit of ${MULTI_SELECT_VALUE_CAP}.`;
        }
        const missing = unique.filter((item) => !optionValues(options).has(item));
        if (missing.length > 0) {
            return `default ${missing.map((item) => `"${item}"`).join(', ')} is not one of the options.`;
        }
        return null;
    }
    if (typeof value !== 'string') {
        return `select default must be a string, received ${describe(value)}.`;
    }
    if (value === '')
        return 'select default must not be empty.';
    if (!optionValues(options).has(value)) {
        return `default "${value}" is not one of the options.`;
    }
    return null;
}
function relationDefaultProblem(def, value) {
    const allowNone = def.emptyOptionLabel !== undefined;
    if (def.isMultiple) {
        if (!isStringArray(value)) {
            return `multi-select default must be a string[], received ${describe(value)}.`;
        }
        const unique = uniqueStrings(value);
        if (unique.length === 0)
            return 'multi-select default must not be empty.';
        if (unique.length !== value.length) {
            return 'multi-select default must not contain empty or duplicate values.';
        }
        if (unique.length > MULTI_SELECT_VALUE_CAP) {
            return `multi-select default lists ${unique.length} values, over the limit of ${MULTI_SELECT_VALUE_CAP}.`;
        }
        for (const item of unique) {
            if (item === EMPTY_RELATION_TOKEN && !allowNone) {
                return `default "${EMPTY_RELATION_TOKEN}" is the reserved empty-relation token. Call .emptyOption() before using it.`;
            }
        }
        return null;
    }
    if (typeof value !== 'string') {
        return `relation default must be a string, received ${describe(value)}.`;
    }
    if (value === '')
        return 'relation default must not be empty.';
    if (value === EMPTY_RELATION_TOKEN && !allowNone) {
        return `default "${EMPTY_RELATION_TOKEN}" is the reserved empty-relation token. Call .emptyOption() before using it.`;
    }
    return null;
}
/** Key shape is checked when the resource is defined, after the source stamps `relationKeyType`. */
function relationDefaultKeyProblem(def) {
    const value = def.defaultValue;
    const allowNone = def.emptyOptionLabel !== undefined;
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
        if (typeof item !== 'string')
            continue;
        const problem = relationTokenProblem(item, def.relationKeyType, allowNone);
        if (problem)
            return problem;
    }
    return null;
}
function relationTokenProblem(value, keyType, allowNone) {
    if (value === EMPTY_RELATION_TOKEN) {
        if (allowNone)
            return null;
        return `default "${EMPTY_RELATION_TOKEN}" is the reserved empty-relation token. Call .emptyOption() before using it.`;
    }
    if (keyType === 'integer' && !/^\d+$/.test(value)) {
        return `default "${value}" is not an integer id.`;
    }
    return null;
}
function normalizeDefault(def, value) {
    if (def.isMultiple && Array.isArray(value))
        return uniqueStrings(value);
    return value;
}
function coerceFilterValue(def, raw) {
    if (def.type === 'ternary') {
        if (raw === true || raw === 'true')
            return true;
        if (raw === false || raw === 'false')
            return false;
        return undefined;
    }
    if (def.type === 'relation')
        return coerceRelationValue(def, raw);
    const list = collectValues(raw);
    if (list === null)
        return undefined;
    const allowed = optionValues(def.optionsList);
    const picked = uniqueStrings(list).filter((item) => allowed.has(item)).slice(0, MULTI_SELECT_VALUE_CAP);
    if (picked.length === 0)
        return undefined;
    return def.isMultiple ? picked : picked[0];
}
function coerceRelationValue(def, raw) {
    const list = collectValues(raw);
    if (list === null)
        return undefined;
    const allowNone = def.emptyOptionLabel !== undefined;
    const picked = [];
    for (const item of uniqueStrings(list)) {
        if (picked.length >= MULTI_SELECT_VALUE_CAP)
            break;
        // `_none` is reserved for every key type. Strip it before the key-type
        // check and before any whereIn, so a real id of `_none` cannot be selected.
        if (item === EMPTY_RELATION_TOKEN) {
            if (allowNone)
                picked.push(item);
            continue;
        }
        if (!relationIdFits(item, def.relationKeyType))
            continue;
        picked.push(item);
    }
    if (picked.length === 0)
        return undefined;
    return def.isMultiple ? picked : picked[0];
}
function relationIdFits(value, keyType) {
    if (keyType === 'integer')
        return /^\d+$/.test(value);
    return true;
}
/** `null` means the shape is not a string, array, or index-object. */
function collectValues(raw) {
    if (Array.isArray(raw))
        return raw;
    if (raw && typeof raw === 'object') {
        const record = raw;
        const keys = Object.keys(record);
        if (!keys.every((key) => /^\d+$/.test(key)))
            return null;
        return keys.sort((left, right) => Number(left) - Number(right)).map((key) => record[key]);
    }
    return [raw];
}
const FORM_FIELD_TYPES = new Set(['text', 'number', 'select', 'date', 'checkbox']);
function makeDateRange(key, options) {
    const from = field.date('from').label('From');
    const until = field.date('until').label('Until');
    if (options.time) {
        from.acceptsTime = true;
        until.acceptsTime = true;
    }
    const def = new FormFilter(key, [from, until]);
    def.range = { column: options.column ?? key, time: options.time === true };
    def.indicatorFn = (data, indicate) => dateRangeIndicators(def, data, indicate);
    return def;
}
function appliedDateRange(range, data) {
    const bounds = dateRangeBounds({
        from: typeof data.from === 'string' ? data.from : null,
        until: typeof data.until === 'string' ? data.until : null,
    }, { time: range.time, zone: appTimeZone() });
    return { column: range.column, ...bounds };
}
function dateRangeIndicators(def, data, indicate) {
    if (!data || typeof data !== 'object' || Array.isArray(data))
        return null;
    const record = data;
    const name = def.labelText ?? humanize(def.key);
    const time = def.range?.time === true;
    const chips = [];
    if (typeof record.from === 'string') {
        chips.push(indicate(`${name} from ${formatFilterDate(record.from, time)}`).removeField('from'));
    }
    if (typeof record.until === 'string') {
        chips.push(indicate(`${name} until ${formatFilterDate(record.until, time)}`).removeField('until'));
    }
    return chips;
}
function formatFilterDate(value, time) {
    const parsed = time
        ? DateTime.fromISO(value, { setZone: true })
        : DateTime.fromISO(value, { zone: 'UTC' });
    if (!parsed.isValid)
        return value;
    const zoned = time ? parsed.setZone(appTimeZone()) : parsed;
    return zoned.toLocaleString(time
        ? { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }
        : DateTime.DATE_MED, { locale: DEFAULT_COLUMN_LOCALE });
}
function assertFormFields(key, fields) {
    const seen = new Set();
    for (const item of fields) {
        if (!FORM_FIELD_TYPES.has(item.type)) {
            throw new Error(`Filter "${key}": field "${item.key}" has type "${item.type}", which a form filter cannot use. Use text, number, select, date, or checkbox.`);
        }
        if (item.key.includes('[') || item.key.includes(']')) {
            throw new Error(`Filter "${key}": field name "${item.key}" cannot contain "[" or "]".`);
        }
        if (seen.has(item.key)) {
            throw new Error(`Filter "${key}": field "${item.key}" is declared more than once.`);
        }
        seen.add(item.key);
        const problem = formDefaultProblem(item);
        if (problem)
            throw new Error(`Filter "${key}": ${problem}`);
    }
}
function formDefaultProblem(item) {
    const value = item.defaultValue;
    if (value === undefined)
        return null;
    if (item.type === 'number') {
        return typeof value === 'number' && Number.isFinite(value)
            ? null
            : `field "${item.key}" default must be a finite number.`;
    }
    if (item.type === 'checkbox') {
        return typeof value === 'boolean' ? null : `field "${item.key}" default must be a boolean.`;
    }
    if (typeof value !== 'string' || value === '') {
        return `field "${item.key}" default must be a non-empty string.`;
    }
    if (item.type === 'select' && !item.optionsList?.some((option) => String(option.value) === value)) {
        return `field "${item.key}" default "${value}" is not one of the options.`;
    }
    if (item.type === 'date' && parseFilterDate(value, item.acceptsTime) === undefined) {
        return `field "${item.key}" default "${value}" is not a valid date.`;
    }
    return null;
}
function parseForm(def, input, values, echo, filterQueries, dateRanges) {
    if (!Object.prototype.hasOwnProperty.call(input, def.key)) {
        fillForm(def, null, values, echo, filterQueries, dateRanges);
        return;
    }
    const raw = input[def.key];
    if (raw === '' || raw === null || raw === undefined) {
        echo[def.key] = '';
        return;
    }
    if (typeof raw !== 'object' || Array.isArray(raw)) {
        fillForm(def, null, values, echo, filterQueries, dateRanges);
        return;
    }
    fillForm(def, raw, values, echo, filterQueries, dateRanges);
}
function fillForm(def, record, values, echo, filterQueries, dateRanges) {
    const data = {};
    const echoed = {};
    let active = false;
    for (const item of def.fields) {
        const filled = fillFormField(item, record);
        data[item.key] = filled.data;
        if (filled.echo !== undefined)
            echoed[item.key] = filled.echo;
        if (filled.data !== null)
            active = true;
    }
    if (Object.keys(echoed).length > 0)
        echo[def.key] = echoed;
    if (!active)
        return;
    values[def.key] = data;
    if (def.queryFn) {
        const fn = def.queryFn;
        filterQueries[def.key] = (query, value) => fn(query, value);
        return;
    }
    if (def.range)
        dateRanges[def.key] = appliedDateRange(def.range, data);
}
function fillFormField(item, record) {
    if (!record || !Object.prototype.hasOwnProperty.call(record, item.key)) {
        if (item.defaultValue !== undefined) {
            return {
                data: item.defaultValue,
                echo: item.defaultValue,
            };
        }
        return { data: null };
    }
    const raw = record[item.key];
    if (raw === '' || raw === null || raw === undefined)
        return { data: null, echo: '' };
    if (Array.isArray(raw))
        return absentOrDefault(item);
    const coerced = coerceFormField(item, raw);
    if (coerced === undefined)
        return absentOrDefault(item);
    return { data: coerced, echo: coerced };
}
function absentOrDefault(item) {
    if (item.defaultValue !== undefined) {
        return {
            data: item.defaultValue,
            echo: item.defaultValue,
        };
    }
    return { data: null };
}
function coerceFormField(item, raw) {
    if (item.type === 'number')
        return finiteOrUndefined(coerceNumber(raw));
    if (item.type === 'checkbox')
        return finiteOrUndefined(coerceBoolean(raw));
    if (item.type === 'date')
        return typeof raw === 'string' ? parseFilterDate(raw, item.acceptsTime) : undefined;
    return coerceTextualField(item, raw);
}
function finiteOrUndefined(value) {
    return value === null ? undefined : value;
}
function coerceTextualField(item, raw) {
    if (typeof raw !== 'string' && typeof raw !== 'number')
        return undefined;
    const text = String(raw);
    if (text === '')
        return undefined;
    if (item.type === 'select' && !optionIncludes(item, text))
        return undefined;
    return text;
}
function optionIncludes(item, text) {
    return !item.optionsList || item.optionsList.some((option) => String(option.value) === text);
}
/** Strict calendar date, or a full ISO datetime when `time` is set. Invalid dates are dropped. */
export function parseFilterDate(value, time) {
    if (!time) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
            return undefined;
        const parsed = DateTime.fromISO(value, { zone: 'UTC' });
        if (!parsed.isValid || parsed.toISODate() !== value)
            return undefined;
        return value;
    }
    if (!value.includes('T'))
        return undefined;
    const parsed = DateTime.fromISO(value, { setZone: true });
    if (!parsed.isValid)
        return undefined;
    return value;
}
function formFieldNodes(def) {
    return def.fields.map((item) => {
        const node = {
            type: item.type,
            key: item.key,
            label: item.labelText ?? humanize(item.key),
            value: null,
            visible: true,
            reactive: false,
            ...(item.optionsList ? { options: item.optionsList } : {}),
            ...(item.type === 'date' && item.acceptsTime ? { time: true } : {}),
        };
        return node;
    });
}
function parseCheckbox(def, input, values, echo, filterQueries) {
    if (!Object.prototype.hasOwnProperty.call(input, def.key)) {
        if (def.defaultValue === true)
            applyChecked(def, values, echo, filterQueries);
        else if (def.defaultValue === false)
            echo[def.key] = false;
        return;
    }
    const raw = input[def.key];
    if (isCleared(raw)) {
        echo[def.key] = '';
        return;
    }
    const parsed = coerceBoolean(raw);
    if (parsed === null) {
        if (def.defaultValue === true)
            applyChecked(def, values, echo, filterQueries);
        else if (def.defaultValue === false)
            echo[def.key] = false;
        return;
    }
    if (!parsed) {
        echo[def.key] = false;
        return;
    }
    applyChecked(def, values, echo, filterQueries);
}
function applyChecked(def, values, echo, filterQueries) {
    values[def.key] = true;
    echo[def.key] = true;
    if (!def.queryFn)
        return;
    const fn = def.queryFn;
    filterQueries[def.key] = (query, value) => fn(query, value);
}
function rememberChoice(def, value, values, echo, filterQueries) {
    values[def.key] = value;
    echo[def.key] = value;
    if (!def.queryFn)
        return;
    const fn = def.queryFn;
    filterQueries[def.key] = (query, item) => fn(query, item);
}
function isCleared(raw) {
    if (raw === '' || raw === null || raw === undefined)
        return true;
    if (Array.isArray(raw)) {
        return raw.every((item) => item === '' || item === null || item === undefined);
    }
    if (typeof raw === 'object') {
        return Object.values(raw).every((item) => item === '' || item === null || item === undefined);
    }
    return false;
}
function uniqueStrings(values) {
    const seen = new Set();
    const result = [];
    for (const value of values) {
        if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean')
            continue;
        const text = String(value);
        if (text === '' || seen.has(text))
            continue;
        seen.add(text);
        result.push(text);
    }
    return result;
}
function optionValues(options) {
    return new Set(options.map((option) => String(option.value)));
}
function isStringArray(value) {
    return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
function describe(value) {
    if (value === null)
        return 'null';
    if (Array.isArray(value))
        return 'an array';
    return typeof value;
}
