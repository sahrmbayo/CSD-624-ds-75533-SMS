const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { sql, poolPromise } = require('../db');

const router = express.Router();

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const email = typeof req.body.email === 'string'
            ? req.body.email.trim().toLowerCase()
            : '';
        const password = typeof req.body.password === 'string'
            ? req.body.password
            : '';

        if (!email || !password) {
            return res.status(400).json({
                error: 'Email and password are required'
            });
        }

        if (!isValidEmail(email)) {
            return res.status(400).json({
                error: 'Email address is invalid'
            });
        }

        if (!process.env.JWT_SECRET) {
            console.error('JWT_SECRET is not configured');
            return res.status(500).json({
                error: 'Authentication is not configured correctly'
            });
        }

        const pool = await poolPromise;

        const result = await pool.request()
            .input('Email', sql.NVarChar(150), email)
            .query(`
                SELECT
                    UserID,
                    FullName,
                    Email,
                    PasswordHash,
                    Role,
                    IsActive
                FROM Users
                WHERE Email = @Email
            `);

        const user = result.recordset[0];

        if (!user) {
            return res.status(401).json({
                error: 'Invalid email or password'
            });
        }

        if (!user.IsActive) {
            return res.status(403).json({
                error: 'Account is inactive. Contact an administrator.'
            });
        }

        const passwordMatches = await bcrypt.compare(password, user.PasswordHash);

        if (!passwordMatches) {
            return res.status(401).json({
                error: 'Invalid email or password'
            });
        }

        const token = jwt.sign(
            {
                userId: user.UserID,
                email: user.Email,
                role: user.Role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || '8h'
            }
        );

        return res.json({
            message: 'Login successful',
            token,
            user: {
                userId: user.UserID,
                fullName: user.FullName,
                email: user.Email,
                role: user.Role
            }
        });
    } catch (error) {
        console.error('POST /api/auth/login failed:', error);
        return res.status(500).json({
            error: 'Login failed'
        });
    }
});

module.exports = router;
