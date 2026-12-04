let editingBookId = null;

document.addEventListener('DOMContentLoaded', async function () {
    if (!setupPageHeader()) {
        return;
    }

    const due = new Date();
    due.setDate(due.getDate() + 14);
    document.getElementById('dueDate').value = due.toISOString().slice(0, 10);

    document.getElementById('bookForm').addEventListener('submit', saveBook);
    document.getElementById('bookResetBtn').addEventListener('click', resetBookForm);
    document.getElementById('loanForm').addEventListener('submit', saveLoan);

    await Promise.all([loadBooks(), loadLoanOptions(), loadLoans()]);
});

async function loadBooks() {
    const tbody = document.getElementById('booksTableBody');
    tbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';

    try {
        const books = await api.get('/library/books');
        tbody.innerHTML = '';

        if (!books.length) {
            tbody.innerHTML = '<tr><td colspan="6">No books found.</td></tr>';
            return;
        }

        books.forEach((book) => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${book.ISBN ?? ''}</td>
                <td>${book.Title ?? ''}</td>
                <td>${book.Author ?? ''}</td>
                <td>${book.AvailableCopies ?? ''}</td>
                <td>${book.TotalCopies ?? ''}</td>
                <td class="table-actions"></td>
            `;

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'btn btn-secondary';
            editBtn.textContent = 'Edit';
            editBtn.addEventListener('click', () => startEditBook(book));
            row.querySelector('.table-actions').appendChild(editBtn);
            tbody.appendChild(row);
        });
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="6">Unable to load books.</td></tr>';
        setMessage('libraryMessage', error.message || 'Unable to load books', 'error');
    }
}

function startEditBook(book) {
    editingBookId = book.BookID;
    document.getElementById('bookFormTitle').textContent = 'Edit Book';
    document.getElementById('bookSubmitBtn').textContent = 'Update Book';
    document.getElementById('bookId').value = book.BookID;
    document.getElementById('isbn').value = book.ISBN || '';
    document.getElementById('title').value = book.Title || '';
    document.getElementById('author').value = book.Author || '';
    document.getElementById('category').value = book.Category || '';
    document.getElementById('publisher').value = book.Publisher || '';
    document.getElementById('publishedYear').value = book.PublishedYear || '';
    document.getElementById('edition').value = book.Edition || '';
    document.getElementById('location').value = book.Location || '';
    document.getElementById('totalCopies').value = book.TotalCopies;
    document.getElementById('availableCopies').value = book.AvailableCopies;
    document.getElementById('isDigital').value = book.IsDigital ? '1' : '0';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetBookForm() {
    editingBookId = null;
    document.getElementById('bookForm').reset();
    document.getElementById('bookId').value = '';
    document.getElementById('totalCopies').value = 1;
    document.getElementById('availableCopies').value = 1;
    document.getElementById('bookFormTitle').textContent = 'Add Book';
    document.getElementById('bookSubmitBtn').textContent = 'Add Book';
}

async function saveBook(event) {
    event.preventDefault();

    const payload = {
        isbn: document.getElementById('isbn').value.trim(),
        title: document.getElementById('title').value.trim(),
        author: document.getElementById('author').value.trim(),
        category: document.getElementById('category').value.trim(),
        publisher: document.getElementById('publisher').value.trim() || null,
        publishedYear: document.getElementById('publishedYear').value
            ? Number(document.getElementById('publishedYear').value)
            : null,
        edition: document.getElementById('edition').value.trim() || null,
        location: document.getElementById('location').value.trim() || null,
        totalCopies: Number(document.getElementById('totalCopies').value),
        availableCopies: Number(document.getElementById('availableCopies').value),
        isDigital: document.getElementById('isDigital').value === '1'
    };

    try {
        if (editingBookId) {
            await api.put(`/library/books/${editingBookId}`, payload);
            setMessage('libraryMessage', 'Book updated successfully.', 'success');
        } else {
            await api.post('/library/books', payload);
            setMessage('libraryMessage', 'Book added successfully.', 'success');
        }

        resetBookForm();
        await Promise.all([loadBooks(), loadLoanOptions()]);
    } catch (error) {
        setMessage('libraryMessage', error.message || 'Unable to save book', 'error');
    }
}

async function loadLoanOptions() {
    try {
        const options = await api.get('/library/options');

        fillSelect(
            document.getElementById('loanBookId'),
            options.availableBooks,
            'BookID',
            (b) => `${b.Title} (${b.AvailableCopies} available)`,
            'Select available book'
        );

        fillSelect(
            document.getElementById('loanStudentId'),
            options.students,
            'StudentID',
            (s) => `${s.StudentNumber} — ${s.FullName}`,
            'Select student'
        );
    } catch (error) {
        setMessage('libraryMessage', error.message || 'Unable to load loan options', 'error');
    }
}

async function loadLoans() {
    const tbody = document.getElementById('loansTableBody');
    tbody.innerHTML = '<tr><td colspan="7">Loading...</td></tr>';

    try {
        const loans = await api.get('/library/loans');
        tbody.innerHTML = '';

        if (!loans.length) {
            tbody.innerHTML = '<tr><td colspan="7">No loans found.</td></tr>';
            return;
        }

        loans.forEach((loan) => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${loan.Title ?? ''}</td>
                <td>${loan.StudentNumber} — ${loan.StudentName}</td>
                <td>${formatDate(loan.LoanDate)}</td>
                <td>${formatDate(loan.DueDate)}</td>
                <td>${loan.Status ?? ''}</td>
                <td>${formatMoney(loan.FineDue)}</td>
                <td class="table-actions"></td>
            `;

            if (loan.Status === 'Active' || loan.Status === 'Overdue') {
                const returnBtn = document.createElement('button');
                returnBtn.type = 'button';
                returnBtn.className = 'btn btn-primary';
                returnBtn.textContent = 'Return';
                returnBtn.addEventListener('click', () => returnLoan(loan.LoanID));
                row.querySelector('.table-actions').appendChild(returnBtn);
            } else {
                row.querySelector('.table-actions').textContent = '—';
            }

            tbody.appendChild(row);
        });
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="7">Unable to load loans.</td></tr>';
        setMessage('libraryMessage', error.message || 'Unable to load loans', 'error');
    }
}

async function saveLoan(event) {
    event.preventDefault();

    const payload = {
        bookId: Number(document.getElementById('loanBookId').value),
        studentId: Number(document.getElementById('loanStudentId').value),
        dueDate: document.getElementById('dueDate').value
    };

    try {
        await api.post('/library/loans', payload);
        setMessage('libraryMessage', 'Loan registered successfully.', 'success');
        event.target.reset();
        const due = new Date();
        due.setDate(due.getDate() + 14);
        document.getElementById('dueDate').value = due.toISOString().slice(0, 10);
        await Promise.all([loadBooks(), loadLoanOptions(), loadLoans()]);
    } catch (error) {
        setMessage('libraryMessage', error.message || 'Unable to register loan', 'error');
    }
}

async function returnLoan(loanId) {
    if (!confirm('Mark this book as returned?')) {
        return;
    }

    try {
        await api.post(`/library/loans/${loanId}/return`, {});
        setMessage('libraryMessage', 'Book returned successfully.', 'success');
        await Promise.all([loadBooks(), loadLoanOptions(), loadLoans()]);
    } catch (error) {
        setMessage('libraryMessage', error.message || 'Unable to return book', 'error');
    }
}
