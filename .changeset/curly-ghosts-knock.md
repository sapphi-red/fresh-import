---
"fresh-import": minor
---

Track statically imported packages that resolve outside `node_modules`, including linked workspace packages. `freshImport()` now includes their files in `dependencies` and re-evaluates their ESM modules on each call. CommonJS dependencies continue to use Node's shared cache.
