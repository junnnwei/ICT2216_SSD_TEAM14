# ICT2216 SIT Chat Setup Guide

Follow these steps to set up the project on your local machine:

## 1. Clone Environment File

Copy the example environment file:

```
cp .env.example .env.local
```

## 2. Rename the File

Rename the cloned file to `.env.local` if you haven't already.

## 3. Enter Your Own Password

Open `.env.local` and fill in your own MySQL username and password.

## 4. Create the Database Schema

Open MySQL and create the schema:

```sql
CREATE DATABASE IF NOT EXISTS ict2216_sit_chat CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## 5. Import the Database Structure

Open `db_startup.sql` in your MySQL client.

## 6. Select the Schema and Run the Script

Make sure the schema `ict2216_sit_chat` is selected, then run the contents of `db_startup.sql` to set up all tables and sample data.

---


## Other Notes:
In frontend/.env, amend the REACT_APP_API_BASE= field according to which environment you're in.

In backend/.env amend the FRONTEND_ORIGIN= field according to which environment you're in.