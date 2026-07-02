// ── Config ────────────────────────────────────────────────────────────────────

const CONTRACT_ADDRESS  = "0x27E239675a82046EEc6F62604AdF312eA3ba74DB";
const GANACHE_CHAIN_ID  = 1337;

const ABI = [
  {"inputs":[{"internalType":"string","name":"_username","type":"string"},{"internalType":"string","name":"_email","type":"string"}],"name":"register","outputs":[],"stateMutability":"nonpayable","type":"function"},
  {"inputs":[{"internalType":"address","name":"_addr","type":"address"}],"name":"getProfile","outputs":[{"internalType":"string","name":"username","type":"string"},{"internalType":"string","name":"email","type":"string"},{"internalType":"bool","name":"isAdmin","type":"bool"},{"internalType":"bool","name":"exists","type":"bool"}],"stateMutability":"view","type":"function"},
  {"inputs":[{"internalType":"address","name":"_addr","type":"address"}],"name":"grantAdmin","outputs":[],"stateMutability":"nonpayable","type":"function"},
  {"inputs":[{"internalType":"address","name":"_addr","type":"address"}],"name":"revokeAdmin","outputs":[],"stateMutability":"nonpayable","type":"function"},
  {"inputs":[],"name":"getAllUsers","outputs":[{"components":[{"internalType":"address","name":"addr","type":"address"},{"internalType":"string","name":"username","type":"string"},{"internalType":"string","name":"email","type":"string"},{"internalType":"bool","name":"isAdmin","type":"bool"},{"internalType":"bool","name":"exists","type":"bool"}],"internalType":"struct Library.User[]","name":"","type":"tuple[]"}],"stateMutability":"view","type":"function"},
  {"inputs":[{"internalType":"string","name":"_title","type":"string"},{"internalType":"string","name":"_author","type":"string"},{"internalType":"string","name":"_genre","type":"string"}],"name":"addBook","outputs":[],"stateMutability":"nonpayable","type":"function"},
  {"inputs":[{"internalType":"uint256","name":"_id","type":"uint256"}],"name":"removeBook","outputs":[],"stateMutability":"nonpayable","type":"function"},
  {"inputs":[],"name":"getBooks","outputs":[{"components":[{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"string","name":"title","type":"string"},{"internalType":"string","name":"author","type":"string"},{"internalType":"string","name":"genre","type":"string"},{"internalType":"bool","name":"available","type":"bool"},{"internalType":"bool","name":"deleted","type":"bool"},{"internalType":"address","name":"borrower","type":"address"},{"internalType":"uint256","name":"borrowedAt","type":"uint256"}],"internalType":"struct Library.Book[]","name":"","type":"tuple[]"}],"stateMutability":"view","type":"function"},
  {"inputs":[{"internalType":"uint256","name":"_id","type":"uint256"}],"name":"borrowBook","outputs":[],"stateMutability":"nonpayable","type":"function"},
  {"inputs":[{"internalType":"uint256","name":"_id","type":"uint256"}],"name":"returnBook","outputs":[],"stateMutability":"nonpayable","type":"function"},
  {"inputs":[],"name":"getMyBorrowedBooks","outputs":[{"internalType":"uint256[]","name":"","type":"uint256[]"}],"stateMutability":"view","type":"function"},
  {"inputs":[],"name":"getStats","outputs":[{"internalType":"uint256","name":"totalBooks","type":"uint256"},{"internalType":"uint256","name":"availableBooks","type":"uint256"},{"internalType":"uint256","name":"totalUsers","type":"uint256"},{"internalType":"uint256","name":"borrowedBooks","type":"uint256"}],"stateMutability":"view","type":"function"},
  {"inputs":[],"name":"owner","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"}
];

// ── State ─────────────────────────────────────────────────────────────────────

let provider, signer, contract;
let currentUser  = null;
let allBooks     = [];
let networkLabel = '';

// ── DOM helper ────────────────────────────────────────────────────────────────

const $ = id => document.getElementById(id);

// ── Init ──────────────────────────────────────────────────────────────────────

window.addEventListener('DOMContentLoaded', () => {
  showView('connect');

  $('btnMetaMask').addEventListener('click', () => connectMetaMask(false));
  $('btnRegisterMM').addEventListener('click', () => connectMetaMask(true));
  $('btnRegister').addEventListener('click', register);
  $('btnDisconnect').addEventListener('click', () => location.reload());
  $('btnAddBook').addEventListener('click', addBook);

  document.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      showTab(el.dataset.tab);
    });
  });
});

// ── Views ─────────────────────────────────────────────────────────────────────

function showView(name) {
  ['connect', 'register', 'dashboard'].forEach(v => {
    $(`view-${v}`).classList.toggle('hidden', v !== name);
  });
}

function showTab(name) {
  const TITLES = {
    books:   'Tous les livres',
    mybooks: 'Mes emprunts',
    profile: 'Mon profil',
    addbook: 'Ajouter un livre',
    users:   'Utilisateurs',
    stats:   'Statistiques',
  };

  document.querySelectorAll('.tab-pane').forEach(p => p.classList.add('hidden'));
  $(`tab-${name}`).classList.remove('hidden');
  document.querySelectorAll('.nav-item').forEach(el =>
    el.classList.toggle('active', el.dataset.tab === name)
  );
  $('dashTitle').textContent = TITLES[name] || name;

  if (name === 'books')   loadBooks();
  if (name === 'mybooks') loadMyBooks();
  if (name === 'profile') renderProfile();
  if (name === 'users')   loadUsers();
  if (name === 'stats')   loadStats();
}

// ── Connection ────────────────────────────────────────────────────────────────

async function connectMetaMask(wantRegister = false) {
  if (!window.ethereum) {
    setConnectError('MetaMask non détecté. Ouvre la page via http://localhost:8080');
    return;
  }
  try {
    setConnectError('');
    await window.ethereum.request({ method: 'eth_requestAccounts' });

    // Bascule automatiquement sur Ganache (1337) si le réseau est incorrect
    const chainHex = await window.ethereum.request({ method: 'eth_chainId' });
    const chainId  = parseInt(chainHex, 16);
    if (chainId !== GANACHE_CHAIN_ID) {
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x539' }],
        });
      } catch (switchErr) {
        if (switchErr.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId:        '0x539',
              chainName:      'Ganache Local',
              nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
              rpcUrls:        ['http://127.0.0.1:7545'],
            }],
          });
        } else {
          throw switchErr;
        }
      }
    }

    provider = new ethers.providers.Web3Provider(window.ethereum);
    const net = await provider.getNetwork();

    if (net.chainId !== GANACHE_CHAIN_ID) {
      setConnectError(`Mauvais réseau (Chain ID: ${net.chainId}). MetaMask doit être sur Ganache (1337).`);
      return;
    }

    signer       = provider.getSigner();
    contract     = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
    networkLabel = `Ganache (${net.chainId})`;
    const addr   = await signer.getAddress();

    if (wantRegister) {
      $('regAddress').textContent = addr;
      showView('register');
    } else {
      await onConnected(addr);
    }

    window.ethereum.on('chainChanged', () => location.reload());
  } catch (err) {
    setConnectError('Connexion refusée : ' + errMsg(err));
  }
}

async function onConnected(addr) {
  try {
    const ownerAddr = await contract.owner();
    const isOwner   = addr.toLowerCase() === ownerAddr.toLowerCase();
    const profile   = await contract.getProfile(addr);

    // profile peut être un tableau ou un objet nommé selon ethers.js
    const username  = profile.username ?? profile[0];
    const email     = profile.email    ?? profile[1];
    const exists    = profile.exists   ?? profile[3];
    // l'owner est toujours admin même si getProfile retourne false
    const isAdmin   = (profile.isAdmin ?? profile[2]) || isOwner;

    if (!exists) {
      $('regAddress').textContent = addr;
      showView('register');
      return;
    }

    currentUser = { address: addr, username, email, isAdmin, isOwner };

    setupDashboard();
    showView('dashboard');
    showTab('books');

    const role = isOwner ? 'Owner (Admin)' : isAdmin ? 'Admin' : 'Utilisateur';
    toast(`Connecté en tant que ${username} — ${role}`, 'ok');

  } catch (err) {
    setConnectError('Erreur contrat : ' + errMsg(err) + ' — Vérifie que Ganache tourne et que l\'adresse est correcte.');
  }
}

// ── Register ──────────────────────────────────────────────────────────────────

async function register() {
  const username = $('regUsername').value.trim();
  const email    = $('regEmail').value.trim();

  if (username.length < 3) {
    showEl('registerError', 'Nom d\'utilisateur : minimum 3 caractères.', 'msg-error');
    return;
  }

  const btn = $('btnRegister');
  setLoading(btn, true, 'Transaction en cours…');
  hideEl('registerError');

  try {
    const tx = await contract.register(username, email);
    await tx.wait();
    const addr = await signer.getAddress();
    await onConnected(addr);
  } catch (err) {
    showEl('registerError', errMsg(err), 'msg-error');
    setLoading(btn, false, 'Créer mon compte on-chain');
  }
}

// ── Dashboard setup ───────────────────────────────────────────────────────────

function setupDashboard() {
  $('sbName').textContent    = currentUser.username;
  $('sbAddr').textContent    = short(currentUser.address);
  $('sbNetwork').textContent = networkLabel;

  if (currentUser.isOwner) {
    setDashBadge('👑 Owner', 'badge-owner');
  } else if (currentUser.isAdmin) {
    setDashBadge('🛡 Admin', 'badge-admin');
  }

  if (currentUser.isAdmin) {
    document.querySelectorAll('.nav-admin').forEach(el => el.classList.remove('hidden'));
  }
}

function setDashBadge(text, cls) {
  const b = $('dashBadge');
  b.textContent = text;
  b.className   = `badge ${cls}`;
  b.classList.remove('hidden');
}

// ── Books — load & render ─────────────────────────────────────────────────────

async function loadBooks() {
  $('listBooks').innerHTML = '<p class="empty-state">Chargement…</p>';
  try {
    const raw = await contract.getBooks();
    allBooks  = raw.map(normalizeBook);
    renderBookGrid(allBooks, $('listBooks'));
  } catch (err) {
    $('listBooks').innerHTML = `<p class="empty-state" style="color:var(--red)">${esc(errMsg(err))}</p>`;
  }
}

async function loadMyBooks() {
  $('listMyBooks').innerHTML = '<p class="empty-state">Chargement…</p>';
  try {
    // Reload allBooks from chain to ensure fresh data
    const raw = await contract.getBooks();
    allBooks  = raw.map(normalizeBook);

    const ids    = await contract.getMyBorrowedBooks();
    const myIds  = new Set(ids.map(i => i.toNumber()));
    const myList = allBooks.filter(b => myIds.has(b.id));

    if (myList.length === 0) {
      $('listMyBooks').innerHTML = '<p class="empty-state">Vous n\'avez emprunté aucun livre.</p>';
      return;
    }
    renderBookGrid(myList, $('listMyBooks'));
  } catch (err) {
    $('listMyBooks').innerHTML = `<p class="empty-state" style="color:var(--red)">${esc(errMsg(err))}</p>`;
  }
}

function normalizeBook(b) {
  return {
    id:        b.id.toNumber(),
    title:     b.title,
    author:    b.author,
    genre:     b.genre,
    available: b.available,
    borrower:  b.borrower,
  };
}

function renderBookGrid(books, container) {
  if (books.length === 0) {
    container.innerHTML = '<p class="empty-state">Aucun livre disponible.</p>';
    return;
  }
  container.innerHTML = '';
  books.forEach(book => container.appendChild(buildBookCard(book)));
}

function buildBookCard(book) {
  const isMyBorrow = book.borrower.toLowerCase() === currentUser.address.toLowerCase();
  const avail      = book.available;

  // Action button(s)
  let actions = '';
  if (currentUser.isAdmin) {
    if (isMyBorrow) {
      actions += btnHtml('btn-outline btn-sm', `returnBook(${book.id})`, '↩ Retourner');
      actions += btnHtml('btn-red btn-sm',     `removeBook(${book.id})`, '🗑 Supprimer');
    } else if (avail) {
      actions += btnHtml('btn-primary btn-sm', `borrowBook(${book.id})`, '📖 Emprunter');
      actions += btnHtml('btn-red btn-sm',     `removeBook(${book.id})`, '🗑 Supprimer');
    } else {
      // Emprunté par un autre utilisateur — admin ne peut pas supprimer ni emprunter
      actions += `<span class="badge badge-borrowed" style="font-size:.72rem">Emprunté par un autre</span>`;
    }
  } else if (isMyBorrow) {
    actions = btnHtml('btn-outline btn-sm', `returnBook(${book.id})`, '↩ Retourner');
  } else if (avail) {
    actions = btnHtml('btn-primary btn-sm', `borrowBook(${book.id})`, '📖 Emprunter');
  } else {
    actions = `<span class="badge badge-borrowed" style="font-size:.72rem">Indisponible</span>`;
  }

  const div = document.createElement('div');
  div.className = 'book-card';
  div.innerHTML = `
    <div class="book-card-top">
      <div>
        <div class="book-title">${esc(book.title)}</div>
        <div class="book-author">${esc(book.author)}</div>
      </div>
      <span class="badge ${avail ? 'badge-available' : 'badge-borrowed'}">
        ${avail ? 'Disponible' : 'Emprunté'}
      </span>
    </div>
    ${book.genre ? `<span class="book-genre">${esc(book.genre)}</span>` : ''}
    <div class="book-footer">
      ${actions}
      <span class="book-id">#${book.id}</span>
    </div>
  `;
  return div;
}

function btnHtml(classes, onclick, label) {
  return `<button class="btn ${classes}" onclick="${onclick}">${label}</button>`;
}

// ── Books — actions ───────────────────────────────────────────────────────────

async function addBook() {
  const title  = $('inTitle').value.trim();
  const author = $('inAuthor').value.trim();
  const genre  = $('inGenre').value.trim();

  if (!title || !author) { toast('Titre et auteur obligatoires.', 'err'); return; }

  const btn = $('btnAddBook');
  setLoading(btn, true, 'Transaction…');

  try {
    const tx = await contract.addBook(title, author, genre);
    await tx.wait();
    $('inTitle').value = $('inAuthor').value = $('inGenre').value = '';
    toast(`"${title}" ajouté avec succès !`, 'ok');
  } catch (err) {
    toast(errMsg(err), 'err');
  }
  setLoading(btn, false, 'Ajouter le livre');
}

async function removeBook(id) {
  if (!confirm(`Supprimer définitivement le livre #${id} ?`)) return;
  try {
    const tx = await contract.removeBook(id);
    await tx.wait();
    toast(`Livre #${id} supprimé.`, 'ok');
    loadBooks();
  } catch (err) {
    toast(errMsg(err), 'err');
  }
}

async function borrowBook(id) {
  try {
    const tx = await contract.borrowBook(id);
    await tx.wait();
    toast('Livre emprunté avec succès !', 'ok');
    loadBooks();
  } catch (err) {
    toast(errMsg(err), 'err');
  }
}

async function returnBook(id) {
  try {
    const tx = await contract.returnBook(id);
    await tx.wait();
    toast('Livre retourné avec succès !', 'ok');
    loadBooks();
  } catch (err) {
    toast(errMsg(err), 'err');
  }
}

// ── Profile ───────────────────────────────────────────────────────────────────

async function renderProfile() {
  $('profName').textContent  = currentUser.username;
  $('profEmail').textContent = currentUser.email || 'Non renseigné';
  $('profAddr').textContent  = currentUser.address;

  const b = $('profBadge');
  if (currentUser.isOwner) {
    b.textContent = '👑 Owner';    b.className = 'badge badge-owner';
    $('profRole').textContent = 'Propriétaire du contrat';
  } else if (currentUser.isAdmin) {
    b.textContent = '🛡 Admin';    b.className = 'badge badge-admin';
    $('profRole').textContent = 'Administrateur';
  } else {
    b.textContent = '👤 Utilisateur'; b.className = 'badge badge-user';
    $('profRole').textContent = 'Utilisateur';
  }

  try {
    const ids = await contract.getMyBorrowedBooks();
    $('profCount').textContent = ids.length;
  } catch (_) {}
}

// ── Admin : Users ─────────────────────────────────────────────────────────────

async function loadUsers() {
  $('listUsers').innerHTML = '<p class="empty-state">Chargement…</p>';
  try {
    const [users, ownerAddr] = await Promise.all([
      contract.getAllUsers(),
      contract.owner(),
    ]);

    $('listUsers').innerHTML = '';
    users.forEach(u => {
      const isOwner = u.addr.toLowerCase() === ownerAddr.toLowerCase();
      const isMe    = u.addr.toLowerCase() === currentUser.address.toLowerCase();

      const badge = isOwner
        ? '<span class="badge badge-owner">👑 Owner</span>'
        : u.isAdmin
          ? '<span class="badge badge-admin">🛡 Admin</span>'
          : '<span class="badge badge-user">👤 Utilisateur</span>';

      let action = '';
      if (currentUser.isOwner && !isOwner && !isMe) {
        action = u.isAdmin
          ? `<button class="btn btn-red btn-sm" onclick="toggleAdmin('${u.addr}', false)">Révoquer</button>`
          : `<button class="btn btn-purple btn-sm" onclick="toggleAdmin('${u.addr}', true)">Rendre admin</button>`;
      }

      const card = document.createElement('div');
      card.className = 'user-card';
      card.innerHTML = `
        <div class="user-info">
          <span class="user-name">${esc(u.username)} ${isMe ? '<span style="color:var(--muted);font-weight:400">(moi)</span>' : ''}</span>
          <span class="user-addr">${u.addr}</span>
          ${u.email ? `<span class="user-email">${esc(u.email)}</span>` : ''}
        </div>
        <div class="user-actions">${badge} ${action}</div>
      `;
      $('listUsers').appendChild(card);
    });
  } catch (err) {
    $('listUsers').innerHTML = `<p class="empty-state" style="color:var(--red)">${esc(errMsg(err))}</p>`;
  }
}

async function toggleAdmin(addr, grant) {
  if (!confirm(`${grant ? 'Rendre admin' : 'Révoquer admin'} pour ${short(addr)} ?`)) return;
  try {
    const tx = grant ? await contract.grantAdmin(addr) : await contract.revokeAdmin(addr);
    await tx.wait();
    toast(grant ? 'Admin accordé.' : 'Admin révoqué.', 'ok');
    loadUsers();
  } catch (err) {
    toast(errMsg(err), 'err');
  }
}

// ── Admin : Stats ─────────────────────────────────────────────────────────────

async function loadStats() {
  $('statsGrid').innerHTML = '<p class="empty-state">Chargement…</p>';
  try {
    const s = await contract.getStats();
    const items = [
      { icon: '📚', val: s.totalBooks.toNumber(),     label: 'Livres total'      },
      { icon: '✅', val: s.availableBooks.toNumber(), label: 'Livres disponibles'},
      { icon: '📖', val: s.borrowedBooks.toNumber(),  label: 'Livres empruntés'  },
      { icon: '👥', val: s.totalUsers.toNumber(),     label: 'Utilisateurs'       },
    ];

    $('statsGrid').innerHTML = '';
    items.forEach(it => {
      const c = document.createElement('div');
      c.className = 'stat-card';
      c.innerHTML = `<span class="stat-icon">${it.icon}</span><span class="stat-val">${it.val}</span><span class="stat-label">${it.label}</span>`;
      $('statsGrid').appendChild(c);
    });
  } catch (err) {
    $('statsGrid').innerHTML = `<p class="empty-state" style="color:var(--red)">${esc(errMsg(err))}</p>`;
  }
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function errMsg(err) {
  const raw = err.reason
    || err.error?.data?.message
    || err.error?.message
    || err.data?.message
    || err.message
    || 'Erreur inconnue';
  return raw
    .replace(/VM Exception while processing transaction: revert /i, '')
    .replace(/execution reverted: /i, '');
}

function toast(msg, type = 'ok') {
  const el = $('toast');
  el.textContent = msg;
  el.className   = `toast toast-${type}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 3500);
}

function setLoading(btn, on, label) {
  btn.disabled    = on;
  btn.textContent = label;
}

function showEl(id, text, cls) {
  const el = $(id);
  el.textContent = text;
  el.className   = cls;
  el.classList.remove('hidden');
}

function hideEl(id) { $(id).classList.add('hidden'); }

function setConnectError(msg) {
  const el = $('connectError');
  if (!msg) { el.classList.add('hidden'); return; }
  el.textContent = msg;
  el.classList.remove('hidden');
}

function short(addr) { return addr.slice(0, 6) + '…' + addr.slice(-4); }

function esc(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}