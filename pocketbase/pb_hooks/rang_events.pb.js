/// <reference path="../pb_data/types.d.ts" />
//
// Record events and the hourly cron.

// New users get the default reminder time.
onRecordCreate((e) => {
  if (!e.record.getString("reminder_time")) e.record.set("reminder_time", "18:00");
  e.next();
}, "users");

// When a membership goes away: delete the group if it is now empty,
// otherwise pass the creator role to the longest-standing remaining member
// if the creator is the one who left. Nobody is told except the new creator,
// on their next open.
onRecordAfterDeleteSuccess((e) => {
  const groupId = e.record.getString("group");
  const leaver = e.record.getString("user");
  let group;
  try {
    group = $app.findRecordById("groups", groupId);
  } catch (_) {
    return; // the group itself is being deleted
  }
  const remaining = $app.findRecordsByFilter("memberships", "group = {:g}", "created,id", 0, 0, { g: groupId });
  if (remaining.length === 0) {
    $app.delete(group);
    return;
  }
  const creator = group.getString("creator");
  if (!creator || creator === leaver) {
    const successor = remaining[0];
    group.set("creator", successor.getString("user"));
    $app.save(group);
    successor.set("creator_notice_pending", true);
    $app.save(successor);
  }
}, "memberships");

// Hourly reminders.
cronAdd("rang-reminders", "0 * * * *", () => {
  const s = require(`${__hooks}/rang_server.js`);
  const result = s.runReminders(false);
  console.log("rang reminders", JSON.stringify(result));
});
