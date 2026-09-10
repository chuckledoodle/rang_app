// Shapes as the client sees them (see pocketbase/pb_hooks/rang_server.js `me`).

export type Member = {
  id: string;
  name: string;
  photo: { id: string; filename: string } | null;
};

export type MyGroup = {
  id: string;
  membership_id: string;
  name: string;
  phone_e164: string;
  last_call_at: string | null;
  cadence_days: number | null;
  setup_complete: boolean;
  creator_notice_pending: boolean;
  is_creator: boolean;
  members: Member[];
};

export type Profile = {
  id: string;
  name: string;
  reminder_time: string;
  utc_offset_minutes: number;
  apple_linked: boolean;
};

export type Me = { user: Profile; groups: MyGroup[] };
