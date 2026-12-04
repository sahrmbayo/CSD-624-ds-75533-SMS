
const API_BASE = 'http://localhost:3000/api';

async function apiFetch(endpoint, options = {}) {
    const token = localStorage.getItem('sms_token');

    const config = {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? {
                'Authorization': `Bearer ${token}`
            } : {}),
            ...(options.headers || {})
        }
    };

    try {
        const response = await fetch(`${API_BASE}${endpoint}`, config);

        if (response.status === 401) {
            localStorage.removeItem('sms_token');
            localStorage.removeItem('sms_user');
            window.location.href = 'index.html';
            throw new Error('Session expired. Please log in again.');
        }

        let data = {};
        const contentType = response.headers.get('content-type') || '';

        if (contentType.includes('application/json')) {
            data = await response.json();
        }

        if (!response.ok) {
            throw new Error(data.error || `HTTP ${response.status}`);
        }

        return data;

    } catch (err) {
        console.error('API Error:', err);
        throw err;
    }
}

const api = {
    get: (endpoint) => apiFetch(endpoint),

    post: (endpoint, body) => apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(body)
    }),

    put: (endpoint, body) => apiFetch(endpoint, {
        method: 'PUT',
        body: JSON.stringify(body)
    }),

    delete: (endpoint) => apiFetch(endpoint, {
        method: 'DELETE'
    }),

    patch: (endpoint, body) => apiFetch(endpoint, {
        method: 'PATCH',
        body: JSON.stringify(body)
    })
};
