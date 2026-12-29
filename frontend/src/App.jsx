import { useEffect, useState } from 'react';
import './App.css';
import { apiRequest, formatPkr } from './api';
import AuthPage from './components/AuthPage';
import Icon from './components/Icon';
import Books from './pages/Books';
import Members from './pages/Members';
import Circulation from './pages/Circulation';

const TODAY_LABEL = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

const NAV_ITEMS = [
  { id: 'dashboard', icon: 'grid', label: 'Dashboard' },
  { id: 'books', icon: 'book', label: 'Books' },
  { id: 'members', icon: 'users', label: 'Members' },
  { id: 'circulation', icon: 'repeat', label: 'Issue & return' },
];

const PAGE_META = {
  dashboard: ['Dashboard', 'Your library at a glance.'],
  books: ['Books', 'Build and maintain your library collection.'],
  members: ['Members', 'Manage your registered readers.'],
  circulation: ['Issue & return', 'Keep track of checkouts and returns.'],
};

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [setupRequired, setSetupRequired] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [dashboardRevision, setDashboardRevision] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([apiRequest('/auth/me'), apiRequest('/auth/setup-status')])
      .then(([session, setup]) => {
        if (active) {
          setAuthUser(session.user);
          setSetupRequired(setup.setupRequired);
          setAuthError('');
        }
      })
      .catch((error) => {
        if (active) setAuthError(error.message);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => { active = false; };
  }, []);

  const navigateTo = (page) => {
    if (page === 'dashboard') setDashboardLoading(true);
    setCurrentPage(page);
  };

  const refreshDashboard = () => {
    setDashboardLoading(true);
    setDashboardRevision((revision) => revision + 1);
  };

  async function signOut() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
      setAuthUser(null);
      setDashboard(null);
      setAuthError('');
    } catch (error) {
      setDashboardError(error.message);
    }
  }

  useEffect(() => {
    if (currentPage !== 'dashboard' || !authUser) return undefined;
    let active = true;
    apiRequest('/dashboard')
      .then((result) => {
        if (active) {
          setDashboard(result);
          setDashboardError('');
        }
      })
      .catch((error) => {
        if (active) setDashboardError(error.message);
      })
      .finally(() => {
        if (active) setDashboardLoading(false);
      });
    return () => { active = false; };
  }, [currentPage, dashboardRevision, authUser]);

  if (authLoading) {
    return <div className="app-loading"><span className="loading-mark"><Icon name="book" size={23} /></span><span>Opening your reading room…</span></div>;
  }
  if (!authUser) {
    return (
      <AuthPage
        setupRequired={setupRequired}
        initialError={authError}
        onAuthenticated={(user) => {
          setAuthUser(user);
          setSetupRequired(false);
          setAuthError('');
          refreshDashboard();
        }}
      />
    );
  }

  const [title, subtitle] = PAGE_META[currentPage];

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <button className="logo" onClick={() => navigateTo('dashboard')} aria-label="BookNest dashboard">
          <span className="logo-mark"><Icon name="book" size={21} strokeWidth={2.1} /></span>
          <span><strong>BookNest</strong><small>LIBRARY MANAGER</small></span>
        </button>
        <p className="menu-title">WORKSPACE</p>
        <nav aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`nav-link ${currentPage === item.id ? 'active' : ''}`}
              onClick={() => navigateTo(item.id)}
            >
              <span className="nav-icon"><Icon name={item.icon} size={18} /></span>{item.label}
              {item.id === 'circulation' && dashboard?.activeLoanCount > 0 && <span className="nav-count">{dashboard.activeLoanCount}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span><Icon name="sparkles" size={19} /></span>
          <p>Every great journey starts with a book.</p>
        </div>
        <div className="sidebar-bottom">
          <div className="admin-avatar">{authUser.email.charAt(0).toUpperCase()}</div>
          <div><strong>{authUser.email}</strong><small>Administrator</small></div>
          <span className="online-dot" title="Workspace ready" />
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand"><span className="logo-mark"><Icon name="book" size={17} /></span> BookNest</div>
          <div className="page-title"><h1>{title}</h1><p>{subtitle}</p></div>
          <div className="topbar-right">
            <span className="today-label">{TODAY_LABEL}</span>
            <div className="top-avatar" title={authUser.email}>{authUser.email.charAt(0).toUpperCase()}</div>
            <button className="sign-out-btn" onClick={signOut}><Icon name="logout" size={16} /><span>Sign out</span></button>
          </div>
        </header>

        {currentPage === 'dashboard' && (
          <Dashboard
            data={dashboard}
            loading={dashboardLoading}
            error={dashboardError}
            refresh={refreshDashboard}
            navigate={navigateTo}
          />
        )}
        {currentPage === 'books' && <Books />}
        {currentPage === 'members' && <Members />}
        {currentPage === 'circulation' && <Circulation />}
      </main>
    </div>
  );
}

function Dashboard({ data, loading, error, refresh, navigate }) {
  const stats = [
    { label: 'Book titles', value: data?.totalTitles, detail: `${data?.totalCopies || 0} total copies`, icon: 'book', tone: 'blue' },
    { label: 'Currently issued', value: data?.issuedCopies, detail: `${data?.activeLoanCount || 0} active loans`, icon: 'repeat', tone: 'lavender' },
    { label: 'Available copies', value: data?.availableCopies, detail: 'Ready to check out', icon: 'check', tone: 'mint' },
    { label: 'Members', value: data?.members, detail: 'Registered readers', icon: 'users', tone: 'peach' },
    { label: 'Catalog value', value: data?.catalogValuePkr, detail: 'Price of all book copies', icon: 'coins', tone: 'gold', currency: true },
  ];
  const overdueLoans = data?.overdueLoans || [];
  const dueSoonLoans = data?.dueSoonLoans || [];

  return (
    <>
      <section className="welcome-banner">
        <div className="welcome-copy">
          <span className="eyebrow">YOUR READING ROOM</span>
          <h2>A little more knowledge,<br />one book at a time.</h2>
          <p>Keep your collection organized and your readers inspired.</p>
          <button className="banner-btn" onClick={() => navigate('books')}>Explore the catalog <Icon name="arrow" size={16} /></button>
        </div>
        <div className="banner-art" aria-hidden="true">
          <div className="art-sun" />
          <div className="art-book book-back" />
          <div className="art-book book-middle" />
          <div className="art-book book-front"><span>READ<br />MORE</span></div>
          <span className="art-sparkle sparkle-one"><Icon name="sparkles" size={19} /></span><span className="art-sparkle sparkle-two"><Icon name="sparkles" size={14} /></span>
        </div>
      </section>

      <div className="section-heading dashboard-section-heading">
        <div><h2>Library overview</h2><p>A live snapshot of your collection.</p></div>
        <button className="refresh-btn" onClick={refresh} disabled={loading}><Icon className={loading ? 'refreshing' : ''} name="refresh" size={15} /> Refresh</button>
      </div>
      {error && <div className="notice error-notice" role="alert">{error}<button className="text-btn" onClick={refresh}>Try again</button></div>}

      <section className="stats">
        {stats.map((stat) => (
          <article className="stat-card" key={stat.label}>
            <div className={`stat-icon ${stat.tone}`}><Icon name={stat.icon} size={19} /></div>
            <div className="stat-label">{stat.label}</div>
            <div className="stat-value">{loading ? <span className="skeleton-number">—</span> : stat.currency ? formatPkr(stat.value) : (stat.value ?? 0).toLocaleString()}</div>
            <div className="stat-detail">{stat.detail}</div>
          </article>
        ))}
      </section>

      <section className="loan-alerts" aria-label="Loan due date alerts">
        <article className="loan-alert-card overdue-alert">
          <div className="loan-alert-heading">
            <span className="loan-alert-icon"><Icon name="warning" size={19} /></span>
            <div><p>NEEDS ATTENTION</p><h2>Overdue books</h2></div>
            <span className="loan-alert-count">{loading ? '—' : (data?.overdueCount ?? 0).toLocaleString()}</span>
          </div>
          <div className="loan-alert-list">
            {loading ? <p className="loan-alert-empty">Checking overdue loans…</p>
              : overdueLoans.length ? overdueLoans.slice(0, 3).map((loan) => (
                <div className="loan-alert-row" key={loan._id}>
                  <span><strong>{loan.book?.title || 'Book removed'}</strong><small>{loan.member?.fullName || 'Member removed'}</small></span>
                  <time dateTime={loan.dueDate}>Due {new Date(loan.dueDate).toLocaleDateString()}</time>
                </div>
              )) : <p className="loan-alert-empty">No overdue loans — everything is on track.</p>}
          </div>
          <button className="loan-alert-link" onClick={() => navigate('circulation')}>Manage loans <Icon name="arrow" size={15} /></button>
        </article>

        <article className="loan-alert-card upcoming-alert">
          <div className="loan-alert-heading">
            <span className="loan-alert-icon"><Icon name="calendar" size={19} /></span>
            <div><p>COMING UP · NEXT 7 DAYS</p><h2>Due soon</h2></div>
            <span className="loan-alert-count">{loading ? '—' : (data?.dueSoonCount ?? 0).toLocaleString()}</span>
          </div>
          <div className="loan-alert-list">
            {loading ? <p className="loan-alert-empty">Checking upcoming returns…</p>
              : dueSoonLoans.length ? dueSoonLoans.slice(0, 3).map((loan) => (
                <div className="loan-alert-row" key={loan._id}>
                  <span><strong>{loan.book?.title || 'Book removed'}</strong><small>{loan.member?.fullName || 'Member removed'}</small></span>
                  <time dateTime={loan.dueDate}>Due {new Date(loan.dueDate).toLocaleDateString()}</time>
                </div>
              )) : <p className="loan-alert-empty">No books are due in the next seven days.</p>}
          </div>
          <button className="loan-alert-link" onClick={() => navigate('circulation')}>View circulation <Icon name="arrow" size={15} /></button>
        </article>
      </section>

      <section className="content-card dashboard-table-card">
        <div className="section-heading">
          <div><h2>Recently added</h2><p>The latest books in your collection.</p></div>
          <button className="quiet-btn" onClick={() => navigate('books')}>View all books <Icon name="arrow" size={15} /></button>
        </div>
        <div className="table-container">
          <table>
            <thead><tr><th>BOOK</th><th>AUTHOR</th><th>CATEGORY</th><th>AVAILABILITY</th></tr></thead>
            <tbody>
              {loading ? <tr><td className="empty-state" colSpan="4">Loading your library…</td></tr>
                : data?.recentBooks?.length ? data.recentBooks.map((book) => (
                  <tr key={book._id}>
                    <td><span className="book-cover-mini"><Icon name="book" size={15} /></span><strong>{book.title}</strong></td>
                    <td>{book.author}</td>
                    <td><span className="category-chip">{book.category}</span></td>
                    <td><span className={`status ${book.availableCopies ? 'available' : 'issued'}`}>{book.availableCopies ? `${book.availableCopies} available` : 'All issued'}</span></td>
                  </tr>
                )) : <tr><td className="empty-state" colSpan="4">Your catalog is empty. Add a book to see it here.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export default App;
