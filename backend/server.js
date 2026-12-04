const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { poolPromise } = require('./db');

const app = express();

app.use(cors());
app.use(express.json());

const authMiddleware = require('./middleware/auth');
const authRouter = require('./routes/auth');
const studentsRouter = require('./routes/students');
const dashboardRouter = require('./routes/dashboard');
const coursesRouter = require('./routes/courses');
const enrolmentsRouter = require('./routes/enrolments');
const gradesRouter = require('./routes/grades');
const attendanceRouter = require('./routes/attendance');
const libraryRouter = require('./routes/library');
const feesRouter = require('./routes/fees');

// Test route
app.get('/', (req, res) => {
    res.json({
        message: 'Student Management System API is running!'
    });
});

// Database test route
app.get('/api/test-db', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(
            'SELECT DB_NAME() AS databaseName'
        );

        res.json({
            message: 'Database connected successfully!',
            database: result.recordset[0].databaseName
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: 'Database connection failed'
        });
    }
});

// Protected test route
app.get('/api/protected', authMiddleware, (req, res) => {
    res.json({
        message: 'You have accessed a protected route!',
        user: req.user
    });
});

// Authentication routes
app.use('/api/auth', authRouter);

// Protected application routes
app.use('/api/dashboard', authMiddleware, dashboardRouter);
app.use('/api/students', authMiddleware, studentsRouter);
app.use('/api/courses', authMiddleware, coursesRouter);
app.use('/api/enrolments', authMiddleware, enrolmentsRouter);
app.use('/api/grades', authMiddleware, gradesRouter);
app.use('/api/attendance', authMiddleware, attendanceRouter);
app.use('/api/library', authMiddleware, libraryRouter);
app.use('/api/fees', authMiddleware, feesRouter);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
