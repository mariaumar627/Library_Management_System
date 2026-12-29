import { useEffect, useRef, useState } from 'react';
import { apiRequest, formatPkr } from '../api';
import Icon from '../components/Icon';

const EMPTY_BOOK = { title: '', author: '', category: '', isbn: '', publishedYear: '', pricePkr: 0, totalCopies: 1 };

function Books() {
  const [books, setBooks] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [form, setForm] = useState(EMPTY_BOOK);
  const [editingId, setEditingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const searchRequest = useRef(0);
  const categories = [...new Set(books.map((book) => book.category))].sort((first, second) => first.localeCompare(second));
  const visibleBooks = categoryFilter === 'all'
    ? books
    : books.filter((book) => book.category === categoryFilter);

  async function loadBooks(query = search) {
    const requestId = ++searchRequest.current;
    try {
      const result = await apiRequest(`/books${query ? `?search=${encodeURIComponent(query)}` : ''}`);
      if (requestId === searchRequest.current) {
        setBooks(result);
        setError('');
      }
    } catch (requestError) {
      if (requestId === searchRequest.current) setError(requestError.message);
    } finally {
      if (requestId === searchRequest.current) setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => loadBooks(search), search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [search]);

  function openAddForm() {
    setEditingId(null);
    setForm(EMPTY_BOOK);
    setModalOpen(true);
  }

  function openEditForm(book) {
    setEditingId(book._id);
    setForm({
      title: book.title,
      author: book.author,
      category: book.category,
      isbn: book.isbn || '',
      publishedYear: book.publishedYear || '',
      pricePkr: book.pricePkr ?? 0,
      totalCopies: book.totalCopies,
    });
    setModalOpen(true);
  }

  async function saveBook(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest(editingId ? `/books/${editingId}` : '/books', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...form,
          publishedYear: form.publishedYear ? Number(form.publishedYear) : undefined,
          pricePkr: Number(form.pricePkr),
          totalCopies: Number(form.totalCopies),
        }),
      });
      setModalOpen(false);
      await loadBooks();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteBook(book) {
    setError('');
    try {
      await apiRequest(`/books/${book._id}`, { method: 'DELETE' });
      await loadBooks();
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function updateField(event) {
    setForm((previous) => ({ ...previous, [event.target.name]: event.target.value }));
  }

  function exportBooks() {
    const rows = [
      ['Title', 'Author', 'Category', 'ISBN', 'Published year', 'Price per copy (PKR)', 'Stock value (PKR)', 'Available copies', 'Total copies'],
      ...visibleBooks.map((book) => [
        book.title,
        book.author,
        book.category,
        book.isbn || '',
        book.publishedYear || '',
        book.pricePkr ?? 0,
        (book.pricePkr ?? 0) * book.totalCopies,
        book.availableCopies,
        book.totalCopies,
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map((value) => {
      let text = String(value ?? '');
      if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    }).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'booknest-books.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <section className="content-card">
        <div className="section-heading">
          <div>
            <h2>Book catalog</h2>
            <p>Add, update, search, and manage your collection.</p>
          </div>
          <button className="primary-btn" onClick={openAddForm}><Icon name="plus" size={16} /> Add book</button>
        </div>
        <div className="toolbar">
          <label className="search-field">
            <span aria-hidden="true"><Icon name="search" size={17} /></span>
            <input
              aria-label="Search books"
              placeholder="Search title, author, category..."
              value={search}
              onChange={(event) => {
                setLoading(true);
                setSearch(event.target.value);
              }}
            />
          </label>
          <label className="category-filter">
            <Icon name="filter" size={16} />
            <select aria-label="Filter books by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
              <option value="all">All categories</option>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <button className="export-btn" onClick={exportBooks} disabled={!visibleBooks.length}>
            <Icon name="download" size={16} /> Export CSV
          </button>
          <span className="result-count">{visibleBooks.length} {visibleBooks.length === 1 ? 'book' : 'books'}</span>
        </div>
        {error && <div className="notice error-notice" role="alert">{error}</div>}
        {loading ? <div className="record-empty">Loading your colorful catalog…</div>
          : visibleBooks.length ? (
            <div className="book-card-grid">
              {visibleBooks.map((book) => (
                <article className="book-record-card" key={book._id}>
                  <div className="record-card-top">
                    <span className="record-book-icon"><Icon name="book" size={20} /></span>
                    <span className="category-chip">{book.category}</span>
                  </div>
                  <h3>{book.title}</h3>
                  <p className="record-card-byline">by {book.author}</p>
                  <p className="book-card-price">{formatPkr(book.pricePkr)} <span>per copy</span></p>
                  <div className="book-record-details">
                    <span>ISBN</span><strong>{book.isbn || 'Not provided'}</strong>
                    <span>Published</span><strong>{book.publishedYear || '—'}</strong>
                  </div>
                  <div className="book-stock-value"><span>Total stock value</span><strong>{formatPkr((book.pricePkr ?? 0) * book.totalCopies)}</strong></div>
                  <div className="book-stock">
                    <div className="book-stock-heading">
                      <span>Available copies</span>
                      <strong>{book.availableCopies} <small>/ {book.totalCopies}</small></strong>
                    </div>
                    <span className="book-stock-track"><span style={{ width: `${(book.availableCopies / book.totalCopies) * 100}%` }} /></span>
                  </div>
                  <div className="record-card-actions">
                    <button className="record-edit-btn" onClick={() => openEditForm(book)}><Icon name="pencil" size={15} /> Edit</button>
                    <button className="record-delete-btn" onClick={() => deleteBook(book)}><Icon name="trash" size={15} /> Delete</button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="record-empty">{search || categoryFilter !== 'all' ? 'No books match these filters.' : 'No books yet. Add the first title to your catalog.'}</div>
          )}
      </section>

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setModalOpen(false);
        }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="book-modal-title">
            <div className="modal-heading">
              <div><p className="eyebrow">LIBRARY CATALOG</p><h2 id="book-modal-title">{editingId ? 'Edit book' : 'Add a book'}</h2></div>
              <button className="icon-btn" aria-label="Close dialog" onClick={() => setModalOpen(false)}>×</button>
            </div>
            <form onSubmit={saveBook}>
              <div className="form-grid">
                <label className="form-field full-field">Book title<input name="title" value={form.title} onChange={updateField} required maxLength="160" /></label>
                <label className="form-field">Author<input name="author" value={form.author} onChange={updateField} required maxLength="120" /></label>
                <label className="form-field">Category<input name="category" value={form.category} onChange={updateField} required maxLength="80" placeholder="Fiction, History…" /></label>
                <label className="form-field">ISBN <span className="optional">(optional)</span><input name="isbn" value={form.isbn} onChange={updateField} /></label>
                <label className="form-field">Published year <span className="optional">(optional)</span><input name="publishedYear" type="number" min="0" max="9999" value={form.publishedYear} onChange={updateField} /></label>
                <label className="form-field">Price per copy (PKR)<input name="pricePkr" type="number" min="0" step="0.01" value={form.pricePkr} onChange={updateField} required /></label>
                <label className="form-field">Total copies<input name="totalCopies" type="number" min="1" step="1" value={form.totalCopies} onChange={updateField} required /></label>
              </div>
              {error && <div className="notice error-notice" role="alert">{error}</div>}
              <div className="modal-actions">
                <button type="button" className="secondary-btn" onClick={() => setModalOpen(false)}>Cancel</button>
                <button className="primary-btn" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Add book'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

export default Books;
