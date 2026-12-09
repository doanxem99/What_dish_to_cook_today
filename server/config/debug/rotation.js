const fs = require('fs');
const path = require('path');

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_KEEP = 5;

//A missing or nonsense value falls back to the default; a log limit of zero would disable logging.
const positiveInt = function(value, fallback) {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

//Read once at init: an operator restarts the server to change a limit.
const readLimits = function(env) {
    const source = env || {};
    return {
        maxBytes: positiveInt(source.LOG_MAX_BYTES, DEFAULT_MAX_BYTES),
        keep: positiveInt(source.LOG_KEEP, DEFAULT_KEEP)
    };
};

//The whole rotation decision: no fs, so a test covers every boundary.
const shouldRotate = function(size, maxBytes) {
    if (!Number.isFinite(size) || !Number.isFinite(maxBytes) || maxBytes <= 0) {
        return false;
    }
    return size >= maxBytes;
};

//Pure plan. Execution order matters: delete the oldest first, then shift down, so no file is overwritten.
//names is the directory listing (base names), so a lowered keep also drops leftover higher numbers.
const planRotation = function(filePath, keep, names) {
    const empty = { remove: [], moves: [] };
    if (!Number.isInteger(keep) || keep < 1) {
        return empty;
    }
    const present = new Set(names || []);
    const remove = [];
    const moves = [];
    const suffix = `${path.basename(filePath)}.`;
    for (const name of present) {
        if (name.startsWith(suffix)) {
            const index = Number.parseInt(name.slice(suffix.length), 10);
            if (Number.isInteger(index) && index >= keep) {
                remove.push(path.join(path.dirname(filePath), name));
            }
        }
    }
    for (let index = keep - 1; index >= 1; index -= 1) {
        const from = `${filePath}.${index}`;
        if (present.has(`${suffix}${index}`)) {
            moves.push({ from, to: `${filePath}.${index + 1}` });
        }
    }
    if (present.has(path.basename(filePath))) {
        moves.push({ from: filePath, to: `${filePath}.1` });
    }
    return { remove, moves };
};

const rotateFile = function(filePath, keep) {
    const dir = path.dirname(filePath);
    let names = [];
    try {
        names = fs.readdirSync(dir);
    } catch (error) {
        return { remove: [], moves: [] };
    }
    const plan = planRotation(filePath, keep, names);
    for (const name of plan.remove) {
        fs.rmSync(name, { force: true });
    }
    for (const move of plan.moves) {
        fs.renameSync(move.from, move.to);
    }
    return plan;
};

module.exports = {
    DEFAULT_MAX_BYTES,
    DEFAULT_KEEP,
    readLimits,
    shouldRotate,
    planRotation,
    rotateFile
};
