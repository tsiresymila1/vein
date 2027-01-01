CREATE TABLE "auth_users" (
    "id" INTEGER PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'user',
    "created_at" INTEGER NOT NULL
);
CREATE UNIQUE INDEX "auth_users_email_index" ON "auth_users"("email");
CREATE TABLE "auth_sessions" (
    "token" TEXT PRIMARY KEY NOT NULL,
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "expires_at" INTEGER NOT NULL
);
CREATE INDEX "auth_sessions_user_id_index" ON "auth_sessions"("user_id");
CREATE TABLE "auth_failures" (
    "email" TEXT NOT NULL,
    "at" INTEGER NOT NULL
);
CREATE INDEX "auth_failures_email_index" ON "auth_failures"("email");
CREATE TABLE "auth_links" (
    "token" TEXT PRIMARY KEY NOT NULL,
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "kind" TEXT NOT NULL,
    "expires_at" INTEGER NOT NULL
);
CREATE INDEX "auth_links_user_id_index" ON "auth_links"("user_id");
CREATE TABLE "auth_verified" (
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "at" INTEGER NOT NULL
);
CREATE UNIQUE INDEX "auth_verified_user_id_index" ON "auth_verified"("user_id");
CREATE TABLE "auth_phones" (
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "phone" TEXT NOT NULL
);
CREATE UNIQUE INDEX "auth_phones_user_id_index" ON "auth_phones"("user_id");
CREATE UNIQUE INDEX "auth_phones_phone_index" ON "auth_phones"("phone");
CREATE TABLE "auth_codes" (
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "secret" TEXT NOT NULL,
    "confirmed_at" INTEGER NOT NULL DEFAULT 0,
    "last_step" INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX "auth_codes_user_id_index" ON "auth_codes"("user_id");
CREATE TABLE "auth_spares" (
    "code" TEXT PRIMARY KEY NOT NULL,
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE
);
CREATE INDEX "auth_spares_user_id_index" ON "auth_spares"("user_id");
CREATE TABLE "auth_trusted" (
    "token" TEXT PRIMARY KEY NOT NULL,
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "expires_at" INTEGER NOT NULL
);
CREATE INDEX "auth_trusted_user_id_index" ON "auth_trusted"("user_id");
CREATE TABLE "auth_mailed" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "code" TEXT NOT NULL,
    "expires_at" INTEGER NOT NULL
);
CREATE TABLE "auth_places" (
    "token" TEXT NOT NULL REFERENCES "auth_sessions"("token") ON DELETE CASCADE,
    "since" INTEGER NOT NULL,
    "agent" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "acting" INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX "auth_places_token_index" ON "auth_places"("token");
CREATE TABLE "auth_keys" (
    "token" TEXT PRIMARY KEY NOT NULL,
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "name" TEXT NOT NULL,
    "rights" TEXT NOT NULL,
    "made_at" INTEGER NOT NULL,
    "expires_at" INTEGER NOT NULL,
    "used_at" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "auth_keys_user_id_index" ON "auth_keys"("user_id");
CREATE TABLE "auth_accounts" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "provider" TEXT NOT NULL
);
CREATE INDEX "auth_accounts_user_id_index" ON "auth_accounts"("user_id");
CREATE TABLE "auth_passkeys" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "public_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "made_at" INTEGER NOT NULL,
    "counter" INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX "auth_passkeys_user_id_index" ON "auth_passkeys"("user_id");
CREATE TABLE "auth_asks" (
    "token" TEXT PRIMARY KEY NOT NULL,
    "kind" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "expires_at" INTEGER NOT NULL
);
CREATE TABLE "auth_names" (
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "name" TEXT NOT NULL
);
CREATE UNIQUE INDEX "auth_names_user_id_index" ON "auth_names"("user_id");
CREATE UNIQUE INDEX "auth_names_name_index" ON "auth_names"("name");
CREATE TABLE "auth_bans" (
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "why" TEXT NOT NULL,
    "until" INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX "auth_bans_user_id_index" ON "auth_bans"("user_id");
CREATE TABLE "auth_orgs" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "made_at" INTEGER NOT NULL
);
CREATE UNIQUE INDEX "auth_orgs_slug_index" ON "auth_orgs"("slug");
CREATE TABLE "auth_members" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "org_id" TEXT NOT NULL REFERENCES "auth_orgs"("id") ON DELETE CASCADE,
    "user_id" INTEGER NOT NULL REFERENCES "auth_users"("id") ON DELETE CASCADE,
    "role" TEXT NOT NULL,
    "since" INTEGER NOT NULL
);
CREATE INDEX "auth_members_org_id_index" ON "auth_members"("org_id");
CREATE INDEX "auth_members_user_id_index" ON "auth_members"("user_id");
CREATE TABLE "auth_invites" (
    "token" TEXT PRIMARY KEY NOT NULL,
    "org_id" TEXT NOT NULL REFERENCES "auth_orgs"("id") ON DELETE CASCADE,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "expires_at" INTEGER NOT NULL
);
CREATE INDEX "auth_invites_org_id_index" ON "auth_invites"("org_id");
CREATE TABLE "hooks" (
    "id" INTEGER PRIMARY KEY,
    "org" TEXT NOT NULL REFERENCES "auth_orgs"("id") ON DELETE CASCADE,
    "url" TEXT NOT NULL,
    "secret" TEXT NOT NULL
);
CREATE INDEX "hooks_org_index" ON "hooks"("org");
CREATE TABLE "tickets" (
    "id" INTEGER PRIMARY KEY,
    "org" TEXT NOT NULL REFERENCES "auth_orgs"("id") ON DELETE CASCADE,
    "number" INTEGER NOT NULL,
    "token" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "urgent" INTEGER NOT NULL,
    "person" INTEGER REFERENCES "auth_users"("id") ON DELETE SET NULL,
    "at" INTEGER NOT NULL,
    "changed_at" INTEGER NOT NULL,
    "answered_at" INTEGER
);
CREATE UNIQUE INDEX "tickets_token_index" ON "tickets"("token");
CREATE INDEX "tickets_person_index" ON "tickets"("person");
CREATE UNIQUE INDEX "tickets_org_number_index" ON "tickets"("org", "number");
CREATE INDEX "tickets_org_state_changed_at_index" ON "tickets"("org", "state", "changed_at");
CREATE TABLE "deliveries" (
    "id" INTEGER PRIMARY KEY,
    "hook" INTEGER NOT NULL REFERENCES "hooks"("id") ON DELETE CASCADE,
    "event" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "tries" INTEGER NOT NULL,
    "next_at" INTEGER NOT NULL,
    "status" INTEGER NOT NULL,
    "at" INTEGER NOT NULL
);
CREATE INDEX "deliveries_hook_index" ON "deliveries"("hook");
CREATE INDEX "deliveries_state_next_at_index" ON "deliveries"("state", "next_at");
CREATE TABLE "messages" (
    "id" INTEGER PRIMARY KEY,
    "ticket" INTEGER NOT NULL REFERENCES "tickets"("id") ON DELETE CASCADE,
    "person" INTEGER REFERENCES "auth_users"("id") ON DELETE SET NULL,
    "name" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "inside" INTEGER NOT NULL,
    "at" INTEGER NOT NULL
);
CREATE INDEX "messages_ticket_index" ON "messages"("ticket");
