-- Bills now expire a fixed time after creation, so the daily cleanup looks at created_at.
DROP INDEX bills_updated;
CREATE INDEX bills_created ON bills (created_at);
