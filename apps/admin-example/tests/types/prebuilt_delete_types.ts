import { actions, type ActionContext } from '@tzelonpulse/dashkit'
import type { AssertExact, IsAny } from './access_types.ts'

/**
 * Typecheck fixture for prebuilt delete hooks. Not a Japa test.
 * `actions.delete<Post>()` types the record. The default type argument
 * stays `any`, same as `action()`, so a missing field is allowed there
 * and rejected on the typed factory.
 */
interface Post {
  id: number
  title: string
}

function prebuiltDeleteTypes(): void {
  actions.delete<Post>().before((ctx) => {
    const title: string | undefined = ctx.record?.title
    const skipped: AssertExact<ActionContext<Post>['skipped'], number> = true
    const singular: AssertExact<ActionContext<Post>['resource']['labels']['singular'], string> = true
    void title
    void skipped
    void singular
    ctx.cancel('nope')
  })

  actions.bulkDelete<Post>().before((ctx) => {
    const first: string | undefined = ctx.records?.[0]?.title
    void first
  })

  actions.delete<Post>().before((ctx) => {
    // @ts-expect-error Post has title, not name
    void ctx.record?.name
  })

  actions.delete().before((ctx) => {
    const recordIsAny: AssertExact<IsAny<typeof ctx.record>, true> = true
    void recordIsAny
  })
}

void prebuiltDeleteTypes
