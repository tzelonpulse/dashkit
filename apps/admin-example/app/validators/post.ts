import vine from '@vinejs/vine'

export const postValidator = vine.compile(
  vine.object({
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
)
