import { Module } from 'node:module'
import { pathToFileURL } from 'node:url'
import { describe, expect, test } from 'vitest'
import { fixture, runHarness, toRelPaths } from './helpers.ts'

describe('deps tracking (native loader)', () => {
  test('tracks a directly-imported relative dependency', async () => {
    const { dependencies } = await runHarness(['single', fixture('basic/entry.js')])
    expect(toRelPaths(dependencies)).toStrictEqual(['basic/a.js'])
  })

  test('tracks dependencies transitively through the graph', async () => {
    const { dependencies } = await runHarness(['single', fixture('transitive/entry.js')])
    expect(toRelPaths(dependencies)).toStrictEqual([
      'transitive/a.js',
      'transitive/b.js',
      'transitive/nested/c.js',
    ])
  })

  for (const mode of ['single', 'single-off-thread']) {
    for (const { resolution, nodeArgs } of [
      { resolution: 'default resolution', nodeArgs: [] },
      { resolution: '--preserve-symlinks', nodeArgs: ['--preserve-symlinks'] },
    ]) {
      test(`ignores builtins, data URLs, and installed packages (${mode}, ${resolution})`, async () => {
        const { dependencies } = await runHarness([mode, fixture('ignores/entry.js')], nodeArgs)
        expect(toRelPaths(dependencies)).toStrictEqual(['ignores/local.js'])
      })
    }

    test(`tracks relative imports into node_modules (${mode})`, async () => {
      const { dependencies } = await runHarness([mode, fixture('ignores/relative-entry.js')])
      expect(toRelPaths(dependencies)).toStrictEqual([
        'ignores/node_modules/dep-pkg/index.js',
        'ignores/node_modules/dep-pkg/inner.js',
      ])
    })
  }

  test.skipIf(!('registerHooks' in Module))(
    'loads virtual file URLs provided by a custom resolver',
    async () => {
      const loader = pathToFileURL(fixture('ignores/virtual-loader.mjs')).href
      const { dependencies } = await runHarness(
        ['single', fixture('ignores/virtual-entry.js')],
        ['--import', loader],
      )
      expect(dependencies).toStrictEqual([])
    },
  )

  for (const mode of ['cachebust', 'cachebust-off-thread']) {
    test(`tracks a symlinked workspace package and preserves dependency queries (${mode})`, async () => {
      const { deps1, deps2, evalCount } = await runHarness([
        mode,
        fixture('workspace/app/entry.js'),
      ])
      const expected = [
        'workspace/my_node_modules/utils/index.js',
        'workspace/my_node_modules/utils/nested.js',
        'workspace/my_node_modules/utils/plugin.js',
      ]
      expect(toRelPaths(deps1)).toStrictEqual(expected)
      expect(toRelPaths(deps2)).toStrictEqual(expected)
      expect(evalCount).toBe(2)
    })

    test(`ignores workspace imports from a pnpm-installed package (${mode})`, async () => {
      const { deps1, deps2, evalCount } = await runHarness([
        mode,
        fixture('workspace/app/preset-entry.js'),
      ])
      expect(deps1).toStrictEqual([])
      expect(deps2).toStrictEqual([])
      expect(evalCount).toBe(1)
    })

    for (const kind of ['bare', 'relative']) {
      test(`tracks a CommonJS dependency and reuses its cached module (${mode}, ${kind})`, async () => {
        const { deps1, deps2, evalCount } = await runHarness([
          mode,
          fixture('workspace/app', `commonjs-${kind}-entry.js`),
        ])
        const expected = ['workspace/my_node_modules/utils-commonjs/index.cjs']
        expect(toRelPaths(deps1)).toStrictEqual(expected)
        expect(toRelPaths(deps2)).toStrictEqual(expected)
        expect(evalCount).toBe(1)
      })
    }
  }

  test('deduplicates a diamond dependency', async () => {
    const { dependencies } = await runHarness(['single', fixture('diamond/entry.js')])
    // c.js is imported by both a.js and b.js but must appear only once
    expect(toRelPaths(dependencies)).toStrictEqual(['diamond/a.js', 'diamond/b.js', 'diamond/c.js'])
  })

  test('keeps concurrent collects isolated by context', async () => {
    const { a, b } = await runHarness([
      'concurrent',
      fixture('concurrent/a/entry.js'),
      fixture('concurrent/b/entry.js'),
    ])
    expect(toRelPaths(a)).toStrictEqual(['concurrent/a/x.js', 'concurrent/shared.js'])
    expect(toRelPaths(b)).toStrictEqual(['concurrent/b/y.js', 'concurrent/shared.js'])
  })

  test('re-imports (does not serve a cached module) on a new collect', async () => {
    const { deps1, deps2, evalCount } = await runHarness([
      'cachebust',
      fixture('cachebust/entry.js'),
    ])
    expect(toRelPaths(deps1)).toStrictEqual(['cachebust/a.js'])
    expect(toRelPaths(deps2)).toStrictEqual(['cachebust/a.js'])
    // distinct time => distinct URL => the entry is evaluated twice
    expect(evalCount).toBe(2)
  })

  test('does not track deps imported after the entry finishes evaluating', async () => {
    const { dependencies } = await runHarness(['lazy', fixture('lazy/entry.js')])
    // eager.js is tracked; the deferred dynamic import of lazy-dep.js is not
    expect(toRelPaths(dependencies)).toStrictEqual(['lazy/eager.js'])
  })
})
