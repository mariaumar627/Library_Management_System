import { useEffect, useState } from 'react';
import { apiRequest, toLocalDateInput } from '../api';
import Icon from '../components/Icon';

const MIN_DUE_DATE = toLocalDateInput(new Date(Date.now() + 86400000));

function Circulation() {
  const [books, setBooks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loans, setLoans] = useState([]);
  const [form, setForm] = useState({ bookId: '', memberId: '', dueDate: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [returningId, setReturningId] = useState('');
  const [error, setError] = useState('');

  async function loadData() {
    try {
      const [bookList, memberList, loanList] = await Promise.all([
        apiRequest('/books'),
        apiRequest('/members'),
        apiRequest('/loans'),
      ]);
      setBooks(bookList);
      setMembers(memberList);
      setLoans(loanList);
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([apiRequest('/books'), apiRequest('/members'), apiRequest('/loans')])
      .then(([bookList, memberList, loanList]) => {
        if (active) {
          setBooks(bookList);
          setMembers(memberList);
          setLoans(loanList);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function issueBook(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/loans', { method: 'POST', body: JSON.stringify(form) });
      setForm({ bookId: '', memberId: '', dueDate: '' });
      await loadData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function returnBook(loanId) {
    setReturningId(loanId);
    setError('');
    try {
      await apiRequest(`/loans/${loanId}/return`, { method: 'PATCH' });
      await loadData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setReturningId('');
    }
  }

  const activeLoans = loans.filter((loan) => loan.status === 'issued');
  const availableBooks = books.filter((book) => book.availableCopies > 0);

  return (
    <>
      <div className="circulation-summary">
        <div><span className="summary-icon"><Icon name="repeat" size={18} /></span><p>Currently on loan</p><strong>{activeLoans.length}</strong></div>
        <div><span className="summary-icon pale-icon"><Icon name="check" size={18} /></span><p>Available titles</p><strong>{availableBooks.length}</strong></div>
      </div>
      {error && <div className="notice error-notice" role="alert">{error}</div>}
      <div className="circulation-layout">
        <section className="content-card">
          <div className="section-heading">
            <div><p className="eyebrow">CHECKOUT</p><h2>Issue a book</h2><p>Choose an available book and a registered member.</p></div>
          </div>
          <form className="stacked-form" onSubmit={issueBook}>
            <label className="form-field">Book
              <select value={form.bookId} onChange={(event) => setForm({ ...form, bookId: event.target.value })} required>
                <option value="">Select a book</option>
                {availableBooks.map((book) => <option key={book._id} value={book._id}>{book.title} ({book.availableCopies} available)</option>)}
              </select>
            </label>
            <label className="form-field">Member
              <select value={form.memberId} onChange={(event) => setForm({ ...form, memberId: event.target.value })} required>
                <option value="">Select a member</option>
                {members.map((member) => <option key={member._id} value={member._id}>{member.fullName} · {member.email}</option>)}
              </select>
            </label>
            <label className="form-field">Due date<input type="date" min={MIN_DUE_DATE} value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} required /></label>
            {(!members.length || !availableBooks.length) && (
              <p className="form-hint">{!members.length ? 'Register a member before issuing a book.' : 'Add available copies to the catalog before issuing.'}</p>
            )}
            <button className="primary-btn" disabled={saving || !members.length || !availableBooks.length}>{saving ? 'Issuing…' : 'Issue book'}</button>
          </form>
        </section>

        <section className="content-card">
          <div className="section-heading">
            <div><p className="eyebrow">LOAN DESK</p><h2>Active loans</h2><p>Mark a book as returned when it comes back.</p></div>
          </div>
          {loading ? <div className="record-empty">Loading active loans…</div>
            : activeLoans.length ? (
              <div className="loan-card-grid">
                {activeLoans.map((loan) => {
                  const overdue = new Date(loan.dueDate) < new Date(new Date().setHours(0, 0, 0, 0));
                  return (
                    <article className={`active-loan-card ${overdue ? 'loan-is-overdue' : ''}`} key={loan._id}>
                      <div className="loan-card-top">
                        <span className="loan-card-book-icon"><Icon name="book" size={18} /></span>
                        <span className={`status ${overdue ? 'issued' : 'available'}`}>{overdue ? 'Overdue' : 'On loan'}</span>
                      </div>
                      <h3>{loan.book?.title || 'Book removed'}</h3>
                      <p className="loan-card-member">{loan.member?.fullName || 'Member removed'}</p>
                      <div className="loan-card-footer">
                        <span><Icon name="calendar" size={15} /> Due {new Date(loan.dueDate).toLocaleDateString()}</span>
                        <button className="loan-return-btn" disabled={returningId === loan._id} onClick={() => returnBook(loan._id)}>
                          {returningId === loan._id ? 'Returning…' : 'Return book'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : <div className="record-empty">No books are currently on loan.</div>}
        </section>
      </div>

      <section className="content-card history-card">
        <div className="section-heading"><div><h2>Loan history</h2><p>Recent issues and returns.</p></div></div>
        {loading ? <div className="record-empty">Loading loan history…</div>
          : loans.length ? (
            <div className="loan-history-grid">
              {loans.map((loan) => (
                <article className="history-record-card" key={loan._id}>
                  <div className="history-card-top">
                    <span className="history-book-icon"><Icon name="book" size={16} /></span>
                    <span className={`status ${loan.status === 'returned' ? 'available' : 'issued'}`}>{loan.status === 'returned' ? 'Returned' : 'Issued'}</span>
                  </div>
                  <h3>{loan.book?.title || 'Book removed'}</h3>
                  <p>{loan.member?.fullName || 'Member removed'}</p>
                  <div className="history-card-dates">
                    <span>Issued <strong>{new Date(loan.issueDate).toLocaleDateString()}</strong></span>
                    <span>Returned <strong>{loan.returnDate ? new Date(loan.returnDate).toLocaleDateString() : 'Not yet'}</strong></span>
                  </div>
                </article>
              ))}
            </div>
          ) : <div className="record-empty">Loan history will appear here.</div>}
      </section>
    </>
  );
}

export default Circulation;
