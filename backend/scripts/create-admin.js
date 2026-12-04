/**
 * Secure first SuperAdmin setup script.
 * Usage: node scripts/create-admin.js
 *
 * This is intentionally not exposed as a public API endpoint.
 */

const path = require('path');
const readline = require('readline');
const bcrypt = require('bcryptjs');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sql, poolPromise } = require('../db');

const BCRYPT_ROUNDS = 12;
const MIN_PASSWORD_LENGTH = 8;

function createInterface() {
    return readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
}

function askQuestion(rl, question) {
    return new Promise((resolve) => {
        rl.question(question, (answer) => resolve(answer));
    });
}

function askHidden(question) {
    return new Promise((resolve, reject) => {
        const stdin = process.stdin;
        const stdout = process.stdout;

        if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
            const rl = createInterface();
            rl.question(question, (answer) => {
                rl.close();
                resolve(answer);
            });
            return;
        }

        stdout.write(question);
        stdin.resume();
        stdin.setRawMode(true);
        stdin.setEncoding('utf8');

        let value = '';

        function cleanup() {
            stdin.setRawMode(false);
            stdin.pause();
            stdin.removeListener('data', onData);
        }

        function onData(char) {
            if (char === '\n' || char === '\r' || char === '\u0004') {
                cleanup();
                stdout.write('\n');
                resolve(value);
                return;
            }

            if (char === '\u0003') {
                cleanup();
                stdout.write('\n');
                reject(new Error('Cancelled by user'));
                return;
            }

            // Backspace / Delete
            if (char === '\u007f' || char === '\b') {
                if (value.length > 0) {
                    value = value.slice(0, -1);
                    stdout.clearLine(0);
                    stdout.cursorTo(0);
                    stdout.write(question + '*'.repeat(value.length));
                }
                return;
            }

            value += char;
            stdout.write('*');
        }

        stdin.on('data', onData);
    });
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function main() {
    console.log('===========================================');
    console.log(' Create first SuperAdmin account');
    console.log('===========================================\n');

    const rl = createInterface();

    try {
        const fullName = (await askQuestion(rl, 'Full name: ')).trim();
        const email = (await askQuestion(rl, 'Email address: ')).trim().toLowerCase();

        rl.close();

        if (!fullName) {
            throw new Error('Full name is required.');
        }

        if (!isValidEmail(email)) {
            throw new Error('A valid email address is required.');
        }

        const password = await askHidden('Password (hidden): ');
        const confirmPassword = await askHidden('Confirm password (hidden): ');

        if (!password || password.length < MIN_PASSWORD_LENGTH) {
            throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
        }

        if (password !== confirmPassword) {
            throw new Error('Passwords do not match.');
        }

        const pool = await poolPromise;

        const existing = await pool.request()
            .input('Email', sql.NVarChar(150), email)
            .query(`
                SELECT UserID
                FROM Users
                WHERE Email = @Email
            `);

        if (existing.recordset.length > 0) {
            throw new Error('A user with this email address already exists.');
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

        const result = await pool.request()
            .input('FullName', sql.NVarChar(150), fullName)
            .input('Email', sql.NVarChar(150), email)
            .input('PasswordHash', sql.NVarChar(255), passwordHash)
            .input('Role', sql.NVarChar(30), 'SuperAdmin')
            .query(`
                INSERT INTO Users (FullName, Email, PasswordHash, Role)
                OUTPUT
                    INSERTED.UserID,
                    INSERTED.FullName,
                    INSERTED.Email,
                    INSERTED.Role,
                    INSERTED.IsActive,
                    INSERTED.CreatedAt
                VALUES (@FullName, @Email, @PasswordHash, @Role)
            `);

        const user = result.recordset[0];

        console.log('\nSuperAdmin created successfully.');
        console.log(`UserID : ${user.UserID}`);
        console.log(`Name   : ${user.FullName}`);
        console.log(`Email  : ${user.Email}`);
        console.log(`Role   : ${user.Role}`);
        console.log('\nYou can now log in through the frontend login page.');
    } catch (error) {
        console.error(`\nFailed to create SuperAdmin: ${error.message}`);
        process.exitCode = 1;
    } finally {
        process.exit();
    }
}

main();
