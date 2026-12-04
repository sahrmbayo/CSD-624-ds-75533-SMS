let gradeOptions = { enrolments: [], assessments: [], lecturers: [] };

document.addEventListener('DOMContentLoaded', async function () {
    if (!setupPageHeader()) {
        return;
    }

    document.getElementById('gradeForm').addEventListener('submit', saveGrade);
    document.getElementById('enrolmentId').addEventListener('change', filterAssessments);

    await Promise.all([
        loadGradeOptions(),
        loadAssessments(),
        loadGrades()
    ]);
});

async function loadGradeOptions() {
    try {
        gradeOptions = await api.get('/grades/options');

        fillSelect(
            document.getElementById('enrolmentId'),
            gradeOptions.enrolments,
            'EnrolmentID',
            (e) => `${e.StudentNumber} — ${e.StudentName} | ${e.CourseCode}`,
            'Select enrolled student'
        );

        fillSelect(
            document.getElementById('gradedBy'),
            gradeOptions.lecturers,
            'LecturerID',
            (l) => `${[l.Title, l.FirstName, l.LastName].filter(Boolean).join(' ')}`,
            'Optional lecturer'
        );

        filterAssessments();
    } catch (error) {
        setMessage('gradeMessage', error.message || 'Unable to load grade options', 'error');
    }
}

function filterAssessments() {
    const enrolmentId = Number(document.getElementById('enrolmentId').value);
    const enrolment = gradeOptions.enrolments.find(
        (item) => Number(item.EnrolmentID) === enrolmentId
    );

    let assessments = gradeOptions.assessments || [];
    if (enrolment) {
        assessments = assessments.filter(
            (item) => item.CourseCode === enrolment.CourseCode
        );
    }

    fillSelect(
        document.getElementById('assessmentId'),
        assessments,
        'AssessmentID',
        (a) => `${a.AssessmentName} (${a.AssessmentType}, max ${a.MaxMarks})`,
        'Select assessment'
    );
}

async function loadAssessments() {
    const tbody = document.getElementById('assessmentsTableBody');
    tbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';

    try {
        const assessments = await api.get('/grades/assessments');
        renderTable(
            tbody,
            assessments,
            [
                (a) => `${a.CourseCode} — ${a.CourseName}`,
                'AssessmentName',
                'AssessmentType',
                'MaxMarks',
                (a) => `${a.Weighting}%`,
                (a) => formatDate(a.DueDate)
            ],
            'No assessments found.'
        );
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="6">Unable to load assessments.</td></tr>';
        setMessage('gradeMessage', error.message || 'Unable to load assessments', 'error');
    }
}

async function loadGrades() {
    const tbody = document.getElementById('gradesTableBody');
    tbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';

    try {
        const grades = await api.get('/grades');
        renderTable(
            tbody,
            grades,
            [
                (g) => `${g.StudentNumber} — ${g.StudentName}`,
                (g) => `${g.CourseCode} — ${g.CourseName}`,
                'AssessmentName',
                (g) => `${g.MarksObtained} / ${g.MaxMarks}`,
                'GradeBand',
                (g) => g.GradedByName || '—'
            ],
            'No grades found.'
        );
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="6">Unable to load grades.</td></tr>';
        setMessage('gradeMessage', error.message || 'Unable to load grades', 'error');
    }
}

async function saveGrade(event) {
    event.preventDefault();

    const payload = {
        enrolmentId: Number(document.getElementById('enrolmentId').value),
        assessmentId: Number(document.getElementById('assessmentId').value),
        marksObtained: Number(document.getElementById('marksObtained').value),
        gradedBy: document.getElementById('gradedBy').value
            ? Number(document.getElementById('gradedBy').value)
            : null,
        comments: document.getElementById('comments').value.trim() || null
    };

    try {
        await api.post('/grades', payload);
        setMessage('gradeMessage', 'Grade recorded successfully.', 'success');
        event.target.reset();
        filterAssessments();
        await loadGrades();
    } catch (error) {
        setMessage('gradeMessage', error.message || 'Unable to record grade', 'error');
    }
}
