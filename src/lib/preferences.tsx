"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { defaultPreferences } from "@/lib/preferences-data";
import type { AppLocale, ThemePreference, UserPreferences } from "@/lib/preferences-data";

export type { AppLocale, ThemePreference, UserPreferences } from "@/lib/preferences-data";
const exactIndonesian: Record<string, string> = {
  "Still planned this cycle": "Sisa rencana bayar siklus ini",
  "Plan recurring bills and debt payments for each pay cycle. Each year has its own salary and bills.": "Atur tagihan rutin dan pembayaran utang per siklus gaji. Setiap tahun memiliki target gaji dan daftar kebutuhan sendiri.",
  "Set the salary and recurring bills for this year.": "Atur target gaji dan tagihan rutin untuk tahun ini.",
  "This template applies only to the selected year.": "Pengaturan ini berlaku untuk tahun yang dipilih.",
  "Debt payments show the amount paid and the amount still planned.": "Rincian pembayaran utang memisahkan nominal yang sudah dibayar dan yang masih direncanakan.",
  "Schedule or balance changed. Reopen the schedule to review it.": "Jadwal atau saldo sudah berubah. Buka kembali jadwal untuk melihat data terbaru.",
  "Your template repeats every pay cycle.": "Templat Anda berulang setiap siklus gajian.",
  "Set your expected salary and recurring bills once. Your template repeats every pay cycle.": "Atur perkiraan gaji dan tagihan rutin sekali. Templat Anda berulang setiap siklus gajian.",
  "Choose an earlier start between the adjacent cycle starts.": "Pilih tanggal yang lebih awal dan berada di antara awal kedua siklus di sebelahnya.",
  "Adjustments require a pay cycle.": "Penyesuaian tanggal memerlukan mode siklus gajian.",
  "Home": "Beranda", "Activity": "Aktivitas", "Add": "Tambah", "Accounts": "Akun", "Debt": "Utang", "Insights": "Wawasan", "Exit Plan": "Rencana Keluar", "Settings": "Pengaturan",
  "Profile": "Profil", "Finance": "Keuangan", "Financial Cycle": "Siklus Keuangan", "Categories & Mapping": "Kategori & Pemetaan", "Sign Out": "Keluar", "Back to Insights": "Kembali ke Wawasan",
  "Light": "Terang", "Dark": "Gelap", "System": "Sistem", "Theme": "Tema", "Language": "Bahasa", "Appearance": "Tampilan",
  "Save": "Simpan", "Cancel": "Batal", "Close": "Tutup", "Edit": "Ubah", "Delete": "Hapus", "Restore": "Pulihkan", "Add account": "Tambah akun", "Add debt": "Tambah utang", "Add asset": "Tambah aset", "Add transaction": "Tambah transaksi",
  "Income": "Pemasukan", "Expense": "Pengeluaran", "Transfer": "Transfer", "Investment": "Investasi", "Pay Debt": "Bayar Utang", "Debt payment": "Pembayaran utang",
  "Total assets": "Total aset", "Net worth": "Kekayaan bersih", "Liabilities": "Kewajiban", "Outstanding": "Sisa utang", "OUTSTANDING": "SISA UTANG", "Total outstanding": "Total sisa utang", "TOTAL OUTSTANDING": "TOTAL SISA UTANG", "Next payment": "Pembayaran berikutnya", "Monthly payment": "Cicilan bulanan", "Paid off": "Lunas", "No schedule set": "Belum ada jadwal",
  "Recent transactions": "Transaksi terbaru", "All categories": "Semua kategori", "No active debt.": "Tidak ada utang aktif.", "No debt yet": "Belum ada utang", "No related activity yet.": "Belum ada aktivitas terkait.",
  "Display name": "Nama tampilan", "Email": "Email", "Current password": "Kata sandi saat ini", "New password": "Kata sandi baru", "Confirm new password": "Konfirmasi kata sandi baru", "Change password": "Ubah kata sandi", "Save profile": "Simpan profil", "Profile updated.": "Profil diperbarui.", "Password updated.": "Kata sandi diperbarui.",
  "Asset accounts": "Akun aset", "Financial Accounts": "Akun Keuangan", "Money and investments you own.": "Uang dan investasi yang Anda miliki.", "Manage debt": "Kelola utang", "Manage categories": "Kelola kategori", "Personal assets": "Aset pribadi", "Cash flow summary": "Ringkasan arus kas", "Asset position": "Posisi aset",
  "Calendar month": "Bulan kalender", "Pay cycle": "Siklus gajian", "Payday": "Tanggal gajian", "Cycle mode": "Mode siklus", "Save cycle": "Simpan siklus", "Type": "Tipe", "Name": "Nama", "Amount": "Nominal", "Date": "Tanggal", "Description (optional)": "Keterangan (opsional)",
  "Source account": "Akun sumber", "Destination account": "Akun tujuan", "From account": "Dari akun", "To account": "Ke akun", "Category": "Kategori", "Notes (optional)": "Catatan (opsional)",
  "A clearer month": "Bulan yang lebih jelas", "Know where your money goes.": "Ketahui ke mana uang Anda pergi.", "See your income, total spending, and what remains this period—all in one place.": "Lihat pemasukan, total pengeluaran, dan sisa periode ini—dalam satu tempat.",
  "Make it your own": "Sesuaikan dengan Anda", "Your accounts. Your everyday life.": "Akun Anda. Kehidupan sehari-hari Anda.", "Record transactions, choose your categories, and keep debt payments connected to the right accounts.": "Catat transaksi, pilih kategori, dan hubungkan pembayaran utang ke akun yang tepat.",
  "See the bigger picture": "Lihat gambaran besar", "Understand more. Decide better.": "Pahami lebih banyak. Putuskan lebih baik.", "Explore your income, expenses, debt, and net worth with reports for the period you choose.": "Tinjau pemasukan, pengeluaran, utang, dan kekayaan bersih melalui laporan periode pilihan Anda.",
  "Next": "Lanjut", "Get Started": "Mulai", "I already have an account": "Saya sudah punya akun", "Your monthly overview": "Ringkasan bulanan Anda", "Total spending": "Total pengeluaran", "Remaining": "Sisa", "Transactions": "Transaksi", "Categories": "Kategori", "Your financial picture": "Gambaran keuangan Anda", "Insights that grow with your records": "Wawasan yang berkembang bersama catatan Anda",
  "Personal Assets": "Aset Pribadi", "Help": "Bantuan", "Replay quick tour": "Ulangi tur singkat", "See the key FinTrack areas again.": "Lihat kembali area utama FinTrack.", "active assets · net worth and exit plan": "aset aktif · kekayaan bersih dan rencana keluar",
  "Personal assets are not spending accounts": "Aset pribadi bukan akun pengeluaran", "Track a vehicle, gadget, or other property here for Net Worth and Exit Plan. They cannot be used to pay for transactions.": "Catat kendaraan, gawai, atau properti lain di sini untuk Kekayaan Bersih dan Rencana Keluar. Aset ini tidak dapat dipakai membayar transaksi.", "Keep debt separate from expenses": "Pisahkan utang dari pengeluaran", "Create one bill or loan per provider. Pay it from an asset account so both the account balance and outstanding debt decrease together.": "Buat satu tagihan atau pinjaman per penyedia. Bayar dari akun aset agar saldo akun dan sisa utang berkurang bersamaan.", "Choose the period that answers your question": "Pilih periode sesuai kebutuhan", "Use All time for your overall position, or select a month to compare that month’s income and spending.": "Gunakan Semua waktu untuk posisi keseluruhan, atau pilih bulan untuk membandingkan pemasukan dan pengeluarannya.", "Got it": "Mengerti",
  "Financial cycle": "Siklus keuangan", "Your accounts": "Akun Anda", "Categories & mapping": "Kategori & pemetaan", "Ready to begin": "Siap memulai", "Step 1 of 5": "Langkah 1 dari 5", "Step 2 of 5": "Langkah 2 dari 5", "Step 3 of 5": "Langkah 3 dari 5", "Step 4 of 5": "Langkah 4 dari 5", "Step 5 of 5": "Langkah 5 dari 5", "Skip for now": "Lewati dulu", "Finish setup": "Selesaikan pengaturan", "Your workspace is ready.": "Ruang kerja Anda siap.", "Your setup is saved to your account. A quick tour will show you the key FinTrack areas next.": "Pengaturan Anda tersimpan di akun. Tur singkat akan menampilkan area utama FinTrack berikutnya.",
  "FinTrack quick tour": "Tur singkat FinTrack", "Start quick tour": "Mulai tur singkat", "Explore on my own": "Jelajahi sendiri", "Take a short tour of the four areas that help you record and understand your money.": "Ikuti tur singkat empat area yang membantu Anda mencatat dan memahami uang Anda.", "See income, total spending, and what remains in the current period.": "Lihat pemasukan, total pengeluaran, dan sisa pada periode saat ini.", "Record money in seconds": "Catat uang dalam hitungan detik", "Use these quick actions to add income, expenses, transfers, and debt payments.": "Gunakan aksi cepat ini untuk menambah pemasukan, pengeluaran, transfer, dan pembayaran utang.", "Explore when you need it": "Jelajahi saat dibutuhkan", "Activity keeps history, Debt manages bills, Accounts shows balances, and Insights shows the bigger picture.": "Aktivitas menyimpan riwayat, Utang mengelola tagihan, Akun menampilkan saldo, dan Wawasan memperlihatkan gambaran besar.", "Make FinTrack yours": "Sesuaikan FinTrack untuk Anda", "Open Settings to adjust your cycle, accounts, category mapping, appearance, and personal assets.": "Buka Pengaturan untuk menyesuaikan siklus, akun, pemetaan kategori, tampilan, dan aset pribadi.", "Back": "Kembali", "Finish": "Selesai",
  "Create account": "Buat akun", "Sign in to FinTrack": "Masuk ke FinTrack", "Already have an account?": "Sudah punya akun?", "Don't have an account?": "Belum punya akun?", "Sign in": "Masuk", "Sign up": "Daftar", "Password": "Kata sandi", "Confirm password": "Konfirmasi kata sandi", "Your name": "Nama Anda", "Enter your password": "Masukkan kata sandi", "Repeat your password": "Ulangi kata sandi", "Your financial data is saved privately to your account.": "Data keuangan Anda tersimpan privat di akun Anda.",
  "Search transactions": "Cari transaksi", "All": "Semua", "No transactions found.": "Tidak ada transaksi ditemukan.", "Try changing the filter or search term.": "Coba ubah filter atau kata pencarian.", "Delete transaction?": "Hapus transaksi?", "Delete account?": "Hapus akun?", "Delete debt?": "Hapus utang?", "Saving changes…": "Menyimpan perubahan…",
  "Overview": "Ringkasan", "Cash Flow": "Arus Kas", "Assets": "Aset", "Financial report": "Laporan keuangan", "All time": "Semua waktu", "Total Net Worth": "Total kekayaan bersih", "Liquid assets": "Aset likuid", "Non-liquid assets": "Aset tidak likuid", "Debt outstanding": "Sisa utang", "Period net change": "Perubahan bersih periode", "Income vs Spending": "Pemasukan vs Pengeluaran", "Expenses, debt payments, and investment purchases are included in spending.": "Pengeluaran, pembayaran utang, dan pembelian investasi termasuk dalam total pengeluaran.", "Debt payments": "Pembayaran utang", "Investment purchases": "Pembelian investasi", "Expenses by category": "Pengeluaran per kategori", "Recorded expense transactions only.": "Hanya transaksi pengeluaran tercatat.", "No expenses in this period.": "Tidak ada pengeluaran pada periode ini.", "Physical asset value": "Nilai aset fisik", "Keep asset values current": "Perbarui nilai aset", "Open Personal Assets": "Buka Aset Pribadi", "Payment this period": "Pembayaran pada periode ini", "Only actual debt payments are included.": "Hanya pembayaran utang aktual yang dihitung.",
  "Financial Plan": "Rencana Keuangan", "Edit plan": "Ubah rencana", "Plan horizon": "Periode rencana", "Expected income": "Target pemasukan", "Expected income per cycle": "Target pemasukan per siklus", "Recurring bills": "Tagihan rutin", "Plan breakdown": "Rincian rencana", "Total outgoing": "Total pengeluaran", "Remaining salary": "Sisa gaji", "Adjust cycle": "Sesuaikan siklus", "Create Financial Plan": "Buat Rencana Keuangan", "Build your Financial Plan": "Buat Rencana Keuangan Anda", "Save plan": "Simpan rencana", "Planned bill": "Tagihan rencana", "Cycle override": "Penyesuaian siklus", "Actual transaction": "Transaksi aktual", "Set a pay cycle first": "Atur siklus gajian terlebih dahulu", "Set Financial Cycle": "Atur Siklus Keuangan", "Manage debt payment plan": "Kelola rencana pembayaran utang", "Forecast salary, bills, and debt payments.": "Proyeksikan gaji, tagihan, dan pembayaran utang.",
  "Good morning,": "Selamat pagi,", "Quick actions": "Aksi cepat", "Next debt payment": "Pembayaran utang berikutnya", "View all": "Lihat semua", "Manage your accounts, opening balances, and appearance.": "Kelola akun, saldo awal, dan tampilannya.", "Choose how transactions are grouped and which accounts they use.": "Atur pengelompokan transaksi dan akun yang dipakainya.", "Make FinTrack work your way.": "Atur FinTrack sesuai kebutuhan Anda.", "Your name, contact details, and password.": "Nama, detail kontak, dan kata sandi Anda.", "Your name and contact details.": "Nama dan detail kontak Anda.",
  "Select destination account": "Pilih akun tujuan",
  "Funding account": "Akun sumber dana", "From investment": "Dari akun investasi", "Investment account": "Akun investasi",
  "Deposit account": "Akun penerima", "Debt to pay": "Utang yang dibayar", "Buy": "Beli", "Sell": "Jual", "Redemption": "Pencairan",
  "Add a debt before recording a payment.": "Tambahkan utang terlebih dahulu untuk mencatat pembayaran.", "Open Debt": "Buka Utang",
  "Today's expenses": "Pengeluaran hari ini",
  "Monthly overview": "Ringkasan bulanan", "Income & spending": "Pemasukan & pengeluaran", "Remaining this period": "Sisa periode ini", "Savings allocation": "Alokasi tabungan", "Transferred into Savings accounts": "Ditransfer ke akun tabungan", "Withdrawn from Savings accounts": "Ditarik dari akun tabungan", "No net Savings transfer": "Tidak ada transfer tabungan bersih", "Remaining after allocation": "Sisa setelah alokasi", "No expense recorded in this period.": "Belum ada pengeluaran pada periode ini.", "Add expense": "Tambah pengeluaran", "No active debt payments.": "Tidak ada pembayaran utang aktif.", "No transactions yet.": "Belum ada transaksi.",
  "Expenses": "Pengeluaran", "Total expenses this cycle": "Total pengeluaran siklus ini", "Expenses are automatically grouped by transaction category.": "Pengeluaran otomatis dikelompokkan berdasarkan kategori transaksi.", "Total expenses": "Total pengeluaran", "Spending Account balance": "Saldo Spending Account", "Not available": "Belum tersedia", "Each category shows the actual amount recorded in this pay cycle.": "Setiap kategori menampilkan nominal aktual pada siklus gajian ini.", "No expenses in this cycle yet. Add an expense from the transaction menu to see it here.": "Belum ada pengeluaran di siklus ini. Tambahkan pengeluaran dari menu transaksi untuk melihatnya di sini.",
  "Vehicle": "Kendaraan", "Gadget": "Gawai", "Other": "Lainnya", "Active asset value": "Nilai aset aktif", "Potential liquidation": "Potensi likuidasi", "Active assets": "Aset aktif", "Included in your current Net Worth.": "Termasuk dalam kekayaan bersih saat ini.", "No longer owned": "Tidak lagi dimiliki", "Market value": "Nilai pasar", "Liquidation estimate": "Estimasi likuidasi", "Eligible for liquidation": "Layak untuk dilikuidasi", "No personal assets yet": "Belum ada aset pribadi", "Add a vehicle, gadget, or another item you own.": "Tambahkan kendaraan, gawai, atau barang lain yang Anda miliki.",
  "Plan setup": "Pengaturan rencana", "Save Exit Plan": "Simpan Rencana Keluar", "Current account funds": "Dana akun saat ini", "Additional funds": "Dana tambahan", "Monthly comparison": "Perbandingan bulanan", "Continue working": "Tetap bekerja", "Deficit": "Defisit", "Covered": "Tertutup", "Potential liquidation coverage": "Potensi cakupan likuidasi",
  "Savings target": "Target tabungan", "Adjusted": "Disesuaikan", "Default": "Default", "Edit savings target": "Ubah target tabungan", "Save target": "Simpan target", "Use default target": "Gunakan target default", "Savings target for this cycle": "Target tabungan untuk siklus ini", "Default target:": "Target default:", "Enter Rp0 to project no new savings in this cycle.": "Masukkan Rp0 untuk memproyeksikan tidak ada tabungan baru pada siklus ini.", "This is a manual what-if target. It changes only this Exit scenario and later projections; real Savings transfers do not change it automatically.": "Ini adalah target proyeksi manual. Nilainya hanya mengubah scenario Exit Plan ini dan proyeksi setelahnya; transfer tabungan nyata tidak mengubahnya secara otomatis.", "Expected saving is the default for every Exit scenario. You can adjust it per cycle without changing this default. A real Salary transaction replaces the expected salary for that one cycle.": "Target tabungan menjadi nilai default untuk setiap scenario Exit Plan. Anda dapat menyesuaikannya per siklus tanpa mengubah default. Transaksi Salary nyata menggantikan target gaji hanya pada siklus tersebut.",
};
const attributeIndonesian: Record<string, string> = { "Settings": "Pengaturan", "Sign out": "Keluar", "Close dialog": "Tutup dialog", "Notifications": "Notifikasi", "Previous cycle": "Siklus sebelumnya", "Next cycle": "Siklus berikutnya" };
const exactEnglish = Object.fromEntries(Object.entries(exactIndonesian).map(([english, indonesian]) => [indonesian, english]));
const attributeEnglish = Object.fromEntries(Object.entries(attributeIndonesian).map(([english, indonesian]) => [indonesian, english]));

function getResolvedTheme(theme: ThemePreference) {
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyDocumentPreferences(preferences: UserPreferences) {
  const resolved = getResolvedTheme(preferences.theme);
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.dataset.theme = resolved;
  document.documentElement.lang = preferences.locale;
  writeCookie(preferences);
}

function writeCookie(preferences: UserPreferences) {
  document.cookie = `fintrack-ui=${encodeURIComponent(JSON.stringify(preferences))}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
}

function replaceText(value: string, locale: AppLocale) {
  const direct = (locale === "id" ? exactIndonesian : exactEnglish)[value.trim()];
  if (!direct) return value;
  const leading = value.match(/^\s*/)?.[0] ?? "";
  const trailing = value.match(/\s*$/)?.[0] ?? "";
  return `${leading}${direct}${trailing}`;
}

function localizeDocument(locale: AppLocale) {
  document.documentElement.lang = locale === "id" ? "id" : "en";
  document.title = locale === "id" ? "FinTrack — Keuangan pribadi, lebih jelas" : "FinTrack — Personal finance, made clear";
  const apply = (root: Node) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      if (node.parentElement?.closest("script,style")) continue;
      const translated = replaceText(node.nodeValue ?? "", locale);
      if (translated !== node.nodeValue) node.nodeValue = translated;
    }
    if (!(root instanceof Element)) return;
    for (const element of [root, ...root.querySelectorAll("[aria-label],[placeholder],[title]")]) {
      for (const attribute of ["aria-label", "placeholder", "title"]) {
        const current = element.getAttribute(attribute);
        const translated = (locale === "id" ? attributeIndonesian : attributeEnglish)[current ?? ""];
        if (translated) element.setAttribute(attribute, translated);
      }
    }
  };
  apply(document.body);
  return apply;
}

type PreferenceValue = UserPreferences & { resolvedTheme: "light" | "dark"; setPreferences: (patch: Partial<UserPreferences>) => Promise<void> };
const PreferenceContext = createContext<PreferenceValue | null>(null);

export function PreferencesProvider({ children, initialPreferences = defaultPreferences }: { children: React.ReactNode; initialPreferences?: UserPreferences }) {
  const { user, updatePreferences } = useAuth();
  const [pendingPreferences, setPendingPreferences] = useState<UserPreferences | null>(null);
  const [systemDark, setSystemDark] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const preferences = useMemo<UserPreferences>(() => pendingPreferences ?? (user ? { theme: user.theme, locale: user.locale } : initialPreferences), [initialPreferences, pendingPreferences, user]);
  const resolvedTheme = preferences.theme === "system" ? (systemDark ? "dark" : "light") : preferences.theme;
  useEffect(() => {
    const apply = () => {
      applyDocumentPreferences(preferences);
    };
    apply();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => { setSystemDark(media.matches); apply(); };
    // Mobile Safari may restore a page from its back-forward cache without
    // rerunning component initialization. Re-apply the preference on resume.
    const onResume = () => apply();
    media.addEventListener("change", onChange);
    window.addEventListener("pageshow", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => { media.removeEventListener("change", onChange); window.removeEventListener("pageshow", onResume); document.removeEventListener("visibilitychange", onResume); };
  }, [preferences]);
  useEffect(() => {
    const apply = localizeDocument(preferences.locale);
    const observer = new MutationObserver((records) => records.forEach((record) => {
      record.addedNodes.forEach((node) => apply(node));
      if (record.type === "characterData" && record.target.parentNode) apply(record.target.parentNode);
    }));
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [preferences.locale]);

  const setPreferences = useCallback(async (patch: Partial<UserPreferences>) => {
    const next = { ...preferences, ...patch };
    applyDocumentPreferences(next);
    setPendingPreferences(next);
    try { await updatePreferences(next); setPendingPreferences(null); }
    catch (error) { applyDocumentPreferences(preferences); setPendingPreferences(null); throw error; }
  }, [preferences, updatePreferences]);
  const value = useMemo(() => ({ ...preferences, resolvedTheme, setPreferences }), [preferences, resolvedTheme, setPreferences]);
  return <PreferenceContext.Provider value={value}>{children}</PreferenceContext.Provider>;
}

export function usePreferences() {
  const value = useContext(PreferenceContext);
  if (!value) throw new Error("usePreferences must be used inside PreferencesProvider.");
  return value;
}
