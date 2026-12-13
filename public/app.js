const $ = (id) => document.getElementById(id);
const STATUSES = ['Pending', 'In Progress', 'Resolved'];
let session = JSON.parse(sessionStorage.getItem('session') || 'null');
let complaints = [];
let registering = false;

async function api(url, method = 'GET', body) {
  $('error').textContent = '';
  const headers = session ? { Authorization: `Bearer ${session.token}` } : {};
  const res = await fetch(url, { method, headers, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (res.ok) return data;
  if (res.status === 401 && session) logout();
  $('error').textContent = data.error;
  return null;
}

function el(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function showScreen() {
  $('auth').hidden = !!session;
  $('app').hidden = !session;
  $('logout').hidden = !session;
  $('who').textContent = session ? `${session.name} (${session.role})` : '';
  if (!session) return;
  $('complaintForm').hidden = session.role === 'admin';
  load();
}

function logout() {
  session = null;
  complaints = [];
  sessionStorage.removeItem('session');
  showScreen();
}

async function load() {
  complaints = (await api('/api/complaints')) || [];
  render();
}

function render() {
  $('stats').replaceChildren(...['Total', ...STATUSES].map((label) => {
    const count = label === 'Total' ? complaints.length : complaints.filter((c) => c.status === label).length;
    const box = el('div', '', 'card stat');
    box.append(el('b', count), el('span', label));
    return box;
  }));
  const term = $('search').value.toLowerCase();
  const shown = complaints.filter((c) => `${c.title} ${c.description} ${c.category}`.toLowerCase().includes(term) && (!$('filter').value || c.status === $('filter').value));
  $('list').replaceChildren(...(shown.length ? shown.map(card) : [el('p', 'No complaints found')]));
}

function card(c) {
  const box = el('article', '', 'card');
  box.append(
    el('h3', c.title),
    el('span', c.status, `badge ${c.status.replace(' ', '')}`),
    el('p', c.description),
    el('small', `${c.category} | ${c.author} | ${c.date}`),
  );
  const actions = el('div', '', 'actions');
  if (session.role === 'admin') {
    const select = document.createElement('select');
    STATUSES.forEach((s) => select.add(new Option(s, s, false, s === c.status)));
    select.onchange = async () => { await api(`/api/complaints/${c.id}`, 'PATCH', { status: select.value }); load(); };
    actions.append(select);
  }
  if (session.role === 'admin' || c.status === 'Pending') {
    const del = el('button', 'Delete', 'danger');
    del.onclick = async () => {
      if (!confirm('Delete this complaint?')) return;
      await api(`/api/complaints/${c.id}`, 'DELETE');
      load();
    };
    actions.append(del);
  }
  box.append(actions);
  return box;
}

$('toggle').onclick = (event) => {
  event.preventDefault();
  registering = !registering;
  $('name').hidden = !registering;
  $('authTitle').textContent = $('authButton').textContent = registering ? 'Register' : 'Login';
  $('toggle').textContent = registering ? 'I already have an account' : 'Create a new account';
  $('error').textContent = '';
};

$('authForm').onsubmit = async (event) => {
  event.preventDefault();
  const result = await api(registering ? '/api/register' : '/api/login', 'POST', { name: $('name').value, email: $('email').value, password: $('password').value });
  if (!result) return;
  session = result;
  sessionStorage.setItem('session', JSON.stringify(session));
  $('authForm').reset();
  showScreen();
};

$('complaintForm').onsubmit = async (event) => {
  event.preventDefault();
  const result = await api('/api/complaints', 'POST', { title: $('title').value, category: $('category').value, description: $('description').value });
  if (!result) return;
  $('complaintForm').reset();
  load();
};

$('logout').onclick = logout;
$('search').oninput = render;
$('filter').onchange = render;
showScreen();
