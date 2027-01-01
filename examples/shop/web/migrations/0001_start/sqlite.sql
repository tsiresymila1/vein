CREATE TABLE "seeds" (
    "id" INTEGER PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "latin" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "sow_from" INTEGER NOT NULL,
    "sow_to" INTEGER NOT NULL,
    "price" INTEGER NOT NULL CHECK ("price" > 0),
    "stock" INTEGER NOT NULL CHECK ("stock" >= 0),
    "low" INTEGER NOT NULL,
    "look" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "ground" TEXT NOT NULL,
    "shown" INTEGER NOT NULL
);
CREATE UNIQUE INDEX "seeds_slug_index" ON "seeds"("slug");
CREATE INDEX "seeds_kind_index" ON "seeds"("kind");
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
CREATE TABLE "orders" (
    "id" INTEGER PRIMARY KEY,
    "token" TEXT NOT NULL,
    "request" TEXT NOT NULL,
    "person" INTEGER REFERENCES "auth_users"("id") ON DELETE SET NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "at" INTEGER NOT NULL,
    "payment" TEXT NOT NULL
);
CREATE UNIQUE INDEX "orders_token_index" ON "orders"("token");
CREATE UNIQUE INDEX "orders_request_index" ON "orders"("request");
CREATE INDEX "orders_person_index" ON "orders"("person");
CREATE INDEX "orders_at_index" ON "orders"("at");
CREATE INDEX "orders_state_at_index" ON "orders"("state", "at");
CREATE TABLE "order_lines" (
    "id" INTEGER PRIMARY KEY,
    "of" INTEGER NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
    "seed" INTEGER NOT NULL REFERENCES "seeds"("id") ON DELETE RESTRICT,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL CHECK ("amount" > 0)
);
CREATE INDEX "order_lines_of_index" ON "order_lines"("of");
CREATE INDEX "order_lines_seed_index" ON "order_lines"("seed");
