const express = require('express');
const { sql, poolPromise } = require('../db');

const router = express.Router();
const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Excused'];

function dayName(dayOfWeek) {
    return ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][Number(dayOfWeek)] || String(dayOfWeek);
}

router.get('/options', async (req, res) => {
    try {
        const pool = await poolPromise;

        const [students, sessions, lecturers] = await Promise.all([
            pool.request().query(`
                SELECT StudentID, StudentNumber,
                       FirstName + ' ' + LastName AS FullName
                FROM Students
                WHERE Status = 'Active'
                ORDER BY StudentNumber
            `),
            pool.request().query(`
                SELECT
                    t.TimetableID,
                    t.CourseID,
                    c.CourseCode,
                    c.CourseName,
                    t.DayOfWeek,
                    t.StartTime,
                    t.EndTime,
                    t.SessionType,
                    r.RoomCode,
                    LTRIM(RTRIM(CONCAT(
                        ISNULL(l.Title + ' ', ''),
                        l.FirstName,
                        ' ',
                        l.LastName
                    ))) AS LecturerName
                FROM Timetable t
                INNER JOIN Courses c ON c.CourseID = t.CourseID
                INNER JOIN Rooms r ON r.RoomID = t.RoomID
                INNER JOIN Lecturers l ON l.LecturerID = t.LecturerID
                ORDER BY c.CourseCode, t.DayOfWeek, t.StartTime
            `),
            pool.request().query(`
                SELECT LecturerID, FirstName, LastName, Title
                FROM Lecturers
                WHERE IsActive = 1
                ORDER BY LastName, FirstName
            `)
        ]);

        res.json({
            students: students.recordset,
            sessions: sessions.recordset.map((session) => ({
                ...session,
                DayName: dayName(session.DayOfWeek),
                StartTimeLabel: session.StartTime
                    ? String(session.StartTime).substring(11, 16) || String(session.StartTime).substring(0, 5)
                    : '',
                EndTimeLabel: session.EndTime
                    ? String(session.EndTime).substring(11, 16) || String(session.EndTime).substring(0, 5)
                    : ''
            })),
            lecturers: lecturers.recordset,
            statuses: ATTENDANCE_STATUSES
        });
    } catch (error) {
        console.error('GET /api/attendance/options failed:', error);
        res.status(500).json({ error: 'Failed to load attendance options' });
    }
});

router.get('/summary', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                s.StudentID,
                s.StudentNumber,
                s.FirstName + ' ' + s.LastName AS StudentName,
                COUNT(*) AS TotalSessions,
                SUM(CASE WHEN a.Status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS AttendedSessions,
                CAST(
                    ROUND(
                        100.0 * SUM(CASE WHEN a.Status IN ('Present', 'Late') THEN 1 ELSE 0 END)
                        / NULLIF(COUNT(*), 0),
                        2
                    ) AS DECIMAL(5, 2)
                ) AS AttendancePercentage
            FROM Attendance a
            INNER JOIN Students s ON s.StudentID = a.StudentID
            GROUP BY s.StudentID, s.StudentNumber, s.FirstName, s.LastName
            ORDER BY s.StudentNumber
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/attendance/summary failed:', error);
        res.status(500).json({ error: 'Failed to calculate attendance summary' });
    }
});

router.get('/', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                a.AttendanceID,
                a.StudentID,
                s.StudentNumber,
                s.FirstName + ' ' + s.LastName AS StudentName,
                a.TimetableID,
                c.CourseCode,
                c.CourseName,
                t.SessionType,
                t.DayOfWeek,
                a.SessionDate,
                a.Status,
                a.RecordedBy,
                LTRIM(RTRIM(CONCAT(
                    ISNULL(l.Title + ' ', ''),
                    l.FirstName,
                    ' ',
                    l.LastName
                ))) AS RecordedByName,
                a.Notes,
                a.RecordedAt
            FROM Attendance a
            INNER JOIN Students s ON s.StudentID = a.StudentID
            INNER JOIN Timetable t ON t.TimetableID = a.TimetableID
            INNER JOIN Courses c ON c.CourseID = t.CourseID
            LEFT JOIN Lecturers l ON l.LecturerID = a.RecordedBy
            ORDER BY a.SessionDate DESC, s.StudentNumber
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/attendance failed:', error);
        res.status(500).json({ error: 'Failed to retrieve attendance records' });
    }
});

router.post('/', async (req, res) => {
    const studentId = Number(req.body.studentId);
    const timetableId = Number(req.body.timetableId);
    const sessionDate = req.body.sessionDate;
    const status = req.body.status ? String(req.body.status).trim() : 'Present';
    const recordedBy = req.body.recordedBy === undefined || req.body.recordedBy === null || req.body.recordedBy === ''
        ? null
        : Number(req.body.recordedBy);
    const notes = req.body.notes ? String(req.body.notes).trim() : null;

    if (!Number.isInteger(studentId) || studentId < 1) {
        return res.status(400).json({ error: 'Valid studentId is required' });
    }

    if (!Number.isInteger(timetableId) || timetableId < 1) {
        return res.status(400).json({ error: 'Valid timetableId is required' });
    }

    if (!sessionDate) {
        return res.status(400).json({ error: 'sessionDate is required' });
    }

    if (!ATTENDANCE_STATUSES.includes(status)) {
        return res.status(400).json({
            error: `Status must be one of: ${ATTENDANCE_STATUSES.join(', ')}`
        });
    }

    if (recordedBy !== null && (!Number.isInteger(recordedBy) || recordedBy < 1)) {
        return res.status(400).json({ error: 'recordedBy must be a valid lecturer ID when provided' });
    }

    try {
        const pool = await poolPromise;

        const result = await pool.request()
            .input('StudentID', sql.Int, studentId)
            .input('TimetableID', sql.Int, timetableId)
            .input('SessionDate', sql.Date, sessionDate)
            .input('Status', sql.NVarChar(20), status)
            .input('RecordedBy', sql.Int, recordedBy)
            .input('Notes', sql.NVarChar(300), notes)
            .query(`
                INSERT INTO Attendance (
                    StudentID, TimetableID, SessionDate, Status, RecordedBy, Notes
                )
                OUTPUT
                    INSERTED.AttendanceID,
                    INSERTED.StudentID,
                    INSERTED.TimetableID,
                    INSERTED.SessionDate,
                    INSERTED.Status,
                    INSERTED.RecordedBy,
                    INSERTED.Notes,
                    INSERTED.RecordedAt
                VALUES (
                    @StudentID, @TimetableID, @SessionDate, @Status, @RecordedBy, @Notes
                )
            `);

        res.status(201).json({
            message: 'Attendance recorded successfully',
            attendance: result.recordset[0]
        });
    } catch (error) {
        console.error('POST /api/attendance failed:', error);

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({
                error: 'Attendance already exists for this student, session and date'
            });
        }

        if (error.number === 547) {
            return res.status(400).json({
                error: 'Invalid student, timetable session or lecturer selected'
            });
        }

        res.status(500).json({ error: 'Failed to record attendance' });
    }
});

module.exports = router;
