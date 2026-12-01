# Kujdesi — Medical Appointment Platform

## Project Overview

Kujdesi is a full-stack appointment booking application with a patient-facing website, a REST API, and a shared administrator and doctor portal. It demonstrates role-based workflows for finding doctors, booking appointments, and managing clinic schedules.

> **Portfolio project:** Kujdesi is not a medical device and does not diagnose or treat medical conditions. Use synthetic data only in public demos.

## Main Features

- Patient registration, sign-in, profile editing, and appointment history.
- Doctor directory with specialty filters and appointment availability.
- Appointment booking, cancellation, completion, and recovery of pending slot operations.
- Separate administrator and doctor experiences in one portal.
- Optional symptom-to-specialty suggestions through Groq, with a keyword fallback.
- Optional booking and cancellation email notifications through Resend.
- Doctor and patient profile image uploads through Cloudinary.

Payments are not implemented in the current codebase.

## Patient Website

The React patient website provides home, doctor directory, specialty-filtered directory, doctor appointment, login/registration, profile, and appointment-history pages. Patients can inspect available appointment slots, book a free slot, review appointment status, and cancel an active appointment. The server rechecks slot availability when a booking is submitted.

## Admin Dashboard

Administrators can view dashboard counts and recent appointments, review all appointments and doctors, add doctor records, change doctor availability, cancel appointments, and request recovery of pending slot operations.

## Doctor Dashboard

Doctors can view their appointment list and dashboard counts, cancel appointments, mark appointments complete, and update their address and availability from the profile page.

## AI Chatbot

The patient website includes an Albanian-language symptom assistant. When `GROQ_API_KEY` is configured, the backend asks Groq to suggest one specialty from the supported list. The backend validates the response and can use keyword-based routing if Groq is unavailable. The app then looks for doctors with available slots and may return alternatives.

The assistant is an appointment-discovery aid, not a diagnosis or treatment tool. When enabled, symptom text is sent to Groq for processing. Review the provider's terms and privacy settings before enabling it for a demo.

## Technologies Used

- **Patient website:** React 18, React Router 6, Vite 5, Axios, Tailwind CSS 3, React Toastify.
- **Admin and doctor portal:** React 18, React Router 6, Vite 5, Axios, Tailwind CSS 3, React Toastify.
- **API:** Node.js ES modules, Express 4, Mongoose 8, MongoDB, JSON Web Tokens, bcrypt, Multer, validator, CORS, and dotenv.
- **Integrations:** Cloudinary for images; optional Groq for chatbot recommendations; optional Resend for email.
- **Quality tools:** Node.js built-in test runner and ESLint.

Declared dependency ranges and exact lockfile resolutions are available in the `package.json` and `package-lock.json` files for each application.

## System Architecture

The patient website and admin/doctor portal are independent React applications. Both call the Express API using `VITE_BACKEND_URL`. The API groups endpoints under `/api/user`, `/api/doctor`, and `/api/admin`; role-specific middleware validates signed tokens before protected operations. Mongoose models persist users, doctors, and appointments in MongoDB. The backend can also connect to Cloudinary, Groq, and Resend when configured.

## Project Structure

```text
Projekti2/
├── admin/       # Administrator and doctor portal (React/Vite)
├── backend/     # Express API, MongoDB models, middleware, tests, integrations
├── frontend/    # Patient website (React/Vite)
└── README.md
```

## Installation and Setup

### Requirements

- Node.js 18 or newer and npm.
- A MongoDB instance for backend workflows.
- Cloudinary credentials for image uploads.
- Optional Groq and Resend credentials for those integrations.

### Configure environment files

From the project root, create local environment files from the committed examples:

```powershell
Copy-Item .\backend\.env.example .\backend\.env
Copy-Item .\frontend\.env.example .\frontend\.env
Copy-Item .\admin\.env.example .\admin\.env
```

Edit the local `.env` files with your own values. Do not commit them. The `.env.example` files contain placeholders and local defaults only.

### Install dependencies

Install each application's locked dependencies from its folder:

```powershell
Set-Location .\backend
npm ci
```

```powershell
Set-Location .\frontend
npm ci
```

```powershell
Set-Location .\admin
npm ci
```

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB server URI without a database path; the backend appends `/prescripto`. |
| `JWT_SECRET` | Yes | Signs patient, doctor, and administrator authentication tokens. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Yes | Administrator login credentials. |
| `CLOUDINARY_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_SECRET_KEY` | For uploads | Cloudinary account configuration for image uploads. |
| `PORT` | No | API port; defaults to `4000`. |
| `CORS_ORIGINS` | No | Comma-separated exact browser origins. Local defaults allow `localhost` and `127.0.0.1` on ports `5173` and `5174`. |
| `GROQ_API_KEY` | No | Enables Groq-backed chatbot recommendations. Without it, keyword matching is used. |
| `GROQ_MODEL` | No | Groq model; defaults to `llama-3.3-70b-versatile`. |
| `RESEND_API_KEY` | No | Enables booking and cancellation email delivery. |
| `ADMIN_NOTIFICATION_EMAIL` | No | Administrator notification recipient; falls back to `ADMIN_EMAIL`. |
| `EMAIL_FROM` | No | Sender identity for Resend. |

### Patient website and admin portal

Set `VITE_BACKEND_URL` in both `frontend/.env` and `admin/.env` to the API base URL, including protocol and port (for example, `http://localhost:4000`). This value is included in browser code and must not contain secrets.

## Running the Application

Start the backend, patient website, and admin/doctor portal in separate terminals from their respective folders.

**Backend development server** (port `4000` by default):

```powershell
Set-Location .\backend
npm run server
```

**Patient website** (Vite port `5173`):

```powershell
Set-Location .\frontend
npm run dev
```

**Admin and doctor portal** (Vite port `5174`):

```powershell
Set-Location .\admin
npm run dev
```

For a production backend process, run `npm start` from `backend/`. The frontend and admin packages provide `npm run build` and `npm run preview` scripts.

## Testing

Run the available checks from each application folder:

```powershell
# backend tests
Set-Location .\backend
npm test
```

```powershell
# patient website tests, lint, and production build
Set-Location .\frontend
npm test
npm run lint
npm run build
```

```powershell
# admin and doctor portal lint and production build
Set-Location .\admin
npm run lint
npm run build
```

The admin package does not currently define a test script. MongoDB integration tests are disabled by default. To enable them, set `RUN_MONGODB_INTEGRATION=1` and `MONGODB_TEST_URI=mongodb://127.0.0.1:27017/kujdesi_test` for the test process. The test guard only accepts the dedicated local test database and rejects remote hosts and credential-bearing URIs.

## Security and Privacy Notes

- Keep `.env` files, API keys, database credentials, and token-signing secrets private. The repository ignores local `.env` files; commit only the example templates.
- Treat every `VITE_` variable as public browser configuration. Never place private credentials in frontend or admin environment files.
- Do not use real patient or health information in a public demo.
- The optional chatbot sends symptom text to Groq when configured. Review the provider's current terms and privacy settings before enabling it.
- Email and image integrations require valid backend configuration. Verify them with synthetic data in a non-production environment.
- The project does not implement payment processing.
