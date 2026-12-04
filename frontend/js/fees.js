let feeOptions = { students: [], fees: [], paymentMethods: [] };

document.addEventListener('DOMContentLoaded', async function () {
    if (!setupPageHeader()) {
        return;
    }

    document.getElementById('paymentDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('paymentForm').addEventListener('submit', savePayment);
    document.getElementById('studentId').addEventListener('change', filterFeesForStudent);

    await Promise.all([
        loadFeeOptions(),
        loadFeeSchedule(),
        loadBalances(),
        loadPayments()
    ]);
});

async function loadFeeOptions() {
    try {
        feeOptions = await api.get('/fees/options');

        fillSelect(
            document.getElementById('studentId'),
            feeOptions.students,
            'StudentID',
            (s) => `${s.StudentNumber} — ${s.FullName} (${s.ProgrammeLevel})`,
            'Select student'
        );

        fillSelect(
            document.getElementById('paymentMethod'),
            (feeOptions.paymentMethods || []).map((method) => ({ value: method, label: method })),
            'value',
            (m) => m.label,
            'Select payment method'
        );

        filterFeesForStudent();
    } catch (error) {
        setMessage('feesMessage', error.message || 'Unable to load fee options', 'error');
    }
}

function filterFeesForStudent() {
    const studentId = Number(document.getElementById('studentId').value);
    const student = feeOptions.students.find((item) => Number(item.StudentID) === studentId);

    let fees = feeOptions.fees || [];
    if (student) {
        fees = fees.filter((fee) => fee.ProgrammeLevel === student.ProgrammeLevel);
    }

    fillSelect(
        document.getElementById('feeId'),
        fees,
        'FeeID',
            (f) => `${f.FeeType} | ${f.EnrolmentYearCode || f.YearCode} | ${formatMoney(f.Amount, f.Currency)}`,
            'Select fee'
        );
    }

async function loadFeeSchedule() {
    const tbody = document.getElementById('feeScheduleBody');
    tbody.innerHTML = '<tr><td colspan="5">Loading...</td></tr>';

    try {
        const schedule = await api.get('/fees/schedule');
        renderTable(
            tbody,
            schedule,
            [
                (f) => f.EnrolmentYearCode || f.YearCode,
                'ProgrammeLevel',
                'FeeType',
                (f) => formatMoney(f.Amount, f.Currency),
                (f) => formatDate(f.DueDate)
            ],
            'No fee schedule records found.'
        );
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="5">Unable to load fee schedule.</td></tr>';
        setMessage('feesMessage', error.message || 'Unable to load fee schedule', 'error');
    }
}

async function loadBalances() {
    const tbody = document.getElementById('balancesBody');
    tbody.innerHTML = '<tr><td colspan="5">Loading...</td></tr>';

    try {
        const balances = await api.get('/fees/balances');
        renderTable(
            tbody,
            balances,
            [
                (b) => `${b.StudentNumber} — ${b.StudentName}`,
                (b) => `${b.FeeType} (${b.EnrolmentYearCode || b.YearCode})`,
                (b) => formatMoney(b.FeeAmount, b.Currency),
                (b) => formatMoney(b.TotalPaid, b.Currency),
                (b) => formatMoney(b.OutstandingBalance, b.Currency)
            ],
            'No balance records found.'
        );
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="5">Unable to load balances.</td></tr>';
        setMessage('feesMessage', error.message || 'Unable to load balances', 'error');
    }
}

async function loadPayments() {
    const tbody = document.getElementById('paymentsBody');
    tbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';

    try {
        const payments = await api.get('/fees/payments');
        renderTable(
            tbody,
            payments,
            [
                (p) => `${p.StudentNumber} — ${p.StudentName}`,
                (p) => `${p.FeeType} (${p.EnrolmentYearCode || p.YearCode})`,
                (p) => formatMoney(p.AmountPaid, p.Currency),
                'PaymentMethod',
                (p) => formatDate(p.PaymentDate),
                (p) => p.TransactionRef || '—'
            ],
            'No payments found.'
        );
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="6">Unable to load payments.</td></tr>';
        setMessage('feesMessage', error.message || 'Unable to load payments', 'error');
    }
}

async function savePayment(event) {
    event.preventDefault();

    const payload = {
        studentId: Number(document.getElementById('studentId').value),
        feeId: Number(document.getElementById('feeId').value),
        amountPaid: Number(document.getElementById('amountPaid').value),
        paymentMethod: document.getElementById('paymentMethod').value,
        paymentDate: document.getElementById('paymentDate').value || null,
        transactionRef: document.getElementById('transactionRef').value.trim() || null,
        notes: document.getElementById('notes').value.trim() || null
    };

    try {
        await api.post('/fees/payments', payload);
        setMessage('feesMessage', 'Payment recorded successfully.', 'success');
        event.target.reset();
        document.getElementById('paymentDate').value = new Date().toISOString().slice(0, 10);
        filterFeesForStudent();
        await Promise.all([loadBalances(), loadPayments()]);
    } catch (error) {
        setMessage('feesMessage', error.message || 'Unable to record payment', 'error');
    }
}
