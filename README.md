# University Timetable Management System

A dynamic, API-driven full-stack University Timetable Management System built with **Django**, **Django REST Framework**, **SQLite**, **React**, **TypeScript**, **Vite**, and **Tailwind CSS**.

## Architecture Overview

```
External University APIs  -->  Django Integration Layer  -->  SQLite Database  -->  Django REST APIs  -->  React Frontend
```

- **Backend (`backend/`)**: Django + DRF modular architecture with centralized database models in `master/models.py`, external API integration in `integrations/`, scheduling & clash detection in `scheduler/`, and timetable REST endpoints in `timetable/`.
- **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS component-based application communicating exclusively with the Django REST API.

## Technology Stack

- **Backend**: Python 3.13, Django, Django REST Framework, django-cors-headers, django-filter, requests, python-dotenv
- **Database**: SQLite (`backend/db.sqlite3`)
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, React Router, Axios, React Hook Form, Lucide React

## Setup Instructions (Windows PowerShell)

### 1. Environment Variables

Copy the example environment files:

```powershell
Copy-Item .env.example .env
Copy-Item frontend\.env.example frontend\.env
```

### 2. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py sync_all
.\.venv\Scripts\python.exe manage.py createsuperuser
.\.venv\Scripts\python.exe manage.py runserver
```

### 3. Frontend Setup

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

All university master data is fetched dynamically at runtime and stored in SQLite (`backend/db.sqlite3`).

## Git Configuration

Ensure `.env` files, `backend/db.sqlite3`, virtual environments (`.venv/`), and `node_modules/` are never committed. Verify with:

```powershell
git status
git check-ignore -v .env frontend/.env backend/.venv backend/db.sqlite3 frontend/node_modules
```
