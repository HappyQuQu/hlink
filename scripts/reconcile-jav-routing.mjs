// Run inside hlink with the two complementary routing configurations.
import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import {
  config,
  getOriginalDestPath,
  validateFileFilter,
} from '/usr/local/lib/node_modules/hlink/node_modules/@hlink/core/lib/index.js'

const [javFile, otherFile, mode] = process.argv.slice(2)
const [jav, other] = await Promise.all([
  config.get(javFile),
  config.get(otherFile),
])
const sources = Object.keys(jav.pathsMapping)
assert.deepEqual([...sources].sort(), Object.keys(other.pathsMapping).sort())
const javMatch = validateFileFilter(jav.fileFilter)
const otherMatch = validateFileFilter(other.fileFilter)
const stats = { scanned: 0, jav: 0, xx: 0, toJav: 0, toXX: 0, moved: 0 }
const pending = []

async function* files(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* files(file)
    else if (entry.isFile()) yield file
  }
}

function destination(source, root, options) {
  return path.join(
    getOriginalDestPath(
      source,
      root,
      options.pathsMapping[root],
      options.keepDirStruct ?? true,
      options.mkdirIfSingle ?? true
    ),
    path.basename(source)
  )
}

async function identity(file) {
  try {
    const st = await fs.lstat(file, { bigint: true })
    return st.isFile() ? `${st.dev}:${st.ino}` : 'not a regular file'
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

for (const root of sources) {
  for await (const source of files(root)) {
    const toJav = javMatch(source, root)
    assert.notEqual(
      toJav,
      otherMatch(source, root),
      'filters must be complementary'
    )
    stats.scanned++
    stats[toJav ? 'jav' : 'xx']++
    const correct = toJav ? jav : other
    const previous = toJav ? other : jav
    const old = destination(source, root, previous)
    if (!(await identity(old))) continue
    const id = await identity(source)
    if (!id || (await identity(old)) !== id) continue
    const target = destination(source, root, correct)
    const existing = await identity(target)
    assert(
      !existing || existing === id,
      'refusing to replace a different target file'
    )
    stats[toJav ? 'toJav' : 'toXX']++
    pending.push({
      source,
      old,
      target,
      id,
      oldRoot: previous.pathsMapping[root],
    })
  }
}

if (mode === '--apply') {
  for (const { source, old, target, id, oldRoot } of pending) {
    if ((await identity(source)) !== id || (await identity(old)) !== id)
      continue
    await fs.mkdir(path.dirname(target), { recursive: true })
    try {
      await fs.link(source, target)
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
    }
    assert.equal(await identity(target), id)
    assert.equal(await identity(old), id)
    await fs.unlink(old)
    stats.moved++
    for (
      let dir = path.dirname(old);
      dir !== oldRoot;
      dir = path.dirname(dir)
    ) {
      try {
        await fs.rmdir(dir)
      } catch (error) {
        if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error
        break
      }
    }
  }
}
console.log(JSON.stringify(stats))
