const express = require('express');
const { sql, poolPromise } = require('../db');

const router = express.Router();

function validateCoursePayload(body, { partial = false } = {}) {
    const required = [
        'courseCode',
        'courseName',
        'departmentId',
        'lecturerId',
        'credits',
        'level',
        'semester',
        'maxStudents'
    ];

    if (!partial) {
        const missing = required.filter((key) => {
            const value = body[key];
            return value === undefined || value === null || String(value).trim() === '';
        });

        if (missing.length > 0) {
            return `Missing required fields: ${missing.join(', ')}`;
        }
    }

    if (body.courseCode !== undefined) {
        const code = String(body.courseCode).trim();
        if (!code || code.length > 10) {
            return 'Course code is required and must be 10 characters or fewer';
        }
    }

    if (body.courseName !== undefined) {
        const name = String(body.courseName).trim();
        if (!name || name.length > 200) {
            return 'Course name is required and must be 200 characters or fewer';
        }
    }

    if (body.credits !== undefined) {
        const credits = Number(body.credits);
        if (![15, 30, 60].includes(credits)) {
            return 'Credits must be 15, 30 or 60';
        }
    }

    if (body.level !== undefined) {
        const level = Number(body.level);
        if (!Number.isInteger(level) || level < 4 || level > 8) {
            return 'Level must be an integer between 4 and 8';
        }
    }

    if (body.semester !== undefined) {
        const semester = Number(body.semester);
        if (![1, 2].includes(semester)) {
            return 'Semester must be 1 or 2';
        }
    }

    if (body.departmentId !== undefined) {
        const departmentId = Number(body.departmentId);
        if (!Number.isInteger(departmentId) || departmentId < 1) {
            return 'Department is required';
        }
    }

    if (body.lecturerId !== undefined) {
        const lecturerId = Number(body.lecturerId);
        if (!Number.isInteger(lecturerId) || lecturerId < 1) {
            return 'Lecturer is required';
        }
    }

    if (body.maxStudents !== undefined) {
        const maxStudents = Number(body.maxStudents);
        if (!Number.isInteger(maxStudents) || maxStudents < 1) {
            return 'Max students must be a positive integer';
        }
    }

    return null;
}

router.get('/options', async (req, res) => {
    try {
        const pool = await poolPromise;

        const [departments, lecturers] = await Promise.all([
            pool.request().query(`
                SELECT DepartmentID, DeptCode, DeptName
                FROM Departments
                ORDER BY DeptName
            `),
            pool.request().query(`
                SELECT LecturerID, StaffNumber, FirstName, LastName, Title, DepartmentID
                FROM Lecturers
                WHERE IsActive = 1
                ORDER BY LastName, FirstName
            `)
        ]);

        res.json({
            departments: departments.recordset,
            lecturers: lecturers.recordset
        });
    } catch (error) {
        console.error('GET /api/courses/options failed:', error);
        res.status(500).json({ error: 'Failed to load course options' });
    }
});

router.get('/', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                c.CourseID,
                c.CourseCode,
                c.CourseName,
                c.DepartmentID,
                d.DeptName,
                c.LecturerID,
                LTRIM(RTRIM(CONCAT(
                    ISNULL(l.Title + ' ', ''),
                    l.FirstName,
                    ' ',
                    l.LastName
                ))) AS LecturerName,
                c.Credits,
                c.Level,
                c.Semester,
                c.MaxStudents,
                c.Description,
                c.IsActive
            FROM Courses c
            INNER JOIN Departments d ON d.DepartmentID = c.DepartmentID
            INNER JOIN Lecturers l ON l.LecturerID = c.LecturerID
            ORDER BY c.CourseCode
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/courses failed:', error);
        res.status(500).json({ error: 'Failed to retrieve courses' });
    }
});

router.post('/', async (req, res) => {
    const validationError = validateCoursePayload(req.body);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    const courseCode = String(req.body.courseCode).trim();
    const courseName = String(req.body.courseName).trim();
    const departmentId = Number(req.body.departmentId);
    const lecturerId = Number(req.body.lecturerId);
    const credits = Number(req.body.credits);
    const level = Number(req.body.level);
    const semester = Number(req.body.semester);
    const maxStudents = Number(req.body.maxStudents);
    const description = req.body.description
        ? String(req.body.description).trim()
        : null;
    const isActive = req.body.isActive === false || req.body.isActive === 0 ? 0 : 1;

    try {
        const pool = await poolPromise;

        const result = await pool.request()
            .input('CourseCode', sql.VarChar(10), courseCode)
            .input('CourseName', sql.NVarChar(200), courseName)
            .input('DepartmentID', sql.Int, departmentId)
            .input('LecturerID', sql.Int, lecturerId)
            .input('Credits', sql.TinyInt, credits)
            .input('Level', sql.TinyInt, level)
            .input('Semester', sql.TinyInt, semester)
            .input('MaxStudents', sql.Int, maxStudents)
            .input('Description', sql.NVarChar(500), description)
            .input('IsActive', sql.Bit, isActive)
            .query(`
                INSERT INTO Courses (
                    CourseCode, CourseName, DepartmentID, LecturerID,
                    Credits, Level, Semester, MaxStudents, Description, IsActive
                )
                OUTPUT
                    INSERTED.CourseID,
                    INSERTED.CourseCode,
                    INSERTED.CourseName,
                    INSERTED.DepartmentID,
                    INSERTED.LecturerID,
                    INSERTED.Credits,
                    INSERTED.Level,
                    INSERTED.Semester,
                    INSERTED.MaxStudents,
                    INSERTED.Description,
                    INSERTED.IsActive
                VALUES (
                    @CourseCode, @CourseName, @DepartmentID, @LecturerID,
                    @Credits, @Level, @Semester, @MaxStudents, @Description, @IsActive
                )
            `);

        res.status(201).json({
            message: 'Course created successfully',
            course: result.recordset[0]
        });
    } catch (error) {
        console.error('POST /api/courses failed:', error);

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ error: 'A course with this course code already exists' });
        }

        if (error.number === 547) {
            return res.status(400).json({ error: 'Invalid department or lecturer selected' });
        }

        res.status(500).json({ error: 'Failed to create course' });
    }
});

router.put('/:id', async (req, res) => {
    const courseId = Number(req.params.id);
    if (!Number.isInteger(courseId) || courseId < 1) {
        return res.status(400).json({ error: 'Invalid course ID' });
    }

    const validationError = validateCoursePayload(req.body);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    const courseCode = String(req.body.courseCode).trim();
    const courseName = String(req.body.courseName).trim();
    const departmentId = Number(req.body.departmentId);
    const lecturerId = Number(req.body.lecturerId);
    const credits = Number(req.body.credits);
    const level = Number(req.body.level);
    const semester = Number(req.body.semester);
    const maxStudents = Number(req.body.maxStudents);
    const description = req.body.description
        ? String(req.body.description).trim()
        : null;
    const isActive = req.body.isActive === false || req.body.isActive === 0 ? 0 : 1;

    try {
        const pool = await poolPromise;

        const result = await pool.request()
            .input('CourseID', sql.Int, courseId)
            .input('CourseCode', sql.VarChar(10), courseCode)
            .input('CourseName', sql.NVarChar(200), courseName)
            .input('DepartmentID', sql.Int, departmentId)
            .input('LecturerID', sql.Int, lecturerId)
            .input('Credits', sql.TinyInt, credits)
            .input('Level', sql.TinyInt, level)
            .input('Semester', sql.TinyInt, semester)
            .input('MaxStudents', sql.Int, maxStudents)
            .input('Description', sql.NVarChar(500), description)
            .input('IsActive', sql.Bit, isActive)
            .query(`
                UPDATE Courses
                SET
                    CourseCode = @CourseCode,
                    CourseName = @CourseName,
                    DepartmentID = @DepartmentID,
                    LecturerID = @LecturerID,
                    Credits = @Credits,
                    Level = @Level,
                    Semester = @Semester,
                    MaxStudents = @MaxStudents,
                    Description = @Description,
                    IsActive = @IsActive
                WHERE CourseID = @CourseID;

                SELECT
                    CourseID, CourseCode, CourseName, DepartmentID, LecturerID,
                    Credits, Level, Semester, MaxStudents, Description, IsActive
                FROM Courses
                WHERE CourseID = @CourseID;
            `);

        if (!result.recordset.length) {
            return res.status(404).json({ error: 'Course not found' });
        }

        res.json({
            message: 'Course updated successfully',
            course: result.recordset[0]
        });
    } catch (error) {
        console.error('PUT /api/courses/:id failed:', error);

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ error: 'A course with this course code already exists' });
        }

        if (error.number === 547) {
            return res.status(400).json({ error: 'Invalid department or lecturer selected' });
        }

        res.status(500).json({ error: 'Failed to update course' });
    }
});

router.delete('/:id', async (req, res) => {
    const courseId = Number(req.params.id);
    if (!Number.isInteger(courseId) || courseId < 1) {
        return res.status(400).json({ error: 'Invalid course ID' });
    }

    try {
        const pool = await poolPromise;

        const result = await pool.request()
            .input('CourseID', sql.Int, courseId)
            .query(`
                DELETE FROM Courses
                WHERE CourseID = @CourseID;

                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        const affected = result.recordset[0]
            ? Number(result.recordset[0].AffectedRows)
            : 0;

        if (!affected) {
            return res.status(404).json({ error: 'Course not found' });
        }

        res.json({ message: 'Course deleted successfully' });
    } catch (error) {
        console.error('DELETE /api/courses/:id failed:', error);

        if (error.number === 547) {
            return res.status(409).json({
                error: 'Course cannot be deleted because it is referenced by enrolments, assessments or timetable records'
            });
        }

        res.status(500).json({ error: 'Failed to delete course' });
    }
});

module.exports = router;
