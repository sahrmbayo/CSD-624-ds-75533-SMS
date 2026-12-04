function setMessage(elementId, text, type) {
    const el = document.getElementById(elementId);
    if (!el) {
        return;
    }

    if (!text) {
        el.hidden = true;
        el.textContent = '';
        el.classList.remove('form-error', 'form-success');
        return;
    }

    el.hidden = false;
    el.textContent = text;
    el.classList.remove('form-error', 'form-success');
    el.classList.add(type === 'success' ? 'form-success' : 'form-error');
}

function fillSelect(selectEl, items, valueKey, labelFn, placeholder) {
    if (!selectEl) {
        return;
    }

    const current = selectEl.value;
    selectEl.innerHTML = '';

    const placeholderOption = document.createElement('option');
    placeholderOption.value = '';
    placeholderOption.textContent = placeholder || 'Select an option';
    selectEl.appendChild(placeholderOption);

    (items || []).forEach((item) => {
        const option = document.createElement('option');
        option.value = item[valueKey];
        option.textContent = typeof labelFn === 'function'
            ? labelFn(item)
            : String(item[valueKey]);
        selectEl.appendChild(option);
    });

    if (current) {
        selectEl.value = current;
    }
}

function renderTable(tbody, rows, columns, emptyMessage) {
    if (!tbody) {
        return;
    }

    tbody.innerHTML = '';

    if (!rows || rows.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = columns.length;
        cell.textContent = emptyMessage || 'No records found.';
        row.appendChild(cell);
        tbody.appendChild(row);
        return;
    }

    rows.forEach((item) => {
        const row = document.createElement('tr');
        columns.forEach((column) => {
            const cell = document.createElement('td');
            const value = typeof column === 'function'
                ? column(item)
                : item[column];
            cell.textContent = value ?? '';
            row.appendChild(cell);
        });
        tbody.appendChild(row);
    });
}

function formatDate(value) {
    if (!value) {
        return '';
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return String(value).slice(0, 10);
    }

    return date.toISOString().slice(0, 10);
}

function formatMoney(value, currency) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
        return '';
    }

    return `${currency || 'GBP'} ${amount.toFixed(2)}`;
}

function setupPageHeader() {
    const session = requireAuth();
    if (!session) {
        return null;
    }

    const user = session.user;
    const loggedInUser = document.getElementById('loggedInUser');

    if (loggedInUser && user) {
        const name = user.fullName || user.email || 'User';
        const role = user.role || 'Unknown role';
        loggedInUser.textContent = `${name} (${role})`;
    }

    return session;
}
