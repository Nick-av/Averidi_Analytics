-- Extend append-only mutation evidence to persistent outbox resources introduced after the prior audit coverage migration.
-- The existing trigger records resource identity and changed field names only; it does not store row values.
CREATE TRIGGER "dashboard_mutation_evidence"
AFTER INSERT OR UPDATE OR DELETE ON "DashboardAffiliateDelivery"
FOR EACH ROW EXECUTE FUNCTION dashboard_record_mutation();

CREATE TRIGGER "dashboard_mutation_evidence"
AFTER INSERT OR UPDATE OR DELETE ON "DashboardEmailNotification"
FOR EACH ROW EXECUTE FUNCTION dashboard_record_mutation();

CREATE TRIGGER "dashboard_mutation_evidence"
AFTER INSERT OR UPDATE OR DELETE ON "DashboardAdminSubscriptionChange"
FOR EACH ROW EXECUTE FUNCTION dashboard_record_mutation();
