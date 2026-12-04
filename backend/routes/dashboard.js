const express = require('express');
const { poolPromise } = require('../db');

const router = express.Router();

// GET /api/dashboard/summary
router.get('/summary', async (req, res) => {
    try {
        const pool = await poolPromise;

        const result = await pool.request().query(`
            SELECT
                (SELECT COUNT(*) FROM Students) AS totalStudents,
                (SELECT COUNT(*) FROM Courses) AS totalCourses,
                (SELECT COUNT(*) FROM Departments) AS totalDepartments,
                (SELECT COUNT(*) FROM Lecturers) AS totalLecturers,
                (SELECT COUNT(*) FROM Enrolments) AS totalEnrolments,
                (SELECT COUNT(*) FROM LibraryBooks) AS totalLibraryBooks
        `);

        const summary = result.recordset[0];

        res.json({
            totalStudents: Number(summary.totalStudents) || 0,
            totalCourses: Number(summary.totalCourses) || 0,
            totalDepartments: Number(summary.totalDepartments) || 0,
            totalLecturers: Number(summary.totalLecturers) || 0,
            totalEnrolments: Number(summary.totalEnrolments) || 0,
            totalLibraryBooks: Number(summary.totalLibraryBooks) || 0
        });
    } catch (error) {
        console.error('GET /api/dashboard/summary failed:', error);
        res.status(500).json({
            error: 'Failed to load dashboard statistics'
        });
    }
});

module.exports = router;
