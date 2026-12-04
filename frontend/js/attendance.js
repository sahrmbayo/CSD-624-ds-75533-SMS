document.addEventListener('DOMContentLoaded', async function () {
    if (!setupPageHeader()) {
        return;
    }

    document.getElementById('sessionDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('attendanceForm').addEventListener('submit', saveAttendance);

    await Promise.all([
        loadAttendanceOptions(),
        loadAttendanceRecords(),
        loadAttendanceSummary()
    ]);
});

async function loadAttendanceOptions() {
    try {
        const options = await api.get('/attendance/options');

        fillSelect(
            document.getElementById('studentId'),
            options.students,
            'StudentID',
            (s) => `${s.StudentNumber} — ${s.FullName}`,
            'Select student'
        );

        fillSelect(
            document.getElementById('timetableId'),
            options.sessions,
            'TimetableID',
            (s) => `${s.CourseCode} | ${s.DayName} ${s.StartTimeLabel}-${s.EndTimeLabel} | ${s.SessionType} | ${s.RoomCode}`,
            'Select session'
        );

        fillSelect(
            document.getElementById('status'),
            (options.statuses || []).map((status) => ({ value: status, label: status })),
            'value',
            (s) => s.label,
            'Select status'
        );

        fillSelect(
            document.getElementById('recordedBy'),
            options.lecturers,
            'LecturerID',
            (l) => `${[l.Title, l.FirstName, l.LastName].filter(Boolean).join(' ')}`,
            'Optional lecturer'
        );
    } catch (error) {
        setMessage('attendanceMessage', error.message || 'Unable to load attendance options', 'error');
    }
}

async function loadAttendanceRecords() {
    const tbody = document.getElementById('attendanceTableBody');
    tbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';

    try {
        const records = await api.get('/attendance');
        renderTable(
            tbody,
            records,
            [
                (r) => `${r.StudentNumber} — ${r.StudentName}`,
                (r) => `${r.CourseCode} — ${r.CourseName}`,
                'SessionType',
                (r) => formatDate(r.SessionDate),
                'Status',
                (r) => r.RecordedByName || '—'
            ],
            'No attendance records found.'
        );
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="6">Unable to load attendance records.</td></tr>';
        setMessage('attendanceMessage', error.message || 'Unable to load attendance', 'error');
    }
}

async function loadAttendanceSummary() {
    const tbody = document.getElementById('attendanceSummaryBody');
    tbody.innerHTML = '<tr><td colspan="4">Loading...</td></tr>';

    try {
        const summary = await api.get('/attendance/summary');
        renderTable(
            tbody,
            summary,
            [
                (s) => `${s.StudentNumber} — ${s.StudentName}`,
                'TotalSessions',
                'AttendedSessions',
                (s) => `${s.AttendancePercentage}%`
            ],
            'No attendance summary available yet.'
        );
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="4">Unable to load attendance summary.</td></tr>';
        setMessage('attendanceMessage', error.message || 'Unable to load attendance summary', 'error');
    }
}

async function saveAttendance(event) {
    event.preventDefault();

    const payload = {
        studentId: Number(document.getElementById('studentId').value),
        timetableId: Number(document.getElementById('timetableId').value),
        sessionDate: document.getElementById('sessionDate').value,
        status: document.getElementById('status').value,
        recordedBy: document.getElementById('recordedBy').value
            ? Number(document.getElementById('recordedBy').value)
            : null,
        notes: document.getElementById('notes').value.trim() || null
    };

    try {
        await api.post('/attendance', payload);
        setMessage('attendanceMessage', 'Attendance recorded successfully.', 'success');
        event.target.reset();
        document.getElementById('sessionDate').value = new Date().toISOString().slice(0, 10);
        await Promise.all([loadAttendanceRecords(), loadAttendanceSummary()]);
    } catch (error) {
        setMessage('attendanceMessage', error.message || 'Unable to record attendance', 'error');
    }
}
