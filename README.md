# Student Management System

A full-stack student management application built with:

- **Frontend:** HTML, CSS, vanilla JavaScript
- **Backend:** Node.js and Express
- **Database:** Microsoft SQL Server (Windows Authentication via `msnodesqlv8`)
- **Auth:** JWT + bcrypt password hashing

## Prerequisites

Before running the app, make sure you have:

1. **Node.js** (v18 or later recommended)
2. **Microsoft SQL Server** with the `StudentManagementDB` database
3. **ODBC Driver 18 for SQL Server**
4. SQL Server Express (or equivalent) running locally
5. The project database tables, sample data, and stored procedures already created

## Project structure

```text
StudentManagementSystem/
├── backend/
│   ├── server.js
│   ├── db.js
│   ├── .env
│   ├── routes/
│   ├── middleware/
│   ├── scripts/
│   └── sql/
└── frontend/
    ├── index.html
    ├── dashboard.html
    ├── students.html
    ├── courses.html
    ├── grades.html
    ├── attendance.html
    ├── library.html
    ├── fees.html
    ├── css/
    └── js/
```

## 1. Configure environment variables

Go to the backend folder:

```powershell
cd C:\Users\Marion\Desktop\StudentManagementSystem\backend
```


Edit `.env` and set values for your machine:

```env
DB_SERVER=YOUR_PC_NAME\SQLEXPRESS
DB_NAME=StudentManagementDB
DB_ENCRYPT=false

JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=8h

PORT=3000
NODE_ENV=development
```

Notes:

- Replace `YOUR_PC_NAME\SQLEXPRESS` with your real SQL Server instance name.
- Use a long random value for `JWT_SECRET`.
- This app uses **Windows Authentication**. Do not put a SQL username/password in `.env`.

## 2. Install backend dependencies

From the `backend` folder:

```powershell
npm install
```

If needed, also ensure `msnodesqlv8` is available for the SQL Server connection:

```powershell
npm install msnodesqlv8
```

## 3. Prepare the database (first-time setup)

### Create the Users table

In SQL Server Management Studio (SSMS), run:

`backend/sql/create-users-table.sql`

against `StudentManagementDB`.

### Create the grade stored procedure (if missing)

Run:

`backend/sql/create-usp-record-grade.sql`

against `StudentManagementDB`.

### Create the first SuperAdmin account

From the `backend` folder:

```powershell
npm run create-admin
```

Enter:

- Full name
- Email
- Password (and confirmation)

This creates a `SuperAdmin` user with a hashed password. There is no public API for creating the first admin.

## 4. Start the backend server

From the `backend` folder:

```powershell
npm start
```

You should see messages similar to:

```text
Server running at http://localhost:3000
Connected to SQL Server successfully!
```

The API will be available at:

`http://localhost:3000`

Useful checks:

- Home: `http://localhost:3000/`
- Database test: `http://localhost:3000/api/test-db`

## 5. Open the frontend

Open this file in your browser:

`frontend/index.html`

Or browse to it from File Explorer:

`C:\Users\Marion\Desktop\StudentManagementSystem\frontend\index.html`

Then:

1. Log in with the SuperAdmin email and password you created
2. You will be redirected to the dashboard
3. Use the navigation links for Students, Courses, Grades, Attendance, Library, and Fees

## Available modules

After login you can:

- View live dashboard statistics
- Register and list students
- Manage courses and enrol students
- Record grades against assessments
- Record attendance and view percentages
- Manage library books, loans, and returns
- View fees, balances, and record payments

## Common commands

```powershell
# Move into backend
cd C:\Users\Marion\Desktop\StudentManagementSystem\backend

# Install dependencies
npm install

# Create first admin user
npm run create-admin

# Start API server
npm start
```

## Troubleshooting

### SQL Server connection failed

- Confirm SQL Server (`SQLEXPRESS`) is running
- Confirm `DB_SERVER` in `.env` matches your computer name and instance
- Confirm ODBC Driver 18 is installed
- Confirm Windows Authentication works for your Windows user

### Login fails

- Confirm you ran `npm run create-admin`
- Confirm the Users table exists
- Confirm the backend is running on port 3000

### Frontend cannot load data

- Confirm the backend is running at `http://localhost:3000`
- Confirm you are logged in (a JWT token is stored as `sms_token`)
- Open the browser developer tools console for API errors
