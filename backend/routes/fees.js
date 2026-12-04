const express = require('express');
const { sql, poolPromise } = require('../db');
const { expandYearCode } = require('../utils/academicYear');

const router = express.Router();

function withEnrolmentYearCode(rows) {
    return (rows || []).map((row) => ({
        ...row,
        YearCode: row.YearCode ? String(row.YearCode).trim() : row.YearCode,
        EnrolmentYearCode: expandYearCode(row.YearCode)
    }));
}
const PAYMENT_METHODS = [
    'Cash',
    'BankTransfer',
    'Card',
    'Bursary',
    'Scholarship',
    'Waiver'
];

router.get('/options', async (req, res) => {
    try {
        const pool = await poolPromise;

        const [students, fees] = await Promise.all([
            pool.request().query(`
                SELECT StudentID, StudentNumber,
                       FirstName + ' ' + LastName AS FullName,
                       ProgrammeLevel
                FROM Students
                WHERE Status = 'Active'
                ORDER BY StudentNumber
            `),
            pool.request().query(`
                SELECT
                    f.FeeID,
                    f.AcademicYearID,
                    RTRIM(y.YearCode) AS YearCode,
                    f.ProgrammeLevel,
                    f.FeeType,
                    f.Amount,
                    f.Currency,
                    f.DueDate,
                    f.Description
                FROM StudentFees f
                INNER JOIN AcademicYears y ON y.AcademicYearID = f.AcademicYearID
                ORDER BY y.YearCode, f.ProgrammeLevel, f.FeeType
            `)
        ]);

        res.json({
            students: students.recordset,
            fees: withEnrolmentYearCode(fees.recordset),
            paymentMethods: PAYMENT_METHODS
        });
    } catch (error) {
        console.error('GET /api/fees/options failed:', error);
        res.status(500).json({ error: 'Failed to load fee options' });
    }
});

router.get('/schedule', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                f.FeeID,
                f.AcademicYearID,
                RTRIM(y.YearCode) AS YearCode,
                f.ProgrammeLevel,
                f.FeeType,
                f.Amount,
                f.Currency,
                f.DueDate,
                f.Description
            FROM StudentFees f
            INNER JOIN AcademicYears y ON y.AcademicYearID = f.AcademicYearID
            ORDER BY y.YearCode DESC, f.ProgrammeLevel, f.FeeType
        `);

        res.json(withEnrolmentYearCode(result.recordset));
    } catch (error) {
        console.error('GET /api/fees/schedule failed:', error);
        res.status(500).json({ error: 'Failed to retrieve fee schedule' });
    }
});

router.get('/payments', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                p.PaymentID,
                p.StudentID,
                s.StudentNumber,
                s.FirstName + ' ' + s.LastName AS StudentName,
                s.ProgrammeLevel,
                p.FeeID,
                f.FeeType,
                f.Amount AS FeeAmount,
                f.Currency,
                RTRIM(y.YearCode) AS YearCode,
                p.AmountPaid,
                p.PaymentDate,
                p.PaymentMethod,
                p.TransactionRef,
                p.RecordedBy,
                p.Notes
            FROM FeePayments p
            INNER JOIN Students s ON s.StudentID = p.StudentID
            INNER JOIN StudentFees f ON f.FeeID = p.FeeID
            INNER JOIN AcademicYears y ON y.AcademicYearID = f.AcademicYearID
            ORDER BY p.PaymentDate DESC, p.PaymentID DESC
        `);

        res.json(withEnrolmentYearCode(result.recordset));
    } catch (error) {
        console.error('GET /api/fees/payments failed:', error);
        res.status(500).json({ error: 'Failed to retrieve fee payments' });
    }
});

router.get('/balances', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                s.StudentID,
                s.StudentNumber,
                s.FirstName + ' ' + s.LastName AS StudentName,
                s.ProgrammeLevel,
                f.FeeID,
                f.FeeType,
                RTRIM(y.YearCode) AS YearCode,
                f.Amount AS FeeAmount,
                f.Currency,
                ISNULL(SUM(p.AmountPaid), 0) AS TotalPaid,
                CAST(f.Amount - ISNULL(SUM(p.AmountPaid), 0) AS DECIMAL(12, 2)) AS OutstandingBalance
            FROM Students s
            INNER JOIN StudentFees f
                ON f.ProgrammeLevel = s.ProgrammeLevel
            INNER JOIN AcademicYears y
                ON y.AcademicYearID = f.AcademicYearID
            LEFT JOIN FeePayments p
                ON p.StudentID = s.StudentID
               AND p.FeeID = f.FeeID
            WHERE s.Status = 'Active'
            GROUP BY
                s.StudentID, s.StudentNumber, s.FirstName, s.LastName, s.ProgrammeLevel,
                f.FeeID, f.FeeType, y.YearCode, f.Amount, f.Currency
            ORDER BY s.StudentNumber, f.FeeType
        `);

        res.json(withEnrolmentYearCode(result.recordset));
    } catch (error) {
        console.error('GET /api/fees/balances failed:', error);
        res.status(500).json({ error: 'Failed to calculate fee balances' });
    }
});

router.post('/payments', async (req, res) => {
    const studentId = Number(req.body.studentId);
    const feeId = Number(req.body.feeId);
    const amountPaid = Number(req.body.amountPaid);
    const paymentMethod = req.body.paymentMethod
        ? String(req.body.paymentMethod).trim()
        : '';
    const paymentDate = req.body.paymentDate || null;
    const transactionRef = req.body.transactionRef
        ? String(req.body.transactionRef).trim()
        : null;
    const recordedBy = req.body.recordedBy
        ? String(req.body.recordedBy).trim()
        : (req.user && (req.user.email || req.user.userId)
            ? String(req.user.email || req.user.userId)
            : null);
    const notes = req.body.notes ? String(req.body.notes).trim() : null;

    if (!Number.isInteger(studentId) || studentId < 1) {
        return res.status(400).json({ error: 'Valid studentId is required' });
    }

    if (!Number.isInteger(feeId) || feeId < 1) {
        return res.status(400).json({ error: 'Valid feeId is required' });
    }

    if (!Number.isFinite(amountPaid) || amountPaid <= 0) {
        return res.status(400).json({ error: 'amountPaid must be greater than zero' });
    }

    if (!PAYMENT_METHODS.includes(paymentMethod)) {
        return res.status(400).json({
            error: `paymentMethod must be one of: ${PAYMENT_METHODS.join(', ')}`
        });
    }

    try {
        const pool = await poolPromise;

        const match = await pool.request()
            .input('StudentID', sql.Int, studentId)
            .input('FeeID', sql.Int, feeId)
            .query(`
                SELECT
                    s.StudentID,
                    s.ProgrammeLevel AS StudentProgrammeLevel,
                    f.FeeID,
                    f.ProgrammeLevel AS FeeProgrammeLevel,
                    f.Amount AS FeeAmount,
                    ISNULL((
                        SELECT SUM(p.AmountPaid)
                        FROM FeePayments p
                        WHERE p.StudentID = s.StudentID
                          AND p.FeeID = f.FeeID
                    ), 0) AS TotalPaid
                FROM Students s
                CROSS JOIN StudentFees f
                WHERE s.StudentID = @StudentID
                  AND f.FeeID = @FeeID
                  AND s.Status = 'Active'
            `);

        if (!match.recordset.length) {
            return res.status(400).json({ error: 'Student or fee record not found' });
        }

        const row = match.recordset[0];
        if (row.StudentProgrammeLevel !== row.FeeProgrammeLevel) {
            return res.status(400).json({
                error: 'Selected fee does not match the student programme level'
            });
        }

        const outstanding = Number(row.FeeAmount) - Number(row.TotalPaid);
        if (amountPaid > outstanding + 0.0001) {
            return res.status(400).json({
                error: `Payment exceeds outstanding balance of ${outstanding.toFixed(2)}`
            });
        }

        const result = await pool.request()
            .input('StudentID', sql.Int, studentId)
            .input('FeeID', sql.Int, feeId)
            .input('AmountPaid', sql.Decimal(12, 2), amountPaid)
            .input('PaymentDate', sql.Date, paymentDate)
            .input('PaymentMethod', sql.NVarChar(30), paymentMethod)
            .input('TransactionRef', sql.VarChar(50), transactionRef)
            .input('RecordedBy', sql.NVarChar(100), recordedBy)
            .input('Notes', sql.NVarChar(300), notes)
            .query(`
                INSERT INTO FeePayments (
                    StudentID, FeeID, AmountPaid, PaymentDate,
                    PaymentMethod, TransactionRef, RecordedBy, Notes
                )
                OUTPUT
                    INSERTED.PaymentID,
                    INSERTED.StudentID,
                    INSERTED.FeeID,
                    INSERTED.AmountPaid,
                    INSERTED.PaymentDate,
                    INSERTED.PaymentMethod,
                    INSERTED.TransactionRef,
                    INSERTED.RecordedBy,
                    INSERTED.Notes
                VALUES (
                    @StudentID,
                    @FeeID,
                    @AmountPaid,
                    COALESCE(@PaymentDate, CONVERT(date, SYSDATETIME())),
                    @PaymentMethod,
                    @TransactionRef,
                    @RecordedBy,
                    @Notes
                )
            `);

        res.status(201).json({
            message: 'Payment recorded successfully',
            payment: result.recordset[0]
        });
    } catch (error) {
        console.error('POST /api/fees/payments failed:', error);

        if (error.number === 547) {
            return res.status(400).json({ error: 'Invalid student, fee or payment method' });
        }

        res.status(500).json({ error: 'Failed to record payment' });
    }
});

module.exports = router;
