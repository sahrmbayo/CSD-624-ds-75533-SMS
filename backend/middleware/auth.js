const jwt = require('jsonwebtoken');

function authMiddleware(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({
            error: 'Access denied: no token provided'
        });
    }

    if (!process.env.JWT_SECRET) {
        console.error('JWT_SECRET is not configured');
        return res.status(500).json({
            error: 'Authentication is not configured correctly'
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        req.user = {
            userId: decoded.userId,
            email: decoded.email,
            role: decoded.role
        };

        next();
    } catch (err) {
        const message = err.name === 'TokenExpiredError'
            ? 'Token expired — please log in again'
            : 'Invalid token';

        return res.status(401).json({
            error: message
        });
    }
}

function authorizeRoles(...allowedRoles) {
    return function roleMiddleware(req, res, next) {
        if (!req.user || !req.user.role) {
            return res.status(401).json({
                error: 'Access denied: authentication required'
            });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                error: 'Access denied: insufficient permissions'
            });
        }

        next();
    };
}

module.exports = authMiddleware;
module.exports.authMiddleware = authMiddleware;
module.exports.authorizeRoles = authorizeRoles;
