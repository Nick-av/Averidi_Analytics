-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "companyName" TEXT,
    "industry" TEXT,
    "country" TEXT,
    "phone" TEXT,
    "role" TEXT NOT NULL DEFAULT 'CUSTOMER',
    "passwordHash" TEXT,
    "emailVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "crmNotes" TEXT,
    "lastContactAt" TIMESTAMP(3),
    "nextFollowUpAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NdaDocument" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "leadId" TEXT,
    "counterpartyName" TEXT NOT NULL,
    "counterpartyEmail" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
    "signedByAveridiAt" TIMESTAMP(3),
    "signedByCustomerAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "recipientEmail" TEXT,
    "supersededAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NdaDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Service" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "turnaround" TEXT NOT NULL,
    "inputs" TEXT NOT NULL DEFAULT '[]',
    "deliverables" TEXT NOT NULL DEFAULT '[]',
    "suitableFor" TEXT NOT NULL DEFAULT '[]',
    "process" TEXT NOT NULL DEFAULT '[]',
    "faq" TEXT NOT NULL DEFAULT '[]',
    "requiredInfo" TEXT NOT NULL DEFAULT '[]',
    "supportedFileTypes" TEXT NOT NULL DEFAULT '[]',
    "maxFileSizeMb" INTEGER NOT NULL DEFAULT 25,
    "orderQuestionnaire" TEXT NOT NULL DEFAULT '[]',
    "relatedServiceSlugs" TEXT NOT NULL DEFAULT '[]',
    "portfolioExamples" TEXT NOT NULL DEFAULT '[]',
    "seoTitle" TEXT,
    "metaDescription" TEXT,
    "customOrderAvailable" BOOLEAN NOT NULL DEFAULT true,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioItem" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "imageUrl" TEXT,
    "caseStudy" TEXT NOT NULL DEFAULT '{}',
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Article" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "featuredImageUrl" TEXT,
    "excerpt" TEXT,
    "relatedSlugs" TEXT NOT NULL DEFAULT '[]',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "seoTitle" TEXT,
    "metaDescription" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Article_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderSequence" (
    "id" TEXT NOT NULL,
    "nextNumber" INTEGER NOT NULL,

    CONSTRAINT "OrderSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "accessToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID',
    "paymentSessionId" TEXT,
    "workStatus" TEXT NOT NULL DEFAULT 'DATA_REQUIRED',
    "projectInfo" TEXT NOT NULL,
    "questionnaireResponses" TEXT NOT NULL DEFAULT '{}',
    "deadlinePreference" TEXT NOT NULL DEFAULT 'STANDARD',
    "requestedDeadline" TIMESTAMP(3),
    "confirmedDeadline" TIMESTAMP(3),
    "commencedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "projectDataRetentionDueAt" TIMESTAMP(3),
    "projectDataRetentionHoldAt" TIMESTAMP(3),
    "projectDataRetentionHoldReason" TEXT,
    "projectDataDeletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataDeletionRequest" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolutionNote" TEXT,

    CONSTRAINT "DataDeletionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeadlineExtension" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "previousDeadline" TIMESTAMP(3),
    "proposedDeadline" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "DeadlineExtension_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "serviceSlugSnapshot" TEXT NOT NULL,
    "serviceNameSnapshot" TEXT NOT NULL,
    "optionName" TEXT,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "billingType" TEXT NOT NULL DEFAULT 'ONE_TIME',
    "turnaroundSnapshot" TEXT NOT NULL,
    "questionnaireResponses" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "File" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "File_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "senderRole" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "fileId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deliverable" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'DELIVERED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Deliverable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Revision" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "deliverableId" TEXT,
    "request" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Revision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orderId" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminNotification" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "orderId" TEXT,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "companyName" TEXT,
    "country" TEXT,
    "source" TEXT NOT NULL DEFAULT 'website',
    "inquiryType" TEXT NOT NULL DEFAULT 'GENERAL',
    "problem" TEXT,
    "dataAvailable" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quote" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "leadId" TEXT,
    "userId" TEXT,
    "serviceId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "amountCents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "validUntil" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT,
    "email" TEXT,
    "orderId" TEXT,
    "quoteId" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentRecord" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "invoiceId" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'stripe',
    "providerId" TEXT,
    "providerPaymentIntentId" TEXT,
    "amount" INTEGER NOT NULL,
    "refundedAmountCents" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "orderItemId" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'stripe',
    "providerSubscriptionId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "amount" INTEGER NOT NULL,
    "amountCents" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "cancelRequestedAt" TIMESTAMP(3),
    "cancelEffectiveAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyCycle" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DATA_REQUESTED',
    "providerInvoiceId" TEXT,
    "amountPaidCents" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "dataReceivedAt" TIMESTAMP(3),
    "waitingForCustomerAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "dataDeletedAt" TIMESTAMP(3),
    "serviceIssueAt" TIMESTAMP(3),
    "serviceIssueReason" TEXT,
    "resolutionType" TEXT,
    "resolutionNote" TEXT,
    "resolutionRecordedAt" TIMESTAMP(3),
    "resolutionCompletedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "orderId" TEXT,
    "requesterName" TEXT,
    "requesterEmail" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "event" TEXT NOT NULL,
    "path" TEXT,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalyticsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT,
    "consentType" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "version" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefundRequest" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "userId" TEXT,
    "orderNumber" INTEGER NOT NULL DEFAULT 0,
    "customerEmail" TEXT NOT NULL DEFAULT '',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "paidAmountCents" INTEGER NOT NULL DEFAULT 0,
    "policyPercentage" INTEGER NOT NULL DEFAULT 0,
    "policyAmountCents" INTEGER NOT NULL DEFAULT 0,
    "approvedAmountCents" INTEGER,
    "refundedAmountCents" INTEGER,
    "providerRefundId" TEXT,
    "paymentRecordId" TEXT,
    "decisionReason" TEXT,
    "exceptionReason" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefundRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CycleFile" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'INPUT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CycleFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceCost" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "recurring" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "orderId" TEXT,
    "minutes" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthRateLimit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "windowStartedAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthRateLimit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsWorkspace" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Business Analytics',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "retentionDueAt" TIMESTAMP(3),

    CONSTRAINT "AnalyticsWorkspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsDataset" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "periodMode" TEXT NOT NULL DEFAULT 'DATE_FIELD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalyticsDataset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystDatasetRelationship" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "fromDatasetId" TEXT NOT NULL,
    "toDatasetId" TEXT NOT NULL,
    "fromField" TEXT NOT NULL,
    "toField" TEXT NOT NULL,
    "cardinality" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'VERIFIED',
    "evidenceJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystDatasetRelationship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsDatasetVersion" (
    "id" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "sourceCycleId" TEXT NOT NULL,
    "sourceFileId" TEXT NOT NULL,
    "sourceFileName" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "columnsJson" TEXT NOT NULL,
    "profileJson" TEXT NOT NULL DEFAULT '{}',
    "sourcePath" TEXT,
    "cleaningJson" TEXT NOT NULL DEFAULT '[]',
    "semanticJson" TEXT NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'PENDING_MAPPING',
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),

    CONSTRAINT "AnalyticsDatasetVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalyticsField" (
    "id" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "semanticKey" TEXT,
    "dataType" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'DIMENSION',
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalyticsField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystMetric" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fieldName" TEXT NOT NULL,
    "aggregation" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT 'NUMBER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystConversation" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'New analysis',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "evidenceJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalystMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystRun" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "intentJson" TEXT NOT NULL,
    "resultJson" TEXT NOT NULL,
    "limitationsJson" TEXT NOT NULL DEFAULT '[]',
    "model" TEXT,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalystRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystUsage" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "questions" INTEGER NOT NULL DEFAULT 0,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "modelRuns" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystInsight" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "previousVersionId" TEXT,
    "metricId" TEXT,
    "source" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "evidenceJson" TEXT NOT NULL,
    "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalystInsight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystAlertRule" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "condition" TEXT NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystAlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystAlertEvent" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "previousVersionId" TEXT,
    "value" DOUBLE PRECISION NOT NULL,
    "previousValue" DOUBLE PRECISION,
    "percentChange" DOUBLE PRECISION,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "evidenceJson" TEXT NOT NULL,
    "notifiedAt" TIMESTAMP(3),
    "acknowledgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalystAlertEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystSummarySchedule" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "cadence" TEXT NOT NULL DEFAULT 'MONTHLY',
    "dayOfMonth" INTEGER NOT NULL DEFAULT 1,
    "dayOfWeek" INTEGER NOT NULL DEFAULT 1,
    "hourUtc" INTEGER NOT NULL DEFAULT 14,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3),
    "lastRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystSummarySchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystSummary" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT,
    "datasetVersionId" TEXT,
    "period" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "evidenceJson" TEXT NOT NULL,
    "sourceVersionIdsJson" TEXT NOT NULL DEFAULT '[]',
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalystSummary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystForecast" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "horizon" INTEGER NOT NULL DEFAULT 3,
    "method" TEXT NOT NULL DEFAULT 'LINEAR_TREND',
    "status" TEXT NOT NULL DEFAULT 'READY',
    "resultJson" TEXT NOT NULL,
    "evaluationJson" TEXT NOT NULL DEFAULT '{}',
    "limitationsJson" TEXT NOT NULL DEFAULT '[]',
    "sourceVersionIdsJson" TEXT NOT NULL DEFAULT '[]',
    "refreshedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystForecast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystScenario" (
    "id" TEXT NOT NULL,
    "forecastId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "adjustmentPercent" DOUBLE PRECISION NOT NULL,
    "resultJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystScenario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystAnomaly" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'ROBUST_MAD',
    "score" DOUBLE PRECISION NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "expected" DOUBLE PRECISION,
    "evidenceJson" TEXT NOT NULL,
    "sourceVersionIdsJson" TEXT NOT NULL DEFAULT '[]',
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalystAnomaly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystPredictiveModel" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "targetField" TEXT NOT NULL,
    "predictorField" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'SIMPLE_LINEAR_REGRESSION',
    "problemType" TEXT NOT NULL DEFAULT 'REGRESSION',
    "featureFieldsJson" TEXT NOT NULL DEFAULT '[]',
    "modelCardJson" TEXT NOT NULL DEFAULT '{}',
    "resultJson" TEXT NOT NULL,
    "evaluationJson" TEXT NOT NULL,
    "limitationsJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystPredictiveModel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystModelJob" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "datasetVersionId" TEXT NOT NULL,
    "targetField" TEXT NOT NULL,
    "usagePeriod" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AnalystModelJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystGoal" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "metricId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target" DOUBLE PRECISION NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystDataSource" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "datasetId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'WEBHOOK',
    "secretHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastReceivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnalystDataSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnalystDataReceipt" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "idempotencyKeyHash" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "datasetVersionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnalystDataReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderDocument" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentReceipt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'stripe',
    "providerPaymentId" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3) NOT NULL,
    "name" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/pdf',
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "NdaDocument_userId_createdAt_idx" ON "NdaDocument"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "NdaDocument_leadId_createdAt_idx" ON "NdaDocument"("leadId", "createdAt");

-- CreateIndex
CREATE INDEX "NdaDocument_userId_source_version_idx" ON "NdaDocument"("userId", "source", "version");

-- CreateIndex
CREATE INDEX "NdaDocument_leadId_source_version_idx" ON "NdaDocument"("leadId", "source", "version");

-- CreateIndex
CREATE INDEX "NdaDocument_status_idx" ON "NdaDocument"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Service_slug_key" ON "Service"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioItem_slug_key" ON "PortfolioItem"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Article_slug_key" ON "Article"("slug");

-- CreateIndex
CREATE INDEX "Article_published_publishedAt_idx" ON "Article"("published", "publishedAt");

-- CreateIndex
CREATE INDEX "Article_published_category_publishedAt_idx" ON "Article"("published", "category", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Order_number_key" ON "Order"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Order_accessToken_key" ON "Order"("accessToken");

-- CreateIndex
CREATE UNIQUE INDEX "Order_paymentSessionId_key" ON "Order"("paymentSessionId");

-- CreateIndex
CREATE INDEX "DataDeletionRequest_orderId_requestedAt_idx" ON "DataDeletionRequest"("orderId", "requestedAt");

-- CreateIndex
CREATE INDEX "DataDeletionRequest_userId_requestedAt_idx" ON "DataDeletionRequest"("userId", "requestedAt");

-- CreateIndex
CREATE INDEX "DeadlineExtension_orderId_requestedAt_idx" ON "DeadlineExtension"("orderId", "requestedAt");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE INDEX "OrderItem_serviceId_idx" ON "OrderItem"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Quote_number_key" ON "Quote"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_orderItemId_key" ON "Subscription"("orderItemId");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_providerSubscriptionId_key" ON "Subscription"("providerSubscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyCycle_providerInvoiceId_key" ON "MonthlyCycle"("providerInvoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyCycle_subscriptionId_periodStart_key" ON "MonthlyCycle"("subscriptionId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "RefundRequest_providerRefundId_key" ON "RefundRequest"("providerRefundId");

-- CreateIndex
CREATE INDEX "RefundRequest_orderId_createdAt_idx" ON "RefundRequest"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "RefundRequest_userId_createdAt_idx" ON "RefundRequest"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "RefundRequest_status_idx" ON "RefundRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_tokenHash_key" ON "VerificationToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "AuthRateLimit_key_key" ON "AuthRateLimit"("key");

-- CreateIndex
CREATE INDEX "AuthRateLimit_updatedAt_idx" ON "AuthRateLimit"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalyticsWorkspace_userId_key" ON "AnalyticsWorkspace"("userId");

-- CreateIndex
CREATE INDEX "AnalyticsDataset_workspaceId_active_idx" ON "AnalyticsDataset"("workspaceId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "AnalyticsDataset_workspaceId_name_key" ON "AnalyticsDataset"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "AnalystDatasetRelationship_workspaceId_status_idx" ON "AnalystDatasetRelationship"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "AnalystDatasetRelationship_fromDatasetId_toDatasetId_idx" ON "AnalystDatasetRelationship"("fromDatasetId", "toDatasetId");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystDatasetRelationship_fromDatasetId_toDatasetId_fromFi_key" ON "AnalystDatasetRelationship"("fromDatasetId", "toDatasetId", "fromField", "toField");

-- CreateIndex
CREATE INDEX "AnalyticsDatasetVersion_sourceCycleId_idx" ON "AnalyticsDatasetVersion"("sourceCycleId");

-- CreateIndex
CREATE INDEX "AnalyticsDatasetVersion_sourceFileId_idx" ON "AnalyticsDatasetVersion"("sourceFileId");

-- CreateIndex
CREATE INDEX "AnalyticsDatasetVersion_datasetId_status_idx" ON "AnalyticsDatasetVersion"("datasetId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AnalyticsDatasetVersion_datasetId_version_key" ON "AnalyticsDatasetVersion"("datasetId", "version");

-- CreateIndex
CREATE INDEX "AnalyticsField_datasetId_approvedAt_idx" ON "AnalyticsField"("datasetId", "approvedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalyticsField_datasetId_sourceName_key" ON "AnalyticsField"("datasetId", "sourceName");

-- CreateIndex
CREATE INDEX "AnalystMetric_workspaceId_active_approvedAt_idx" ON "AnalystMetric"("workspaceId", "active", "approvedAt");

-- CreateIndex
CREATE INDEX "AnalystMetric_datasetId_active_approvedAt_idx" ON "AnalystMetric"("datasetId", "active", "approvedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystMetric_datasetId_key_key" ON "AnalystMetric"("datasetId", "key");

-- CreateIndex
CREATE INDEX "AnalystConversation_workspaceId_updatedAt_idx" ON "AnalystConversation"("workspaceId", "updatedAt");

-- CreateIndex
CREATE INDEX "AnalystMessage_conversationId_createdAt_idx" ON "AnalystMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystRun_messageId_key" ON "AnalystRun"("messageId");

-- CreateIndex
CREATE INDEX "AnalystRun_datasetVersionId_createdAt_idx" ON "AnalystRun"("datasetVersionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystUsage_workspaceId_period_key" ON "AnalystUsage"("workspaceId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystInsight_dedupeKey_key" ON "AnalystInsight"("dedupeKey");

-- CreateIndex
CREATE INDEX "AnalystInsight_workspaceId_createdAt_idx" ON "AnalystInsight"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "AnalystInsight_datasetId_createdAt_idx" ON "AnalystInsight"("datasetId", "createdAt");

-- CreateIndex
CREATE INDEX "AnalystAlertRule_workspaceId_enabled_idx" ON "AnalystAlertRule"("workspaceId", "enabled");

-- CreateIndex
CREATE INDEX "AnalystAlertRule_datasetId_enabled_idx" ON "AnalystAlertRule"("datasetId", "enabled");

-- CreateIndex
CREATE INDEX "AnalystAlertEvent_ruleId_createdAt_idx" ON "AnalystAlertEvent"("ruleId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystAlertEvent_ruleId_datasetVersionId_key" ON "AnalystAlertEvent"("ruleId", "datasetVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystSummarySchedule_workspaceId_key" ON "AnalystSummarySchedule"("workspaceId");

-- CreateIndex
CREATE INDEX "AnalystSummary_workspaceId_createdAt_idx" ON "AnalystSummary"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystSummary_workspaceId_period_key" ON "AnalystSummary"("workspaceId", "period");

-- CreateIndex
CREATE INDEX "AnalystForecast_workspaceId_updatedAt_idx" ON "AnalystForecast"("workspaceId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystForecast_datasetId_metricId_key" ON "AnalystForecast"("datasetId", "metricId");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystScenario_forecastId_name_key" ON "AnalystScenario"("forecastId", "name");

-- CreateIndex
CREATE INDEX "AnalystAnomaly_workspaceId_createdAt_idx" ON "AnalystAnomaly"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystAnomaly_datasetVersionId_metricId_method_key" ON "AnalystAnomaly"("datasetVersionId", "metricId", "method");

-- CreateIndex
CREATE INDEX "AnalystPredictiveModel_workspaceId_updatedAt_idx" ON "AnalystPredictiveModel"("workspaceId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystPredictiveModel_datasetId_targetField_predictorField_key" ON "AnalystPredictiveModel"("datasetId", "targetField", "predictorField", "method");

-- CreateIndex
CREATE INDEX "AnalystModelJob_status_createdAt_idx" ON "AnalystModelJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AnalystModelJob_workspaceId_createdAt_idx" ON "AnalystModelJob"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "AnalystModelJob_datasetId_targetField_status_idx" ON "AnalystModelJob"("datasetId", "targetField", "status");

-- CreateIndex
CREATE INDEX "AnalystGoal_workspaceId_active_idx" ON "AnalystGoal"("workspaceId", "active");

-- CreateIndex
CREATE INDEX "AnalystGoal_metricId_active_idx" ON "AnalystGoal"("metricId", "active");

-- CreateIndex
CREATE INDEX "AnalystDataSource_datasetId_active_idx" ON "AnalystDataSource"("datasetId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystDataSource_workspaceId_name_key" ON "AnalystDataSource"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "AnalystDataReceipt_createdAt_idx" ON "AnalystDataReceipt"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnalystDataReceipt_sourceId_idempotencyKeyHash_key" ON "AnalystDataReceipt"("sourceId", "idempotencyKeyHash");

-- CreateIndex
CREATE INDEX "OrderDocument_orderId_createdAt_idx" ON "OrderDocument"("orderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderDocument_orderId_type_key" ON "OrderDocument"("orderId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentReceipt_providerPaymentId_key" ON "PaymentReceipt"("providerPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentReceipt_receiptNumber_key" ON "PaymentReceipt"("receiptNumber");

-- CreateIndex
CREATE INDEX "PaymentReceipt_userId_paidAt_idx" ON "PaymentReceipt"("userId", "paidAt");

-- CreateIndex
CREATE INDEX "PaymentReceipt_subscriptionId_paidAt_idx" ON "PaymentReceipt"("subscriptionId", "paidAt");

-- AddForeignKey
ALTER TABLE "NdaDocument" ADD CONSTRAINT "NdaDocument_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NdaDocument" ADD CONSTRAINT "NdaDocument_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataDeletionRequest" ADD CONSTRAINT "DataDeletionRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataDeletionRequest" ADD CONSTRAINT "DataDeletionRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeadlineExtension" ADD CONSTRAINT "DeadlineExtension_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "File" ADD CONSTRAINT "File_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "File"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deliverable" ADD CONSTRAINT "Deliverable_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Revision" ADD CONSTRAINT "Revision_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Revision" ADD CONSTRAINT "Revision_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "Deliverable"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminNotification" ADD CONSTRAINT "AdminNotification_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRecord" ADD CONSTRAINT "PaymentRecord_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentRecord" ADD CONSTRAINT "PaymentRecord_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyCycle" ADD CONSTRAINT "MonthlyCycle_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsEvent" ADD CONSTRAINT "AnalyticsEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CycleFile" ADD CONSTRAINT "CycleFile_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MonthlyCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationToken" ADD CONSTRAINT "VerificationToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceCost" ADD CONSTRAINT "ServiceCost_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsWorkspace" ADD CONSTRAINT "AnalyticsWorkspace_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsDataset" ADD CONSTRAINT "AnalyticsDataset_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystDatasetRelationship" ADD CONSTRAINT "AnalystDatasetRelationship_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystDatasetRelationship" ADD CONSTRAINT "AnalystDatasetRelationship_fromDatasetId_fkey" FOREIGN KEY ("fromDatasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystDatasetRelationship" ADD CONSTRAINT "AnalystDatasetRelationship_toDatasetId_fkey" FOREIGN KEY ("toDatasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsDatasetVersion" ADD CONSTRAINT "AnalyticsDatasetVersion_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalyticsField" ADD CONSTRAINT "AnalyticsField_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystMetric" ADD CONSTRAINT "AnalystMetric_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystMetric" ADD CONSTRAINT "AnalystMetric_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystConversation" ADD CONSTRAINT "AnalystConversation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystMessage" ADD CONSTRAINT "AnalystMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "AnalystConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystRun" ADD CONSTRAINT "AnalystRun_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "AnalystMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystRun" ADD CONSTRAINT "AnalystRun_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystUsage" ADD CONSTRAINT "AnalystUsage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystInsight" ADD CONSTRAINT "AnalystInsight_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystInsight" ADD CONSTRAINT "AnalystInsight_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystInsight" ADD CONSTRAINT "AnalystInsight_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystInsight" ADD CONSTRAINT "AnalystInsight_previousVersionId_fkey" FOREIGN KEY ("previousVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystInsight" ADD CONSTRAINT "AnalystInsight_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAlertRule" ADD CONSTRAINT "AnalystAlertRule_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAlertRule" ADD CONSTRAINT "AnalystAlertRule_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAlertRule" ADD CONSTRAINT "AnalystAlertRule_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAlertEvent" ADD CONSTRAINT "AnalystAlertEvent_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "AnalystAlertRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAlertEvent" ADD CONSTRAINT "AnalystAlertEvent_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAlertEvent" ADD CONSTRAINT "AnalystAlertEvent_previousVersionId_fkey" FOREIGN KEY ("previousVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystSummarySchedule" ADD CONSTRAINT "AnalystSummarySchedule_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystSummary" ADD CONSTRAINT "AnalystSummary_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystSummary" ADD CONSTRAINT "AnalystSummary_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystSummary" ADD CONSTRAINT "AnalystSummary_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystForecast" ADD CONSTRAINT "AnalystForecast_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystForecast" ADD CONSTRAINT "AnalystForecast_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystForecast" ADD CONSTRAINT "AnalystForecast_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystForecast" ADD CONSTRAINT "AnalystForecast_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystScenario" ADD CONSTRAINT "AnalystScenario_forecastId_fkey" FOREIGN KEY ("forecastId") REFERENCES "AnalystForecast"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAnomaly" ADD CONSTRAINT "AnalystAnomaly_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAnomaly" ADD CONSTRAINT "AnalystAnomaly_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAnomaly" ADD CONSTRAINT "AnalystAnomaly_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystAnomaly" ADD CONSTRAINT "AnalystAnomaly_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystPredictiveModel" ADD CONSTRAINT "AnalystPredictiveModel_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystPredictiveModel" ADD CONSTRAINT "AnalystPredictiveModel_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystPredictiveModel" ADD CONSTRAINT "AnalystPredictiveModel_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystModelJob" ADD CONSTRAINT "AnalystModelJob_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystModelJob" ADD CONSTRAINT "AnalystModelJob_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystModelJob" ADD CONSTRAINT "AnalystModelJob_datasetVersionId_fkey" FOREIGN KEY ("datasetVersionId") REFERENCES "AnalyticsDatasetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystGoal" ADD CONSTRAINT "AnalystGoal_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystGoal" ADD CONSTRAINT "AnalystGoal_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystGoal" ADD CONSTRAINT "AnalystGoal_metricId_fkey" FOREIGN KEY ("metricId") REFERENCES "AnalystMetric"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystDataSource" ADD CONSTRAINT "AnalystDataSource_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "AnalyticsWorkspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystDataSource" ADD CONSTRAINT "AnalystDataSource_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "AnalyticsDataset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnalystDataReceipt" ADD CONSTRAINT "AnalystDataReceipt_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "AnalystDataSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderDocument" ADD CONSTRAINT "OrderDocument_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

