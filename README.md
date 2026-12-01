# Kujdesi — Medical Appointment Platform

Kujdesi is a full-stack appointment booking application with a patient website, an API backend, and a combined administrator and doctor portal. Patients can browse doctors and request appointments. Doctors and administrators manage availability and appointment status.

> This is a portfolio and learning project. It is not a medical device, does not diagnose conditions, and should not be used with real patient data.

## Main features

- Patient registration, login, profile management, and appointment history.
- Doctor discovery by specialty and appointment availability.
- Appointment booking, cancellation, completion, and recovery for pending slot operations.
- Separate administrator and doctor portal experiences.
- Optional symptom-to-specialty suggestions using Groq, with keyword fallback when Groq is unavailable. Suggestions are not diagnoses.
- Optional booking and cancellation email notifications through Resend.
- Doctor and patient image uploads through Cloudinary.

The current code does not implement payment processing.

## Architecture

| Folder | Purpose |
| --- | --- |
| `frontend/` | Patient-facing React application: pages, shared components, routing, and patient state. |
| `backend/` | Express API, MongoDB/Mongoose models, role middleware, controllers, integrations, and utility tests. |
| `admin/` | React application for administrator and doctor dashboards, appointment management, and doctor profiles. |

The backend exposes `/api/user`, `/api/doctor`, and `/api/admin` route groups. MongoDB stores users, doctors, and appointments. Cloudinary, Groq, and Resend are external integrations configured on the backend.

## Technology stack

- **Frontend:** React 18, React Router 6, Vite 5, Axios, Tailwind CSS 3, React Toastify.
- **Admin/doctor portal:** React 18, React Router 6, Vite 5, Axios, Tailwind CSS 3, React Toastify.
- **Backend:** Node.js ES modules, Express 4, Mongoose 8, MongoDB, JWT, bcrypt, Multer, validator, CORS, dotenv.
- **External services:** Cloudinary for images; optional Groq for chatbot recommendations; optional Resend for email.
- **Tests and quality tools:** Node.js built-in test runner and ESLint.

Dependency version ranges and exact lockfile resolutions are recorded in each app's `package.json` and `package-lock.json`.

## Requirements

- Node.js 18 or newer and npm.
- A MongoDB instance.
- Cloudinary credentials for image uploads.
- Optional Groq and Resend accounts for those integrations.

## Installation and configuration

Run these commands from the repository root in PowerShell:

```powershell
Copy-Item .\backend\.env.example .\backend\.env
Copy-Item .\frontend\.env.example .\frontend\.env
Copy-Item .\admin\.env.example .\admin\.env
```

Set local values in the `.env` files. Never commit `.env` files or put private credentials in variables prefixed with `VITE_`; Vite includes those values in browser code. The checked-in `.env.example` files use placeholders and local defaults.

### Backend variables

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | API port; defaults to `4000`. |
| `CORS_ORIGINS` | No | Comma-separated exact browser origins. Local development defaults allow ports `5173` and `5174`. Set production frontend and admin origins here. |
| `MONGODB_URI` | Yes | MongoDB server URI **without** a database path. The backend appends `/prescripto`. |
| `JWT_SECRET` | Yes | Secret used to sign patient, doctor, and administrator tokens. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Yes | Administrator login credentials. |
| `CLOUDINARY_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_SECRET_KEY` | Yes for uploads | Cloudinary account settings used for image uploads. |
| `GROQ_API_KEY` | No | Enables Groq-backed specialty recommendations. When absent or unavailable, keyword matching is used. |
| `GROQ_MODEL` | No | Groq model name; defaults to `llama-3.3-70b-versatile`. |
| `RESEND_API_KEY` | No | Enables booking and cancellation email delivery. |
| `ADMIN_NOTIFICATION_EMAIL` | No | Administrator notification recipient; falls back to `ADMIN_EMAIL`. |
| `EMAIL_FROM` | No | Sender identity for Resend; defaults to Resend's onboarding sender. |

### Frontend and admin variables

Both apps use `VITE_BACKEND_URL` for the backend base URL, including protocol and port (for example, `http://localhost:4000`). It is public browser configuration, not a secret.

## Install dependencies

Install each app's dependencies from the repository root:

```powershell
Push-Location .\backend; npm install; Pop-Location
Push-Location .\frontend; npm install; Pop-Location
Push-Location .\admin; npm install; Pop-Location
```

## Run locally

Start each part in a separate terminal:

```powershell
Set-Location .\backend
npm run server
```

```powershell
Set-Location .\frontend
npm run dev
```

```powershell
Set-Location .\admin
npm run dev
```

By default, the API listens on port `4000`, the patient site on `5173`, and the admin/doctor portal on `5174`.

## Tests, lint, and builds

Run from each application folder:

```powershell
# backend
npm test

# frontend
npm test
npm run lint
npm run build

# admin
npm run lint
npm run build
```

The admin package currently has no test script.

MongoDB integration tests are disabled by default. To enable them, set `RUN_MONGODB_INTEGRATION=1` and `MONGODB_TEST_URI=mongodb://127.0.0.1:27017/kujdesi_test` in the test process. The test guard accepts only the dedicated local `kujdesi_test` database and rejects remote hosts and credential-bearing URIs.

## Security and privacy notes

- Keep real `.env` files, API keys, database credentials, and signing secrets out of Git and deployment logs.
- Treat all `VITE_` values as public. Never place private API credentials in frontend or admin environment files.
- Do not use real patient or health information in a public demo. When enabled, the chatbot sends symptom text to Groq.
- Email and AI integrations require valid service configuration and should be verified in a non-production environment before a demo.
