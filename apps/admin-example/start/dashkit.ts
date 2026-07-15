/*
|--------------------------------------------------------------------------
| Dashkit resources
|--------------------------------------------------------------------------
|
| Register admin resources with dashkit. This preload runs after all
| providers have booted, mirroring how start/events.ts registers listeners.
|
*/

import PostResource from '#admin/resources/post_resource'
import dashkit from 'dashkit/services/main'

dashkit.register([PostResource])
