// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { TransactionForm } from "@/components/transactions/transaction-form";

export const metadata = { title: "Add transaction" };
export default function AddTransactionPage() { return <TransactionForm />; }
