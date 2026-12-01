/**
 * One-line Bouncer integration: `authorize: bouncerPolicy(PostPolicy)`.
 * Ability names map straight onto policy methods — viewAny(user),
 * view/update/delete(user, record), create(user), actionName(user, record).
 * Structural ctx.bouncer access keeps @adonisjs/bouncer optional; a host
 * without the initialize middleware FAILS CLOSED.
 *
 * `allows()` only returns a boolean, so this calls `execute()` and reads
 * `AuthorizationResponse`. A plain `false` from the policy becomes a denial
 * with no message (Bouncer does not fill one in). Only `AuthorizationResponse.deny('…')`
 * — a non-empty `message` — is passed through, so a tooltip is never a generic
 * denial string the policy did not write.
 */
const POLICY = Symbol.for('dashkit.bouncerPolicy');
export function bouncerPolicy(policy) {
    const hook = async ({ http, ability, record, args: extra }) => {
        const bouncer = http.bouncer;
        if (!bouncer)
            return { allowed: false };
        const args = [];
        if (record !== undefined && record !== null)
            args.push(record);
        if (extra?.length)
            args.push(...extra);
        const response = await bouncer.with(policy).execute(ability, ...args);
        if (response.authorized)
            return { allowed: true };
        if (typeof response.message === 'string' && response.message !== '') {
            return { allowed: false, message: response.message };
        }
        return { allowed: false };
    };
    Object.defineProperty(hook, POLICY, { value: policy });
    return hook;
}
/**
 * Bouncer's `#isPolicyAClass` accepts a function only when its source starts
 * with `class`. A lazy `() => import(...)` fails that test and has no policy
 * prototype to inspect, so callers must execute the named ability.
 */
function isPolicyClass(policy) {
    if (typeof policy !== 'function')
        return false;
    return /^class(\s+|{)/.test(Function.prototype.toString.call(policy));
}
/**
 * How `attach` / `detach` should be authorized.
 * `defined` — the policy class has the method.
 * `missing` — `bouncerPolicy` was given a class without it, so callers use `update`.
 * `custom` — a plain hook, no hook, or a lazy importer. Callers use the ability name.
 */
export function policyMethod(hook, ability) {
    if (!hook)
        return 'custom';
    const policy = hook[POLICY];
    if (!isPolicyClass(policy))
        return 'custom';
    const methods = policy.prototype;
    if (typeof methods[ability] === 'function')
        return 'defined';
    return 'missing';
}
