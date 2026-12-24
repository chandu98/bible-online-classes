// Inject the shared navbar at the top of the <body> and wire up the current user.
(function () {
  const nav = `
  <header class="topbar">
    <div class="brand">Bible Online Classes</div>
    <a href="/dashboard.html">Dashboard</a>
    <a href="/classes.html">Live Classes</a>
    <a href="/recordings.html">Recorded</a>
    <a href="/pdfs.html">PDFs</a>
    <a href="/exams.html">Exams</a>
    <a href="/admin.html" data-admin-only style="display:none">Admin</a>
    <span class="user" style="margin-left:auto"></span>
    <a href="#" id="signOutLink">Sign out</a>
  </header>`;
  document.body.insertAdjacentHTML('afterbegin', nav);
  document.getElementById('signOutLink').addEventListener('click', (e) => {
    e.preventDefault();
    logout();
  });
  requireUser().then((u) => {
    if (!u) location.href = '/login.html';
  });
})();
