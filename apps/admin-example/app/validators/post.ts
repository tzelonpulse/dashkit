import vine from '@vinejs/vine'

// Raw schemas — dashkit compiles them once at defineResource time
export const postValidator = vine.object({
  title: vine.string().trim().maxLength(255),
  // Fixture copy stays under 50. A longer value fails on the server.
  body: vine.string().maxLength(50).optional(),
  status: vine.enum(['draft', 'published']),
  publishedAt: vine
    .date({
      // datetime-local input shape + the transformer's full ISO output
      formats: ['YYYY-MM-DD[T]HH:mm', 'YYYY-MM-DD[T]HH:mm:ss', 'YYYY-MM-DD[T]HH:mm:ss.SSSZ'],
    })
    .nullable(),
  authorId: vine.number().positive().nullable().optional(),
  // temp token (upl_…) or permanent key — always a string (§11.2)
  coverImage: vine.string().nullable().optional(),
  featured: vine.boolean().optional(),
  allowComments: vine.boolean().optional(),
  visibility: vine.enum(['public', 'members', 'private']).optional(),
  tags: vine.array(vine.enum(['news', 'tips', 'release', 'deep-dive'])).optional(),
  internalRef: vine.string().nullable().optional(),
  blocks: vine
    .array(
      vine.object({
        type: vine.enum(['quote', 'image', 'text']),
        heading: vine.string().trim().minLength(1),
        body: vine.string().nullable().optional(),
      })
    )
    .maxLength(20)
    .optional(),
})

export const changeAuthorValidator = vine.object({
  authorId: vine.number().positive(),
})
