//Safety gate for the removable demo activity seeder.
//No database or server call lives here, so the rules stay testable without MongoDB.

const DEMO_USERNAMES = ['demo_a', 'demo_b', 'demo_c', 'demo_d', 'demo_e'];
const DEMO_PASSWORD = 'DemoPass123!';

//The database name is the part after the first slash, before any query string.
const databaseNameOf = function(uri) {
    if (typeof uri !== 'string' || uri.trim() === '') {
        return '';
    }
    const withoutScheme = uri.trim().replace(/^mongodb(\+srv)?:\/\//i, '');
    const slash = withoutScheme.indexOf('/');
    if (slash === -1) {
        return '';
    }
    const name = withoutScheme.slice(slash + 1).split('?')[0];
    return decodeURIComponent(name);
};

//Every refusal is collected, so the operator sees each unmet gate at once.
const checkAllowance = function({ env = process.env, argv = [] } = {}) {
    const reasons = [];
    //A local Compose stack is production-shaped and keeps the stock database name.
    //The escape must still pass the two explicit switches below, so a stray run
    //cannot happen by accident; it is documented as dev-only.
    const escaped = String(env.DEMO_ACTIVITY_ESCAPE || '').trim().toLowerCase() === 'yes';
    if (!escaped && String(env.NODE_ENV || '').trim().toLowerCase() === 'production') {
        reasons.push('NODE_ENV is production; demo activity never runs there');
    }

    const databaseName = databaseNameOf(env.MONGODB_URI);
    if (!databaseName) {
        reasons.push('MONGODB_URI is not set or has no database name; point it at a demo or test database');
    } else if (!escaped && !/demo|test/i.test(databaseName)) {
        reasons.push(`database "${databaseName}" is not a demo or test database; its name must contain demo or test`);
    }

    if (String(env.DEMO_ACTIVITY || '').trim().toLowerCase() !== 'yes') {
        reasons.push('DEMO_ACTIVITY=yes is required');
    }
    if (!argv.includes('--confirm')) {
        reasons.push('--confirm is required');
    }

    return { ok: reasons.length === 0, reasons };
};

const isDemoUsername = function(username) {
    return DEMO_USERNAMES.includes(String(username || ''));
};

//The cleaner only ever sees rows the query already narrowed to this fixed list.
const demoAccounts = function(usernames) {
    return (usernames || []).filter(isDemoUsername);
};

const cleanQuery = function() {
    return { username: { $in: [...DEMO_USERNAMES] } };
};

module.exports = {
    DEMO_USERNAMES,
    DEMO_PASSWORD,
    databaseNameOf,
    checkAllowance,
    isDemoUsername,
    demoAccounts,
    cleanQuery
};
