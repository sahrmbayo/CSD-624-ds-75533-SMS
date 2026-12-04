const express = require('express');
const { sql, poolPromise } = require('../db');

const router = express.Router();

router.get('/options', async (req, res) => {
    try {
        const pool = await poolPromise;

        const [enrolments, assessments, lecturers] = await Promise.all([
            pool.request().query(`
                SELECT
                    e.EnrolmentID,
                    s.StudentNumber,
                    s.FirstName + ' ' + s.LastName AS StudentName,
                    c.CourseCode,
                    c.CourseName,
                    e.AcademicYear,
                    e.Semester
                FROM Enrolments e
                INNER JOIN Students s ON s.StudentID = e.StudentID
                INNER JOIN Courses c ON c.CourseID = e.CourseID
                WHERE e.Status = 'Active'
                ORDER BY c.CourseCode, s.StudentNumber
            `),
            pool.request().query(`
                SELECT
                    a.AssessmentID,
                    a.CourseID,
                    c.CourseCode,
                    a.AssessmentName,
                    a.AssessmentType,
                    a.MaxMarks,
                    a.Weighting,
                    a.DueDate
                FROM Assessments a
                INNER JOIN Courses c ON c.CourseID = a.CourseID
                ORDER BY c.CourseCode, a.AssessmentName
            `),
            pool.request().query(`
                SELECT LecturerID, FirstName, LastName, Title
                FROM Lecturers
                WHERE IsActive = 1
                ORDER BY LastName, FirstName
            `)
        ]);

        res.json({
            enrolments: enrolments.recordset,
            assessments: assessments.recordset,
            lecturers: lecturers.recordset
        });
    } catch (error) {
        console.error('GET /api/grades/options failed:', error);
        res.status(500).json({ error: 'Failed to load grade options' });
    }
});

router.get('/assessments', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                a.AssessmentID,
                a.CourseID,
                c.CourseCode,
                c.CourseName,
                a.AssessmentName,
                a.AssessmentType,
                a.MaxMarks,
                a.Weighting,
                a.DueDate
            FROM Assessments a
            INNER JOIN Courses c ON c.CourseID = a.CourseID
            ORDER BY c.CourseCode, a.DueDate, a.AssessmentName
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/grades/assessments failed:', error);
        res.status(500).json({ error: 'Failed to retrieve assessments' });
    }
});

router.get('/', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                g.GradeID,
                g.EnrolmentID,
                g.AssessmentID,
                c.CourseCode,
                c.CourseName,
                s.StudentNumber,
                s.FirstName + ' ' + s.LastName AS StudentName,
                a.AssessmentName,
                a.AssessmentType,
                a.MaxMarks,
                a.Weighting,
                g.MarksObtained,
                ROUND(g.MarksObtained * a.Weighting / 100.0, 2) AS WeightedScore,
                CASE
                    WHEN g.MarksObtained >= 70 THEN 'Distinction'
                    WHEN g.MarksObtained >= 60 THEN 'Merit'
                    WHEN g.MarksObtained >= 50 THEN 'Pass'
                    ELSE 'Fail'
                END AS GradeBand,
                g.GradedBy,
                LTRIM(RTRIM(CONCAT(
                    ISNULL(l.Title + ' ', ''),
                    l.FirstName,
                    ' ',
                    l.LastName
                ))) AS GradedByName,
                g.GradedAt,
                g.Comments
            FROM Grades g
            INNER JOIN Enrolments e ON e.EnrolmentID = g.EnrolmentID
            INNER JOIN Students s ON s.StudentID = e.StudentID
            INNER JOIN Courses c ON c.CourseID = e.CourseID
            INNER JOIN Assessments a ON a.AssessmentID = g.AssessmentID
            LEFT JOIN Lecturers l ON l.LecturerID = g.GradedBy
            ORDER BY g.GradedAt DESC, c.CourseCode, s.StudentNumber
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/grades failed:', error);
        res.status(500).json({ error: 'Failed to retrieve grades' });
    }
});

router.post('/', async (req, res) => {
    const enrolmentId = Number(req.body.enrolmentId);
    const assessmentId = Number(req.body.assessmentId);
    const marksObtained = Number(req.body.marksObtained);
    const gradedBy = req.body.gradedBy === undefined || req.body.gradedBy === null || req.body.gradedBy === ''
        ? null
        : Number(req.body.gradedBy);
    const comments = req.body.comments
        ? String(req.body.comments).trim()
        : null;

    if (!Number.isInteger(enrolmentId) || enrolmentId < 1) {
        return res.status(400).json({ error: 'Valid enrolmentId is required' });
    }

    if (!Number.isInteger(assessmentId) || assessmentId < 1) {
        return res.status(400).json({ error: 'Valid assessmentId is required' });
    }

    if (!Number.isFinite(marksObtained)) {
        return res.status(400).json({ error: 'Valid marksObtained is required' });
    }

    if (gradedBy !== null && (!Number.isInteger(gradedBy) || gradedBy < 1)) {
        return res.status(400).json({ error: 'gradedBy must be a valid lecturer ID when provided' });
    }

    try {
        const pool = await poolPromise;

        const result = await pool.request()
            .input('EnrolmentID', sql.Int, enrolmentId)
            .input('AssessmentID', sql.Int, assessmentId)
            .input('MarksObtained', sql.Decimal(8, 2), marksObtained)
            .input('GradedBy', sql.Int, gradedBy)
            .input('Comments', sql.NVarChar(500), comments)
            .execute('usp_RecordGrade');

        res.status(201).json({
            message: 'Grade recorded successfully',
            result: result.recordset && result.recordset[0]
                ? result.recordset[0]
                : null
        });
    } catch (error) {
        console.error('POST /api/grades failed:', error);

        const message = String(error.message || '');
        const known = [
            'Enrolment, assessment and marks are required',
            'Marks obtained cannot be negative',
            'Active enrolment not found',
            'Assessment not found',
            'Assessment does not belong',
            'Marks obtained cannot exceed',
            'GradedBy lecturer not found',
            'A grade already exists'
        ];

        if (known.some((part) => message.includes(part))) {
            const clean = message
                .replace(/^.*?Error:\s*/i, '')
                .replace(/\s*at\s.*$/s, '')
                .trim();

            return res.status(409).json({
                error: clean || 'Grade recording was rejected by the database'
            });
        }

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({
                error: 'A grade already exists for this enrolment and assessment'
            });
        }

        res.status(500).json({ error: 'Failed to record grade' });
    }
});

module.exports = router;
