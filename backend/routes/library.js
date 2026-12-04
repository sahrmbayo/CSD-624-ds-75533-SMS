const express = require('express');
const { sql, poolPromise } = require('../db');

const router = express.Router();

function validateBookPayload(body) {
    const missing = [];
    if (!body.isbn || !String(body.isbn).trim()) missing.push('isbn');
    if (!body.title || !String(body.title).trim()) missing.push('title');
    if (!body.author || !String(body.author).trim()) missing.push('author');
    if (!body.category || !String(body.category).trim()) missing.push('category');

    if (missing.length) {
        return `Missing required fields: ${missing.join(', ')}`;
    }

    const totalCopies = Number(body.totalCopies ?? 1);
    const availableCopies = Number(body.availableCopies ?? totalCopies);

    if (!Number.isInteger(totalCopies) || totalCopies < 1) {
        return 'totalCopies must be a positive integer';
    }

    if (!Number.isInteger(availableCopies) || availableCopies < 0) {
        return 'availableCopies must be zero or greater';
    }

    if (availableCopies > totalCopies) {
        return 'availableCopies cannot exceed totalCopies';
    }

    return null;
}

router.get('/options', async (req, res) => {
    try {
        const pool = await poolPromise;

        const [students, books] = await Promise.all([
            pool.request().query(`
                SELECT StudentID, StudentNumber,
                       FirstName + ' ' + LastName AS FullName
                FROM Students
                WHERE Status = 'Active'
                ORDER BY StudentNumber
            `),
            pool.request().query(`
                SELECT BookID, ISBN, Title, Author, AvailableCopies, TotalCopies
                FROM LibraryBooks
                WHERE AvailableCopies > 0
                ORDER BY Title
            `)
        ]);

        res.json({
            students: students.recordset,
            availableBooks: books.recordset
        });
    } catch (error) {
        console.error('GET /api/library/options failed:', error);
        res.status(500).json({ error: 'Failed to load library options' });
    }
});

router.get('/books', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                BookID, ISBN, Title, Author, Publisher, PublishedYear,
                Edition, Category, TotalCopies, AvailableCopies, Location, IsDigital
            FROM LibraryBooks
            ORDER BY Title
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/library/books failed:', error);
        res.status(500).json({ error: 'Failed to retrieve library books' });
    }
});

router.post('/books', async (req, res) => {
    const validationError = validateBookPayload(req.body);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    const isbn = String(req.body.isbn).trim();
    const title = String(req.body.title).trim();
    const author = String(req.body.author).trim();
    const publisher = req.body.publisher ? String(req.body.publisher).trim() : null;
    const publishedYear = req.body.publishedYear === undefined || req.body.publishedYear === ''
        ? null
        : Number(req.body.publishedYear);
    const edition = req.body.edition ? String(req.body.edition).trim() : null;
    const category = String(req.body.category).trim();
    const totalCopies = Number(req.body.totalCopies ?? 1);
    const availableCopies = Number(req.body.availableCopies ?? totalCopies);
    const location = req.body.location ? String(req.body.location).trim() : null;
    const isDigital = req.body.isDigital === true || req.body.isDigital === 1 ? 1 : 0;

    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('ISBN', sql.VarChar(20), isbn)
            .input('Title', sql.NVarChar(300), title)
            .input('Author', sql.NVarChar(200), author)
            .input('Publisher', sql.NVarChar(150), publisher)
            .input('PublishedYear', sql.SmallInt, publishedYear)
            .input('Edition', sql.NVarChar(20), edition)
            .input('Category', sql.NVarChar(80), category)
            .input('TotalCopies', sql.SmallInt, totalCopies)
            .input('AvailableCopies', sql.SmallInt, availableCopies)
            .input('Location', sql.NVarChar(50), location)
            .input('IsDigital', sql.Bit, isDigital)
            .query(`
                INSERT INTO LibraryBooks (
                    ISBN, Title, Author, Publisher, PublishedYear, Edition,
                    Category, TotalCopies, AvailableCopies, Location, IsDigital
                )
                OUTPUT
                    INSERTED.BookID, INSERTED.ISBN, INSERTED.Title, INSERTED.Author,
                    INSERTED.Publisher, INSERTED.PublishedYear, INSERTED.Edition,
                    INSERTED.Category, INSERTED.TotalCopies, INSERTED.AvailableCopies,
                    INSERTED.Location, INSERTED.IsDigital
                VALUES (
                    @ISBN, @Title, @Author, @Publisher, @PublishedYear, @Edition,
                    @Category, @TotalCopies, @AvailableCopies, @Location, @IsDigital
                )
            `);

        res.status(201).json({
            message: 'Book added successfully',
            book: result.recordset[0]
        });
    } catch (error) {
        console.error('POST /api/library/books failed:', error);

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ error: 'A book with this ISBN already exists' });
        }

        res.status(500).json({ error: 'Failed to add book' });
    }
});

router.put('/books/:id', async (req, res) => {
    const bookId = Number(req.params.id);
    if (!Number.isInteger(bookId) || bookId < 1) {
        return res.status(400).json({ error: 'Invalid book ID' });
    }

    const validationError = validateBookPayload(req.body);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    const isbn = String(req.body.isbn).trim();
    const title = String(req.body.title).trim();
    const author = String(req.body.author).trim();
    const publisher = req.body.publisher ? String(req.body.publisher).trim() : null;
    const publishedYear = req.body.publishedYear === undefined || req.body.publishedYear === ''
        ? null
        : Number(req.body.publishedYear);
    const edition = req.body.edition ? String(req.body.edition).trim() : null;
    const category = String(req.body.category).trim();
    const totalCopies = Number(req.body.totalCopies);
    const availableCopies = Number(req.body.availableCopies);
    const location = req.body.location ? String(req.body.location).trim() : null;
    const isDigital = req.body.isDigital === true || req.body.isDigital === 1 ? 1 : 0;

    try {
        const pool = await poolPromise;
        const result = await pool.request()
            .input('BookID', sql.Int, bookId)
            .input('ISBN', sql.VarChar(20), isbn)
            .input('Title', sql.NVarChar(300), title)
            .input('Author', sql.NVarChar(200), author)
            .input('Publisher', sql.NVarChar(150), publisher)
            .input('PublishedYear', sql.SmallInt, publishedYear)
            .input('Edition', sql.NVarChar(20), edition)
            .input('Category', sql.NVarChar(80), category)
            .input('TotalCopies', sql.SmallInt, totalCopies)
            .input('AvailableCopies', sql.SmallInt, availableCopies)
            .input('Location', sql.NVarChar(50), location)
            .input('IsDigital', sql.Bit, isDigital)
            .query(`
                UPDATE LibraryBooks
                SET
                    ISBN = @ISBN,
                    Title = @Title,
                    Author = @Author,
                    Publisher = @Publisher,
                    PublishedYear = @PublishedYear,
                    Edition = @Edition,
                    Category = @Category,
                    TotalCopies = @TotalCopies,
                    AvailableCopies = @AvailableCopies,
                    Location = @Location,
                    IsDigital = @IsDigital
                WHERE BookID = @BookID;

                SELECT
                    BookID, ISBN, Title, Author, Publisher, PublishedYear, Edition,
                    Category, TotalCopies, AvailableCopies, Location, IsDigital
                FROM LibraryBooks
                WHERE BookID = @BookID;
            `);

        if (!result.recordset.length) {
            return res.status(404).json({ error: 'Book not found' });
        }

        res.json({
            message: 'Book updated successfully',
            book: result.recordset[0]
        });
    } catch (error) {
        console.error('PUT /api/library/books/:id failed:', error);

        if (error.number === 2627 || error.number === 2601) {
            return res.status(409).json({ error: 'A book with this ISBN already exists' });
        }

        if (error.number === 547 || String(error.message || '').includes('CK_Copies')) {
            return res.status(400).json({ error: 'Invalid copy counts for this book' });
        }

        res.status(500).json({ error: 'Failed to update book' });
    }
});

router.get('/loans', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT
                l.LoanID,
                l.BookID,
                b.ISBN,
                b.Title,
                b.Author,
                l.StudentID,
                s.StudentNumber,
                s.FirstName + ' ' + s.LastName AS StudentName,
                l.LoanDate,
                l.DueDate,
                l.ReturnDate,
                l.RenewCount,
                CASE
                    WHEN l.Status = 'Active' AND l.DueDate < CONVERT(date, SYSDATETIME())
                        THEN 'Overdue'
                    ELSE l.Status
                END AS Status,
                CASE
                    WHEN l.Status = 'Active' AND l.DueDate < CONVERT(date, SYSDATETIME())
                        THEN CASE
                            WHEN l.FineDue > 0 THEN l.FineDue
                            ELSE CAST(DATEDIFF(day, l.DueDate, CONVERT(date, SYSDATETIME())) * 0.50 AS DECIMAL(10, 2))
                        END
                    ELSE l.FineDue
                END AS FineDue
            FROM LibraryLoans l
            INNER JOIN LibraryBooks b ON b.BookID = l.BookID
            INNER JOIN Students s ON s.StudentID = l.StudentID
            ORDER BY
                CASE
                    WHEN l.Status = 'Active' AND l.DueDate < CONVERT(date, SYSDATETIME()) THEN 0
                    WHEN l.Status = 'Active' THEN 1
                    ELSE 2
                END,
                l.DueDate
        `);

        res.json(result.recordset);
    } catch (error) {
        console.error('GET /api/library/loans failed:', error);
        res.status(500).json({ error: 'Failed to retrieve library loans' });
    }
});

router.post('/loans', async (req, res) => {
    const bookId = Number(req.body.bookId);
    const studentId = Number(req.body.studentId);
    const dueDate = req.body.dueDate;
    const loanDate = req.body.loanDate || null;

    if (!Number.isInteger(bookId) || bookId < 1) {
        return res.status(400).json({ error: 'Valid bookId is required' });
    }

    if (!Number.isInteger(studentId) || studentId < 1) {
        return res.status(400).json({ error: 'Valid studentId is required' });
    }

    if (!dueDate) {
        return res.status(400).json({ error: 'dueDate is required' });
    }

    const transaction = new sql.Transaction(await poolPromise);

    try {
        await transaction.begin();

        const bookResult = await new sql.Request(transaction)
            .input('BookID', sql.Int, bookId)
            .query(`
                SELECT BookID, AvailableCopies, Title
                FROM LibraryBooks
                WHERE BookID = @BookID
            `);

        if (!bookResult.recordset.length) {
            await transaction.rollback();
            return res.status(404).json({ error: 'Book not found' });
        }

        if (Number(bookResult.recordset[0].AvailableCopies) < 1) {
            await transaction.rollback();
            return res.status(409).json({ error: 'No available copies for this book' });
        }

        const studentResult = await new sql.Request(transaction)
            .input('StudentID', sql.Int, studentId)
            .query(`
                SELECT StudentID
                FROM Students
                WHERE StudentID = @StudentID AND Status = 'Active'
            `);

        if (!studentResult.recordset.length) {
            await transaction.rollback();
            return res.status(400).json({ error: 'Active student not found' });
        }

        const insert = await new sql.Request(transaction)
            .input('BookID', sql.Int, bookId)
            .input('StudentID', sql.Int, studentId)
            .input('LoanDate', sql.Date, loanDate)
            .input('DueDate', sql.Date, dueDate)
            .query(`
                INSERT INTO LibraryLoans (BookID, StudentID, LoanDate, DueDate, Status)
                OUTPUT
                    INSERTED.LoanID, INSERTED.BookID, INSERTED.StudentID,
                    INSERTED.LoanDate, INSERTED.DueDate, INSERTED.Status, INSERTED.FineDue
                VALUES (
                    @BookID,
                    @StudentID,
                    COALESCE(@LoanDate, CONVERT(date, SYSDATETIME())),
                    @DueDate,
                    'Active'
                );

                UPDATE LibraryBooks
                SET AvailableCopies = AvailableCopies - 1
                WHERE BookID = @BookID
                  AND AvailableCopies > 0;
            `);

        await transaction.commit();

        res.status(201).json({
            message: 'Book loan registered successfully',
            loan: insert.recordset[0]
        });
    } catch (error) {
        try {
            await transaction.rollback();
        } catch (rollbackError) {
            // ignore rollback failure
        }

        console.error('POST /api/library/loans failed:', error);

        if (error.number === 547) {
            return res.status(400).json({ error: 'Invalid loan dates or related records' });
        }

        res.status(500).json({ error: 'Failed to register book loan' });
    }
});

router.post('/loans/:id/return', async (req, res) => {
    const loanId = Number(req.params.id);
    if (!Number.isInteger(loanId) || loanId < 1) {
        return res.status(400).json({ error: 'Invalid loan ID' });
    }

    const returnDate = req.body.returnDate || null;
    const transaction = new sql.Transaction(await poolPromise);

    try {
        await transaction.begin();

        const loanResult = await new sql.Request(transaction)
            .input('LoanID', sql.Int, loanId)
            .query(`
                SELECT LoanID, BookID, Status, DueDate, FineDue
                FROM LibraryLoans
                WHERE LoanID = @LoanID
            `);

        if (!loanResult.recordset.length) {
            await transaction.rollback();
            return res.status(404).json({ error: 'Loan not found' });
        }

        const loan = loanResult.recordset[0];
        if (loan.Status === 'Returned') {
            await transaction.rollback();
            return res.status(409).json({ error: 'This loan has already been returned' });
        }

        const updated = await new sql.Request(transaction)
            .input('LoanID', sql.Int, loanId)
            .input('ReturnDate', sql.Date, returnDate)
            .query(`
                UPDATE LibraryLoans
                SET
                    ReturnDate = COALESCE(@ReturnDate, CONVERT(date, SYSDATETIME())),
                    Status = 'Returned',
                    FineDue = CASE
                        WHEN DueDate < COALESCE(@ReturnDate, CONVERT(date, SYSDATETIME()))
                            THEN CASE
                                WHEN FineDue > 0 THEN FineDue
                                ELSE CAST(
                                    DATEDIFF(
                                        day,
                                        DueDate,
                                        COALESCE(@ReturnDate, CONVERT(date, SYSDATETIME()))
                                    ) * 0.50 AS DECIMAL(10, 2)
                                )
                            END
                        ELSE FineDue
                    END
                WHERE LoanID = @LoanID;

                UPDATE LibraryBooks
                SET AvailableCopies = CASE
                    WHEN AvailableCopies < TotalCopies THEN AvailableCopies + 1
                    ELSE AvailableCopies
                END
                WHERE BookID = (
                    SELECT BookID FROM LibraryLoans WHERE LoanID = @LoanID
                );

                SELECT
                    LoanID, BookID, StudentID, LoanDate, DueDate,
                    ReturnDate, RenewCount, Status, FineDue
                FROM LibraryLoans
                WHERE LoanID = @LoanID;
            `);

        await transaction.commit();

        res.json({
            message: 'Book returned successfully',
            loan: updated.recordset[0]
        });
    } catch (error) {
        try {
            await transaction.rollback();
        } catch (rollbackError) {
            // ignore
        }

        console.error('POST /api/library/loans/:id/return failed:', error);
        res.status(500).json({ error: 'Failed to return book' });
    }
});

module.exports = router;
