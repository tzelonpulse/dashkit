import vine from '@vinejs/vine'

// Raw schemas — dashkit compiles them once at defineResource time
export const postValidator = vine.object({
  title: vine.string().trim().maxLength(255),
  body: vine.string().optional(),
  status: vine.enum(['draft', 'published']),
  publishedAt: vine
    .date({
      // datetime-local input shape + the transformer's full ISO output
      formats: ['YYYY-MM-DD[T]HH:mm', 'YYYY-MM-DD[T]HH:mm:ss', 'YYYY-MM-DD[T]HH:mm:ss.SSSZ'],
    })
    .nullable(),
  authorId: vine.number().positive().nullable().optional(),
})

export const changeAuthorValidator = vine.object({
  authorId: vine.number().positive(),
})
