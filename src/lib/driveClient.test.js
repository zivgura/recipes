import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('./docxRecipe.js', () => ({
  // The "file bytes" in these tests are just the file id as text.
  recipeFromDocxArrayBuffer: async (id, name) => ({ id, title: name })
}))

import {
  createLimiter,
  listDocxFilesInFolder,
  loadRecipesFromDriveOAuthFolder
} from './driveClient.js'
import { DriveAccessError } from './driveErrors.js'

const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const FOLDER = 'application/vnd.google-apps.folder'
const doc = id => ({ id, name: `${id}.docx`, mimeType: DOCX })
const folder = id => ({ id, name: id, mimeType: FOLDER })

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })

/**
 * Fake Drive. `tree` maps folder id -> list of children. `delay(id)` lets a test
 * make some downloads slower than others.
 */
function installFakeDrive(tree, { delay = () => 0, onDownload } = {}) {
  let active = 0
  const stats = { maxActive: 0, downloads: 0, lists: 0 }
  globalThis.fetch = vi.fn(async input => {
    const u = new URL(String(input))
    const m = u.pathname.match(/\/files\/(.+)$/)
    if (!m) {
      stats.lists++
      const parent = /'([^']+)' in parents/.exec(u.searchParams.get('q'))[1]
      return json({ files: tree[parent] || [] })
    }
    const id = decodeURIComponent(m[1])
    active++
    stats.downloads++
    stats.maxActive = Math.max(stats.maxActive, active)
    await new Promise(r => setTimeout(r, delay(id)))
    active--
    if (onDownload) {
      const res = onDownload(id)
      if (res) return res
    }
    return new Response(new TextEncoder().encode(id))
  })
  return stats
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('createLimiter', () => {
  it('never runs more than `max` tasks at once and finishes them all', async () => {
    const run = createLimiter(3)
    let active = 0
    let peak = 0
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        run(async () => {
          active++
          peak = Math.max(peak, active)
          await new Promise(r => setTimeout(r, 5))
          active--
          return i
        })
      )
    )
    expect(peak).toBe(3)
    expect(results).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('keeps going after a task fails', async () => {
    const run = createLimiter(1)
    const bad = run(async () => {
      throw new Error('boom')
    })
    const good = run(async () => 'ok')
    await expect(bad).rejects.toThrow('boom')
    await expect(good).resolves.toBe('ok')
  })
})

describe('listDocxFilesInFolder', () => {
  it('follows nextPageToken and splits files from folders', async () => {
    const pages = [
      { files: [doc('a'), folder('sub')], nextPageToken: 'p2' },
      {
        files: [
          doc('b'),
          { id: 'x', name: 'x.pdf', mimeType: 'application/pdf' }
        ]
      }
    ]
    const seen = []
    globalThis.fetch = vi.fn(async input => {
      const u = new URL(String(input))
      seen.push(u.searchParams.get('pageToken'))
      return json(pages[seen.length - 1])
    })
    const { files, folders } = await listDocxFilesInFolder('root', 'tok')
    expect(files.map(f => f.id)).toEqual(['a', 'b'])
    expect(folders.map(f => f.id)).toEqual(['sub'])
    expect(seen).toEqual([null, 'p2'])
  })
})

describe('loadRecipesFromDriveOAuthFolder', () => {
  it('keeps listing order even when later files finish first', async () => {
    installFakeDrive(
      { root: [doc('a'), doc('b'), doc('c')] },
      { delay: id => ({ a: 30, b: 15, c: 0 })[id] }
    )
    const { recipes } = await loadRecipesFromDriveOAuthFolder('root', 'tok')
    expect(recipes.map(r => r.id)).toEqual(['a', 'b', 'c'])
  })

  it('puts root files before subfolder files, subfolders in listing order', async () => {
    installFakeDrive(
      {
        root: [folder('s1'), doc('r1'), folder('s2'), doc('r2')],
        s1: [doc('s1a'), doc('s1b')],
        s2: [doc('s2a')]
      },
      // make the subfolders' files arrive first
      { delay: id => (id.startsWith('r') ? 20 : 0) }
    )
    const { recipes } = await loadRecipesFromDriveOAuthFolder('root', 'tok')
    expect(recipes.map(r => r.id)).toEqual(['r1', 'r2', 's1a', 's1b', 's2a'])
  })

  it('downloads in parallel but caps concurrency at 8', async () => {
    const stats = installFakeDrive(
      { root: Array.from({ length: 30 }, (_, i) => doc(`f${i}`)) },
      { delay: () => 5 }
    )
    const { recipes } = await loadRecipesFromDriveOAuthFolder('root', 'tok')
    expect(recipes).toHaveLength(30)
    expect(stats.maxActive).toBe(8)
  })

  it('shares the pool between folders (no per-folder waiting)', async () => {
    const stats = installFakeDrive(
      {
        root: [folder('a'), folder('b'), doc('r1')],
        a: Array.from({ length: 6 }, (_, i) => doc(`a${i}`)),
        b: Array.from({ length: 6 }, (_, i) => doc(`b${i}`))
      },
      { delay: () => 10 }
    )
    await loadRecipesFromDriveOAuthFolder('root', 'tok')
    expect(stats.maxActive).toBeGreaterThan(6) // files from both folders overlap
    expect(stats.maxActive).toBeLessThanOrEqual(8)
  })

  it('reports progress as recipes arrive, always in final order', async () => {
    installFakeDrive(
      { root: Array.from({ length: 12 }, (_, i) => doc(`f${i}`)) },
      { delay: id => (Number(id.slice(1)) % 4) * 90 + 20 }
    )
    const snapshots = []
    const { recipes } = await loadRecipesFromDriveOAuthFolder('root', 'tok', {
      onProgress: list => snapshots.push(list.map(r => r.id))
    })
    expect(snapshots.length).toBeGreaterThan(1)
    // Each snapshot is a growing, correctly ordered subset of the final list.
    const finalIds = recipes.map(r => r.id)
    for (const snap of snapshots) {
      expect(snap).toEqual(finalIds.filter(id => snap.includes(id)))
    }
    for (let i = 1; i < snapshots.length; i++) {
      expect(snapshots[i].length).toBeGreaterThanOrEqual(
        snapshots[i - 1].length
      )
    }
    expect(snapshots[0].length).toBeLessThan(12)
  })

  it('stops following subfolders past the depth limit', async () => {
    installFakeDrive({
      root: [folder('d1')],
      d1: [doc('x1'), folder('d2')],
      d2: [doc('x2'), folder('d3')],
      d3: [doc('x3'), folder('d4')],
      d4: [doc('x4')]
    })
    const { recipes } = await loadRecipesFromDriveOAuthFolder('root', 'tok')
    expect(recipes.map(r => r.id)).toEqual(['x1', 'x2', 'x3'])
  })

  it('does not loop forever on a folder that contains itself', async () => {
    installFakeDrive({ root: [doc('a'), folder('root')] })
    const { recipes } = await loadRecipesFromDriveOAuthFolder('root', 'tok')
    expect(recipes.map(r => r.id)).toEqual(['a'])
  })

  it('rejects with a DriveAccessError and stops reporting progress', async () => {
    installFakeDrive(
      { root: [doc('a'), doc('b')] },
      {
        delay: id => (id === 'a' ? 0 : 40),
        onDownload: id =>
          id === 'a' ? new Response('', { status: 404 }) : null
      }
    )
    const onProgress = vi.fn()
    await expect(
      loadRecipesFromDriveOAuthFolder('root', 'tok', { onProgress })
    ).rejects.toBeInstanceOf(DriveAccessError)
    await new Promise(r => setTimeout(r, 150))
    expect(onProgress).not.toHaveBeenCalled()
  })

  it('retries a rate-limited (429) download and then succeeds', async () => {
    vi.useFakeTimers()
    let calls = 0
    installFakeDrive(
      { root: [doc('a')] },
      {
        onDownload: () =>
          ++calls === 1
            ? new Response('', { status: 429, headers: { 'retry-after': '1' } })
            : null
      }
    )
    const p = loadRecipesFromDriveOAuthFolder('root', 'tok')
    await vi.advanceTimersByTimeAsync(2000)
    const { recipes } = await p
    expect(recipes.map(r => r.id)).toEqual(['a'])
    expect(calls).toBe(2)
  })

  it('gives up after repeated server errors', async () => {
    vi.useFakeTimers()
    installFakeDrive(
      { root: [doc('a')] },
      { onDownload: () => new Response('nope', { status: 503 }) }
    )
    const p = loadRecipesFromDriveOAuthFolder('root', 'tok')
    const assertion = expect(p).rejects.toThrow(/503/)
    await vi.advanceTimersByTimeAsync(10_000)
    await assertion
  })
})
