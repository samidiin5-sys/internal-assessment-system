/**
 * Documented TypeScript Database Schema Types (Phase 3 Local Foundation)
 *
 * IMPORTANT:
 * These types are authored directly from the local SQL migrations in
 * `supabase/migrations/20261120000001_initial_schema.sql` through `0004`.
 * They are NOT generated from a live Supabase database yet.
 *
 * Once a Supabase project is provisioned and migrations are applied, regenerate
 * this file from the live schema using:
 *   supabase gen types typescript --linked > src/types/database.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ScoringMode = "automatic" | "manual" | "none";
export type AssessmentVersionStatus = "draft" | "published" | "archived";
export type DbQuestionType =
  | "disc_pk"
  | "single_choice"
  | "rating_scale"
  | "text";
export type ParticipantGender = "Laki-laki" | "Perempuan";
export type AssessmentFlowStatus =
  | "pending_verification"
  | "in_progress"
  | "completed"
  | "rejected";
export type AttemptStatus = "not_started" | "in_progress" | "completed";
export type AttemptCompletionReason = "submitted" | "time_expired";
export type ApprovalRequestType = "possible_duplicate" | "retake";
export type ApprovalRequestStatus = "pending" | "approved" | "rejected";
export type AdminNotificationType =
  | "possible_duplicate"
  | "pending_approval"
  | "retake_decision";

export type Database = {
  public: {
    Tables: {
      admin_profiles: {
        Row: {
          id: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          id: number;
          platform_name: string;
          logo_path: string | null;
          updated_at: string;
        };
        Insert: {
          id?: number;
          platform_name: string;
          logo_path?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: number;
          platform_name?: string;
          logo_path?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      assessments: {
        Row: {
          id: string;
          title: string;
          description: string;
          is_active: boolean;
          display_order: number;
          timer_enabled: boolean;
          duration_minutes: number | null;
          scoring_mode: ScoringMode;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string;
          is_active?: boolean;
          display_order: number;
          timer_enabled?: boolean;
          duration_minutes?: number | null;
          scoring_mode: ScoringMode;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string;
          is_active?: boolean;
          display_order?: number;
          timer_enabled?: boolean;
          duration_minutes?: number | null;
          scoring_mode?: ScoringMode;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      assessment_versions: {
        Row: {
          id: string;
          assessment_id: string;
          version_number: number;
          status: AssessmentVersionStatus;
          instructions: Json;
          published_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          assessment_id: string;
          version_number: number;
          status?: AssessmentVersionStatus;
          instructions?: Json;
          published_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          assessment_id?: string;
          version_number?: number;
          status?: AssessmentVersionStatus;
          instructions?: Json;
          published_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_versions_assessment_id_fkey";
            columns: ["assessment_id"];
            isOneToOne: false;
            referencedRelation: "assessments";
            referencedColumns: ["id"];
          },
        ];
      };
      questions: {
        Row: {
          id: string;
          assessment_version_id: string;
          question_type: DbQuestionType;
          question_text: string;
          display_order: number;
          is_required: boolean;
          config: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          assessment_version_id: string;
          question_type: DbQuestionType;
          question_text: string;
          display_order: number;
          is_required?: boolean;
          config?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          assessment_version_id?: string;
          question_type?: DbQuestionType;
          question_text?: string;
          display_order?: number;
          is_required?: boolean;
          config?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "questions_assessment_version_id_fkey";
            columns: ["assessment_version_id"];
            isOneToOne: false;
            referencedRelation: "assessment_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      question_options: {
        Row: {
          id: string;
          question_id: string;
          option_text: string;
          display_order: number;
          scoring_config: Json;
        };
        Insert: {
          id?: string;
          question_id: string;
          option_text: string;
          display_order: number;
          scoring_config?: Json;
        };
        Update: {
          id?: string;
          question_id?: string;
          option_text?: string;
          display_order?: number;
          scoring_config?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
        ];
      };
      participants: {
        Row: {
          id: string;
          full_name: string;
          age: number;
          gender: ParticipantGender;
          job_position: string;
          test_date: string;
          idempotency_key?: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          full_name: string;
          age: number;
          gender: ParticipantGender;
          job_position: string;
          test_date?: string;
          idempotency_key?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          age?: number;
          gender?: ParticipantGender;
          job_position?: string;
          test_date?: string;
          idempotency_key?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      assessment_flows: {
        Row: {
          id: string;
          participant_id: string;
          status: AssessmentFlowStatus;
          started_at: string | null;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          participant_id: string;
          status?: AssessmentFlowStatus;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          participant_id?: string;
          status?: AssessmentFlowStatus;
          started_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_flows_participant_id_fkey";
            columns: ["participant_id"];
            isOneToOne: false;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
      flow_assessments: {
        Row: {
          id: string;
          flow_id: string;
          assessment_version_id: string;
          display_order: number;
          primary_attempt_id?: string | null;
        };
        Insert: {
          id?: string;
          flow_id: string;
          assessment_version_id: string;
          display_order: number;
          primary_attempt_id?: string | null;
        };
        Update: {
          id?: string;
          flow_id?: string;
          assessment_version_id?: string;
          display_order?: number;
          primary_attempt_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "flow_assessments_flow_id_fkey";
            columns: ["flow_id"];
            isOneToOne: false;
            referencedRelation: "assessment_flows";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "flow_assessments_assessment_version_id_fkey";
            columns: ["assessment_version_id"];
            isOneToOne: false;
            referencedRelation: "assessment_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      attempts: {
        Row: {
          id: string;
          flow_assessment_id: string;
          status: AttemptStatus;
          started_at: string | null;
          deadline_at: string | null;
          completed_at: string | null;
          completion_reason: AttemptCompletionReason | null;
          attempt_number: number;
          answered_count?: number | null;
          unanswered_required_count?: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          flow_assessment_id: string;
          status?: AttemptStatus;
          started_at?: string | null;
          deadline_at?: string | null;
          completed_at?: string | null;
          completion_reason?: AttemptCompletionReason | null;
          attempt_number?: number;
          answered_count?: number | null;
          unanswered_required_count?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          flow_assessment_id?: string;
          status?: AttemptStatus;
          started_at?: string | null;
          deadline_at?: string | null;
          completed_at?: string | null;
          completion_reason?: AttemptCompletionReason | null;
          attempt_number?: number;
          answered_count?: number | null;
          unanswered_required_count?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attempts_flow_assessment_id_fkey";
            columns: ["flow_assessment_id"];
            isOneToOne: false;
            referencedRelation: "flow_assessments";
            referencedColumns: ["id"];
          },
        ];
      };
      answers: {
        Row: {
          id: string;
          attempt_id: string;
          question_id: string;
          selected_option_id: string | null;
          selected_p_option_id: string | null;
          selected_k_option_id: string | null;
          answer_text: string | null;
          answer_value: number | null;
          client_revision?: number;
          updated_at: string;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          question_id: string;
          selected_option_id?: string | null;
          selected_p_option_id?: string | null;
          selected_k_option_id?: string | null;
          answer_text?: string | null;
          answer_value?: number | null;
          client_revision?: number;
          updated_at?: string;
        };
        Update: {
          id?: string;
          attempt_id?: string;
          question_id?: string;
          selected_option_id?: string | null;
          selected_p_option_id?: string | null;
          selected_k_option_id?: string | null;
          answer_text?: string | null;
          answer_value?: number | null;
          client_revision?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "answers_attempt_id_fkey";
            columns: ["attempt_id"];
            isOneToOne: false;
            referencedRelation: "attempts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "answers_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
        ];
      };
      recovery_tokens: {
        Row: {
          id: string;
          flow_id: string;
          token_hash: string;
          expires_at: string;
          revoked_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          flow_id: string;
          token_hash: string;
          expires_at: string;
          revoked_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          flow_id?: string;
          token_hash?: string;
          expires_at?: string;
          revoked_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recovery_tokens_flow_id_fkey";
            columns: ["flow_id"];
            isOneToOne: false;
            referencedRelation: "assessment_flows";
            referencedColumns: ["id"];
          },
        ];
      };
      approval_requests: {
        Row: {
          id: string;
          participant_id: string;
          related_attempt_id: string | null;
          request_type: ApprovalRequestType;
          status: ApprovalRequestStatus;
          reason: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          participant_id: string;
          related_attempt_id?: string | null;
          request_type: ApprovalRequestType;
          status?: ApprovalRequestStatus;
          reason?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          participant_id?: string;
          related_attempt_id?: string | null;
          request_type?: ApprovalRequestType;
          status?: ApprovalRequestStatus;
          reason?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "approval_requests_participant_id_fkey";
            columns: ["participant_id"];
            isOneToOne: false;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "approval_requests_related_attempt_id_fkey";
            columns: ["related_attempt_id"];
            isOneToOne: false;
            referencedRelation: "attempts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "approval_requests_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_notifications: {
        Row: {
          id: string;
          admin_id: string;
          notification_type: AdminNotificationType;
          title: string;
          message: string;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_id: string;
          notification_type: AdminNotificationType;
          title: string;
          message: string;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          admin_id?: string;
          notification_type?: AdminNotificationType;
          title?: string;
          message?: string;
          is_read?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_notifications_admin_id_fkey";
            columns: ["admin_id"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          id: string;
          admin_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_id?: string | null;
          action: string;
          entity_type: string;
          entity_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          admin_id?: string | null;
          action?: string;
          entity_type?: string;
          entity_id?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_admin_id_fkey";
            columns: ["admin_id"];
            isOneToOne: false;
            referencedRelation: "admin_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_registered_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      publish_assessment_version: {
        Args: {
          p_version_id: string;
          p_admin_id: string;
        };
        Returns: Database["public"]["Tables"]["assessment_versions"]["Row"];
      };
      start_attempt_server_timer: {
        Args: {
          p_attempt_id: string;
        };
        Returns: Database["public"]["Tables"]["attempts"]["Row"];
      };
      finalize_attempt: {
        Args: {
          p_attempt_id: string;
          p_reason: AttemptCompletionReason;
        };
        Returns: Database["public"]["Tables"]["attempts"]["Row"];
      };
      finalize_expired_attempts: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      authorize_retake_attempt: {
        Args: {
          p_approval_request_id: string;
          p_admin_id: string;
          p_reason?: string;
        };
        Returns: Database["public"]["Tables"]["attempts"]["Row"];
      };
      upsert_attempt_answer: {
        Args: {
          p_attempt_id: string;
          p_question_id: string;
          p_selected_option_id?: string | null;
          p_selected_p_option_id?: string | null;
          p_selected_k_option_id?: string | null;
          p_answer_text?: string | null;
          p_answer_value?: number | null;
          p_client_revision?: number;
        };
        Returns: Database["public"]["Tables"]["answers"]["Row"];
      };
      sync_flow_completion_if_done: {
        Args: {
          p_flow_id: string;
        };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
