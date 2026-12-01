import type { ApiResponse } from '@japa/api-client'
import type { FormSchema } from '@tzelonpulse/dashkit'
import {
  assertActionAvailable,
  assertActionDisabled,
  assertActionHidden,
  assertFieldVisible,
  assertFormHasField,
  assertRowsInclude,
  assertTableHasColumns,
} from '@tzelonpulse/dashkit/testing'
import type { AssertExact, IsAny } from './access_types.ts'

/**
 * Typecheck fixture. Not a Japa test. `res.inertiaProps.table` is passed
 * with no cast. The helper parameters stay `TableSchema` and `FormSchema`.
 */
function testingHelpers(res: ApiResponse, form: FormSchema): void {
  assertTableHasColumns(res.inertiaProps.table, ['title', 'status'])
  assertRowsInclude(res.inertiaProps.table, [{ id: 1, title: 'Hello' }])
  assertActionAvailable(res.inertiaProps.table, 'delete', 1)
  assertActionDisabled(res.inertiaProps.table, 'delete', 1, 'Only drafts can be deleted')
  assertActionHidden(res.inertiaProps.table, 'publish', 1)
  assertFormHasField(res.inertiaProps.schema, 'title')
  assertFieldVisible(res.inertiaProps.schema, 'title')
  assertActionAvailable(res.inertiaProps.schema, 'changeAuthor')
  assertActionDisabled(form, 'delete', 'Only drafts can be deleted')
  // @ts-expect-error a form takes the tooltip message, not a row id
  assertActionDisabled(form, 'delete', 7)

  type TableArg = Parameters<typeof assertTableHasColumns>[0]
  type FormArg = Parameters<typeof assertFormHasField>[0]
  const _tableIsNotAny: AssertExact<IsAny<TableArg>, false> = true
  const _formIsNotAny: AssertExact<IsAny<FormArg>, false> = true
  void _tableIsNotAny
  void _formIsNotAny
}

void testingHelpers
