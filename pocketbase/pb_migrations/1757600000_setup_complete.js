/// <reference path="../pb_data/types.d.ts" />
// Whether the member finished the join/start steps for this group. Kept on
// the server so a reinstall (the account comes back from the keychain) does
// not run the steps again. Set by the client; readable only by the member.
migrate(
  (app) => {
    const memberships = app.findCollectionByNameOrId("memberships");
    memberships.fields.add(new BoolField({ name: "setup_complete" }));
    app.save(memberships);
    // Existing memberships were all created through the flow.
    app.db().newQuery("UPDATE memberships SET setup_complete = TRUE WHERE cadence_days IS NOT NULL AND cadence_days > 0").execute();
  },
  (app) => {
    const memberships = app.findCollectionByNameOrId("memberships");
    memberships.fields.removeByName("setup_complete");
    app.save(memberships);
  },
);
