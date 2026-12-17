-- K-PLT-094: device role. Existing codes and tokens are managers (provisional, checklist M7-1):
-- until now every paired device was a store workstation set up by the owner.
-- Roles: manager (may issue mobile setup codes), register, mobile.
ALTER TABLE pairing_codes ADD COLUMN role text NOT NULL DEFAULT 'manager'
  CHECK (role IN ('manager', 'register', 'mobile'));
ALTER TABLE device_tokens ADD COLUMN role text NOT NULL DEFAULT 'manager'
  CHECK (role IN ('manager', 'register', 'mobile'));
