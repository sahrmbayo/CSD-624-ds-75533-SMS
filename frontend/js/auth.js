const SMS_TOKEN_KEY = 'sms_token';
const SMS_USER_KEY = 'sms_user';

function getStoredUser() {
    try {
        const raw = localStorage.getItem(SMS_USER_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (error) {
        console.error('Unable to parse stored user:', error);
        localStorage.removeItem(SMS_USER_KEY);
        return null;
    }
}

function requireAuth() {
    const token = localStorage.getItem(SMS_TOKEN_KEY);

    if (!token) {
        window.location.href = 'index.html';
        return null;
    }

    return {
        token,
        user: getStoredUser()
    };
}

async function login(email, password) {
    const response = await fetch(
        'http://localhost:3000/api/auth/login',
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        }
    );

    let data = {};

    try {
        data = await response.json();
    } catch (error) {
        throw new Error('Unexpected response from the server');
    }

    if (!response.ok) {
        throw new Error(data.error || 'Login failed');
    }

    if (!data.token) {
        throw new Error('Login failed: no token returned');
    }

    localStorage.setItem(SMS_TOKEN_KEY, data.token);

    if (data.user) {
        localStorage.setItem(SMS_USER_KEY, JSON.stringify(data.user));
    }

    window.location.href = 'dashboard.html';
}

function logout() {
    localStorage.removeItem(SMS_TOKEN_KEY);
    localStorage.removeItem(SMS_USER_KEY);
    window.location.href = 'index.html';
}
