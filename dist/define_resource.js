import { assertIconName } from "./columns.js";
import { assertResourceGroups } from "./groups.js";
import { assertResourceFilters, filter as filterFactories, stampRelationFilters, } from "./filters.js";
import { assertColumnSummaries } from "./summaries.js";
import { normalizeTransformer } from "./transformer.js";
import { normalizeValidator } from "./validator.js";
function assertRelations(name, source, build) {
    const defs = build?.() ?? [];
    const seen = new Set();
    for (const def of defs) {
        if (seen.has(def.name)) {
            throw new Error(`defineResource("${name}"): duplicate relation "${def.name}".`);
        }
        seen.add(def.name);
        if (def.kind !== 'belongsToMany')
            continue;
        if (typeof source.manyToMany !== 'function') {
            throw new Error(`defineResource("${name}"): belongsToMany("${def.name}") requires a source with manyToMany(). ApiSource supports HasMany only.`);
        }
        source.manyToMany(def.name, {
            pivotColumns: def.pivotKeys,
            recordTitle: def.recordTitle,
        });
    }
}
function assertEmptyState(name, emptyState) {
    if (!emptyState)
        return;
    assertEmptyStateCopy(name, 'heading', emptyState.heading);
    assertEmptyStateCopy(name, 'description', emptyState.description);
    if (emptyState.icon !== undefined) {
        assertIconName(emptyState.icon, `defineResource("${name}").emptyState`);
    }
}
function assertEmptyStateCopy(name, field, value) {
    if (value === undefined)
        return;
    if (value.trim() !== '')
        return;
    throw new Error(`defineResource("${name}"): emptyState.${field} cannot be empty.`);
}
export function defineResource(config) {
    assertEmptyState(config.name, config.emptyState);
    // `filters()` builds new definitions on every read. Stamp the relation
    // key type each time, and validate once up front. A throw leaves every
    // filter as the failing call left it — defineResource does not rewrite them.
    const buildFilters = config.filters;
    const filters = buildFilters
        ? () => stampRelationFilters(buildFilters(filterFactories), config.source)
        : undefined;
    assertResourceFilters(filters?.() ?? [], config.source);
    assertRelations(config.name, config.source, config.relations);
    const columns = config.table?.() ?? [];
    assertColumnSummaries(config.name, columns, config.source.columnName?.bind(config.source));
    assertResourceGroups(config.name, columns, config.groups?.(), {
        columnName: config.source.columnName?.bind(config.source),
        assertGroup: config.source.assertGroup?.bind(config.source),
    });
    return {
        kind: 'resource',
        name: config.name,
        source: config.source,
        serialize: normalizeTransformer(config.transformer),
        validator: normalizeValidator(config.validator),
        form: config.form,
        table: config.table,
        groups: config.groups,
        emptyState: config.emptyState,
        filters,
        actions: config.actions,
        relations: config.relations,
        nav: config.nav,
        authorize: config.authorize,
        idKey: config.idKey ?? 'id',
        registrationIndex: 0,
    };
}
