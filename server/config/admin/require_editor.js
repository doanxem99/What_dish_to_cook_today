const { verifyToken } = require('../../routes/api/verifyToken');

//Admins imply editor rights without holding the role themselves.
const isEditor = function(req) {
    return Array.isArray(req.roles)
        && (req.roles.includes('editor') || req.roles.includes('admin'));
};

const requireEditor = function(req, res, next) {
    verifyToken(req, res, function() {
        if (!isEditor(req)) {
            return res.status(403).send({ isSuccess: false, detail: 'Editor role required' });
        }
        return next();
    });
};

module.exports = { requireEditor, isEditor };
