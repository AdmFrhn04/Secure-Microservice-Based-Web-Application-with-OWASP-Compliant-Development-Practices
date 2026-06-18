# 🔒 SecureBook — Secure Booking Web Application
 
> **Course:** IKB 21503 — Secure Software Development  
> **Campus:** UniKL MIIT  
> **Semester:** 2025/October  
> **Framework:** Express.js (Node.js)
 
---
 
## 1. Project Description
 
SecureBook is a secure microservice-based booking web application developed as part of the IKB 21503 Secure Software Development course at Universiti Kuala Lumpur (UniKL MIIT).
 
The application allows users to register, login, and manage bookings for services such as Room Booking, Equipment Rental, Consultation Sessions, and Event Hall reservations. It implements **Role-Based Access Control (RBAC)** with two roles — Admin and Normal User — and enforces all OWASP Top 10 and ASVS security controls throughout the codebase.
 
**Tech Stack:**
 
| Component | Technology |
|-----------|-----------|
| Backend | Node.js + Express.js 4.19 |
| Templating | EJS (auto-escaping for XSS prevention) |
| Database | NeDB (@seald-io/nedb) — embedded, pure JS |
| Password Hashing | bcryptjs (cost factor 12) |
| Security Headers | Helmet.js |
| Input Validation | express-validator |
| Session Management | express-session |
| Rate Limiting | express-rate-limit |
| Logging | Winston + NeDB audit log |
| File Upload | Multer 2.x |
 
---
 
## 2. Installation Steps
 
### Prerequisites
- **Node.js v18 or higher** — [Download from nodejs.org](https://nodejs.org)
- **npm** (comes with Node.js)
- **Git** — [Download from git-scm.com](https://git-scm.com)
Check your versions:
```bash
node --version
npm --version
```
 
### Setup
 
**Step 1 — Clone the repository**
```bash
git clone https://github.com/[your-username]/securebook.git
cd securebook/sb
```
 
**Step 2 — Install dependencies**
```bash
npm install
```
 
**Step 3 — Create environment file**
 
Copy the example file and edit it:
```bash
# Windows PowerShell
copy .env.example .env
 
# Mac/Linux
cp .env.example .env
```
 
Open `.env` and set your values:
```
SESSION_SECRET=your-long-random-secret-key-here
PORT=3000
NODE_ENV=development
```
 
**Step 4 — Create required folders**
```bash
mkdir data
mkdir logs
```
 
**Step 5 — Run the application**
```bash
node app.js
```
 
The app will automatically seed demo users and services on first run.
 
---
 
## 3. Security Features Summary
 
| # | OWASP Control | Implementation |
|---|--------------|----------------|
| 1 | **Input Validation** (ASVS V5 / A03) | express-validator with whitelist regex on all fields. HTML tags stripped from notes to prevent stored XSS. |
| 2 | **Authentication** (ASVS V2 / A07) | bcryptjs cost=12 password hashing. Minimum 10 chars + letter + number enforced. |
| 3 | **Brute-Force Protection** (ASVS V2) | IP lockout after 5 failed login attempts for 1 hour. express-rate-limit: 20 req/15min on login. |
| 4 | **Session Management** (ASVS V2) | HttpOnly=true, SameSite=Lax, 30-minute timeout, session regeneration on login (fixation prevention). |
| 5 | **CSRF Protection** (A05) | Session-based CSRF token validated on all POST requests. SameSite=Lax cookie provides additional protection. |
| 6 | **RBAC / Access Control** (ASVS V4 / A01) | requireLogin and requireAdmin middleware. canAccess() ownership check on every booking operation. |
| 7 | **IDOR Prevention** (A01) | UUID v4 primary keys on all Booking records. Server-side ownership verification on every access. |
| 8 | **XSS Prevention** (ASVS V5 / A03) | EJS `<%= %>` auto-escapes all output. CSP header via Helmet.js blocks inline scripts. |
| 9 | **Security Headers** (A05) | Helmet.js: CSP, X-Frame-Options: DENY, X-Content-Type-Options: nosniff, Referrer-Policy. |
| 10 | **File Upload Security** | Magic byte validation (JPEG/PNG) + extension whitelist + 2MB limit + UUID rename + stored outside web root. |
| 11 | **Error Handling** (ASVS V7) | Custom 400/403/404/500 pages. Stack traces never sent to browser. |
| 12 | **Audit Logging** (ASVS V7) | All logins, bookings, and access denied events logged with IP address. No passwords in logs. |
| 13 | **Sensitive Data** (ASVS V3 / A02) | Secrets from environment variables. .env excluded from git. Never hardcoded. |
| 14 | **Dependency Management** | npm audit — 0 vulnerabilities. Pinned versions in package.json. |
 
---
 
## 4. How to Run the App
 
**Start the server:**
```bash
cd sb
node app.js
```
 
**Expected output:**
```
✓ admin / Admin@secure123
✓ alice / Alice@secure456
✓ 4 services seeded
 
✅  SecureBook is running!
    Open: http://localhost:3000
    Admin:  admin / Admin@secure123
    User:   alice / Alice@secure456
```
 
**Open your browser and go to:** http://localhost:3000
 
**Demo Accounts:**
 
| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `Admin@secure123` |
| Normal User | `alice` | `Alice@secure456` |
 
**To stop the server:** Press `Ctrl + C` in the terminal.
 
---
 
## 5. Dependencies
 
| Package | Version | Purpose |
|---------|---------|---------|
| express | ^4.19.2 | Web framework |
| express-session | ^1.18.0 | Secure session management |
| express-validator | ^7.2.0 | Server-side input validation |
| express-rate-limit | ^7.3.1 | Rate limiting / brute-force protection |
| helmet | ^7.1.0 | Security headers (CSP, X-Frame-Options, etc.) |
| bcryptjs | ^2.4.3 | Password hashing (BCrypt cost=12) |
| @seald-io/nedb | ^4.0.2 | Embedded database (injection-free queries) |
| multer | ^2.0.0 | Secure file upload handling |
| connect-flash | ^0.1.1 | Flash messages for user feedback |
| cookie-parser | ^1.4.6 | Cookie parsing |
| ejs | ^3.1.10 | Templating engine (auto-escaping) |
| dotenv | ^16.4.5 | Environment variable management |
| winston | ^3.13.0 | Application logging |
| uuid | ^11.0.0 | UUID generation for booking IDs |
 
Install all dependencies:
```bash
npm install
```
 
Check for vulnerabilities:
```bash
npm audit
```
 
---
 
## 6. Screenshots of System
 
### Login Page
![Login Page] <img width="965" height="543" alt="image" src="https://github.com/user-attachments/assets/d767f600-75d4-4c0d-bc5a-76b6b8e77413" />
> *Secure login form at http://localhost:3000/accounts/login*
