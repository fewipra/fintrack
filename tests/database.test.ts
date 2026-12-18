import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import type { FinanceData } from "../src/lib/finance/types";
import { getFinancialPeriod, getFinancialPlanCycleSummaries, getContractExitProjection, getPeriodSummary, getSuggestedDebtPayment, regularCycleStart, shiftCycleMonth } from "../src/lib/finance/calculations";
import { SupabaseFinanceRepository } from "../src/lib/finance/supabase-repository";

test("PostgreSQL migration: sessions, RLS, atomic ledger and onboarding", async (t) => {
  const db = new PGlite();
  await db.exec([
    "create role anon; create role authenticated;",
    "create schema auth; grant usage on schema auth to authenticated;",
    "create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');",
    "create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz default now());",
    "create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;",
    "create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub','')::uuid $$;",
  ].join("\n"));
  const migrationDirectory = new URL("../supabase/migrations/", import.meta.url);
  const user = randomUUID(), session = randomUUID(), other = randomUUID(), otherSession = randomUUID();
  await db.query("insert into auth.users(id,email) values($1,'one@fintrack.dev'),($2,'two@fintrack.dev')", [user,other]);
  await db.query("insert into auth.sessions(id,user_id) values($1,$2),($3,$4)",[session,user,otherSession,other]);
  const login = async (id = user, sid = session) => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,session_id:sid})]);
    await db.exec("set role authenticated");
  };
  const workspace = async () => (await db.query<{data: FinanceData}>("select public.get_finance_data() data")).rows[0].data;
  const mutate = async (action: string, draft: unknown = {}, id: string | null = null, request: string = randomUUID()) =>
    (await db.query<{value: {result: {id: string}; data: FinanceData}}>("select public.fintrack_mutate($1,$2,$3,$4) value",[action,id,JSON.stringify(draft),request])).rows[0].value;
  const mutateAssets = async (action: string, draft: unknown = {}, id: string | null = null, request: string = randomUUID()) =>
    (await db.query<{value: {result: {id: string}; data: FinanceData}}>("select public.fintrack_assets_mutate($1,$2,$3,$4) value",[action,id,JSON.stringify(draft),request])).rows[0].value;
  const mutateFinancialPlan = async (action: string, draft: unknown = {}, id: string | null = null, request: string = randomUUID()) =>
    (await db.query<{value: {result: {id: string}; data: FinanceData}}>("select public.fintrack_financial_plan_mutate($1,$2,$3,$4) value",[action,id,JSON.stringify(draft),request])).rows[0].value;
  const mutateBorrow = async (action: string, draft: unknown = {}, id: string | null = null, request: string = randomUUID()) =>
    (await db.query<{value: {result: {id: string}; data: FinanceData}}>("select public.fintrack_borrow_mutate($1,$2,$3,$4) value",[action,id,JSON.stringify(draft),request])).rows[0].value;
  const mutateContractExit = async (action: string, draft: unknown = {}, id: string | null = null, request: string = randomUUID()) =>
    (await db.query<{value: {result: {id: string}; data: FinanceData}}>("select public.fintrack_contract_exit_mutate($1,$2,$3,$4) value",[action,id,JSON.stringify(draft),request])).rows[0].value;
  const legacyUser = randomUUID(), legacySession = randomUUID();
  const annualMigration = "202611280001_annual_plans_debt_schedule.sql";
  for (const migration of (await readdir(migrationDirectory)).filter(file => file.endsWith(".sql")).sort()) {
    const sql = await readFile(new URL(migration, migrationDirectory), "utf8");
    if (migration === annualMigration) {
      await db.query("insert into auth.users(id,email) values($1,'legacy@fintrack.dev')", [legacyUser]);
      await db.query("insert into auth.sessions(id,user_id) values($1,$2)", [legacySession, legacyUser]);
      await login(legacyUser, legacySession);
      await db.query("select public.bootstrap_fintrack('Asia/Makassar')");
      await mutate("updateFinanceSettings", { cycleMode:"pay_cycle", payday:1 });
      const category = (await workspace()).categories.find(c => c.type === "income")!;
      const saved = await mutateFinancialPlan("saveFinancialPlan", { startCycleDate:"2027-01-01", endCycleDate:"2027-12-01", expectedIncome:8_000_000, incomeCategoryId:category.id, items:[{name:"Rent",amount:400_000}] });
      await mutateFinancialPlan("setFinancialPlanCycleOverride", { cycleStartDate:"2027-12-31", expectedIncome:9_000_000, itemOverrides:[{itemId:saved.data.financialPlan!.items[0].id,amount:500_000,isExcluded:false}] });
      await mutateFinancialPlan("setFinancialPlanCycleOverride", { cycleStartDate:"2028-03-01", itemOverrides:[{itemId:saved.data.financialPlan!.items[0].id,amount:650_000,isExcluded:false}] });
      await db.exec("reset role");
      await t.test("resume after helpers, annual keys and the destination year were already committed", async () => {
        const mappingStart = sql.indexOf("with destination_items as (");
        assert.ok(mappingStart > 0);
        await db.exec(sql.slice(0, mappingStart) + "commit;");
        const existingYears = await db.query("select plan_year from public.financial_plans where user_id=$1 order by plan_year",[legacyUser]);
        assert.deepEqual(existingYears.rows,[{plan_year:2027},{plan_year:2028}]);
        await db.exec(sql);
      });
    } else {
      await db.exec(sql);
    }
  }
  await t.test("migrates a populated single template and its explicit January override across the year boundary", async () => {
    await login(legacyUser, legacySession);
    const legacy = await workspace();
    assert.deepEqual(legacy.financialPlans?.map(plan => [plan.year,plan.expectedIncome]), [[2027,8_000_000],[2028,0]]);
    const [jan,feb,mar] = getFinancialPlanCycleSummaries(legacy,2028);
    assert.equal(jan.storageKey,"2027-12-31");
    assert.equal(jan.expectedIncome,9_000_000);
    assert.deepEqual(jan.bills.map(b => [b.item.name,b.amount]), [["Rent",500_000]]);
    assert.equal(feb.bills.length,0);
    assert.equal(feb.expectedIncome,0);
    assert.equal(mar.billTotal,650_000);
    assert.equal(jan.bills[0].item.id,mar.bills[0].item.id);
    assert.equal(legacy.financialPlans?.find(plan => plan.year === 2028)?.items.length,1);
    assert.equal(getFinancialPlanCycleSummaries(legacy,2027)[0].billTotal,400_000);
    assert.equal(legacy.transactions.length,0);
    await login();
    assert.equal((await db.query("select * from public.financial_plans")).rows.length,0);
  });
  await login();
  await db.query("select public.bootstrap_fintrack('Asia/Makassar')");
  let data = await workspace();
  const main = data.accounts.find(a=>a.role==="main")!;
  const spending = data.accounts.find(a=>a.role==="spending")!;
  const cash = data.accounts.find(a=>a.role==="cash")!;
  const investment = data.accounts.find(a=>a.role==="investment")!;
  const salary = data.categories.find(c=>c.type==="income")!;
  const food = data.categories.find(c=>c.name==="Food & Drink")!;
  const fund = data.categories.find(c=>c.type==="investment")!;
  const date = "2026-11-09";
  await t.test("bootstrap is idempotent and onboarding resumes", async () => {
    await db.query("select public.bootstrap_fintrack('UTC')");
    assert.equal((await workspace()).accounts.length,5);
    const initialState=(await db.query<{value:{onboardingStep:number;productTourStatus:string;productTourStep:number;dismissedProductTips:string[]}}>("select public.get_fintrack_user_state() value")).rows[0].value;
    assert.deepEqual(initialState,{onboardingStep:1,onboardingCompleted:false,productTourStatus:"not_started",productTourStep:0,dismissedProductTips:[]});
    const fifthStep=(await db.query<{value:{onboardingStep:number}}>("select public.set_fintrack_onboarding_step(5) value")).rows[0].value;
    assert.equal(fifthStep.onboardingStep,5);
    await assert.rejects(db.query("select public.set_fintrack_onboarding_step(6)"),/Invalid onboarding step/);
    const touring=(await db.query<{value:{productTourStatus:string;productTourStep:number}}>("select public.update_fintrack_product_tour('in_progress',2) value")).rows[0].value;
    assert.deepEqual(touring,{onboardingStep:5,onboardingCompleted:false,productTourStatus:"in_progress",productTourStep:2,dismissedProductTips:[]});
    const tipped=(await db.query<{value:{dismissedProductTips:string[]}}>("select public.dismiss_fintrack_product_tip('debt') value")).rows[0].value;
    assert.deepEqual(tipped.dismissedProductTips,["debt"]);
    await mutate("updateFinanceSettings",{cycleMode:"pay_cycle",payday:25});
    await mutate("saveOnboardingStep",{step:3});
    const result = (await db.query<{value:{onboardingStep:number}}>("select public.bootstrap_fintrack() value")).rows[0].value;
    assert.equal(result.onboardingStep,3);
    const preferences = (await db.query<{value:{theme:string;locale:string}}>("select public.update_fintrack_preferences('dark','id') value")).rows[0].value;
    assert.deepEqual(preferences,{theme:"dark",locale:"id"});
    const bootstrapped = (await db.query<{value:{theme:string;locale:string}}>("select public.bootstrap_fintrack() value")).rows[0].value;
    assert.deepEqual({theme:bootstrapped.theme,locale:bootstrapped.locale},{theme:"dark",locale:"id"});
    const completed=(await db.query<{value:{onboardingStep:number;onboardingCompleted:boolean}}>("select public.complete_fintrack_onboarding() value")).rows[0].value;
    assert.equal(completed.onboardingStep,5);
    assert.equal(completed.onboardingCompleted,true);
  });
  await t.test("Contract Exit Plan saving overrides are user-owned, retry-safe, and removed at the default", async () => {
    await mutate("updateFinanceSettings", { cycleMode:"pay_cycle", payday:25 });
    const plan = { contractEndDate:"2027-02-10", expectedSalary:8_000_000, expectedSaving:1_000_000, bpjsOpeningBalance:0, bpjsContribution:0 };
    await mutateContractExit("saveContractExitPlan", plan);
    const cycleStartDate = regularCycleStart((await workspace()).settings, "2026-12");
    const request = randomUUID();
    const adjusted = await mutateContractExit("setContractExitSavingOverride", { cycleStartDate, amount:500_000 }, null, request);
    assert.deepEqual(adjusted.data.contractExitPlan?.savingOverrides, [{ cycleStartDate, amount:500_000 }]);
    const retry = await mutateContractExit("setContractExitSavingOverride", { cycleStartDate, amount:500_000 }, null, request);
    assert.deepEqual(retry.data.contractExitPlan?.savingOverrides, [{ cycleStartDate, amount:500_000 }]);
    const reset = await mutateContractExit("setContractExitSavingOverride", { cycleStartDate, amount:1_000_000 });
    assert.deepEqual(reset.data.contractExitPlan?.savingOverrides, []);
    await login(other, otherSession);
    await db.query("select public.bootstrap_fintrack('Asia/Makassar')");
    assert.equal((await workspace()).contractExitPlan, null);
    await login();
  });
  await t.test("income, expense, transfer, investment and retry", async () => {
    const request = randomUUID();
    const draft={type:"income",amount:10000000,date,categoryId:salary.id,accountId:main.id};
    const income=await mutate("createTransaction",draft,null,request);
    assert.equal((await mutate("createTransaction",draft,null,request)).result.id,income.result.id);
    await mutate("createTransaction",{type:"transfer",amount:2000000,date,fromAccountId:main.id,toAccountId:spending.id});
    await mutate("createTransaction",{type:"expense",amount:100000,date,categoryId:food.id,accountId:spending.id});
    await mutate("createTransaction",{type:"transfer",amount:10000,date,fromAccountId:spending.id,toAccountId:cash.id});
    const buy=await mutate("createTransaction",{type:"investment",amount:200000,date,categoryId:fund.id,fromAccountId:main.id,toAccountId:investment.id,investmentActivity:"buy"});
    await mutate("createTransaction",{type:"investment",amount:10000,date,categoryId:fund.id,fromAccountId:investment.id,toAccountId:main.id,investmentActivity:"sell"});
    const sell=await mutate("createTransaction",{type:"investment",amount:10000,date,categoryId:fund.id,fromAccountId:investment.id,toAccountId:main.id,investmentActivity:"redemption"});
    assert.equal(sell.data.transactions.length,7);
    assert.equal(buy.data.transactions.find(x=>x.id===buy.result.id)?.entries.length,2);
    const summary=getPeriodSummary(sell.data,{startDate:"2026-11-01",endDate:"2026-11-30",label:"November"});
    assert.equal(summary.incomeTotal,10000000); assert.equal(summary.expenseTotal,100000); assert.equal(summary.spendingTotal,300000);
  });
  await t.test("debt payments are atomic, reversible at month end and bounded", async () => {
    const debt=await mutate("createDebt",{providerName:"Loan",type:"personal_loan",openingBalance:4000000,dueDate:"2027-01-31",monthlyPayment:2000000});
    const debtRoot=debt.data.accounts.find(a=>a.role==="debt_root")!;
    const debtAccount=debt.data.accounts.find(a=>a.id===debt.data.debts.find(d=>d.id===debt.result.id)!.accountId)!;
    const personalLoanGroup=debt.data.accounts.find(a=>a.role==="debt_type_personal_loan")!;
    assert.equal(debtRoot.isGroup,true);
    assert.equal(personalLoanGroup.isGroup,true);
    assert.equal(personalLoanGroup.parentAccountId,debtRoot.id);
    assert.equal(debtAccount.parentAccountId,personalLoanGroup.id);
    assert.equal(getPeriodSummary(debt.data,{startDate:"2026-11-01",endDate:"2026-11-30",label:"November"}).liabilityTotal,4000000);
    await assert.rejects(mutate("updateAccount",{name:"Manual Debt",type:"liability",subtype:"debt_group",openingBalance:0,icon:"landmark",color:"rose"},debtRoot.id),/managed automatically/);
    await assert.rejects(mutate("deleteAccount",{},debtRoot.id),/managed automatically/);
    await assert.rejects(mutate("createTransaction",{type:"transfer",amount:1,date,fromAccountId:main.id,toAccountId:debtRoot.id}),/(group account|linked to a debt)/);
    const payment=await mutate("payDebt",{debtId:debt.result.id,fromAccountId:main.id,amount:2000000,date});
    assert.equal(payment.data.debts[0].dueDate,"2027-02-28");
    const paymentId=payment.result.id;
    const liability=payment.data.debts[0].accountId;
    await mutate("updateTransaction",{type:"transfer",amount:1000000,date,fromAccountId:main.id,toAccountId:liability},paymentId);
    assert.equal((await workspace()).debts[0].dueDate,"2027-02-28");
    await mutate("updateDebt",{providerName:"Loan corrected",type:"personal_loan",openingBalance:5000000,dueDate:"2027-02-28",monthlyPayment:2000000},debt.result.id);
    assert.equal(Number((await db.query<{balance:string}>("select current_balance balance from public.account_balances where id=$1",[liability])).rows[0].balance),4000000);
    const before=await workspace();
    await assert.rejects(mutate("payDebt",{debtId:debt.result.id,fromAccountId:main.id,amount:5000000,date}),/outstanding/);
    assert.deepEqual(await workspace(),before);
    await mutate("deleteTransaction",{},paymentId);
    assert.equal((await workspace()).debts[0].dueDate,"2027-01-28");
    const card=await mutate("createDebt",{providerName:"Card",type:"credit_card",openingBalance:0});
    const cardAccount=card.data.debts.find(d=>d.id===card.result.id)!.accountId;
    const creditCardGroup=card.data.accounts.find(a=>a.role==="debt_type_credit_card")!;
    assert.equal(card.data.accounts.find(a=>a.id===cardAccount)!.parentAccountId,creditCardGroup.id);
    assert.equal(creditCardGroup.parentAccountId,debtRoot.id);
    const secondCard=await mutate("createDebt",{providerName:"Second card",type:"credit_card",openingBalance:100000});
    const withSecondCard=secondCard.data;
    const secondCardAccount=withSecondCard.debts.find(d=>d.id===secondCard.result.id)!.accountId;
    assert.equal(withSecondCard.accounts.find(a=>a.id===secondCardAccount)!.parentAccountId,creditCardGroup.id);
    assert.equal(withSecondCard.accounts.filter(a=>a.parentAccountId===creditCardGroup.id && !a.isGroup).length,2);
    await assert.rejects(mutate("createTransaction",{type:"transfer",amount:1,date,fromAccountId:main.id,toAccountId:creditCardGroup.id}),/(group account|linked to a debt)/);
    const charge=await mutate("createTransaction",{type:"expense",amount:50000,date,categoryId:food.id,accountId:cardAccount});
    assert.equal(charge.data.transactions[0].type,"expense");
    await mutate("payDebt",{debtId:card.result.id,fromAccountId:main.id,amount:50000,date});
    const summary=getPeriodSummary(await workspace(),{startDate:"2026-11-01",endDate:"2026-11-30",label:"November"});
    assert.equal(summary.expenseTotal,150000);
    await mutate("updateDebt",{providerName:"Loan corrected",type:"installment",openingBalance:5000000,dueDate:"2027-02-28",monthlyPayment:2000000},debt.result.id);
    const moved=await workspace();
    const movedLeaf=moved.accounts.find(a=>a.id===liability)!;
    const installmentGroup=moved.accounts.find(a=>a.role==="debt_type_installment")!;
    assert.equal(movedLeaf.parentAccountId,installmentGroup.id);
    assert.equal(installmentGroup.parentAccountId,debtRoot.id);
  });
  await t.test("archives preserve history; CRUD handles linked accounts", async () => {
    await mutate("deleteCategory",{},food.id);
    data=await workspace(); assert.equal(data.categories.find(c=>c.id===food.id)!.isArchived,true);
    await assert.rejects(mutate("createTransaction",{type:"expense",amount:1,date,categoryId:food.id,accountId:main.id}),/active category/);
    await mutate("restoreCategory",{},food.id);
    await assert.rejects(mutate("deleteAccount",{},main.id),/transaction history/);
    const account=await mutate("createAccount",{name:"Custom",type:"asset",subtype:"custom",openingBalance:0,icon:"wallet",color:"emerald"});
    await mutate("updateAccount",{name:"Renamed",type:"asset",subtype:"cash",openingBalance:100,icon:"wallet",color:"blue"},account.result.id);
    await mutate("deleteAccount",{},account.result.id);
  });
  await t.test("Borrow RPC resolves its debt id unambiguously and posts balanced entries", async () => {
    const borrowedDebt=await mutate("createDebt",{providerName:"Borrowed",type:"personal_loan",openingBalance:0});
    const before=(await workspace()).accounts.find(account=>account.id===main.id)!.openingBalance;
    const borrowed=await mutateBorrow("borrowDebt",{debtId:borrowedDebt.result.id,toAccountId:main.id,amount:125000,date,note:"Emergency loan"});
    const transaction=borrowed.data.transactions.find(item=>item.id===borrowed.result.id)!;
    assert.equal(transaction.debtActivity,"borrow");
    assert.equal(transaction.debtId,borrowedDebt.result.id);
    assert.equal(transaction.entries.reduce((sum,entry)=>sum+entry.signedAmount,0),250000);
    assert.ok(borrowed.data.debtScheduleReviewIds?.includes(borrowedDebt.result.id));
    assert.equal(before,0);
  });
  await t.test("asset outflows cannot create a negative account balance", async () => {
    const limited=(await mutate("createAccount",{name:"Limited cash",type:"asset",subtype:"cash",openingBalance:100,icon:"wallet",color:"emerald"})).result.id;
    const limitedInvestment=(await mutate("createAccount",{name:"Limited investment",type:"asset",subtype:"investment",openingBalance:100,icon:"chart",color:"emerald"})).result.id;
    await assert.rejects(mutate("createTransaction",{type:"expense",amount:101,date,categoryId:food.id,accountId:limited}),/Insufficient balance/);
    await assert.rejects(mutate("createTransaction",{type:"transfer",amount:101,date,fromAccountId:limited,toAccountId:cash.id}),/Insufficient balance/);
    await assert.rejects(mutate("createTransaction",{type:"investment",amount:101,date,categoryId:fund.id,fromAccountId:limited,toAccountId:investment.id,investmentActivity:"buy"}),/Insufficient balance/);
    await assert.rejects(mutate("createTransaction",{type:"investment",amount:101,date,categoryId:fund.id,fromAccountId:limitedInvestment,toAccountId:cash.id,investmentActivity:"sell"}),/Insufficient balance/);
    const debt=await mutate("createDebt",{providerName:"Bounded debt",type:"personal_loan",openingBalance:200});
    await assert.rejects(mutate("payDebt",{debtId:debt.result.id,fromAccountId:limited,amount:101,date}),/Insufficient balance/);
    const expense=await mutate("createTransaction",{type:"expense",amount:80,date,categoryId:food.id,accountId:limited});
    await assert.rejects(mutate("updateTransaction",{type:"expense",amount:101,date,categoryId:food.id,accountId:limited},expense.result.id),/Insufficient balance/);
    assert.equal((await workspace()).transactions.find((transaction) => transaction.id===expense.result.id)?.amount,80);
  });
  await t.test("personal assets and a single Exit Plan stay private and do not post ledger entries", async () => {
    const before=(await workspace()).transactions.length;
    const asset=await mutateAssets("createPersonalAsset",{name:"Motor",type:"vehicle",marketValue:15000000,liquidationValue:11000000,isLiquidatable:true,status:"active"});
    assert.equal(asset.data.personalAssets[0].liquidationValue,11000000);
    const plan=await mutateAssets("saveExitPlan",{startMonth:"2026-12",monthCount:6,lastSalaryDefault:8000000,accountIds:[main.id],funds:[{name:"BPJS TK",openingBalance:6553800,monthlyContribution:326000}],salaryOverrides:[{month:"2027-01",amount:7500000}]});
    assert.equal(plan.data.exitPlan?.funds[0].name,"BPJS TK");
    assert.deepEqual(plan.data.exitPlan?.accountIds,[main.id]);
    assert.equal((await workspace()).transactions.length,before);
    await assert.rejects(mutateAssets("updatePersonalAsset",{name:"Bad",type:"vehicle",marketValue:1,liquidationValue:2,isLiquidatable:true,status:"active"},asset.result.id),/liquidation value/);
    await mutateAssets("disposePersonalAsset",{},asset.result.id);
    assert.equal((await workspace()).personalAssets[0].status,"disposed");
  });
  await t.test("Financial Plan persists recurring bills and single-cycle overrides without posting ledger", async () => {
    const before=(await workspace()).transactions.length;
    const created=await mutateFinancialPlan("saveFinancialPlan",{startCycleDate:"2026-10-23",endCycleDate:"2026-12-25",incomeCategoryId:salary.id,expectedIncome:8000000,items:[{name:"Rent",amount:1500000}]});
    assert.equal(created.data.financialPlan?.expectedIncome,8000000);
    assert.equal(created.data.financialPlan?.items[0].name,"Rent");
    const itemId=created.data.financialPlan!.items[0].id;
    const overridden=await mutateFinancialPlan("setFinancialPlanCycleOverride",{cycleStartDate:"2026-11-25",expectedIncome:7500000,itemOverrides:[{itemId,amount:1600000,isExcluded:false}]});
    assert.equal(overridden.data.financialPlan?.cycleOverrides[0].expectedIncome,7500000);
    assert.equal(overridden.data.financialPlan?.cycleOverrides[0].itemOverrides[0].amount,1600000);
    assert.equal((await workspace()).transactions.length,before);
  });
  await t.test("early payday is per user, reversible and validates both neighbours", async () => {
    const adjust = (month: string, date: string | null) => mutateFinancialPlan("setCycleStart",{month,date});
    const before = (await workspace()).transactions;
    await adjust("2026-12","2026-12-23");
    await assert.rejects(adjust("2026-12","2026-11-25"),/earlier start/);
    await assert.rejects(adjust("2026-12","2026-12-26"),/earlier start/);
    await adjust("2027-01","2026-12-24");
    await assert.rejects(adjust("2026-12",null),/earlier start/);
    await login(other,otherSession);
    assert.equal((await db.query("select * from public.pay_cycle_adjustments")).rows.length,0);
    await login();
    assert.equal((await workspace()).settings.cycleStarts?.["2027-01"],"2026-12-24");
    await adjust("2027-01",null);
    await adjust("2026-12",null);
    assert.deepEqual((await workspace()).settings.cycleStarts,{});
    await mutateFinancialPlan("saveFinancialPlan",{year:2027,startCycleDate:"2027-01-25",endCycleDate:"2027-12-24",incomeCategoryId:salary.id,expectedIncome:0,items:[]});
    const future = await mutateFinancialPlan("setFinancialPlanCycleOverride",{cycleStartDate:"2027-01-25",expectedIncome:7000000,itemOverrides:[]});
    assert.equal(future.data.financialPlans?.find(p=>p.year===2027)?.cycleOverrides[0].expectedIncome,7000000);
    assert.deepEqual((await workspace()).transactions,before);
  });
  await t.test("replace A/B/C with A/B atomically, reject stale devices, invalid balances and foreign debts", async () => {
    const create=await mutate("createDebt",{type:"personal_loan",providerName:"Schedule test",openingBalance:700000});
    const debtId=create.result.id;
    const startMonth=getFinancialPeriod(create.data.settings,create.data.referenceDate).month;
    const save=(amounts:number[],previous:unknown[],req=randomUUID())=>db.query("select public.replace_debt_schedule('replaceDebtSchedule',null,$1,$2)",[JSON.stringify({debtId,startMonth,expectedBalance:700000,amounts,previous}),req]);
    const get=async()=>(await workspace()).debtPaymentPlans!.filter(r=>r.debtId===debtId);
    await save([300000,200000,200000],[]);
    const initial=await get();
    assert.equal(initial[2].cycleStartDate,regularCycleStart(create.data.settings,shiftCycleMonth(startMonth,2)));
    const req=randomUUID();
    await save([300000,400000],initial,req);
    await save([300000,400000],initial,req);
    await assert.rejects(save([300000,200000,200000],initial),/changed/);
    assert.deepEqual((await get()).map(r=>r.amount),[300000,400000]);
    await assert.rejects(save([300000,100000],await get()),/must equal/);
    assert.equal((await get()).length,2);
    assert.equal((await workspace()).transactions.length,create.data.transactions.length);
    const loaded = await workspace();
    loaded.contractExitPlan = {contractEndDate:regularCycleStart(loaded.settings,shiftCycleMonth(startMonth,2)), expectedSalary:0,expectedSaving:0,bpjsOpeningBalance:0,bpjsContribution:0};
    const monthly = (offset:number) => {
      const month = shiftCycleMonth(startMonth,offset);
      const key = regularCycleStart(loaded.settings,month);
      const cycle = getFinancialPlanCycleSummaries(loaded,Number(month.slice(0,4))).find(row=>row.storageKey===key)!;
      return [getSuggestedDebtPayment(loaded,debtId,key,700_000), cycle.debtPayments.find(row=>row.debt.id===debtId)?.amount ?? 0];
    };
    assert.deepEqual([monthly(0),monthly(1),monthly(2)],[[300000,300000],[400000,400000],[0,0]]);
    assert.equal(getContractExitProjection(loaded)[2].debtBreakdown.some(row=>row.debtId===debtId && row.payment>0),false);
    const paid = await mutate("payDebt",{debtId,fromAccountId:main.id,amount:100_000,date:loaded.referenceDate});
    assert.equal(getSuggestedDebtPayment(paid.data,debtId,loaded.referenceDate!,600_000),200_000);
    await assert.rejects(save([300000,400000],await get()),/changed/);
    await db.query("select public.replace_debt_schedule('replaceDebtSchedule',null,$1,$2)", [
      JSON.stringify({debtId,startMonth,expectedBalance:600000,amounts:[300000,400000],previous:await get()}),randomUUID(),
    ]);
    const afterPartial = await workspace();
    assert.deepEqual(afterPartial.transactions,paid.data.transactions);
    const restored = await mutate("deleteTransaction",{},paid.result.id);
    assert.equal(getSuggestedDebtPayment(restored.data,debtId,loaded.referenceDate!,700_000),300_000);
    await login(other,otherSession);
    await assert.rejects(save([700000],[]),/Debt not found/);
    await login();
  });
  await t.test("replaying the completed annual migration preserves annual items, overrides, schedules and ledger", async () => {
    const comparable = (data: FinanceData) => {
      const copy = structuredClone(data);
      delete copy.debtScheduleReviewIds;
      if (copy.contractExitPlan) delete copy.contractExitPlan.savingOverrides;
      for (const transaction of copy.transactions) delete transaction.debtActivity;
      return copy;
    };
    const current = comparable(await workspace());
    await login(legacyUser, legacySession);
    const migrated = comparable(await workspace());
    await db.exec("reset role");
    const constraints = async () => (await db.query("select oid from pg_constraint where confrelid='public.financial_plans'::regclass order by oid")).rows;
    const before = await constraints();
    await db.exec(await readFile(new URL(annualMigration, migrationDirectory), "utf8"));
    assert.deepEqual(await constraints(),before);
    await login(legacyUser, legacySession);
    assert.deepEqual(comparable(await workspace()),migrated);
    await login();
    assert.deepEqual(comparable(await workspace()),current);
    await assert.rejects(db.query("select public.fintrack_contract_exit_mutate('saveDebtPaymentPlan')"), /full debt schedule/);
    await db.query("select public.fintrack_contract_exit_mutate('saveContractExitPlan',null,$1,$2)", [
      JSON.stringify({contractEndDate:"2028-01-01",expectedSalary:0,expectedSaving:0,bpjsOpeningBalance:0,bpjsContribution:0}), randomUUID(),
    ]);
  });
  await t.test("a lost response can be retried without duplicating a committed transaction", async () => {
    let dropResponse = true;
    const repository = new SupabaseFinanceRepository(user, async (name, args) => {
      assert.equal(name,"fintrack_mutate");
      const value = await mutate(args!.p_action as string,args!.p_draft,args!.p_id as string | null,args!.p_request_id as string);
      if (dropResponse) { dropResponse = false; throw new Error("Connection lost after commit"); }
      return {data:value,error:null};
    });
    const draft={type:"income",amount:500,date,categoryId:salary.id,accountId:main.id};
    const before=(await workspace()).transactions.length;
    await assert.rejects(repository.mutate("createTransaction",draft),/Connection lost/);
    assert.equal((await workspace()).transactions.length,before+1);
    const confirmed=await repository.mutate("createTransaction",draft);
    assert.equal(confirmed.data.transactions.length,before+1);
    // A deliberate second save after confirmation is a new transaction.
    const next=await repository.mutate("createTransaction",draft);
    assert.notEqual(next.result.id,confirmed.result.id);
    assert.equal(next.data.transactions.length,before+2);
  });
  await t.test("two users cannot read, post to, or mutate each other's records", async () => {
    await login(other,otherSession); await db.query("select public.bootstrap_fintrack()");
    assert.equal((await workspace()).transactions.length,0);
    assert.equal((await workspace()).financialPlan,null);
    assert.equal((await db.query("select * from public.accounts where id=$1",[main.id])).rows.length,0);
    await assert.rejects(mutate("deleteAccount",{},main.id),/not found/);
    await assert.rejects(mutate("createTransaction",{type:"income",amount:1,date,categoryId:salary.id,accountId:main.id}),/active category/);
    await assert.rejects(mutateAssets("deletePersonalAsset",{},randomUUID()),/not found/);
    await assert.rejects(db.query("insert into public.transaction_entries(user_id,transaction_id,account_id,signed_amount) values($1,$2,$3,1)",[other,randomUUID(),main.id]),/permission denied/);
  });
  await t.test("30-day deadline is server-enforced and refresh cannot extend it", async () => {
    await db.exec("reset role"); await db.query("update auth.sessions set created_at=now()-interval '31 days' where id=$1",[session]);
    await login();
    const status=(await db.query<{value:{valid:boolean}}>("select public.get_session_status() value")).rows[0].value;
    assert.equal(status.valid,false);
    assert.equal((await db.query("select * from public.accounts")).rows.length,0);
    await assert.rejects(workspace(),/session has expired/);
    await assert.rejects(mutate("completeOnboarding"),/session has expired/);
  });
  await db.close();
});
