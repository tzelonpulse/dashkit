// `.js` suffix: lucide-react has no exports map, so NodeNext cannot resolve the bare subpath.
import { dynamicIconImports, type IconName } from 'lucide-react/dynamic.js'

/** True when `name` is a Lucide icon the dynamic loader can fetch. */
export function isLucideIconName(name: string): name is IconName {
  return Object.hasOwn(dynamicIconImports, name)
}
