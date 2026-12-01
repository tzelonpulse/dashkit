/*
|--------------------------------------------------------------------------
| Dashkit resources
|--------------------------------------------------------------------------
|
| Register admin resources with dashkit. This preload runs after all
| providers have booted, mirroring how start/events.ts registers listeners.
|
*/

import { demoWidgets } from '#admin/dashboard'
import SettingsPage from '#admin/pages/settings_page'
import CommentResource from '#admin/resources/comment_resource'
import PostResource from '#admin/resources/post_resource'
import ProductResource from '#admin/resources/product_resource'
import TagResource from '#admin/resources/tag_resource'
import VendorResource from '#admin/resources/vendor_resource'
import dashkit from '@tzelonpulse/dashkit/services/main'

dashkit.register([
  PostResource,
  CommentResource,
  ProductResource,
  TagResource,
  VendorResource,
  SettingsPage,
])

dashkit.dashboard(demoWidgets)
