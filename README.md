# Campus Complaint Portal

A full-stack web app where students submit campus complaints and an admin tracks and resolves them.

## Features
- Register and login, passwords hashed with scrypt
- Two roles: student and admin
- Students add, view and delete their own pending complaints
- Admin views all complaints, changes status and deletes
- Dashboard counts, search and status filter
- Server-side validation and role-based access control

## Technologies
HTML, CSS, JavaScript, Node.js (no external packages), JSON file storage

## How to run
1. Install Node.js
2. Run `node server.js`
3. Open http://localhost:3000

The first account you register becomes the admin. Every later account is a student.
Login sessions are cleared when the server restarts.

## API
| Method | Endpoint | Access |
|---|---|---|
| POST | /api/register | Public |
| POST | /api/login | Public |
| GET | /api/complaints | Student (own), Admin (all) |
| POST | /api/complaints | Logged in |
| PATCH | /api/complaints/:id | Admin |
| DELETE | /api/complaints/:id | Admin, or owner while pending |

## Note
Built with AI assistance as a learning project.
