// Row shapes as the client sees them (see supabase/migrations).

export type MyGroup = {
  id: string;
  name: string;
  phone_e164: string;
  last_call_at: string | null;
  cadence_days: number | null;
  photo_version: number;
  creator_notice_pending: boolean;
  is_creator: boolean;
};

export type Profile = {
  id: string;
  display_name: string;
  reminder_time: string;
  timezone: string;
};

export type GroupMember = {
  user_id: string;
  display_name: string;
  photo_version: number;
};
