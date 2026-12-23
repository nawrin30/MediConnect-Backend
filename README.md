# MediConnect – Backend API

<p align="center">

  **A Smart Healthcare Management Platform**

  Secure, scalable REST API powering the MediConnect healthcare platform.

</p>

<p align="center">

  [Live Website](https://mediconnect-frontend-mu.vercel.app) ·
  [Backend API](https://mediconnect-backend-iota.vercel.app) ·
  [API Health](https://mediconnect-backend-iota.vercel.app/api/health) ·
  [GitHub Repository](https://github.com/nawrin30/MediConnect-Backend)

</p>

---

## About the Project

MediConnect is a modern healthcare management platform designed to connect patients and healthcare professionals through a centralized digital system.

The backend provides secure authentication, appointment management, doctor information, patient records, prescriptions, notifications, and other healthcare-related services.

## Key Features

- Secure user authentication with JWT and HTTP-only cookies.
- Role-based access control.
- Patient and doctor management.
- Doctor information and management.
- Appointment booking and management.
- Patient dashboard APIs.
- Medical records management.
- Prescription management.
- Notifications and reminders.
- Favorite doctors management.
- Payment management.
- AI-related API integration.
- Admin management APIs.

## Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Runtime environment |
| Express.js | Backend framework |
| MongoDB | Database |
| Mongoose | Database modeling |
| JWT | Authentication |
| bcrypt | Password security |
| Zod | Data validation |
| Helmet | Security headers |
| CORS | Cross-origin requests |
| Cookie Parser | Cookie handling |
| Express Rate Limit | API protection |

## Project Structure

```text
backend/
├── api/
│   └── index.js
├── src/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── server.js
│   └── ...
├── .env.example
├── package.json
└── README.md
```

## Installation & Setup

### 1. Clone Repository

```bash
git clone https://github.com/nawrin30/MediConnect-Backend.git
cd MediConnect-Backend
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:3000
```

Never commit your actual `.env` file or credentials.

### 4. Run Development Server

```bash
npm run dev
```

Backend will run at:

`http://localhost:5000`

## API Information

**Production API:**

https://mediconnect-backend-iota.vercel.app

**Health Check:**

https://mediconnect-backend-iota.vercel.app/api/health

## Deployment

The backend is deployed using Vercel.

Production URL:

https://mediconnect-backend-iota.vercel.app

## Related Links

- **Frontend Website:** https://mediconnect-frontend-mu.vercel.app
- **Frontend Repository:** https://github.com/nawrin30/MediConnect-Frontend
- **Backend Repository:** https://github.com/nawrin30/MediConnect-Backend

## Developer

**Nawrin Tarannum**

- GitHub: https://github.com/nawrin30
- LinkedIn: https://www.linkedin.com/in/nawrin-tarannum/

---

<p align="center">
  Built with ❤️ for smarter healthcare management.
</p>
