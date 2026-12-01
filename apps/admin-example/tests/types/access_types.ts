import type { AccessFn, AccessResult, AuthorizeHook, CanFn } from '@tzelonpulse/dashkit'

/**
 * `any` is assignable both ways, so a plain annotation cannot see it.
 * `0 extends 1 & any` is true, and that makes `IsExact` false.
 */
export type IsAny<T> = 0 extends 1 & T ? true : false

type IsExact<A, B> =
  IsAny<A> extends true
    ? false
    : IsAny<B> extends true
      ? false
      : (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
        ? (<T>() => T extends B ? 1 : 2) extends <T>() => T extends A ? 1 : 2
          ? true
          : false
        : false

export type AssertExact<A, B> = IsExact<A, B> extends true ? true : never

/**
 * Typecheck fixture for CanFn vs AccessFn. Not a Japa test.
 * `tsc` compiles it. If CanFn started returning AccessResult, the
 * `@ts-expect-error` below would be unused and AssertExact would fail.
 * An object is always truthy, so that change would allow denied requests.
 */
function accessTypes(): void {
  type CanReturn = Awaited<ReturnType<CanFn>>
  const _canReturnsBoolean: AssertExact<CanReturn, boolean> = true

  type AccessReturn = Awaited<ReturnType<AccessFn>>
  const _accessReturnsResult: AssertExact<AccessReturn, AccessResult> = true

  const denial: AuthorizeHook = () => ({ allowed: false, message: 'Only drafts can be deleted' })
  const flag: AuthorizeHook = () => false
  const emptyMessage: AuthorizeHook = () => ({ allowed: false, message: '' })

  const booleanCan: CanFn = async () => false
  // @ts-expect-error CanFn returns a boolean; an access object would be truthy and allow a denial
  const objectCan: CanFn = async () => ({ allowed: false, message: 'Only drafts can be deleted' })

  void _canReturnsBoolean
  void _accessReturnsResult
  void denial
  void flag
  void emptyMessage
  void booleanCan
  void objectCan
}

void accessTypes
