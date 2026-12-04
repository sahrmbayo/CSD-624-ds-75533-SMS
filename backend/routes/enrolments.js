const express = require('express');
const { sql, poolPromise } = require('../db');
const { expandYearCode } = require('../utils/academicYear');

const router = express.Router();

router.get('/options', async (req, res) => {
    try {
        const pool = await poolPromise;

        const [students, courses, academicYears, enrolmentYears] = await Promise.all([
            pool.request().query(`
                SELECT StudentID, StudentNumber,
                       FirstName + ' ' + LastName AS FullName
                FROM Students
                WHERE Status = 'Active'
                ORDER BY StudentNumber
            `),
            pool.request().query(`
                SELECT CourseID, CourseCode, CourseName, Semester
                FROM Courses
                WHERE IsActive = 1
                ORDER BY CourseCode
            `),
            pool.request().query(`
                SELECT AcademicYearID, YearCode, IsCurrent
                FROM AcademicYears
                ORDER BY StartDate DESC
            `),
            pool.request().query(`
                SELECT DISTINCT AcademicYear
                FROM Enrolments
            `)
        ]);

        // Enrolments / usp_EnrolStudent use full codes (2024/2025).
        // AcademicYears stores short codes (2024/25). Expand for a consistent dropdown.
        const yearSet = new Set();

        academicYears.recordset.forEach((row) => {
            const expanded = expandYearCode(row.YearCode);
            if (expanded) {
                yearSet.add(expanded);
            }
        });

        enrolmentYears.recordset.forEach((row) => {
            const value = String(row.AcademicYear || '').trim();
            if (value) {
                yearSet.add(value);
            }
        });

        const normalizedYears = Array.from(yearSet).sort().reverse();

        res.json({
            students: students.recordset,
            courses: courses.recordset,
            academicYears: normalizedYears,
            academicYearDetails: academicYears.recordset.map((row) => ({
                academicYearId: row.AcademicYearID,
                yearCode: String(row.YearCode || '').trim(),
                enrolmentYearCode: expandYearCode(row.YearCode),
                isCurrent: Boolean(row.IsCurrent)
            }))
        });
    } catch (error) {
        console.error('GET /api/enrolments/options failed:', error);
        res.status(500).json({ error: 'Failed to load enrolment options' });
    }
});

router.get('/', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                e.EnrolmentID,
                e.StudentID,
                s.StudentNumber,
                s.FirstName + ' ' + s.LastName AS StudentName,
                e.CourseID,
                c.CourseCode,
                c.CourseName,
                e.AcademicYear,
                e.Semester,
                e.EnrolmentDate,
                e.Status
            FROM Enrolments e
            INNER JOIN Students s ON s.StudentID = e.StudentID
            INNER JOIN Courses c ON c.CourseID = e.CourseID
            ORDER BY e.AcademicYear DESC, c.CourseCode, s.StudentNumber
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/enrolments failed:', error);
        res.status(500).json({ error: 'Failed to retrieve enrolments' });
    }
});

router.post('/', async (req, res) => {
    const studentNumber = req.body.studentNumber
        ? String(req.body.studentNumber).trim()
        : '';
    const courseCode = req.body.courseCode
        ? String(req.body.courseCode).trim()
        : '';
    const academicYear = req.body.academicYear
        ? String(req.body.academicYear).trim()
        : '';
    const semester = Number(req.body.semester);

    if (!studentNumber || !courseCode || !academicYear || !semester) {
        return res.status(400).json({
            error: 'studentNumber, courseCode, academicYear and semester are required'
        });
    }

    if (![1, 2].includes(semester)) {
        return res.status(400).json({ error: 'Semester must be 1 or 2' });
    }

    const normalizedAcademicYear = expandYearCode(academicYear);

    if (!/^\d{4}\/\d{4}$/.test(normalizedAcademicYear) || normalizedAcademicYear.length > 9) {
        return res.status(400).json({
            error: 'Academic year must use the enrolment format YYYY/YYYY (for example 2024/2025)'
        });
    }

    try {
        const pool = await poolPromise;

        const result = await pool.request()
            .input('StudentNumber', sql.NVarChar(12), studentNumber)
            .input('CourseCode', sql.VarChar(10), courseCode)
            .input('AcademicYear', sql.Char(9), normalizedAcademicYear)
            .input('Semester', sql.TinyInt, semester)
            .execute('usp_EnrolStudent');

        const output = result.recordset && result.recordset[0]
            ? result.recordset[0]
            : null;

        res.status(201).json({
            message: 'Student enrolled successfully',
            result: output
        });
    } catch (error) {
        console.error('POST /api/enrolments failed:', error);

        const message = String(error.message || '');

        if (
            message.includes('Student not found') ||
            message.includes('Course not found') ||
            message.includes('Course is full') ||
            message.includes('already enrolled')
        ) {
            const clean = message
                .replace(/^.*?Error:\s*/i, '')
                .replace(/\s*at\s.*$/s, '')
                .trim();

            return res.status(409).json({
                error: clean || 'Enrolment was rejected by the database'
            });
        }

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({
                error: 'Student is already enrolled in this course for the selected academic year'
            });
        }

        res.status(500).json({ error: 'Failed to enrol student' });
    }
});

module.exports = router;
