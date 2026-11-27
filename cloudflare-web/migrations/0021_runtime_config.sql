-- 0021: Signed-off remote runtime configuration.
-- Small catalog/copy/feature changes can be applied without a desktop rebuild. The value is
-- strictly allowlisted by the Worker and contains no HTML, code, or executable names.
INSERT OR IGNORE INTO system_state (key, value) VALUES (
  'runtime_config',
  '{"schemaVersion":1,"updatedAt":"","announcement":{"active":false,"id":"","tone":"info","title":"","body":"","href":""},"features":{"videoQuests":true,"larpStudio":true,"runners":true,"diagnostics":true,"setupGuide":true},"catalogOverrides":[],"maintenance":{"active":false,"message":""}}'
);
