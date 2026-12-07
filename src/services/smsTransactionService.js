import { isValidISODate, todayISO } from '../utils/dateUtils.js';
import { uid } from './storageService.js';

const ACTION_RE = /\b(debited|debit|credited|credit|received|deposited|deposit|refund(?:ed)?|spent|paid|purchase|withdrawn|withdrawal|sent)\b/i;
const CURRENCY_AMOUNT_RE = /(?:₹|INR\b|Rs\.?\s*)\s*([\d,]+(?:\.\d{1,2})?)/gi;
const AMOUNT_RE = /([\d,]+(?:\.\d{1,2})?)/g;
const BANKS = [
  'State Bank of India', 'Bank of Baroda', 'Punjab National Bank', 'Canara Bank',
  'Union Bank of India', 'Indian Bank', 'HDFC Bank', 'ICICI Bank', 'Axis Bank',
  'Kotak Mahindra Bank', 'IndusInd Bank', 'Yes Bank', 'IDFC FIRST Bank',
  'Federal Bank', 'AU Small Finance Bank', 'SBI', 'HDFC', 'ICICI', 'Axis', 'Kotak',
];

const CATEGORY_HINTS = [
  { words: /\b(food|restaurant|dining|grocery|groceries|cafe|coffee|swiggy|zomato)\b/i, names: ['food', 'dining', 'daily'] },
  { words: /\b(fuel|petrol|gas station|diesel|hpcl|iocl|bpcl)\b/i, names: ['petrol', 'fuel'] },
  { words: /\b(shop|shopping|amazon|flipkart|myntra|store)\b/i, names: ['shopping'] },
  { words: /\b(travel|flight|hotel|train|bus|uber|ola|cab|rapido)\b/i, names: ['travel'] },
  { words: /\b(electricity|water bill|internet|broadband|mobile recharge|utility)\b/i, names: ['bill', 'utility'] },
  { words: /\b(pharmacy|medical|hospital|clinic|doctor)\b/i, names: ['health', 'medical'] },
];

function extractDate(text) {
  const found = text.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/);
  if (!found) return { date: todayISO(), estimated: true };
  const value = found[1];
  if (/^\d{4}-/.test(value)) return isValidISODate(value) ? { date: value, estimated: false } : { date: todayISO(), estimated: true };
  const [day, month, yearValue] = value.split(/[/-]/).map(Number);
  const year = yearValue < 100 ? (yearValue >= 70 ? 1900 + yearValue : 2000 + yearValue) : yearValue;
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidISODate(iso) ? { date: iso, estimated: false } : { date: todayISO(), estimated: true };
}

function extractTime(text) {
  return text.match(/\b((?:0?[1-9]|1[0-2]):[0-5]\d(?::[0-5]\d)?\s?(?:AM|PM)|(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)\b/i)?.[1] || '';
}

function extractAmount(text, actionIndex) {
  const amounts = [];
  for (const match of text.matchAll(CURRENCY_AMOUNT_RE)) {
    amounts.push({ value: match[1], index: match.index });
  }
  if (amounts.length) {
    const afterAction = amounts.find((item) => item.index >= actionIndex);
    const match = afterAction || amounts[0];
    return Number(match.value.replace(/,/g, ''));
  }
  const actionTail = text.slice(actionIndex, actionIndex + 120);
  const match = actionTail.match(AMOUNT_RE);
  return match ? Number(match[1].replace(/,/g, '')) : NaN;
}

function inferCategory(type, description, categories) {
  const candidates = categories.filter((category) => category.type === type);
  if (type === 'income') return candidates.find((category) => category.id === 'cat-other-income')?.id || candidates[0]?.id || '';
  const descriptionText = description.toLowerCase();
  for (const hint of CATEGORY_HINTS) {
    if (!hint.words.test(descriptionText)) continue;
    const category = candidates.find((item) => hint.names.some((name) => item.name.toLowerCase().includes(name)));
    if (category) return category.id;
  }
  return candidates.find((category) => category.id === 'cat-other-expense')?.id || candidates[0]?.id || '';
}

function parseMessage(raw, categories) {
  const text = raw.trim();
  const action = ACTION_RE.exec(text);
  if (!action) return { id: uid('sms'), raw: text, error: 'No debit or credit activity was recognized.' };

  const actionWord = action[1].toLowerCase();
  const type = /^(credited|credit|received|deposited|deposit|refund|refunded)$/.test(actionWord) ? 'income' : 'expense';
  const amount = extractAmount(text, action.index);
  if (!Number.isFinite(amount) || amount <= 0) return { id: uid('sms'), raw: text, error: 'Could not identify a valid transaction amount.' };

  const { date, estimated: dateEstimated } = extractDate(text);
  const accountMatch = text.match(/\b(?:a\/c|account|card)\s*(?:no\.?|number)?\s*(?:ending\s*)?([x* -]*\d{2,})/i);
  const bank = BANKS.find((name) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text));
  const accountName = [bank, accountMatch?.[1] ? `••${accountMatch[1].replace(/\D/g, '').slice(-4)}` : ''].filter(Boolean).join(' · ');
  const referenceId = text.match(/\b(?:UPI\s*(?:ref(?:erence)?|txn)(?:\s*(?:no\.?|id))?|UTR(?:\s*(?:no\.?|id))?|transaction\s*(?:ref(?:erence)?|id)|txn\s*(?:ref(?:erence)?|id)|ref(?:erence)?\s*(?:no\.?|id)?)\s*[:#-]?\s*([A-Z0-9]{6,})\b/i)?.[1] || '';
  const merchant = text.match(/\b(?:at|to|towards|for)\s+([^.;\n]+?)(?=\s+(?:on|via|ref(?:erence)?|upi|avl|available|bal(?:ance)?|txn)\b|[.;]|$)/i)?.[1]?.trim();
  const description = merchant && !/^(?:your\s+)?(?:a\/c|account|card)\b/i.test(merchant)
    ? merchant.slice(0, 120)
    : (type === 'expense' ? 'Bank SMS expense' : 'Bank SMS income');
  const time = extractTime(text);
  return {
    id: uid('sms'),
    raw: text,
    type,
    amount: Math.round(amount * 100) / 100,
    date,
    dateEstimated,
    time,
    accountName,
    referenceId,
    description,
    categoryId: inferCategory(type, description, categories),
  };
}

export function parseSmsMessages(input, categories) {
  const messages = String(input || '').split(/\n\s*\n+/).map((part) => part.trim()).filter(Boolean);
  return messages.map((message) => parseMessage(message, categories));
}

export function isSmsDuplicate(candidate, transactions) {
  const referenceId = candidate.referenceId?.trim().toLowerCase();
  return transactions.some((transaction) => {
    const existingReference = transaction.referenceId?.trim().toLowerCase();
    if (referenceId && existingReference && referenceId === existingReference) return true;
    const amount = Math.round(Number(candidate.amount) * 100) / 100;
    return transaction.type === candidate.type && transaction.amount === amount && transaction.date === candidate.date;
  });
}
