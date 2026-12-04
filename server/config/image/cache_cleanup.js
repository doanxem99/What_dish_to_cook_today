const path = require('path');

const CACHE_FOLDER = '.thumbs';
const CACHE_EXTENSIONS = new Set(['.webp', '.jpg']);

//Pure selector for the pruner: regular, non-symlink files with a cache extension, older than the cutoff.
const selectExpired = function(_entries, _cutoffMs) {
    if (!Number.isFinite(_cutoffMs)) {
        return [];
    }
    return _entries.filter((entry) => {
        if (!entry || !entry.stats || typeof entry.name !== 'string') {
            return false;
        }
        if (entry.stats.isSymbolicLink() || !entry.stats.isFile()) {
            return false;
        }
        if (!CACHE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
            return false;
        }
        return entry.stats.mtimeMs < _cutoffMs;
    });
};

//The pruner may only touch server/public/.thumbs, or a folder inside it.
//A relative target is server-relative, like the script's default, never cwd-relative.
const resolveCacheTarget = function(_serverRoot, _requested) {
    const root = path.resolve(_serverRoot, 'public', CACHE_FOLDER);
    if (_requested === undefined || _requested === null) {
        return root;
    }
    const target = path.isAbsolute(_requested)
        ? path.resolve(_requested)
        : path.resolve(_serverRoot, _requested);
    if (target !== root && !target.startsWith(root + path.sep)) {
        return null;
    }
    return target;
};

module.exports = {
    CACHE_EXTENSIONS,
    selectExpired,
    resolveCacheTarget
};
