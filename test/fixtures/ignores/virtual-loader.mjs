import { registerHooks } from 'node:module'

const virtualModules = new Map([
  ['virtual:invalid-url', 'file://[virtual'],
  ['virtual:invalid-encoding', 'file:///virtual/%FF.js'],
])
const virtualURLs = new Set(virtualModules.values())

registerHooks({
  resolve(specifier, context, nextResolve) {
    const url = virtualModules.get(specifier)
    if (url) return { url, format: 'module', shortCircuit: true }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (virtualURLs.has(url)) {
      return { format: 'module', source: 'export {}', shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})
