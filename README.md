# University Timetable Management System

A dynamic, API-driven full-stack University Timetable Management System built with **Django**, **Django REST Framework**, **PostgreSQL**, **React**, **TypeScript**, **Vite**, and **Tailwind CSS**.

## Architecture Overview

```
External University APIs  -->  Django Integration Layer  -->  PostgreSQL Database  -->  Django REST APIs  -->  React Frontend
```

- **Backend (`backend/`)**: Django + DRF modular architecture with centralized database models in `master/models.py`, external API integration in `integrations/`, scheduling & clash detection in `scheduler/`, and timetable REST endpoints in `timetable/`.
- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS component-based application communicating exclusively with the Django REST API.

## Technology Stack

- **Backend**: Python 3.13, Django, Django REST Framework, django-cors-headers, django-filter, psycopg2-binary, requests, python-dotenv
- **Database**: PostgreSQL
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, React Router, Axios, React Hook Form, Lucide React

## Setup Instructions (Windows PowerShell)

### 1. Environment Variables

Copy the example environment files and update them with your local credentials:

```powershell
Copy-Item .env.example .env
Copy-Item frontend\.env.example frontend\.env
```

### 2. PostgreSQL Configuration

Ensure PostgreSQL is running and create the database referenced in `.env` (`DATABASE_NAME=university_timetable`).

### 3. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py check
python manage.py runserver
```

### 4. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

## External API Integration

The backend connects to three external university APIs configured in `.env`:
- `FACULTY_MAPPING_API_URL`
- `SECTIONS_API_URL`
- `CURRICULUM_SCHEME_API_URL`

All university master data is fetched dynamically at runtime and stored in PostgreSQL.

## Git Configuration

Ensure `.env` files, virtual environments (`.venv/`), and `node_modules/` are never committed. Verify with:

```powershell
git status
git check-ignore -v .env frontend/.env backend/.venv frontend/node_modules
```

