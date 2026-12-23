// Types for the currant database (schema public), from `supabase gen types` on 2026-12-04 (+ 2026-12-12 invites and area_near), trimmed:
// relationships dropped, and writes marked `never` on tables the app may only change through an
// action function (the database refuses those writes anyway). Regenerate with npm run types:currant
// and re-apply the trim after a migration.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      areas: {
        Row: { city: string; id: number; lat: number; lng: number; name: string }
        Insert: never
        Update: never
        Relationships: []
      }
      blocks: {
        Row: { blocked_id: string; blocker_id: string; created_at: string }
        Insert: { blocked_id: string; blocker_id: string; created_at?: string }
        Update: { blocked_id?: string; blocker_id?: string; created_at?: string }
        Relationships: []
      }
      feedback: {
        Row: {
          app_version: string | null
          body: string
          created_at: string
          id: string
          screen: string | null
          status: Database["public"]["Enums"]["feedback_status"]
          triage_note: string | null
          user_id: string | null
        }
        Insert: {
          app_version?: string | null
          body: string
          created_at?: string
          id?: string
          screen?: string | null
          status?: Database["public"]["Enums"]["feedback_status"]
          triage_note?: string | null
          user_id?: string | null
        }
        Update: {
          app_version?: string | null
          body?: string
          created_at?: string
          id?: string
          screen?: string | null
          status?: Database["public"]["Enums"]["feedback_status"]
          triage_note?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      friendships: {
        Row: {
          accepted_at: string | null
          created_at: string
          requested_by: string
          status: Database["public"]["Enums"]["friend_status"]
          user_hi: string
          user_lo: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      genres: {
        Row: { id: number; name: string }
        Insert: { id?: never; name: string }
        Update: { id?: never; name?: string }
        Relationships: []
      }
      instruments: {
        Row: { id: number; name: string }
        Insert: { id?: never; name: string }
        Update: { id?: never; name?: string }
        Relationships: []
      }
      free_days: {
        Row: { created_at: string; day: string; kind: "tonight" | "planned" | "not_tonight"; user_id: string }
        Insert: { created_at?: string; day: string; kind: "tonight" | "planned" | "not_tonight"; user_id: string }
        Update: { day?: string; kind?: "tonight" | "planned" | "not_tonight" }
        Relationships: []
      }
      jam_asks: {
        Row: {
          answer: "in" | "not_this_time" | null
          answered_at: string | null
          jam_id: string
          kind: "ask" | "play_tonight" | "missing_sound" | "place"
          sent_at: string
          user_id: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      jam_invites: {
        Row: {
          created_at: string
          instrument_id: number | null
          invited_by: string | null
          jam_id: string
          user_id: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      jam_events: {
        Row: {
          actor_id: string | null
          at: string
          detail: Json
          id: number
          jam_id: string
          kind: string
          subject_id: string | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
      jam_members: {
        Row: {
          id: string
          instrument_id: number | null
          jam_id: string
          joined_at: string
          left_at: string | null
          left_how: Database["public"]["Enums"]["left_how"] | null
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      jam_needs: {
        Row: { instrument_id: number; jam_id: string }
        Insert: never
        Update: never
        Relationships: []
      }
      jams: {
        Row: {
          area_id: number
          created_at: string
          end_at: string
          end_extra: string
          ended_at: string | null
          ends_at: string | null
          fizzle_extra: string
          fizzles_at: string
          heads_up_sent_at: string | null
          id: string
          invite_token: string
          on_at: string | null
          reach: Database["public"]["Enums"]["reach"]
          spreads: boolean
          place_id: string | null
          place_reminder_sent_at: string | null
          place_set_at: string | null
          starter_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["jam_status"]
          still_going_asked_at: string | null
          updated_at: string
          what: string
          words: string | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
      messages: {
        Row: { body: string; created_at: string; id: string; jam_id: string; sender_id: string | null }
        Insert: { body: string; created_at?: string; id?: string; jam_id: string; sender_id?: string | null }
        Update: { body?: string; created_at?: string; id?: string; jam_id?: string; sender_id?: string | null }
        Relationships: []
      }
      place_addresses: {
        Row: { address: string; lat: number; lng: number; place_id: string }
        Insert: { address: string; lat: number; lng: number; place_id: string }
        Update: { address?: string; lat?: number; lng?: number; place_id?: string }
        Relationships: []
      }
      place_offers: {
        Row: {
          created_at: string
          decided_at: string | null
          id: string
          jam_id: string
          offered_by: string
          place_id: string
          status: Database["public"]["Enums"]["offer_status"]
        }
        Insert: never
        Update: never
        Relationships: []
      }
      places: {
        Row: {
          area_id: number | null
          created_at: string
          created_by: string | null
          house_rules: Json
          id: string
          kind: Database["public"]["Enums"]["place_kind"]
          max_listeners: number | null
          max_players: number | null
          max_total: number | null
          name: string
          owner_id: string | null
          rough_lat: number | null
          rough_lng: number | null
          updated_at: string
        }
        Insert: {
          area_id?: number | null
          created_at?: string
          created_by?: string | null
          house_rules?: Json
          id?: string
          kind: Database["public"]["Enums"]["place_kind"]
          max_listeners?: number | null
          max_players?: number | null
          max_total?: number | null
          name: string
          owner_id?: string | null
          rough_lat?: number | null
          rough_lng?: number | null
          updated_at?: string
        }
        Update: {
          area_id?: number | null
          house_rules?: Json
          kind?: Database["public"]["Enums"]["place_kind"]
          max_listeners?: number | null
          max_players?: number | null
          max_total?: number | null
          name?: string
        }
        Relationships: []
      }
      profile_genres: {
        Row: { genre_id: number; user_id: string }
        Insert: { genre_id: number; user_id: string }
        Update: { genre_id?: number; user_id?: string }
        Relationships: []
      }
      profile_instruments: {
        Row: { instrument_id: number; is_main: boolean; user_id: string }
        Insert: { instrument_id: number; is_main?: boolean; user_id: string }
        Update: { instrument_id?: number; is_main?: boolean; user_id?: string }
        Relationships: []
      }
      profile_private: {
        Row: { birth_year: number | null; gender: string | null; show_gender: boolean; user_id: string }
        Insert: { birth_year?: number | null; gender?: string | null; show_gender?: boolean; user_id: string }
        Update: { birth_year?: number | null; gender?: string | null; show_gender?: boolean; user_id?: string }
        Relationships: []
      }
      profiles: {
        Row: {
          area_id: number | null
          bio: string | null
          created_at: string
          handle: string | null
          id: string
          links: Json
          name: string
          photo_path: string | null
          updated_at: string
          usual_reach: Database["public"]["Enums"]["reach"]
        }
        Insert: {
          area_id?: number | null
          bio?: string | null
          created_at?: string
          handle?: string | null
          id: string
          links?: Json
          name?: string
          photo_path?: string | null
          updated_at?: string
        }
        Update: {
          bio?: string | null
          handle?: string | null
          links?: Json
          name?: string
          photo_path?: string | null
          usual_reach?: Database["public"]["Enums"]["reach"]
        }
        Relationships: []
      }
      push_prefs: {
        Row: { kind: string; mode: Database["public"]["Enums"]["push_mode"]; user_id: string }
        Insert: { kind: string; mode: Database["public"]["Enums"]["push_mode"]; user_id: string }
        Update: { kind?: string; mode?: Database["public"]["Enums"]["push_mode"]; user_id?: string }
        Relationships: []
      }
      push_tokens: {
        Row: { platform: string; token: string; updated_at: string; user_id: string }
        Insert: never
        Update: never
        Relationships: []
      }
      reports: {
        Row: {
          chat_copy: Json | null
          created_at: string
          id: string
          jam_id: string | null
          reason: string
          reported_user_id: string | null
          reporter_id: string | null
          status: Database["public"]["Enums"]["report_status"]
        }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      accept_friend: { Args: { p_user: string }; Returns: undefined }
      add_public_spot: {
        Args: { p_address: string; p_lat: number; p_lng: number; p_name: string }
        Returns: string
      }
      area_near: { Args: { p_lat: number; p_lng: number }; Returns: Json }
      close_jam: { Args: { p_jam: string }; Returns: undefined }
      create_jam: {
        Args: {
          p_area_id?: number
          p_ends_at?: string
          p_instrument_id?: number
          p_needs?: Json
          p_place?: string
          p_reach?: Database["public"]["Enums"]["reach"]
          p_spreads?: boolean
          p_starts_at: string
          p_switch?: boolean
          p_what: string
          p_words?: string
        }
        Returns: string
      }
      edit_jam: { Args: { p_changes: Json; p_jam: string }; Returns: undefined }
      friend_suggestions: {
        Args: Record<PropertyKey, never>
        Returns: { jams: number; name: string; user_id: string }[]
      }
      get_address: {
        Args: { p_jam: string }
        Returns: { address: string; lat: number; lng: number; place_name: string }[]
      }
      give_more_time: { Args: { p_jam: string }; Returns: string }
      go_on: { Args: { p_jam: string }; Returns: undefined }
      hidden_jam_count: { Args: Record<PropertyKey, never>; Returns: number }
      invite_preview: { Args: { p_token: string }; Returns: Json }
      is_21_plus: { Args: { p_user: string }; Returns: boolean }
      jam_page: { Args: { p_jam: string }; Returns: Json }
      join_jam: {
        Args: {
          p_instrument_id?: number
          p_jam: string
          p_role: Database["public"]["Enums"]["member_role"]
          p_switch?: boolean
          p_token?: string
        }
        Returns: undefined
      }
      leave_jam: { Args: { p_jam: string }; Returns: undefined }
      map_jams: {
        Args: { p_days?: number }
        Returns: {
          area: string
          end_at: string
          fizzles_at: string
          friend_in_it: boolean
          friends: string[]
          has_place: boolean
          jam_id: string
          lat: number
          listeners: number
          lng: number
          needs: Json
          players: number
          reach: Database["public"]["Enums"]["reach"]
          repeats: string | null
          series_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["jam_status"]
          what: string
          you_are_in: boolean
        }[]
      }
      offer_place: {
        Args: {
          p_instrument_id?: number
          p_jam: string
          p_place: string
          p_role?: Database["public"]["Enums"]["member_role"]
          p_switch?: boolean
        }
        Returns: undefined
      }
      pass_ask: { Args: { p_jam: string }; Returns: undefined }
      remove_friend: { Args: { p_user: string }; Returns: undefined }
      remove_from_jam: { Args: { p_jam: string; p_user: string }; Returns: undefined }
      report_person: { Args: { p_jam?: string; p_reason: string; p_user: string }; Returns: string }
      request_friend: {
        Args: { p_user: string }
        Returns: Database["public"]["Enums"]["friend_status"]
      }
      save_my_place: {
        Args: {
          p_address: string
          p_house_rules?: Json
          p_id?: string
          p_kind: Database["public"]["Enums"]["place_kind"]
          p_lat: number
          p_lng: number
          p_max_listeners?: number
          p_max_players?: number
          p_max_total?: number
          p_name: string
        }
        Returns: string
      }
      save_push_token: { Args: { p_platform: string; p_token: string }; Returns: undefined }
      invite_person: {
        Args: { p_instrument_id?: number; p_jam: string; p_user: string }
        Returns: undefined
      }
      set_my_area: { Args: { p_lat: number; p_lng: number }; Returns: string }
      set_place: { Args: { p_jam: string; p_place: string }; Returns: undefined }
      still_going: { Args: { p_jam: string }; Returns: string }
      take_back_place: { Args: { p_jam: string; p_place: string }; Returns: undefined }
    }
    Enums: {
      feedback_status: "new" | "triaged" | "done"
      friend_status: "requested" | "accepted"
      jam_status: "forming" | "on" | "wrapped" | "fizzled" | "closed"
      left_how: "left" | "removed" | "closed" | "switched"
      member_role: "starter" | "player" | "listener"
      offer_status: "offered" | "picked" | "passed" | "taken_back"
      place_kind: "home" | "venue" | "outdoors" | "public_spot"
      push_mode: "ping" | "quiet" | "off"
      reach: "friends" | "fof" | "public"
      report_status: "open" | "actioned" | "dismissed"
    }
    CompositeTypes: { [_ in never]: never }
  }
}

type Pub = Database["public"]
export type Row<T extends keyof Pub["Tables"]> = Pub["Tables"][T]["Row"]
export type Enum<T extends keyof Pub["Enums"]> = Pub["Enums"][T]
export type Fn<T extends keyof Pub["Functions"]> = Pub["Functions"][T]
