const express = require('express');
const { sql, poolPromise } = require('../db');

const router = express.Router();

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateStudentPayload(body) {
    const {
        studentNumber,
        firstName,
        lastName,
        dateOfBirth,
        gender,
        email,
        phone,
        address,
        departmentId,
        enrolmentYear,
        programmeLevel
    } = body;

    const missing = [];

    if (!studentNumber || !String(studentNumber).trim()) missing.push('studentNumber');
    if (!firstName || !String(firstName).trim()) missing.push('firstName');
    if (!lastName || !String(lastName).trim()) missing.push('lastName');
    if (!dateOfBirth) missing.push('dateOfBirth');
    if (!gender) missing.push('gender');
    if (!email || !String(email).trim()) missing.push('email');
    if (departmentId === undefined || departmentId === null || departmentId === '') {
        missing.push('departmentId');
    }
    if (enrolmentYear === undefined || enrolmentYear === null || enrolmentYear === '') {
        missing.push('enrolmentYear');
    }
    if (!programmeLevel) missing.push('programmeLevel');

    if (missing.length > 0) {
        return `Missing required fields: ${missing.join(', ')}`;
    }

    const trimmedStudentNumber = String(studentNumber).trim();
    if (trimmedStudentNumber.length > 12) {
        return 'Student Number must be 12 characters or fewer';
    }

    if (!['M', 'F', 'O'].includes(gender)) {
        return 'Gender must be M, F, or O';
    }

    const trimmedEmail = String(email).trim();
    if (!isValidEmail(trimmedEmail)) {
        return 'Email address is invalid';
    }

    if (!['BSc', 'MSc', 'PhD'].includes(programmeLevel)) {
        return 'Programme Level must be BSc, MSc, or PhD';
    }

    const parsedDepartmentId = Number(departmentId);
    if (!Number.isInteger(parsedDepartmentId) || parsedDepartmentId < 1) {
        return 'Department ID must be a positive integer';
    }

    const parsedEnrolmentYear = Number(enrolmentYear);
    if (!Number.isInteger(parsedEnrolmentYear) || parsedEnrolmentYear < 2000 || parsedEnrolmentYear > 2099) {
        return 'Enrolment Year must be a valid year between 2000 and 2099';
    }

    const dob = new Date(dateOfBirth);
    if (Number.isNaN(dob.getTime())) {
        return 'Date of Birth is invalid';
    }

    return null;
}

// GET /api/students
router.get('/', async (req, res) => {
    try {
        const pool = await poolPromise;

        const result = await pool.request().query(`
            SELECT
                s.StudentID,
                s.StudentNumber,
                s.FirstName,
                s.LastName,
                s.DateOfBirth,
                s.Gender,
                s.Email,
                s.Phone,
                s.Address,
                s.DepartmentID,
                d.DeptName,
                s.EnrolmentYear,
                s.ProgrammeLevel,
                s.Status,
                s.CreatedAt
            FROM Students s
            INNER JOIN Departments d
                ON s.DepartmentID = d.DepartmentID
            ORDER BY s.StudentNumber
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/students failed:', error);
        res.status(500).json({
            error: 'Failed to retrieve students'
        });
    }
});

// POST /api/students
router.post('/', async (req, res) => {
    const validationError = validateStudentPayload(req.body);

    if (validationError) {
        return res.status(400).json({
            error: validationError
        });
    }

    const studentNumber = String(req.body.studentNumber).trim();
    const firstName = String(req.body.firstName).trim();
    const lastName = String(req.body.lastName).trim();
    const dateOfBirth = req.body.dateOfBirth;
    const gender = req.body.gender;
    const email = String(req.body.email).trim();
    const phone = req.body.phone ? String(req.body.phone).trim() : null;
    const address = req.body.address ? String(req.body.address).trim() : null;
    const departmentId = Number(req.body.departmentId);
    const enrolmentYear = Number(req.body.enrolmentYear);
    const programmeLevel = req.body.programmeLevel;

    try {
        const pool = await poolPromise;

        const departmentCheck = await pool.request()
            .input('DepartmentID', sql.Int, departmentId)
            .query(`
                SELECT DepartmentID, DeptName
                FROM Departments
                WHERE DepartmentID = @DepartmentID
            `);

        if (departmentCheck.recordset.length === 0) {
            return res.status(400).json({
                error: 'Department ID does not exist'
            });
        }

        const insertResult = await pool.request()
            .input('StudentNumber', sql.VarChar(12), studentNumber)
            .input('FirstName', sql.NVarChar(80), firstName)
            .input('LastName', sql.NVarChar(80), lastName)
            .input('DateOfBirth', sql.Date, dateOfBirth)
            .input('Gender', sql.Char(1), gender)
            .input('Email', sql.NVarChar(150), email)
            .input('Phone', sql.VarChar(20), phone)
            .input('Address', sql.NVarChar(300), address)
            .input('DepartmentID', sql.Int, departmentId)
            .input('EnrolmentYear', sql.Int, enrolmentYear)
            .input('ProgrammeLevel', sql.NVarChar(20), programmeLevel)
            .query(`
                INSERT INTO Students (
                    StudentNumber,
                    FirstName,
                    LastName,
                    DateOfBirth,
                    Gender,
                    Email,
                    Phone,
                    Address,
                    DepartmentID,
                    EnrolmentYear,
                    ProgrammeLevel
                )
                OUTPUT
                    INSERTED.StudentID,
                    INSERTED.StudentNumber,
                    INSERTED.FirstName,
                    INSERTED.LastName,
                    INSERTED.DateOfBirth,
                    INSERTED.Gender,
                    INSERTED.Email,
                    INSERTED.Phone,
                    INSERTED.Address,
                    INSERTED.DepartmentID,
                    INSERTED.EnrolmentYear,
                    INSERTED.ProgrammeLevel,
                    INSERTED.Status,
                    INSERTED.CreatedAt
                VALUES (
                    @StudentNumber,
                    @FirstName,
                    @LastName,
                    @DateOfBirth,
                    @Gender,
                    @Email,
                    @Phone,
                    @Address,
                    @DepartmentID,
                    @EnrolmentYear,
                    @ProgrammeLevel
                )
            `);

        const createdStudent = insertResult.recordset[0];

        res.status(201).json({
            message: 'Student registered successfully',
            student: {
                ...createdStudent,
                DeptName: departmentCheck.recordset[0].DeptName
            }
        });
    } catch (error) {
        console.error('POST /api/students failed:', error);

        if (error.number === 2627 || error.number === 2601) {
            const message = String(error.message || '');

            if (message.includes('UQ_StudentNumber') || message.includes('StudentNumber')) {
                return res.status(409).json({
                    error: 'A student with this Student Number already exists'
                });
            }

            if (message.includes('UQ_Student_Email') || message.includes('Email')) {
                return res.status(409).json({
                    error: 'A student with this Email already exists'
                });
            }

            return res.status(409).json({
                error: 'A student with this Student Number or Email already exists'
            });
        }

        if (error.number === 547) {
            return res.status(400).json({
                error: 'Invalid Department ID or related data'
            });
        }

        res.status(500).json({
            error: 'Failed to register student'
        });
    }
});

module.exports = router;
