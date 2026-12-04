const CUISINES = ['vietnamese', 'chinese', 'thai', 'korean', 'japanese'];

//Bad filter input is the client's fault, so answer 400 instead of the route's usual 500
const filterError = function(detail) {
    const err = new Error(detail);
    err.statusCode = 400;
    err.detail = detail;
    return err;
}

const truthy = function(value) {
    return value === '1' || value === 'true';
}

const parseFilters = function(query) {
    const filters = { cuisine: null, max_time: null, min_time: null, cookable: false, missing: null, photo: false, sort: 'match', limit: null };

    if (query.cuisine) {
        filters.cuisine = String(query.cuisine);
        if (!CUISINES.includes(filters.cuisine)) {
            throw filterError(`unknown cuisine "${filters.cuisine}"`);
        }
    }
    if (query.max_time !== undefined && query.max_time !== '') {
        filters.max_time = Number(query.max_time);
        if (!Number.isFinite(filters.max_time)) {
            throw filterError(`max_time must be a number, got "${query.max_time}"`);
        }
    }
    if (query.min_time !== undefined && query.min_time !== '') {
        filters.min_time = Number(query.min_time);
        if (!Number.isFinite(filters.min_time)) {
            throw filterError(`min_time must be a number, got "${query.min_time}"`);
        }
    }
    if (query.missing !== undefined && query.missing !== '') {
        filters.missing = Number(query.missing);
        if (!Number.isFinite(filters.missing) || filters.missing < 0) {
            throw filterError(`missing must be a non-negative number, got "${query.missing}"`);
        }
    }
    if (query.limit !== undefined && query.limit !== '') {
        const limit = Number(query.limit);
        if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
            throw filterError(`limit must be an integer from 1 to 100, got "${query.limit}"`);
        }
        filters.limit = limit;
    }
    filters.cookable = truthy(query.cookable);
    filters.photo = truthy(query.photo);
    if (['name', 'quickest', 'match', 'votes'].includes(query.sort)) {
        filters.sort = query.sort;
    }
    return filters;
}

const applyFilters = function(rows, filters) {
    const kept = rows.filter(row => {
        const meta = row.cuisine ? { cuisine: row.cuisine, cook_time_minutes: row.cook_time_minutes } : null;
        if (filters.cuisine && (!meta || meta.cuisine !== filters.cuisine)) {
            return false;
        }
        if (filters.max_time !== null && (!meta || !(meta.cook_time_minutes <= filters.max_time))) {
            return false;
        }
        if (filters.min_time !== null && (!meta || !(meta.cook_time_minutes >= filters.min_time))) {
            return false;
        }
        if (filters.cookable && row.missing_ids.length !== 0) {
            return false;
        }
        if (filters.missing !== null && row.missing_ids.length > filters.missing) {
            return false;
        }
        if (filters.photo && !row.profile_image) {
            return false;
        }
        return true;
    });

    let ordered;
    if (filters.sort === 'quickest') {
        ordered = kept.sort((a, b) => (a.cook_time_minutes == null ? Infinity : a.cook_time_minutes) - (b.cook_time_minutes == null ? Infinity : b.cook_time_minutes));
    } else if (filters.sort === 'name') {
        ordered = kept.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    } else if (filters.sort === 'votes') {
        ordered = kept.sort((a, b) => (b.points || 0) - (a.points || 0) || String(a.name).localeCompare(String(b.name)));
    } else {
        ordered = kept.sort((a, b) => b.match_count - a.match_count);
    }
    return filters.limit ? ordered.slice(0, filters.limit) : ordered;
}

module.exports = { parseFilters, applyFilters, filterError };
