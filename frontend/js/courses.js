let courseOptions = { departments: [], lecturers: [] };
let editingCourseId = null;

document.addEventListener('DOMContentLoaded', async function () {
    if (!setupPageHeader()) {
        return;
    }

    document.getElementById('courseForm').addEventListener('submit', saveCourse);
    document.getElementById('courseResetBtn').addEventListener('click', resetCourseForm);
    document.getElementById('enrolmentForm').addEventListener('submit', saveEnrolment);

    await Promise.all([
        loadCourseOptions(),
        loadCourses(),
        loadEnrolmentOptions(),
        loadEnrolments()
    ]);
});

async function loadCourseOptions() {
    try {
        courseOptions = await api.get('/courses/options');

        fillSelect(
            document.getElementById('departmentId'),
            courseOptions.departments,
            'DepartmentID',
            (d) => `${d.DeptCode} — ${d.DeptName}`,
            'Select department'
        );

        fillSelect(
            document.getElementById('lecturerId'),
            courseOptions.lecturers,
            'LecturerID',
            (l) => `${l.StaffNumber} — ${[l.Title, l.FirstName, l.LastName].filter(Boolean).join(' ')}`,
            'Select lecturer'
        );
    } catch (error) {
        setMessage('courseMessage', error.message || 'Unable to load course options', 'error');
    }
}

async function loadCourses() {
    const tbody = document.getElementById('coursesTableBody');
    tbody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';

    try {
        const courses = await api.get('/courses');
        tbody.innerHTML = '';

        if (!courses.length) {
            tbody.innerHTML = '<tr><td colspan="6">No courses found.</td></tr>';
            return;
        }

        courses.forEach((course) => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${course.CourseCode ?? ''}</td>
                <td>${course.CourseName ?? ''}</td>
                <td>${course.Credits ?? ''}</td>
                <td>${course.DeptName ?? ''}</td>
                <td>${course.LecturerName ?? ''}</td>
                <td class="table-actions"></td>
            `;

            const actions = row.querySelector('.table-actions');

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'btn btn-secondary';
            editBtn.textContent = 'Edit';
            editBtn.addEventListener('click', () => startEditCourse(course));

            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.className = 'btn btn-danger';
            deleteBtn.textContent = 'Delete';
            deleteBtn.addEventListener('click', () => deleteCourse(course.CourseID, course.CourseCode));

            actions.appendChild(editBtn);
            actions.appendChild(deleteBtn);
            tbody.appendChild(row);
        });
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="6">Unable to load courses.</td></tr>';
        setMessage('courseMessage', error.message || 'Unable to load courses', 'error');
    }
}

function startEditCourse(course) {
    editingCourseId = course.CourseID;
    document.getElementById('courseFormTitle').textContent = 'Edit Course';
    document.getElementById('courseSubmitBtn').textContent = 'Update Course';
    document.getElementById('courseId').value = course.CourseID;
    document.getElementById('courseCode').value = course.CourseCode || '';
    document.getElementById('courseName').value = course.CourseName || '';
    document.getElementById('departmentId').value = course.DepartmentID;
    document.getElementById('lecturerId').value = course.LecturerID;
    document.getElementById('credits').value = course.Credits;
    document.getElementById('level').value = course.Level;
    document.getElementById('semester').value = course.Semester;
    document.getElementById('maxStudents').value = course.MaxStudents;
    document.getElementById('description').value = course.Description || '';
    document.getElementById('isActive').value = course.IsActive ? '1' : '0';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetCourseForm() {
    editingCourseId = null;
    document.getElementById('courseForm').reset();
    document.getElementById('courseId').value = '';
    document.getElementById('courseFormTitle').textContent = 'Add Course';
    document.getElementById('courseSubmitBtn').textContent = 'Add Course';
    setMessage('courseMessage', '', 'success');
}

async function saveCourse(event) {
    event.preventDefault();

    const payload = {
        courseCode: document.getElementById('courseCode').value.trim(),
        courseName: document.getElementById('courseName').value.trim(),
        departmentId: Number(document.getElementById('departmentId').value),
        lecturerId: Number(document.getElementById('lecturerId').value),
        credits: Number(document.getElementById('credits').value),
        level: Number(document.getElementById('level').value),
        semester: Number(document.getElementById('semester').value),
        maxStudents: Number(document.getElementById('maxStudents').value),
        description: document.getElementById('description').value.trim() || null,
        isActive: document.getElementById('isActive').value === '1'
    };

    try {
        if (editingCourseId) {
            await api.put(`/courses/${editingCourseId}`, payload);
            setMessage('courseMessage', 'Course updated successfully.', 'success');
        } else {
            await api.post('/courses', payload);
            setMessage('courseMessage', 'Course created successfully.', 'success');
        }

        resetCourseForm();
        await Promise.all([loadCourses(), loadEnrolmentOptions()]);
    } catch (error) {
        setMessage('courseMessage', error.message || 'Unable to save course', 'error');
    }
}

async function deleteCourse(courseId, courseCode) {
    if (!confirm(`Delete course ${courseCode}?`)) {
        return;
    }

    try {
        await api.delete(`/courses/${courseId}`);
        setMessage('courseMessage', 'Course deleted successfully.', 'success');
        await Promise.all([loadCourses(), loadEnrolmentOptions(), loadEnrolments()]);
    } catch (error) {
        setMessage('courseMessage', error.message || 'Unable to delete course', 'error');
    }
}

async function loadEnrolmentOptions() {
    try {
        const options = await api.get('/enrolments/options');

        fillSelect(
            document.getElementById('enrolStudentNumber'),
            options.students,
            'StudentNumber',
            (s) => `${s.StudentNumber} — ${s.FullName}`,
            'Select student'
        );

        fillSelect(
            document.getElementById('enrolCourseCode'),
            options.courses,
            'CourseCode',
            (c) => `${c.CourseCode} — ${c.CourseName}`,
            'Select course'
        );

        const yearSelect = document.getElementById('enrolAcademicYear');
        yearSelect.innerHTML = '<option value="">Select academic year</option>';
        (options.academicYears || []).forEach((year) => {
            const option = document.createElement('option');
            option.value = year;
            option.textContent = year;
            yearSelect.appendChild(option);
        });
    } catch (error) {
        setMessage('courseMessage', error.message || 'Unable to load enrolment options', 'error');
    }
}

async function loadEnrolments() {
    const tbody = document.getElementById('enrolmentsTableBody');
    tbody.innerHTML = '<tr><td colspan="5">Loading...</td></tr>';

    try {
        const enrolments = await api.get('/enrolments');
        renderTable(
            tbody,
            enrolments,
            [
                (e) => `${e.StudentNumber} — ${e.StudentName}`,
                (e) => `${e.CourseCode} — ${e.CourseName}`,
                'AcademicYear',
                'Semester',
                'Status'
            ],
            'No enrolments found.'
        );
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="5">Unable to load enrolments.</td></tr>';
        setMessage('courseMessage', error.message || 'Unable to load enrolments', 'error');
    }
}

async function saveEnrolment(event) {
    event.preventDefault();

    const payload = {
        studentNumber: document.getElementById('enrolStudentNumber').value,
        courseCode: document.getElementById('enrolCourseCode').value,
        academicYear: document.getElementById('enrolAcademicYear').value,
        semester: Number(document.getElementById('enrolSemester').value)
    };

    try {
        await api.post('/enrolments', payload);
        setMessage('courseMessage', 'Student enrolled successfully.', 'success');
        event.target.reset();
        await loadEnrolments();
    } catch (error) {
        setMessage('courseMessage', error.message || 'Unable to enrol student', 'error');
    }
}
