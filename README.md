# ICT2216 SIT Chat Setup Guide

Follow these steps to set up the project on your local machine:

# Requirements
* React v19.1.0 or higher
* Node v22.16 or higher

❗ Please adhere to these requirements!

## 1. Clone Environment File

Copy the example environment file:

```
cp .env.example .env
```

## 2. Enter Your Own Password

Open `.env` and fill in your own MySQL username and password.

## 3. Create the Database Schema

Open MySQL and create the schema:

```sql
CREATE DATABASE IF NOT EXISTS ict2216_sit_chat CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## 4. Import & Seed the Database Structure

Open `mock_sqldb.sql` in your MySQL client. This will contain the necessary tables and sample data.

## 6. Select the Schema and Run the Script

Make sure the schema `ict2216_sit_chat` is selected, then run the contents of `mock_sqldb.sql` to set up all tables and sample data. This process may take awhile.


## 7. Other Environment Notes:
In frontend/.env, amend the REACT_APP_API_BASE= field according to which environment you're in. This file is already provided within the git repository under the frontend/ directory as it doesn't contain sensitive information and defaulted to local development environment.

```
# For Development
# REACT_APP_API_BASE=http://localhost:5000 (uncomment this if development)

# For Production
# REACT_APP_API_BASE=https://sitandchat.ddns.net/api (uncomment this if production)
```

In backend/.env amend the FRONTEND_ORIGIN= field according to which environment you're in. This file is not provided and you'll have to create it under backend/ directory

```
DB_USER=<db-username>
DB_HOST=127.0.0.1
DB_PASSWORD=<db-password>
DB_NAME=<db-name>
DB_PORT=<db-port>
MAILTRAP_HOST=smtp.gmail.com
MAILTRAP_PORT=465
MAILTRAP_USER=<email>
MAILTRAP_PASS=<password>
JWT_SECRET=<JWT-resetpassword-secret>
TURNSTILE_SECRET_KEY=<cloudflare-turnstile-secret-key>
JWT_ACCESSE_SECRET=<JWT-access-key>
JWT_REFRESH_SECRET=<JWT-refresh-key>
JWT_SETUP_SECRET=<JWT-2FA-key>
STRIPE_SECRET_KEY=<STRIPE-SECRET-KEY>
STRIPE_PRICE_KEY=<STRIPE-PRICE-KEY>


Note: Comment out accordingly depending on development/production environment to identify the frontend origin

## For Local Development
FRONTEND_ORIGIN=http://localhost:3000
SECURE=false

## For Live Production
FRONTEND_ORIGIN=https://sitandchat.ddns.net
SECURE=true

## For Redis
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=<REDIS-PASSWORD>

```

## 9. NPM Install & Start Up Matters
Note: You will need to npm install in both frontend/ and backend/ before launching the web application.

Start Frontend:
```
cd frontend/
npm start
```

Start Backend:
```
cd backend/
node backend.js
```