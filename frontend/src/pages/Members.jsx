import { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import Icon from '../components/Icon';

function Members() {
  const [members, setMembers] = useState([]);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '' });
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadMembers() {
    try {
      setMembers(await apiRequest('/members'));
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest('/members')
      .then((result) => {
        if (active) {
          setMembers(result);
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

  async function saveMember(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await apiRequest(editingId ? `/members/${editingId}` : '/members', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify(form),
      });
      setForm({ fullName: '', email: '', phone: '' });
      setSuccess(editingId ? 'Member details updated successfully.' : 'Member added successfully.');
      setEditingId(null);
      await loadMembers();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function editMember(member) {
    setEditingId(member._id);
    setForm({ fullName: member.fullName, email: member.email, phone: member.phone || '' });
    setError('');
    setSuccess('');
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({ fullName: '', email: '', phone: '' });
    setError('');
    setSuccess('');
  }

  async function deleteMember(member) {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/members/${member._id}`, { method: 'DELETE' });
      setSuccess(`${member.fullName} was deleted.`);
      await loadMembers();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="members-layout">
      <section className="content-card">
        <div className="section-heading">
          <div><h2>Library members</h2><p>{members.length} registered {members.length === 1 ? 'member' : 'members'}</p></div>
        </div>
        {error && <div className="notice error-notice" role="alert">{error}</div>}
        {success && <div className="notice success-notice" role="status">{success}</div>}
        {loading ? <div className="record-empty">Loading your readers…</div>
          : members.length ? (
            <div className="member-card-grid">
              {members.map((member) => (
                <article className="member-record-card" key={member._id}>
                  <div className="member-card-heading">
                    <span className="member-avatar">{member.fullName.charAt(0).toUpperCase()}</span>
                    <span className="member-card-badge">LIBRARY MEMBER</span>
                  </div>
                  <h3>{member.fullName}</h3>
                  <p className="member-card-email">{member.email}</p>
                  <div className="member-card-details">
                    <span>Phone</span><strong>{member.phone || 'Not provided'}</strong>
                    <span>Joined</span><strong>{new Date(member.createdAt).toLocaleDateString()}</strong>
                  </div>
                  <div className="record-card-actions">
                    <button className="record-edit-btn" onClick={() => editMember(member)}><Icon name="pencil" size={15} /> Edit</button>
                    <button className="record-delete-btn" onClick={() => deleteMember(member)}><Icon name="trash" size={15} /> Delete</button>
                  </div>
                </article>
              ))}
            </div>
          ) : <div className="record-empty">No members yet. Register your first member.</div>}
      </section>

      <section className="content-card member-form-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">{editingId ? 'MEMBER PROFILE' : 'GET STARTED'}</p>
            <h2>{editingId ? 'Edit member' : 'Register a member'}</h2>
            <p>{editingId ? 'Update this reader’s contact details.' : 'Add a reader to the library.'}</p>
          </div>
        </div>
        <form className="stacked-form" onSubmit={saveMember}>
          <label className="form-field">Full name<input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required maxLength="120" placeholder="e.g. Alex Morgan" /></label>
          <label className="form-field">Email address<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required placeholder="alex@example.com" /></label>
          <label className="form-field">Phone <span className="optional">(optional)</span><input type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} maxLength="30" placeholder="+1 555 0100" /></label>
          <div className="member-form-actions">
            {editingId && <button type="button" className="secondary-btn" onClick={cancelEdit}>Cancel</button>}
            <button className="primary-btn" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Add member'}</button>
          </div>
        </form>
        <p className="member-delete-note">Readers with loan history stay in your records; their details can still be edited.</p>
      </section>
    </div>
  );
}

export default Members;
