document.addEventListener('DOMContentLoaded', function () {

    const session = requireAuth();

    if (!session) {
        return;
    }

    const user = session.user;
    const welcomeMessage = document.getElementById('welcomeMessage');
    const loggedInUser = document.getElementById('loggedInUser');
    const dashboardError = document.getElementById('dashboardError');

    if (user && user.fullName) {
        welcomeMessage.textContent =
            `Welcome, ${user.fullName}. You are signed in to the Student Management System.`;
    }

    if (loggedInUser && user) {
        const name = user.fullName || user.email || 'User';
        const role = user.role || 'Unknown role';
        loggedInUser.textContent = `${name} (${role})`;
    }

    loadDashboardSummary();
});

async function loadDashboardSummary() {
    const dashboardError = document.getElementById('dashboardError');
    const fields = [
        'totalStudents',
        'totalCourses',
        'totalDepartments',
        'totalLecturers',
        'totalEnrolments',
        'totalLibraryBooks'
    ];

    fields.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            el.textContent = 'Loading...';
            el.classList.add('is-loading');
        }
    });

    if (dashboardError) {
        dashboardError.hidden = true;
        dashboardError.textContent = '';
    }

    try {
        const summary = await api.get('/dashboard/summary');

        fields.forEach((id) => {
            const el = document.getElementById(id);
            if (!el) {
                return;
            }

            const value = summary[id];
            el.textContent = Number.isFinite(Number(value)) ? Number(value) : 0;
            el.classList.remove('is-loading');
        });
    } catch (error) {
        console.error('Unable to load dashboard statistics:', error);

        fields.forEach((id) => {
            const el = document.getElementById(id);
            if (el) {
                el.textContent = '—';
                el.classList.remove('is-loading');
            }
        });

        if (dashboardError) {
            dashboardError.textContent =
                error.message || 'Unable to load dashboard statistics';
            dashboardError.hidden = false;
        }
    }
}
