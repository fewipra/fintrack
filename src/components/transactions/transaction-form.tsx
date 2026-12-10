"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronDown, LoaderCircle, PencilLine, ReceiptText } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AppIcon } from "@/components/app/app-icon";
import { RupiahInput } from "@/components/transactions/rupiah-input";
import { useDebtPaymentAmount } from "@/components/debts/use-debt-payment-amount";
import { PaymentReceipt } from "@/components/debts/payment-receipt";
import { formatIdr, getToday } from "@/lib/finance/format";
import { TransactionValidationError } from "@/lib/finance/posting";
import { useFinance } from "@/lib/finance/store";
import type { DebtPaymentResult, DebtType, EnrichedTransaction, InvestmentActivity, TransactionDraft, TransactionType } from "@/lib/finance/types";

type TransactionFormMode = TransactionType | "debt_payment" | "borrow";
const types: Array<{ value: TransactionFormMode; label: string }> = [
  { value: "expense", label: "Expense" }, { value: "income", label: "Income" }, { value: "transfer", label: "Transfer" }, { value: "investment", label: "Investment" }, { value: "debt_payment", label: "Pay Debt" }, { value: "borrow", label: "Borrow" },
];
const debtTypes: DebtType[] = ["credit_card", "paylater", "personal_loan", "installment", "personal_debt"];

const today = getToday;
export function TransactionForm() {
  const params = useSearchParams();
  const editId = params.get("edit");
  const requestedDebtId = params.get("debtId");
  const requestedMode = params.get("mode");
  const { transactions } = useFinance();
  const editing = transactions.find((transaction) => transaction.id === editId);
  return <TransactionFormContent key={`${editId ?? "new"}-${requestedDebtId ?? "none"}-${requestedMode ?? "default"}`} editId={editId} editing={editing} requestedDebtId={requestedDebtId} requestedMode={requestedMode} />;
}

function TransactionFormContent({ editId, editing, requestedDebtId, requestedMode }: { editId: string | null; editing?: EnrichedTransaction; requestedDebtId: string | null; requestedMode: string | null }) {
  const router = useRouter();
  const { data, accounts, transactions, createTransaction, updateTransaction, payDebt, borrowDebt } = useFinance();
  const initialMode: TransactionFormMode = editing
    ? editing.type === "transfer" && editing.debtActivity === "borrow" ? "borrow" : editing.type === "transfer" && editing.debtId ? "debt_payment" : editing.type
    : requestedMode === "debt" || requestedDebtId ? "debt_payment"
    : requestedMode === "income" || requestedMode === "transfer" ? requestedMode : "expense";
  const [type, setType] = useState<TransactionFormMode>(initialMode);
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [date, setDate] = useState(editing?.date ?? today);
  const [note, setNote] = useState(editing?.note ?? "");
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? "");
  const defaultSource = accounts.find(account => account.role === "main")?.id ?? accounts.find(account => account.type === "asset" && account.subtype !== "investment")?.id ?? "";
  const [accountId, setAccountId] = useState(editing ? (editing.type === "income" ? editing.destinationAccountId ?? "" : editing.sourceAccountId ?? "") : defaultSource);
  const [fromAccountId, setFromAccountId] = useState(editing?.sourceAccountId ?? defaultSource);
  const [toAccountId, setToAccountId] = useState(editing?.destinationAccountId ?? accounts.find(account => account.role === "spending" && account.id !== defaultSource)?.id ?? accounts.find(account => account.type === "asset" && !account.isGroup && account.subtype !== "investment" && account.id !== defaultSource)?.id ?? "");
  const [investmentActivity, setInvestmentActivity] = useState<InvestmentActivity>(editing?.investmentActivity ?? "buy");
  const activeDebts = useMemo(() => data.debts.map((debt) => ({ debt, account: accounts.find((account) => account.id === debt.accountId) })).filter((item) => (item.account?.currentBalance ?? 0) > 0).sort((a, b) => (a.debt.dueDate ?? "9999-12-31").localeCompare(b.debt.dueDate ?? "9999-12-31")), [accounts, data.debts]);
  const [debtId, setDebtId] = useState(editing?.debtId ?? requestedDebtId ?? activeDebts[0]?.debt.id ?? "");
  const [borrowTarget, setBorrowTarget] = useState(editing?.debtId ?? data.debts[0]?.id ?? "new");
  const [newDebtName, setNewDebtName] = useState("");
  const [newDebtType, setNewDebtType] = useState<DebtType>("personal_loan");
  const [newDebtDueDate, setNewDebtDueDate] = useState("");
  const [newDebtMonthlyPayment, setNewDebtMonthlyPayment] = useState("");
  const [paymentResult, setPaymentResult] = useState<DebtPaymentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const assetAccounts = accounts.filter((account) => account.type === "asset" && !account.isGroup);
  const investmentAccounts = assetAccounts.filter((account) => account.subtype === "investment");
  const cashAccounts = assetAccounts.filter((account) => account.subtype !== "investment");
  const cashOptions = cashAccounts.map(account => ({ value: account.id, label: `${account.name} · ${formatIdr(account.currentBalance)}` }));
  const investmentOptions = investmentAccounts.map(account => ({ value: account.id, label: `${account.name} · ${formatIdr(account.currentBalance)}` }));
  const expenseAccounts = accounts.filter((account) => !account.isGroup && (account.type === "asset" || ["credit_card", "paylater"].includes(account.subtype)));
  const selectedDebt = activeDebts.find((item) => item.debt.id === debtId) ?? (editing?.debtId ? { debt: data.debts.find((item) => item.id === editing.debtId)!, account: accounts.find((account) => account.id === editing.destinationAccountId) } : undefined);

  // Editing replaces the old posting, so its amount is available again on the same debt.
  const savedPayment = editing?.type === "transfer" && editing.debtId === debtId ? editing.amount : undefined;
  const available = (selectedDebt?.account?.currentBalance ?? 0) + (savedPayment ?? 0);
  const payment = useDebtPaymentAmount(data, type === "debt_payment" ? debtId : "", date, available, savedPayment);
  const canPay = Boolean(selectedDebt?.debt && fromAccountId && payment.valid);

  const paymentDebts = selectedDebt?.debt && !activeDebts.some(item => item.debt.id === selectedDebt.debt.id) ? [...activeDebts, selectedDebt] : activeDebts;

  const categoryType = type === "income" ? "income" : type === "expense" ? "expense" : type === "investment" ? "investment" : null;
  const categories = useMemo(() => categoryType ? data.categories.filter((category) => category.type === categoryType && !category.isArchived) : [], [categoryType, data.categories]);
  const favoriteCategories = useMemo(() => [...categories].sort((a, b) => transactions.filter((transaction) => transaction.categoryId === b.id).length - transactions.filter((transaction) => transaction.categoryId === a.id).length), [categories, transactions]);

  function selectDebt(id: string) {
    setDebtId(id);
    payment.setOverride(null);
  }

  function switchType(next: TransactionFormMode) {
    if (next === type) return;
    setType(next); setError(null); setCategoryId("");
    if (next === "income") setAccountId(cashAccounts[0]?.id ?? "");
    if (next === "expense") setAccountId(expenseAccounts[0]?.id ?? "");
    if (next === "transfer") { setFromAccountId(cashAccounts[0]?.id ?? ""); setToAccountId(cashAccounts[1]?.id ?? ""); }
    if (next === "investment") { setInvestmentActivity("buy"); setFromAccountId(cashAccounts[0]?.id ?? ""); setToAccountId(investmentAccounts[0]?.id ?? ""); }
    if (next === "debt_payment") { setFromAccountId(cashAccounts[0]?.id ?? ""); selectDebt(activeDebts[0]?.debt.id ?? ""); }
    if (next === "borrow") { setToAccountId(cashAccounts[0]?.id ?? ""); setBorrowTarget(data.debts[0]?.id ?? "new"); }
  }

  function switchInvestmentActivity(next: InvestmentActivity) {
    setInvestmentActivity(next);
    const category = data.categories.find((item) => item.id === categoryId);
    const funding = category?.defaultFundingAccountId ?? cashAccounts[0]?.id ?? "";
    const investment = category?.defaultInvestmentAccountId ?? investmentAccounts[0]?.id ?? "";
    if (next === "buy") { setFromAccountId(funding); setToAccountId(investment); }
    else { setFromAccountId(investment); setToAccountId(funding); }
  }

  function chooseCategory(id: string) {
    setCategoryId(id);
    const category = data.categories.find((item) => item.id === id);
    if (!category) return;
    if ((type === "income" || type === "expense") && category.defaultAccountId) setAccountId(category.defaultAccountId);
    if (type === "investment") {
      const funding = category.defaultFundingAccountId ?? cashAccounts[0]?.id ?? "";
      const investment = category.defaultInvestmentAccountId ?? investmentAccounts[0]?.id ?? "";
      if (investmentActivity === "buy") { setFromAccountId(funding); setToAccountId(investment); }
      else { setFromAccountId(investment); setToAccountId(funding); }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    if (saving) { event.preventDefault(); return; }
    event.preventDefault();
    if (type === "debt_payment" && !canPay) return;
    setError(null);
    try {
      setSaving(true);
      if (type === "debt_payment") {
        const debt = data.debts.find((item) => item.id === debtId);
        if (!debt) throw new TransactionValidationError("Select the debt to pay.");
        if (editId) {
          await updateTransaction(editId, { type: "transfer", amount: payment.amount, date, note, fromAccountId, toAccountId: debt.accountId });
          setSaving(false);
          router.push("/activity");
        } else {
          setPaymentResult(await payDebt({ debtId, fromAccountId, amount: payment.amount, date, note }));
          setSaving(false);
        }
        return;
      }
      if (type === "borrow") {
        const draft = { amount: Number(amount), date, note, toAccountId, debtId: borrowTarget === "new" ? undefined : borrowTarget, newDebt: borrowTarget === "new" ? { providerName: newDebtName, type: newDebtType, openingBalance: 0, dueDate: newDebtDueDate || undefined, monthlyPayment: newDebtMonthlyPayment ? Number(newDebtMonthlyPayment) : undefined } : undefined };
        await borrowDebt(draft, editId ?? undefined);
        setSaving(false);
        router.push("/activity");
        return;
      }
      const draft: TransactionDraft = { type, amount: Number(amount), date, note, categoryId, accountId, fromAccountId, toAccountId, investmentActivity };
      if (editId) {
        await updateTransaction(editId, draft);
      } else {
        await createTransaction(draft);
        setType("expense");
        setAmount("");
        setDate(today());
        setNote("");
        setCategoryId("");
        setAccountId(expenseAccounts[0]?.id ?? "");
        setFromAccountId(cashAccounts[0]?.id ?? "");
        setToAccountId(cashAccounts[1]?.id ?? "");
      }
      setSaving(false);
      router.push("/activity");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Transaction could not be saved."); setSaving(false);
    }
  }

  if (paymentResult) return <div className="mx-auto w-full max-w-2xl px-5 py-7 lg:px-10 lg:py-10"><PaymentReceipt result={paymentResult} action={<div className="grid grid-cols-2 gap-3"><button onClick={() => { setPaymentResult(null); selectDebt(activeDebts.find(item => item.debt.id === debtId)?.debt.id ?? activeDebts[0]?.debt.id ?? ""); setDate(today()); setNote(""); }} className="h-11 rounded-xl bg-slate-100 text-sm font-extrabold text-slate-700">Pay again</button><button onClick={() => router.push("/activity")} className="h-11 rounded-xl bg-emerald-700 text-sm font-extrabold text-white">View activity</button></div>} /></div>;

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-7 lg:px-10 lg:py-10">
      <header className="flex items-center justify-between"><Link href="/activity" className="grid h-10 w-10 place-items-center rounded-2xl bg-white text-slate-600 shadow-[0_8px_20px_-14px_rgba(15,23,42,0.45)]"><ArrowLeft size={20} /></Link><div className="text-center"><p className="text-xs font-bold tracking-[0.12em] text-emerald-700">{editing ? "UPDATE RECORD" : "RECORD FINANCES"}</p><h1 className="mt-1 text-xl font-extrabold tracking-[-0.04em]">{editing ? "Edit transaction" : "Add transaction"}</h1></div><span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">{editing ? <PencilLine size={18} /> : <ReceiptText size={18} />}</span></header>
      <form onSubmit={submit} className="mt-7 space-y-6 pb-6">
        <div className="grid min-w-0 grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1.5 sm:grid-cols-6">
          {types.map((item) => <button type="button" key={item.value} onClick={() => switchType(item.value)} className={`min-h-11 rounded-xl text-[11px] font-bold transition ${type === item.value ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}>{item.label}</button>)}
        </div>
        <section className="rounded-[1.7rem] bg-white p-6 text-center shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]">
          <label htmlFor="amount" className="text-xs font-bold tracking-[0.12em] text-slate-400">AMOUNT</label>
          <div className="mt-2 flex min-w-0 items-center justify-center"><span className="mr-2 shrink-0 text-xl font-bold text-slate-400">Rp</span><RupiahInput id="amount" value={type === "debt_payment" ? payment.value : amount} onChange={type === "debt_payment" ? payment.setOverride : setAmount} className="w-full min-w-0 max-w-52 bg-transparent text-center text-4xl font-extrabold tracking-[-0.06em] text-slate-950 outline-none placeholder:text-slate-200" /></div>
        </section>

        {categoryType && <section className="rounded-[1.7rem] bg-white p-5 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]"><div className="flex items-center justify-between"><h2 className="font-extrabold tracking-[-0.03em]">Category</h2><span className="text-xs font-bold text-emerald-700">Favorites first</span></div><div className="mt-4 grid grid-cols-4 gap-2.5">{favoriteCategories.map((category) => <button type="button" key={category.id} onClick={() => chooseCategory(category.id)} className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border text-[10px] font-bold transition ${categoryId === category.id ? "border-emerald-500 bg-emerald-50 text-emerald-800" : "border-slate-100 bg-slate-50 text-slate-600"}`}><AppIcon name={category.icon} color={category.color} size="sm" /><span className="line-clamp-1 max-w-full px-1">{category.name}</span></button>)}</div></section>}

        {(type === "income" || type === "expense") && <FormSelect label={type === "income" ? "Deposit account" : "Payment source"} value={accountId} onChange={setAccountId} options={(type === "income" ? assetAccounts : expenseAccounts).map((account) => ({ value: account.id, label: `${account.name} · ${formatIdr(account.currentBalance)}` }))} />}

        {type === "transfer" && <AccountPair
          source={<FormSelect inline label="From account" value={fromAccountId} onChange={id => {
            setFromAccountId(id);
            if (id === toAccountId) setToAccountId("");
          }} options={cashOptions} />}
          destination={<FormSelect inline label="To account" value={toAccountId} onChange={setToAccountId} options={cashOptions} excludedValue={fromAccountId} placeholder="Select destination account" />}
        />}

        {type === "investment" && <section className="space-y-4">
          <div className="rounded-2xl bg-slate-100 p-1.5"><div className="grid grid-cols-3 gap-1.5">{(["buy", "sell", "redemption"] as InvestmentActivity[]).map((item) => <button type="button" key={item} onClick={() => switchInvestmentActivity(item)} className={`h-9 rounded-xl text-xs font-bold capitalize ${investmentActivity === item ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500"}`}>{item === "buy" ? "Buy" : item === "sell" ? "Sell" : "Redemption"}</button>)}</div></div>
          <AccountPair
            source={<FormSelect inline label={investmentActivity === "buy" ? "Funding account" : "From investment"} value={fromAccountId} onChange={setFromAccountId} options={investmentActivity === "buy" ? cashOptions : investmentOptions} />}
            destination={<FormSelect inline label={investmentActivity === "buy" ? "Investment account" : "Deposit account"} value={toAccountId} onChange={setToAccountId} options={investmentActivity === "buy" ? investmentOptions : cashOptions} />}
          />
        </section>}

        {type === "debt_payment" && (paymentDebts.length ? <AccountPair
          source={<FormSelect inline label="From account" value={fromAccountId} onChange={setFromAccountId} options={cashOptions} />}
          destination={<FormSelect inline label="Debt to pay" value={debtId} onChange={selectDebt} options={paymentDebts.map(item => ({ value: item.debt.id, label: `${item.debt.providerName} · ${formatIdr(item.account?.currentBalance ?? 0)}` }))} />}
        /> : <div className="rounded-[1.7rem] bg-white p-6 text-center"><p className="font-extrabold">No active debt.</p><p className="mt-1 text-sm text-slate-500">Add a debt before recording a payment.</p><Link href="/debts" className="mt-4 inline-flex rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white">Open Debt</Link></div>)}

        {type === "borrow" && <section className="space-y-4 rounded-[1.7rem] bg-white p-5 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]">
          <p className="text-sm leading-6 text-slate-500">Borrowing raises the selected debt and the receiving account. It is not counted as income.</p>
          <FormSelect label="Debt" value={borrowTarget} onChange={setBorrowTarget} options={[...data.debts.map(debt => ({ value: debt.id, label: `${debt.providerName} · ${formatIdr(accounts.find(account => account.id === debt.accountId)?.currentBalance ?? 0)}` })), { value: "new", label: "Create new debt" }]} />
          {borrowTarget === "new" && <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-extrabold">Debt name<input required value={newDebtName} onChange={event => setNewDebtName(event.target.value)} placeholder="Example: Loan from Rafi" className="mt-2 h-12 w-full rounded-2xl border border-slate-200 px-3 text-base font-medium outline-none focus:border-emerald-500" /></label><FormSelect label="Debt type" value={newDebtType} onChange={value => setNewDebtType(value as DebtType)} options={debtTypes.map(value => ({ value, label: value.replaceAll("_", " ").replace(/\b\w/g, character => character.toUpperCase()) }))} /><label className="block text-sm font-extrabold">Next payment <span className="font-medium text-slate-400">(optional)</span><input type="date" value={newDebtDueDate} onChange={event => setNewDebtDueDate(event.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-slate-200 px-3 text-base font-medium outline-none focus:border-emerald-500" /></label><label className="block text-sm font-extrabold">Monthly payment <span className="font-medium text-slate-400">(optional)</span><RupiahInput value={newDebtMonthlyPayment} onChange={setNewDebtMonthlyPayment} className="mt-2 h-12 w-full rounded-2xl border border-slate-200 px-3 text-base font-medium outline-none focus:border-emerald-500" /></label></div>}
          <FormSelect label="Deposit account" value={toAccountId} onChange={setToAccountId} options={cashOptions} />
          {borrowTarget !== "new" && data.debtScheduleReviewIds?.includes(borrowTarget) && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">This debt payment plan needs review after a previous borrowing.</p>}
        </section>}

        <section className="space-y-4 rounded-[1.7rem] bg-white p-5 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]"><label className="block text-sm font-extrabold">Date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-slate-200 px-3 text-sm font-medium outline-none focus:border-emerald-500" /></label><label className="block text-sm font-extrabold">Description <span className="font-medium text-slate-400">(optional)</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder={type === "expense" ? "Example: Nasi goreng + iced tea, lunch at Warung Bu Sari" : type === "income" ? "Example: November salary or freelance project payment" : type === "debt_payment" ? "Example: November loan installment" : type === "investment" ? "Example: Monthly mutual fund purchase" : "Example: Weekly spending allowance"} rows={3} className="mt-2 w-full resize-y rounded-2xl border border-slate-200 px-3 py-3 text-base font-medium outline-none placeholder:text-slate-400 focus:border-emerald-500" /><span className="mt-2 block text-xs font-normal leading-5 text-slate-500">Describe what you bought or what this transaction was for. This appears in your transaction history.</span></label></section>
        {error && <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">{error}</p>}
        <button type="submit" disabled={saving || (type === "debt_payment" && !canPay)} className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 text-base font-extrabold text-white shadow-[0_14px_24px_-14px_rgba(4,120,87,0.85)] transition hover:bg-emerald-800 disabled:opacity-70">{saving ? <LoaderCircle className="animate-spin" size={20} /> : <>{editing ? "Save changes" : type === "debt_payment" ? "Pay Debt" : type === "borrow" ? "Record borrowing" : "Add transaction"}<ArrowRight size={19} /></>}</button>
      </form>
    </div>
  );
}

function AccountPair({ source, destination }: { source: ReactNode; destination: ReactNode }) {
  return <section className="grid min-w-0 gap-2 rounded-[1.7rem] bg-white p-5 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
    {source}
    <ArrowRight size={18} aria-hidden="true" className="ml-3 rotate-90 text-emerald-600 sm:mb-4 sm:ml-0 sm:rotate-0" />
    {destination}
  </section>;
}

function FormSelect({ label, value, onChange, options, inline = false, excludedValue, placeholder }: { inline?: boolean; excludedValue?: string; placeholder?: string; label: string; value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }> }) {
  return <label className={`block min-w-0 text-sm font-extrabold ${inline ? "" : "rounded-[1.7rem] bg-white p-5 shadow-[0_14px_35px_-28px_rgba(15,23,42,0.35)]"}`}>{label}<span className="relative mt-3 block"><select required={Boolean(placeholder)} value={value} onChange={(event) => onChange(event.target.value)} className="h-12 w-full appearance-none rounded-2xl border border-slate-200 bg-white px-3 pr-10 text-sm font-bold text-slate-700 outline-none focus:border-emerald-500">{placeholder && <option disabled value="">{placeholder}</option>}{options.map((option) => <option key={option.value} disabled={option.value === excludedValue} value={option.value}>{option.label}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3 text-slate-400" size={19} /></span></label>;
}
