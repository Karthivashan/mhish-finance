import { AlertCircle, Check, Clock3, Info, MessageSquareText, Smartphone, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import PageHeader from '../components/ui/PageHeader';
import { useApp } from '../context/AppContext';
import { isSmsDuplicate, parseSmsMessages } from '../services/smsTransactionService';
import { formatINR } from '../utils/currencyUtils';
import { isValidISODate } from '../utils/dateUtils';

function StatusBadge({ status }) {
  const styles = {
    pending: 'bg-warn/10 text-warn',
    synced: 'bg-income/10 text-income',
    duplicate: 'bg-expense/10 text-expense',
  };
  const label = { pending: 'Pending', synced: 'Synced', duplicate: 'Duplicate' }[status];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${styles[status]}`}>{label}</span>;
}

function reviewError(candidate, categories) {
  if (candidate.error) return candidate.error;
  const amount = Number(candidate.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999999999.99) return 'Enter a valid amount up to ₹999,999,999.99.';
  if (!isValidISODate(candidate.date) || candidate.date < '2000-01-01' || candidate.date > '2100-12-31') return 'Choose a valid transaction date.';
  if (!categories.some((category) => category.id === candidate.categoryId && category.type === candidate.type)) return 'Choose a category for this transaction type.';
  if (String(candidate.description || '').length > 300) return 'Keep the description under 300 characters.';
  return '';
}

export default function SmsTransactionSync() {
  const { categories, transactions, addTransaction, setMonth } = useApp();
  const [messageText, setMessageText] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [parseNotice, setParseNotice] = useState('');

  const reviewRows = useMemo(() => {
    let known = [...transactions];
    return candidates.map((candidate) => {
      if (candidate.synced) return { ...candidate, currentStatus: 'synced' };
      const validationError = reviewError(candidate, categories);
      if (validationError) return { ...candidate, validationError, currentStatus: 'pending' };
      const duplicate = isSmsDuplicate(candidate, known);
      if (!duplicate) known.push(candidate);
      return { ...candidate, validationError: '', currentStatus: duplicate ? 'duplicate' : 'pending' };
    });
  }, [candidates, categories, transactions]);

  const updateCandidate = (id, patch) => {
    setCandidates((current) => current.map((candidate) => candidate.id === id ? { ...candidate, ...patch } : candidate));
  };

  const detect = () => {
    const parsed = parseSmsMessages(messageText, categories);
    if (!parsed.length) {
      setParseNotice('Paste one or more SMS messages first. Separate messages with a blank line.');
      return;
    }
    setCandidates((current) => [...parsed, ...current]);
    const unrecognized = parsed.filter((candidate) => candidate.error).length;
    setParseNotice(unrecognized
      ? `${parsed.length - unrecognized} transaction${parsed.length - unrecognized === 1 ? '' : 's'} detected; ${unrecognized} message${unrecognized === 1 ? '' : 's'} could not be read.`
      : `${parsed.length} message${parsed.length === 1 ? '' : 's'} checked.`);
    setMessageText('');
  };

  const confirmPending = () => {
    let known = [...transactions];
    const syncedIds = [];
    reviewRows.forEach((candidate) => {
      if (candidate.validationError || candidate.currentStatus !== 'pending') return;
      const amount = Number(candidate.amount);
      if (isSmsDuplicate(candidate, known)) {
        return;
      }
      const transaction = addTransaction({
        type: candidate.type,
        amount,
        date: candidate.date,
        categoryId: candidate.categoryId,
        description: candidate.description,
        source: 'sms',
        referenceId: candidate.referenceId,
        accountName: candidate.accountName,
        smsTime: candidate.time,
      });
      if (transaction) {
        known = [transaction, ...known];
        syncedIds.push(candidate.id);
        setMonth(candidate.date.slice(0, 7));
      }
    });
    if (syncedIds.length) {
      setCandidates((current) => current.map((candidate) => ({
        ...candidate,
        ...(syncedIds.includes(candidate.id) ? { synced: true } : {}),
      })));
    }
  };

  const pendingCount = reviewRows.filter((candidate) => candidate.currentStatus === 'pending' && !candidate.validationError).length;
  const syncedCount = candidates.filter((candidate) => candidate.synced).length;

  const clearSynced = () => {
    setCandidates((current) => current.filter((candidate) => !candidate.synced));
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Transaction tools" title={<>SMS Transaction <span className="text-[#E5604D]">Sync</span></>}
        subtitle="Review bank alerts and import recognized transactions into your ledger." />

      <section className="card overflow-hidden">
        <div className="flex items-start gap-3 border-b border-line/60 p-5 sm:p-6">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"><MessageSquareText size={22} /></span>
          <div>
            <h2 className="font-bold">Detect from pasted SMS</h2>
            <p className="mt-1 text-sm text-muted">Paste the complete text of one or more bank alerts. Messages are parsed locally in this browser.</p>
          </div>
        </div>
        <div className="space-y-3 p-5 sm:p-6">
          <label htmlFor="sms-message-input" className="label">Bank SMS messages</label>
          <textarea id="sms-message-input" className="field min-h-36 resize-y !py-3" value={messageText}
            onChange={(event) => setMessageText(event.target.value)}
            placeholder={'Your A/c XX1234 is debited by INR 450.00 at Cafe Coffee Day on 07-12-2026. UPI Ref No 123456789012.'}
            aria-describedby="sms-privacy-note" />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p id="sms-privacy-note" className="flex items-start gap-2 text-xs text-muted">
              <Info size={15} className="mt-0.5 shrink-0" />
              SMS text stays in this page and is not saved or sent to Google Drive. Only confirmed transaction details are saved.
            </p>
            <button type="button" className="btn-primary shrink-0" onClick={detect}>Detect transactions</button>
          </div>
          {parseNotice && <p role="status" className="text-sm text-muted">{parseNotice}</p>}
        </div>
      </section>

      <section className="card border-accent/30 bg-accent/5 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Smartphone size={20} className="mt-0.5 shrink-0 text-accent" />
          <div>
            <h2 className="font-bold">About automatic SMS access</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              This project is a browser-based React/Vite app, not an Expo Android app. Browsers and iOS do not allow this app to read bank SMS messages automatically.
              Direct Android inbox access would require a native Android application or module, a native development/production build, and permissions such as
              READ_SMS or RECEIVE_SMS granted explicitly at runtime. Google Play restricts these permissions to eligible use cases. No SMS permission is requested here.
            </p>
          </div>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2 className="font-bold">Review detected messages</h2>
            <p className="mt-1 text-sm text-muted">Check the extracted details and category before adding them.</p>
          </div>
        </div>

        {reviewRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted">Detected messages will appear here for review.</div>
        ) : (
          <div className="divide-y divide-line/60">
            {reviewRows.map((candidate) => {
              const candidateCategories = categories.filter((category) => category.type === candidate.type);
              return (
                <article key={candidate.id} className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${candidate.type === 'income' ? 'bg-income/10 text-income' : 'bg-expense/10 text-expense'}`}>
                        {candidate.type || 'Unknown'}
                      </span>
                      <StatusBadge status={candidate.currentStatus} />
                    </div>
                    {!candidate.error && <p className="text-lg font-extrabold tnum">{formatINR(Number(candidate.amount) || 0)}</p>}
                  </div>

                  {candidate.error ? (
                    <p className="flex items-center gap-2 text-sm text-expense"><AlertCircle size={16} />{candidate.error}</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <label className="block"><span className="label">Amount</span>
                        <input className="field" type="number" min="0.01" max="999999999.99" step="0.01" value={candidate.amount}
                          onChange={(event) => updateCandidate(candidate.id, { amount: event.target.value })} /></label>
                      <label className="block"><span className="label">Type</span>
                        <select className="field" value={candidate.type} onChange={(event) => {
                          const type = event.target.value;
                          const fallback = categories.find((category) => category.type === type
                            && category.id === (type === 'expense' ? 'cat-other-expense' : 'cat-other-income'));
                          updateCandidate(candidate.id, { type, categoryId: fallback?.id || categories.find((category) => category.type === type)?.id || '' });
                        }}>
                          <option value="expense">Debit / Expense</option><option value="income">Credit / Income</option>
                        </select></label>
                      <label className="block"><span className="label">Date</span>
                        <input className="field" type="date" min="2000-01-01" max="2100-12-31" value={candidate.date}
                          onChange={(event) => updateCandidate(candidate.id, { date: event.target.value, dateEstimated: false })} />
                        {candidate.dateEstimated && <span className="mt-1 block text-xs text-warn">Date wasn’t in the SMS; using today. Please verify.</span>}
                      </label>
                      <label className="block"><span className="label">Bank / account</span>
                        <input className="field" maxLength="80" value={candidate.accountName}
                          onChange={(event) => updateCandidate(candidate.id, { accountName: event.target.value })} placeholder="Not detected" /></label>
                      <label className="block"><span className="label">Reference ID</span>
                        <input className="field" maxLength="80" value={candidate.referenceId}
                          onChange={(event) => updateCandidate(candidate.id, { referenceId: event.target.value })} placeholder="Optional" /></label>
                      <label className="block"><span className="label">Merchant / description</span>
                        <input className="field" maxLength="120" value={candidate.description}
                          onChange={(event) => updateCandidate(candidate.id, { description: event.target.value })} /></label>
                      <label className="block"><span className="label">Category</span>
                        <select className="field" value={candidate.categoryId} onChange={(event) => updateCandidate(candidate.id, { categoryId: event.target.value })}>
                          {candidateCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                        </select></label>
                      <label className="block"><span className="label flex items-center gap-1"><Clock3 size={13} />SMS time</span>
                        <input className="field" maxLength="32" value={candidate.time}
                          onChange={(event) => updateCandidate(candidate.id, { time: event.target.value })} placeholder="Not detected" /></label>
                    </div>
                  )}
                  {candidate.validationError && !candidate.error && <p role="alert" className="text-sm text-expense">{candidate.validationError}</p>}
                  <details className="text-xs text-muted">
                    <summary className="cursor-pointer font-semibold">Original SMS</summary>
                    <p className="mt-2 break-words rounded-lg bg-bg/50 p-3">{candidate.raw}</p>
                  </details>
                  {candidate.currentStatus === 'duplicate' && <p className="text-xs text-expense">A transaction with the same reference, or the same type, amount and date, is already in your ledger.</p>}
                </article>
              );
            })}
          </div>
        )}
        <div className="flex flex-col-reverse gap-3 border-t border-line/60 p-5 sm:flex-row sm:justify-end sm:p-6">
          <button type="button" className="btn-ghost" onClick={clearSynced} disabled={!syncedCount}>
            <Trash2 size={17} />Clear added
          </button>
          <button type="button" className="btn-primary" onClick={confirmPending} disabled={!pendingCount}>
            <Check size={17} />Confirm {pendingCount} pending
          </button>
        </div>
      </section>
    </div>
  );
}
