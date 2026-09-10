/// <reference path="../pb_data/types.d.ts" />
//
// Rang: core schema.
//
// Privacy rules this file enforces:
//   1. Nobody can read who made a call. `calls` has no API rules at all; the
//      only thing members see is `groups.last_call_at`.
//   2. Nobody can tell who the creator is. `groups.creator` is a hidden
//      field; a member learns only whether *they* are the creator, through
//      the /api/rang/me route.
//   3. Nobody sees another member's cadence or reminder state. `memberships`
//      is readable only for one's own rows. Names and photos of co-members
//      come from /api/rang/me and the `photos` collection.
//   4. Invite codes and phone hashes are hidden fields, never in responses.
//
// All writes to groups, memberships (except cadence), calls and join attempts
// happen in pb_hooks, never directly from the client.

migrate(
  (app) => {
    // ---- users (auth) --------------------------------------------------
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(
      new TextField({ name: "reminder_time", max: 5, pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" }),
    );
    users.fields.add(
      new NumberField({ name: "utc_offset_minutes", onlyInt: true, min: -840, max: 840 }),
    );
    users.fields.add(new TextField({ name: "timezone", max: 64 }));
    users.fields.removeByName("avatar");
    users.listRule = null;
    users.viewRule = "id = @request.auth.id";
    users.createRule = "";
    users.updateRule = "id = @request.auth.id";
    users.deleteRule = null;
    users.authToken = { duration: 60 * 60 * 24 * 30 };
    users.fileToken = { duration: 60 * 60 };
    app.save(users);

    // ---- groups (rules added after memberships exists) -----------------
    const groups = new Collection({
      type: "base",
      name: "groups",
      fields: [
        { name: "name", type: "text", required: true, max: 60 },
        { name: "phone_e164", type: "text", required: true, pattern: "^\\+[1-9][0-9]{6,14}$" },
        { name: "phone_hash", type: "text", required: true, hidden: true },
        { name: "invite_code", type: "text", required: true, hidden: true, pattern: "^[0-9]{6}$" },
        { name: "creator", type: "relation", collectionId: users.id, maxSelect: 1, hidden: true },
        { name: "last_call_at", type: "date" },
        { name: "failed_joins", type: "number", onlyInt: true, hidden: true },
        { name: "code_rotated_at", type: "date", hidden: true },
        { name: "code_rotation_seen_at", type: "date", hidden: true },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_groups_invite_code ON groups (invite_code)",
        "CREATE INDEX idx_groups_phone_hash ON groups (phone_hash)",
      ],
    });
    app.save(groups);

    // ---- memberships ---------------------------------------------------
    const memberships = new Collection({
      type: "base",
      name: "memberships",
      fields: [
        { name: "group", type: "relation", collectionId: groups.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "cadence_days", type: "number", onlyInt: true, min: 1, max: 365 },
        { name: "last_reminded_at", type: "date", hidden: true },
        { name: "creator_notice_pending", type: "bool" },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_memberships_group_user ON memberships (`group`, user)",
        "CREATE INDEX idx_memberships_user ON memberships (user)",
      ],
      listRule: "user = @request.auth.id",
      viewRule: "user = @request.auth.id",
      createRule: null,
      // Own row; only cadence_days may change from the client.
      updateRule:
        "user = @request.auth.id && @request.body.group:isset = false && @request.body.user:isset = false && @request.body.creator_notice_pending:isset = false",
      deleteRule: null,
    });
    app.save(memberships);

    const member = "memberships_via_group.user ?= @request.auth.id";
    groups.listRule = member;
    groups.viewRule = member;
    groups.createRule = null;
    groups.updateRule = null;
    groups.deleteRule = null;
    app.save(groups);

    // ---- photos: one per member per group, visible to the group ---------
    const photos = new Collection({
      type: "base",
      name: "photos",
      fields: [
        { name: "group", type: "relation", collectionId: groups.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        {
          name: "photo",
          type: "file",
          required: true,
          maxSelect: 1,
          maxSize: 1048576,
          mimeTypes: ["image/jpeg"],
          protected: true,
        },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_photos_group_user ON photos (`group`, user)"],
      listRule: "group.memberships_via_group.user ?= @request.auth.id",
      viewRule: "group.memberships_via_group.user ?= @request.auth.id",
      createRule: "user = @request.auth.id && group.memberships_via_group.user ?= @request.auth.id",
      updateRule: "user = @request.auth.id && @request.body.group:isset = false && @request.body.user:isset = false",
      deleteRule: "user = @request.auth.id",
    });
    app.save(photos);

    // ---- calls: who called and when. Never readable by clients. --------
    const calls = new Collection({
      type: "base",
      name: "calls",
      fields: [
        { name: "group", type: "relation", collectionId: groups.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "called_at", type: "date", required: true },
      ],
      indexes: ["CREATE INDEX idx_calls_group_user ON calls (`group`, user, called_at)"],
    });
    app.save(calls);

    // ---- devices: Expo push tokens ------------------------------------
    const devices = new Collection({
      type: "base",
      name: "devices",
      fields: [
        { name: "token", type: "text", required: true, max: 200 },
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, required: true, cascadeDelete: true },
        { name: "created", type: "autodate", onCreate: true },
        { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_devices_token ON devices (token)",
        "CREATE INDEX idx_devices_user ON devices (user)",
      ],
      listRule: "user = @request.auth.id",
      viewRule: "user = @request.auth.id",
      createRule: "user = @request.auth.id",
      updateRule: "user = @request.auth.id",
      deleteRule: "user = @request.auth.id",
    });
    app.save(devices);

    // ---- join attempts, for rate limiting. Never readable. -------------
    const attempts = new Collection({
      type: "base",
      name: "join_attempts",
      fields: [
        { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: true },
        { name: "ip", type: "text", max: 64 },
        { name: "group", type: "relation", collectionId: groups.id, maxSelect: 1, cascadeDelete: true },
        { name: "succeeded", type: "bool" },
        { name: "created", type: "autodate", onCreate: true },
      ],
      indexes: [
        "CREATE INDEX idx_join_attempts_user ON join_attempts (user, created)",
        "CREATE INDEX idx_join_attempts_group ON join_attempts (`group`, created)",
      ],
    });
    app.save(attempts);
  },
  (app) => {
    for (const name of ["join_attempts", "devices", "calls", "photos", "memberships", "groups"]) {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {
        // already gone
      }
    }
    const users = app.findCollectionByNameOrId("users");
    for (const f of ["reminder_time", "utc_offset_minutes", "timezone"]) users.fields.removeByName(f);
    app.save(users);
  },
);
