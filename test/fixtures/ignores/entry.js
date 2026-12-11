import 'os'
import 'node:os'
import 'dep-pkg'
import dataURL from 'data:text/javascript,export default import.meta.url'
import './local.js'

if (dataURL !== 'data:text/javascript,export default import.meta.url') {
  throw new Error('The data URL changed during resolution')
}

const encodedPackageURL = new URL('./%6eode_modules/dep-pkg/index.js', import.meta.url).href
const expectedPackageURL = process.execArgv.includes('--preserve-symlinks')
  ? encodedPackageURL
  : new URL('./node_modules/dep-pkg/index.js', import.meta.url).href
const resolvedPackageURL = import.meta.resolve(encodedPackageURL)
if (resolvedPackageURL !== expectedPackageURL) {
  throw new Error(`Expected the package URL to be ${expectedPackageURL}, got ${resolvedPackageURL}`)
}
await import(encodedPackageURL)

export default {}
