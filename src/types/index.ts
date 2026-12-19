export interface LoginPayload {
  email: string;
  password: string;
  locale?: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  locale?: string;
}

export interface LoginResponseDTO {
  accessToken?: string;
  refreshToken?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  isRegistrationComplete?: boolean;
  isEmailVerified?: boolean;
  isAdminUser?: boolean;
}

export interface Pagination<T> {
  currentPage: number;
  pageSize: number;
  totalPages: number;
  totalItems: number;
  data: T[];
}

export type GetAllParams = {
  page?: number;
  pageSize?: number;
  orderBy?: string;
  order?: "asc" | "desc";
  type?: string;
  year?: number;
  month?: number;
};

export interface Envelopes {
  id: string;
  name: string;
  color: string;
  percentage: number;
  amount?: number;
  minAmount?: number;
  used?: number;
  order?: number;
  userId?: string;
}

export interface EnvelopesPost extends Omit<Envelopes, "id"> {}

export type TransactionsStatus =
  | "transaction.status.pending"
  | "transaction.status.completed"
  | "transaction.status.overdue"
  | "transaction.status.cancelled";

export const allTransactionsStatus: TransactionsStatus[] = [
  "transaction.status.pending",
  "transaction.status.completed",
  "transaction.status.overdue",
  "transaction.status.cancelled",
];

export type PaymentMethod =
  | "envelope.transaction.payment_method.CreditCard"
  | "envelope.transaction.payment_method.DebitCard"
  | "envelope.transaction.payment_method.Cash"
  | "envelope.transaction.payment_method.BankTransfer"
  | "envelope.transaction.payment_method.DirectDebit"
  | "envelope.transaction.payment_method.Pix"
  | "envelope.transaction.payment_method.Reallocation"
  | "envelope.transaction.payment_method.Ticket";

export const allPaymentMethod: PaymentMethod[] = [
  "envelope.transaction.payment_method.CreditCard",
  "envelope.transaction.payment_method.DebitCard",
  "envelope.transaction.payment_method.Cash",
  "envelope.transaction.payment_method.BankTransfer",
  "envelope.transaction.payment_method.DirectDebit",
  "envelope.transaction.payment_method.Pix",
  "envelope.transaction.payment_method.Reallocation",
  "envelope.transaction.payment_method.Ticket",
];

export type TransactionsType = "Credit" | "Debit";

export const allTransactionsType: TransactionsType[] = ["Credit", "Debit"];

export interface TransactionEntry {
  id?: string;
  transactionId?: string;
  amount: number | string;
  date: string;
  note?: string;
  status?: TransactionsStatus;
  paymentMethod?: PaymentMethod;
  creditCardId?: string;
  creditCardName?: string;
}

export interface TransactionSplitInput {
  groupId: string;
  participantUserId: string;
  amount: number;
  percentage?: number;
}

export interface TransactionSplitParticipant {
  id: string;
  participantUserId: string;
  participantName: string;
  amount: number;
  percentage?: number | null;
  status: "pending" | "paid";
  paidAt?: string | null;
}

export interface TransactionSplitInfo {
  role: "owner" | "participant";
  ownerName?: string;
  participants?: TransactionSplitParticipant[];
}

export interface Transactions {
  id: string;
  creditCardId?: string;
  creditCardName?: string;
  envelopeId: string;
  description: string;
  amount: string;
  paymentMethod?: PaymentMethod;
  date: string | null;
  referenceYear?: number;
  referenceMonth?: number;
  type: TransactionsType;
  status: TransactionsStatus;
  isTranslatable?: boolean;
  entries?: TransactionEntry[];
  splitInfo?: TransactionSplitInfo;
}

export interface TransactionsPost extends Omit<Transactions, "id"> {
  splits?: TransactionSplitInput[];
}

export interface TransactionsUpdateStatus {
  id: string;
  status: TransactionsStatus;
  creditCardName?: string;
  isTranslatable?: boolean;
}

export interface Incomes {
  id: string;
  description: string;
  amount: string;
  paymentDay: string;
}

export interface IncomesTotal {
  total: number;
}

export interface IncomesPost extends Omit<Incomes, "id"> {}

export interface ProcessedIncomes {
  id: string;
  description: string;
  month: string;
  year: string;
  day: string;
  totalIncomeProcessed: string;
  isSplitted: boolean;
  envelopeId?: string;
  isPendingAllocation?: boolean;
}

export interface ProcessedIncomesPayload extends Omit<ProcessedIncomes, "id"> {}

export interface ProcessedIncomesResponse {
  month: number;
  year: number;
  day: number;
  totalIncomeProcessed: number;
  isSplitted: boolean;
  envelopeId?: string;
}

export interface ProcessedIncomesTotal {
  total: number;
}

export type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface ProcessedIncomesMonthResponse {
  [year: number]: Month[];
}

export interface Goals {
  id: string;
  description: string;
  amount: string | number;
  amountTotal: string | number;
  percentage: string | number;
  deadline: number;
  monthYear: boolean;
}

export interface GoalsPost extends Omit<Goals, "id"> {}

export type DebtsStatus =
  | "debt.status.pending"
  | "debt.status.paid"
  | "debt.status.overdue";

export type DebtType =
  | "Loan"
  | "Financing"
  | "CreditCard"
  | "Installment"
  | "Overdraft"
  | "Personal"
  | "Taxes"
  | "Other";

export const allDebtTypes: DebtType[] = [
  "Loan",
  "Financing",
  "CreditCard",
  "Installment",
  "Overdraft",
  "Personal",
  "Taxes",
  "Other",
];

export interface Debts {
  id: string;
  envelopeId?: string;
  description: string;
  amount: string;
  installmentsTotal: string;
  installmentsPaid: string;
  paymentDay: string;
  status: DebtsStatus;
  debtType?: DebtType;
  creditCardId?: string | null;
  startDate?: string | null;
}

export interface DebtsPost extends Omit<Debts, "id" | "paymentDay"> {
  paymentDay?: string;
}

export interface DebtSummary {
  totalDebt: number;
  totalPaid: number;
  totalRemaining: number;
}

export interface FixedExpenses {
  id: string;
  envelopeId: string;
  description: string;
  amount: string;
  paymentDay: string;
  paymentMethod?: PaymentMethod;
  creditCardId?: string;
  creditCardName?: string;
}

export interface FixedExpensesPost extends Omit<FixedExpenses, "id" | "creditCardName"> {}

export type Flags =
  | "Visa"
  | "Mastercard"
  | "Elo"
  | "Hipercard"
  | "American Express"
  | "Diners Club";

export const allFlags: Flags[] = [
  "Visa",
  "Mastercard",
  "Elo",
  "Hipercard",
  "American Express",
  "Diners Club",
];

export type CardType = "Credit" | "Debit" | "Both";

export const allCardTypes: CardType[] = ["Credit", "Debit", "Both"];

export interface CreditCards {
  id: string;
  name: string;
  flag: Flags;
  type?: CardType;
  closingDay?: number | null;
  dueDay?: number | null;
  color?: string | null;
  active?: boolean;
  userId?: string;
}

export interface CreditCardsPost extends Omit<CreditCards, "id" | "active" | "userId"> {}

export function filterCardsByPaymentMethod(
  cards: CreditCards[],
  paymentMethod?: string
): CreditCards[] {
  if (paymentMethod === "envelope.transaction.payment_method.CreditCard") {
    return cards.filter((c) => !c.type || c.type === "Credit" || c.type === "Both");
  }
  if (paymentMethod === "envelope.transaction.payment_method.DebitCard") {
    return cards.filter((c) => c.type === "Debit" || c.type === "Both");
  }
  return [];
}

export interface AnalyticsCurrentEnvelopes {
  labels: string[];
  colors: string[];
  values: number[];
  subValues: number[];
  pureValues: number[];
}

export interface AnalyticsEnvelopesByYear {
  categories: string[];
  series: {
    name: string;
    data: number[];
  }[];
}

export interface AnalyticsEnvelopesMonthOverview {
  title: string;
  total: number;
  icon: "CallMadeIcon" | "SavingsIcon" | "SouthEastIcon" | "AttachMoneyIcon";
  color: "primary" | "secondary" | "info" | "warning" | "success" | "error";
}

// ─── Notifications ────────────────────────────────────────────────────────────

export type NotificationType =
  | "group_invite"
  | "group_invite_accepted"
  | "group_invite_rejected"
  | "item_shared"
  | "group_transfer_received"
  | "bill_split_received"
  | "bill_split_paid";

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, any> | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsListResponse {
  items: NotificationItem[];
  unreadCount: number;
  total: number;
}

// ─── Groups, Sharing & Transfers ──────────────────────────────────────────────

export type GroupMemberRole = "owner" | "member";
export type GroupMemberStatus = "pending" | "accepted" | "rejected";
export type SharedResourceType =
  | "budget"
  | "envelope"
  | "credit_card"
  | "transaction"
  | "fixed_expense"
  | "debt"
  | "goal"
  | "income";

export interface GroupMemberDTO {
  id: string;
  groupId: string;
  userId: string;
  name: string;
  email: string;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  invitedById?: string | null;
  invitedByName?: string;
  createdAt: string;
}

export interface GroupDTO {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  ownerName?: string;
  memberCount: number;
  members: GroupMemberDTO[];
  createdAt: string;
}

export interface GroupInvitationDTO {
  id: string;
  groupId: string;
  groupName: string;
  groupDescription: string | null;
  invitedById?: string | null;
  invitedByName?: string;
  createdAt: string;
}

export interface GroupShareDTO {
  id: string;
  groupId: string;
  groupName?: string;
  ownerUserId: string;
  ownerName?: string;
  ownerEmail?: string;
  targetUserId: string | null;
  targetUserName?: string | null;
  targetUserEmail?: string | null;
  shareWithAll: boolean;
  resourceType: SharedResourceType;
  resourceId: string;
  resourceLabel?: string;
  includeTransactions?: boolean;
  createdAt: string;
}

export interface SharedEnvelopeDataDTO extends Envelopes {
  transactions: Transactions[];
  totalIn?: number;
  totalOut?: number;
  includeTransactions?: boolean;
}

export interface SharedTransactionDataDTO extends Transactions {
  envelopeName?: string;
  envelopeColor?: string;
}

export interface SharedFixedExpenseDataDTO extends FixedExpenses {
  envelopeName?: string;
  envelopeColor?: string;
}

export interface SharedGoalDataDTO extends Goals {
  savedAmount?: number;
  cumulativeTotal?: number;
}

export interface SharedBudgetDataDTO {
  monthOverview: AnalyticsEnvelopesMonthOverview[];
  envelopesByYear: AnalyticsEnvelopesByYear;
  currentEnvelopes: AnalyticsCurrentEnvelopes;
  upcomingPending: Transactions[];
  envelopes: Envelopes[];
}

export interface SharedIncomeDataDTO {
  items: ProcessedIncomes[];
  total: number;
  envelopes: Envelopes[];
}

export interface SharedAllEnvelopesDataDTO {
  all: true;
  envelopes: SharedEnvelopeDataDTO[];
}

export interface SharedAllDebtsDataDTO {
  all: true;
  debts: Debts[];
}

export interface SharedAllGoalsDataDTO {
  all: true;
  goals: Goals[];
  cumulativeTotal: number;
}

export interface SharedCreditCardDataDTO extends CreditCards {
  monthlyTotal: number;
  transactionCount: number;
  includeTransactions: boolean;
  transactions: Transactions[];
  envelopes?: Envelopes[];
}

export interface SharedAllCreditCardsDataDTO {
  all: true;
  cards: SharedCreditCardDataDTO[];
  envelopes: Envelopes[];
}

export interface HydratedGroupShareDTO extends GroupShareDTO {
  data:
    | SharedBudgetDataDTO
    | SharedIncomeDataDTO
    | SharedAllEnvelopesDataDTO
    | SharedAllCreditCardsDataDTO
    | SharedCreditCardDataDTO
    | SharedAllDebtsDataDTO
    | SharedAllGoalsDataDTO
    | SharedEnvelopeDataDTO
    | SharedTransactionDataDTO
    | SharedFixedExpenseDataDTO
    | Debts
    | SharedGoalDataDTO;
}

export interface GroupSharesResponseDTO {
  sharedWithMe: HydratedGroupShareDTO[];
  myShares: GroupShareDTO[];
}

export interface GroupTransferDTO {
  id: string;
  groupId: string;
  fromUserId: string;
  fromUserName?: string;
  toUserId: string;
  toUserName?: string;
  fromEnvelopeId: string | null;
  fromEnvelopeName?: string;
  transactionId: string | null;
  processedIncomeId: string | null;
  amount: number;
  description: string;
  month: number;
  year: number;
  createdAt: string;
}

export interface CreateGroupPayload {
  name: string;
  description?: string | null;
}

export interface UpdateGroupPayload {
  name?: string;
  description?: string | null;
}

export interface ShareResourcePayload {
  resourceType: SharedResourceType;
  resourceId: string;
  shareWithAll?: boolean;
  targetUserIds?: string[] | null;
  includeTransactions?: boolean;
}

export interface TransferGroupFundsPayload {
  toUserId: string;
  fromEnvelopeId: string;
  amount: number;
  year: number;
  month: number;
  description?: string;
}
