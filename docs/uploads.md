# File uploads

Files are the one thing that can't ride a JSON form. Dashkit's design keeps them out of the form cycle entirely: **upload-first, reference by token, promote on save.** The field's value is *always a string* — which is why file fields work unchanged inside reactive forms and repeaters.

## The lifecycle

```
① PICK    user picks a file → immediate out-of-band multipart POST :prefix/uploads
          → temp storage + sidecar metadata (owner, 24h expiry)
          → responds { token: "upl_…", name, size, mime, previewUrl }
          → the FIELD VALUE becomes the token string

② FORM    values.coverImage = "upl_…"  — a plain string; validation, reactivity,
          repeaters all Just Work. A cancelled form does NOTHING: un-promoted
          temp files self-expire. Orphans are impossible by construction.

③ SAVE    on store/update, dashkit promotes the token → permanent key
          (e.g. "posts/ab12….jpg"), verifies the move landed (throws loudly
          on silent failure), and persists the key on the record.
          Replaced/removed files are deleted only AFTER the persist succeeds —
          explicit diffing, never garbage-collection guesswork.
```

## Declaring a file field

```ts
field.file('coverImage')
  .label('Cover image')
  .accept(['image/png', 'image/jpeg'])   // client-side accept hint
  .maxSizeKb(5120)
```

The matching validator entry is just a string:

```ts
coverImage: vine.string().nullable().optional(),   // token or permanent key
```

And the column is a string column. On edit, an unchanged value is the existing permanent key and promotion is a no-op.

## Storage & endpoints

Defaults (set by the provider): temp files in `tmp/dashkit_uploads/`, permanent files under `storage/uploads/`, 24-hour temp TTL, 25 MB request cap. Expired temp files are swept opportunistically on every new upload — no cron required.

| Endpoint | Purpose |
|---|---|
| `POST :prefix/uploads` | multipart single-file upload → token JSON |
| `GET :prefix/uploads/:token/preview` | stream a temp file (pre-save preview) |
| `GET :prefix/files/*` | serve a promoted file by permanent key (traversal-guarded) |

All sit inside the dashkit route group, i.e. behind whatever middleware you mounted it with.

## View pages

The file entry on the view page renders the image preview from the permanent key (`:prefix/files/<key>`).

## Current limitations

Single file per field (multiple = future array-of-tokens through the same lifecycle); no upload progress bar; file fields inside repeater rows store fine but aren't yet auto-promoted (top-level file fields only); direct-to-S3 presign is a planned swap of the upload endpoint that changes nothing else, thanks to the token indirection.
