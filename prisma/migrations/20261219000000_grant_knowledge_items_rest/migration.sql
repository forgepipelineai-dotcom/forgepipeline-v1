-- Grant REST API access to knowledge_items for Supabase roles
-- Needed for conversation-init webhook to fetch M1 prices via service_role

GRANT SELECT ON knowledge_items TO service_role;
GRANT SELECT ON knowledge_items TO authenticated;
GRANT SELECT ON knowledge_items TO anon;
