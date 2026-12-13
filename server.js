const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DB = path.join(__dirname, 'data.json');
const CATEGORIES = ['Hostel', 'Classroom', 'Internet', 'Transport', 'Other'];
const STATUSES = ['Pending', 'In Progress', 'Resolved'];
const sessions = new Map(); // token -> user id (cleared on restart)

const db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, 'utf8')) : { users: [], complaints: [] };
const save = () => fs.writeFileSync(DB, JSON.stringify(db, null, 2));
const hash = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex');
const text = (value) => String(value || '').trim();

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 10000) reject(new HttpError(413, 'Request too large'));
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}') || {}); } catch { reject(new HttpError(400, 'Invalid JSON')); }
    });
  });
}

function startSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, user.id);
  return { token, name: user.name, role: user.role };
}

function currentUser(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const user = db.users.find((u) => u.id === sessions.get(token));
  if (!user) throw new HttpError(401, 'Please log in');
  return user;
}

async function api(req, res, url) {
  const body = await readBody(req);

  if (req.method === 'POST' && url === '/api/register') {
    const name = text(body.name);
    const email = text(body.email).toLowerCase();
    const password = String(body.password || '');
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a name and a valid email');
    if (password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
    if (db.users.some((u) => u.email === email)) throw new HttpError(409, 'Email already registered');
    const salt = crypto.randomBytes(16).toString('hex');
    // The first account created becomes the admin.
    const user = { id: crypto.randomUUID(), name, email, salt, password: hash(password, salt), role: db.users.length ? 'student' : 'admin' };
    db.users.push(user);
    save();
    return send(res, 201, startSession(user));
  }

  if (req.method === 'POST' && url === '/api/login') {
    const user = db.users.find((u) => u.email === text(body.email).toLowerCase());
    if (!user || hash(String(body.password || ''), user.salt) !== user.password) throw new HttpError(401, 'Wrong email or password');
    return send(res, 200, startSession(user));
  }

  const user = currentUser(req);
  const isAdmin = user.role === 'admin';

  if (url === '/api/complaints' && req.method === 'GET') {
    const list = db.complaints
      .filter((c) => isAdmin || c.userId === user.id)
      .map((c) => ({ ...c, author: db.users.find((u) => u.id === c.userId).name }));
    return send(res, 200, list);
  }

  if (url === '/api/complaints' && req.method === 'POST') {
    const title = text(body.title);
    const description = text(body.description);
    if (!title || !description) throw new HttpError(400, 'Title and description are required');
    if (!CATEGORIES.includes(body.category)) throw new HttpError(400, 'Invalid category');
    const complaint = { id: crypto.randomUUID(), userId: user.id, title, description, category: body.category, status: 'Pending', date: new Date().toISOString().slice(0, 10) };
    db.complaints.push(complaint);
    save();
    return send(res, 201, complaint);
  }

  const match = url.match(/^\/api\/complaints\/([\w-]+)$/);
  if (match) {
    const complaint = db.complaints.find((c) => c.id === match[1]);
    if (!complaint || (!isAdmin && complaint.userId !== user.id)) throw new HttpError(404, 'Complaint not found');
    if (req.method === 'PATCH') {
      if (!isAdmin) throw new HttpError(403, 'Only admin can change status');
      if (!STATUSES.includes(body.status)) throw new HttpError(400, 'Invalid status');
      complaint.status = body.status;
      save();
      return send(res, 200, complaint);
    }
    if (req.method === 'DELETE') {
      if (!isAdmin && complaint.status !== 'Pending') throw new HttpError(403, 'Only pending complaints can be deleted');
      db.complaints.splice(db.complaints.indexOf(complaint), 1);
      save();
      return send(res, 200, { message: 'Deleted' });
    }
  }
  throw new HttpError(404, 'Not found');
}

const files = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (files[url]) {
    const [file, type] = files[url];
    res.writeHead(200, { 'Content-Type': type });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', file)));
  }
  api(req, res, url).catch((error) => send(res, error.status || 500, { error: error.status ? error.message : 'Server error' }));
}).listen(PORT, () => console.log(`Running on http://localhost:${PORT}`));
