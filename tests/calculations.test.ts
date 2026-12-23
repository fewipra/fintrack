import { getWeeklyExpenses } from "../src/lib/finance/weeks";
import test from "node:test";
import assert from "node:assert/strict";
import { cloneInitialFinanceData, getDailyExpenses, getDebtDashboardSummary, getDebtSchedule, getContractExitProjection, getCycleNavigation, getExitPlanProjection, getFinancialPlanCycleSummaries, getFinancialPeriod, getSuggestedDebtPayment, getPeriodSummary } from "../src/lib/finance/calculations";
import { createRequestId } from "../src/lib/id";
import { formatIdr } from "../src/lib/finance/format";
import { postTransaction, TransactionValidationError } from "../src/lib/finance/posting";
import { buildReportSnapshot, defaultReportSections } from "../src/lib/finance/reporting";
import { reportTables } from "../src/lib/finance/report-exporters";

test("rupiah displays every whole-rupiah digit, including negative and zero balances", () => {
  assert.equal(formatIdr(24571987), "Rp 24.571.987");
  assert.equal(formatIdr(-1250001), "-Rp 1.250.001");
  assert.equal(formatIdr(0), "Rp 0");
});

test("calendar month includes leap day", () => {
  const result=getFinancialPeriod({cycleMode:"calendar_month",isConfigured:true},"2028-02-12");
  assert.equal(result.startDate,"2028-02-01"); assert.equal(result.endDate,"2028-02-29");
});
test("weekend paydays move to Friday and next adjusted cycle boundary", () => {
  const settings={cycleMode:"pay_cycle" as const,payday:25,isConfigured:true};
  assert.equal(getFinancialPeriod(settings,"2026-10-26").startDate,"2026-10-23");
  assert.equal(getFinancialPeriod(settings,"2026-10-26").endDate,"2026-11-24");
  assert.equal(getFinancialPeriod(settings,"2026-07-26").startDate,"2026-07-24");
});
test("payday on the first correctly crosses a month boundary", () => {
  for(const date of ["2026-07-31","2026-08-01","2026-08-30"]) {
    const period=getFinancialPeriod({cycleMode:"pay_cycle",payday:1,isConfigured:true},date);
    assert.equal(period.startDate,"2026-07-31"); assert.equal(period.endDate,"2026-08-31");
  }
});
test("cycle navigator crosses years independently of records and plan horizon", () => {
  const data=cloneInitialFinanceData();
  data.referenceDate="2026-11-09";
  data.settings={cycleMode:"pay_cycle",payday:25,isConfigured:true};
  data.transactions=[{id:"old",type:"expense",amount:1,date:"2026-09-01",accountLabel:"Main",entries:[]}];
  data.financialPlan={startCycleDate:"2026-10-23",endCycleDate:"2026-12-25",incomeCategoryId:"salary",expectedIncome:0,items:[],cycleOverrides:[]};
  const active=getCycleNavigation(data);
  assert.equal(active.range.startDate,"2026-10-23");
  assert.equal(active.previousRange?.startDate,"2026-09-25");
  assert.equal(active.nextRange?.startDate,"2026-11-25");
  assert.equal(getCycleNavigation(data,"2020-01-01").range.startDate,"2019-12-25");
  assert.equal(getCycleNavigation(data,"2030-01-01").range.startDate,"2029-12-25");
});
test("early payday moves the shared boundary, while plan and debt records retain their original cycle", () => {
  const data = cloneInitialFinanceData();
  data.referenceDate = "2026-12-23";
  data.settings = { cycleMode: "pay_cycle", payday: 25, isConfigured: true, cycleStarts: {"2026-12":"2026-12-23"} };
  data.transactions = ["22","23","24"].map(day => ({id:day,date:"2026-12-"+day,type:"income",categoryId:"salary",amount:100,entries:[],accountLabel:"Main"}));
  data.financialPlan = {startCycleDate:"2026-11-25",endCycleDate:"2026-12-25",incomeCategoryId:"salary",expectedIncome:500,items:[],cycleOverrides:[{cycleStartDate:"2026-12-25",expectedIncome:600,itemOverrides:[]}]};
  data.debts = [{id:"loan",accountId:"loan-account",providerName:"Test",type:"personal_loan"}];
  data.accounts.push({id:"loan-account",name:"Loan",type:"liability",subtype:"personal_loan",openingBalance:50,icon:"bank-card",color:"rose"});
  data.debtPaymentPlans = [{debtId:"loan",cycleStartDate:"2026-12-25",amount:50}];
  const {range,previousRange,nextRange} = getCycleNavigation(data,"2026-12");
  assert.equal(range.startDate,"2026-12-23");
  assert.equal(previousRange.endDate,"2026-12-22");
  assert.equal(nextRange.startDate,"2027-01-25");
  assert.equal(getPeriodSummary(data,previousRange).incomeTotal,100);
  assert.equal(getPeriodSummary(data,range).incomeTotal,200);
  const december = getFinancialPlanCycleSummaries(data,2026).at(-1)!;
  assert.equal(december.expectedIncome,600);
  assert.equal(december.actualIncome,200);
  assert.equal(december.debtTotal,50);
  const followingYear = getFinancialPlanCycleSummaries(data,2027);
  assert.equal(followingYear.length,12);
  assert.equal(followingYear[0].income,0);
  assert.equal(getPeriodSummary(data,nextRange).incomeTotal,0);
  data.settings.cycleStarts = {};
  assert.equal(getCycleNavigation(data,"2026-12").range.startDate,"2026-12-25");
  assert.equal(getPeriodSummary(data,getCycleNavigation(data,"2026-11").range).incomeTotal,300);
});
test("consecutive adjustments for payday 1 preserve nominal months across New Year", () => {
  const data = cloneInitialFinanceData();
  data.settings = {cycleMode:"pay_cycle",payday:1,isConfigured:true,cycleStarts:{"2027-01":"2026-12-29","2027-02":"2027-01-28"}};
  data.referenceDate = "2026-12-30";
  assert.equal(getFinancialPeriod(data.settings,data.referenceDate).month,"2027-01");
  assert.equal(getCycleNavigation(data,"2027-01").range.endDate,"2027-01-27");
  data.contractExitPlan = {contractEndDate:"2027-01-10",expectedSalary:500,expectedSaving:0,bpjsOpeningBalance:0,bpjsContribution:0};
  assert.deepEqual(getContractExitProjection(data).map(c=>c.cycleStartDate),["2026-12-29","2027-01-28"]);
});
test("historical expense categories remain reported after category type changes", () => {
  const data=cloneInitialFinanceData();
  data.categories.find(category=>category.id==="food")!.type="income";
  data.transactions=[{id:"test",type:"expense",amount:25000,date:"2026-11-09",categoryId:"food",accountLabel:"Spending",entries:[{accountId:"spending",signedAmount:-25000}]}];
  const summary=getPeriodSummary(data,{startDate:"2026-11-01",endDate:"2026-11-30",label:"November"});
  assert.equal(summary.expenseByCategory[0].amount,25000); assert.equal(summary.netChange,-25000);
});
test("net Savings transfers adjust remaining without becoming spending", () => {
  const data=cloneInitialFinanceData();
  data.accounts[0].financialGroup="cash_daily";
  data.accounts.push({id:"savings",name:"Emergency Savings",type:"asset",subtype:"savings",financialGroup:"savings",openingBalance:500_000,icon:"wallet",color:"emerald"});
  data.transactions=[
    {id:"salary",type:"income",amount:5_000_000,date:"2026-11-09",categoryId:"salary",accountLabel:"Main",entries:[{accountId:"main",signedAmount:5_000_000}]},
    {id:"save",type:"transfer",amount:1_000_000,date:"2026-11-10",sourceAccountId:"main",destinationAccountId:"savings",accountLabel:"Main → Emergency Savings",entries:[{accountId:"main",signedAmount:-1_000_000},{accountId:"savings",signedAmount:1_000_000}]},
    {id:"withdraw",type:"transfer",amount:1_500_000,date:"2026-11-11",sourceAccountId:"savings",destinationAccountId:"main",accountLabel:"Emergency Savings → Main",entries:[{accountId:"savings",signedAmount:-1_500_000},{accountId:"main",signedAmount:1_500_000}]},
  ];
  const summary=getPeriodSummary(data,{startDate:"2026-11-01",endDate:"2026-11-30",label:"November"});
  assert.equal(summary.spendingTotal,0);
  assert.equal(summary.savingsAllocationTotal,-500_000);
  assert.equal(summary.incomeTotal-summary.spendingTotal-summary.savingsAllocationTotal,5_500_000);
});
test("investment proceeds restore the period cash flow without reducing spending", () => {
  const data=cloneInitialFinanceData();
  data.transactions=[
    {id:"salary",type:"income",amount:1_000_000,date:"2026-11-09",categoryId:"salary",accountLabel:"Main",entries:[{accountId:"main",signedAmount:1_000_000}]},
    {id:"buy",type:"investment",investmentActivity:"buy",amount:600_000,date:"2026-11-10",accountLabel:"Main → Investment",entries:[{accountId:"main",signedAmount:-600_000},{accountId:"investment",signedAmount:600_000}]},
    {id:"sell",type:"investment",investmentActivity:"sell",amount:600_000,date:"2026-11-11",accountLabel:"Investment → Main",entries:[{accountId:"investment",signedAmount:-600_000},{accountId:"main",signedAmount:600_000}]},
  ];
  const summary=getPeriodSummary(data,{startDate:"2026-11-01",endDate:"2026-11-30",label:"November"});
  assert.equal(summary.spendingTotal,600_000);
  assert.equal(summary.investmentProceeds,600_000);
  assert.equal(summary.netChange,1_000_000);
});
test("borrowing increases cash flow without becoming income or debt spending", () => {
  const data=cloneInitialFinanceData();
  data.debts=[{id:"loan",accountId:"loan-account",providerName:"Loan",type:"personal_loan"}];
  data.accounts.push({id:"loan-account",name:"Loan",type:"liability",subtype:"personal_loan",openingBalance:0,icon:"bank-card",color:"rose"});
  data.transactions=[{id:"borrow",type:"transfer",debtId:"loan",debtActivity:"borrow",amount:500_000,date:"2026-11-10",sourceAccountId:"loan-account",destinationAccountId:"main",accountLabel:"Loan → Main",entries:[{accountId:"loan-account",signedAmount:500_000},{accountId:"main",signedAmount:500_000}]}];
  const summary=getPeriodSummary(data,{startDate:"2026-11-01",endDate:"2026-11-30",label:"November"});
  assert.equal(summary.incomeTotal,0);
  assert.equal(summary.debtPayments,0);
  assert.equal(summary.spendingTotal,0);
  assert.equal(summary.borrowingProceeds,500_000);
  assert.equal(summary.netChange,500_000);
});
test("Financial Plan uses Borrow as additional funds without marking it as a debt payment", () => {
  const data=cloneInitialFinanceData();
  data.referenceDate="2026-11-09";
  data.settings={cycleMode:"pay_cycle",payday:25,isConfigured:true};
  data.financialPlan={startCycleDate:"2026-10-25",endCycleDate:"2026-12-25",incomeCategoryId:"salary",expectedIncome:1_000_000,items:[{id:"rent",name:"Rent",amount:800_000,sortOrder:0}],cycleOverrides:[]};
  data.debts=[{id:"loan",accountId:"loan-account",providerName:"Loan",type:"personal_loan"}];
  data.accounts.push({id:"loan-account",name:"Loan",type:"liability",subtype:"personal_loan",openingBalance:100_000,icon:"bank-card",color:"rose"});
  data.debtPaymentPlans=[{debtId:"loan",cycleStartDate:"2026-10-25",amount:100_000}];
  data.transactions=[{id:"borrow",type:"transfer",debtId:"loan",debtActivity:"borrow",amount:500_000,date:"2026-11-10",sourceAccountId:"loan-account",destinationAccountId:"main",accountLabel:"Loan → Main",entries:[{accountId:"loan-account",signedAmount:500_000},{accountId:"main",signedAmount:500_000}]}];

  const cycle=getFinancialPlanCycleSummaries(data,2026).find((item) => item.range.startDate === "2026-10-23")!;
  assert.equal(cycle.actualIncome,0);
  assert.equal(cycle.income,1_000_000);
  assert.equal(cycle.borrowedFunds,500_000);
  assert.equal(cycle.availableFunds,1_500_000);
  assert.equal(cycle.debtPayments[0]?.actualAmount,0);
  assert.equal(cycle.debtPayments[0]?.unpaidAmount,100_000);
  assert.equal(cycle.remaining,600_000);
  assert.equal(getDebtDashboardSummary(data).paidThisCycle,0);
});
test("report snapshot shares period totals and balances with the financial calculations", () => {
  const data=cloneInitialFinanceData();
  data.accounts[0].openingBalance=500_000;
  data.transactions=[
    {id:"income",type:"income",amount:1_000_000,date:"2026-11-02",categoryId:"salary",accountLabel:"Main",entries:[{accountId:"main",signedAmount:1_000_000}]},
    {id:"expense",type:"expense",amount:250_000,date:"2026-11-03",categoryId:"food",accountLabel:"Main",entries:[{accountId:"main",signedAmount:-250_000}]},
  ];
  const snapshot=buildReportSnapshot(data,"Febry","id",{startDate:"2026-11-01",endDate:"2026-11-30",sections:defaultReportSections},"2026-11-30T00:00:00.000Z");
  assert.equal(snapshot.summary.incomeTotal,1_000_000);
  assert.equal(snapshot.summary.spendingTotal,250_000);
  assert.equal(snapshot.accounts.find(account=>account.id==="main")?.currentBalance,1_250_000);
  assert.equal(snapshot.transactions.length,2);
  assert.equal(snapshot.summary.expenseByCategory[0].category.name,"Food & Drink");
});
test("Financial Plan report includes planned, paid, and unpaid debt payment detail", () => {
  const data=cloneInitialFinanceData();
  data.referenceDate="2026-11-09";
  data.settings={cycleMode:"pay_cycle",payday:25,isConfigured:true};
  data.debts=[{id:"loan",accountId:"loan-account",providerName:"KTA BCA",type:"personal_loan"}];
  data.accounts.push({id:"loan-account",name:"KTA BCA",type:"liability",subtype:"personal_loan",openingBalance:1_000_000,icon:"bank-card",color:"rose"});
  data.debtPaymentPlans=[{debtId:"loan",cycleStartDate:"2026-10-23",amount:300_000}];
  data.transactions=[{id:"paid",type:"transfer",amount:100_000,date:"2026-11-02",debtId:"loan",accountLabel:"Main → KTA BCA",entries:[{accountId:"main",signedAmount:-100_000},{accountId:"loan-account",signedAmount:-100_000}]}];
  const snapshot=buildReportSnapshot(data,"Febry","en",{startDate:"2026-10-23",endDate:"2026-11-24",sections:["financial-plan"]});
  const table=reportTables(snapshot,{startDate:"2026-10-23",endDate:"2026-11-24",sections:["financial-plan"]})[0];
  assert.deepEqual(table.columns.slice(-4),["Debt","Planned","Paid","Unpaid"]);
  assert.ok(table.rows.some(row=>row[4]==="KTA BCA" && row[5]===300_000 && row[6]===100_000 && row[7]===200_000));
});
test("local posting rejects an asset outflow larger than its balance", () => {
  const data=cloneInitialFinanceData();
  data.accounts[0].openingBalance=100_000;
  assert.throws(() => postTransaction(data,{type:"expense",amount:100_001,date:"2026-11-09",categoryId:"food",accountId:"main"}),TransactionValidationError);
});
test("request IDs work without requiring secure-context randomUUID", () => {
  const values=new Set(Array.from({length:100},createRequestId));
  assert.equal(values.size,100);
  for(const value of values) assert.match(value,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
test("personal assets split liquid/non-liquid Insights and only cover Exit Plan separately", () => {
  const data=cloneInitialFinanceData();
  data.accounts[0].openingBalance=10_000_000;
  data.personalAssets=[
    {id:"motor",name:"Motor",type:"vehicle",marketValue:15_000_000,liquidationValue:11_000_000,isLiquidatable:true,status:"active"},
    {id:"laptop",name:"Laptop",type:"gadget",marketValue:5_000_000,liquidationValue:3_000_000,isLiquidatable:false,status:"active"},
  ];
  data.debts=[{id:"loan",accountId:"loan-account",providerName:"Loan",type:"personal_loan",monthlyPayment:2_000_000}];
  data.accounts.push({id:"loan-account",name:"Loan",type:"liability",subtype:"personal_loan",openingBalance:8_000_000,icon:"bank-card",color:"rose"});
  data.exitPlan={startMonth:"2026-12",monthCount:1,lastSalaryDefault:0,accountIds:["main"],funds:[],salaryOverrides:[]};
  const summary=getPeriodSummary(data,{startDate:"2026-11-01",endDate:"2026-11-30",label:"November"});
  assert.equal(summary.liquidAssetTotal,25_000_000);
  assert.equal(summary.nonLiquidAssetTotal,5_000_000);
  assert.equal(summary.netWorth,22_000_000);
  const projection=getExitPlanProjection(data)[0];
  assert.equal(projection.exitCapital,2_000_000);
  assert.equal(projection.liquidationCoverage,11_000_000);
  assert.equal(projection.potentialPosition,13_000_000);
});
test("Contract Exit Plan projects the saving target for every scenario and uses only Savings", () => {
  const data=cloneInitialFinanceData();
  data.referenceDate="2026-11-09";
  data.settings={cycleMode:"pay_cycle",payday:25,isConfigured:true};
  data.accounts[0].financialGroup="cash_daily";
  data.accounts.push({id:"savings",name:"Emergency Savings",type:"asset",subtype:"savings",financialGroup:"savings",openingBalance:5_000_000,icon:"wallet",color:"emerald"});
  data.debts=[{id:"loan",accountId:"loan-account",providerName:"Loan",type:"personal_loan",monthlyPayment:300_000}];
  data.accounts.push({id:"loan-account",name:"Loan",type:"liability",subtype:"personal_loan",openingBalance:1_000_000,icon:"bank-card",color:"rose"});
  data.contractExitPlan={contractEndDate:"2026-12-07",expectedSalary:8_000_000,expectedSaving:1_000_000,bpjsOpeningBalance:500_000,bpjsContribution:100_000};
  data.debtPaymentPlans=[
    {debtId:"loan",cycleStartDate:"2026-10-23",amount:300_000},
    {debtId:"loan",cycleStartDate:"2026-11-25",amount:300_000},
    {debtId:"loan",cycleStartDate:"2026-12-25",amount:300_000},
  ];
  const projection=getContractExitProjection(data);
  assert.equal(projection.length,3);
  assert.equal(projection[0].savingsBalance,6_000_000);
  assert.equal(projection[1].savingsBalance,7_000_000);
  assert.equal(projection[2].savingsBalance,8_000_000);
  assert.deepEqual(projection.map(item => [item.savingTarget,item.savingTargetSource]),[[1_000_000,"default"],[1_000_000,"default"],[1_000_000,"default"]]);
  assert.equal(projection[0].spendingAllowance,6_700_000);
  assert.equal(projection[2].exitBalance,16_700_000);
});
test("Contract Exit Plan applies a manual saving target only to its selected cycle", () => {
  const data=cloneInitialFinanceData();
  data.referenceDate="2026-11-09";
  data.settings={cycleMode:"pay_cycle",payday:25,isConfigured:true};
  data.accounts[0].financialGroup="cash_daily";
  data.accounts.push({id:"savings",name:"Emergency Savings",type:"asset",subtype:"savings",financialGroup:"savings",openingBalance:5_000_000,icon:"wallet",color:"emerald"});
  data.contractExitPlan={contractEndDate:"2026-12-07",expectedSalary:8_000_000,expectedSaving:1_000_000,bpjsOpeningBalance:0,bpjsContribution:0,savingOverrides:[{cycleStartDate:"2026-11-25",amount:500_000}]};
  const projection=getContractExitProjection(data);
  assert.deepEqual(projection.map(item => [item.cycleStartDate,item.savingTarget,item.savingTargetSource,item.savingsBalance]),[
    ["2026-10-23",1_000_000,"default",6_000_000],
    ["2026-11-25",500_000,"override",6_500_000],
    ["2026-12-25",1_000_000,"default",7_500_000],
  ]);
});
test("Contract Exit Plan counts a debt paid off in the current cycle once, then omits it later", () => {
  const data=cloneInitialFinanceData();
  data.referenceDate="2026-11-09";
  data.settings={cycleMode:"pay_cycle",payday:25,isConfigured:true};
  data.debts=[{id:"panic",accountId:"panic-account",providerName:"Panic Attack",type:"personal_loan"}];
  data.accounts.push({id:"panic-account",name:"Panic Attack",type:"liability",subtype:"personal_loan",openingBalance:400_000,icon:"bank-card",color:"rose"});
  data.transactions=[{id:"payoff",type:"transfer",amount:400_000,date:"2026-11-03",debtId:"panic",sourceAccountId:"main",destinationAccountId:"panic-account",accountLabel:"Main → Panic Attack",entries:[{accountId:"main",signedAmount:-400_000},{accountId:"panic-account",signedAmount:-400_000}]}];
  data.contractExitPlan={contractEndDate:"2026-12-07",expectedSalary:0,expectedSaving:0,bpjsOpeningBalance:0,bpjsContribution:0};
  const projection=getContractExitProjection(data);
  assert.equal(projection[0].debtPayment,400_000);
  assert.deepEqual(projection[0].debtBreakdown,[{debtId:"panic",name:"Panic Attack",payment:400_000,outstanding:0}]);
  assert.equal(projection[1].debtBreakdown.length,0);
});
test("Financial Plan replaces salary, includes the current unpaid target, and caps future payments", () => {
  const data=cloneInitialFinanceData();
  data.referenceDate="2026-11-09";
  data.settings={cycleMode:"pay_cycle",payday:25,isConfigured:true};
  data.debts=[{id:"loan",accountId:"loan-account",providerName:"Loan",type:"personal_loan"}];
  data.accounts.push({id:"loan-account",name:"Loan",type:"liability",subtype:"personal_loan",openingBalance:1_000_000,icon:"bank-card",color:"rose"});
  data.financialPlan={startCycleDate:"2026-10-23",endCycleDate:"2026-12-25",incomeCategoryId:"salary",expectedIncome:7_000_000,items:[{id:"rent",name:"Rent",amount:1_500_000,sortOrder:1}],cycleOverrides:[{cycleStartDate:"2026-11-25",expectedIncome:6_500_000,itemOverrides:[{itemId:"rent",amount:1_600_000}]}]};
  data.debtPaymentPlans=[{debtId:"loan",cycleStartDate:"2026-10-23",amount:700_000},{debtId:"loan",cycleStartDate:"2026-11-25",amount:500_000}];
  data.transactions=[{id:"salary-actual",type:"income",amount:8_000_000,date:"2026-11-01",categoryId:"salary",destinationAccountId:"main",accountLabel:"Main",entries:[{accountId:"main",signedAmount:8_000_000}]},{id:"loan-actual",type:"transfer",amount:400_000,date:"2026-11-03",debtId:"loan",sourceAccountId:"main",destinationAccountId:"loan-account",accountLabel:"Main → Loan",entries:[{accountId:"main",signedAmount:-400_000},{accountId:"loan-account",signedAmount:-400_000}]}];
  const cycles=getFinancialPlanCycleSummaries(data);
  assert.equal(cycles[0].income,8_000_000);
  assert.equal(cycles[0].incomeSource,"actual");
  assert.equal(cycles[0].debtTotal,700_000);
  assert.equal(cycles[0].remaining,5_800_000);
  assert.equal(cycles[1].income,6_500_000);
  assert.equal(cycles[1].bills[0].amount,1_600_000);
  assert.equal(cycles[1].debtTotal,300_000);
});
test("Contract ending before payday uses that month's final payday, not the following month", () => {
  const data=cloneInitialFinanceData();
  data.referenceDate="2026-08-26";
  data.settings={cycleMode:"pay_cycle",payday:24,isConfigured:true};
  data.contractExitPlan={contractEndDate:"2026-09-07",expectedSalary:1,expectedSaving:0,bpjsOpeningBalance:0,bpjsContribution:0};
  const projection=getContractExitProjection(data);
  assert.equal(projection.at(-1)?.cycleStartDate,"2026-09-24");
});

test("payment suggestion uses the unpaid cycle plan for this debt and caps it at the current balance", () => {
  const data = cloneInitialFinanceData();
  data.settings = { cycleMode: "pay_cycle", payday: 25, isConfigured: true, cycleStarts: { "2026-12": "2026-12-23" } };
  data.debts = [{ id: "loan", accountId: "liability", providerName: "Loan", type: "personal_loan", monthlyPayment: 450_000 }];
  data.debtPaymentPlans = [{ debtId: "loan", cycleStartDate: "2026-12-25", amount: 300_000 }];
  const payment = { id: "partial", type: "transfer" as const, debtId: "loan", date: "2026-12-23", amount: 100_000, accountLabel: "Bank", entries: [] };
  data.transactions = [payment,
    { ...payment, id: "prior", date: "2026-12-22" },
    { ...payment, id: "another", debtId: "card" },
    { ...payment, id: "charge", type: "expense" },
  ];
  const suggested = (date: string, balance = 900_000) => getSuggestedDebtPayment(data, "loan", date, balance);
  assert.equal(suggested("2026-12-22"), 0);
  assert.equal(suggested("2026-12-23"), 200_000);
  assert.equal(suggested("2027-01-24", 75_000), 75_000);
  assert.equal(suggested("2027-01-25"), 0);
  assert.equal(suggested(""), 0);
  data.transactions.push({ ...payment, id: "rest", amount: 200_000 });
  assert.equal(suggested("2026-12-23"), 0);
  data.transactions.push({ ...payment, id: "extra" });
  assert.equal(suggested("2026-12-23"), 0);
});

test("daily expenses follow transaction date and type, edits, deletions, and the selected cycle", () => {
  const data = cloneInitialFinanceData();
  const today = "2026-11-27";
  const cycle = getFinancialPeriod(data.settings, today);
  const bill = { id: "bill", type: "expense" as const, amount: 150_000, date: today, categoryId: "bills", entries: [], accountLabel: "Credit card" };
  data.transactions = [bill, { ...bill, id: "meal", categoryId: "food", amount: 28_000 },
    { ...bill, id: "yesterday", date: "2026-11-26" }, { ...bill, id: "salary", type: "income" },
    { ...bill, id: "transfer", type: "transfer" }, { ...bill, id: "payment", type: "transfer", debtId: "loan" },
    { ...bill, id: "buy", type: "investment", investmentActivity: "buy" }];
  assert.equal(getDailyExpenses(data.transactions, today, cycle), 178_000);
  data.transactions[0] = { ...bill, amount: 100_000 };
  assert.equal(getDailyExpenses(data.transactions, today, cycle), 128_000);
  assert.equal(getDailyExpenses(data.transactions.slice(1), today, cycle), 28_000);
  assert.equal(getDailyExpenses([], today, cycle), 0);
  assert.equal(getDailyExpenses(data.transactions, today, getFinancialPeriod(data.settings, "2026-12-01")), null);
});

test("weekly expenses partition a calendar month including its partial weeks and track edited records", () => {
  const data = cloneInitialFinanceData();
  const range = getFinancialPeriod(data.settings, "2026-11-15");
  const expense = { id: "bill", type: "expense" as const, date: "2026-11-01", amount: 50_000, accountLabel: "Bank", entries: [] };
  data.transactions = [expense, { ...expense, id: "food", date: "2026-11-30" },
    { ...expense, id: "next", date: "2026-12-01" }, { ...expense, id: "old", date: "2026-10-31" },
    { ...expense, id: "pay", type: "transfer", debtId: "loan" }, { ...expense, id: "buy", type: "investment" }];
  const buckets = () => getWeeklyExpenses(data.transactions, range, "2026-12-01", 0).weeks;
  assert.equal(buckets().length, 6);
  assert.deepEqual(buckets()[0], { startDate: "2026-11-01", endDate: "2026-11-01", amount: 50_000 });
  assert.deepEqual(buckets().at(-1), { startDate: "2026-11-30", endDate: "2026-11-30", amount: 50_000 });
  assert.deepEqual(buckets().map(week => week.amount), [50_000, 0, 0, 0, 0, 50_000]);
  data.transactions[0] = { ...expense, date: "2026-11-06", amount: 100_000 };
  data.transactions.splice(1, 1);
  assert.equal(buckets()[1].amount, 100_000);
  assert.equal(buckets().reduce((sum, week) => sum + week.amount, 0), getPeriodSummary(data, range).expenseTotal);
});

test("six-week windows cross years without overlap and stop at the earliest expense", () => {
  const today = "2027-01-03";
  const tx = { id: "old", type: "expense" as const, date: "2026-11-22", amount: 25_000, accountLabel: "Bank", entries: [] };
  const newest = getWeeklyExpenses([tx], null, today, 0);
  const oldest = getWeeklyExpenses([tx], null, today, 9);
  assert.equal(newest.weeks[0].startDate, "2026-11-23");
  assert.equal(newest.weeks[5].endDate, today);
  assert.equal(oldest.weeks[5].endDate, tx.date);
  assert.equal(oldest.weeks[5].amount, tx.amount);
  assert.equal(oldest.currentPage, 1);
  assert.equal(oldest.lastPage, 1);
  assert.equal(getWeeklyExpenses([], null, today, 0).hasExpenses, false);
});

test("shortfalls roll only after close, preserve B/C, split at the last installment and recompute after late edits", () => {
  const data = cloneInitialFinanceData();
  data.settings = {cycleMode:"pay_cycle",payday:25,isConfigured:true,cycleStarts:{"2026-12":"2026-12-23"}};
  data.debtPaymentPlans = ["2026-11-25","2026-12-25","2027-01-25"].map((cycleStartDate,i)=>({debtId:"L",cycleStartDate,amount:i===0?400_000:200_000}));
  const payment = {id:"p",debtId:"L",type:"transfer" as const,date:"2026-12-22",amount:50_000,accountLabel:"Bank",entries:[]};
  data.transactions=[payment];
  data.referenceDate="2026-12-22";
  assert.equal(getSuggestedDebtPayment(data,"L",data.referenceDate,750_000),350_000);
  assert.equal(getDebtSchedule(data,"L",750_000).has("2027-02"),false);
  data.referenceDate="2026-12-23";
  const remaining = (balance:number) => [...getDebtSchedule(data,"L",balance).values()].map(row=>row.unpaid);
  assert.deepEqual(remaining(750_000),[0,200_000,200_000,200_000,150_000]);
  data.referenceDate="2027-01-25";
  assert.deepEqual(remaining(750_000),[0,0,200_000,200_000,150_000,200_000]);
  // D was generated at 200k and E at 150k. A partial payment in D leaves E at 150k.
  data.transactions=[payment, ...["2026-12-25","2027-01-25","2027-02-25"].map((date,i)=>({...payment,id:"tail-"+i,date,amount:i===2?50_000:200_000}))];
  data.referenceDate="2027-03-25";
  const tail=getDebtSchedule(data,"L",300_000);
  assert.equal(tail.get("2027-03")?.unpaid,150_000);
  assert.equal(tail.get("2027-04")?.unpaid,150_000);
  data.referenceDate="2026-12-23";
  data.transactions=[{...payment,amount:450_000}];
  assert.deepEqual(remaining(350_000),[0,200_000,150_000]);
  data.transactions=[];
  assert.deepEqual(remaining(800_000),[0,200_000,200_000,200_000,200_000]);
  data.transactions=[{...payment,amount:400_000}];
  assert.deepEqual(remaining(400_000),[0,200_000,200_000]);
  assert.deepEqual(remaining(400_000),remaining(400_000));
});

test("a January cycle beginning in December uses the new annual template or zero alongside cross-year debt", () => {
  const data=cloneInitialFinanceData();
  data.settings={cycleMode:"pay_cycle",payday:1,isConfigured:true,cycleStarts:{"2027-01":"2026-12-30"}};
  data.referenceDate="2026-12-30";
  data.accounts.push({id:"liability",name:"Loan",type:"liability",subtype:"personal_loan",openingBalance:200000,icon:"bank-card",color:"rose"});
  data.debts=[{id:"L",accountId:"liability",providerName:"Loan",type:"personal_loan"}];
  data.debtPaymentPlans=[{debtId:"L",cycleStartDate:"2027-01-01",amount:200000}];
  const plan={year:2026,startCycleDate:"2026-01-01",endCycleDate:"2026-12-01",incomeCategoryId:"salary",expectedIncome:8000000,items:[{id:"a",name:"Rent",amount:100,sortOrder:1}],cycleOverrides:[]};
  data.financialPlans=[plan];
  let jan=getFinancialPlanCycleSummaries(data,2027)[0];
  assert.equal(jan.expectedIncome,0); assert.equal(jan.bills.length,0); assert.equal(jan.debtTotal,200000);
  data.financialPlans.push({...plan,year:2027,startCycleDate:"2027-01-01",endCycleDate:"2027-12-01",expectedIncome:9000000,items:[]});
  jan=getFinancialPlanCycleSummaries(data,2027)[0];
  assert.equal(jan.expectedIncome,9000000); assert.equal(getFinancialPlanCycleSummaries(data,2026)[0].expectedIncome,8000000);
});
