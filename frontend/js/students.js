document.addEventListener('DOMContentLoaded', async function () {
    if (!setupPageHeader()) {
        return;
    }

    await loadDepartments();
    await loadStudents();

    document.getElementById('studentForm')
        .addEventListener('submit', async function (event) {
            event.preventDefault();

            const student = {
                studentNumber: document.getElementById('studentNumber').value.trim(),
                firstName: document.getElementById('firstName').value.trim(),
                lastName: document.getElementById('lastName').value.trim(),
                dateOfBirth: document.getElementById('dateOfBirth').value,
                gender: document.getElementById('gender').value,
                email: document.getElementById('email').value.trim(),
                phone: document.getElementById('phone').value.trim() || null,
                address: document.getElementById('address').value.trim() || null,
                departmentId: Number(document.getElementById('departmentId').value),
                enrolmentYear: Number(document.getElementById('enrolmentYear').value),
                programmeLevel: document.getElementById('programmeLevel').value
            };

            try {
                await api.post('/students', student);
                setMessage('studentMessage', 'Student registered successfully!', 'success');
                this.reset();
                await loadStudents();
            } catch (error) {
                setMessage('studentMessage', error.message || 'Unable to register student', 'error');
            }
        });
});

async function loadDepartments() {
    try {
        const options = await api.get('/courses/options');
        fillSelect(
            document.getElementById('departmentId'),
            options.departments,
            'DepartmentID',
            (d) => `${d.DeptCode} — ${d.DeptName}`,
            'Select department'
        );
    } catch (error) {
        setMessage('studentMessage', error.message || 'Unable to load departments', 'error');
    }
}

async function loadStudents() {
    const tableBody = document.getElementById('studentsTableBody');
    tableBody.innerHTML = '<tr><td colspan="5">Loading...</td></tr>';

    try {
        const students = await api.get('/students');
        renderTable(
            tableBody,
            students,
            ['StudentNumber', 'FirstName', 'LastName', 'Email', 'DeptName'],
            'No students found.'
        );
    } catch (error) {
        tableBody.innerHTML = '<tr><td colspan="5">Unable to load students.</td></tr>';
        setMessage('studentMessage', error.message || 'Unable to load students', 'error');
    }
}
