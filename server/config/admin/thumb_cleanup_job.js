const fs = require('fs');
const path = require('path');
const { selectExpired, resolveCacheTarget } = require('../image/cache_cleanup');

const DEFAULT_DAYS = 30;
const DEFAULT_HOURS = 24;
//The scheduler compares a timestamp, so it can tick often and still enqueue once a day.
const CHECK_MS = 60 * 1000;

const positiveOrZero = function(value, fallback, integer) {
    const parsed = integer ? Number.parseInt(value, 10) : Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
        return fallback;
    }
    return parsed;
};

const readConfig = function(env) {
    const source = env || {};
    return {
        days: positiveOrZero(source.THUMB_CLEANUP_DAYS, DEFAULT_DAYS, true),
        hours: positiveOrZero(source.THUMB_CLEANUP_HOURS, DEFAULT_HOURS, false)
    };
};

//Pure: zero hours disables the scheduler, per the brief.
const decideSchedule = function(input) {
    if (!(input.intervalHours > 0)) {
        return false;
    }
    if (input.activeJob || input.maintenance) {
        return false;
    }
    if (input.lastEnqueuedAt === null || input.lastEnqueuedAt === undefined) {
        return true;
    }
    return input.now - input.lastEnqueuedAt >= input.intervalHours * 60 * 60 * 1000;
};

//Enqueue side effect is injected, so the test never needs a database.
const runScheduleCheck = async function(options) {
    const config = readConfig(options.env);
    if (!decideSchedule({
        now: options.now,
        lastEnqueuedAt: options.state.lastEnqueuedAt,
        intervalHours: config.hours,
        activeJob: options.activeJob,
        maintenance: options.maintenance
    })) {
        return null;
    }
    const job = await options.enqueue(config.days);
    options.state.lastEnqueuedAt = options.now;
    return job;
};

//The job handler and the CLI share selectExpired; only the walk differs from the mjs script.
const runPrune = function(options) {
    const target = options.target;
    const now = options.now === undefined ? Date.now() : options.now;
    const days = Number.isFinite(options.days) && options.days >= 0 ? options.days : DEFAULT_DAYS;
    if (!fs.existsSync(target)) {
        return { removed: 0, bytes: 0 };
    }

    const entries = fs.readdirSync(target, { withFileTypes: true }).map((dirent) => ({
        name: dirent.name,
        //lstat, not stat: a symlink must never be treated as its target.
        stats: fs.lstatSync(path.join(target, dirent.name))
    }));
    const cutoff = now - days * 24 * 60 * 60 * 1000;
    const expired = selectExpired(entries, cutoff);

    let bytes = 0;
    for (const entry of expired) {
        bytes += entry.stats.size;
        fs.unlinkSync(path.join(target, entry.name));
    }
    return { removed: expired.length, bytes };
};

const runJob = function(job, options) {
    const config = readConfig(process.env);
    const days = job && job.payload && Number.isFinite(job.payload.days) ? job.payload.days : config.days;
    //Tests pass a temp directory; production always resolves the fixed cache root.
    const target = options && options.target
        ? path.resolve(options.target)
        : resolveCacheTarget(path.join(__dirname, '..', '..'));
    const result = runPrune({ target, days, now: Date.now() });
    return `removed ${result.removed} file(s), ${result.bytes} byte(s)`;
};

//A restart must not look like a missed day: seed from the newest row, not from the process start.
const seedState = async function(state, options) {
    const newest = await options.findNewest();
    state.lastEnqueuedAt = newest && newest.created_at
        ? new Date(newest.created_at).getTime()
        : options.now;
    return state.lastEnqueuedAt;
};

//Registered lazily by jobs.js, so this file can require jobs without a cycle.
const startScheduler = async function() {
    const { collections } = require('../database/connection');
    const jobs = require('./jobs');
    const maintenance = require('./maintenance');
    const state = { lastEnqueuedAt: null };

    try {
        await seedState(state, {
            now: Date.now(),
            findNewest: () => collections.AdminJob.findOne({ type: 'thumb_cleanup' })
                .sort({ created_at: -1 })
                .select('created_at')
                .lean()
        });
    } catch (error) {
        //Without a timestamp the first tick would prune on every boot; wait a full interval instead.
        state.lastEnqueuedAt = Date.now();
        console.error(`Cannot seed the thumb cleanup schedule: ${error.message}`);
    }

    const tick = function() {
        return (async () => {
            const activeJob = (await collections.AdminJob.countDocuments({
                type: 'thumb_cleanup',
                status: { $in: ['queued', 'running'] }
            })) > 0;
            const maintenanceActive = await maintenance.isMaintenance();
            return runScheduleCheck({
                now: Date.now(),
                env: process.env,
                state,
                activeJob,
                //A restore sets the flag, so this is the "not during a restore" guard too.
                maintenance: maintenanceActive,
                enqueue: (days) => jobs.enqueueJob('thumb_cleanup', null, { days })
            });
        })().catch((error) => {
            console.error(`Thumb cleanup scheduler error: ${error.message}`);
        });
    };

    const timer = setInterval(tick, CHECK_MS);
    timer.unref();
    tick();
    return timer;
};

module.exports = {
    DEFAULT_DAYS,
    DEFAULT_HOURS,
    readConfig,
    decideSchedule,
    runScheduleCheck,
    seedState,
    runPrune,
    runJob,
    startScheduler
};
