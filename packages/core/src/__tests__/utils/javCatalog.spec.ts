import { mkdtempSync, rmSync, writeFileSync, renameSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from 'vitest'
import compileJavCatalog from '../../utils/javCatalog'

test('matches complete video codes and reloads a replaced index', () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), 'hlink-catalog-'))
  const index = path.join(temp, 'index.json')
  const put = (codes: Record<string, number[]>) => {
    writeFileSync(index + '.new', JSON.stringify({ version: 1, codes }))
    renameSync(index + '.new', index)
  }
  try {
    put({ MIAB: [88, 360], 'FC2-PPV': [3152570] })
    const match = compileJavCatalog(index)
    for (const name of [
      'MIAB-088-U.2024.1080p.mp4',
      'mixed/MIAB_360/video.mp4',
      'mixed/FC2-PPV-3152570.mkv',
    ]) {
      expect(match('/d/' + name, '/d')).toBe(true)
    }
    for (const name of [
      'MIAB-088.jpg',
      'MIAB-088/NTK-406.mp4',
      'MIAB-3600.mp4',
      'MIAB-088/mixed/video.mp4',
      'IKURI_1128/video.mp4',
      'XJX-625.mp4',
    ]) {
      expect(match('/d/' + name, '/d')).toBe(false)
    }
    put({ NTK: [406] })
    expect(compileJavCatalog(index)('/d/NTK-406.mp4', '/d')).toBe(true)
    expect(compileJavCatalog(index)('/d/MIAB-360.mp4', '/d')).toBe(false)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
})
