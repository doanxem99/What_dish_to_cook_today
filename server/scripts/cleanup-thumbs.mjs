//Prune rendered thumbnails from server/public/.thumbs by age.
//
//Usage:
//  node scripts/cleanup-thumbs.mjs [--days=30] [--all] [--dry-run] [--dir=<path>]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { selectExpired, resolveCacheTarget } = require('../config/image/cache_cleanup.js')

const here = path.dirname(fileURLToPath(import.meta.url))
const serverRoot = path.join(here, '..')
const cacheRoot = resolveCacheTarget(serverRoot)
const USAGE = 'Usage: node scripts/cleanup-thumbs.mjs [--days=30] [--all] [--dry-run] [--dir=<path>]'

const options = { days: 30, all: false, dryRun: false, dir: undefined }

const fail = function(_message) {
    console.error(_message)
    console.error(USAGE)
    process.exit(2)
}

for (const arg of process.argv.slice(2)) {
    if (arg === '--all') {
        options.all = true
    } else if (arg === '--dry-run') {
        options.dryRun = true
    } else if (arg.startsWith('--days=')) {
        const value = Number(arg.slice('--days='.length))
        if (!Number.isFinite(value) || value < 0) {
            fail('--days must be a non-negative number')
        }
        options.days = value
    } else if (arg.startsWith('--dir=')) {
        options.dir = arg.slice('--dir='.length)
    } else if (arg === '--help' || arg === '-h') {
        console.log(USAGE)
        process.exit(0)
    } else {
        fail('Unknown argument: ' + arg)
    }
}

const target = resolveCacheTarget(serverRoot, options.dir)
if (!target) {
    console.error('Refusing to clean ' + options.dir + ': target must stay inside ' + cacheRoot)
    process.exit(1)
}

//A symlink inside the cache folder must not redirect the prune elsewhere.
if (options.dir !== undefined && fs.existsSync(target)) {
    const realRoot = fs.realpathSync(cacheRoot)
    const realTarget = fs.realpathSync(target)
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + path.sep)) {
        console.error('Refusing to clean ' + target + ': resolves outside ' + realRoot)
        process.exit(1)
    }
}

if (!fs.existsSync(target)) {
    console.log('No cache folder at ' + target + '; nothing to remove.')
    process.exit(0)
}

const entries = fs.readdirSync(target, { withFileTypes: true }).map((dirent) => {
    //lstat, not stat: a symlink must never be treated as its target.
    return { name: dirent.name, stats: fs.lstatSync(path.join(target, dirent.name)) }
})
const cutoff = options.all ? Number.MAX_SAFE_INTEGER : Date.now() - options.days * 24 * 60 * 60 * 1000
const expired = selectExpired(entries, cutoff)

let bytes = 0
for (const entry of expired) {
    bytes += entry.stats.size
    if (!options.dryRun) {
        fs.unlinkSync(path.join(target, entry.name))
    }
    console.log((options.dryRun ? 'Would remove ' : 'Removed ') + entry.name)
}
console.log((options.dryRun ? 'Would remove ' : 'Removed ') + expired.length + ' file(s), ' + bytes + ' byte(s).')
